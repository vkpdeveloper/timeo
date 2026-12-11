import { env } from "@timeo/jobs/env";
import { assistantQueue, systemQueue } from "@timeo/jobs/queues";

/*
 * Puts the recurring jobs in Redis. BullMQ fires them; a worker runs them.
 * Safe to restart or run twice: each schedule is upserted by its id.
 * Later phases add the background agents' schedules here.
 */

const schedules = [
  // Same cadence as the old Cloudflare cron. notification_log dedupes, so both can run during the switch.
  { id: "reminders", every: 5 * 60_000 },
  { id: "stale-runs", every: 60_000 },
];

for (const s of schedules) await systemQueue.upsertJobScheduler(s.id, { every: s.every }, { name: s.id });
console.log(`[scheduler] ${schedules.map((s) => s.id).join(", ")} scheduled (${env.NODE_ENV})`);
// Close both queues (importing the module opens both), so the process exits.
await Promise.all([systemQueue.close(), assistantQueue.close()]);
