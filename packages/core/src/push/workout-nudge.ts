import type { PushPayload } from "./types";

// Pure, so it can be tested without a database. reminders.ts feeds it today's state.

const inWindow = (now: number, from: number, to: number) => now >= from && now < to;

/** A workout counts as gone quiet after this long without a saved set (rests are a few minutes). */
export const IDLE_MS = 30 * 60_000;

type WorkoutLogState = {
  id: string;
  name: string;
  status: "in_progress" | "completed" | "skipped" | "unlogged";
  startedAt: number;
  activeAt: number | null;
  pausedAt: number | null;
};

/**
 * The one quiet "log it" nudge for today's training, if any:
 * - a workout is open, not paused, and no set was saved for IDLE_MS: "Still training?" (once per workout)
 * - a scheduled session started 25-40 min ago and nothing is logged: "At the gym?" (once a day)
 * Silent, and both use the "workout" tag, so a newer one replaces the older instead of stacking.
 */
export function workoutLogNudge(input: {
  today: string;
  nowMin: number;
  nowMs: number;
  gym: { start: number | null; routine: string | null } | undefined;
  logs: WorkoutLogState[];
}): (PushPayload & { key: string }) | null {
  const { today, nowMin, nowMs, gym, logs } = input;
  const open = logs.find((l) => l.status === "in_progress");
  if (open) {
    if (open.pausedAt != null) return null;
    if (nowMs - (open.activeAt ?? open.startedAt) < IDLE_MS) return null;
    return {
      key: `workout-idle:${open.id}`,
      title: "Still training?",
      body: `Log your last sets, or finish ${open.name}.`,
      url: `/app/fitness/workout/${open.id}`,
      tag: "workout",
      silent: true,
    };
  }
  if (logs.length || !gym?.routine || gym.start == null) return null;
  if (!inWindow(nowMin, gym.start + 25, gym.start + 40)) return null;
  return {
    key: `workout-unlogged:${today}`,
    title: "At the gym?",
    body: `Start ${gym.routine} so your sets count.`,
    url: "/app/fitness",
    tag: "workout",
    silent: true,
  };
}
