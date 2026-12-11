import "server-only";
import { and, count, desc, eq, gt, lte, type SQL } from "drizzle-orm";
import { db, t } from "@timeo/db";
import { createRun, RUN_STALE_MS, toClient } from "./background";
import { hasUserKey } from "./keys";
import { NEEDS_KEY_MESSAGE, NEEDS_KEY_STATUS } from "./shared";

/*
 * Starting and reading assistant runs, shared by the Next routes and the Timeo
 * server so both apply the same caps.
 */

/**
 * Each run can burn 12 model steps on the user's own key, so runs are capped
 * per account to keep a stuck client or a script from running up their bill
 * and to share the worker fairly.
 */
const CAPS = { running: 3, hour: 120, day: 1000 };

export type StartRun = { ok: true; id: string } | { ok: false; status: 400 | 429 | typeof NEEDS_KEY_STATUS; message: string };

/** Body: { id?, text }. The client may pick the id so it can show the run right away. */
export async function startRun(userId: string, body: { id?: unknown; text?: unknown } | null): Promise<StartRun> {
  const input = (typeof body?.text === "string" ? body.text : "").trim().slice(0, 2000);
  if (!input) return { ok: false, status: 400, message: "Empty" };
  // No app-wide key: without the user's own there is nothing to run on.
  if (!(await hasUserKey(userId))) return { ok: false, status: NEEDS_KEY_STATUS, message: NEEDS_KEY_MESSAGE };

  // A run that outlived its worker or function was killed with it; mark it
  // so it stops counting as running and shows as failed in history.
  const now = Date.now();
  await db
    .update(t.aiCommands)
    .set({ status: "error", error: "Run timed out" })
    .where(and(eq(t.aiCommands.userId, userId), eq(t.aiCommands.status, "running"), lte(t.aiCommands.createdAt, now - RUN_STALE_MS)));

  // Insert first, then count including this row: of any set of concurrent
  // requests, the last one to insert sees every earlier row, so the caps
  // cannot be overshot (at worst a burst is rejected together).
  const wanted = body?.id;
  const id = await createRun(userId, input, typeof wanted === "string" && /^[\w-]{16,64}$/.test(wanted) ? wanted : undefined);
  const mine = (...w: SQL[]) => db.select({ n: count() }).from(t.aiCommands).where(and(eq(t.aiCommands.userId, userId), ...w)).get();
  const [running, hour, day] = await Promise.all([
    mine(eq(t.aiCommands.status, "running"), gt(t.aiCommands.createdAt, now - RUN_STALE_MS)),
    mine(gt(t.aiCommands.createdAt, now - 3_600_000)),
    mine(gt(t.aiCommands.createdAt, now - 86_400_000)),
  ]);
  if ((running?.n ?? 0) > CAPS.running || (hour?.n ?? 0) > CAPS.hour || (day?.n ?? 0) > CAPS.day) {
    await db.delete(t.aiCommands).where(and(eq(t.aiCommands.id, id), eq(t.aiCommands.userId, userId)));
    return { ok: false, status: 429, message: "Too many runs. Wait for one to finish." };
  }
  return { ok: true, id };
}

/** Recent history, newest last. */
export async function listRuns(userId: string, rawLimit: string | null) {
  const raw = Number(rawLimit);
  const limit = Number.isFinite(raw) && raw > 0 ? Math.min(60, Math.max(1, Math.floor(raw))) : 40;
  const rows = await db
    .select()
    .from(t.aiCommands)
    .where(eq(t.aiCommands.userId, userId))
    .orderBy(desc(t.aiCommands.createdAt))
    .limit(limit);
  return rows.reverse().map(toClient);
}

/** One run. Polling marks it as watched, so no push is sent while the app is open. */
export async function pollRun(userId: string, id: string) {
  const where = and(eq(t.aiCommands.id, id), eq(t.aiCommands.userId, userId));
  const row = await db.select().from(t.aiCommands).where(where).get();
  if (!row) return null;
  if (row.status === "running") await db.update(t.aiCommands).set({ seenAt: Date.now() }).where(where);
  return toClient(row);
}

/** Marks every dead run, for all users. The server's scheduler calls this every minute. */
export async function failStaleRuns(now = Date.now()) {
  await db
    .update(t.aiCommands)
    .set({ status: "error", error: "Run timed out" })
    .where(and(eq(t.aiCommands.status, "running"), lte(t.aiCommands.createdAt, now - RUN_STALE_MS)));
}
