"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { db, t } from "@timeo/db";
import { requireUser } from "@/lib/auth";
import { clamp } from "@/lib/form";
import { sendToUser } from "@timeo/core/push/send";
import { isFid, withDefaults, type NotifyPrefs } from "@timeo/core/push/types";

/** Turns push on for this device (an FID moves to whoever signed in on it last). Drops the old FID when it changed. */
export async function savePushDevice(fid: string, userAgent?: string, old?: string) {
  const user = await requireUser();
  if (!isFid(fid)) throw new Error("Invalid device");
  const ua = userAgent?.slice(0, 300) ?? null;
  if (old && isFid(old) && old !== fid) {
    await db.delete(t.pushDevices).where(and(eq(t.pushDevices.fid, old), eq(t.pushDevices.userId, user.id)));
  }
  await db
    .insert(t.pushDevices)
    .values({ userId: user.id, fid, userAgent: ua })
    .onConflictDoUpdate({ target: t.pushDevices.fid, set: { userId: user.id, userAgent: ua } });
  refresh();
}

export async function removePushDevice(fid: string) {
  const user = await requireUser();
  if (!isFid(fid)) return;
  await db.delete(t.pushDevices).where(and(eq(t.pushDevices.fid, fid), eq(t.pushDevices.userId, user.id)));
  refresh();
}

export async function sendTestPush() {
  const user = await requireUser();
  const reached = await sendToUser(user.id, {
    title: "Timeo",
    body: "Notifications are on. You'll hear from us when it matters.",
    url: "/app/settings/notifications",
    tag: "test",
  });
  return { reached };
}

const BOOL_KEYS = ["blocks", "morning", "workout", "evening", "weekly", "water"] as const;
const MIN_KEYS = ["blockLeadMin", "morningMin", "eveningMin"] as const;

/** Known keys with the right type only: raw client (or previously stored) JSON never reaches the row. */
function pickPrefs(p: unknown): Partial<NotifyPrefs> {
  const src = (p && typeof p === "object" ? p : {}) as Record<string, unknown>;
  const picked: Partial<NotifyPrefs> = {};
  for (const k of BOOL_KEYS) {
    const v = src[k];
    if (typeof v === "boolean") picked[k] = v;
  }
  for (const k of MIN_KEYS) {
    const v = src[k];
    if (typeof v === "number" && Number.isFinite(v)) picked[k] = v;
  }
  return picked;
}

export async function saveNotifyPrefs(prefs: Partial<NotifyPrefs>) {
  const user = await requireUser();
  const row = await db.select({ p: t.users.notifyPrefs }).from(t.users).where(eq(t.users.id, user.id)).get();
  const next = withDefaults({ ...pickPrefs(row?.p), ...pickPrefs(prefs) });
  next.blockLeadMin = clamp(Math.round(next.blockLeadMin), 0, 60);
  next.morningMin = clamp(Math.round(next.morningMin), 0, 1439);
  next.eveningMin = clamp(Math.round(next.eveningMin), 0, 1439);
  await db.update(t.users).set({ notifyPrefs: next }).where(eq(t.users.id, user.id));
  refresh();
}
