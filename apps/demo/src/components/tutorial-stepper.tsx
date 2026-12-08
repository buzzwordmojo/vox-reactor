"use client";

import { useState } from "react";
import { Check, Lightbulb, Mic, RotateCcw, SkipForward, Square, X } from "lucide-react";
import type { StepProgress, TutorialStep } from "@vox-reactor/react";
import { useVoiceSession } from "@/lib/voice-session";
import { TUTORIAL, type TutorialContext } from "@/lib/tutorial";

function duration(ms: number) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

/**
 * A plain stepper component. Its state is the TutorialRunner the voice session
 * also drives, so clicking here and talking to the assistant are two ways of
 * doing the same thing, and both see every attempt, hint and result.
 */
export function TutorialStepper() {
  const v = useVoiceSession();
  const t = v.tutorial;

  return (
    <div className="space-y-6">
      {header()}
      <ol className="space-y-3">
        {TUTORIAL.steps.map((def, i) => (
          <StepRow
            key={def.id}
            def={def}
            progress={t.steps[i]!}
            number={i + 1}
            current={t.status === "active" && t.index === i}
          />
        ))}
      </ol>
    </div>
  );

  function header() {
    if (t.status === "finished" && t.report) {
      const r = t.report;
      return (
        <section aria-label="Results" className="flex flex-wrap items-center gap-5 rounded-3xl border border-line bg-surface p-5">
          <div
            className="grid size-20 shrink-0 place-items-center rounded-2xl bg-accent font-display text-5xl font-bold text-accent-ink"
            aria-label={`Grade ${r.grade}`}
          >
            {r.grade}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-semibold sm:text-2xl">
              {r.score}/{r.maxScore} <span className="text-ink-2">· {r.percent}%</span>
            </p>
            <p className="text-sm text-ink-2">
              {r.passed} of {r.total} right · {r.hintsUsed} {r.hintsUsed === 1 ? "hint" : "hints"} ·{" "}
              {r.answersRevealed} revealed · {duration(r.durationMs)}
            </p>
          </div>
          <button
            onClick={v.startTutorial}
            className="inline-flex basis-full items-center justify-center gap-2 rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper sm:basis-auto"
          >
            <RotateCcw className="size-4" /> Try again
          </button>
        </section>
      );
    }
    return (
      <section aria-label="Tutorial controls" className="flex flex-wrap items-center gap-3 rounded-3xl border border-line bg-surface p-5">
        <div className="min-w-0 flex-1">
          <p className="font-display text-xl font-semibold">
            {t.status === "active" ? `Step ${t.index + 1} of ${t.steps.length}` : `${t.steps.length} questions`}
          </p>
          <p className="text-sm text-ink-2">
            {v.isConnected
              ? "Voice is on: answer out loud, ask for a hint, or say skip."
              : "Click to answer, or turn on the mic and do it all by voice."}
          </p>
        </div>
        {t.status === "active" && <span className="font-mono text-sm">{t.score} pts</span>}
        {t.status === "active" ? (
          <button
            onClick={v.stopTutorial}
            className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-paper"
          >
            <Square className="size-3.5" /> Stop
          </button>
        ) : (
          <button
            onClick={v.startTutorial}
            className="rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-ink"
          >
            Start the tutorial
          </button>
        )}
        {!v.isConnected && (
          <button
            onClick={() => void v.connect()}
            disabled={v.connectionState === "connecting"}
            className="inline-flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm font-medium hover:bg-paper disabled:opacity-60"
          >
            <Mic className="size-4" /> Turn on voice
          </button>
        )}
      </section>
    );
  }
}

function StepRow({
  def,
  progress: p,
  number,
  current,
}: {
  def: TutorialStep<TutorialContext>;
  progress: StepProgress;
  number: number;
  current: boolean;
}) {
  const done = p.status === "passed" || p.status === "skipped" || p.status === "failed";
  const wrong = p.attempts.filter((a) => !a.correct);
  const right = p.attempts.find((a) => a.correct);

  const badge = done ? (
    p.status === "passed" ? (
      <Check className="size-4" />
    ) : (
      <X className="size-4" />
    )
  ) : (
    number
  );

  return (
    <li
      aria-current={current ? "step" : undefined}
      aria-label={`Step ${number}: ${def.title}, ${current ? "current" : p.status}`}
      className={`rounded-3xl border p-4 transition-colors sm:p-5 ${
        current ? "border-accent bg-surface" : "border-line bg-surface/60"
      }`}
    >
      <div className="flex items-center gap-3">
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-full font-mono text-sm font-semibold ${
            p.status === "passed"
              ? "bg-accent text-accent-ink"
              : p.status === "skipped" || p.status === "failed"
                ? "bg-red-500/15 text-red-600"
                : current
                  ? "border-2 border-accent text-accent"
                  : "border border-line text-ink-2"
          }`}
        >
          {badge}
        </span>
        <h2 className={`min-w-0 flex-1 font-display font-semibold ${!current && !done ? "text-ink-2" : ""}`}>{def.title}</h2>
        {done && (
          <span className="shrink-0 font-mono text-xs text-ink-2">
            {p.points}/{p.maxPoints}
          </span>
        )}
      </div>

      {done && (
        <p className="mt-2 pl-11 text-sm text-ink-2">
          {p.status === "passed" ? (
            <>
              <span className="font-medium text-ink">{right?.answer}</span>
              {wrong.length > 0 && ` after ${wrong.length} wrong ${wrong.length === 1 ? "try" : "tries"}`}
              {p.hintsUsed > 0 && ` · ${p.hintsUsed} ${p.hintsUsed === 1 ? "hint" : "hints"}`}
              {p.revealed && " · answer shown"}
            </>
          ) : (
            <>
              {p.status === "skipped" ? "Skipped" : "Out of tries"}
              {p.revealedAnswer && <> · answer: {p.revealedAnswer}</>}
            </>
          )}
        </p>
      )}

      {current && <ActiveStep def={def} progress={p} />}
    </li>
  );
}

function ActiveStep({ def, progress: p }: { def: TutorialStep<TutorialContext>; progress: StepProgress }) {
  const v = useVoiceSession();
  const [draft, setDraft] = useState("");
  const input = def.input ?? { type: "text" as const };
  const tried = new Set(p.attempts.map((a) => a.answer.toLowerCase()));
  const hintsLeft = (def.hints?.length ?? 0) - p.hintsUsed;

  const submit = (answer: string) => {
    if (!answer.trim()) return;
    v.tutorialAnswer(answer.trim());
    setDraft("");
  };

  return (
    <div className="mt-3 space-y-3 sm:pl-11">
      <p className="text-lg">{def.goal}</p>

      {input.type === "choice" ? (
        <div role="group" aria-label="Choices" className="flex flex-wrap gap-2">
          {input.options?.map((o) => {
            const wasWrong = tried.has(o.toLowerCase());
            return (
              <button
                key={o}
                onClick={() => submit(o)}
                disabled={wasWrong}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                  wasWrong
                    ? "border-red-300 text-red-600 line-through opacity-70"
                    : "border-line hover:border-accent hover:text-accent"
                }`}
              >
                {o}
              </button>
            );
          })}
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            submit(draft);
          }}
        >
          <label htmlFor={`answer-${def.id}`} className="sr-only">
            Your answer
          </label>
          <input
            id={`answer-${def.id}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            inputMode={input.type === "number" ? "decimal" : undefined}
            placeholder={input.placeholder ?? "Your answer"}
            autoComplete="off"
            className="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2 outline-none focus:border-accent"
          />
          <button className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper">Check</button>
        </form>
      )}

      {(wrong(p).length > 0 || p.hintsShown.length > 0 || p.revealedAnswer) && (
        <ul className="space-y-1.5 text-sm" aria-live="polite">
          {wrong(p).map((a) => (
            <li key={a.at} className="flex gap-2">
              <X className="mt-0.5 size-4 shrink-0 text-red-500" />
              <span>
                <span className="font-medium">{a.answer}</span>
                {a.feedback && <span className="text-ink-2"> · {a.feedback}</span>}
              </span>
            </li>
          ))}
          {p.hintsShown.map((h, i) => (
            <li key={`h${i}`} className="flex gap-2">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>{h}</span>
            </li>
          ))}
          {p.revealedAnswer && (
            <li className="rounded-xl bg-accent/10 px-3 py-2">
              <span className="font-semibold">Answer: </span>
              {p.revealedAnswer}
            </li>
          )}
        </ul>
      )}

      <div className="flex flex-wrap gap-1.5 text-xs font-medium">
        <button
          onClick={v.tutorialHint}
          disabled={hintsLeft <= 0}
          className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 hover:bg-paper disabled:opacity-50"
        >
          <Lightbulb className="size-3.5" /> {hintsLeft > 0 ? "Hint" : "No hints left"}
          {hintsLeft > 0 && <span className="text-ink-2">−20</span>}
        </button>
        {!p.revealedAnswer && (
          <button onClick={v.tutorialReveal} className="rounded-full border border-line px-3 py-1 hover:bg-paper">
            Show answer
          </button>
        )}
        <button
          onClick={v.tutorialSkip}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-ink-2 hover:bg-paper hover:text-ink"
        >
          <SkipForward className="size-3.5" /> Skip
        </button>
      </div>
    </div>
  );
}

const wrong = (p: StepProgress) => p.attempts.filter((a) => !a.correct);
