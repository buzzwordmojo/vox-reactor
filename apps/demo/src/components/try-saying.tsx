"use client";

import { MessageCircle } from "lucide-react";
import { useVoiceSession } from "@/lib/voice-session";

export function TrySaying({
  phrases,
  title = "Try saying",
}: {
  phrases: string[];
  title?: string;
}) {
  const { trySaying, connectionState } = useVoiceSession();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-2">
        <MessageCircle className="size-3.5" />
        {title}
      </span>
      {phrases.map((p) => (
        <button
          key={p}
          onClick={() => trySaying(p)}
          disabled={connectionState === "connecting"}
          title="Click to send this as if you said it"
          className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
        >
          “{p}”
        </button>
      ))}
    </div>
  );
}
