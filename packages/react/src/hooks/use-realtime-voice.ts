"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import {
  VoxSession,
  type VoxSessionOptions,
  type VoxSessionState,
} from "@vox-reactor/core";
import { useVoxReactorConfig } from "../context/vox-provider";

// ═══════════════════════════════════════════════════════════
// useRealtimeVoice — React binding for VoxSession
// All session logic lives in @vox-reactor/core; this hook only keeps one
// session per component, mirrors its state into React, and keeps the
// latest callbacks wired in.
// ═══════════════════════════════════════════════════════════

export type UseRealtimeVoiceOptions = VoxSessionOptions;

export interface UseRealtimeVoiceReturn extends VoxSessionState {
  connect: () => Promise<void>;
  disconnect: () => void;
  clearConversationHistory: () => void;
  interruptSpeech: () => void;
  sendTextMessage: (text: string) => void;
  sendProactivePrompt: (promptText?: string) => void;
  /** Patch the live session (instructions, tools, voice settings…) mid-conversation */
  updateSession: (session: Record<string, unknown>) => void;
  /** Add background context the model should know, without prompting a reply */
  sendContext: (text: string) => void;
  /** The underlying framework-neutral session */
  session: VoxSession;
}

export function useRealtimeVoice(
  options: UseRealtimeVoiceOptions = {}
): UseRealtimeVoiceReturn {
  const config = useVoxReactorConfig();

  const sessionRef = useRef<VoxSession | null>(null);
  if (!sessionRef.current) sessionRef.current = new VoxSession(config, options);
  const session = sessionRef.current;

  // Latest callbacks and config, without reconnecting
  session.setOptions(options);
  session.setConfig(config);

  const state = useSyncExternalStore(
    useCallback((cb: () => void) => session.subscribe(cb), [session]),
    () => session.getState(),
    () => session.getState()
  );

  useEffect(() => () => session.disconnect(), [session]);

  const actions = useMemo(
    () => ({
      connect: () => session.connect(),
      disconnect: () => session.disconnect(),
      clearConversationHistory: () => session.clearConversationHistory(),
      interruptSpeech: () => session.interruptSpeech(),
      sendTextMessage: (text: string) => session.sendTextMessage(text),
      sendProactivePrompt: (prompt?: string) => session.sendProactivePrompt(prompt),
      updateSession: (patch: Record<string, unknown>) => session.updateSession(patch),
      sendContext: (text: string) => session.sendContext(text),
    }),
    [session]
  );

  return { ...state, ...actions, session };
}
