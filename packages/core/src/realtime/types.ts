// ═══════════════════════════════════════════════════════════
// Realtime Event Types
// ═══════════════════════════════════════════════════════════

export interface RealtimeCallbacks {
  onUserSpeakingChange: (speaking: boolean) => void;
  onAssistantSpeakingChange: (speaking: boolean) => void;
  onStreamingTranscript: (text: string) => void;
  onFinalTranscript: (text: string) => void;
  onAssistantTranscript: (text: string) => void;
  onToolCall: (callId: string, name: string, args: Record<string, unknown>) => Promise<void>;
  onAudioDelta?: (base64Audio: string) => void;
  /** Mute/unmute mic to prevent self-hearing during assistant speech */
  onMicMute?: (muted: boolean) => void;
  onError: (message: string) => void;
  /** Session created/updated; carries the model id the server picked */
  onSession?: (session: Record<string, unknown>) => void;
  /** Token usage from a finished response (`response.usage`) */
  onResponseUsage?: (usage: unknown, response: Record<string, unknown>) => void;
  /** A model response started (true) or finished/was cancelled (false) */
  onResponseLifecycle?: (active: boolean) => void;
  /** Token usage from an input-audio transcription */
  onTranscriptionUsage?: (usage: unknown) => void;
}
