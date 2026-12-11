import "server-only";
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { db, t } from "@timeo/db";
import { hashToken, SESSION_COOKIE, userFromToken, type CurrentUser } from "@timeo/core/session";

export { SESSION_COOKIE, type CurrentUser };

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const SESSION_DAYS = 60;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

let dummyHash: Promise<string> | undefined;

/** Burns the same scrypt time as a real check, so login timing does not
 * reveal whether an account exists. Always false in effect. */
export async function verifyPasswordDummy(password: string): Promise<void> {
  dummyHash ??= hashPassword(randomBytes(16).toString("base64"));
  await verifyPassword(password, await dummyHash);
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltB64, keyB64] = stored.split("$");
  if (scheme !== "scrypt" || !saltB64 || !keyB64) return false;
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(expected, actual);
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_DAYS * 86_400_000;
  await db.insert(t.sessions).values({ id: hashToken(token), userId, expiresAt });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresAt),
  });
}

export const RESET_MINUTES = 10;

/** A fresh reset link token for the user; earlier links stop working. */
export async function createPasswordReset(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.batch([
    db.delete(t.passwordResets).where(eq(t.passwordResets.userId, userId)),
    db.insert(t.passwordResets).values({ id: hashToken(token), userId, expiresAt: Date.now() + RESET_MINUTES * 60_000 }),
  ]);
  return token;
}

/** Whether a reset link still works, without using it up. */
export async function peekPasswordReset(token: string) {
  const row = await db
    .select({ userId: t.passwordResets.userId })
    .from(t.passwordResets)
    .where(and(eq(t.passwordResets.id, hashToken(token)), gt(t.passwordResets.expiresAt, Date.now())))
    .get();
  return row ?? null;
}

/** Uses up a reset link and returns its user, or null when it's expired or already used. Atomic, so a
 * link can't be used twice. */
export async function consumePasswordReset(token: string) {
  const [row] = await db
    .delete(t.passwordResets)
    .where(and(eq(t.passwordResets.id, hashToken(token)), gt(t.passwordResets.expiresAt, Date.now())))
    .returning({ userId: t.passwordResets.userId });
  return row ?? null;
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.delete(t.sessions).where(eq(t.sessions.id, hashToken(token)));
  jar.delete(SESSION_COOKIE);
}

/** The signed-in user, or null. Deduplicated per request. */
export const getUser = cache(async (): Promise<CurrentUser | null> => userFromToken(await sessionToken()));

/** The raw session token from the cookie, for calls to the Timeo server on the user's behalf. */
export async function sessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** Use in pages and server actions: redirects to /login when signed out. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getUser();
  if (!user) redirect("/login");
  return user;
}
