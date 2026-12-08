// ═══════════════════════════════════════════════════════════
// @vox-reactor/core - Framework-agnostic voice control primitives
// ═══════════════════════════════════════════════════════════

// Audio
export { VadEngine, DEFAULT_VAD_CONFIG } from "./audio/vad-engine";
export type { VadConfig, VadEvent } from "./audio/vad-engine";

export { AudioQueuePlayer } from "./audio/playback";
export type { PlaybackListener } from "./audio/playback";

export { AudioRecorder } from "./audio/recorder";
export type { RecorderEvents } from "./audio/recorder";

export { selectBestMicrophone } from "./audio/mic-selector";
export type { MicSelectionResult } from "./audio/mic-selector";

export { float32ToBase64Pcm16, base64Pcm16ToFloat32 } from "./audio/pcm-codec";

// Providers
export { OpenAiWebRtcProvider } from "./providers/openai-webrtc";
export { XaiWebSocketProvider } from "./providers/xai-websocket";
export { ProviderManager } from "./providers/provider-manager";
export type {
  RealtimeProvider,
  RealtimeSessionConfig,
  RealtimeEventHandler,
  VoiceProviderName,
  VoiceConnectionState,
} from "./providers/types";
export type { ProviderManagerConfig } from "./providers/provider-manager";

// Realtime
export { createRealtimeEventHandler } from "./realtime/event-handler";
export type { RealtimeCallbacks } from "./realtime/types";

// Conversation
export { ConversationHistory } from "./conversation/history";
export type { ConversationListener } from "./conversation/history";

export { ToolExecutor } from "./conversation/tool-executor";
export type { ToolExecutorConfig } from "./conversation/tool-executor";

export type {
  ConversationMessage,
  ToolDefinition,
  ToolResult,
  ToolHandler,
  VoiceAssistantStatus,
} from "./conversation/types";

// Idle
export { IdleDetector } from "./idle/idle-detector";
export type { IdleDetectorConfig } from "./idle/idle-detector";

// Accessibility: read/operate pages via the accessibility tree; screen reader I/O
export {
  A11Y_TOOLS,
  A11Y_TOOL_NAMES,
  A11Y_INSTRUCTIONS,
  runA11yTool,
} from "./a11y/tools";
export {
  summarizePage,
  findElements,
  readSection,
  describeElement,
  accessibleName,
  IGNORE_ATTR,
  PRIVATE_ATTR,
  CONFIRM_ATTR,
} from "./a11y/snapshot";
export type { A11yElement, A11yPageSummary, FindOptions } from "./a11y/snapshot";
export { announce, observeLiveRegions } from "./a11y/live";
export type { Politeness, LiveAnnouncement } from "./a11y/live";

// Usage & cost metering
export {
  UsageMeter,
  REALTIME_PRICING,
  TRANSCRIPTION_PRICING,
  parseResponseUsage,
  parseTranscriptionUsage,
  priceCounts,
  lookupPricing,
  emptyCounts,
  addCounts,
  formatUsd,
  type TokenCounts,
  type ModelPricing,
  type TranscriptionPricing,
  type TurnUsage,
  type UsageSnapshot,
  type UsageMeterOptions,
} from "./usage";

// Framework-neutral session (React/Vue bindings wrap this)
export {
  VoxSession,
  DEFAULT_PROACTIVE_PROMPT,
  type VoxReactorAdapter,
  type VoxReactorConfig,
  type VoxSessionOptions,
  type VoxSessionState,
  type NotificationVariant,
} from "./session";

// Guided, graded tutorials
export {
  TutorialRunner,
  TUTORIAL_TOOLS,
  TUTORIAL_TOOL_NAMES,
  TUTORIAL_INSTRUCTIONS,
  runTutorialTool,
  gradeFor,
  type TutorialDefinition,
  type TutorialStep,
  type TutorialState,
  type TutorialStatus,
  type TutorialEvent,
  type TutorialReport,
  type TutorialScoring,
  type StepProgress,
  type StepStatus,
  type StepKind,
  type QuizVerdict,
  type StepInput,
  type StepAttempt,
} from "./tutorial";
