"use client";

import { useEffect, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Circle, PartyPopper, RotateCcw } from "lucide-react";
import { TrySaying } from "@/components/try-saying";
import { FIELDS, useForm, type FieldDef, type FieldKey } from "@/lib/form";

const inputBase =
  "w-full rounded-xl border bg-paper px-4 py-2.5 text-[15px] outline-none transition-colors focus:border-accent";

export default function FormsPage() {
  const form = useForm();
  const { values, issues, attention, attentionNonce, pendingFocus, submitted } = form;

  const issueFor = (key: FieldKey) => issues.find((i) => i.key === key);
  const flagged = (key: FieldKey) => attention.has(key) && !!issueFor(key);
  const flaggedIssues = issues.filter((i) => attention.has(i.key));

  // Scroll to and focus whatever field was queued (by submit, a voice tool, or a checklist click).
  useEffect(() => {
    const key = pendingFocus.current;
    if (!key) return;
    pendingFocus.current = null;
    const wrap = document.getElementById(`field-${key}`);
    wrap?.scrollIntoView({ behavior: "smooth", block: "center" });
    const input = wrap?.querySelector<HTMLElement>("input, select, textarea");
    setTimeout(() => input?.focus({ preventScroll: true }), 350);
  }, [attentionNonce, pendingFocus]);

  const requiredFields = FIELDS.filter((f) => f.required);
  const requiredDone = requiredFields.filter((f) => !issueFor(f.key)).length;

  if (submitted) {
    return (
      <div className="mx-auto max-w-xl space-y-6 rounded-3xl border border-line bg-surface p-8 text-center">
        <PartyPopper className="mx-auto size-10 text-accent" />
        <h1 className="font-display text-3xl font-bold">You’re registered (pretend)</h1>
        <p className="text-ink-2">
          {String(submitted.fullName)} × {String(submitted.partySize)} for {String(submitted.workshop)},{" "}
          {String(submitted.session).toLowerCase()}. Nothing was actually sent anywhere.
        </p>
        <button
          onClick={form.reset}
          className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-2.5 text-sm font-medium hover:bg-paper"
        >
          <RotateCcw className="size-4" /> Start over
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-medium text-ink-2">Forms · fill one in by talking</p>
        <h1 className="mt-1 font-display text-4xl font-bold tracking-tight">Workshop registration</h1>
        <p className="mt-2 max-w-2xl text-ink-2">
          Say it all at once (“I’m Sam Lee, sam at example dot com, two people for bookbinding on
          Saturday morning”) or a bit at a time. Ask what’s missing, or just try to submit — anything
          required that’s still empty gets called out.
        </p>
      </div>

      <TrySaying
        phrases={[
          "Help me fill out this form",
          "Sign me up for fountain pen care, Sunday morning",
          "What's still missing?",
          "Submit it",
        ]}
      />

      {flaggedIssues.length > 0 && (
        <div
          key={attentionNonce}
          role="alert"
          className="attention-shake flex items-start gap-3 rounded-2xl border border-red-500/60 bg-red-500/10 p-4"
        >
          <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-600 dark:text-red-400" />
          <div className="text-sm">
            <p className="font-semibold">
              {flaggedIssues.length === 1 ? "One thing still needs attention:" : `${flaggedIssues.length} things still need attention:`}
            </p>
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {flaggedIssues.map((i) => (
                <li key={i.key}>
                  <button onClick={() => form.focus(i.key)} className="underline decoration-red-500/60 underline-offset-2 hover:text-red-600">
                    {i.label}
                  </button>
                  {i.problem === "invalid" && <span className="text-ink-2"> (check format)</span>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid gap-8 md:grid-cols-[1fr_16rem]">
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            form.submit();
          }}
          className="grid gap-5 rounded-3xl border border-line bg-surface p-6 sm:grid-cols-2"
        >
          {FIELDS.map((f) => (
            <Field
              key={f.key}
              def={f}
              flagged={flagged(f.key)}
              nonce={attentionNonce}
              message={issueFor(f.key)?.message}
              wide={f.kind === "textarea" || f.kind === "radio" || f.kind === "checkbox"}
            >
              <Control def={f} value={values[f.key]} flagged={flagged(f.key)} onChange={(v) => form.set(f.key, v)} />
            </Field>
          ))}

          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" className="rounded-full bg-accent px-6 py-3 font-medium text-accent-ink transition-transform hover:scale-[1.02]">
              Register
            </button>
            <button type="button" onClick={form.reset} className="text-sm text-ink-2 hover:text-ink">
              Clear form
            </button>
          </div>
        </form>

        <aside aria-label="Required fields" className="order-first h-fit space-y-3 rounded-3xl border border-line bg-surface p-4 md:order-none md:sticky md:top-24 md:p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display font-semibold">Required</h2>
            <span className="font-mono text-xs text-ink-2">
              {requiredDone}/{requiredFields.length}
            </span>
          </div>
          <div className="flex gap-1" aria-hidden>
            {requiredFields.map((f) => (
              <span
                key={f.key}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                  issueFor(f.key) ? "bg-line" : "bg-accent"
                }`}
              />
            ))}
          </div>
          <ul className="hidden space-y-1.5 text-sm md:block">
            {requiredFields.map((f) => {
              const done = !issueFor(f.key);
              return (
                <li key={f.key}>
                  <button
                    onClick={() => form.focus(f.key)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-paper ${
                      flagged(f.key) ? "text-red-600 dark:text-red-400" : done ? "text-ink-2" : ""
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="size-4 shrink-0 text-accent" />
                    ) : flagged(f.key) ? (
                      <AlertCircle className="size-4 shrink-0" />
                    ) : (
                      <Circle className="size-4 shrink-0 text-ink-2/50" />
                    )}
                    <span className={done ? "line-through decoration-ink-2/40" : ""}>
                      {f.kind === "checkbox" ? "Cancellation policy" : f.label}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}

function Field({
  def,
  flagged,
  nonce,
  message,
  wide,
  children,
}: {
  def: FieldDef;
  flagged: boolean;
  nonce: number;
  message?: string;
  wide: boolean;
  children: ReactNode;
}) {
  return (
    <div
      id={`field-${def.key}`}
      // Restart the shake on each highlight by re-keying on the nonce only, so
      // fixing a field (flagged → false) never remounts the input being typed in.
      key={nonce}
      className={`scroll-mt-28 ${wide ? "sm:col-span-2" : ""} ${flagged ? "attention-shake" : ""}`}
    >
      {def.kind !== "checkbox" && (
        <label htmlFor={`input-${def.key}`} className="mb-1.5 flex items-baseline gap-1 text-sm font-medium">
          {def.label}
          {def.required ? (
            <span className="text-red-600 dark:text-red-400" aria-hidden>*</span>
          ) : (
            <span className="text-xs font-normal text-ink-2">(optional)</span>
          )}
          {/* The hint is shown inside the label row but announced via aria-describedby, not as part of the name. */}
          {def.hint && (
            <span id={`hint-${def.key}`} aria-hidden className="ml-auto whitespace-nowrap text-xs font-normal text-ink-2">
              {def.hint}
            </span>
          )}
        </label>
      )}
      {children}
      {flagged && message && (
        <p id={`error-${def.key}`} className="mt-1.5 flex items-center gap-1.5 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="size-3.5" /> {message}
        </p>
      )}
    </div>
  );
}

function Control({
  def,
  value,
  flagged,
  onChange,
}: {
  def: FieldDef;
  value: string | boolean;
  flagged: boolean;
  onChange: (v: string | boolean) => void;
}) {
  const id = `input-${def.key}`;
  const border = flagged ? "border-red-500 ring-4 ring-red-500/15" : "border-line";
  const aria = {
    "aria-required": def.required || undefined,
    "aria-invalid": flagged || undefined,
    "aria-describedby":
      [flagged ? `error-${def.key}` : "", def.hint ? `hint-${def.key}` : ""].filter(Boolean).join(" ") || undefined,
  } as const;

  switch (def.kind) {
    case "select":
      return (
        <select id={id} value={String(value)} onChange={(e) => onChange(e.target.value)} {...aria} className={`${inputBase} ${border}`}>
          <option value="">Choose…</option>
          {def.options!.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      );
    case "radio":
      return (
        <div role="radiogroup" aria-label={def.label} className="flex flex-wrap gap-2">
          {def.options!.map((o) => (
            <button
              key={o}
              type="button"
              role="radio"
              aria-checked={value === o}
              onClick={() => onChange(value === o ? "" : o)}
              className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${
                value === o ? "border-ink bg-ink text-paper" : "border-line hover:border-ink-2"
              }`}
            >
              {o}
            </button>
          ))}
        </div>
      );
    case "textarea":
      return (
        <textarea id={id} rows={3} {...aria} value={String(value)} onChange={(e) => onChange(e.target.value)} className={`${inputBase} ${border} resize-y`} />
      );
    case "checkbox":
      return (
        <label
          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm ${
            flagged ? "border-red-500 ring-4 ring-red-500/15" : "border-line"
          }`}
        >
          <input
            id={id}
            type="checkbox"
            checked={value === true}
            onChange={(e) => onChange(e.target.checked)}
            {...aria}
            className="size-4 accent-[var(--accent)]"
          />
          <span>
            {def.label} <span className="text-red-600 dark:text-red-400">*</span>
          </span>
        </label>
      );
    default:
      return (
        <input
          id={id}
          type={def.kind === "number" ? "number" : def.kind}
          min={def.kind === "number" ? 1 : undefined}
          max={def.kind === "number" ? 6 : undefined}
          inputMode={def.kind === "number" ? "numeric" : undefined}
          value={String(value)}
          placeholder={def.placeholder}
          onChange={(e) => onChange(e.target.value)}
          {...aria}
          className={`${inputBase} ${border}`}
        />
      );
  }
}
