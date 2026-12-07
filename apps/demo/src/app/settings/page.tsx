"use client";

import { Bell, BellOff, Check, Moon, Sun, Volume2 } from "lucide-react";
import { FEEDBACK_MODES, WELCOME_MODES, useFeedback } from "@/lib/feedback";
import { TrySaying } from "@/components/try-saying";
import { ACCENT_PRESETS, useTheme } from "@/lib/theme";

const SWATCH: Record<string, string> = {
  Ember: "bg-[#f2542d]",
  Cobalt: "bg-[#2563eb]",
  Fern: "bg-[#16a34a]",
  Plum: "bg-[#9333ea]",
  Saffron: "bg-[#eab308]",
  Ink: "bg-[#111827]",
};

export default function Settings() {
  const { accent, scheme, setAccent, setScheme } = useTheme();
  const feedback = useFeedback();
  const modeIcon = { spoken: Volume2, chime: Bell, silent: BellOff };

  return (
    <div className="max-w-2xl space-y-10">
      <div>
        <h1 className="font-display text-4xl font-bold tracking-tight">Settings</h1>
        <p className="mt-2 text-ink-2">
          Everything here can be changed by voice, including colours that aren’t in
          the list. Try “make it teal” or “use hot pink”.
        </p>
      </div>

      <section className="rounded-3xl border border-line bg-surface p-6">
        <h2 className="font-display text-xl font-semibold">Accent colour</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          {ACCENT_PRESETS.map((p) => (
            <button
              key={p.name}
              onClick={() => setAccent(p.value)}
              aria-label={p.name}
              className={`grid size-11 place-items-center rounded-full text-white ring-offset-2 ring-offset-surface ${SWATCH[p.name]} ${
                accent === p.value ? "ring-2 ring-ink" : ""
              }`}
            >
              {accent === p.value && <Check className="size-4" />}
            </button>
          ))}
        </div>
        <p className="mt-3 font-mono text-xs text-ink-2">current: {accent}</p>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-6">
        <h2 className="font-display text-xl font-semibold">Appearance</h2>
        <div className="mt-4 inline-flex rounded-full border border-line p-1">
          {(["light", "dark"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setScheme(s)}
              className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm capitalize ${
                scheme === s ? "bg-ink text-paper" : "text-ink-2"
              }`}
            >
              {s === "light" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {s}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-6">
        <h2 className="font-display text-xl font-semibold">Action feedback</h2>
        <p className="mt-1 text-sm text-ink-2">
          How the assistant confirms that it did something. In Chime and Silent it still talks
          when it needs to: answering a question, asking for a missing field, or when
          something fails.
        </p>
        <div role="radiogroup" className="mt-4 grid gap-2 sm:grid-cols-3">
          {FEEDBACK_MODES.map((m) => {
            const Icon = modeIcon[m.id];
            const active = feedback.mode === m.id;
            return (
              <button
                key={m.id}
                role="radio"
                aria-checked={active}
                onClick={() => feedback.setMode(m.id)}
                className={`rounded-2xl border p-4 text-left transition-colors ${
                  active ? "border-accent bg-paper" : "border-line hover:border-ink-2"
                }`}
              >
                <Icon className={`size-5 ${active ? "text-accent" : "text-ink-2"}`} />
                <p className="mt-2 font-medium">{m.label}</p>
                <p className="text-sm text-ink-2">{m.blurb}</p>
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-surface p-6">
        <h2 className="font-display text-xl font-semibold">Welcome</h2>
        <p className="mt-1 text-sm text-ink-2">
          What the assistant says when you turn voice on. Skipped automatically when you start
          by clicking a suggestion.
        </p>
        <div role="radiogroup" className="mt-4 inline-flex flex-wrap rounded-full border border-line p-1">
          {WELCOME_MODES.map((m) => (
            <button
              key={m.id}
              role="radio"
              aria-checked={feedback.welcome === m.id}
              title={m.blurb}
              onClick={() => feedback.setWelcome(m.id)}
              className={`rounded-full px-4 py-1.5 text-sm ${
                feedback.welcome === m.id ? "bg-ink text-paper" : "text-ink-2"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm text-ink-2">
          {WELCOME_MODES.find((m) => m.id === feedback.welcome)?.blurb}
        </p>
      </section>

      <section aria-labelledby="a11y-heading" className="rounded-3xl border border-line bg-surface p-6">
        <h2 id="a11y-heading" className="font-display text-xl font-semibold">Accessibility</h2>
        <p className="mt-1 text-sm text-ink-2">
          Press <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-xs">Alt</kbd>{" "}
          + <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-xs">Shift</kbd>{" "}
          + <kbd className="rounded border border-line px-1.5 py-0.5 font-mono text-xs">V</kbd> anywhere to
          turn voice on or off.
        </p>
        <div className="mt-4 space-y-3">
          <Switch
            label="Screen reader mode"
            description="Actions are confirmed by your own screen reader, in your voice and speed, instead of the assistant speaking over it. The assistant only talks to answer you or ask a question."
            checked={feedback.screenReader}
            onChange={feedback.setScreenReader}
          />
          <Switch
            label="Page-reading only"
            description="Turns off every tool written for this site. The assistant has to read the page through its accessibility tree, like a screen reader, and operate it from there. It shows Vox Reactor working on a site it knows nothing about."
            checked={feedback.pageReadingOnly}
            onChange={feedback.setPageReadingOnly}
          />
        </div>
        <p className="mt-3 text-xs text-ink-2">Changes apply immediately, even mid-conversation.</p>
      </section>

      <TrySaying phrases={["Make it teal", "Just chime from now on", "Skip the welcome next time"]} />
    </div>
  );
}

function Switch({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-start gap-4 rounded-2xl border border-line p-4 text-left hover:border-ink-2"
    >
      <span
        aria-hidden
        className={`mt-0.5 flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          checked ? "bg-accent" : "bg-line"
        }`}
      >
        <span
          className={`size-5 rounded-full bg-surface shadow transition-transform ${checked ? "translate-x-4" : ""}`}
        />
      </span>
      <span>
        <span className="block font-medium">{label}</span>
        <span className="mt-0.5 block text-sm text-ink-2">{description}</span>
      </span>
    </button>
  );
}
