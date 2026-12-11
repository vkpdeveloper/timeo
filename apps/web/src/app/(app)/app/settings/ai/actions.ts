"use server";

import { refresh } from "next/cache";
import { requireUser, sessionToken } from "@/lib/auth";
import { timeoApi, timeoApiUrl } from "@/lib/timeo-api";

/*
 * The user's own Claude key. The Next app never stores, seals or reads keys:
 * each action hands the key straight to the Timeo server, which checks it with
 * Claude and stores it encrypted (src/lib/ai/keys.ts).
 */

export type KeyResult = { error?: string; ok?: boolean; message?: string };

async function call(path: string, init: RequestInit): Promise<KeyResult & { res?: Response }> {
  await requireUser();
  const token = await sessionToken();
  if (!timeoApiUrl() || !token) return { error: "Timi's server isn't set up yet." };
  const res = await timeoApi(path, token, init).catch(() => null);
  if (!res) return { error: "Timi's server can't be reached. Try again." };
  if (!res.ok) return { error: (await res.text()).slice(0, 200) || "Something went wrong" };
  return { res };
}

export async function saveAiKey(fd: FormData): Promise<KeyResult> {
  const key = String(fd.get("key") ?? "").trim();
  if (!key) return { error: "Paste your key" };
  const r = await call("/v1/ai-key", { method: "PUT", body: JSON.stringify({ key }) });
  if (r.error) return { error: r.error };
  refresh();
  return { ok: true };
}

export async function testAiKey(): Promise<KeyResult> {
  const r = await call("/v1/ai-key/test", { method: "POST" });
  if (r.error) return { error: r.error };
  const body = (await r.res!.json()) as { ok: boolean; reason: string | null };
  refresh();
  return body.ok ? { ok: true, message: "Your key works." } : { error: body.reason ?? "Claude didn't accept this key." };
}

export async function removeAiKey(): Promise<KeyResult> {
  const r = await call("/v1/ai-key", { method: "DELETE" });
  if (r.error) return { error: r.error };
  refresh();
  return { ok: true };
}
