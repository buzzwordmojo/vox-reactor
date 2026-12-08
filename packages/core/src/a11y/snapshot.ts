// ═══════════════════════════════════════════════════════════
// Accessibility snapshot
// Reads the page the way a screen reader does — roles, accessible names,
// states — so a voice model can understand and drive any well-annotated app
// without app-specific tools.
// ═══════════════════════════════════════════════════════════

/** Elements inside this attribute are never read (put it on your voice UI). */
export const IGNORE_ATTR = "data-vox-ignore";
/** Elements inside this attribute are listed but their values never leave the page. */
export const PRIVATE_ATTR = "data-vox-private";
/** Activating an element with this attribute requires spoken confirmation. */
export const CONFIRM_ATTR = "data-vox-confirm";
const REF_ATTR = "data-vox-ref";

export interface A11yElement {
  ref: string;
  role: string;
  name: string;
  /** Current value for fields (omitted for private/password fields) */
  value?: string;
  options?: string[];
  states: string[];
  /** Error or help text linked via aria-describedby / aria-errormessage */
  description?: string;
  /** Nearest heading or landmark, for orientation */
  context?: string;
  /** The group it belongs to, as screen readers announce it (a fieldset legend, a radiogroup label) */
  group?: string;
}

export interface A11yPageSummary {
  title: string;
  path: string;
  landmarks: string[];
  headings: { level: number; text: string }[];
  counts: Record<string, number>;
  alerts: string[];
  focused?: string;
}

const INTERACTIVE =
  'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="checkbox"], [role="radio"], [role="switch"], [role="tab"], [role="menuitem"], [role="option"], [role="combobox"], [role="textbox"], [role="slider"], [contenteditable="true"]';

const LANDMARK_ROLES: Record<string, string> = {
  HEADER: "banner",
  NAV: "navigation",
  MAIN: "main",
  ASIDE: "complementary",
  FOOTER: "contentinfo",
  FORM: "form",
  SEARCH: "search",
};

const clip = (s: string, n = 80) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

export function isIgnored(el: Element): boolean {
  return !!el.closest(`[${IGNORE_ATTR}]`);
}

function isPrivate(el: Element): boolean {
  return (
    !!el.closest(`[${PRIVATE_ATTR}]`) ||
    (el instanceof HTMLInputElement && el.type === "password") ||
    (el.getAttribute("autocomplete") ?? "").startsWith("cc-")
  );
}

export function isVisible(el: Element): boolean {
  if (el.closest('[aria-hidden="true"], [hidden], [inert]')) return false;
  const h = el as HTMLElement;
  if (typeof h.checkVisibility === "function") {
    return h.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true });
  }
  return h.offsetParent !== null || getComputedStyle(h).position === "fixed";
}

/** Text content minus aria-hidden subtrees (what a screen reader would read). */
function spokenText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof Element)) return "";
  if (node.getAttribute("aria-hidden") === "true") return "";
  return Array.from(node.childNodes).map(spokenText).join(" ");
}

function textOf(ids: string | null): string {
  if (!ids) return "";
  return ids
    .split(/\s+/)
    .map((id) => {
      // Per spec, a referenced node counts even if it is itself aria-hidden.
      const el = document.getElementById(id);
      return el ? Array.from(el.childNodes).map(spokenText).join(" ") : "";
    })
    .join(" ");
}

/** Simplified accessible-name computation (covers the common cases). */
export function accessibleName(el: Element): string {
  const by = textOf(el.getAttribute("aria-labelledby"));
  if (by.trim()) return clip(by);
  const label = el.getAttribute("aria-label");
  if (label?.trim()) return clip(label);
  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    const labels = el.labels ? Array.from(el.labels).map(spokenText).join(" ") : "";
    if (labels.trim()) return clip(labels.replace(/\*/g, ""));
    if ("placeholder" in el && el.placeholder) return clip(el.placeholder);
  }
  if (el instanceof HTMLImageElement) return clip(el.alt);
  const text = (el as HTMLElement).innerText ?? el.textContent ?? "";
  if (text.trim()) return clip(text);
  const img = el.querySelector("img[alt], svg[aria-label]");
  if (img) return clip(img.getAttribute("alt") ?? img.getAttribute("aria-label") ?? "");
  return clip(el.getAttribute("title") ?? "");
}

export function roleOf(el: Element): string {
  const explicit = el.getAttribute("role");
  if (explicit) return explicit;
  const tag = el.tagName;
  if (tag === "A") return "link";
  if (tag === "BUTTON" || tag === "SUMMARY") return "button";
  if (tag === "SELECT") return "combobox";
  if (tag === "TEXTAREA") return "textbox";
  if (tag === "INPUT") {
    const t = (el as HTMLInputElement).type;
    if (t === "checkbox") return "checkbox";
    if (t === "radio") return "radio";
    if (t === "range") return "slider";
    if (t === "number") return "spinbutton";
    if (t === "submit" || t === "button" || t === "reset") return "button";
    if (t === "search") return "searchbox";
    return "textbox";
  }
  if (/^H[1-6]$/.test(tag)) return "heading";
  return LANDMARK_ROLES[tag] ?? tag.toLowerCase();
}

function statesOf(el: Element): string[] {
  const s: string[] = [];
  const a = (n: string) => el.getAttribute(n);
  const input = el as HTMLInputElement;
  if (input.required || a("aria-required") === "true") s.push("required");
  if (a("aria-invalid") === "true") s.push("invalid");
  if (input.disabled || a("aria-disabled") === "true") s.push("disabled");
  if ((el instanceof HTMLInputElement && (input.type === "checkbox" || input.type === "radio") && input.checked) || a("aria-checked") === "true") s.push("checked");
  if (a("aria-pressed") === "true") s.push("pressed");
  if (a("aria-selected") === "true") s.push("selected");
  if (a("aria-current") && a("aria-current") !== "false") s.push("current");
  const exp = a("aria-expanded");
  if (exp) s.push(exp === "true" ? "expanded" : "collapsed");
  if (document.activeElement === el) s.push("focused");
  if (el.hasAttribute(CONFIRM_ATTR)) s.push("needs-confirmation");
  return s;
}

function contextOf(el: Element): string | undefined {
  // Closest preceding heading inside the same landmark, else the landmark name.
  let node: Element | null = el;
  while (node && node !== document.body) {
    let sib: Element | null = node.previousElementSibling;
    while (sib) {
      const h = /^H[1-6]$/.test(sib.tagName) ? sib : sib.querySelector?.("h1,h2,h3,h4");
      if (h && !isIgnored(h)) return clip(h.textContent ?? "", 50);
      sib = sib.previousElementSibling;
    }
    node = node.parentElement;
    if (node && LANDMARK_ROLES[node.tagName]) {
      const n = node.getAttribute("aria-label");
      return n ? clip(n, 50) : LANDMARK_ROLES[node.tagName];
    }
  }
  return undefined;
}

function groupOf(el: Element): string | undefined {
  const fs = el.closest("fieldset");
  const legend = fs?.querySelector(":scope > legend");
  if (legend?.textContent?.trim()) return clip(legend.textContent, 50);
  const g = el.closest('[role="radiogroup"], [role="group"]');
  if (g && g !== el) {
    // Only an explicit label: falling back to the group's text would read out every option.
    const name = textOf(g.getAttribute("aria-labelledby")).trim() || g.getAttribute("aria-label")?.trim();
    if (name) return clip(name, 50);
  }
  return undefined;
}

let refCounter = 0;
function refFor(el: Element): string {
  let ref = el.getAttribute(REF_ATTR);
  if (!ref) {
    ref = `e${++refCounter}`;
    el.setAttribute(REF_ATTR, ref);
  }
  return ref;
}

export function findByRef(ref: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[${REF_ATTR}="${CSS.escape(ref)}"]`);
}

export function describeElement(el: Element): A11yElement {
  const role = roleOf(el);
  const out: A11yElement = { ref: refFor(el), role, name: accessibleName(el), states: statesOf(el) };
  const priv = isPrivate(el);
  if (el instanceof HTMLSelectElement) {
    out.options = Array.from(el.options).filter((o) => o.value !== "").map((o) => clip(o.text, 40));
    if (!priv) out.value = el.selectedOptions[0]?.value ? clip(el.selectedOptions[0].text, 60) : "";
  } else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (!["checkbox", "radio", "submit", "button"].includes((el as HTMLInputElement).type)) {
      out.value = priv ? (el.value ? "(hidden: private field)" : "") : clip(el.value, 120);
    }
  }
  const desc =
    textOf(el.getAttribute("aria-errormessage")) || textOf(el.getAttribute("aria-describedby"));
  if (desc.trim()) out.description = clip(desc, 120);
  const group = groupOf(el);
  if (group) out.group = group;
  const ctx = contextOf(el);
  if (ctx) out.context = ctx;
  return out;
}

export interface FindOptions {
  /** Filter by role, e.g. "button", "link", "textbox" */
  role?: string;
  /** Words from the accessible name, group (fieldset legend) or section heading */
  query?: string;
  /** Only fields with these states, e.g. ["invalid"] or ["required"] */
  states?: string[];
  limit?: number;
}

const words = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3);

/**
 * Query matching, loosest last, so a near miss still finds something:
 * the whole phrase, then every word, then any word by its first four
 * letters ("flavor" finds "Flavour", "colour" finds "Color").
 */
const matchers: ((hay: string, q: string) => boolean)[] = [
  (hay, q) => hay.includes(q),
  (hay, q) => words(q).length > 0 && words(q).every((w) => hay.includes(w)),
  (hay, q) => {
    const hayWords = words(hay);
    return words(q).some((w) => hayWords.some((h) => h.slice(0, 4) === w.slice(0, 4)));
  },
];

/** Developer-facing names often say what a field is when its label doesn't ("cake-message"). */
function hintsOf(el: Element): string {
  return ["name", "id", "placeholder"]
    .map((a) => el.getAttribute(a) ?? "")
    .join(" ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ");
}

export function findElements(opts: FindOptions = {}): A11yElement[] {
  const q = opts.query?.toLowerCase().trim();
  const candidates: { d: A11yElement; hay: string }[] = [];
  for (const el of Array.from(document.querySelectorAll(INTERACTIVE))) {
    if (isIgnored(el) || !isVisible(el)) continue;
    const d = describeElement(el);
    if (opts.role && d.role !== opts.role) continue;
    if (opts.states?.length && !opts.states.every((s) => d.states.includes(s))) continue;
    const hay = `${d.name} ${d.group ?? ""} ${d.context ?? ""} ${hintsOf(el)}`.toLowerCase();
    candidates.push({ d, hay });
  }
  const limit = opts.limit ?? 60;
  if (!q) return candidates.slice(0, limit).map((c) => c.d);
  for (const match of matchers) {
    const hits = candidates.filter((c) => match(c.hay, q));
    if (hits.length) return hits.slice(0, limit).map((c) => c.d);
  }
  return [];
}

export function summarizePage(): A11yPageSummary {
  const landmarks: string[] = [];
  document.querySelectorAll('header, nav, main, aside, footer, form[aria-label], [role="search"], [role="region"][aria-label]').forEach((el) => {
    if (isIgnored(el) || !isVisible(el)) return;
    const name = el.getAttribute("aria-label");
    landmarks.push(name ? `${roleOf(el)} "${clip(name, 40)}"` : roleOf(el));
  });
  const headings: { level: number; text: string }[] = [];
  document.querySelectorAll("h1, h2, h3").forEach((h) => {
    if (isIgnored(h) || !isVisible(h)) return;
    headings.push({ level: Number(h.tagName[1]), text: clip(h.textContent ?? "", 70) });
  });
  const counts: Record<string, number> = {};
  for (const el of Array.from(document.querySelectorAll(INTERACTIVE))) {
    if (isIgnored(el) || !isVisible(el)) continue;
    const r = roleOf(el);
    counts[r] = (counts[r] ?? 0) + 1;
  }
  const alerts = Array.from(document.querySelectorAll('[role="alert"]'))
    .filter((el) => !isIgnored(el) && isVisible(el))
    .map((el) => clip((el as HTMLElement).innerText || el.textContent || "", 200))
    .filter(Boolean);
  const focus = document.activeElement;
  return {
    title: document.title,
    path: location.pathname + location.search,
    landmarks: [...new Set(landmarks)],
    headings: headings.slice(0, 30),
    counts,
    alerts,
    focused: focus && focus !== document.body && !isIgnored(focus) ? `${roleOf(focus)} "${accessibleName(focus)}"` : undefined,
  };
}

/** Text of the section under a heading (or a landmark) whose name matches. */
export function readSection(target: string, maxChars = 1500): { heading: string; text: string } | null {
  const q = target.toLowerCase().trim();
  const lm = Array.from(document.querySelectorAll("main, nav, aside, header, footer, [role=region]")).find(
    (el) => !isIgnored(el) && (roleOf(el) === q || (el.getAttribute("aria-label") ?? "").toLowerCase().includes(q))
  );
  if (lm) return { heading: roleOf(lm), text: clip((lm as HTMLElement).innerText, maxChars) };

  const headings = Array.from(document.querySelectorAll("h1,h2,h3,h4,h5,h6")).filter(
    (h) => !isIgnored(h) && isVisible(h)
  );
  const start = headings.find((h) => (h.textContent ?? "").toLowerCase().includes(q));
  if (!start) return null;
  const level = Number(start.tagName[1]);
  const parts: string[] = [];
  // Walk the document after the heading until a heading of the same or higher level.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  walker.currentNode = start;
  let n: Node | null;
  while ((n = walker.nextNode())) {
    if (n instanceof Element) {
      if (/^H[1-6]$/.test(n.tagName) && Number(n.tagName[1]) <= level) break;
      if (isIgnored(n)) continue;
    } else if (n.parentElement && !isIgnored(n.parentElement) && isVisible(n.parentElement)) {
      const t = n.textContent?.trim();
      if (t) parts.push(t);
    }
    if (parts.join(" ").length > maxChars) break;
  }
  return { heading: clip(start.textContent ?? ""), text: clip(parts.join(" "), maxChars) };
}
