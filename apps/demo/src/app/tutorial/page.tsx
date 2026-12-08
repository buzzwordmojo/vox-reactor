import { TutorialStepper } from "@/components/tutorial-stepper";
import { TrySaying } from "@/components/try-saying";

export const metadata = { title: "Tutorial — Vox Reactor demo" };

export default function TutorialPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header>
        <p className="text-sm font-medium text-accent">Tutorial</p>
        <h1 className="mt-1 font-display text-4xl font-bold tracking-tight">Voice basics</h1>
        <p className="mt-3 text-ink-2">
          Six quick questions, then a grade. The stepper below is an ordinary React component: you can click
          through it, or talk. The assistant reads the same state, so it knows which step you&apos;re on, what
          you&apos;ve tried, and what passed or failed. Hints and shown answers cost points.
        </p>
      </header>

      <TrySaying title="Try saying" phrases={["Start the tutorial", "Give me a hint", "How did I do so far?"]} />

      <TutorialStepper />
    </div>
  );
}
