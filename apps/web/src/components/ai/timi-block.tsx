"use client";

import { ArrowUpRight, X } from "lucide-react";
import Link from "next/link";
import { dismissTimiBlock, type TimiBlock } from "@/lib/ai/runs-client";
import { cn } from "@/lib/cn";
import { Timi } from "./timi";

const TITLE: Record<TimiBlock["reason"], string> = {
  "needs-key": "Timi needs your Claude key",
  "no-server": "Timi isn't connected yet",
};

const BODY: Record<TimiBlock["reason"], string> = {
  "needs-key": "Timi runs on your own Claude account. Add an API key in Settings → Assistant and try again.",
  "no-server": "Timi starts working once Timeo's server is live. Everything else works as usual.",
};

/**
 * Why Timi can't run, with the one step that fixes it. Shown as a floating card
 * after a refused send anywhere in the app, and in place on the Timi screen.
 */
export function TimiBlockNotice({ block, onDismiss, className }: { block: TimiBlock; onDismiss?: () => void; className?: string }) {
  return (
    <div role="status" className={cn("card w-full p-3.5", className)}>
      <div className="flex items-start gap-3">
        <Timi size={36} mood="error" className="-my-0.5" />
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-ink">{TITLE[block.reason]}</div>
          <p className="text-[13px] leading-snug text-ink-2">{BODY[block.reason]}</p>
        </div>
        {onDismiss && (
          <button
            type="button"
            aria-label="Dismiss"
            onClick={onDismiss}
            className="tap relative -mt-2 -mr-2 grid size-10 place-items-center rounded-full text-ink-3 before:absolute before:-inset-1 before:content-[''] hover:bg-sunken"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      {block.reason === "needs-key" && (
        <div className="mt-2.5 flex justify-end">
          <Link
            href="/app/settings/ai"
            onClick={dismissTimiBlock}
            className="tap relative inline-flex h-9 items-center gap-1 rounded-full bg-ink px-3.5 text-[13px] font-medium text-bg before:absolute before:-inset-1.5 before:content-['']"
          >
            Add key <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
