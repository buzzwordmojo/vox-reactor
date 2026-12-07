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

export type Scheme = "light" | "dark";

export const DEFAULT_ACCENT = "#f2542d";

export const ACCENT_PRESETS: { name: string; value: string }[] = [
  { name: "Ember", value: "#f2542d" },
  { name: "Cobalt", value: "#2563eb" },
  { name: "Fern", value: "#16a34a" },
  { name: "Plum", value: "#9333ea" },
  { name: "Saffron", value: "#eab308" },
  { name: "Ink", value: "#111827" },
];

interface ThemeApi {
  accent: string;
  scheme: Scheme;
  /** Returns false when the value isn't a CSS colour */
  setAccent: (color: string) => boolean;
  setScheme: (scheme: Scheme) => void;
}

const ThemeContext = createContext<ThemeApi | null>(null);

/** Resolve any CSS colour (names, hex, hsl…) to [r,g,b] via the browser. */
function toRgb(color: string): [number, number, number] | null {
  if (typeof CSS === "undefined" || !CSS.supports("color", color)) return null;
  const probe = document.createElement("span");
  probe.style.color = color;
  document.body.appendChild(probe);
  const rgb = getComputedStyle(probe).color;
  probe.remove();
  const m = rgb.match(/(\d+(?:\.\d+)?)/g);
  return m ? [Number(m[0]), Number(m[1]), Number(m[2])] : null;
}

/** Pick black or white text for legibility on the accent. */
function inkFor([r, g, b]: [number, number, number]): string {
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return lum > 0.4 ? "#111111" : "#ffffff";
}

function applyAccent(color: string): boolean {
  const rgb = toRgb(color);
  if (!rgb) return false;
  const root = document.documentElement;
  root.style.setProperty("--accent", color);
  root.style.setProperty("--accent-ink", inkFor(rgb));
  return true;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [accent, setAccentState] = useState(DEFAULT_ACCENT);
  const [scheme, setSchemeState] = useState<Scheme>("light");

  useEffect(() => {
    const savedAccent = localStorage.getItem("vox-demo-accent");
    if (savedAccent && applyAccent(savedAccent)) setAccentState(savedAccent);
    setSchemeState(
      document.documentElement.dataset.theme === "dark" ? "dark" : "light"
    );
  }, []);

  const setAccent = useCallback((color: string) => {
    if (!applyAccent(color)) return false;
    setAccentState(color);
    localStorage.setItem("vox-demo-accent", color);
    return true;
  }, []);

  const setScheme = useCallback((next: Scheme) => {
    document.documentElement.dataset.theme = next;
    localStorage.setItem("vox-demo-scheme", next);
    setSchemeState(next);
  }, []);

  const value = useMemo(
    () => ({ accent, scheme, setAccent, setScheme }),
    [accent, scheme, setAccent, setScheme]
  );
  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeApi {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}

/** Runs before paint so a saved dark scheme doesn't flash light. */
export const schemeBootScript = `try{if(localStorage.getItem("vox-demo-scheme")==="dark")document.documentElement.dataset.theme="dark"}catch(e){}`;
