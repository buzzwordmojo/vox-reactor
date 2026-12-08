// ═══════════════════════════════════════════════════════════
// @vox-reactor/element - <vox-mic>, a framework-free voice assistant
//   import { defineVoxMic } from "@vox-reactor/element"; defineVoxMic();
// or drop in the script build, which registers <vox-mic> itself:
//   <script src="vox-mic.js"></script>
// ═══════════════════════════════════════════════════════════

export { VoxMicElement, defineVoxMic } from "./vox-mic";
export type { ToolCallHandler, VoxToolEventDetail } from "./vox-mic";

export { VoxSession, formatUsd, A11Y_TOOLS, A11Y_INSTRUCTIONS, runA11yTool } from "@vox-reactor/core";
export type {
  ToolDefinition,
  ToolResult,
  UsageSnapshot,
  VoxReactorConfig,
  VoxSessionState,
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
