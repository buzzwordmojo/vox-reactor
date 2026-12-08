// ═══════════════════════════════════════════════════════════
// VoxSession — the framework-neutral realtime voice session
//
// Owns everything about a live conversation: connecting (with provider
// fallback), routing provider events, running tools and returning their
// results, conversation history, transcripts and usage metering.
// UI bindings (React hook, Vue composable, plain JS) only subscribe to
// its state and call its methods.
// ═══════════════════════════════════════════════════════════

import { ProviderManager } from "../providers/provider-manager";
import type {
  RealtimeProvider,
  VoiceConnectionState,
  VoiceProviderName,
} from "../providers/types";
import { ConversationHistory } from "../conversation/history";
import { ToolExecutor } from "../conversation/tool-executor";
import type {
  ConversationMessage,
  ToolDefinition,
  ToolResult,
} from "../conversation/types";
import { createRealtimeEventHandler } from "../realtime/event-handler";
import { base64Pcm16ToFloat32 } from "../audio/pcm-codec";
import { AudioQueuePlayer } from "../audio/playback";
import { UsageMeter, type ModelPricing, type UsageSnapshot } from "../usage";

// ─── Backend adapter ──────────────────────────────────────────

export interface VoxReactorAdapter {
  /** Get an ephemeral token for realtime providers */
  getRealtimeToken: (provider: VoiceProviderName) => Promise<{ token: string }>;

  /** Upload audio blob for VAD mode (returns storage ID) */
  uploadAudio?: (blob: Blob) => Promise<string>;

  /** Process a voice command (VAD mode) */
  processCommand?: (
    audioId: string,
    history: { role: string; content: string }[]
  ) => Promise<{
    transcript: string;
    actions: Array<{ type: string; tool: string; params: Record<string, unknown> }>;
    feedback?: string;
    error?: string;
  }>;

  /** Generate speech from text (VAD mode) */
  generateSpeech?: (text: string) => Promise<{ audioUrl: string }>;

  /** Server-side tool execution fallback */
  executeAction?: (tool: string, params: Record<string, unknown>) => Promise<ToolResult>;
}

/** App-level configuration shared by every binding. */
export interface VoxReactorConfig {
  adapter: VoxReactorAdapter;
  tools?: ToolDefinition[];
  systemInstructions?: string;
  defaultProvider?: VoiceProviderName;
  autoFallback?: boolean;
  idleTimeout?: number;
  voice?: string;
}

// ─── Session options & state ─────────────────────────────────

export type NotificationVariant = "success" | "error" | "info";

/** Per-session callbacks. Safe to replace at any time with `setOptions`. */
export interface VoxSessionOptions {
  /** Client-side tool handler. Falls back to `adapter.executeAction`. */
  onToolCall?: (name: string, args: Record<string, unknown>) => Promise<ToolResult>;
  /** Notification callback (for toast-like UIs) */
  onNotification?: (message: string, variant: NotificationVariant) => void;
  /** Called when a tool result carries bulk data */
  onImportedData?: (data: Record<string, unknown>) => void;
  /**
   * Decide whether the model should speak again after a tool call.
   * Return false to keep it quiet (e.g. when your UI confirms the action with a
   * chime or a visual change). Defaults to always responding.
   */
  shouldRespondAfterTool?: (
    name: string,
    args: Record<string, unknown>,
    result: ToolResult
  ) => boolean;
  /** Override list prices (USD per 1M tokens) used for the cost estimate */
  pricing?: ModelPricing;
  /** Called whenever usage changes (each response, each transcription) */
  onUsage?: (usage: UsageSnapshot) => void;
}

export interface VoxSessionState {
  connectionState: VoiceConnectionState;
  isConnected: boolean;
  provider: VoiceProviderName;
  isListening: boolean;
  isSpeaking: boolean;
  userIsSpeaking: boolean;
  streamingTranscript: string;
  finalTranscript: string;
  conversationHistory: ConversationMessage[];
  /** Token usage and estimated cost for the current (or last) session */
  usage: UsageSnapshot;
  error: string | null;
}

export const DEFAULT_PROACTIVE_PROMPT =
  "[System: The user has been idle. Give them a friendly, brief suggestion about what to work on next. Keep it natural and encouraging, like a coach checking in.]";

type Listener = (state: VoxSessionState) => void;

export class VoxSession {
  private config: VoxReactorConfig;
  private options: VoxSessionOptions;
  private state: VoxSessionState;
  private listeners = new Set<Listener>();

  private manager: ProviderManager | null = null;
  private provider: RealtimeProvider | null = null;
  private audioPlayer: AudioQueuePlayer | null = null;
  private meter: UsageMeter;
  private history = new ConversationHistory();
  private executor: ToolExecutor;
  /** Bumped on every connect/disconnect so a stale connect can't revive a closed session */
  private generation = 0;

  // A response.create sent while another response is running is rejected by the
  // provider ("conversation already has an active response") and the reply is
  // lost. Requests made while one is active are queued and coalesced instead:
  // the conversation items are already added, so one follow-up covers them all.
  private responding = false;
  private requested = false;
  private queued = false;
  private requestTimer?: ReturnType<typeof setTimeout>;

  constructor(config: VoxReactorConfig, options: VoxSessionOptions = {}) {
    this.config = config;
    this.options = options;
    this.meter = new UsageMeter({ pricing: options.pricing });
    this.state = {
      connectionState: "disconnected",
      isConnected: false,
      provider: config.defaultProvider ?? "openai",
      isListening: false,
      isSpeaking: false,
      userIsSpeaking: false,
      streamingTranscript: "",
      finalTranscript: "",
      conversationHistory: [],
      usage: this.meter.snapshot(),
      error: null,
    };
    this.history.subscribe((messages) => this.set({ conversationHistory: messages }));
    this.executor = new ToolExecutor({
      onToolCall: (name, args) => {
        if (this.options.onToolCall) return this.options.onToolCall(name, args);
        if (this.config.adapter.executeAction) return this.config.adapter.executeAction(name, args);
        return Promise.resolve({ success: false, message: `No handler for tool: ${name}` });
      },
      onNotification: (msg, variant) => this.options.onNotification?.(msg, variant),
    });
  }

  // ─── State ──────────────────────────────────────────────────

  /** Current state. The object is replaced (never mutated) on every change. */
  getState(): VoxSessionState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Replace callbacks (e.g. on every render) without reconnecting. */
  setOptions(options: VoxSessionOptions): void {
    this.options = options;
  }

  /** Replace app config. Takes effect on the next connect. */
  setConfig(config: VoxReactorConfig): void {
    this.config = config;
  }

  private set(patch: Partial<VoxSessionState>): void {
    const next = { ...this.state, ...patch };
    next.isConnected = next.connectionState === "connected";
    this.state = next;
    for (const fn of this.listeners) fn(next);
  }

  private send(event: Record<string, unknown>): void {
    this.provider?.sendEvent(event);
  }

  /** Ask the model to respond, without colliding with a response in progress. */
  private requestResponse(): void {
    if (!this.provider) return;
    if (this.responding || this.requested) {
      this.queued = true;
      return;
    }
    this.requested = true;
    this.send({ type: "response.create" });
    // If the provider never acknowledges, don't block replies forever.
    clearTimeout(this.requestTimer);
    this.requestTimer = setTimeout(() => {
      this.requested = false;
      this.flushQueued();
    }, 5000);
  }

  private flushQueued(): void {
    if (this.queued && !this.responding && !this.requested) {
      this.queued = false;
      this.requestResponse();
    }
  }

  private onResponseLifecycle(active: boolean): void {
    if (active) {
      this.responding = true;
      this.requested = false;
      clearTimeout(this.requestTimer);
    } else {
      this.responding = false;
      this.flushQueued();
    }
  }

  private resetResponseQueue(): void {
    this.responding = this.requested = this.queued = false;
    clearTimeout(this.requestTimer);
  }

  // ─── Lifecycle ──────────────────────────────────────────────

  async connect(): Promise<void> {
    const cs = this.state.connectionState;
    if (cs === "connecting" || cs === "connected") return;
    const gen = ++this.generation;
    this.resetResponseQueue();

    const meter = new UsageMeter({ pricing: this.options.pricing });
    this.meter = meter;
    meter.subscribe((usage) => {
      this.set({ usage });
      this.options.onUsage?.(usage);
    });

    this.set({
      connectionState: "connecting",
      error: null,
      streamingTranscript: "",
      finalTranscript: "",
      usage: meter.snapshot(),
    });

    try {
      const manager = new ProviderManager({
        defaultProvider: this.config.defaultProvider ?? "openai",
        autoFallback: this.config.autoFallback ?? true,
      });
      this.manager = manager;

      const provider = await manager.connect(
        async (name) => (await this.config.adapter.getRealtimeToken(name)).token,
        {
          instructions: this.config.systemInstructions ?? "",
          tools: this.config.tools ?? [],
          voice: this.config.voice,
        }
      );

      // disconnect() was called while we were connecting
      if (gen !== this.generation) {
        manager.disconnect();
        return;
      }

      this.provider = provider;
      const providerName = manager.currentProviderName;

      // xAI streams audio as base64 PCM; OpenAI plays it natively over WebRTC
      if (providerName === "xai") {
        const ctx = new AudioContext({ sampleRate: 24000 });
        this.audioPlayer = new AudioQueuePlayer(ctx);
        this.audioPlayer.onPlaybackChange((playing) => this.set({ isSpeaking: playing }));
      }

      provider.onEvent(this.createEventHandler(providerName, meter));
      this.set({ connectionState: "connected", isListening: true, provider: providerName });
    } catch (err) {
      if (gen !== this.generation) return;
      this.set({
        error: err instanceof Error ? err.message : "Connection failed",
        connectionState: "error",
      });
    }
  }

  disconnect(): void {
    this.generation++;
    this.resetResponseQueue();
    this.manager?.disconnect();
    this.manager = null;
    this.provider = null;
    this.audioPlayer?.flush();
    this.audioPlayer = null;
    this.set({
      connectionState: "disconnected",
      isListening: false,
      isSpeaking: false,
      userIsSpeaking: false,
      error: null,
    });
  }

  /** Disconnect and drop all listeners. */
  destroy(): void {
    this.disconnect();
    this.listeners.clear();
  }

  // ─── Events ─────────────────────────────────────────────────

  private createEventHandler(providerName: VoiceProviderName, meter: UsageMeter) {
    return createRealtimeEventHandler({
      onUserSpeakingChange: (speaking) => {
        if (speaking) meter.startTurn();
        this.set({ userIsSpeaking: speaking });
      },
      onAssistantSpeakingChange: (speaking) => {
        if (providerName === "openai") this.set({ isSpeaking: speaking });
      },
      onMicMute: (muted) => this.provider?.setMicMuted(muted),
      onStreamingTranscript: (text) => this.set({ streamingTranscript: text }),
      onFinalTranscript: (text) => {
        this.set({ finalTranscript: text, streamingTranscript: "" });
        this.history.addUserMessage(text);
      },
      onAssistantTranscript: (text) => {
        this.history.addAssistantMessage(text);
      },
      onAudioDelta: (base64) => {
        if (providerName === "xai" && this.audioPlayer) {
          this.audioPlayer.enqueue(base64Pcm16ToFloat32(base64));
        }
      },
      onToolCall: async (callId, name, args) => {
        const result = await this.executor.execute(name, args);
        if (result.data) this.options.onImportedData?.(result.data);
        this.send({
          type: "conversation.item.create",
          item: { type: "function_call_output", call_id: callId, output: JSON.stringify(result) },
        });
        const respond = this.options.shouldRespondAfterTool?.(name, args, result) ?? true;
        if (respond) this.requestResponse();
      },
      onResponseLifecycle: (active) => this.onResponseLifecycle(active),
      onSession: (session) => meter.setModel(session.model as string | undefined),
      onResponseUsage: (usage) => meter.recordResponseUsage(usage),
      onTranscriptionUsage: (usage) => meter.recordTranscriptionUsage(usage),
      onError: (message) => this.set({ error: message }),
    });
  }

  // ─── Actions ────────────────────────────────────────────────

  /** Stop the assistant mid-sentence. */
  interruptSpeech(): void {
    this.audioPlayer?.flush();
    this.set({ isSpeaking: false });
    this.send({ type: "response.cancel" });
  }

  /** Send a typed message and ask for a reply. */
  sendTextMessage(text: string): void {
    const t = text.trim();
    if (!t) return;
    this.history.addUserMessage(t);
    this.meter.startTurn();
    this.send({
      type: "conversation.item.create",
      item: { type: "message", role: "user", content: [{ type: "input_text", text: t }] },
    });
    this.requestResponse();
  }

  /** Nudge the model to speak first (idle coaching, welcome greetings). */
  sendProactivePrompt(promptText?: string): void {
    if (this.state.connectionState !== "connected") return;
    this.send({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: promptText ?? DEFAULT_PROACTIVE_PROMPT }],
      },
    });
    this.requestResponse();
  }

  /** Patch the live session (instructions, tools, voice settings…) mid-conversation. */
  updateSession(session: Record<string, unknown>): void {
    this.send({ type: "session.update", session: { type: "realtime", ...session } });
  }

  /** Add background context the model should know, without prompting a reply. */
  sendContext(text: string): void {
    this.send({
      type: "conversation.item.create",
      item: { type: "message", role: "user", content: [{ type: "input_text", text }] },
    });
  }

  clearConversationHistory(): void {
    this.history.clear();
  }
}
