import { pollRun } from "@timeo/core/ai/runs";
import { getUser } from "@/lib/auth";

/** Poll one run. Polling marks it as watched, so no push is sent while the app is open. */
export async function GET(_req: Request, ctx: RouteContext<"/api/assistant/runs/[id]">) {
  const user = await getUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const run = await pollRun(user.id, (await ctx.params).id);
  if (!run) return new Response("Not found", { status: 404 });
  return Response.json(run);
}
