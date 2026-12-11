"use client";

import { nanoid } from "nanoid";
import { useSyncExternalStore } from "react";
import { NEEDS_KEY_MESSAGE, NEEDS_KEY_STATUS, NO_SERVER_MESSAGE, NO_SERVER_STATUS, type AssistantRun } from "@timeo/core/ai/shared";

/*
 * Client side of background assistant runs. Any screen can start a run; this
 * store remembers which runs are still going (localStorage, so it survives a
 * reload), polls them while the app is visible, and tells listeners when one
 * finishes. Polling also tells the server the app is open, so it won't push.
 */

const KEY = "timeo.runs.v1";
const POLL_MS = 1500;

type State = { tracked: Record<string, AssistantRun | { id: string; status: "running"; input: string }>; finished: AssistantRun[] };

const EMPTY: State = { tracked: {}, finished: [] };
let state: State = EMPTY;
const listeners = new Set<() => void>();
const doneListeners = new Set<(run: AssistantRun) => void>();
let timer: ReturnType<typeof setTimeout> | null = null;
let loaded = false;
/** Runs shown optimistically whose POST hasn't landed yet; not polled (the row may not exist). */
const creating = new Set<string>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || "[]") as { id: string; input: string }[];
    state = { ...state, tracked: Object.fromEntries(ids.map((r) => [r.id, { id: r.id, status: "running" as const, input: r.input }])) };
  } catch {}
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && schedule(0));
  schedule(0);
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(Object.values(state.tracked).map((r) => ({ id: r.id, input: r.input }))));
  } catch {}
}

function set(next: State) {
  state = next;
  persist();
  listeners.forEach((l) => l());
}

function schedule(ms = POLL_MS) {
  if (timer) clearTimeout(timer);
  if (!Object.keys(state.tracked).length) return;
  timer = setTimeout(poll, ms);
}

async function poll() {
  timer = null;
  if (document.visibilityState !== "visible") return; // resume on visibility
  const ids = Object.keys(state.tracked).filter((id) => !creating.has(id));
  const results = await Promise.all(
    ids.map((id) =>
      fetch(`/api/assistant/runs/${id}`, { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<AssistantRun>) : r.status === 404 ? null : undefined))
        .catch(() => undefined),
    ),
  );
  const tracked = { ...state.tracked };
  const finished: AssistantRun[] = [];
  results.forEach((run, i) => {
    if (run === null) delete tracked[ids[i]]; // gone
    else if (run) {
      if (run.status === "running") tracked[run.id] = run;
      else {
        delete tracked[run.id];
        finished.push(run);
      }
    }
  });
  set({ tracked, finished: [...state.finished, ...finished].slice(-5) });
  finished.forEach((r) => doneListeners.forEach((l) => l(r)));
  schedule();
}

/** Why Timi can't take a run right now: the user has no Claude key, or the Timeo server isn't set up. */
export type TimiBlock = { reason: "needs-key" | "no-server"; message: string };

/** Thrown by startRun when Timi can't run for this user; screens show the message, not "couldn't reach". */
export class TimiUnavailable extends Error {
  constructor(readonly block: TimiBlock) {
    super(block.message);
  }
}

let block: TimiBlock | null = null;
const blockListeners = new Set<() => void>();
function setBlock(next: TimiBlock | null) {
  block = next;
  blockListeners.forEach((l) => l());
}

/** The latest reason Timi refused a run, until dismissed or a run starts. Drives the "add your key" prompt. */
export function useTimiBlock() {
  return useSyncExternalStore(
    (cb) => {
      blockListeners.add(cb);
      return () => blockListeners.delete(cb);
    },
    () => block,
    () => null,
  );
}

export const dismissTimiBlock = () => setBlock(null);

/**
 * Send a message to the assistant; it runs in the background. The id is made
 * here so the run is tracked (and can be shown) before the request lands.
 */
export async function startRun(text: string, id = nanoid(21)): Promise<string> {
  load();
  creating.add(id);
  set({ ...state, tracked: { ...state.tracked, [id]: { id, status: "running", input: text } } });
  try {
    const res = await fetch("/api/assistant/runs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, text }),
    });
    if (res.status === NEEDS_KEY_STATUS) throw new TimiUnavailable({ reason: "needs-key", message: NEEDS_KEY_MESSAGE });
    if (res.status === NO_SERVER_STATUS) throw new TimiUnavailable({ reason: "no-server", message: NO_SERVER_MESSAGE });
    if (!res.ok) throw new Error(res.status === 401 ? "Signed out" : "Couldn't reach Timi");
    setBlock(null);
  } catch (e) {
    const tracked = { ...state.tracked };
    delete tracked[id];
    set({ ...state, tracked });
    if (e instanceof TimiUnavailable) setBlock(e.block);
    throw e;
  } finally {
    creating.delete(id);
  }
  schedule(800);
  return id;
}

export function dismissFinished(id: string) {
  set({ ...state, finished: state.finished.filter((r) => r.id !== id) });
}

/** Runs still going + recently finished ones (for toasts). */
export function useRuns() {
  return useSyncExternalStore(
    (cb) => {
      load();
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    // server render and hydration always start empty (no localStorage there)
    () => EMPTY,
  );
}

/** Subscribe to "a run just finished". */
export function onRunFinished(fn: (run: AssistantRun) => void) {
  load();
  doneListeners.add(fn);
  return () => {
    doneListeners.delete(fn);
  };
}
