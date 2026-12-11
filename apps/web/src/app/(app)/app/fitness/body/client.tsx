"use client";

import { Plus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useOptimistic, useState, useTransition } from "react";
import { deleteBodyMetric } from "@/actions/health";
import { WeighInSheet } from "@/components/forms/sheets";
import { Button } from "@/components/ui/button";
import { listItem } from "@/components/ui/motion";
import type { BodyMetric } from "@timeo/db/schema";
import { formatMonthDay, formatWeekdayShort } from "@timeo/core/dates";
import { fmtKg } from "@timeo/core/fitness-math";
import { ConfirmDelete } from "../_components/confirm-delete";
import { ErrorNote, useActionError } from "../_components/day-actions";

export function WeighInButton({ today, lastWeight }: { today: string; lastWeight?: number | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="accent" size="lg" onClick={() => setOpen(true)}>
        <Plus className="size-4" /> Weigh-in
      </Button>
      <WeighInSheet open={open} onClose={() => setOpen(false)} today={today} lastWeight={lastWeight} />
    </>
  );
}

export function BodyEntries({ entries }: { entries: BodyMetric[] }) {
  const [list, remove] = useOptimistic(entries, (l, id: string) => l.filter((e) => e.id !== id));
  const [, start] = useTransition();
  const { error, attempt } = useActionError();
  return (
    <>
      <div className="card card-list overflow-hidden">
        <AnimatePresence initial={false}>
        {list.map((e) => (
          <motion.div key={e.id} {...listItem} className="flex min-h-[52px] items-center gap-3 py-1 pr-1.5 pl-4">
            <div className="w-24 shrink-0 text-[13px] text-ink-3">
              {formatWeekdayShort(e.date)}, {formatMonthDay(e.date)}
            </div>
            <div className="tnum min-w-0 flex-1 text-[15px] text-ink">
              {e.weightKg != null && (
                <>
                  <span className="font-semibold">{fmtKg(e.weightKg)}</span>
                  <span className="text-ink-3"> kg</span>
                </>
              )}
              {(e.bodyFatPct != null || e.waistCm != null) && (
                <span className="text-[12.5px] text-ink-3">
                  {e.bodyFatPct != null && ` · ${e.bodyFatPct}%`}
                  {e.waistCm != null && ` · ${e.waistCm} cm`}
                </span>
              )}
            </div>
            <ConfirmDelete
              label="Delete entry"
              onDelete={() =>
                start(() =>
                  attempt(async () => {
                    remove(e.id);
                    await deleteBodyMetric(e.id);
                  }),
                )
              }
            />
          </motion.div>
        ))}
        </AnimatePresence>
      </div>
      <ErrorNote error={error} className="mt-2 px-1" />
    </>
  );
}
