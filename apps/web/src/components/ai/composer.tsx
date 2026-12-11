"use client";

import { AlertCircle, ArrowUp, Mic } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { cn } from "@/lib/cn";
import { useClientValue } from "@/lib/hooks";

/** Screen position of the first line of text when it was sent, so the bubble can fly up from there. */
export type SendOrigin = { x: number; y: number };

/** Lets the page put a message that failed to send back in the input. */
export type ComposerHandle = { failed: (text: string) => void };

const isTyping = (el: Element | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function getRecognition(): SpeechRec | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

/**
 * The assistant's input: auto-growing text, voice, and a round send button. Enter sends; Shift+Enter is a new line.
 * Sending is optimistic: the input clears at once and only refills if the send fails.
 * With a mouse it takes focus on arrival; "/" focuses it from anywhere on the page, Escape lets go.
 */
export function Composer({
  ref: handle,
  onSend,
  autoFocus,
  suggestions,
}: {
  ref?: Ref<ComposerHandle>;
  onSend: (text: string, origin?: SendOrigin) => Promise<boolean>;
  autoFocus?: boolean;
  /** Ready prompts shown as pills above the input while it's empty (GUIDE_SUGGESTIONS). */
  suggestions?: { label: string; prompt: string }[];
}) {
  const [text, setText] = useState("");
  const [failed, setFailed] = useState(false);
  const [listening, setListening] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const canListen = useClientValue(() => !!getRecognition(), false);

  // grow with content, up to ~8 lines
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [text]);

  const fail = (v: string) => {
    setText((cur) => cur || v);
    setFailed(true);
  };
  useImperativeHandle(handle, () => ({ failed: fail }));

  // desktop: ready to type on arrival, "/" to come back, Escape to let go
  useEffect(() => {
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if (isTyping(document.activeElement) || document.querySelector('[role="dialog"], dialog[open]')) return;
      e.preventDefault();
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const send = () => {
    const v = text.trim();
    if (!v) return;
    const box = ref.current?.getBoundingClientRect();
    if (listening && recRef.current) {
      recRef.current.onresult = null; // a late transcript mustn't refill the cleared input
      recRef.current.stop();
    }
    setText("");
    setFailed(false);
    ref.current?.focus();
    // px-2.5 / py-2.5 on the textarea: where the first line of text starts
    onSend(v, box && { x: box.left + 10, y: box.top + 10 }).then((ok) => {
      if (!ok) fail(v);
    });
  };

  const toggleMic = () => {
    if (listening) return recRef.current?.stop();
    const rec = getRecognition();
    if (!rec) return;
    recRef.current = rec;
    rec.lang = navigator.language || "en-IN";
    rec.interimResults = true;
    rec.continuous = false;
    const base = text ? `${text.trim()} ` : "";
    rec.onresult = (e) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      setText(base + t);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    navigator.vibrate?.(10);
    rec.start();
  };

  return (
    <>
      {suggestions && suggestions.length > 0 && !text && !listening && (
        <div className="no-scrollbar -mx-3 mb-2 flex gap-1.5 overflow-x-auto px-3 py-0.5" aria-label="Suggestions">
          {suggestions.map((s) => (
            <button
              key={s.label}
              type="button"
              title={s.prompt}
              onClick={() => {
                setFailed(false);
                onSend(s.prompt).then((ok) => {
                  if (!ok) fail(s.prompt);
                });
              }}
              className="tap relative h-9 shrink-0 rounded-full border border-line-strong bg-surface px-3.5 text-[13.5px] font-medium whitespace-nowrap text-ink-2 after:absolute after:inset-x-0 after:-inset-y-1 hover:text-ink"
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      {failed && (
        <p role="alert" className="mb-2 flex items-center gap-1.5 px-1 text-[13.5px] font-medium text-warn">
          <AlertCircle className="size-4 shrink-0" />
          Couldn&apos;t send. Check your connection and try again.
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="focus-shell flex items-end gap-1 rounded-[22px] border border-line-strong bg-surface p-1.5"
      >
        <textarea
          ref={ref}
          rows={1}
          value={text}
          autoFocus={autoFocus}
          onChange={(e) => {
            setText(e.target.value);
            setFailed(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.currentTarget.blur();
              return;
            }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={listening ? "Listening…" : "Ask what fits, plan or log"}
          aria-label="Message Timi"
          enterKeyHint="send"
          className="block max-h-[200px] min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2.5 text-[16px] leading-6 text-ink outline-none placeholder:text-ink-3"
        />
        {canListen && (
          <button
            type="button"
            onClick={toggleMic}
            aria-label={listening ? "Stop listening" : "Speak"}
            className={cn(
              "tap relative grid size-11 shrink-0 place-items-center rounded-full",
              listening ? "bg-accent text-accent-ink" : "text-ink-2 hover:bg-sunken",
            )}
          >
            {listening && <span className="absolute inset-0 animate-pulse-soft rounded-full bg-accent/40" />}
            <Mic className="relative size-[18px]" />
          </button>
        )}
        <button
          type="submit"
          aria-label="Send"
          disabled={!text.trim()}
          className="tap grid size-11 shrink-0 place-items-center rounded-full bg-accent text-accent-ink transition-colors disabled:bg-sunken disabled:text-ink-3"
        >
          <ArrowUp className="size-[18px]" strokeWidth={2.4} />
        </button>
      </form>
    </>
  );
}
