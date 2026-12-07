// ═══════════════════════════════════════════════════════════
// Screen reader I/O
//  - announce(): speak through the user's own screen reader (aria-live),
//    in their voice and at their speed, instead of the model's voice.
//  - observeLiveRegions(): hear what the page announces (alerts, toasts,
//    status regions) so the model knows about errors and confirmations.
// ═══════════════════════════════════════════════════════════

import { IGNORE_ATTR, isIgnored } from "./snapshot";

export type Politeness = "polite" | "assertive";

const regions: Partial<Record<Politeness, HTMLElement>> = {};

function region(politeness: Politeness): HTMLElement {
  let el = regions[politeness];
  if (el && el.isConnected) return el;
  el = document.createElement("div");
  el.setAttribute("aria-live", politeness);
  el.setAttribute("aria-atomic", "true");
  el.setAttribute(IGNORE_ATTR, "");
  el.setAttribute("role", politeness === "assertive" ? "alert" : "status");
  // Visually hidden, still read by screen readers.
  Object.assign(el.style, {
    position: "absolute",
    width: "1px",
    height: "1px",
    margin: "-1px",
    padding: "0",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
    border: "0",
  });
  document.body.appendChild(el);
  regions[politeness] = el;
  return el;
}

/** Have the user's screen reader speak `text`. No-op on the server. */
export function announce(text: string, politeness: Politeness = "polite"): void {
  if (typeof document === "undefined" || !text.trim()) return;
  const el = region(politeness);
  // Clear first so repeating the same message is still announced.
  el.textContent = "";
  setTimeout(() => {
    el.textContent = text;
  }, 60);
}

export interface LiveAnnouncement {
  text: string;
  politeness: Politeness;
}

const LIVE_SELECTOR = '[aria-live]:not([aria-live="off"]), [role="alert"], [role="status"], [role="log"]';

/**
 * Watch the page's live regions and report new text. Ignores vox's own UI
 * (anything inside data-vox-ignore). Returns an unsubscribe function.
 */
export function observeLiveRegions(
  onAnnouncement: (a: LiveAnnouncement) => void,
  root: Node = document.body
): () => void {
  const lastText = new WeakMap<Element, string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const pending = new Set<Element>();

  const flush = () => {
    timer = null;
    for (const el of pending) {
      if (!el.isConnected || isIgnored(el)) continue;
      // innerText keeps the breaks between items ("Email, Workshop") that textContent loses.
      const text = ((el as HTMLElement).innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      if (!text || lastText.get(el) === text) continue;
      lastText.set(el, text);
      const assertive = el.getAttribute("aria-live") === "assertive" || el.getAttribute("role") === "alert";
      onAnnouncement({ text: text.slice(0, 300), politeness: assertive ? "assertive" : "polite" });
    }
    pending.clear();
  };

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      const node = m.target instanceof Element ? m.target : m.target.parentElement;
      const live = node?.closest(LIVE_SELECTOR);
      if (live) pending.add(live);
      // A whole live region (e.g. a new role="alert" banner) can also be inserted.
      m.addedNodes.forEach((n) => {
        if (!(n instanceof Element)) return;
        if (n.matches(LIVE_SELECTOR)) pending.add(n);
        n.querySelectorAll?.(LIVE_SELECTOR).forEach((c) => pending.add(c));
      });
    }
    if (pending.size && !timer) timer = setTimeout(flush, 250);
  });
  observer.observe(root, { subtree: true, childList: true, characterData: true });
  return () => {
    observer.disconnect();
    if (timer) clearTimeout(timer);
  };
}
