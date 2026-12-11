import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { AppTool } from "./define-tool";
import { DEFAULT_AI_MODEL } from "./shared";

/** One client per key; the SDK retries 429s and 5xx on its own. */
export function claudeClient(apiKey: string) {
  return new Anthropic({ apiKey, maxRetries: 2, timeout: 120_000 });
}

/** Our zod tools as Anthropic tool definitions. Order is stable, so the tools prefix caches. */
export function toAnthropicTools(tools: Record<string, AppTool>): Anthropic.Tool[] {
  return Object.entries(tools).map(([name, tl]) => {
    const schema = z.toJSONSchema(tl.inputSchema, { io: "input", unrepresentable: "any" }) as Record<string, unknown>;
    delete schema.$schema;
    return { name, description: tl.description, input_schema: { ...schema, type: "object" } as Anthropic.Tool.InputSchema };
  });
}

/** A failed Claude call, in words a user can act on. */
export function describeClaudeError(e: unknown, source: "user" | "app"): string {
  if (e instanceof Anthropic.AuthenticationError)
    return source === "user" ? "Claude rejected your API key. Check it in Settings." : "Claude rejected the app's API key.";
  if (e instanceof Anthropic.PermissionDeniedError)
    return source === "user" ? "Your Claude key can't use this model. Check it in Settings." : "The app's Claude key can't use this model.";
  if (e instanceof Anthropic.RateLimitError) return "Claude is busy right now. Try again in a minute.";
  if (e instanceof Anthropic.BadRequestError && /credit|billing/i.test(e.message))
    return source === "user" ? "Your Claude account is out of credit." : "The app's Claude account is out of credit.";
  if (e instanceof Anthropic.APIConnectionTimeoutError) return "Claude took too long to answer.";
  if (e instanceof Anthropic.APIError) return `Claude error${e.status ? ` ${e.status}` : ""}. Try again.`;
  return e instanceof Error ? e.message.slice(0, 300) : "The model call failed";
}

/** Checks a key without spending tokens: it must be able to see the model Timi runs on. */
export async function verifyKey(apiKey: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    await claudeClient(apiKey).models.retrieve(DEFAULT_AI_MODEL);
    return { ok: true };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, reason: "Claude didn't accept this key." };
    if (e instanceof Anthropic.PermissionDeniedError || e instanceof Anthropic.NotFoundError)
      return { ok: false, reason: "This key works but can't use Claude Haiku 5.5." };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, reason: "Claude is busy. Try again in a minute." };
    return { ok: false, reason: "Couldn't reach Claude to check the key. Try again." };
  }
}
