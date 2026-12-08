import { getContext, hasContext, onDestroy, setContext } from "svelte";
import {
  VoxSession,
  type VoxReactorConfig,
  type VoxSessionOptions,
  type VoxSessionState,
} from "@vox-reactor/core";

// ═══════════════════════════════════════════════════════════
// Svelte binding for VoxSession.
// The returned object IS a Svelte store (the subscribe contract), so
// `$voice.isSpeaking` works in Svelte 4 and 5 with no runes required.
// ═══════════════════════════════════════════════════════════

type Subscriber<T> = (value: T) => void;

export interface RealtimeVoice {
  /** Svelte store contract: `$voice` gives the current VoxSessionState */
  subscribe: (run: Subscriber<VoxSessionState>) => () => void;
  /** Current state without subscribing */
  get: () => VoxSessionState;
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
  /** Disconnect and release the session */
  destroy: () => void;
  /** The underlying framework-neutral session */
  session: VoxSession;
}

/**
 * Create a voice session store. Works anywhere (components, modules, tests).
 * Call `destroy()` when done, or use `useRealtimeVoice()` inside a component
 * to have that happen automatically.
 */
export function createRealtimeVoice(
  config: VoxReactorConfig,
  options: VoxSessionOptions = {}
): RealtimeVoice {
  const session = new VoxSession(config, options);
  return {
    // Svelte requires subscribers to receive the current value immediately.
    subscribe(run) {
      run(session.getState());
      return session.subscribe(run);
    },
    get: () => session.getState(),
    connect: () => session.connect(),
    disconnect: () => session.disconnect(),
    clearConversationHistory: () => session.clearConversationHistory(),
    interruptSpeech: () => session.interruptSpeech(),
    sendTextMessage: (text) => session.sendTextMessage(text),
    sendProactivePrompt: (prompt) => session.sendProactivePrompt(prompt),
    updateSession: (patch) => session.updateSession(patch),
    sendContext: (text) => session.sendContext(text),
    setOptions: (o) => session.setOptions(o),
    destroy: () => session.destroy(),
    session,
  };
}

const VOX_CONFIG_KEY = Symbol.for("vox-reactor-config");

/** Make the config available to `useRealtimeVoice()` in this component and its children. */
export function setVoxReactorConfig(config: VoxReactorConfig): VoxReactorConfig {
  return setContext(VOX_CONFIG_KEY, config);
}

export function getVoxReactorConfig(): VoxReactorConfig {
  if (!hasContext(VOX_CONFIG_KEY)) {
    throw new Error("getVoxReactorConfig needs setVoxReactorConfig(config) in a parent component");
  }
  return getContext<VoxReactorConfig>(VOX_CONFIG_KEY);
}

/**
 * Component-scoped session: reads config from context (or takes it directly)
 * and disconnects when the component is destroyed. Call during component init.
 */
export function useRealtimeVoice(
  options: VoxSessionOptions = {},
  config?: VoxReactorConfig
): RealtimeVoice {
  const voice = createRealtimeVoice(config ?? getVoxReactorConfig(), options);
  onDestroy(voice.destroy);
  return voice;
}
