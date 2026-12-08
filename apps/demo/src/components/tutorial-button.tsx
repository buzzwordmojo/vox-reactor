"use client";

import { GraduationCap } from "lucide-react";
import { useVoiceSession } from "@/lib/voice-session";

/** Starts the voice tutorial (connecting first if needed). */
export function TutorialButton() {
  const { startTutorial, connectionState, tutorial } = useVoiceSession();
  const running = tutorial.status === "active";
  return (
    <button
      onClick={startTutorial}
      disabled={connectionState === "connecting" || running}
      className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-ink disabled:opacity-60"
    >
      <GraduationCap className="size-4" />
      {running ? "Tutorial running…" : "Take the 2-minute tutorial"}
    </button>
  );
}
