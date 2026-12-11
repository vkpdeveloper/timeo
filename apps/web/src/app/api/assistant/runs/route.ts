import { listRuns } from "@timeo/core/ai/runs";
import { NO_SERVER_MESSAGE, NO_SERVER_STATUS } from "@timeo/core/ai/shared";
import { getUser, sessionToken } from "@/lib/auth";
import { timeoApi, timeoApiUrl } from "@/lib/timeo-api";

/**
 * Start a background assistant run: { id?, text } → { id }. Runs happen on the
 * Timeo server, the only place users' Claude keys can be opened, so this just
 * forwards the request there.
 */
export async function POST(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  if (!timeoApiUrl()) return new Response(NO_SERVER_MESSAGE, { status: NO_SERVER_STATUS });

  const token = await sessionToken();
  const res = await timeoApi("/v1/assistant/runs", token!, { method: "POST", body: await req.text() }).catch(() => null);
  if (!res) return new Response("Timi's server can't be reached. Try again.", { status: 502 });
  return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "text/plain" } });
}

/** Recent history, newest last. */
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  return Response.json({ runs: await listRuns(user.id, new URL(req.url).searchParams.get("limit")) });
}
