"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  A11Y_INSTRUCTIONS,
  A11Y_TOOLS,
  announce,
  observeLiveRegions,
  runA11yTool,
  runTutorialTool,
  TutorialRunner,
  TUTORIAL_INSTRUCTIONS,
  TUTORIAL_TOOLS,
  TUTORIAL_TOOL_NAMES,
  useIdleCoaching,
  type TutorialState,
  useRealtimeVoice,
  type ToolResult,
  type UseRealtimeVoiceReturn,
} from "@vox-reactor/react";
import { useCart } from "./cart";
import { useTheme, type Scheme } from "./theme";
import { getProduct } from "./products";
import { DOC_SECTIONS, ROUTES, systemInstructions, tools as customTools } from "./voice-tools";
import { FIELD_BY_KEY, useForm, validate, type FieldKey, type FormIssue } from "./form";
import { TUTORIAL, type TutorialContext } from "./tutorial";
import {
  SCREEN_READER_INSTRUCTIONS,
  feedbackInstructions,
  playChime,
  welcomePrompt,
  useFeedback,
  type FeedbackMode,
  type WelcomeMode,
} from "./feedback";

/**
 * In chime/silent modes these tools still get a spoken follow-up, because
 * their whole point is information the user asked for.
 */
const ALWAYS_SPEAK = new Set([
  "getAppState",
  "checkForm",
  "describePage",
  "findElements",
  "readSection",
  ...TUTORIAL_TOOL_NAMES,
]);

/** Kept in page-reading-only mode: session controls, not site knowledge. */
const SESSION_TOOLS = new Set(["disconnect", "setFeedbackMode", "setWelcome"]);

const GENERIC_PROMPT = `You are a voice assistant for whatever website the user is on. You know nothing about this site in advance: discover it with your page tools, then operate it for the user. Keep replies to one or two short sentences.`;

const PAGE_TOOLS_NOTE = `You also have generic page tools (describePage, findElements, activateElement, setElementValue, focusElement, readSection). Prefer the specific tools above; use the page tools to answer questions about what is on screen, or for anything the specific tools don't cover.`;

/** Assemble the tool list + prompt for the current settings. */
function sessionConfig(opts: { pageReadingOnly: boolean; screenReader: boolean; mode: FeedbackMode }) {
  const tools = opts.pageReadingOnly
    ? [...A11Y_TOOLS, ...customTools.filter((t) => SESSION_TOOLS.has(t.name))]
    : [...customTools, ...TUTORIAL_TOOLS, ...A11Y_TOOLS];
  const parts = opts.pageReadingOnly
    ? [GENERIC_PROMPT, A11Y_INSTRUCTIONS]
    : [systemInstructions, PAGE_TOOLS_NOTE, A11Y_INSTRUCTIONS, TUTORIAL_INSTRUCTIONS];
  // Screen reader mode replaces the spoken/chime rules: the screen reader confirms.
  parts.push(opts.screenReader ? SCREEN_READER_INSTRUCTIONS : feedbackInstructions(opts.mode));
  return { tools, instructions: parts.join("\n\n") };
}

const summarize = (issues: FormIssue[]) =>
  issues.map((i) => (i.problem === "missing" ? i.label : `${i.label} (${i.message})`));

/** Hard cap per session so a forgotten tab can't run up the bill. */
export const MAX_SESSION_MS = 5 * 60_000;

export interface ActivityEntry {
  id: number;
  at: number;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  message: string;
}

interface VoiceSessionApi extends UseRealtimeVoiceReturn {
  activity: ActivityEntry[];
  /** ms left in this session, or null when disconnected */
  remainingMs: number | null;
  /** Connect if needed, then say this as if the user had spoken it */
  trySaying: (text: string) => void;
  tutorial: TutorialState;
  /** Start (or restart) the tutorial; voice joins in if it's on */
  startTutorial: () => void;
  /** Submit an answer from the stepper's own controls */
  tutorialAnswer: (answer: string) => void;
  stopTutorial: () => void;
  /** Reveal the next hint on screen (costs points); returns it, or null if none are left */
  tutorialHint: () => string | null;
  tutorialReveal: () => string | null;
  tutorialSkip: () => void;
  /** Clear a finished tutorial back to its start screen */
  resetTutorial: () => void;
}

const VoiceSessionContext = createContext<VoiceSessionApi | null>(null);

function waitForElement(id: string, timeoutMs = 3000): Promise<HTMLElement | null> {
  return new Promise((resolve) => {
    const start = Date.now();
    const tick = () => {
      const el = document.getElementById(id);
      if (el || Date.now() - start > timeoutMs) return resolve(el);
      requestAnimationFrame(tick);
    };
    tick();
  });
}

/** Let React render and the router update the URL after a tool runs. */
const settle = () => new Promise<void>((r) => setTimeout(r, 450));

export function VoiceSessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const cart = useCart();
  const theme = useTheme();
  const form = useForm();
  const feedback = useFeedback();

  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const nextId = useRef(1);

  // Tool handlers outlive renders; read the latest values through refs.
  const live = useRef({ pathname, cart, theme, form, feedback, connected: false });
  live.current = { pathname, cart, theme, form, feedback, connected: live.current.connected };

  const disconnectRef = useRef<() => void>(() => {});

  // ─── Tutorial ───────────────────────────────────────────────
  // The lesson lives in a stepper on /tutorial. The runner is the stepper's state,
  // shared by the page (clicks) and the assistant (tools), so both always agree.
  const [tutorialRunner] = useState(
    () =>
      new TutorialRunner<TutorialContext>(TUTORIAL, () => ({}))
  );
  const [tutorial, setTutorial] = useState<TutorialState>(() => tutorialRunner.getState());
  useEffect(() => tutorialRunner.subscribe(setTutorial), [tutorialRunner]);
  /** Tool calls in flight: tutorial news then rides in the tool result instead of a separate prompt */
  const toolsInFlight = useRef(0);
  /** Set while offering a user message as a quiz answer: that path delivers its own news */
  const offeringAnswer = useRef(false);

  const runTool = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
      const { pathname, cart, theme, form, feedback } = live.current;
      const lesson = runTutorialTool(tutorialRunner, name, args);
      if (lesson) {
        // The stepper is on /tutorial; take them there when it starts.
        if (name === "startTutorial" && pathname !== "/tutorial") router.push("/tutorial");
        return lesson;
      }
      const generic = await runA11yTool(name, args);
      if (generic) return generic;
      if (feedback.pageReadingOnly && !SESSION_TOOLS.has(name)) {
        return { success: false, message: `${name} is off in page-reading-only mode; use the page tools.` };
      }
      const toForms = () => {
        if (pathname !== "/forms") router.push("/forms");
      };
      const ok = (message: string, data?: Record<string, unknown>) => ({
        success: true,
        message,
        data,
      });
      const no = (message: string) => ({ success: false, message });

      switch (name) {
        case "navigate": {
          const route = String(args.route);
          if (!(ROUTES as readonly string[]).includes(route)) {
            return no(`Unknown page ${route}`);
          }
          router.push(route);
          return ok(`Opened ${route}`);
        }
        case "browseCategory": {
          const category = String(args.category);
          router.push(category === "all" ? "/shop" : `/shop?category=${category}`);
          return ok(`Showing ${category}`);
        }
        case "openProduct": {
          const product = getProduct(String(args.slug));
          if (!product) return no(`No product ${args.slug}`);
          router.push(`/shop/${product.slug}`);
          return ok(`Opened ${product.name}`);
        }
        case "addToCart": {
          const product = getProduct(String(args.slug));
          if (!product) return no(`No product ${args.slug}`);
          const quantity = Math.max(1, Math.min(20, Number(args.quantity ?? 1)));
          const line = cart.add(product.slug, quantity, args.color as string | undefined);
          if (!line) return no("Could not add that");
          toast.success(`Added ${quantity} × ${product.name} (${line.color})`);
          return ok(`Added ${quantity} ${product.name} in ${line.color}`);
        }
        case "removeFromCart": {
          const product = getProduct(String(args.slug));
          if (!product || !cart.remove(product.slug)) {
            return no("That item isn't in the cart");
          }
          return ok(`Removed ${product.name}`);
        }
        case "clearCart":
          cart.clear();
          return ok("Cart emptied");
        case "checkout":
          router.push("/cart?checkout=1");
          return ok("Opened checkout (demo only, nothing is charged)");
        case "getAppState": {
          const lines = cart.linesRef.current.map((l) => ({
            product: getProduct(l.slug)?.name ?? l.slug,
            quantity: l.quantity,
            color: l.color,
          }));
          return ok("Current state", {
            page: pathname,
            cart: lines,
            scheme: theme.scheme,
            accent: theme.accent,
          });
        }
        case "scrollToSection": {
          const section = String(args.section);
          if (section === "top" || section === "bottom") {
            window.scrollTo({
              top: section === "top" ? 0 : document.body.scrollHeight,
              behavior: "smooth",
            });
            return ok(`Scrolled to the ${section}`);
          }
          if (!(DOC_SECTIONS as readonly string[]).includes(section)) {
            return no(`Unknown section ${section}`);
          }
          if (pathname !== "/docs") router.push("/docs");
          const el = await waitForElement(section);
          if (!el) return no("Couldn't find that section");
          el.scrollIntoView({ behavior: "smooth", block: "start" });
          return ok(`Scrolled to ${section}`);
        }
        case "fillForm": {
          const fields = (args.fields ?? {}) as Record<string, unknown>;
          const { applied, rejected } = form.setMany(fields);
          toForms();
          // valuesRef already holds what setMany just wrote.
          const remaining = summarize(validate(form.valuesRef.current));
          const parts = [
            applied.length ? `Filled ${applied.map((k) => FIELD_BY_KEY[k].label).join(", ")}.` : "Nothing filled.",
            rejected.length
              ? `Couldn't use: ${rejected.map((r) => `${r.key} (${r.reason})`).join("; ")}.`
              : "",
            remaining.length ? `Still needed: ${remaining.join(", ")}.` : "All required fields are complete; ready to submit.",
          ];
          return {
            success: applied.length > 0 || rejected.length === 0,
            message: parts.filter(Boolean).join(" "),
            data: { stillNeeded: remaining, rejected },
          };
        }
        case "checkForm": {
          toForms();
          const issues = form.highlight();
          return ok(
            issues.length
              ? `Still needed: ${summarize(issues).join(", ")}`
              : "Everything required is filled in",
            { stillNeeded: summarize(issues) }
          );
        }
        case "submitForm": {
          toForms();
          const { ok: passed, issues } = form.submit();
          return passed
            ? ok("Registration submitted (demo only, nothing sent)")
            : {
                success: false,
                message: `Can't submit yet. Missing or invalid: ${summarize(issues).join(", ")}`,
                data: { stillNeeded: summarize(issues) },
              };
        }
        case "clearForm":
          form.reset();
          return ok("Form cleared");
        case "focusField": {
          const key = String(args.field) as FieldKey;
          if (!(key in FIELD_BY_KEY)) return no(`Unknown field ${key}`);
          toForms();
          form.focus(key);
          return ok(`Focused ${FIELD_BY_KEY[key].label}`);
        }
        case "setWelcome": {
          const mode = String(args.mode) as WelcomeMode;
          if (!["guided", "brief", "off"].includes(mode)) return no(`Unknown welcome ${mode}`);
          feedback.setWelcome(mode);
          return ok(`Welcome is now ${mode}; it applies next time voice is turned on`);
        }
        case "setFeedbackMode": {
          const mode = String(args.mode) as FeedbackMode;
          if (!["spoken", "chime", "silent"].includes(mode)) return no(`Unknown mode ${mode}`);
          feedback.setMode(mode);
          return ok(`Feedback mode is now ${mode}`);
        }
        case "setAccentColor":
          return theme.setAccent(String(args.color))
            ? ok(`Accent is now ${args.color}`)
            : no(`${args.color} isn't a colour I can use`);
        case "setColorScheme": {
          const scheme = args.scheme === "dark" ? "dark" : "light";
          theme.setScheme(scheme as Scheme);
          return ok(`Switched to ${scheme} mode`);
        }
        case "showToast": {
          const msg = String(args.message);
          const variant = args.variant;
          if (variant === "success") toast.success(msg);
          else if (variant === "error") toast.error(msg);
          else toast.info(msg);
          return ok("Toast shown");
        }
        case "disconnect":
          // Let the goodbye start playing before hanging up.
          setTimeout(() => disconnectRef.current(), 1500);
          return ok("Ending the session");
        default:
          return no(`Unknown tool ${name}`);
      }
    },
    [router, tutorialRunner]
  );

  // Every tool call, from the model or the debug hook, goes through here:
  // run it, confirm it the way the current settings say, and log it.
  const handleToolCall = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
      toolsInFlight.current++;
      let result: ToolResult;
      try {
        result = await runTool(name, args);
        // Did that complete a tutorial step? Say so in the same reply.
        if (tutorialRunner.active && !TUTORIAL_TOOL_NAMES.has(name)) {
          await settle();
          const event = tutorialRunner.check();
          if (event) result = { ...result, message: `${result.message} ${event.prompt}` };
        }
      } finally {
        toolsInFlight.current--;
      }
      const fb = live.current.feedback;
      if (fb.screenReader) {
        // Confirm through the user's own screen reader, in their voice and speed.
        if (result.success && !ALWAYS_SPEAK.has(name)) announce(result.message);
      } else if (fb.mode === "chime" && !ALWAYS_SPEAK.has(name)) {
        playChime(result.success);
      }
      setActivity((prev) =>
        [
          {
            id: nextId.current++,
            at: Date.now(),
            tool: name,
            args,
            ok: result.success,
            message: result.message,
          },
          ...prev,
        ].slice(0, 30)
      );
      return result;
    },
    [runTool, tutorialRunner]
  );

  const voice = useRealtimeVoice({
    shouldRespondAfterTool: (name, _args, result) => {
      // Tutorial news (step passed, the grade) is always spoken.
      if (result.message.includes("[Tutorial")) return true;
      // setFeedbackMode itself always gets a word, so the switch is audible.
      if (name === "setFeedbackMode" || name === "setWelcome") return true;
      if (live.current.feedback.screenReader) {
        // The screen reader announces actions; the model only speaks for answers and failures.
        return !result.success || ALWAYS_SPEAK.has(name);
      }
      if (live.current.feedback.mode === "spoken") return true;
      return !result.success || ALWAYS_SPEAK.has(name);
    },
    onToolCall: handleToolCall,
    onNotification: (msg, variant) => {
      if (variant === "success") toast.success(msg);
      else if (variant === "error") toast.error(msg);
      else toast.info(msg);
    },
  });

  // Cost telemetry: when a session ends (or the tab closes mid-session),
  // post its token totals to /api/usage for a per-session log line.
  const usageRef = useRef(voice.usage);
  usageRef.current = voice.usage;
  const reportedRef = useRef(true);
  const reportUsage = useCallback(() => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    const u = usageRef.current;
    if (u.responses === 0 && u.tokens.transcribeIn === 0) return;
    const f = live.current.feedback;
    const payload = JSON.stringify({
      model: u.model,
      priced: u.priced,
      durationMs: Date.now() - u.startedAt,
      turns_count: u.turns,
      responses: u.responses,
      costUsd: u.costUsd,
      tokens: u.tokens,
      turns: u.recentTurns.map((t) => ({ responses: t.responses, costUsd: t.costUsd })),
      mode: f.pageReadingOnly ? "page-only" : f.screenReader ? "screen-reader" : f.mode,
    });
    const blob = new Blob([payload], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/usage", blob)) {
      fetch("/api/usage", { method: "POST", body: payload, keepalive: true }).catch(() => {});
    }
  }, []);
  useEffect(() => {
    if (voice.isConnected) {
      reportedRef.current = false;
      return;
    }
    reportUsage();
  }, [voice.isConnected, reportUsage]);
  useEffect(() => {
    window.addEventListener("pagehide", reportUsage);
    return () => window.removeEventListener("pagehide", reportUsage);
  }, [reportUsage]);

  disconnectRef.current = voice.disconnect;
  live.current.connected = voice.isConnected;
  const connectRef = useRef(voice.connect);
  connectRef.current = voice.connect;

  // Push the tool set + prompt for the current settings, on connect and on change.
  const { updateSession, isConnected, sendContext } = voice;
  const { pageReadingOnly, screenReader } = feedback;
  useEffect(() => {
    if (!isConnected) return;
    updateSession(sessionConfig({ pageReadingOnly, screenReader, mode: feedback.mode }));
  }, [isConnected, feedback.mode, pageReadingOnly, screenReader, updateSession]);

  // Relay what the page announces (alerts, status regions) so the model knows
  // about errors and changes it didn't cause. Vox's own UI is data-vox-ignore.
  useEffect(() => {
    if (!isConnected) return;
    return observeLiveRegions(({ text, politeness }) => {
      sendContext(`[Page announcement (${politeness}): ${text}]`);
    });
  }, [isConnected, sendContext]);

  // Tell screen reader users what the voice session is doing.
  const prevState = useRef(voice.connectionState);
  useEffect(() => {
    const prev = prevState.current;
    prevState.current = voice.connectionState;
    if (prev === voice.connectionState) return;
    if (voice.connectionState === "connecting") announce("Starting voice…");
    else if (voice.connectionState === "connected") announce("Voice on. Listening.");
    else if (voice.connectionState === "error") announce(`Voice couldn't start. ${voice.error ?? ""}`, "assertive");
    else if (prev === "connected") announce("Voice off.");
  }, [voice.connectionState, voice.error]);

  // Debug aid: with localStorage["vox-debug"] set, window.voxDebug.run(name, args)
  // executes any tool exactly as the model would — handy for testing without a mic.
  useEffect(() => {
    if (localStorage.getItem("vox-debug") !== "1") return;
    (window as unknown as { voxDebug: unknown }).voxDebug = {
      run: (name: string, args: Record<string, unknown> = {}) => handleToolCall(name, args),
      config: () =>
        sessionConfig({
          pageReadingOnly: live.current.feedback.pageReadingOnly,
          screenReader: live.current.feedback.screenReader,
          mode: live.current.feedback.mode,
        }),
    };
  }, [handleToolCall]);

  // Alt+Shift+V toggles voice from anywhere — no hunting for the mic button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.shiftKey && e.code === "KeyV") {
        e.preventDefault();
        if (live.current.connected) disconnectRef.current();
        else void connectRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Session cap with a visible countdown.
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  useEffect(() => {
    if (!voice.isConnected) {
      setRemainingMs(null);
      return;
    }
    const endsAt = Date.now() + MAX_SESSION_MS;
    setRemainingMs(MAX_SESSION_MS);
    const timer = setInterval(() => {
      const left = endsAt - Date.now();
      if (left <= 0) {
        clearInterval(timer);
        voice.disconnect();
        toast.info("Demo sessions end after 5 minutes. Tap the mic to start another.");
      } else {
        setRemainingMs(left);
      }
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.isConnected]);

  useIdleCoaching({
    isActive: voice.isConnected,
    isBusy: voice.isSpeaking || voice.userIsSpeaking,
    timeoutMs: 40_000,
    onIdle: () => {
      const step = tutorialRunner.currentStep;
      voice.sendProactivePrompt(
        step
          ? `[System: The learner has gone quiet on tutorial step "${step.title}" (${step.goal}). Encourage them in one sentence and offer a hint; only give it if they say yes.]`
          : "[System: The user has gone quiet. Suggest one specific thing to try on this site, in one short sentence.]"
      );
    },
  });

  // Phrases queued while connecting are sent once the session is up.
  const pendingPhrase = useRef<string | null>(null);

  // Welcome on connect, unless the session was started by a "try saying" chip
  // (the user already asked for something). Sent after the instructions push
  // above, so the greeting follows the current feedback mode's rules.
  const wasConnected = useRef(false);
  useEffect(() => {
    const justConnected = voice.isConnected && !wasConnected.current;
    wasConnected.current = voice.isConnected;
    if (!justConnected || pendingPhrase.current) return;
    const step = tutorialRunner.currentStep;
    if (step) {
      const s = tutorialRunner.getState();
      voice.sendProactivePrompt(
        `[Tutorial resumed at step ${s.index + 1} of ${s.steps.length}: ${step.title}. ${step.goal} Remind them in one sentence.]`
      );
      return;
    }
    const prompt = welcomePrompt(live.current.feedback.welcome, live.current.pathname);
    if (prompt) voice.sendProactivePrompt(prompt);
  }, [voice.isConnected, voice, tutorialRunner]);
  useEffect(() => {
    if (voice.isConnected && pendingPhrase.current) {
      const text = pendingPhrase.current;
      pendingPhrase.current = null;
      // Give session.update a beat to land before the first message.
      setTimeout(() => voice.sendTextMessage(text), 400);
    }
  }, [voice.isConnected, voice]);

  const trySaying = useCallback(
    (text: string) => {
      if (voice.isConnected) {
        voice.sendTextMessage(text);
      } else {
        pendingPhrase.current = text;
        void voice.connect();
      }
    },
    [voice]
  );

  // Tutorial events not caused by a tool call (the start button, a click that
  // completes a step) go to the model as their own prompt.
  const sendProactiveRef = useRef(voice.sendProactivePrompt);
  sendProactiveRef.current = voice.sendProactivePrompt;
  useEffect(
    () =>
      tutorialRunner.onEvent((event) => {
        if (toolsInFlight.current > 0 || offeringAnswer.current || !live.current.connected) return;
        sendProactiveRef.current(event.prompt);
      }),
    [tutorialRunner]
  );
  // Steps can also be completed by hand (clicking a category, picking a colour):
  // check every second while a tutorial runs.
  const tutorialActive = tutorial.status === "active";
  useEffect(() => {
    if (!tutorialActive) return;
    const timer = setInterval(() => {
      if (toolsInFlight.current === 0) tutorialRunner.check();
    }, 1000);
    return () => clearInterval(timer);
  }, [tutorialActive, tutorialRunner]);

  // Safety net for question steps: a correct answer in anything the learner
  // says or types passes the step, even if the model forgets to submit it.
  const history = voice.conversationHistory;
  const seenMessages = useRef(0);
  useEffect(() => {
    const fresh = history.slice(seenMessages.current);
    seenMessages.current = history.length;
    if (!tutorialActive) return;
    for (const m of fresh) {
      if (m.role !== "user") continue;
      offeringAnswer.current = true;
      const event = tutorialRunner.offerAnswer(m.content);
      offeringAnswer.current = false;
      if (!event) continue;
      // The model is replying to this same message and may submit the answer
      // itself (getting the news in its tool result), or finish the next step
      // in the same breath. Only step in if neither happened.
      const after = tutorialRunner.getState().index;
      setTimeout(() => {
        const moved = tutorialRunner.getState().index !== after;
        if (!moved && !tutorialRunner.passWasClaimed() && live.current.connected) {
          sendProactiveRef.current(event.prompt);
        }
      }, 2500);
    }
  }, [history, tutorialActive, tutorialRunner]);

  // The stepper works on its own; with voice on, the assistant follows along.
  const startTutorial = useCallback(() => {
    tutorialRunner.start();
  }, [tutorialRunner]);

  const tutorialApi = {
    tutorial,
    startTutorial,
    tutorialAnswer: (answer: string) => {
      const r = tutorialRunner.answer(answer);
      // Right answers announce themselves (the runner's event prompts a reply).
      // Wrong ones just go on the record, so the assistant knows what was tried.
      if (!r.correct && !r.event && live.current.connected) {
        voice.sendContext(`[Tutorial: on screen, the learner answered "${answer}": wrong. ${r.feedback ?? ""}]`);
      }
    },
    stopTutorial: () => tutorialRunner.stop(),
    tutorialHint: () => {
      const h = tutorialRunner.hint();
      if (h && live.current.connected) voice.sendContext(`[Tutorial: the learner revealed a hint on screen: "${h.hint}"]`);
      return h?.hint ?? null;
    },
    tutorialReveal: () => {
      const a = tutorialRunner.reveal();
      if (a && live.current.connected) voice.sendContext(`[Tutorial: the learner revealed the answer on screen: "${a}"]`);
      return a;
    },
    tutorialSkip: () => void tutorialRunner.skip(),
    resetTutorial: () => tutorialRunner.reset(),
  };

  return (
    <VoiceSessionContext.Provider
      value={{ ...voice, activity, remainingMs, trySaying, ...tutorialApi }}
    >
      {children}
    </VoiceSessionContext.Provider>
  );
}

export function useVoiceSession(): VoiceSessionApi {
  const ctx = useContext(VoiceSessionContext);
  if (!ctx) {
    throw new Error("useVoiceSession must be used inside <VoiceSessionProvider>");
  }
  return ctx;
}
