"use client";

import { AlertCircle, Check, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Timi } from "@/components/ai/timi";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/controls";
import { Row, Section } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/sheet";
import type { AiKeyStatus } from "@/lib/ai/shared";
import { removeAiKey, saveAiKey, testAiKey, type KeyResult } from "./actions";

function Note({ result }: { result: KeyResult | null }) {
  if (!result?.error && !result?.message) return null;
  return (
    <p
      role={result.error ? "alert" : "status"}
      className={`mt-2 flex animate-pop items-start gap-2 px-1 text-[13.5px] leading-snug font-medium ${result.error ? "text-warn" : "text-ink-2"}`}
    >
      {result.error ? <AlertCircle className="mt-px size-4 shrink-0" /> : <Check className="mt-px size-4 shrink-0" />}
      {result.error ?? result.message}
    </p>
  );
}

export function AiKeySettings({
  model,
  status,
  canSave,
  appKey,
  timezone,
}: {
  model: string;
  status: AiKeyStatus;
  canSave: boolean;
  appKey: boolean;
  timezone: string;
}) {
  const [sheet, setSheet] = useState<"add" | "remove" | null>(null);
  const [result, setResult] = useState<KeyResult | null>(null);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const formId = useId();

  const open = (which: "add" | "remove") => {
    setSheetError(null);
    setResult(null);
    setSheet(which);
  };
  const run = (action: () => Promise<KeyResult>, after?: () => void) =>
    start(async () => {
      try {
        const res = await action();
        if (res.error) setSheetError(res.error);
        else {
          after?.();
          setSheet(null);
        }
      } catch {
        setSheetError("Couldn't save. Try again.");
      }
    });

  const onSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    run(() => saveAiKey(fd), () => setResult({ message: "Key saved. Timi uses it from now on." }));
  };
  const onTest = () =>
    start(async () => {
      setResult(null);
      try {
        setResult(await testAiKey());
      } catch {
        setResult({ error: "Couldn't check the key. Try again." });
      }
    });

  const checked = status.verifiedAt
    ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: timezone }).format(status.verifiedAt)
    : null;
  const usingLine = status.hasKey ? "Runs on your own Claude key" : appKey ? "Runs on Timeo's key" : "Needs your Claude key";

  return (
    <>
      <Section card>
        <Row icon={<Timi size={24} />} title="Timi" subtitle={usingLine} value={model} />
      </Section>

      <Section
        title="Your Claude key"
        hint={
          status.hasKey
            ? "Stored encrypted on Timeo's server. Only the last 4 characters are ever shown."
            : appKey
              ? "Optional. Add your own key to have Timi bill your Claude account, with higher limits."
              : "Add a key from your Claude Console account to use Timi."
        }
        card
      >
        {status.hasKey ? (
          <>
            <Row icon={<KeyRound />} title={`•••• ${status.last4}`} subtitle={checked ? `Checked ${checked}` : "Not checked"} />
            <Row onClick={onTest} icon={<ShieldCheck />} title={pending && !sheet ? "Checking…" : "Check key"} chevron={false} />
            <Row onClick={() => open("add")} icon={<KeyRound />} title="Replace key" />
            <Row onClick={() => open("remove")} icon={<Trash2 />} title="Remove key" chevron={false} />
          </>
        ) : (
          <Row onClick={canSave ? () => open("add") : undefined} icon={<KeyRound />} title="Add key" subtitle={canSave ? undefined : "Timi's server isn't set up yet"} />
        )}
      </Section>
      <Note result={result} />

      <Sheet
        open={sheet === "add"}
        onClose={() => setSheet(null)}
        title={status.hasKey ? "Replace your Claude key" : "Add your Claude key"}
        description="Timeo checks it with Claude, then stores it encrypted. You won't see it again."
        footer={
          <Button type="submit" form={formId} variant="accent" size="lg" loading={pending}>
            Check and save
          </Button>
        }
      >
        <form id={formId} onSubmit={onSave}>
          <Field label="API key">
            <Input
              name="key"
              type="password"
              placeholder="sk-ant-…"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={400}
              required
              autoFocus
            />
          </Field>
          <Note result={sheetError ? { error: sheetError } : null} />
        </form>
      </Sheet>

      <Sheet
        open={sheet === "remove"}
        onClose={() => setSheet(null)}
        title="Remove your Claude key"
        description={appKey ? "Timi goes back to Timeo's key, with its lower limits." : "Timi stops working until you add a key again."}
        footer={
          <Button type="button" variant="danger" size="lg" loading={pending} onClick={() => run(removeAiKey, () => setResult({ message: "Key removed." }))}>
            Remove key
          </Button>
        }
      >
        <Note result={sheetError ? { error: sheetError } : null} />
      </Sheet>
    </>
  );
}
