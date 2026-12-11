import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, t } from "@timeo/db";
import { NEEDS_KEY_MESSAGE, type AiKeyStatus } from "./shared";

/*
 * Users' own Claude API keys, sealed with AES-256-GCM.
 *
 * - The master key is AI_KEY_ENCRYPTION_KEY (32 random bytes, base64). Only the
 *   Timeo server has it, so only the server can seal or open a key. The Next app
 *   on Vercel never gets it and never sees a key after it's saved.
 * - Each key gets a fresh 12-byte IV, and the user id is bound in as additional
 *   data, so a sealed key copied onto another user's row won't open.
 * - Apps only ever see the last 4 characters.
 */

export class AiKeyError extends Error {}

const AAD = (userId: string) => Buffer.from(`timeo:user_ai_keys:${userId}`);

/** The master key, or null when this process isn't allowed to touch user keys. */
function masterKey(): Buffer | null {
  const raw = process.env.AI_KEY_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("AI_KEY_ENCRYPTION_KEY must be 32 bytes, base64 encoded");
  return key;
}

/** True only on the Timeo server, where user keys can be sealed and opened. */
export const canUseUserKeys = () => masterKey() !== null;

function requireMasterKey() {
  const key = masterKey();
  if (!key) throw new AiKeyError("Your own Claude key needs the Timeo server, which isn't set up.");
  return key;
}

export function sealKey(userId: string, plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", requireMasterKey(), iv);
  cipher.setAAD(AAD(userId));
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { ciphertext: ciphertext.toString("base64"), iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64") };
}

export function openKey(userId: string, sealed: { ciphertext: string; iv: string; tag: string }) {
  const decipher = createDecipheriv("aes-256-gcm", requireMasterKey(), Buffer.from(sealed.iv, "base64"));
  decipher.setAAD(AAD(userId));
  decipher.setAuthTag(Buffer.from(sealed.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(sealed.ciphertext, "base64")), decipher.final()]).toString("utf8");
}

/** Cheap shape check before we spend a request on it. */
export function normalizeKey(input: unknown): string {
  const key = typeof input === "string" ? input.trim() : "";
  if (!/^sk-ant-[\w-]{20,300}$/.test(key)) throw new AiKeyError("That doesn't look like a Claude API key. It starts with sk-ant-.");
  return key;
}

export async function keyStatus(userId: string): Promise<AiKeyStatus> {
  const row = await db
    .select({ last4: t.userAiKeys.last4, verifiedAt: t.userAiKeys.verifiedAt })
    .from(t.userAiKeys)
    .where(eq(t.userAiKeys.userId, userId))
    .get()
    // Before migration 0010 runs the table doesn't exist yet: show "no key" rather than an error page.
    .catch((e: unknown) => {
      if (/no such table/i.test(String((e as { cause?: unknown })?.cause ?? e))) return undefined;
      throw e;
    });
  return { hasKey: !!row, last4: row?.last4 ?? null, verifiedAt: row?.verifiedAt ?? null };
}

export async function saveUserKey(userId: string, plain: string, verifiedAt: number) {
  const sealed = sealKey(userId, plain);
  const values = { ...sealed, last4: plain.slice(-4), verifiedAt, createdAt: Date.now() };
  await db
    .insert(t.userAiKeys)
    .values({ userId, provider: "anthropic", ...values })
    .onConflictDoUpdate({ target: t.userAiKeys.userId, set: values });
}

export async function markKeyVerified(userId: string, ok: boolean) {
  await db
    .update(t.userAiKeys)
    .set({ verifiedAt: ok ? Date.now() : null })
    .where(eq(t.userAiKeys.userId, userId));
}

export async function removeUserKey(userId: string) {
  await db.delete(t.userAiKeys).where(eq(t.userAiKeys.userId, userId));
}

/** The user's own key, opened. Null when they have none or this process can't open keys. */
export async function userKey(userId: string): Promise<string | null> {
  if (!canUseUserKeys()) return null;
  const row = await db.select().from(t.userAiKeys).where(eq(t.userAiKeys.userId, userId)).get();
  return row ? openKey(userId, row) : null;
}

/** Whether this user has saved a key. Every AI feature checks this before it queues work. */
export async function hasUserKey(userId: string): Promise<boolean> {
  const row = await db.select({ userId: t.userAiKeys.userId }).from(t.userAiKeys).where(eq(t.userAiKeys.userId, userId)).get();
  return !!row;
}

/**
 * The key a run uses. There is no app-wide key: every user brings their own,
 * and Timi and every agent skip users who haven't added one.
 */
export async function resolveApiKey(userId: string): Promise<string> {
  const own = await userKey(userId);
  if (!own) throw new AiKeyError(NEEDS_KEY_MESSAGE);
  return own;
}
