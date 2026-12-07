"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

/**
 * How the assistant confirms an action it just took.
 *  spoken — a two-to-four-word spoken confirmation
 *  chime  — a soft tone; the assistant stays quiet
 *  silent — nothing; the screen change is the confirmation
 * In chime and silent modes it still speaks to answer questions, ask for
 * missing information, or report a failure.
 */
export type FeedbackMode = "spoken" | "chime" | "silent";

export const FEEDBACK_MODES: { id: FeedbackMode; label: string; blurb: string }[] = [
  { id: "spoken", label: "Spoken", blurb: "A quick “Done.” after each action" },
  { id: "chime", label: "Chime", blurb: "A soft tone, no talking" },
  { id: "silent", label: "Silent", blurb: "No sound; just watch it happen" },
];

/** What happens the moment voice connects. */
export type WelcomeMode = "guided" | "brief" | "off";

export const WELCOME_MODES: { id: WelcomeMode; label: string; blurb: string }[] = [
  { id: "guided", label: "Guided", blurb: "A short hello plus one thing to try here" },
  { id: "brief", label: "Brief", blurb: "A few words, then it listens" },
  { id: "off", label: "Off", blurb: "No greeting; just start talking" },
];

const STORAGE_KEY = "vox-demo-feedback";
const WELCOME_KEY = "vox-demo-welcome";

interface FeedbackApi {
  mode: FeedbackMode;
  setMode: (mode: FeedbackMode) => void;
  welcome: WelcomeMode;
  setWelcome: (mode: WelcomeMode) => void;
  /** Confirm actions through the user's screen reader (aria-live), not the model's voice */
  screenReader: boolean;
  setScreenReader: (on: boolean) => void;
  /** Drop the hand-written tools; drive the site only through the accessibility tree */
  pageReadingOnly: boolean;
  setPageReadingOnly: (on: boolean) => void;
}

const FeedbackContext = createContext<FeedbackApi | null>(null);

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<FeedbackMode>("spoken");
  const [welcome, setWelcomeState] = useState<WelcomeMode>("guided");
  const [screenReader, setScreenReaderState] = useState(false);
  const [pageReadingOnly, setPageReadingOnlyState] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "spoken" || saved === "chime" || saved === "silent") setModeState(saved);
    const w = localStorage.getItem(WELCOME_KEY);
    if (w === "guided" || w === "brief" || w === "off") setWelcomeState(w);
    setScreenReaderState(localStorage.getItem("vox-demo-sr") === "1");
    setPageReadingOnlyState(localStorage.getItem("vox-demo-generic") === "1");
  }, []);

  const setScreenReader = useCallback((on: boolean) => {
    setScreenReaderState(on);
    localStorage.setItem("vox-demo-sr", on ? "1" : "0");
  }, []);

  const setPageReadingOnly = useCallback((on: boolean) => {
    setPageReadingOnlyState(on);
    localStorage.setItem("vox-demo-generic", on ? "1" : "0");
  }, []);

  const setWelcome = useCallback((next: WelcomeMode) => {
    setWelcomeState(next);
    localStorage.setItem(WELCOME_KEY, next);
  }, []);

  const setMode = useCallback((next: FeedbackMode) => {
    setModeState(next);
    localStorage.setItem(STORAGE_KEY, next);
  }, []);

  const value = useMemo(
    () => ({
      mode,
      setMode,
      welcome,
      setWelcome,
      screenReader,
      setScreenReader,
      pageReadingOnly,
      setPageReadingOnly,
    }),
    [mode, setMode, welcome, setWelcome, screenReader, setScreenReader, pageReadingOnly, setPageReadingOnly]
  );
  return <FeedbackContext.Provider value={value}>{children}</FeedbackContext.Provider>;
}

export function useFeedback(): FeedbackApi {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error("useFeedback must be used inside <FeedbackProvider>");
  return ctx;
}

/** What to add to the system prompt for each mode. */
export function feedbackInstructions(mode: FeedbackMode): string {
  if (mode === "spoken") {
    return `Action feedback: SPOKEN. After an action, confirm in two to four words ("Done.", "Added two.", "Opened it."). Never announce an action before taking it, never say "doing that now", and never restate what is already visible on screen.`;
  }
  const how = mode === "chime" ? "a chime sound" : "the screen changing";
  return `Action feedback: ${mode.toUpperCase()}. The user hears ${how} when an action succeeds, so say NOTHING around actions: no preamble, no confirmation, just call the tool. Speak only to answer a question, to ask for information you need, or when a tool fails. If you are about to say "done", "okay" or "sure", stay silent instead.`;
}

export const SCREEN_READER_INSTRUCTIONS = `Screen reader mode: the user is listening with a screen reader. Each action you take is announced by their screen reader, so never confirm actions aloud. Keep spoken answers short and structural (where they are, how many items, what they can do), never visual. When you take them somewhere or point at something, use focusElement (or focusField) so their screen reader lands on it.`;

/** The hidden prompt that makes the model greet the user on connect. */
export function welcomePrompt(mode: WelcomeMode, pathname: string): string | null {
  if (mode === "off") return null;
  if (mode === "brief") {
    return `[System: The user just turned on voice. Greet them in three to five words, like "Hi, what can I do?" Then wait.]`;
  }
  return `[System: The user just turned on voice control while on the ${pathname} page. Welcome them in at most two short sentences: tell them they can just talk to this site, and suggest one specific thing to try on this page. Do not list features. Do not call any tools.]`;
}

let ctx: AudioContext | null = null;

/** Two quick sine notes: up for success, down for failure. */
export function playChime(ok = true): void {
  try {
    ctx ??= new AudioContext();
    const now = ctx.currentTime;
    const notes = ok ? [880, 1318.5] : [440, 330];
    notes.forEach((freq, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = now + i * 0.09;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    });
  } catch {
    // Audio unavailable; the visual change still confirms the action.
  }
}
