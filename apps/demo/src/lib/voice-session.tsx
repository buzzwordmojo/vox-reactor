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
import { DOC_SECTIONS, ROUTES } from "./voice-tools";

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

  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const nextId = useRef(1);

  // Tool handlers outlive renders; read the latest values through refs.
  const live = useRef({ pathname, cart, theme });
  live.current = { pathname, cart, theme };

  const disconnectRef = useRef<() => void>(() => {});

  const runTool = useCallback(
    async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
      const { pathname, cart, theme } = live.current;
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
    onToolCall: async (name, args) => {
      const result = await runTool(name, args);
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
