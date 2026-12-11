"use client";

import {
  AlertCircle,
  ArrowDown,
  BookOpen,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Droplet,
  Dumbbell,
  Flag,
  ListChecks,
  Moon,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  Target,
  Undo2,
  UtensilsCrossed,
} from "lucide-react";
import { animate } from "motion/react";
import { nanoid } from "nanoid";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type ReactNode, type RefObject } from "react";
import { undoTell } from "@/actions/ai";
import { MessageResponse } from "@/components/ai-elements/message";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/shadcn/collapsible";
import { CardList } from "@/components/ui/primitives";
import { springs } from "@/components/ui/motion";
import { Sheet } from "@/components/ui/sheet";
import type { AiPart } from "@timeo/db/schema";
import { GUIDE_SUGGESTIONS } from "@/lib/ai/guide";
import { dismissTimiBlock, onRunFinished, startRun, useRuns, useTimiBlock, type TimiBlock } from "@/lib/ai/runs-client";
import { NEEDS_KEY_MESSAGE, type AssistantRun, type SavedItem } from "@timeo/core/ai/shared";
import { cn } from "@/lib/cn";
import { Timi } from "./timi";
import { Composer, type ComposerHandle, type SendOrigin } from "./composer";
import { TimiBlockNotice } from "./timi-block";

const ICONS: Record<string, typeof Check> = {
  dumbbell: Dumbbell,
  meal: UtensilsCrossed,
  water: Droplet,
  scale: Scale,
  moon: Moon,
  task: Check,
  check: Check,
  calendar: CalendarPlus,
  plus: Plus,
  target: Target,
  flag: Flag,
  shield: ShieldCheck,
};

// What each tool did, in plain words.
const TOOL_LABEL: Record<string, string> = {
  log_workout: "Logged workout",
  log_meal: "Logged meal",
  add_water: "Added water",
  log_body: "Saved measurement",
  log_day: "Saved",
  add_task: "Added task",
  complete_task: "Completed task",
  get_day: "Read your day",
  get_training: "Read training",
  get_nutrition: "Read nutrition",
  get_body: "Read body stats",
  get_focus: "Read focus sessions",
  get_plan: "Read your plan",
  get_capacity: "Checked your free time",
  get_week: "Read your week",
  create_season: "Created season",
  add_goals: "Added goals",
  update_goal: "Updated goal",
  add_milestones: "Added milestones",
  complete_milestone: "Completed milestone",
  add_weekly_steps: "Added weekly steps",
  add_blocks: "Blocked time",
  move_block: "Moved block",
  protect_time: "Protected time",
  set_gym_day: "Updated gym split",
  log_reflection: "Saved reflection",
};
const toolLabel = (name: string) => TOOL_LABEL[name] ?? name.replace(/_/g, " ");

/**
 * With the Today panel showing (xl), keep the 760px chat column centred on the screen,
 * and slide it left only when the screen is too narrow to fit it beside the panel
 * (panel 300 + 16 gap each side = 332; 760 + 332 = 1092).
 */
const BESIDE_PANEL = "xl:pr-[332px] xl:pl-[max(24px,min(332px,calc(100%_-_1092px)))]";

const fmt = (opts: Intl.DateTimeFormatOptions, timeZone: string, locale = "en-US") => new Intl.DateTimeFormat(locale, { ...opts, timeZone });
const secs = (ms: number) => (ms < 60_000 ? `${(ms / 1000).toFixed(1)}s` : `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`);

/** Ticks every second while `active`, for "Working · 4s". */
function useNow(active: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active]);
  return now;
}

type Props = {
  initialRuns: AssistantRun[];
  timezone: string;
  /** Today's plan and tasks: a floating panel on wide screens, a sheet on phones */
  today: ReactNode;
  /** Known on arrival: Timi can't run yet (no Timeo server, or no Claude key), so say so before they type. */
  blocked?: TimiBlock | null;
};

/**
 * Assistant history. Every message runs in the background on the server, so
 * you can leave (or close the app) and come back to the result. A run opened
 * from a notification (/assistant#<id>) is scrolled into view.
 */
export function Assistant({ initialRuns, timezone, today, blocked: blockedOnArrival = null }: Props) {
  const router = useRouter();
  const [runs, setRuns] = useState<Record<string, AssistantRun>>(() => Object.fromEntries(initialRuns.map((r) => [r.id, r])));
  // the message just sent: it flies up from the composer (or rises in, if sent from a suggestion)
  const [sent, setSent] = useState<{
    id: string;
    from: SendOrigin | null;
  } | null>(null);
  const { tracked } = useRuns();

  const [todayOpen, setTodayOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const composer = useRef<ComposerHandle>(null);
  const refused = useTimiBlock();
  const [arrivalShown, setArrivalShown] = useState(true);
  const blocked = refused ?? (arrivalShown ? blockedOnArrival : null);
  const { atBottom, toBottom, release } = useStickToBottom(contentRef);
  const composerH = useHeight(composerRef);

  // a finished run may have changed today's plan or tasks
  useEffect(
    () =>
      onRunFinished((run) => {
        setRuns((prev) => ({ ...prev, [run.id]: run }));
        router.refresh();
      }),
    [router],
  );

  // the run opened from a notification / "Done" card (/assistant#<id>);
  // read after mount and on every hash change (client navigations don't reload)
  const [focus, setFocus] = useState<{ id: string; at: number } | null>(null);
  useEffect(() => {
    const read = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (id) setFocus({ id, at: Date.now() });
    };
    const first = setTimeout(read, 60);
    window.addEventListener("hashchange", read);
    return () => {
      clearTimeout(first);
      window.removeEventListener("hashchange", read);
    };
  }, []);

  useEffect(() => {
    if (!focus) return;
    const go = () => {
      release();
      document.getElementById(`run-${focus.id}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    const timers = [setTimeout(go, 150), setTimeout(go, 700)];
    return () => timers.forEach(clearTimeout);
  }, [focus, release]);

  // a just-sent message comes into view, even if you'd scrolled up
  useEffect(() => {
    if (sent) toBottom();
  }, [sent, toBottom]);

  // runs in progress (started here or on any other screen) overlay the saved history
  const list = useMemo(() => {
    const merged: Record<string, AssistantRun> = { ...runs };
    for (const r of Object.values(tracked)) merged[r.id] = "parts" in r ? r : (runs[r.id] ?? placeholder(r.id, r.input));
    return Object.values(merged).sort((a, b) => a.createdAt - b.createdAt);
  }, [runs, tracked]);

  // optimistic: the message is in the history right away, the request catches up behind it
  const send = async (text: string, origin?: SendOrigin) => {
    const id = nanoid(21);
    setRuns((prev) => ({ ...prev, [id]: placeholder(id, text) }));
    setSent({ id, from: origin ?? null });
    try {
      await startRun(text, id);
      return true;
    } catch {
      setRuns((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return false;
    }
  };
  // from a pill or Try again: a failed send lands in the composer, with the reason
  const resend = async (text: string) => {
    const ok = await send(text);
    if (!ok) composer.current?.failed(text);
    return ok;
  };

  const day = fmt({ weekday: "short", month: "short", day: "numeric" }, timezone);
  const working = list.some((r) => r.status === "running");
  const latestId = list[list.length - 1]?.id;

  // the chat scrolls the page itself; header and composer float over it, the panel sits on the right (xl)
  return (
    <div className="min-h-dvh bg-bg" style={{ "--composer-h": `${composerH || 140}px` } as CSSProperties}>
      <header className={cn("glass fixed inset-x-0 top-0 z-30 border-b border-line px-3 pt-safe", BESIDE_PANEL)}>
        <div className="mx-auto grid h-12 max-w-[760px] grid-cols-[1fr_auto_1fr] items-center gap-3">
          <button
            type="button"
            onClick={() => (history.length > 1 ? router.back() : router.push("/app"))}
            className="tap inline-flex h-11 items-center justify-self-start rounded-full pr-3 pl-1.5 text-[15px] font-medium text-ink-2 hover:bg-sunken"
          >
            <ChevronLeft className="size-5" strokeWidth={2} />
            Back
          </button>
          <div className="flex items-center gap-2">
            <Timi size={28} mood={working ? "thinking" : "idle"} />
            <div className="leading-tight">
              <div className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Timi</div>
              {working && <div className="animate-pulse-soft text-[11.5px] text-ink-3">Working</div>}
            </div>
          </div>
          <div className="flex items-center gap-1 justify-self-end">
            <button
              type="button"
              onClick={() => setTodayOpen(true)}
              aria-label="Today's plan and tasks"
              className="tap grid size-11 place-items-center rounded-full text-ink-2 hover:bg-sunken xl:hidden"
            >
              <ListChecks className="size-[18px]" />
            </button>
          </div>
        </div>
      </header>

      <div ref={contentRef} role="log" className={cn("px-4 pt-[calc(var(--safe-top)+56px)] pb-[calc(var(--composer-h)+16px)] sm:px-6", BESIDE_PANEL)}>
        <div className="mx-auto w-full max-w-[760px]">
          {list.length === 0 && <EmptyState onPick={resend} />}
          {list.map((run, i) => {
            const newDay = i === 0 || day.format(run.createdAt) !== day.format(list[i - 1].createdAt);
            return (
              <div key={run.id}>
                {newDay && (
                  <div className="my-5 flex items-center gap-3 text-[12px] font-medium text-ink-3">
                    <span className="h-px flex-1 bg-line" />
                    {day.format(run.createdAt)}
                    <span className="h-px flex-1 bg-line" />
                  </div>
                )}
                <RunView
                  run={run}
                  timezone={timezone}
                  sentFrom={sent?.id === run.id ? sent.from : undefined}
                  latest={run.id === latestId}
                  onRetry={() => resend(run.input)}
                  onUndone={() =>
                    setRuns((p) => ({
                      ...p,
                      [run.id]: { ...run, undone: true },
                    }))
                  }
                />
              </div>
            );
          })}
        </div>
      </div>

      <aside className="fixed top-[calc(var(--safe-top)+60px)] right-4 z-20 hidden w-[300px] xl:block">
        <div className="no-scrollbar max-h-[calc(100dvh-var(--safe-top)-76px)] overflow-y-auto overscroll-contain rounded-[16px] border border-line bg-surface p-1.5">
          {today}
        </div>
      </aside>
      <Sheet open={todayOpen} onClose={() => setTodayOpen(false)} tall>
        {today}
      </Sheet>

      {/* a solid floor under the composer: messages pass behind it */}
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-[var(--composer-h)] bg-bg" />

      <div ref={composerRef} className={cn("pointer-events-none fixed inset-x-0 bottom-0 z-20 px-3 pt-2 pb-[max(12px,var(--safe-bottom))]", BESIDE_PANEL)}>
        <div className="pointer-events-auto relative mx-auto max-w-[760px]">
          {!atBottom && (
            <button
              type="button"
              onClick={() => toBottom()}
              aria-label="Scroll to latest"
              className="tap absolute bottom-full left-1/2 mb-3 grid size-10 -translate-x-1/2 place-items-center rounded-full border border-line-strong bg-surface text-ink-2 shadow-float animate-in fade-in before:absolute before:-inset-1.5 before:content-['']"
            >
              <ArrowDown className="size-4" />
            </button>
          )}
          {blocked && (
            <TimiBlockNotice
              block={blocked}
              onDismiss={() => {
                dismissTimiBlock();
                setArrivalShown(false);
              }}
              className="mb-2 shadow-float"
            />
          )}
          <Composer ref={composer} onSend={send} autoFocus={list.length === 0} suggestions={list.length > 0 && !working ? GUIDE_SUGGESTIONS : undefined} />
          <p className="mt-2 hidden text-center text-[11.5px] text-ink-3 sm:block">Runs in the background. You can close Timeo and get a notification.</p>
        </div>
      </div>
    </div>
  );
}

/**
 * Keeps the page pinned to the bottom while replies stream in. Scrolling up lets go;
 * coming back to the bottom (or sending) holds again.
 */
function useStickToBottom(contentRef: RefObject<HTMLElement | null>) {
  const stick = useRef(true);
  const [atBottom, setAtBottom] = useState(true);

  const toBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    stick.current = true;
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior });
  }, []);
  const release = useCallback(() => {
    stick.current = false;
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    let last = root.scrollTop;
    const check = () => {
      const top = root.scrollTop;
      const gap = root.scrollHeight - top - window.innerHeight;
      if (gap < 80) stick.current = true;
      else if (top < last - 2) stick.current = false; // you scrolled up
      last = top;
      setAtBottom(gap < 80);
    };
    const ro = new ResizeObserver(() => {
      if (stick.current) window.scrollTo({ top: root.scrollHeight, behavior: "instant" });
      check();
    });
    if (contentRef.current) ro.observe(contentRef.current);
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    if (!location.hash) window.scrollTo({ top: root.scrollHeight, behavior: "instant" });
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, [contentRef]);

  return { atBottom, toBottom, release };
}

/** An element's live height. */
function useHeight(ref: RefObject<HTMLElement | null>) {
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return h;
}

/** Your message. A just-sent one animates in: from where its text sat in the composer, or rising from below. */
function UserBubble({ text, sentFrom }: { text: string; sentFrom?: SendOrigin | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const played = useRef<SendOrigin | null>(undefined);
  useLayoutEffect(() => {
    const el = ref.current;
    // once per send (Strict Mode re-runs effects, and a second measure would include the transform)
    if (!el || sentFrom === undefined || played.current === sentFrom) return;
    played.current = sentFrom;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const spring = springs.smooth;
    if (!sentFrom) {
      animate(el, { y: [28, 0], opacity: [0, 1], scale: [0.96, 1] }, spring);
      return;
    }
    // px-3.5 / py-2 on the bubble: line its text up with the composer's, then let it go
    const box = el.getBoundingClientRect();
    animate(
      el,
      {
        x: [sentFrom.x - (box.left + 14), 0],
        y: [sentFrom.y - (box.top + 8), 0],
        opacity: [0.5, 1],
      },
      spring,
    );
  }, [sentFrom]);

  return (
    <div className="flex justify-end">
      <div
        ref={ref}
        className="max-w-[85%] rounded-[18px] rounded-br-[6px] border border-line bg-surface px-3.5 py-2 text-[15px] leading-[1.5] whitespace-pre-wrap text-ink will-change-transform"
      >
        {text}
      </div>
    </div>
  );
}

function placeholder(id: string, input: string): AssistantRun {
  return {
    id,
    input,
    reply: null,
    status: "running",
    error: null,
    parts: [],
    saved: 0,
    undone: false,
    model: "",
    ms: null,
    createdAt: Date.now(),
  };
}

function RunView({
  run,
  timezone,
  sentFrom,
  latest,
  onUndone,
  onRetry,
}: {
  run: AssistantRun;
  timezone: string;
  sentFrom?: SendOrigin | null;
  /** The newest run: Timi is happy about it once it's done. */
  latest?: boolean;
  onUndone: () => void;
  /** Sends the same message again, as a new run. */
  onRetry: () => void;
}) {
  const parts = run.parts as AiPart[];
  const running = run.status === "running";
  const finalIdx = parts
    .map((p, i) => (p.type === "text" ? i : -1))
    .filter((i) => i >= 0)
    .pop();
  const answer = running ? undefined : finalIdx != null ? (parts[finalIdx] as { text: string }).text : (run.reply ?? undefined);
  const steps = parts.filter((p, i) => !(p.type === "text" && i === finalIdx && !running));
  const saved = parts.flatMap((p) => (p.type === "tool" ? ((p.output as { saved?: SavedItem[] } | undefined)?.saved ?? []) : []));
  const time = fmt({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" }, timezone, "en-GB").format(run.createdAt);

  return (
    <article id={`run-${run.id}`} className="scroll-mt-24 py-3">
      <UserBubble text={run.input} sentFrom={sentFrom} />

      {/* Timi */}
      <div className={cn("mt-3 space-y-3", sentFrom !== undefined && "rise [--delay:120ms]")}>
        <Progress run={run} steps={steps} latest={latest} />

        {run.status === "error" && (
          <div className="rise">
            <p className="flex items-start gap-2 text-[14px] leading-snug font-medium text-warn" role="alert">
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Couldn&apos;t finish. {run.error?.slice(0, 180)}</span>
            </p>
            {run.error === NEEDS_KEY_MESSAGE ? (
              <Link
                href="/app/settings/ai"
                className="tap mt-2 inline-flex h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-[14px] font-medium text-ink hover:bg-surface-2"
              >
                Add your Claude key
              </Link>
            ) : (
            <button
              type="button"
              onClick={onRetry}
              className="tap mt-2 inline-flex h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-[14px] font-medium text-ink hover:bg-surface-2"
            >
              <RotateCcw className="size-4" />
              Try again
            </button>
            )}
          </div>
        )}

        {answer && (
          <div
            className={cn(
              "rise text-[15px] leading-[1.6] text-ink [&_li]:my-0.5 [&_ol]:my-1.5 [&_p]:my-2 [&_strong]:font-semibold [&_ul]:my-1.5",
              run.undone && "opacity-50",
            )}
          >
            <MessageResponse>{answer}</MessageResponse>
          </div>
        )}

        {saved.length > 0 && <SavedCard run={run} saved={saved} onUndone={onUndone} />}

        {!running && <Actions run={run} answer={answer} time={time} />}
      </div>
    </article>
  );
}

/**
 * What Timi is doing. While a run works, finished steps rise in one by one under a live
 * "Working" line; once it's done they fold into "Worked for 6.2s · 3 steps".
 */
function Progress({ run, steps, latest }: { run: AssistantRun; steps: AiPart[]; latest?: boolean }) {
  const running = run.status === "running";
  const now = useNow(running);
  const [open, setOpen] = useState<boolean | null>(null);
  const isOpen = open ?? running;
  const tools = steps.filter((p): p is Extract<AiPart, { type: "tool" }> => p.type === "tool");
  const last = tools.length > 0;
  const elapsed = running ? (now ? Math.max(0, now - run.createdAt) : 0) : (run.ms ?? 0);
  // live: tool calls only; afterwards everything, thoughts included
  const shown = running ? tools : steps;

  return (
    <Collapsible open={isOpen} onOpenChange={setOpen}>
      <CollapsibleTrigger
        disabled={!shown.length && !running}
        className="group tap -ml-1 flex min-h-9 max-w-full items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1 text-[13px] text-ink-3 hover:text-ink-2"
      >
        <Timi size={24} mood={running ? "thinking" : run.status === "error" ? "error" : latest && !run.undone ? "happy" : "idle"} className="-my-1" />
        {running ? (
          <span className="animate-pulse-soft truncate text-[13px] text-ink-2">{last ? "Working…" : "Thinking…"}</span>
        ) : run.status === "error" ? (
          <span className="truncate">Stopped after {secs(elapsed)}</span>
        ) : (
          <span className="truncate">
            {run.ms != null ? `Worked for ${secs(elapsed)}` : "Done"}
            {tools.length > 0 && ` · ${tools.length} ${tools.length === 1 ? "step" : "steps"}`}
          </span>
        )}
        {running && elapsed >= 1000 && <span className="tnum-live shrink-0 text-ink-3">{Math.round(elapsed / 1000)}s</span>}
        {shown.length > 0 && <ChevronRight className="size-3.5 shrink-0 transition-transform duration-200 group-data-[state=open]:rotate-90" />}
      </CollapsibleTrigger>
      <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
        {shown.length > 0 && (
          <ol className="mt-1.5 ml-[10px] space-y-1.5 border-l border-line py-0.5 pl-3.5">
            {shown.map((p, i) => (
              <Step key={i} part={p} />
            ))}
          </ol>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}

function Step({ part }: { part: AiPart }) {
  if (part.type === "reasoning")
    return (
      <li className="rise flex gap-2 text-[12.5px] leading-relaxed text-ink-3">
        <BookOpen className="mt-0.5 size-3.5 shrink-0" />
        <span className="line-clamp-3 whitespace-pre-wrap">{part.text}</span>
      </li>
    );
  if (part.type === "text") return <li className="rise text-[13px] leading-relaxed whitespace-pre-wrap text-ink-3">{part.text}</li>;
  const output = part.output as { saved?: SavedItem[]; ok?: boolean; error?: string } | undefined;
  const failed = part.state === "error" || output?.ok === false;
  const n = output?.saved?.length ?? 0;
  return (
    <li className={cn("rise flex items-center gap-2 text-[13px]", failed ? "text-warn" : part.name.startsWith("get_") ? "text-ink-3" : "text-ink-2")}>
      {failed ? (
        <AlertCircle className="size-3.5 shrink-0" />
      ) : (
        <span className="grid size-3.5 shrink-0 place-items-center rounded-full bg-ok-soft text-ok [animation:pop_220ms_var(--ease-spring)_backwards]">
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      )}
      <span className="truncate">
        {toolLabel(part.name)}
        {n > 1 && <span className="text-ink-3"> · {n}</span>}
        {failed && (output?.error || part.error) && <span> · {output?.error ?? part.error}</span>}
      </span>
    </li>
  );
}

/** Everything a run saved, as one hairline card, with Undo for the lot. */
function SavedCard({ run, saved, onUndone }: { run: AssistantRun; saved: SavedItem[]; onUndone: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const done = run.status === "done";
  return (
    <CardList className={cn("stagger divide-y divide-line [--stagger:40ms]", run.undone && "opacity-60")}>
      <div className="flex h-10 items-center gap-2 pr-1.5 pl-4">
        <span className="text-[12.5px] font-medium text-ink-3">{run.undone ? "Undone" : `Saved · ${saved.length}`}</span>
        {done && run.saved > 0 && !run.undone && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              start(async () => {
                setFailed(false);
                try {
                  await undoTell(run.id);
                } catch {
                  setFailed(true);
                  return;
                }
                onUndone();
                router.refresh();
              })
            }
            className="tap relative ml-auto inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-ink-2 before:absolute before:-inset-1.5 before:content-[''] hover:bg-sunken disabled:opacity-50"
          >
            <Undo2 className="size-3.5" />
            {pending ? "Undoing" : "Undo"}
          </button>
        )}
      </div>
      {failed && !run.undone && (
        <p role="alert" className="flex items-center gap-1.5 px-4 py-2 text-[13px] font-medium text-warn">
          <AlertCircle className="size-3.5 shrink-0" />
          Couldn&apos;t undo. Try again.
        </p>
      )}
      {saved.slice(0, 8).map((s, i) => {
        const Icon = ICONS[s.icon ?? "check"] ?? Check;
        return (
          <div key={i} className="flex min-h-11 items-center gap-2.5 px-4 py-2 text-[14px] text-ink">
            <span className="grid size-6 shrink-0 place-items-center rounded-[8px] bg-accent-soft text-accent">
              <Icon className="size-3.5" strokeWidth={2.2} />
            </span>
            <span className={cn("min-w-0 truncate", run.undone && "text-ink-3 line-through")}>{s.label}</span>
          </div>
        );
      })}
      {saved.length > 8 && <div className="px-4 py-2 text-[12.5px] text-ink-3">+{saved.length - 8} more</div>}
    </CardList>
  );
}

function Actions({ run, answer, time }: { run: AssistantRun; answer?: string; time: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const copy = async () => {
    const savedText = (run.parts as AiPart[])
      .flatMap((p) => (p.type === "tool" ? ((p.output as { saved?: SavedItem[] } | undefined)?.saved ?? []) : []))
      .map((s) => `- ${s.label}`)
      .join("\n");
    await navigator.clipboard.writeText([answer, savedText].filter(Boolean).join("\n\n") || run.input).catch(() => {});
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="-ml-2.5 flex items-center gap-0.5">
      <button
        type="button"
        onClick={copy}
        className="tap relative inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-ink-3 before:absolute before:-inset-1.5 before:content-[''] hover:bg-sunken hover:text-ink-2"
        aria-label="Copy reply"
      >
        {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
      <span className="ml-auto pr-1 text-[11.5px] text-ink-3">
        <span className="mono">{time}</span>
        {run.ms != null && <span className="tnum"> · {secs(run.ms)}</span>}
      </span>
    </div>
  );
}

/** First visit: what Timi is for, and the questions people actually have. */
function EmptyState({ onPick }: { onPick: (s: string) => Promise<boolean> }) {
  return (
    <div className="flex min-h-[calc(100dvh-var(--safe-top)-56px-var(--composer-h)-24px)] flex-col justify-end pb-3">
      <div className="rise">
        <Timi size={80} interactive className="-ml-2 mb-3" />
        <h1 className="display text-[26px] text-ink">What fits in your time?</h1>
        <p className="mt-2 max-w-[38ch] text-[15px] leading-normal text-ink-2">
          Timi checks your free time, goals and season, says what fits, and blocks it. It logs workouts and meals too.
        </p>
      </div>
      <div className="stagger mt-6 flex flex-wrap gap-2 [--stagger-base:120ms]">
        {GUIDE_SUGGESTIONS.map((s) => (
          <button
            key={s.label}
            type="button"
            title={s.prompt}
            onClick={() => onPick(s.prompt)}
            className="tap h-11 rounded-full border border-line-strong bg-surface px-4 text-[14px] font-medium text-ink-2 hover:text-ink"
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
