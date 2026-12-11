import { Worker } from "bullmq";
import { executeRun } from "@/lib/ai/background";
import { failStaleRuns } from "@/lib/ai/runs";
import { runReminders } from "@/lib/push/reminders";
import { userById } from "@/lib/session";
import { env, warnAboutEnv } from "./env";
import { connection, QUEUES, type AssistantJob } from "./queues";

/*
 * Runs the jobs: Timi runs (assistant queue) and housekeeping (system queue).
 * Scale by running more of these; each takes WORKER_CONCURRENCY runs at once.
 */

const assistant = new Worker<AssistantJob>(
  QUEUES.assistant,
  async (job) => {
    const user = await userById(job.data.userId);
    if (user) await executeRun(user, job.data.runId);
  },
  // A run takes up to 4 minutes; the lock must outlast a slow model call.
  { connection, concurrency: env.WORKER_CONCURRENCY, lockDuration: 120_000 },
);

const system = new Worker(
  QUEUES.system,
  async (job) => {
    if (job.name === "reminders") return await runReminders();
    if (job.name === "stale-runs") return void (await failStaleRuns());
  },
  { connection, concurrency: 1 },
);

for (const w of [assistant, system]) w.on("failed", (job, e) => console.error(`[worker] ${w.name} ${job?.name} ${job?.id} failed:`, e.message));

warnAboutEnv("worker");
console.log(`[worker] up, ${env.WORKER_CONCURRENCY} runs at a time`);

for (const sig of ["SIGTERM", "SIGINT"] as const)
  process.on(sig, async () => {
    await Promise.all([assistant.close(), system.close()]);
    process.exit(0);
  });
