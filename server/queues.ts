import { Queue, type ConnectionOptions } from "bullmq";
import { env } from "./env";

/*
 * BullMQ queues on Redis.
 * - assistant: one job per Timi run ({ userId, runId }). Never retried, because
 *   tools write data and a retry could write it twice.
 * - system: housekeeping on a schedule (reminders every 5 minutes, dead runs).
 */

export const connection: ConnectionOptions = { url: env.REDIS_URL, maxRetriesPerRequest: null };

export type AssistantJob = { userId: string; runId: string };

export const QUEUES = { assistant: "assistant", system: "system" } as const;

export const assistantQueue = new Queue<AssistantJob>(QUEUES.assistant, {
  connection,
  defaultJobOptions: { attempts: 1, removeOnComplete: { age: 86_400, count: 1000 }, removeOnFail: { age: 7 * 86_400 } },
});

export const systemQueue = new Queue(QUEUES.system, {
  connection,
  defaultJobOptions: { attempts: 2, backoff: { type: "fixed", delay: 30_000 }, removeOnComplete: { count: 200 }, removeOnFail: { count: 500 } },
});
