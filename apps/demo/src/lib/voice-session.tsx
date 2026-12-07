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
  useIdleCoaching,
  useRealtimeVoice,
  type ToolResult,
  type UseRealtimeVoiceReturn,
} from "@vox-reactor/react";
import { useCart } from "./cart";
import { useTheme, type Scheme } from "./theme";
import { getProduct } from "./products";
import { DOC_SECTIONS, ROUTES, systemInstructions, tools as customTools } from "./voice-tools";
import { FIELD_BY_KEY, useForm, validate, type FieldKey, type FormIssue } from "./form";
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
]);

/** Kept in page-reading-only mode: session controls, not site knowledge. */
const SESSION_TOOLS = new Set(["disconnect", "setFeedbackMode", "setWelcome"]);

const GENERIC_PROMPT = `You are a voice assistant for whatever website the user is on. You know nothing about this site in advance: discover it with your page tools, then operate it for the user. Keep replies to one or two short sentences.`;

const PAGE_TOOLS_NOTE = `You also have generic page tools (describePage, findElements, activateElement, setElementValue, focusElement, readSection). Prefer the specific tools above; use the page tools to answer questions about what is on screen, or for anything the specific tools don't cover.`;

/** Assemble the tool list + prompt for the current settings. */
function sessionConfig(opts: { pageReadingOnly: boolean; screenReader: boolean; mode: FeedbackMode }) {
  const tools = opts.pageReadingOnly
    ? [...A11Y_TOOLS, ...customTools.filter((t) => SESSION_TOOLS.has(t.name))]
    : [...customTools, ...A11Y_TOOLS];
  const parts = opts.pageReadingOnly
    ? [GENERIC_PROMPT, A11Y_INSTRUCTIONS]
    : [systemInstructions, PAGE_TOOLS_NOTE, A11Y_INSTRUCTIONS];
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

  const runTool = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
      const { pathname, cart, theme, form, feedback } = live.current;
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
    [router]
  );

  // Every tool call, from the model or the debug hook, goes through here:
  // run it, confirm it the way the current settings say, and log it.
  const handleToolCall = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
      const result = await runTool(name, args);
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
    [runTool]
  );

  const voice = useRealtimeVoice({
    shouldRespondAfterTool: (name, _args, result) => {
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
    onIdle: () =>
      voice.sendProactivePrompt(
        "[System: The user has gone quiet. Suggest one specific thing to try on this site, in one short sentence.]"
      ),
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
    const prompt = welcomePrompt(live.current.feedback.welcome, live.current.pathname);
    if (prompt) voice.sendProactivePrompt(prompt);
  }, [voice.isConnected, voice]);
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

  return (
    <VoiceSessionContext.Provider
      value={{ ...voice, activity, remainingMs, trySaying }}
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
