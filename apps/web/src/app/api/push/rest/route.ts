import { and, eq } from "drizzle-orm";
import { after } from "next/server";
import { db, t } from "@timeo/db";
import { getUser } from "@/lib/auth";
import { sendToUser } from "@timeo/core/push/send";
import { withDefaults } from "@timeo/core/push/types";

// The function stays alive (idle) through the rest, then sends "Rest over".
export const maxDuration = 300;

/** Longest rest that still gets a push; past this the function would time out. */
const MAX_SEC = 270;

const keyFor = (logId: string) => `rest:${logId}`;

/**
 * Rest timer push, for when the phone is locked and the page can't chime.
 * POST { logId, token, sec } schedules one (replacing any earlier one for the
 * workout); POST { logId, cancel: true } cancels. The row in notification_log
 * holds the live token, so a skipped, adjusted or on-screen rest never pushes.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  let body: { logId?: unknown; token?: unknown; sec?: unknown; cancel?: unknown };
  try {
    body = await req.json();
  } catch {
    return new Response("Bad request", { status: 400 });
  }
  const logId = typeof body.logId === "string" ? body.logId : null;
  if (!logId) return new Response("Bad request", { status: 400 });

  const log = await db
    .select({ id: t.workoutLogs.id, status: t.workoutLogs.status })
    .from(t.workoutLogs)
    .where(and(eq(t.workoutLogs.id, logId), eq(t.workoutLogs.userId, user.id)))
    .get();
  if (!log) return new Response("Not found", { status: 404 });

  const setToken = (token: string) =>
    db
      .insert(t.notificationLog)
      .values({ userId: user.id, key: keyFor(logId), title: "Rest over", body: token })
      .onConflictDoUpdate({ target: [t.notificationLog.userId, t.notificationLog.key], set: { body: token, sentAt: Date.now() } });

  if (body.cancel === true) {
    await setToken("cancelled");
    return Response.json({ scheduled: false });
  }

  const token = typeof body.token === "string" && /^[a-zA-Z0-9-]{8,64}$/.test(body.token) ? body.token : null;
  const sec = typeof body.sec === "number" && Number.isFinite(body.sec) ? Math.round(body.sec) : null;
  if (!token || sec == null) return new Response("Bad request", { status: 400 });

  const prefs = withDefaults((await db.select({ p: t.users.notifyPrefs }).from(t.users).where(eq(t.users.id, user.id)).get())?.p);
  if (log.status !== "in_progress" || !prefs.workout || sec < 5 || sec > MAX_SEC) {
    await setToken("cancelled");
    return Response.json({ scheduled: false });
  }

  await setToken(token);
  after(async () => {
    // A little past the end, so a page that is open can cancel first and chime itself.
    await new Promise((r) => setTimeout(r, sec * 1000 + 1500));
    const row = await db
      .select({ body: t.notificationLog.body })
      .from(t.notificationLog)
      .where(and(eq(t.notificationLog.userId, user.id), eq(t.notificationLog.key, keyFor(logId))))
      .get();
    if (row?.body !== token) return;
    const still = await db.select({ status: t.workoutLogs.status }).from(t.workoutLogs).where(eq(t.workoutLogs.id, logId)).get();
    if (still?.status !== "in_progress") return;
    await setToken("sent");
    await sendToUser(user.id, {
      title: "Rest over",
      body: "Time for your next set.",
      url: `/app/fitness/workout/${logId}`,
      tag: `rest-${logId}`,
    });
  });
  return Response.json({ scheduled: true });
}
