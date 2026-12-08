"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  ChevronUp,
  Loader2,
  Mic,
  MicOff,
  Send,
  Square,
  Volume2,
  Wrench,
} from "lucide-react";
import { useVoiceSession } from "@/lib/voice-session";
import { formatUsd, type UsageSnapshot } from "@vox-reactor/react";
import { FEEDBACK_MODES, useFeedback } from "@/lib/feedback";
import { TutorialCard } from "./tutorial-card";

const MODE_ICON = { spoken: Volume2, chime: Bell, silent: BellOff };

type Tab = "conversation" | "activity" | "cost";

function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function VoiceBar() {
  const v = useVoiceSession();
  const feedback = useFeedback();
  const ModeIcon = MODE_ICON[feedback.mode];
  const modeLabel = FEEDBACK_MODES.find((m) => m.id === feedback.mode)!.label;
  const cycleMode = () => {
    const order = FEEDBACK_MODES.map((m) => m.id);
    feedback.setMode(order[(order.indexOf(feedback.mode) + 1) % order.length]);
  };
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("activity");
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const connecting = v.connectionState === "connecting";

  // Open the panel the first time the AI does something, so people see it.
  const sawActivity = useRef(false);
  useEffect(() => {
    if (v.activity.length > 0 && !sawActivity.current) {
      sawActivity.current = true;
      setOpen(true);
      setTab("activity");
    }
  }, [v.activity.length]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [v.conversationHistory.length, tab]);

  const status = connecting
    ? "Connecting…"
    : v.connectionState === "error"
      ? "Couldn't connect"
      : !v.isConnected
        ? "Tap the mic to talk"
        : v.userIsSpeaking
          ? "Listening…"
          : v.isSpeaking
            ? "Speaking…"
            : "Go ahead — I'm listening";

  const caption =
    v.connectionState === "error"
      ? v.error
      : v.streamingTranscript ||
        (v.isConnected ? v.finalTranscript && `“${v.finalTranscript}”` : "");

  const send = () => {
    if (!draft.trim()) return;
    v.trySaying(draft.trim());
    setDraft("");
  };

  return (
    <div
      data-vox-ignore
      role="region"
      aria-label="Voice assistant"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-4"
    >
      <div className="pointer-events-auto mx-auto max-w-2xl overflow-hidden rounded-3xl border-2 border-accent bg-surface shadow-2xl shadow-black/10">
        <TutorialCard />
        {open && (
          <div className="border-b border-line">
            <div className="flex gap-1 px-4 pt-3 text-xs font-medium">
              {(["activity", "conversation", "cost"] as Tab[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTab(t)}
                  className={`rounded-full px-3 py-1 capitalize transition-colors ${
                    tab === t ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"
                  }`}
                >
                  {t === "activity"
                    ? `What the AI did (${v.activity.length})`
                    : t === "conversation"
                      ? "Transcript"
                      : `Cost ${formatUsd(v.usage.costUsd)}`}
                </button>
              ))}
            </div>

            <div ref={scrollRef} id="vox-panel" className="max-h-[40vh] overflow-y-auto px-4 py-3 text-sm sm:max-h-60">
              {tab === "cost" ? (
                <CostPanel usage={v.usage} />
              ) : tab === "activity" ? (
                v.activity.length === 0 ? (
                  <p className="text-ink-2">
                    Every tool call the assistant makes shows up here: the function, its
                    arguments, and what happened.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {v.activity.map((a) => (
                      <li key={a.id} className="flex items-start gap-2">
                        <Wrench
                          className={`mt-0.5 size-3.5 shrink-0 ${a.ok ? "text-accent" : "text-red-500"}`}
                        />
                        <div className="min-w-0">
                          <code className="font-mono text-xs">
                            {a.tool}({Object.keys(a.args).length ? JSON.stringify(a.args) : ""})
                          </code>
                          <div className="text-xs text-ink-2">{a.message}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )
              ) : v.conversationHistory.length === 0 ? (
                <p className="text-ink-2">Nothing said yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {v.conversationHistory.map((m) => (
                    <li key={m.id}>
                      <span
                        className={`mr-1.5 text-xs font-semibold uppercase tracking-wide ${
                          m.role === "user" ? "text-ink-2" : "text-accent"
                        }`}
                      >
                        {m.role === "user" ? "You" : "Vox"}
                      </span>
                      {m.content}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex gap-2 px-4 pb-3">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                placeholder="Or type a request…"
                className="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2 text-sm outline-none focus:border-accent"
              />
              <button
                onClick={send}
                aria-label="Send"
                className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-accent-ink"
              >
                <Send className="size-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 p-2 sm:gap-4 sm:p-3 sm:pr-4">
          <button
            onClick={v.isConnected ? v.disconnect : () => void v.connect()}
            disabled={connecting}
            aria-label={v.isConnected ? "Stop voice" : "Start voice"}
            aria-pressed={v.isConnected}
            aria-keyshortcuts="Alt+Shift+V"
            title="Voice (Alt+Shift+V)"
            className="relative grid size-12 shrink-0 sm:size-14 place-items-center rounded-full bg-accent text-accent-ink transition-transform hover:scale-105 disabled:opacity-60"
          >
            {v.isConnected && (v.userIsSpeaking || v.isSpeaking) && (
              <span className="mic-ring absolute inset-0 rounded-full bg-accent" />
            )}
            <span className="relative">
              {connecting ? (
                <Loader2 className="size-6 animate-spin" />
              ) : v.isConnected ? (
                <Mic className="size-6" />
              ) : (
                <MicOff className="size-6" />
              )}
            </span>
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  v.isConnected
                    ? v.userIsSpeaking
                      ? "animate-pulse bg-red-500"
                      : "bg-green-500"
                    : connecting
                      ? "animate-pulse bg-yellow-500"
                      : "bg-ink-2/40"
                }`}
              />
              <span className="truncate">{status}</span>
              {v.remainingMs !== null && (
                <span className="ml-auto font-mono text-xs text-ink-2">
                  {formatClock(v.remainingMs)}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-sm text-ink-2">
              {caption || "Try: “show me the bags” or “add a camp mug to my cart”"}
            </p>
          </div>

          {v.isSpeaking && (
            <button
              onClick={v.interruptSpeech}
              aria-label="Interrupt"
              className="grid size-10 shrink-0 place-items-center rounded-full border border-line hover:bg-paper sm:size-9"
            >
              <Square className="size-3.5" />
            </button>
          )}
          <button
            onClick={cycleMode}
            aria-label={`Action feedback: ${modeLabel}. Click to change.`}
            title={`Action feedback: ${modeLabel}`}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-line hover:bg-paper sm:size-9"
          >
            <ModeIcon className="size-4" />
          </button>
          <button
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="vox-panel"
            aria-label={open ? "Collapse panel" : "Expand panel"}
            className="grid size-10 shrink-0 place-items-center rounded-full border border-line hover:bg-paper sm:size-9"
          >
            <ChevronUp className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        </div>
      </div>
    </div>
  );
}

function CostPanel({ usage }: { usage: UsageSnapshot }) {
  const t = usage.tokens;
  const audioIn = t.audioIn + t.audioInCached;
  const textIn = t.textIn + t.textInCached;
  const cached = t.audioInCached + t.textInCached;
  if (usage.responses === 0) {
    return (
      <p className="text-ink-2">
        Once you talk, this shows what each turn costs, from the token counts the model reports
        after every response.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <span className="font-display text-2xl font-semibold">{formatUsd(usage.costUsd)}</span>
        <span className="text-xs text-ink-2">
          {usage.turns} {usage.turns === 1 ? "turn" : "turns"} · {usage.responses} responses ·{" "}
          {usage.model ?? "model unknown"}
          {!usage.priced && " (no price on file)"}
        </span>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
        <div><dt className="text-ink-2">Audio in</dt><dd className="font-mono">{audioIn.toLocaleString()}</dd></div>
        <div><dt className="text-ink-2">Audio out</dt><dd className="font-mono">{t.audioOut.toLocaleString()}</dd></div>
        <div><dt className="text-ink-2">Text in</dt><dd className="font-mono">{textIn.toLocaleString()}</dd></div>
        <div><dt className="text-ink-2">Cached</dt><dd className="font-mono">{cached.toLocaleString()}</dd></div>
      </dl>
      <ul className="space-y-1 text-xs">
        {[...usage.recentTurns].reverse().map((turn) => (
          <li key={`${turn.index}-${turn.startedAt}`} className="flex justify-between gap-2 border-t border-line pt-1">
            <span className="text-ink-2">
              {turn.index === 0 ? "Greeting" : `Turn ${turn.index}`} · {turn.responses}{" "}
              {turn.responses === 1 ? "response" : "responses"}
            </span>
            <span className="font-mono">{formatUsd(turn.costUsd)}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-ink-2">
        Estimated from list prices. Later turns cost more because the whole conversation is sent
        again each time (cached input is billed at a steep discount).
      </p>
    </div>
  );
}
