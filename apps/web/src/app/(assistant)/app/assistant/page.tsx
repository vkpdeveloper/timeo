import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { Suspense } from "react";
import { Assistant } from "@/components/ai/assistant";
import { TodayPanel } from "@/components/ai/today-panel";
import { Skeleton } from "@/components/ui/primitives";
import { db, t } from "@timeo/db";
import { toClient } from "@timeo/core/ai/background";
import { keyStatus } from "@timeo/core/ai/keys";
import { NEEDS_KEY_MESSAGE, NO_SERVER_MESSAGE } from "@timeo/core/ai/shared";
import { timeoApiUrl } from "@/lib/timeo-api";
import { requireUser } from "@/lib/auth";
import { nowMinIn } from "@timeo/core/dates";
import { getDayBlocks, getGoalOptions, getTodayTasks } from "@timeo/core/queries";

export const metadata: Metadata = { title: "Timi" };

export default function AssistantPage() {
  return (
    <Suspense fallback={<AssistantSkeleton />}>
      <AssistantContent />
    </Suspense>
  );
}

async function AssistantContent() {
  const user = await requireUser();
  const [rows, key] = await Promise.all([
    db.select().from(t.aiCommands).where(eq(t.aiCommands.userId, user.id)).orderBy(desc(t.aiCommands.createdAt)).limit(40),
    keyStatus(user.id),
  ]);
  // Say why Timi can't run before they type, instead of after.
  const blocked = !timeoApiUrl()
    ? ({ reason: "no-server", message: NO_SERVER_MESSAGE } as const)
    : !key.hasKey
      ? ({ reason: "needs-key", message: NEEDS_KEY_MESSAGE } as const)
      : null;
  return (
    <Assistant
      blocked={blocked}
      timezone={user.timezone}
      initialRuns={rows.reverse().map(toClient)}
      today={
        <Suspense fallback={<TodaySkeleton />}>
          <Today />
        </Suspense>
      }
    />
  );
}

/** Today's plan and tasks, streamed beside the chat. */
async function Today() {
  const user = await requireUser();
  const [blocks, tasks, goals] = await Promise.all([
    getDayBlocks(user.id, user.today),
    getTodayTasks(user.id, user.today),
    getGoalOptions(user.id),
  ]);
  return <TodayPanel today={user.today} nowMin={nowMinIn(user.timezone)} blocks={blocks} tasks={tasks} goals={goals} />;
}

function TodaySkeleton() {
  return (
    <div className="space-y-2 p-2.5">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-24" />
      <Skeleton className="h-20" />
    </div>
  );
}

function AssistantSkeleton() {
  return (
    <div className="flex h-dvh flex-col px-4">
      <div className="h-14" />
      <div className="mx-auto mt-auto w-full max-w-[720px] pb-6">
        <Skeleton className="h-14 rounded-[22px]" />
      </div>
    </div>
  );
}
