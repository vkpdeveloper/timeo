import { after } from "next/server";
import { executeRun } from "@/lib/ai/background";
import { listRuns, startRun } from "@/lib/ai/runs";
import { getUser, sessionToken } from "@/lib/auth";
import { timeoApi, timeoApiUrl } from "@/lib/timeo-api";

// Without the Timeo server, runs keep going after the response (Vercel waitUntil via `after`).
export const maxDuration = 300;

/** Start a background assistant run: { id?, text } → { id }. */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const body = await req.text();

  // With the Timeo server set up, it creates the run and its worker runs it.
  if (timeoApiUrl()) {
    const token = await sessionToken();
    const res = await timeoApi("/v1/assistant/runs", token!, { method: "POST", body }).catch(() => null);
    if (!res) return new Response("Timi's server can't be reached. Try again.", { status: 502 });
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "text/plain" } });
  }

  let parsed: { id?: unknown; text?: unknown } | null = null;
  try {
    parsed = JSON.parse(body);
  } catch {}
  const started = await startRun(user.id, parsed);
  if (!started.ok) return new Response(started.message, { status: started.status });
  after(() => executeRun(user, started.id));
  return Response.json({ id: started.id });
}

/** Recent history, newest last. */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  return Response.json({ runs: await listRuns(user.id, new URL(req.url).searchParams.get("limit")) });
}
