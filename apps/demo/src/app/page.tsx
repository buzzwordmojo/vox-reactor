import Link from "next/link";
import { ArrowRight, AudioLines, Braces, GraduationCap, MousePointerClick } from "lucide-react";
import { TrySaying } from "@/components/try-saying";

const STEPS = [
  {
    icon: AudioLines,
    title: "You talk",
    body: "Your voice streams to a realtime model over WebRTC. No push-to-talk; just start speaking, and interrupt it whenever you like.",
  },
  {
    icon: Braces,
    title: "It calls your tools",
    body: "You describe what the app can do as plain function definitions: navigate, add to cart, change theme. The model picks one and fills in the arguments.",
  },
  {
    icon: MousePointerClick,
    title: "Your app does the thing",
    body: "Vox Reactor hands the call to your React code, which runs it like any click handler, then tells the model how it went.",
  },
];

export default function Home() {
  return (
    <div className="space-y-20">
      <section className="grid gap-10 pt-6 md:grid-cols-[1.3fr_1fr] md:items-end">
        <div>
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-ink-2">
            <span className="size-1.5 rounded-full bg-accent" />
            Live demo · React library
          </p>
          <h1 className="font-display text-5xl font-bold leading-[1.02] tracking-tight md:text-7xl">
            Talk to this <span className="text-accent">website.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-ink-2">
            Vox Reactor is a set of React hooks that let people drive your app by
            voice. This whole site is wired up with it. Tap the mic below and ask
            it to take you somewhere, find something, or change how it looks.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/tutorial"
              className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-ink"
            >
              <GraduationCap className="size-4" /> Take the 2-minute tutorial
            </Link>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-paper"
            >
              Browse the demo shop <ArrowRight className="size-4" />
            </Link>
            <Link
              href="/docs"
              className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-2.5 text-sm font-medium hover:bg-surface"
            >
              Read the docs
            </Link>
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-surface p-6">
          <p className="font-display text-lg font-semibold">Things to say</p>
          <ul className="mt-4 space-y-3 text-ink-2">
            <li>“Take me to the shop.”</li>
            <li>“Show me just the mugs.”</li>
            <li>“Open the brass pen and add two to my cart.”</li>
            <li>“What’s in my cart?”</li>
            <li>“Sign me up for bookbinding. What else do you need?”</li>
            <li>“Stop talking so much — just chime.”</li>
            <li>“Make the site green and switch to dark mode.”</li>
            <li>“How does this work? Show me the hooks.”</li>
            <li>“Teach me how this works.” <span className="text-xs">(starts a graded tutorial)</span></li>
            <li>“Thanks, that’s all.”</li>
          </ul>
        </div>
      </section>

      <TrySaying
        title="No mic? Click one"
        phrases={["Take me to the shop", "Switch to dark mode", "What can you do?"]}
      />

      <section>
        <h2 className="font-display text-3xl font-bold tracking-tight">How it works</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="rounded-3xl border border-line bg-surface p-6">
              <div className="flex items-center justify-between">
                <s.icon className="size-6 text-accent" />
                <span className="font-mono text-xs text-ink-2">0{i + 1}</span>
              </div>
              <h3 className="mt-6 font-display text-xl font-semibold">{s.title}</h3>
              <p className="mt-2 text-ink-2">{s.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
