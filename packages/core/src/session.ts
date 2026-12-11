import "server-only";
import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, t } from "@timeo/db";
import { todayIn } from "./dates";

/*
 * Session lookups with no Next.js imports, so the Timeo server (server/) and the
 * Next app share one way to turn a session token into a user.
 */

export const SESSION_COOKIE = "timeo_session";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  timezone: string;
  dayStartMin: number;
  dayEndMin: number;
  today: string;
};

const userColumns = {
  id: t.users.id,
  name: t.users.name,
  email: t.users.email,
  timezone: t.users.timezone,
  dayStartMin: t.users.dayStartMin,
  dayEndMin: t.users.dayEndMin,
};

type UserRow = { [K in keyof typeof userColumns]: (typeof t.users.$inferSelect)[K] };

const toCurrent = (row: UserRow): CurrentUser => ({
  id: row.id,
  name: row.name,
  email: row.email,
  timezone: row.timezone,
  dayStartMin: row.dayStartMin,
  dayEndMin: row.dayEndMin,
  today: todayIn(row.timezone),
});

/** The user a session token (cookie value or bearer token) belongs to, or null when it's unknown or expired. */
export async function userFromToken(token: string | null | undefined): Promise<CurrentUser | null> {
  if (!token) return null;
  const row = await db
    .select({ ...userColumns, expiresAt: t.sessions.expiresAt })
    .from(t.sessions)
    .innerJoin(t.users, eq(t.users.id, t.sessions.userId))
    .where(eq(t.sessions.id, hashToken(token)))
    .get();
  if (!row || row.expiresAt < Date.now()) return null;
  return toCurrent(row);
}

/** A user by id, for background jobs that run without a session. */
export async function userById(id: string): Promise<CurrentUser | null> {
  const row = await db.select(userColumns).from(t.users).where(eq(t.users.id, id)).get();
  return row ? toCurrent(row) : null;
}
