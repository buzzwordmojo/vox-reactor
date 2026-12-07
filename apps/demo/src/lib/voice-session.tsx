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
  useIdleCoaching,
  useRealtimeVoice,
  type ToolResult,
  type UseRealtimeVoiceReturn,
} from "@vox-reactor/react";
import { useCart } from "./cart";
import { useTheme, type Scheme } from "./theme";
import { getProduct } from "./products";
import { DOC_SECTIONS, ROUTES, systemInstructions } from "./voice-tools";
import { FIELD_BY_KEY, useForm, validate, type FieldKey, type FormIssue } from "./form";
import {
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
const ALWAYS_SPEAK = new Set(["getAppState", "checkForm"]);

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
  const live = useRef({ pathname, cart, theme, form, feedback });
  live.current = { pathname, cart, theme, form, feedback };

  const disconnectRef = useRef<() => void>(() => {});

  const runTool = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
      const { pathname, cart, theme, form, feedback } = live.current;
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

  const voice = useRealtimeVoice({
    shouldRespondAfterTool: (name, _args, result) => {
      // setFeedbackMode itself always gets a word, so the switch is audible.
      if (name === "setFeedbackMode" || name === "setWelcome") return true;
      if (live.current.feedback.mode === "spoken") return true;
      return !result.success || ALWAYS_SPEAK.has(name);
    },
    onToolCall: async (name, args) => {
      const result = await runTool(name, args);
      if (live.current.feedback.mode === "chime" && name !== "getAppState") {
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
    onNotification: (msg, variant) => {
      if (variant === "success") toast.success(msg);
      else if (variant === "error") toast.error(msg);
      else toast.info(msg);
    },
  });

  disconnectRef.current = voice.disconnect;

  // Push mode-specific instructions on connect and whenever the mode changes.
  const { updateSession, isConnected } = voice;
  useEffect(() => {
    if (!isConnected) return;
    updateSession({
      instructions: `${systemInstructions}\n\n${feedbackInstructions(feedback.mode)}`,
    });
  }, [isConnected, feedback.mode, updateSession]);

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
