// ═══════════════════════════════════════════════════════════
// @vox-reactor/vue - Vue composables for voice control
// ═══════════════════════════════════════════════════════════

export { createVoxReactor, useVoxReactorConfig, VOX_CONFIG_KEY } from "./plugin";
export { useRealtimeVoice } from "./use-realtime-voice";
export type { UseRealtimeVoiceReturn } from "./use-realtime-voice";

// Session engine and config types
export { VoxSession, DEFAULT_PROACTIVE_PROMPT } from "@vox-reactor/core";
export type {
  VoxReactorAdapter,
  VoxReactorConfig,
  VoxSessionOptions,
  VoxSessionState,
  ConversationMessage,
  ToolDefinition,
  ToolResult,
  VoiceConnectionState,
  VoiceProviderName,
} from "@vox-reactor/core";

// Page tools & screen reader I/O (work with v-model: they fire native input events)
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
