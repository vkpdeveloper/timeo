"use client";

import type { Messaging } from "firebase/messaging";
import { SW_URL } from "@/lib/pwa";

/*
 * Browser side of push through Firebase Cloud Messaging: permission, and
 * registering this device. FCM identifies the device by its Firebase
 * Installation ID (FID), which we store on the server. Our own service worker
 * (public/sw.js) shows the notifications, so there is no separate Firebase one.
 */

export type PushSupport = "unsupported" | "needs-install" | "denied" | "default" | "granted";

// Literal process.env reads, so Next inlines them into the client bundle.
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

/** This device's FID once notifications are on here. */
const STORE = "timeo:push-fid";

export const webPushConfigured = () => !!(config.apiKey && config.projectId && config.messagingSenderId && config.appId && vapidKey);

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  // iOS only allows web push for apps added to the Home Screen (iOS 16.4+)
  if (ios && !standalone) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return Notification.permission as PushSupport;
}

export const storedFid = () => (typeof localStorage === "undefined" ? null : localStorage.getItem(STORE));

async function registration() {
  return (await navigator.serviceWorker.getRegistration("/")) ?? navigator.serviceWorker.register(SW_URL, { scope: "/" });
}

async function loadMessaging() {
  if (!webPushConfigured()) throw new Error("Push isn't set up yet");
  const [{ getApp, getApps, initializeApp }, fcm] = await Promise.all([import("firebase/app"), import("firebase/messaging")]);
  if (!(await fcm.isSupported())) return null;
  const app = getApps().length ? getApp() : initializeApp(config);
  return { fcm, messaging: fcm.getMessaging(app) };
}

const sameKey = (a: ArrayBuffer | null, b: string) => {
  if (!a) return false;
  const raw = atob((b + "=".repeat((4 - (b.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const x = new Uint8Array(a);
  return x.length === raw.length && x.every((v, i) => v === raw.charCodeAt(i));
};

/** Registers with FCM and resolves with this device's FID (delivered through onRegistered). */
async function registerDevice(fcm: typeof import("firebase/messaging"), messaging: Messaging): Promise<string> {
  const reg = await registration();
  await navigator.serviceWorker.ready;
  // A Web Push subscription from before Firebase uses another key and would block FCM's.
  const old = await reg.pushManager.getSubscription();
  if (old && !sameKey(old.options.applicationServerKey, vapidKey!)) await old.unsubscribe();
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error("Couldn't reach Firebase. Try again."));
    }, 60_000); // first registration can take 25s+ on a slow FCM handshake
    const stop = fcm.onRegistered(messaging, (fid) => {
      clearTimeout(timer);
      stop();
      resolve(fid);
    });
    fcm.register(messaging, { vapidKey, serviceWorkerRegistration: reg }).catch((e) => {
      clearTimeout(timer);
      stop();
      reject(e);
    });
  });
}

/** Asks permission (call from a tap) and registers this device. Null when blocked. */
export async function subscribePush(): Promise<string | null> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;
  const m = await loadMessaging();
  if (!m) throw new Error("This browser doesn't support push notifications.");
  const fid = await registerDevice(m.fcm, m.messaging);
  localStorage.setItem(STORE, fid);
  return fid;
}

/** Turns push off here. Returns the FID that was on, to remove on the server. */
export async function unsubscribePush(): Promise<string | null> {
  const fid = storedFid();
  localStorage.removeItem(STORE);
  const m = await loadMessaging().catch(() => null);
  if (m) await m.fcm.unregister(m.messaging).catch(() => {});
  return fid;
}

/**
 * On app start: if push is on here, register again so FCM keeps the device
 * current, and report a new FID when it changed. Never asks permission.
 */
export async function refreshPush(): Promise<{ fid: string; old: string } | null> {
  const old = storedFid();
  if (!old || !webPushConfigured() || pushSupport() !== "granted") return null;
  const m = await loadMessaging();
  if (!m) return null;
  const fid = await registerDevice(m.fcm, m.messaging);
  if (fid === old) return null;
  localStorage.setItem(STORE, fid);
  return { fid, old };
}
