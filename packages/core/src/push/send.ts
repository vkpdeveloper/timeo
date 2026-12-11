import "server-only";
import { eq, inArray } from "drizzle-orm";
import { cert, getApp, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { db, t } from "@timeo/db";
import type { PushPayload } from "./types";

/*
 * Push notifications through Firebase Cloud Messaging (FCM).
 * Needs FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY
 * (a service account from the Firebase console). Without them nothing is sent.
 */

const APP_NAME = "timeo-push";

export const pushConfigured = () =>
  !!process.env.FIREBASE_PROJECT_ID && !!process.env.FIREBASE_CLIENT_EMAIL && !!process.env.FIREBASE_PRIVATE_KEY;

function messaging() {
  if (!pushConfigured()) return null;
  const app = getApps().some((a) => a.name === APP_NAME)
    ? getApp(APP_NAME)
    : initializeApp(
        {
          credential: cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            // Env files usually hold the key on one line with literal \n.
            privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
          }),
        },
        APP_NAME,
      );
  return getMessaging(app);
}

/** Devices FCM says are gone: drop them instead of sending to them again. */
const GONE = ["installation-id-not-registered", "registration-token-not-registered"];

/**
 * Sends a notification to every device the user turned on. Returns how many
 * devices FCM accepted it for. Data-only, so the service worker (public/sw.js)
 * shows it the same way whether the app is open or not.
 */
export async function sendToUser(userId: string, payload: PushPayload): Promise<number> {
  const fcm = messaging();
  if (!fcm) return 0;
  const devices = await db.select({ id: t.pushDevices.id, fid: t.pushDevices.fid }).from(t.pushDevices).where(eq(t.pushDevices.userId, userId));
  if (!devices.length) return 0;

  const data: Record<string, string> = { title: payload.title };
  for (const k of ["body", "url", "tag", "icon"] as const) if (payload[k]) data[k] = payload[k]!;
  if (payload.silent) data.silent = "1";
  const topic = payload.tag?.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);

  let res;
  try {
    res = await fcm.sendEachForMulticast({
      fids: devices.map((d) => d.fid),
      data,
      webpush: { headers: { TTL: "3600", Urgency: "high", ...(topic ? { Topic: topic } : {}) } },
    });
  } catch (e) {
    // Bad credentials or FCM down: a notification never breaks the work that sent it.
    console.error("push failed", (e as { code?: string }).code, (e as Error).message);
    return 0;
  }

  const ok: string[] = [];
  const dead: string[] = [];
  res.responses.forEach((r, i) => {
    const id = devices[i].id;
    if (r.success) ok.push(id);
    else if (GONE.some((c) => r.error?.code.endsWith(c))) dead.push(id);
    else console.error("push failed", r.error?.code, r.error?.message);
  });
  if (dead.length) await db.delete(t.pushDevices).where(inArray(t.pushDevices.id, dead));
  if (ok.length) await db.update(t.pushDevices).set({ lastSentAt: Date.now() }).where(inArray(t.pushDevices.id, ok));
  return ok.length;
}
