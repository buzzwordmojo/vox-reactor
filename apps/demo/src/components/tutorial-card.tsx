"use client";

import { useEffect, useState } from "react";
import { Check, GraduationCap, Lightbulb, RotateCcw, SkipForward, X } from "lucide-react";
import type { StepProgress } from "@vox-reactor/react";
import { useVoiceSession } from "@/lib/voice-session";

const SEGMENT: Record<StepProgress["status"], string> = {
  pending: "bg-line",
  active: "bg-accent/40",
  passed: "bg-accent",
  skipped: "bg-ink-2/30",
  failed: "bg-red-400",
};

function duration(ms: number) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

/** The tutorial's step card and, at the end, its report card. Sits above the voice bar. */
export function TutorialCard() {
  const v = useVoiceSession();
  const t = v.tutorial;
  const [shown, setShown] = useState<{ kind: "hint" | "answer"; text: string } | null>(null);

  // A new step starts with nothing revealed.
  useEffect(() => setShown(null), [t.index, t.status]);

  if (t.status === "idle") return null;

  if (t.status === "finished" && t.report) {
    const r = t.report;
    return (
      <section aria-label="Tutorial results" className="border-b border-line px-4 py-3">
        <div className="flex items-start gap-4">
          <div
            className="grid size-16 shrink-0 place-items-center rounded-2xl bg-accent font-display text-4xl font-bold text-accent-ink"
            aria-label={`Grade ${r.grade}`}
          >
            {r.grade}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-2">{r.title} · complete</p>
            <p className="mt-0.5 font-display text-lg font-semibold">
              {r.score} / {r.maxScore} points · {r.percent}%
            </p>
            <p className="text-xs text-ink-2">
              {r.passed} of {r.total} steps · {r.hintsUsed} {r.hintsUsed === 1 ? "hint" : "hints"} ·{" "}
              {duration(r.durationMs)}
            </p>
          </div>
          <button
            onClick={v.dismissTutorial}
            aria-label="Close results"
            className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-paper"
          >
            <X className="size-4" />
          </button>
        </div>
        <ul className="mt-3 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
          {r.steps.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                {s.status === "passed" ? (
                  <Check className="size-3.5 shrink-0 text-accent" />
                ) : (
                  <X className="size-3.5 shrink-0 text-red-500" />
                )}
                <span className="truncate">{s.title}</span>
              </span>
              <span className="shrink-0 font-mono text-ink-2">
                {s.points}
                {s.hintsUsed ? ` · ${s.hintsUsed}h` : ""}
                {s.revealed ? " · ans" : ""}
              </span>
            </li>
          ))}
        </ul>
        <button
          onClick={v.startTutorial}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-medium hover:bg-paper"
        >
          <RotateCcw className="size-3.5" /> Try again
        </button>
      </section>
    );
  }

  const step = t.steps[t.index];
  if (!step) return null;
  const goal = v.tutorialGoal;

  return (
    <section aria-label="Tutorial" className="border-b border-line px-4 py-3">
      <div className="flex items-center gap-2 text-xs text-ink-2">
        <GraduationCap className="size-4 text-accent" />
        <span className="font-semibold uppercase tracking-wide">
          Step {t.index + 1} of {t.steps.length}
          {step.kind === "quiz" && " · question"}
        </span>
        <span className="ml-auto font-mono">{t.score} pts</span>
        <button
          onClick={v.stopTutorial}
          aria-label="Stop tutorial"
          className="grid size-7 place-items-center rounded-full hover:bg-paper"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div aria-live="polite">
        <p className="mt-1 font-display font-semibold">{step.title}</p>
        <p className="text-sm text-ink-2">{goal}</p>
      </div>

      {shown && (
        <p
          className={`mt-2 rounded-xl px-3 py-2 text-sm ${
            shown.kind === "hint" ? "bg-paper" : "bg-accent/10"
          }`}
        >
          <span className="font-semibold">{shown.kind === "hint" ? "Hint: " : "Answer: "}</span>
          {shown.text}
        </p>
      )}

      <div className="mt-2 flex h-1.5 gap-1" aria-hidden="true">
        {t.steps.map((s) => (
          <span key={s.id} className={`flex-1 rounded-full ${SEGMENT[s.status]}`} />
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
        <button
          onClick={() => {
            const h = v.tutorialHint();
            setShown(h ? { kind: "hint", text: h } : { kind: "hint", text: "No more hints. You can show the answer." });
          }}
          className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1 hover:bg-paper"
        >
          <Lightbulb className="size-3.5" /> Hint <span className="text-ink-2">−20</span>
        </button>
        <button
          onClick={() => {
            const a = v.tutorialReveal();
            if (a) setShown({ kind: "answer", text: a });
          }}
          className="rounded-full border border-line px-3 py-1 hover:bg-paper"
        >
          Show answer
        </button>
        <button
          onClick={v.tutorialSkip}
          className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-ink-2 hover:bg-paper hover:text-ink"
        >
          <SkipForward className="size-3.5" /> Skip
        </button>
      </div>
    </section>
  );
}
