// ═══════════════════════════════════════════════════════════
// Tutorials: guided, graded walkthroughs run by voice.
//
// A tutorial is a list of steps. Task steps are checked against your app's
// real state (did the cart actually change?); quiz steps check the learner's
// spoken answer with your own code. The model coaches, hints and reads out
// the result, but never decides on its own that a step passed: the grade
// comes from code, so it is honest and repeatable.
//
// Framework-neutral: create a TutorialRunner, give the model TUTORIAL_TOOLS,
// route those calls to runTutorialTool, and call runner.check() whenever your
// app state changes. Each event the runner emits comes with a ready-made
// prompt to hand the model (session.sendProactivePrompt).
// ═══════════════════════════════════════════════════════════

import type { ToolDefinition, ToolResult } from "../conversation/types";

export type StepKind = "task" | "quiz";

export interface QuizVerdict {
  correct: boolean;
  /** Said to the learner on a wrong answer, e.g. "Close, but that's the second cheapest." */
  feedback?: string;
}

/** How a stepper should let the learner answer. The runner ignores it; it's for your UI and the model. */
export interface StepInput {
  type: "choice" | "text" | "number";
  /** Choices to show (and for the model to read out) */
  options?: string[];
  placeholder?: string;
}

export interface StepAttempt {
  answer: string;
  correct: boolean;
  feedback?: string;
  at: number;
}

export interface TutorialStep<Ctx = unknown> {
  id: string;
  /** Short name, shown in the UI ("Add to cart") */
  title: string;
  /** What the learner should do, or the question to answer. Shown and spoken. */
  goal: string;
  /** "task" (checked against app state) or "quiz" (checked answer). Default "task". */
  kind?: StepKind;
  /** Progressively stronger hints. Each one used costs points. */
  hints?: string[];
  /** The full answer or solution, revealed only on request (costs the most). */
  answer: string | ((ctx: Ctx) => string);
  /** Extra guidance for the model while this step is active */
  coach?: string;
  /** Points available. Default 100. */
  points?: number;
  /** Snapshot taken when the step starts, passed to `check` (so old state can't pass it) */
  begin?: (ctx: Ctx) => unknown;
  /** Task steps: has the learner done it? */
  check?: (ctx: Ctx, baseline: unknown) => boolean;
  /** Quiz steps: is this answer right? */
  accept?: (answer: string, ctx: Ctx) => boolean | QuizVerdict;
  /** Quiz steps: tries before the answer is given away. Default 3. */
  maxAttempts?: number;
  /** What widget a stepper should draw for this step */
  input?: StepInput;
}

export interface TutorialDefinition<Ctx = unknown> {
  id: string;
  title: string;
  /** One or two sentences the model uses to introduce the tutorial */
  intro?: string;
  steps: TutorialStep<Ctx>[];
  scoring?: Partial<TutorialScoring>;
}

/** Fractions of a step's points. */
export interface TutorialScoring {
  /** Lost per hint used. Default 0.2 */
  hintPenalty: number;
  /** Most a step can earn once its answer was revealed. Default 0.3 */
  revealedCap: number;
  /** Lost per wrong quiz answer. Default 0.25 */
  wrongAnswerPenalty: number;
}

const DEFAULT_SCORING: TutorialScoring = { hintPenalty: 0.2, revealedCap: 0.3, wrongAnswerPenalty: 0.25 };

export type StepStatus = "pending" | "active" | "passed" | "skipped" | "failed";

export interface StepProgress {
  id: string;
  title: string;
  kind: StepKind;
  status: StepStatus;
  hintsUsed: number;
  revealed: boolean;
  wrongAnswers: number;
  /** The hints given so far, in order (by voice or by button: one history) */
  hintsShown: string[];
  /** Every answer submitted, right or wrong, with the feedback it got */
  attempts: StepAttempt[];
  /** The answer, once revealed */
  revealedAnswer?: string;
  startedAt?: number;
  finishedAt?: number;
  points: number;
  maxPoints: number;
}

export type TutorialStatus = "idle" | "active" | "finished";

export interface TutorialReport {
  title: string;
  score: number;
  maxScore: number;
  percent: number;
  grade: "A" | "B" | "C" | "D" | "F";
  passed: number;
  total: number;
  hintsUsed: number;
  answersRevealed: number;
  durationMs: number;
  steps: StepProgress[];
  /** Short, spoken-style lines the model can draw from */
  strengths: string[];
  improvements: string[];
}

export interface TutorialState {
  status: TutorialStatus;
  title: string;
  /** Index of the active step (or steps.length when finished) */
  index: number;
  steps: StepProgress[];
  score: number;
  maxScore: number;
  startedAt?: number;
  report?: TutorialReport;
}

export type TutorialEvent =
  | { type: "started"; prompt: string }
  | { type: "step-passed"; step: StepProgress; prompt: string }
  | { type: "step-skipped"; step: StepProgress; prompt: string }
  | { type: "finished"; report: TutorialReport; prompt: string }
  | { type: "stopped"; prompt: string };

type Listener = (state: TutorialState) => void;
type EventListener = (event: TutorialEvent) => void;

export function gradeFor(percent: number): TutorialReport["grade"] {
  if (percent >= 90) return "A";
  if (percent >= 80) return "B";
  if (percent >= 70) return "C";
  if (percent >= 60) return "D";
  return "F";
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const optionsText = (step: { input?: StepInput }) =>
  step.input?.options?.length ? ` Choices: ${step.input.options.join(", ")}.` : "";

export class TutorialRunner<Ctx = unknown> {
  private def: TutorialDefinition<Ctx>;
  private getContext: () => Ctx;
  private scoring: TutorialScoring;
  private state: TutorialState;
  private baselines = new Map<string, unknown>();
  private listeners = new Set<Listener>();
  private eventListeners = new Set<EventListener>();
  /** Last answer that passed a question via offerAnswer, so the model re-submitting it doesn't count twice */
  private recentPass?: { text: string; at: number; prompt: string; claimed: boolean };

  constructor(def: TutorialDefinition<Ctx>, getContext: () => Ctx) {
    this.def = def;
    this.getContext = getContext;
    this.scoring = { ...DEFAULT_SCORING, ...def.scoring };
    this.state = this.fresh("idle");
  }

  // ─── State ──────────────────────────────────────────────────

  getState(): TutorialState {
    return this.state;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  /** Step passed/skipped, tutorial started/finished. Each event carries a prompt for the model. */
  onEvent(fn: EventListener): () => void {
    this.eventListeners.add(fn);
    return () => {
      this.eventListeners.delete(fn);
    };
  }

  get active(): boolean {
    return this.state.status === "active";
  }

  get currentStep(): TutorialStep<Ctx> | undefined {
    return this.active ? this.def.steps[this.state.index] : undefined;
  }

  private fresh(status: TutorialStatus): TutorialState {
    const steps = this.def.steps.map<StepProgress>((s) => ({
      id: s.id,
      title: s.title,
      kind: s.kind ?? "task",
      status: "pending",
      hintsUsed: 0,
      revealed: false,
      wrongAnswers: 0,
      hintsShown: [],
      attempts: [],
      points: 0,
      maxPoints: s.points ?? 100,
    }));
    return {
      status,
      title: this.def.title,
      index: 0,
      steps,
      score: 0,
      maxScore: steps.reduce((n, s) => n + s.maxPoints, 0),
    };
  }

  private commit(patch: Partial<TutorialState>) {
    const next = { ...this.state, ...patch };
    next.score = next.steps.reduce((n, s) => n + s.points, 0);
    this.state = next;
    for (const fn of this.listeners) fn(next);
  }

  private emit(event: TutorialEvent) {
    for (const fn of this.eventListeners) fn(event);
  }

  private patchStep(i: number, patch: Partial<StepProgress>): StepProgress {
    const steps = this.state.steps.slice();
    steps[i] = { ...steps[i]!, ...patch };
    this.commit({ steps });
    return steps[i]!;
  }

  private beginStep(i: number) {
    const step = this.def.steps[i];
    if (!step) return;
    this.baselines.set(step.id, step.begin?.(this.getContext()));
    this.patchStep(i, { status: "active", startedAt: Date.now() });
  }

  /** What a step earns given its hints, reveal and wrong answers. */
  private earned(p: StepProgress): number {
    const s = this.scoring;
    let frac = 1 - p.hintsUsed * s.hintPenalty - p.wrongAnswers * s.wrongAnswerPenalty;
    if (p.revealed) frac = Math.min(frac, s.revealedCap);
    return Math.round(Math.max(0, frac) * p.maxPoints);
  }

  // ─── Lifecycle ──────────────────────────────────────────────

  start(): TutorialEvent {
    this.baselines.clear();
    this.state = { ...this.fresh("active"), startedAt: Date.now() };
    this.beginStep(0);
    const first = this.def.steps[0]!;
    const event: TutorialEvent = {
      type: "started",
      prompt: `[Tutorial "${this.def.title}" started: ${this.def.steps.length} steps. ${this.def.intro ?? ""} Introduce it in one sentence (mention hints are available but cost points), then give step 1: ${first.title}. ${first.goal}${optionsText(first)} Do not do it for them.]`,
    };
    this.emit(event);
    return event;
  }

  stop(): TutorialEvent | null {
    if (!this.active) return null;
    this.commit({ status: "idle" });
    const event: TutorialEvent = {
      type: "stopped",
      prompt: `[Tutorial stopped by the user. Acknowledge in a few words.]`,
    };
    this.emit(event);
    return event;
  }

  /** Back to idle with no progress (e.g. after showing the report). Emits no event. */
  reset(): void {
    this.baselines.clear();
    this.state = this.fresh("idle");
    for (const fn of this.listeners) fn(this.state);
  }

  /** Evaluate the active task step against current app state. Call after any state change. */
  check(): TutorialEvent | null {
    const step = this.currentStep;
    if (!step || (step.kind ?? "task") !== "task" || !step.check) return null;
    if (!step.check(this.getContext(), this.baselines.get(step.id))) return null;
    return this.pass();
  }

  private pass(): TutorialEvent {
    const i = this.state.index;
    const progress = this.state.steps[i]!;
    const done = this.patchStep(i, { status: "passed", finishedAt: Date.now(), points: this.earned(progress) });
    return this.advance(done, "step-passed");
  }

  private advance(done: StepProgress, type: "step-passed" | "step-skipped"): TutorialEvent {
    const nextIndex = this.state.index + 1;
    const next = this.def.steps[nextIndex];
    const n = this.def.steps.length;
    if (!next) {
      this.commit({ index: nextIndex });
      return this.finish();
    }
    this.commit({ index: nextIndex });
    this.beginStep(nextIndex);
    const how =
      type === "step-passed"
        ? `Step ${nextIndex} of ${n}, "${done.title}", passed (${done.points} of ${done.maxPoints} points${done.hintsUsed ? `, ${plural(done.hintsUsed, "hint")}` : ""}). Congratulate them in a few words`
        : `Step ${nextIndex} of ${n}, "${done.title}", skipped (0 points). Acknowledge it in a few words`;
    const event: TutorialEvent = {
      type,
      step: done,
      prompt: `[Tutorial: ${how}, then give step ${nextIndex + 1}: ${next.title}. ${next.goal}${optionsText(next)} ${next.kind === "quiz" ? "It's a question: wait for their answer." : "Let them do it; don't do it for them."}]`,
    };
    this.emit(event);
    return event;
  }

  private finish(): TutorialEvent {
    const report = this.report();
    this.commit({ status: "finished", report });
    const event: TutorialEvent = {
      type: "finished",
      report,
      prompt: `[Tutorial finished. Start your reply with this sentence, word for word: "That's the tutorial done: you got ${report.grade === "A" || report.grade === "F" ? "an" : "a"} ${report.grade}, ${report.score} out of ${report.maxScore} points." Then one short sentence that praises one thing (${report.strengths[0] ?? "they finished"}) and suggests one thing to work on (${report.improvements[0] ?? "nothing, it was a clean run"}). Nothing else.]`,
    };
    this.emit(event);
    return event;
  }

  // ─── Learner actions (usually via the model's tools) ───────

  /** Next hint for the active step, or null when there are no more. */
  hint(): { hint: string; remaining: number; cost: number } | null {
    const step = this.currentStep;
    if (!step) return null;
    const i = this.state.index;
    const used = this.state.steps[i]!.hintsUsed;
    const hints = step.hints ?? [];
    if (used >= hints.length) return null;
    this.patchStep(i, { hintsUsed: used + 1, hintsShown: [...this.state.steps[i]!.hintsShown, hints[used]!] });
    return {
      hint: hints[used]!,
      remaining: hints.length - used - 1,
      cost: Math.round(this.scoring.hintPenalty * (step.points ?? 100)),
    };
  }

  private answerFor(step: TutorialStep<Ctx>): string {
    return typeof step.answer === "function" ? step.answer(this.getContext()) : step.answer;
  }

  private recordAttempt(i: number, answer: string, verdict: QuizVerdict) {
    const attempt: StepAttempt = { answer: answer.trim(), correct: verdict.correct, feedback: verdict.feedback, at: Date.now() };
    this.patchStep(i, { attempts: [...this.state.steps[i]!.attempts, attempt] });
  }

  /** Give away the answer for the active step. */
  reveal(): string | null {
    const step = this.currentStep;
    if (!step) return null;
    const answer = this.answerFor(step);
    this.patchStep(this.state.index, { revealed: true, revealedAnswer: answer });
    return answer;
  }

  /** Submit an answer to the active quiz step. */
  answer(text: string): { correct: boolean; feedback?: string; attemptsLeft: number; event: TutorialEvent | null } {
    const step = this.currentStep;
    if (!step || step.kind !== "quiz" || !step.accept) {
      return { correct: false, feedback: "The current step isn't a question.", attemptsLeft: 0, event: null };
    }
    const raw = step.accept(text, this.getContext());
    const verdict: QuizVerdict = typeof raw === "boolean" ? { correct: raw } : raw;
    const i = this.state.index;
    this.recordAttempt(i, text, verdict);
    if (verdict.correct) return { ...verdict, attemptsLeft: 0, event: this.pass() };

    const wrong = this.state.steps[i]!.wrongAnswers + 1;
    const max = step.maxAttempts ?? 3;
    this.patchStep(i, { wrongAnswers: wrong });
    if (wrong >= max) {
      // Out of tries: give the answer, score what's left, move on.
      this.patchStep(i, { revealed: true, revealedAnswer: this.answerFor(step) });
      const done = this.patchStep(i, { status: "failed", finishedAt: Date.now(), points: 0 });
      return {
        correct: false,
        feedback: `${verdict.feedback ? verdict.feedback + " " : ""}The answer was: ${this.answerFor(step)}`,
        attemptsLeft: 0,
        event: this.advance(done, "step-skipped"),
      };
    }
    return { ...verdict, attemptsLeft: max - wrong, event: null };
  }

  /**
   * Safety net for question steps: pass anything the learner says (or types)
   * here. A correct answer passes the step even if the model forgets to submit
   * it; anything else is ignored, never counted as a wrong answer.
   */
  offerAnswer(text: string): TutorialEvent | null {
    const step = this.currentStep;
    if (!step || step.kind !== "quiz" || !step.accept || !text.trim()) return null;
    const raw = step.accept(text, this.getContext());
    const correct = typeof raw === "boolean" ? raw : raw.correct;
    if (!correct) return null;
    this.recordAttempt(this.state.index, text, { correct: true });
    const event = this.pass();
    this.recentPass = { text: text.trim().toLowerCase(), at: Date.now(), prompt: event.prompt, claimed: false };
    return event;
  }

  /** The prompt for an answer that offerAnswer already passed in the last few seconds. */
  alreadyPassed(text: string): string | null {
    const r = this.recentPass;
    if (!r || Date.now() - r.at > 15_000) return null;
    const t = text.trim().toLowerCase();
    if (!t || !(r.text.includes(t) || t.includes(r.text))) return null;
    r.claimed = true;
    return r.prompt;
  }

  /**
   * True once the model has submitted the answer that offerAnswer passed, so
   * it has the step's news in its tool result. Use it to avoid telling it twice.
   */
  passWasClaimed(): boolean {
    return !!this.recentPass?.claimed;
  }

  skip(): TutorialEvent | null {
    if (!this.active) return null;
    const i = this.state.index;
    const done = this.patchStep(i, { status: "skipped", finishedAt: Date.now(), points: 0 });
    return this.advance(done, "step-skipped");
  }

  // ─── Reporting ──────────────────────────────────────────────

  report(): TutorialReport {
    const steps = this.state.steps;
    const score = steps.reduce((n, s) => n + s.points, 0);
    const maxScore = steps.reduce((n, s) => n + s.maxPoints, 0);
    const percent = maxScore ? Math.round((score / maxScore) * 100) : 0;
    const passed = steps.filter((s) => s.status === "passed");
    const clean = passed.filter((s) => !s.hintsUsed && !s.revealed && !s.wrongAnswers);
    const missed = steps.filter((s) => s.status === "skipped" || s.status === "failed");
    const helped = passed.filter((s) => s.hintsUsed || s.revealed || s.wrongAnswers);

    const strengths: string[] = [];
    if (clean.length) strengths.push(`did ${clean.map((s) => s.title.toLowerCase()).join(", ")} with no help`);
    if (passed.some((s) => s.kind === "quiz" && !s.wrongAnswers)) strengths.push("answered the questions first try");
    if (passed.length === steps.length) strengths.push("finished every step");

    const improvements: string[] = [];
    if (missed.length) improvements.push(`come back to ${missed.map((s) => s.title.toLowerCase()).join(", ")}`);
    const h = helped[0];
    if (h) {
      const name = h.title.toLowerCase();
      improvements.push(
        h.revealed
          ? `try ${name} again without looking at the answer`
          : h.wrongAnswers
            ? `get ${name} right on the first try`
            : `try ${name} again without a hint`
      );
    }

    return {
      title: this.def.title,
      score,
      maxScore,
      percent,
      grade: gradeFor(percent),
      passed: passed.length,
      total: steps.length,
      hintsUsed: steps.reduce((n, s) => n + s.hintsUsed, 0),
      answersRevealed: steps.filter((s) => s.revealed).length,
      durationMs: this.state.startedAt ? Date.now() - this.state.startedAt : 0,
      steps: steps.map((s) => ({ ...s })),
      strengths,
      improvements,
    };
  }

  /** Plain-text status for the model. */
  describe(): Record<string, unknown> {
    const s = this.state;
    const step = this.currentStep;
    const p = step ? s.steps[s.index] : undefined;
    return {
      tutorial: s.title,
      status: s.status,
      step: step ? `${s.index + 1} of ${s.steps.length}` : undefined,
      title: step?.title,
      kind: step?.kind ?? (step ? "task" : undefined),
      goal: step?.goal,
      coach: step?.coach,
      choices: step?.input?.options,
      hintsUsed: p?.hintsUsed,
      hintsLeft: step ? (step.hints?.length ?? 0) - (p?.hintsUsed ?? 0) : undefined,
      triedSoFar: p?.attempts.filter((a) => !a.correct).map((a) => a.answer),
      score: `${s.score} of ${s.maxScore}`,
      grade: s.report ? `${s.report.grade} (${s.report.percent}%)` : undefined,
      // What worked and what didn't, step by step
      history: s.steps
        .filter((x) => x.status !== "pending" && x.status !== "active")
        .map((x) => ({
          step: x.title,
          result: x.status,
          points: `${x.points}/${x.maxPoints}`,
          wrongAnswers: x.attempts.filter((a) => !a.correct).map((a) => a.answer),
          hints: x.hintsUsed,
          answerRevealed: x.revealed,
        })),
    };
  }
}

// ─── Model-facing tools ──────────────────────────────────────

const tool = (
  name: string,
  description: string,
  properties: Record<string, unknown> = {},
  required: string[] = []
): ToolDefinition => ({ type: "function", name, description, parameters: { type: "object", properties, required } });

export const TUTORIAL_TOOLS: ToolDefinition[] = [
  tool("startTutorial", "Start the guided tutorial (or restart it from step 1)."),
  tool(
    "tutorialStatus",
    "The tutorial's live state: current step and its choices, what the learner has tried, the score so far, and a step-by-step history of what passed and failed. Call this whenever they ask how they're doing."
  ),
  tool(
    "tutorialHint",
    "Give the next hint for the current step. Costs points: only when the learner asks for help or is clearly stuck."
  ),
  tool(
    "tutorialRevealAnswer",
    "Reveal the full answer to the current step. Costs most of the step's points: only when the learner explicitly asks for the answer."
  ),
  tool(
    "tutorialAnswer",
    "Submit the learner's answer to the current question step, exactly as they said it. The app checks it; do not judge it yourself.",
    { answer: { type: "string", description: "The learner's answer, verbatim" } },
    ["answer"]
  ),
  tool("tutorialSkip", "Skip the current step (scores 0 for it). Only when the learner asks to skip."),
  tool("stopTutorial", "Stop the tutorial."),
];

export const TUTORIAL_TOOL_NAMES = new Set(TUTORIAL_TOOLS.map((t) => t.name));

export const TUTORIAL_INSTRUCTIONS = `You can run a guided tutorial (startTutorial when the user asks for one, a lesson, or to learn how this works).
- The app checks every task step itself and tells you when one is passed with a [Tutorial: …] message. Never say a step is done until you get that message, and never do a task step for the learner: coach them to do it by asking you.
- Question steps: the moment the learner gives an answer, call tutorialAnswer with their exact words before saying anything about it. Never tell them yourself whether it is right; the tool decides.
- Never give a hint, clue or answer from your own knowledge. When the learner asks for help, call tutorialHint (or tutorialRevealAnswer if they ask for the answer) and pass on exactly what it returns. They cost points, so mention that briefly.
- When asked how they're doing (or what they got wrong), call tutorialStatus and answer from it; don't count from memory.
- When the tutorial finishes, read out the grade exactly as the [Tutorial finished …] message gives it.`;

/**
 * Run a tutorial tool call. Returns null when `name` isn't a tutorial tool,
 * so it composes with your own handler. Events (step passed, finished…) are
 * also emitted to `runner.onEvent` listeners; the result message carries the
 * same prompt so the model can speak it in its reply.
 */
export function runTutorialTool<Ctx>(
  runner: TutorialRunner<Ctx>,
  name: string,
  args: Record<string, unknown>
): ToolResult | null {
  if (!TUTORIAL_TOOL_NAMES.has(name)) return null;
  const notActive: ToolResult = { success: false, message: "No tutorial is running. Use startTutorial." };
  switch (name) {
    case "startTutorial": {
      const e = runner.start();
      return { success: true, message: e.prompt, data: runner.describe() };
    }
    case "tutorialStatus":
      return { success: true, message: runner.active ? "Tutorial status" : "No tutorial running", data: runner.describe() };
    case "tutorialHint": {
      if (!runner.active) return notActive;
      const h = runner.hint();
      return h
        ? {
            success: true,
            message: `Hint (already charged, ${h.cost} points): "${h.hint}". Read this hint to the learner now, then wait for their answer.`,
            data: { hintsLeft: h.remaining },
          }
        : { success: false, message: "No hints left for this step. The learner can ask for the answer instead." };
    }
    case "tutorialRevealAnswer": {
      if (!runner.active) return notActive;
      const a = runner.reveal();
      return { success: true, message: `Answer (already charged): "${a}". Tell the learner, then let them give it to finish the step.` };
    }
    case "tutorialAnswer": {
      const said = String(args.answer ?? "");
      const earlier = runner.alreadyPassed(said);
      if (earlier) return { success: true, message: `Correct! (already counted) ${earlier}` };
      if (!runner.active) return notActive;
      const r = runner.answer(said);
      if (r.correct) return { success: true, message: `Correct! ${r.event?.prompt ?? ""}` };
      if (r.event) return { success: false, message: `Wrong. ${r.feedback ?? ""} ${r.event.prompt}` };
      return {
        success: false,
        message: `Not right. ${r.feedback ?? ""} ${r.attemptsLeft} ${r.attemptsLeft === 1 ? "try" : "tries"} left. Encourage them to try again; don't give the answer.`,
      };
    }
    case "tutorialSkip": {
      const e = runner.skip();
      return e ? { success: true, message: e.prompt } : notActive;
    }
    case "stopTutorial": {
      const e = runner.stop();
      return e ? { success: true, message: e.prompt } : notActive;
    }
    default:
      return null;
  }
}
