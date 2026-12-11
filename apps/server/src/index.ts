import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie } from "hono/cookie";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { listRuns, pollRun, startRun } from "@timeo/core/ai/runs";
import { verifyKey } from "@timeo/core/ai/claude";
import { AiKeyError, canUseUserKeys, keyStatus, markKeyVerified, normalizeKey, removeUserKey, saveUserKey, userKey } from "@timeo/core/ai/keys";
import { SESSION_COOKIE, userFromToken, type CurrentUser } from "@timeo/core/session";
import { env, warnAboutEnv } from "@timeo/jobs/env";
import { assistantQueue } from "@timeo/jobs/queues";

/*
 * The Timeo API. The Next app on Vercel calls it with the user's session token
 * as a bearer token (apps/web/src/lib/timeo-api.ts); a browser on an allowed origin can
 * also call it with the session cookie. Sessions live in the shared Turso
 * database, so a session is valid in both places.
 */

type Env = { Variables: { user: CurrentUser } };
const app = new Hono<Env>();

app.use(secureHeaders());
app.use(
  "/v1/*",
  cors({ origin: env.APP_ORIGINS, credentials: true, allowHeaders: ["authorization", "content-type"], allowMethods: ["GET", "POST", "PUT", "DELETE"] }),
);
app.use("/v1/*", bodyLimit({ maxSize: 16 * 1024 }));

app.get("/health", async (c) => {
  // Counting jobs is a cheap round trip to Redis.
  const redis = await Promise.race([
    assistantQueue.getJobCounts("waiting").then(() => true, () => false),
    new Promise<boolean>((r) => setTimeout(() => r(false), 2000)),
  ]);
  return c.json({ ok: redis, redis }, redis ? 200 : 503);
});

app.use("/v1/*", async (c, next) => {
  const auth = c.req.header("authorization");
  const token = auth?.startsWith("Bearer ") ? auth.slice(7).trim() : getCookie(c, SESSION_COOKIE);
  const user = await userFromToken(token);
  if (!user) return c.text("Unauthorized", 401);
  c.set("user", user);
  await next();
});

app.get("/v1/me", (c) => {
  const { id, name, timezone, today } = c.get("user");
  return c.json({ id, name, timezone, today });
});

// ── Timi runs ──────────────────────────────────────────────────────────────

app.post("/v1/assistant/runs", async (c) => {
  const user = c.get("user");
  const body = (await c.req.json().catch(() => null)) as { id?: unknown; text?: unknown } | null;
  const started = await startRun(user.id, body);
  if (!started.ok) return c.text(started.message, started.status);
  await assistantQueue.add("run", { userId: user.id, runId: started.id }, { jobId: started.id });
  return c.json({ id: started.id });
});

app.get("/v1/assistant/runs", async (c) => c.json({ runs: await listRuns(c.get("user").id, c.req.query("limit") ?? null) }));

app.get("/v1/assistant/runs/:id", async (c) => {
  const run = await pollRun(c.get("user").id, c.req.param("id"));
  return run ? c.json(run) : c.text("Not found", 404);
});

// ── The user's own Claude key ──────────────────────────────────────────────
// The key goes in once, is checked with Claude, then sealed (src/lib/ai/keys.ts).
// No response ever includes it; status shows the last 4 characters only.

/** Saving and testing call Claude, so each user gets a few tries an hour. */
const keyTries = new Map<string, number[]>();
function tooManyKeyTries(userId: string) {
  const now = Date.now();
  const recent = (keyTries.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  recent.push(now);
  keyTries.set(userId, recent);
  return recent.length > 10;
}

const keyInfo = async (userId: string) => ({ ...(await keyStatus(userId)), canSave: canUseUserKeys() });

app.get("/v1/ai-key", async (c) => c.json(await keyInfo(c.get("user").id)));

app.put("/v1/ai-key", async (c) => {
  const user = c.get("user");
  if (tooManyKeyTries(user.id)) return c.text("Too many tries. Wait an hour.", 429);
  try {
    if (!canUseUserKeys()) throw new AiKeyError("This server can't store keys yet.");
    const key = normalizeKey(((await c.req.json().catch(() => null)) as { key?: unknown } | null)?.key);
    const check = await verifyKey(key);
    if (!check.ok) return c.text(check.reason, 400);
    await saveUserKey(user.id, key, Date.now());
    return c.json(await keyInfo(user.id));
  } catch (e) {
    if (e instanceof AiKeyError) return c.text(e.message, 400);
    throw e;
  }
});

app.post("/v1/ai-key/test", async (c) => {
  const user = c.get("user");
  if (tooManyKeyTries(user.id)) return c.text("Too many tries. Wait an hour.", 429);
  const key = await userKey(user.id);
  if (!key) return c.text("No key saved.", 404);
  const check = await verifyKey(key);
  await markKeyVerified(user.id, check.ok);
  return c.json({ ...(await keyInfo(user.id)), ok: check.ok, reason: check.ok ? null : check.reason });
});

app.delete("/v1/ai-key", async (c) => {
  const user = c.get("user");
  await removeUserKey(user.id);
  return c.json(await keyInfo(user.id));
});

app.onError((e, c) => {
  console.error("[api]", c.req.method, c.req.path, e);
  return c.text("Something went wrong", 500);
});

warnAboutEnv("api");
// Bun serves HTTP itself; with TLS_CERT_FILE and TLS_KEY_FILE it serves HTTPS too. No proxy container.
const tls = env.TLS_CERT_FILE && env.TLS_KEY_FILE ? { cert: Bun.file(env.TLS_CERT_FILE), key: Bun.file(env.TLS_KEY_FILE) } : undefined;
const server = Bun.serve({ port: env.PORT, fetch: app.fetch, tls });
console.log(`[api] listening on ${tls ? "https" : "http"} :${server.port}`);

for (const sig of ["SIGTERM", "SIGINT"] as const)
  process.on(sig, async () => {
    await server.stop();
    await assistantQueue.close();
    process.exit(0);
  });
