// ═══════════════════════════════════════════════════════════
// @vox-reactor/react - React hooks for voice control
// ═══════════════════════════════════════════════════════════

// Context
export { VoxReactorProvider, useVoxReactorConfig } from "./context/vox-provider";
export type {
  VoxReactorAdapter,
  VoxReactorConfig,
} from "./context/vox-provider";

// Hooks
export { useRealtimeVoice } from "./hooks/use-realtime-voice";
export type {
  UseRealtimeVoiceOptions,
  UseRealtimeVoiceReturn,
} from "./hooks/use-realtime-voice";

export { useVadVoice } from "./hooks/use-vad-voice";
export type {
  UseVadVoiceOptions,
  UseVadVoiceReturn,
} from "./hooks/use-vad-voice";

export { useIdleCoaching } from "./hooks/use-idle-coaching";
export type { UseIdleCoachingOptions } from "./hooks/use-idle-coaching";

export { useConversation } from "./hooks/use-conversation";
export type { UseConversationReturn } from "./hooks/use-conversation";

// Helpers
export { createNavigationTool, createCrudTools } from "./helpers/tool-builders";
export type {
  NavigationToolConfig,
  CrudToolsConfig,
} from "./helpers/tool-builders";

// Re-export core types consumers commonly need
export type {
  ConversationMessage,
  ToolDefinition,
  ToolResult,
  VoiceConnectionState,
  VoiceProviderName,
  VoiceAssistantStatus,
  VadConfig,
} from "@vox-reactor/core";

export {
  A11Y_TOOLS,
  A11Y_TOOL_NAMES,
  A11Y_INSTRUCTIONS,
  runA11yTool,
  summarizePage,
  findElements,
  readSection,
  announce,
  observeLiveRegions,
  IGNORE_ATTR,
  PRIVATE_ATTR,
  CONFIRM_ATTR,
} from "@vox-reactor/core";
export type { A11yElement, A11yPageSummary, LiveAnnouncement } from "@vox-reactor/core";

// Usage & cost metering
export {
  UsageMeter,
  REALTIME_PRICING,
  TRANSCRIPTION_PRICING,
  priceCounts,
  formatUsd,
} from "@vox-reactor/core";
export type {
  TokenCounts,
  ModelPricing,
  TranscriptionPricing,
  TurnUsage,
  UsageSnapshot,
} from "@vox-reactor/core";

// Framework-neutral session, for use outside the hook
export { VoxSession } from "@vox-reactor/core";
export type { VoxSessionOptions, VoxSessionState } from "@vox-reactor/core";

// Guided, graded tutorials
export {
  TutorialRunner,
  TUTORIAL_TOOLS,
  TUTORIAL_TOOL_NAMES,
  TUTORIAL_INSTRUCTIONS,
  runTutorialTool,
  gradeFor,
} from "@vox-reactor/core";
export type {
  TutorialDefinition,
  TutorialStep,
  TutorialState,
  TutorialEvent,
  TutorialReport,
  StepProgress,
  QuizVerdict,
  StepInput,
  StepAttempt,
} from "@vox-reactor/core";
