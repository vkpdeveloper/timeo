import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton, SubHeader } from "@/components/ui/primitives";
import { keyStatus } from "@timeo/core/ai/keys";
import { AI_MODEL_NAME } from "@timeo/core/ai/shared";
import { requireUser, sessionToken } from "@/lib/auth";
import { timeoApi, timeoApiUrl } from "@/lib/timeo-api";
import { AiKeySettings } from "./ai-key-settings";

export const metadata: Metadata = { title: "Assistant" };

export default function AiSettingsPage() {
  return (
    <>
      <SubHeader back="/app/settings" backLabel="Settings" title="Assistant" />
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-[16px]!" />}>
        <AiSettingsContent />
      </Suspense>
    </>
  );
}

/** What the server says about keys: whether it can store them. Null when the server isn't set up or can't be reached. */
async function serverInfo(): Promise<{ canSave: boolean } | null> {
  const token = await sessionToken();
  if (!timeoApiUrl() || !token) return null;
  const res = await timeoApi("/v1/ai-key", token).catch(() => null);
  if (!res?.ok) return null;
  return (await res.json()) as { canSave: boolean };
}

async function AiSettingsContent() {
  const user = await requireUser();
  // Only the last 4 characters are ever read here; the key itself stays sealed on the server.
  const [status, server] = await Promise.all([keyStatus(user.id), serverInfo()]);
  return (
    <AiKeySettings
      model={AI_MODEL_NAME}
      status={status}
      canSave={server?.canSave ?? false}
      connected={!!timeoApiUrl()}
      timezone={user.timezone}
    />
  );
}
