/// <reference types="bun" />
// Bun types for this test only: packages/core also runs on Node (apps/web).
import { describe, expect, test } from "bun:test";
import { IDLE_MS, workoutLogNudge } from "./workout-nudge";

const now = Date.UTC(2026, 11, 11, 12, 0);
const gym = { start: 18 * 60, routine: "Push A" };
const open = { id: "w1", name: "Push A", status: "in_progress" as const, startedAt: now - 60 * 60_000, activeAt: now - 5 * 60_000, pausedAt: null };
const base = { today: "2026-12-11", nowMin: 12 * 60, nowMs: now, gym, logs: [] };

describe("workoutLogNudge", () => {
  test("stays quiet while sets are being logged", () => {
    expect(workoutLogNudge({ ...base, logs: [open] })).toBeNull();
  });

  test("nudges once a workout goes quiet, keyed to that workout and silent", () => {
    const n = workoutLogNudge({ ...base, logs: [{ ...open, activeAt: now - IDLE_MS }] });
    expect(n).toMatchObject({ key: "workout-idle:w1", title: "Still training?", url: "/app/fitness/workout/w1", tag: "workout", silent: true });
  });

  test("falls back to the start time before the first set", () => {
    expect(workoutLogNudge({ ...base, logs: [{ ...open, activeAt: null, startedAt: now - 10 * 60_000 }] })).toBeNull();
    expect(workoutLogNudge({ ...base, logs: [{ ...open, activeAt: null, startedAt: now - IDLE_MS }] })?.key).toBe("workout-idle:w1");
  });

  test("never nudges a paused workout", () => {
    expect(workoutLogNudge({ ...base, logs: [{ ...open, activeAt: now - 3 * IDLE_MS, pausedAt: now - 2 * IDLE_MS }] })).toBeNull();
  });

  test("asks to start logging 25-40 min into a scheduled session with nothing logged", () => {
    expect(workoutLogNudge({ ...base, nowMin: gym.start + 24 })).toBeNull();
    expect(workoutLogNudge({ ...base, nowMin: gym.start + 25 })).toMatchObject({ key: "workout-unlogged:2026-12-11", title: "At the gym?", silent: true });
    expect(workoutLogNudge({ ...base, nowMin: gym.start + 40 })).toBeNull();
  });

  test("leaves finished, skipped and unscheduled days alone", () => {
    const at = { ...base, nowMin: gym.start + 30 };
    expect(workoutLogNudge({ ...at, logs: [{ ...open, status: "completed" }] })).toBeNull();
    expect(workoutLogNudge({ ...at, logs: [{ ...open, status: "skipped" }] })).toBeNull();
    expect(workoutLogNudge({ ...at, gym: undefined })).toBeNull();
    expect(workoutLogNudge({ ...at, gym: { start: null, routine: "Push A" } })).toBeNull();
  });
});
