import { describe, expect, it } from "vitest";
import { TutorialRunner, runTutorialTool, type TutorialDefinition } from "./index";

interface Ctx { count: number; }

const def: TutorialDefinition<Ctx> = {
  id: "t",
  title: "Test",
  steps: [
    {
      id: "inc",
      title: "Increment",
      goal: "Make the count go up.",
      hints: ["h1", "h2"],
      answer: "Say up.",
      begin: (c) => c.count,
      check: (c, base) => c.count > (base as number),
    },
    {
      id: "q",
      title: "Question",
      kind: "quiz",
      goal: "What is 2+2?",
      answer: (c) => `4 (count is ${c.count})`,
      accept: (a) => (a.includes("4") ? true : { correct: false, feedback: "Nope." }),
      maxAttempts: 2,
    },
  ],
};

const setup = (count = 0) => {
  const ctx = { count };
  const runner = new TutorialRunner(def, () => ctx);
  const events: string[] = [];
  runner.onEvent((e) => events.push(e.type));
  return { ctx, runner, events };
};

describe("TutorialRunner", () => {
  it("only passes a task step on a change made after it began", () => {
    const { ctx, runner } = setup(5);
    runner.start();
    expect(runner.check()).toBeNull(); // already 5 at start: not enough
    ctx.count = 6;
    expect(runner.check()?.type).toBe("step-passed");
    expect(runner.getState().steps[0]).toMatchObject({ status: "passed", points: 100 });
    expect(runner.getState().index).toBe(1);
  });

  it("charges hints and caps a revealed step", () => {
    const { ctx, runner } = setup();
    runner.start();
    expect(runner.hint()?.hint).toBe("h1");
    expect(runner.reveal()).toBe("Say up.");
    ctx.count = 1;
    runner.check();
    expect(runner.getState().steps[0]!.points).toBe(30); // min(1 - 0.2, 0.3)
  });

  it("grades quiz answers, and gives the answer away after the last try", () => {
    const { ctx, runner, events } = setup();
    runner.start();
    ctx.count = 1;
    runner.check();
    const wrong = runner.answer("5");
    expect(wrong).toMatchObject({ correct: false, attemptsLeft: 1, feedback: "Nope." });
    const out = runner.answer("6");
    expect(out.feedback).toContain("4 (count is 1)");
    expect(runner.getState().status).toBe("finished");
    const report = runner.getState().report!;
    expect(report).toMatchObject({ score: 100, maxScore: 200, percent: 50, grade: "F", passed: 1 });
    // The last step going wrong ends the tutorial directly: no separate skip event.
    expect(events).toEqual(["started", "step-passed", "finished"]);
  });

  it("finishes with an A when everything is clean", () => {
    const { ctx, runner } = setup();
    runner.start();
    ctx.count = 1;
    runner.check();
    const r = runner.answer("it's 4");
    expect(r.correct).toBe(true);
    expect(r.event?.type).toBe("finished");
    expect(r.event?.prompt).toContain("you got an A, 200 out of 200 points");
  });

  it("exposes it all as model tools", () => {
    const { runner } = setup();
    expect(runTutorialTool(runner, "navigate", {})).toBeNull();
    expect(runTutorialTool(runner, "tutorialHint", {})?.success).toBe(false); // not started
    expect(runTutorialTool(runner, "startTutorial", {})?.message).toContain("step 1: Increment");
    expect(runTutorialTool(runner, "tutorialHint", {})?.message).toContain("h1");
    expect(runTutorialTool(runner, "tutorialSkip", {})?.message).toContain("step 2: Question");
    expect(runTutorialTool(runner, "tutorialAnswer", { answer: "4" })?.message).toContain("Tutorial finished");
  });

  it("passes a question from anything the learner says, without penalising non-answers", () => {
    const { ctx, runner } = setup();
    runner.start();
    ctx.count = 1;
    runner.check();
    expect(runner.offerAnswer("can I get a hint?")).toBeNull();
    expect(runner.getState().steps[1]!.wrongAnswers).toBe(0);
    expect(runner.offerAnswer("I think it's 4")?.type).toBe("finished");
    // The model submitting the same answer afterwards doesn't count twice.
    expect(runTutorialTool(runner, "tutorialAnswer", { answer: "it's 4" })?.message).toContain("already counted");
    expect(runner.getState().report!.grade).toBe("A");
  });

  it("keeps a history of what worked and what didn't", () => {
    const { ctx, runner } = setup();
    runner.start();
    runner.hint();
    ctx.count = 1;
    runner.check();
    runner.answer("5");
    runner.reveal();
    const q = runner.getState().steps[1]!;
    expect(runner.getState().steps[0]!.hintsShown).toEqual(["h1"]);
    expect(q.attempts).toMatchObject([{ answer: "5", correct: false, feedback: "Nope." }]);
    expect(q.revealedAnswer).toBe("4 (count is 1)");
    const d = runner.describe() as { triedSoFar: string[]; history: { step: string; result: string }[] };
    expect(d.triedSoFar).toEqual(["5"]);
    expect(d.history).toMatchObject([{ step: "Increment", result: "passed" }]);
  });
});
