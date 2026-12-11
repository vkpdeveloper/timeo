"use client";

import { ArrowDown, ArrowUp, CircleAlert, LineChart, Repeat, Trash2, Trophy } from "lucide-react";
import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, Segmented, Textarea } from "@/components/ui/controls";
import { CountUp } from "@/components/ui/motion";
import { Stat, StatStrip } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { tint } from "@timeo/core/colors";
import { formatDuration } from "@timeo/core/dates";
import { fmtVolume, type ExerciseOption } from "@timeo/core/fitness-math";
import { ConfirmDelete } from "../../_components/confirm-delete";
import { isNextSignal } from "../../_components/day-actions";
import { discardWorkout, finishWorkout } from "./actions";
import { clearDraft } from "./draft";
import { Burst } from "./celebrate";
import type { LSet } from "./logger";

export { ExercisePicker } from "../../_components/exercise-picker";

export type PR = { name: string; set: string; detail: string };

function MenuItem({
  icon,
  children,
  onClick,
  href,
  danger,
  disabled,
}: {
  icon: ReactNode;
  children: ReactNode;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  disabled?: boolean;
}) {
  const cls = cn(
    "tap flex h-14 w-full items-center gap-3.5 border-b border-line px-1 text-left text-[16px] font-medium last:border-0 disabled:opacity-35 [&_svg]:size-[19px]",
    "text-ink",
  );
  return href ? (
    <Link href={href} className={cls}>
      <span className="text-ink-3">{icon}</span>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} disabled={disabled} className={cls}>
      <span className={danger ? "text-ink-2" : "text-ink-3"}>{icon}</span>
      {children}
    </button>
  );
}

export function ExerciseMenu({
  open,
  onClose,
  exercise,
  canUp,
  canDown,
  onUp,
  onDown,
  onReplace,
  onRemove,
}: {
  open: boolean;
  onClose: () => void;
  exercise?: ExerciseOption;
  canUp: boolean;
  canDown: boolean;
  onUp: () => void;
  onDown: () => void;
  onReplace: () => void;
  onRemove: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const close = () => {
    setConfirm(false);
    onClose();
  };
  const run = (fn: () => void) => () => {
    fn();
    close();
  };
  return (
    <Sheet open={open} onClose={close} title={exercise?.name ?? "Exercise"}>
      <div className="pb-2">
        <MenuItem icon={<Repeat />} onClick={run(onReplace)}>Replace exercise</MenuItem>
        <MenuItem icon={<ArrowUp />} onClick={run(onUp)} disabled={!canUp}>Move up</MenuItem>
        <MenuItem icon={<ArrowDown />} onClick={run(onDown)} disabled={!canDown}>Move down</MenuItem>
        {exercise && (
          <MenuItem icon={<LineChart />} href={`/app/fitness/exercises/${exercise.id}`}>Progress and history</MenuItem>
        )}
        <MenuItem
          icon={<Trash2 />}
          danger
          onClick={() => (confirm ? run(onRemove)() : setConfirm(true))}
        >
          {confirm ? "Tap again to remove all its sets" : "Remove exercise"}
        </MenuItem>
      </div>
    </Sheet>
  );
}

export function SetMenu({
  open,
  onClose,
  set,
  exerciseName,
  onWarmup,
  onNote,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  set?: LSet;
  exerciseName: string;
  onWarmup: (w: boolean) => void;
  onNote: (note: string) => void;
  onDelete: () => void;
}) {
  // The note being typed, kept by set id and saved when the sheet closes.
  const [draft, setDraft] = useState<{ id: string; note: string } | null>(null);
  const note = set && draft?.id === set.id ? draft.note : (set?.note ?? "");
  const saveNote = () => {
    if (set && draft?.id === set.id && draft.note !== set.note) onNote(draft.note);
    setDraft(null);
  };
  const close = () => {
    saveNote();
    onClose();
  };
  return (
    <Sheet open={open} onClose={close} title={exerciseName} description="Set options">
      {set && (
        <div key={set.id} className="pb-1">
          <Field label="Type">
            <Segmented
              value={set.warmup ? "warmup" : "working"}
              onChange={(v) => onWarmup(v === "warmup")}
              options={[
                { value: "working", label: "Working set" },
                { value: "warmup", label: "Warm-up" },
              ]}
            />
          </Field>
          <Field label="Note">
            <Textarea
              rows={2}
              value={note}
              placeholder="e.g. Last rep with a slight cheat"
              onChange={(e) => setDraft({ id: set.id, note: e.target.value })}
              onBlur={saveNote}
            />
          </Field>
          <div className="flex gap-2.5">
            <ConfirmDelete label="Delete set" large onDelete={onDelete} />
            <Button type="button" size="lg" className="flex-1" onClick={close}>
              Done
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}

const FEELINGS = [
  { value: "1", label: "Rough" },
  { value: "2", label: "Meh" },
  { value: "3", label: "Okay" },
  { value: "4", label: "Good" },
  { value: "5", label: "Great" },
];

export function FinishSheet({
  open,
  onClose,
  logId,
  editing,
  durationSec,
  workingSets,
  volume,
  undone,
  filled,
  onKeepFilled,
  prs,
  compare,
  defaultFeeling,
  defaultNotes,
  flush,
  color,
}: {
  color: string;
  open: boolean;
  onClose: () => void;
  logId: string;
  editing: boolean;
  durationSec: number | null;
  workingSets: number;
  volume: number;
  undone: number;
  /** Unticked sets that have weight or reps typed in. */
  filled: number;
  onKeepFilled: () => void;
  prs: PR[];
  /** Volume today and last time, on the exercises both sessions share. */
  compare: { now: number; before: number } | null;
  defaultFeeling: number | null;
  defaultNotes: string | null;
  flush: () => Promise<void>;
}) {
  const [feeling, setFeeling] = useState<string | null>(defaultFeeling ? String(defaultFeeling) : null);
  const [notes, setNotes] = useState(defaultNotes ?? "");
  const [pending, start] = useTransition();
  const [discarding, startDiscard] = useTransition();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const discard = () =>
    startDiscard(async () => {
      setError(null);
      try {
        await discardWorkout(logId);
        clearDraft(logId);
      } catch (e) {
        if (isNextSignal(e)) {
          clearDraft(logId);
          throw e; // redirect
        }
        setError("That didn't delete. Try again.");
      }
    });

  const finish = () =>
    start(async () => {
      setError(null);
      try {
        await flush();
        clearDraft(logId);
        await finishWorkout(logId, { feeling: feeling ? Number(feeling) : null, notes });
      } catch (e) {
        if (isNextSignal(e)) throw e; // redirect
        setError("Could not save. Check your connection and try again.");
      }
    });

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? "Save session" : "Finish workout"}
      footer={
        <Button size="lg" variant="accent" loading={pending} onClick={finish} style={tint(color)}>
          {editing ? "Save" : "Finish workout"}
        </Button>
      }
    >
      <StatStrip card>
        <Stat label="time" value={durationSec == null ? "—" : durationSec < 60 ? "<1m" : formatDuration(durationSec / 60)} />
        <Stat label="working sets" value={<CountUp value={workingSets} />} />
        <Stat label="volume" value={volume ? fmtVolume(volume) : "—"} />
      </StatStrip>
      {compare && !editing ? (
        <VolumeCompare now={compare.now} before={compare.before} />
      ) : (
        <p className="mt-2 px-1 text-[12px] text-ink-3">Volume counts sets with known weight, as logged.</p>
      )}

      {prs.length > 0 && (
        <div className="relative mt-4 animate-pop rounded-[16px] bg-accent-soft p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-[13px] font-semibold text-accent">
            <span className="relative grid place-items-center">
              <Trophy className="size-4" />
              {open && <Burst seed={prs.length} count={12} />}
            </span>{" "}
            {prs.length === 1 ? "New best" : `${prs.length} new bests`}
          </div>
          <ul className="flex flex-col gap-1.5">
            {prs.map((p) => (
              <li key={p.name} className="flex items-baseline justify-between gap-3 text-[14px]">
                <span className="min-w-0 truncate font-medium text-ink">{p.name}</span>
                <span className="tnum shrink-0 text-ink-2">
                  {p.set} <span className="text-[12px] text-ink-3">· {p.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {undone > 0 && (
        <div className="mt-4 rounded-[12px] bg-warn-soft px-3.5 py-2.5 text-[13.5px] text-warn">
          <p>
            {undone} unticked {undone === 1 ? "set" : "sets"} will be dropped. Tick a set to keep it.
          </p>
          {filled > 0 && (
            <button
              type="button"
              onClick={onKeepFilled}
              className="tap -mx-1 mt-1 inline-flex h-11 items-center px-1 text-[14px] font-semibold underline decoration-warn/40 underline-offset-4"
            >
              Keep {filled} filled {filled === 1 ? "set" : "sets"}
            </button>
          )}
        </div>
      )}

      <Field label="How did it feel?" className="mt-5">
        <div className="grid grid-cols-5 gap-1.5">
          {FEELINGS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={feeling === f.value}
              onClick={() => setFeeling(feeling === f.value ? null : f.value)}
              className={cn(
                "tap flex h-14 flex-col items-center justify-center rounded-[12px] text-[12px] font-medium",
                feeling === f.value ? "bg-ink text-bg" : "bg-sunken text-ink-2",
              )}
            >
              <span className="tnum text-[16px]">{f.value}</span>
              {f.label}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Notes">
        <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Energy, form, anything to change next time" />
      </Field>
      {error && (
        <p role="alert" className="mb-3 flex items-start gap-2 text-[13.5px] leading-snug font-medium text-bad">
          <CircleAlert className="mt-px size-4 shrink-0" />
          {error}
        </p>
      )}

      <button
        type="button"
        disabled={discarding}
        onClick={() => (confirmDiscard ? discard() : setConfirmDiscard(true))}
        className="tap mt-1 h-11 w-full rounded-[12px] text-[14px] font-medium text-ink-2 hover:text-ink"
      >
        {discarding ? "Discarding…" : confirmDiscard ? "Tap again to delete this workout" : editing ? "Delete session" : "Discard workout"}
      </button>
    </Sheet>
  );
}

/** "+8% volume vs last time" on the exercises both sessions share. */
function VolumeCompare({ now, before }: { now: number; before: number }) {
  const pct = Math.round(((now - before) / before) * 100);
  const up = pct > 0;
  return (
    <p className="tnum mt-2 px-1 text-[13px] text-ink-3">
      <span className={cn("font-semibold", up ? "text-accent" : "text-ink-2")}>
        {pct === 0 ? "Same volume" : `${up ? "+" : "−"}${Math.abs(pct)}% volume`}
      </span>{" "}
      vs last time on these exercises ({fmtVolume(before)} then).
    </p>
  );
}
