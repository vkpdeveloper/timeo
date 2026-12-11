"use client";

import { Trophy } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo } from "react";
import { springs, useReducedMotion } from "@/components/ui/motion";

/** A short buzz where the device supports it (Android). iPhone ignores it. */
export function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}

export type Moment = { id: number; name: string; set: string; detail: string };

const COLORS = ["var(--accent)", "var(--tint)", "var(--warn)", "var(--ink-2)"];

/** A small burst of dots from the middle of its box. Nothing with reduced motion. */
export function Burst({ seed, count = 16 }: { seed: number; count?: number }) {
  const reduce = useReducedMotion();
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        // deterministic per seed, so re-renders don't reshuffle mid-flight
        const r = Math.sin(seed * 97 + i * 13.37) * 10000;
        const rand = r - Math.floor(r);
        const angle = (i / count) * Math.PI * 2 + rand * 0.6;
        const dist = 46 + rand * 38;
        return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist * 0.7, size: 5 + Math.round(rand * 4), color: COLORS[i % COLORS.length] };
      }),
    [seed, count],
  );
  if (reduce) return null;
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
      {bits.map((b, i) => (
        <motion.span
          key={`${seed}-${i}`}
          className="absolute rounded-full"
          style={{ width: b.size, height: b.size, background: b.color }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 0.6 }}
          animate={{ x: b.x, y: b.y, opacity: 0, scale: 1 }}
          transition={{ duration: 0.9, ease: [0.2, 0.7, 0.3, 1] }}
        />
      ))}
    </span>
  );
}

/** "New best" banner under the header for a few seconds after a record set. */
export function PRToast({ moment, onDone }: { moment: Moment | null; onDone: () => void }) {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!moment) return;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [moment, onDone]);
  return (
    <>
      <span className="sr-only" aria-live="polite">
        {moment ? `New best: ${moment.name}, ${moment.set}` : ""}
      </span>
      <AnimatePresence>
        {moment && (
          <motion.div
            key={moment.id}
            initial={reduce ? { opacity: 0 } : { y: -24, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { y: -16, opacity: 0 }}
            transition={springs.snappy}
            className="pointer-events-none fixed inset-x-0 top-[calc(var(--safe-top)+64px)] z-50 px-3 lg:left-[84px]"
          >
            <div className="relative mx-auto flex max-w-[420px] items-center gap-3 rounded-[18px] border border-line-strong bg-surface px-4 py-3 shadow-float">
              <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                <Trophy className="size-5" strokeWidth={2.2} />
                <Burst seed={moment.id} />
              </span>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-accent">New best</div>
                <div className="tnum truncate text-[15px] font-medium text-ink">
                  {moment.name} · {moment.set}
                </div>
                <div className="text-[12.5px] text-ink-3">{moment.detail}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
