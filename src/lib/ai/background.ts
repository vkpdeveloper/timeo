import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { and, desc, eq, ne } from "drizzle-orm";
import { db, t } from "@/db";
import type { AiAction, AiPart } from "@/db/schema";
import type { CurrentUser } from "@/lib/session";
import { sendToUser } from "@/lib/push/send";
import { claudeClient, describeClaudeError, toAnthropicTools } from "./claude";
import type { AppTool } from "./define-tool";
import { AiKeyError, resolveApiKey } from "./keys";
import { buildAllTools, buildInstructions } from "./run";
import { DEFAULT_AI_EFFORT, DEFAULT_AI_MODEL, type AssistantRun } from "./shared";

/*
 * Background assistant runs. A run is created as an ai_commands row with status
 * "running" and executed in the background: by the Timeo server's worker (a
 * BullMQ job), or after the HTTP response in the Next app when no server is set
 * up. Each step is written to `parts` as it finishes so any open screen can
 * show progress. When it ends, a push goes out unless an open app is watching.
 *
 * The model is Claude Haiku 5.5 through the official Anthropic SDK, in a plain
 * tool loop: call Claude, run the tools it asked for, send the results back,
 * until it answers or hits the step cap.
 */

/** A run counts as "watched" if an open app polled it within this window. */
const WATCHED_MS = 12_000;

/** A "running" row older than this is dead (its worker or function was killed). */
export const RUN_STALE_MS = 360_000;

/** Model calls per run, and the wall-clock budget for all of them. */
const MAX_STEPS = 12;
const RUN_BUDGET_MS = 240_000;
const MAX_TOKENS = 16_000;

/** Last few finished commands as plain-text history, for follow-ups like "move that to 9". */
async function history(userId: string, excludeId: string): Promise<Anthropic.MessageParam[]> {
  const rows = await db
    .select({ input: t.aiCommands.input, reply: t.aiCommands.reply, actions: t.aiCommands.actions })
    .from(t.aiCommands)
    .where(and(eq(t.aiCommands.userId, userId), eq(t.aiCommands.status, "done"), ne(t.aiCommands.id, excludeId)))
    .orderBy(desc(t.aiCommands.createdAt))
    .limit(3);
  const turns: { role: "user" | "assistant"; content: string }[] = [];
  for (const r of rows.reverse()) {
    const saved = r.actions.filter((a) => a.label).map((a) => a.label);
    const reply = [r.reply, saved.length ? `(Saved: ${saved.join("; ")})` : ""].filter(Boolean).join("\n");
    turns.push({ role: "user", content: r.input });
    if (reply) turns.push({ role: "assistant", content: reply });
  }
  // Roles must alternate; a run with no reply leaves two user turns in a row.
  const merged: typeof turns = [];
  for (const m of turns) {
    const last = merged.at(-1);
    if (last?.role === m.role) last.content += `\n\n${m.content}`;
    else merged.push({ ...m });
  }
  return merged;
}

/** Runs one tool call Claude asked for and shapes the result for both Claude and the history UI. */
async function callTool(tools: Record<string, AppTool>, use: Anthropic.ToolUseBlock): Promise<{ result: Anthropic.ToolResultBlockParam; part: AiPart }> {
  const fail = (message: string) => ({
    result: { type: "tool_result" as const, tool_use_id: use.id, content: message, is_error: true },
    part: { type: "tool" as const, name: use.name, state: "error" as const, input: use.input, error: message.slice(0, 300) },
  });
  const tl = tools[use.name];
  if (!tl) return fail(`Unknown tool ${use.name}`);
  const parsed = tl.inputSchema.safeParse(use.input);
  if (!parsed.success) return fail(`Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".") || "input"} ${i.message}`).join("; ")}`);
  try {
    const output = await tl.execute(parsed.data);
    return {
      result: { type: "tool_result", tool_use_id: use.id, content: JSON.stringify(output ?? null) },
      part: { type: "tool", name: use.name, state: "done", input: use.input, output },
    };
  } catch (e) {
    return fail(e instanceof Error ? e.message : String(e));
  }
}

/** Every run uses the one fixed model and effort; users.ai_model / ai_effort are ignored. */
export async function createRun(userId: string, input: string, id: string = crypto.randomUUID()) {
  await db.insert(t.aiCommands).values({
    id,
    userId,
    input,
    model: DEFAULT_AI_MODEL,
    effort: DEFAULT_AI_EFFORT,
    status: "running",
    seenAt: Date.now(),
  });
  return id;
}

export async function executeRun(user: CurrentUser, runId: string) {
  const run = await db.select().from(t.aiCommands).where(and(eq(t.aiCommands.id, runId), eq(t.aiCommands.userId, user.id))).get();
  if (!run || run.status !== "running") return;

  const actions: AiAction[] = [];
  const parts: AiPart[] = [];
  const started = Date.now();
  const save = () => db.update(t.aiCommands).set({ parts, actions }).where(eq(t.aiCommands.id, runId));

  let reply = "";
  let error: string | null = null;
  let source: "user" | "app" = "app";
  // Setup sits inside the try too: a throw here must still end the row, not strand it as "running".
  try {
    const key = await resolveApiKey(user.id);
    source = key.source;
    const client = claudeClient(key.apiKey);
    const settings = await db.select({ trainingNotes: t.users.trainingNotes }).from(t.users).where(eq(t.users.id, user.id)).get();
    const [instructions, past] = await Promise.all([buildInstructions(user, settings?.trainingNotes ?? null), history(user.id, runId)]);
    const tools = buildAllTools(user, actions);
    const toolDefs = toAnthropicTools(tools);
    // Tools render before the system prompt, so this one breakpoint caches tools + PRIMER.
    const system: Anthropic.TextBlockParam[] = [
      { type: "text", text: instructions.primer, cache_control: { type: "ephemeral" } },
      { type: "text", text: instructions.now },
    ];
    const messages: Anthropic.MessageParam[] = [...past, { role: "user", content: run.input }];

    for (let step = 0; ; step++) {
      if (step >= MAX_STEPS) throw new Error("Stopped after too many steps");
      if (Date.now() - started > RUN_BUDGET_MS) throw new Error("Run timed out");
      const res = await client.messages.create({
        model: DEFAULT_AI_MODEL,
        max_tokens: MAX_TOKENS,
        system,
        tools: toolDefs,
        thinking: { type: "adaptive", display: "summarized" },
        output_config: { effort: DEFAULT_AI_EFFORT },
        messages,
      });

      // Send the whole content back next turn, thinking blocks included.
      messages.push({ role: "assistant", content: res.content });
      const text: string[] = [];
      for (const b of res.content) {
        if (b.type === "thinking" && b.thinking.trim()) parts.push({ type: "reasoning", text: b.thinking });
        else if (b.type === "text" && b.text.trim()) {
          parts.push({ type: "text", text: b.text });
          text.push(b.text);
        }
      }

      if (res.stop_reason === "refusal") throw new Error("Claude declined this request.");
      if (res.stop_reason === "pause_turn") {
        await save();
        continue;
      }
      const uses = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (res.stop_reason !== "tool_use" || !uses.length) {
        reply = text.join("\n").trim();
        if (!reply && res.stop_reason === "max_tokens") throw new Error("The reply ran too long");
        if (res.stop_reason === "model_context_window_exceeded") throw new Error("This ran out of room. Try a shorter request.");
        break;
      }

      const done = await Promise.all(uses.map((u) => callTool(tools, u)));
      parts.push(...done.map((d) => d.part));
      messages.push({ role: "user", content: done.map((d) => d.result) });
      await save();
    }
  } catch (e) {
    error = e instanceof AiKeyError ? e.message : describeClaudeError(e, source);
  }

  await db
    .update(t.aiCommands)
    .set({ status: error ? "error" : "done", reply: reply || null, error, parts, actions, durationMs: Date.now() - started })
    .where(eq(t.aiCommands.id, runId));

  // Push only when nobody is looking at it in an open app.
  const fresh = await db.select({ seenAt: t.aiCommands.seenAt }).from(t.aiCommands).where(eq(t.aiCommands.id, runId)).get();
  if (Date.now() - (fresh?.seenAt ?? 0) > WATCHED_MS) {
    const saved = actions.filter((a) => a.label);
    await sendToUser(user.id, {
      title: error ? "Timi couldn't finish" : saved.length ? `Done · ${saved.length} saved` : "Timi",
      body: error ? run.input.slice(0, 120) : reply || saved.map((a) => a.label).slice(0, 3).join(" · ") || "Done.",
      url: `/app/assistant#${runId}`,
      tag: `assistant-${runId}`,
      icon: "/mascots/timi-avatar-sky.png",
    }).catch(() => 0);
  }
}

/** Shape the history UI reads. */
export function toClient(r: typeof t.aiCommands.$inferSelect): AssistantRun {
  return {
    id: r.id,
    input: r.input,
    reply: r.reply,
    status: r.status,
    error: r.error,
    parts: r.parts,
    saved: r.actions.filter((a) => a.label).length,
    undone: !!r.undoneAt,
    model: r.model,
    ms: r.durationMs,
    createdAt: r.createdAt,
  };
}
