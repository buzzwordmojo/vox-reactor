import {
  computed,
  getCurrentScope,
  onScopeDispose,
  shallowRef,
  type ComputedRef,
  type ShallowRef,
} from "vue";
import {
  VoxSession,
  type VoxReactorConfig,
  type VoxSessionOptions,
  type VoxSessionState,
} from "@vox-reactor/core";
import { useVoxReactorConfig } from "./plugin";

// ═══════════════════════════════════════════════════════════
// useRealtimeVoice — Vue binding for VoxSession
// Same session engine as the React hook; state arrives as refs.
// ═══════════════════════════════════════════════════════════

type StateRefs = { readonly [K in keyof VoxSessionState]: ComputedRef<VoxSessionState[K]> };

export interface UseRealtimeVoiceReturn extends StateRefs {
  /** The whole state as one ref, if you prefer `voice.state.value.isSpeaking` */
  state: Readonly<ShallowRef<VoxSessionState>>;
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
  /** Replace callbacks later without reconnecting */
  setOptions: (options: VoxSessionOptions) => void;
  /** The underlying framework-neutral session */
  session: VoxSession;
}

/**
 * Realtime voice for a Vue component (or any effect scope).
 * Pass `config` to skip the plugin. The session disconnects when the
 * component unmounts.
 */
export function useRealtimeVoice(
  options: VoxSessionOptions = {},
  config?: VoxReactorConfig
): UseRealtimeVoiceReturn {
  const session = new VoxSession(config ?? useVoxReactorConfig(), options);
  const state = shallowRef(session.getState());
  const unsubscribe = session.subscribe((s) => {
    state.value = s;
  });

  if (getCurrentScope()) {
    onScopeDispose(() => {
      unsubscribe();
      session.destroy();
    });
  }

  const keys = Object.keys(state.value) as (keyof VoxSessionState)[];
  const refs = Object.fromEntries(
    keys.map((k) => [k, computed(() => state.value[k])])
  ) as unknown as StateRefs;

  return {
    ...refs,
    state,
    connect: () => session.connect(),
    disconnect: () => session.disconnect(),
    clearConversationHistory: () => session.clearConversationHistory(),
    interruptSpeech: () => session.interruptSpeech(),
    sendTextMessage: (text) => session.sendTextMessage(text),
    sendProactivePrompt: (prompt) => session.sendProactivePrompt(prompt),
    updateSession: (patch) => session.updateSession(patch),
    sendContext: (text) => session.sendContext(text),
    setOptions: (o) => session.setOptions(o),
    session,
  };
}
