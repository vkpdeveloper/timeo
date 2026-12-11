"use client";

import { ChevronDown, Loader2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, useTransition } from "react";
import { createBlock } from "@/actions/blocks";
import { cn } from "@/lib/cn";
import { colorVar } from "@timeo/core/colors";
import { formatDuration, toTimeInput } from "@timeo/core/dates";
import { usePlan } from "./plan-provider";
import type { GoalInfo, UnscheduledTask } from "./types";

const KEY = "timeo.plan.tray";

export function UnscheduledTray({ date, tasks, goals }: { date: string; tasks: UnscheduledTask[]; goals: GoalInfo[] }) {
  const [open, setOpen] = useState(true);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- restore a per-viewer preference after hydration
      if (localStorage.getItem(KEY) === "closed") setOpen(false);
    } catch {}
  }, []);

  if (tasks.length === 0) return null;
  const goalById = new Map(goals.map((g) => [g.id, g]));

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(KEY, next ? "open" : "closed");
    } catch {}
  };

  return (
    <section className="card mt-4 overflow-hidden">
      <button type="button" onClick={toggle} className="tap flex w-full items-center gap-2.5 px-4 py-3 text-left" aria-expanded={open}>
        <span className="text-[14px] font-semibold tracking-tight text-ink">Unscheduled</span>
        <span className="tnum grid h-5 min-w-5 place-items-center rounded-full bg-sunken px-1.5 text-[11.5px] font-semibold text-ink-2">
          {tasks.length}
        </span>
        <span className="ml-auto text-[12.5px] text-ink-3">{open ? "" : "Give these a time"}</span>
        <ChevronDown className={cn("size-4 text-ink-3 transition-transform duration-200", open && "rotate-180")} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: "spring", damping: 34, stiffness: 380 }}
            className="overflow-hidden"
          >
            <ul className="border-t border-line">
              {tasks.map((task) => (
                <TrayRow key={task.id} date={date} task={task} goal={task.goalId ? goalById.get(task.goalId) : undefined} />
              ))}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/**
 * One task. With a free slot, Schedule puts it there straight away and the title opens the sheet to pick
 * another time; without one, Schedule opens the sheet.
 */
function TrayRow({ date, task, goal }: { date: string; task: UnscheduledTask; goal: GoalInfo | undefined }) {
  const { openNew } = usePlan();
  const [pending, start] = useTransition();
  const minutes = task.estimateMin ?? 60;
  const slot = task.slot;

  const openSheet = () =>
    openNew({
      date,
      start: slot?.start ?? 9 * 60,
      end: slot?.end ?? 9 * 60 + minutes,
      title: task.title,
      goalId: task.goalId ?? undefined,
      taskId: task.id,
    });

  const scheduleAtSlot = () => {
    if (!slot) return;
    const fd = new FormData();
    fd.set("title", task.title);
    fd.set("date", date);
    fd.set("start", toTimeInput(slot.start));
    // a slot that runs to midnight ends at 00:00, which createBlock reads as 24:00
    fd.set("end", toTimeInput(slot.end % (24 * 60)));
    if (task.goalId) fd.set("goalId", task.goalId);
    fd.set("taskId", task.id);
    start(async () => {
      try {
        await createBlock(fd);
      } catch {
        // didn't save: open the sheet with the same details so nothing is lost
        openSheet();
      }
    });
  };

  const info = (
    <>
      <span className="block truncate text-[14px] font-medium text-ink">{task.title}</span>
      <span className="tnum block truncate text-[12px] text-ink-3">
        {task.overdue && <span className="font-medium text-warn">Overdue, </span>}
        {formatDuration(minutes)}
        {slot && (
          <>
            {", free at "}
            <span className="mono">{toTimeInput(slot.start)}</span>
          </>
        )}
      </span>
    </>
  );

  return (
    <li className="flex items-center gap-3 px-4 py-2.5 [&:not(:last-child)]:border-b [&:not(:last-child)]:border-line">
      <span className="size-2 shrink-0 rounded-full" style={{ background: goal ? colorVar(goal.color) : "var(--line-strong)" }} />
      {slot ? (
        <button
          type="button"
          onClick={openSheet}
          aria-label={`${task.title}, choose a time`}
          className="tap -my-1 min-h-11 min-w-0 flex-1 py-1 text-left"
        >
          {info}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{info}</div>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={slot ? scheduleAtSlot : openSheet}
        aria-label={slot ? `Schedule ${task.title} at ${toTimeInput(slot.start)}` : `Schedule ${task.title}`}
        className="tap inline-flex h-11 shrink-0 items-center gap-1.5 px-2 text-[13.5px] font-semibold text-accent disabled:opacity-60"
      >
        {pending && <Loader2 className="size-3.5 animate-spin" />}
        {slot ? (
          <>
            Schedule <span className="mono">{toTimeInput(slot.start)}</span>
          </>
        ) : (
          "Schedule"
        )}
      </button>
    </li>
  );
}
