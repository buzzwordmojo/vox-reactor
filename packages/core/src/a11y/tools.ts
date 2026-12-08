// ═══════════════════════════════════════════════════════════
// Generic page tools built on the accessibility tree.
// Give these to the model and it can read and operate any page whose
// markup is properly annotated — no app-specific tool code required.
// ═══════════════════════════════════════════════════════════

import type { ToolDefinition, ToolResult } from "../conversation/types";
import {
  CONFIRM_ATTR,
  accessibleName,
  describeElement,
  findByRef,
  findElements,
  isIgnored,
  readSection,
  roleOf,
  summarizePage,
} from "./snapshot";

const tool = (
  name: string,
  description: string,
  properties: Record<string, unknown> = {},
  required: string[] = []
): ToolDefinition => ({
  type: "function",
  name,
  description,
  parameters: { type: "object", properties, required },
});

export const A11Y_TOOLS: ToolDefinition[] = [
  tool(
    "describePage",
    "Summarize the current page from its accessibility tree: title, landmarks, heading outline, how many links/buttons/fields, any alerts, and what has focus. Call this first when you need to know what is on screen."
  ),
  tool(
    "findElements",
    "List interactive elements (links, buttons, fields…) with their role, accessible name, value, states (required, invalid, checked, expanded…) and any error text. Each has a ref for the other tools. Filter to keep results short.",
    {
      role: { type: "string", description: "e.g. button, link, textbox, combobox, checkbox, radio" },
      query: { type: "string", description: "Words from the element's name or its section heading" },
      states: {
        type: "array",
        items: { type: "string" },
        description: 'Only elements with all of these states, e.g. ["invalid"] or ["required"]',
      },
    }
  ),
  tool(
    "activateElement",
    "Click a link, button, checkbox, radio, tab or similar by ref. Elements marked needs-confirmation (or that delete, pay or purchase) require confirmed: true, which you may only send after the user has said yes.",
    {
      ref: { type: "string" },
      confirmed: { type: "boolean", description: "User explicitly confirmed this action" },
    },
    ["ref"]
  ),
  tool(
    "setElementValue",
    "Type into a text field, choose an option in a select (by option text), or set a checkbox (\"true\"/\"false\").",
    { ref: { type: "string" }, value: { type: "string" } },
    ["ref", "value"]
  ),
  tool(
    "focusElement",
    "Move keyboard focus to an element (so the user's screen reader reads it, or they can type there).",
    { ref: { type: "string" } },
    ["ref"]
  ),
  tool(
    "readSection",
    "Read the text under a heading (or of a landmark like main or navigation) whose name contains the given words.",
    { target: { type: "string" } },
    ["target"]
  ),
];

export const A11Y_TOOL_NAMES = new Set(A11Y_TOOLS.map((t) => t.name));

/** Guidance to append to your system prompt when using the a11y tools. */
export const A11Y_INSTRUCTIONS = `You can read and operate this page through its accessibility tree.
- describePage to orient; findElements (filtered) to get refs; then activateElement / setElementValue / focusElement.
- To answer a question about what the page says (hours, prices, details), call readSection with the relevant heading first. Never answer page facts from describePage alone or from memory.
- Refs go stale after navigation or big changes: if a ref is not found, call findElements again.
- Fill forms by setting each field, then look for invalid or still-empty required fields with findElements states ["required"] or ["invalid"] and tell the user what is missing.
- Never invent values. Ask before anything that deletes, pays, purchases or is marked needs-confirmation, then pass confirmed: true.
- Describe pages by structure and purpose (headings, counts, what can be done), not by colour or layout, unless asked.`;

const DANGER = /\b(delete|remove|pay|purchase|buy now|place order|unsubscribe|cancel (my )?(account|subscription))\b/i;

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  // React (and other frameworks) track the value via the prototype setter.
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

function stale(ref: string): ToolResult {
  return { success: false, message: `No element ${ref} on the page now. Call findElements again.` };
}

/**
 * Execute an a11y tool call. Returns null when `name` isn't one of these
 * tools, so it composes with your own handler:
 *
 *   onToolCall: async (name, args) => runA11yTool(name, args) ?? myTools(name, args)
 */
export async function runA11yTool(
  name: string,
  args: Record<string, unknown>
): Promise<ToolResult | null> {
  if (!A11Y_TOOL_NAMES.has(name)) return null;

  switch (name) {
    case "describePage":
      return { success: true, message: "Page summary", data: { ...summarizePage() } };

    case "findElements": {
      const role = args.role as string | undefined;
      const query = args.query as string | undefined;
      const states = args.states as string[] | undefined;
      const elements = findElements({ role, query, states });
      // Models often guess the wrong role (a "size" combobox that is really radios):
      // rather than report nothing, show what matches the words.
      if (!elements.length && role && query) {
        const other = findElements({ query, states });
        if (other.length) {
          return {
            success: true,
            message: `No ${role} matches "${query}", but ${other.length} other element(s) do`,
            data: { elements: other },
          };
        }
        // Words matched nothing ("cake type" for a field labelled "Flavor"): if the page
        // has only a few elements of that role, hand them all over and let the model pick.
        const byRole = findElements({ role, states });
        if (byRole.length && byRole.length <= 10) {
          return {
            success: true,
            message: `Nothing matches "${query}"; here are all ${byRole.length} ${role} element(s)`,
            data: { elements: byRole },
          };
        }
      }
      return {
        success: true,
        message: elements.length ? `${elements.length} element(s)` : "No matching elements",
        data: { elements },
      };
    }

    case "activateElement": {
      const ref = String(args.ref);
      const el = findByRef(ref);
      if (!el || isIgnored(el)) return stale(ref);
      const label = accessibleName(el);
      if ((el.hasAttribute(CONFIRM_ATTR) || DANGER.test(label)) && args.confirmed !== true) {
        return {
          success: false,
          message: `"${label}" needs the user's confirmation. Ask them, then call again with confirmed: true.`,
          data: { needsConfirmation: true },
        };
      }
      if ((el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true") {
        return { success: false, message: `"${label}" is disabled.` };
      }
      el.click();
      return { success: true, message: `Activated ${roleOf(el)} "${label}"` };
    }

    case "setElementValue": {
      const ref = String(args.ref);
      const el = findByRef(ref);
      if (!el || isIgnored(el)) return stale(ref);
      const value = String(args.value ?? "");
      const label = accessibleName(el);

      if (el instanceof HTMLSelectElement) {
        const want = value.toLowerCase();
        const opt =
          Array.from(el.options).find((o) => o.text.toLowerCase() === want || o.value.toLowerCase() === want) ??
          Array.from(el.options).find((o) => o.value && o.text.toLowerCase().includes(want));
        if (!opt) {
          return {
            success: false,
            message: `"${value}" isn't an option for ${label}. Options: ${Array.from(el.options).filter((o) => o.value).map((o) => o.text).join(", ")}`,
          };
        }
        el.value = opt.value;
        el.dispatchEvent(new Event("change", { bubbles: true }));
        return { success: true, message: `${label}: ${opt.text}`, data: { element: describeElement(el) } };
      }

      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        const want = /^(true|yes|on|checked|1)$/i.test(value);
        if (el.checked !== want) el.click();
        return { success: true, message: `${label}: ${el.checked ? "checked" : "unchecked"}` };
      }

      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
        setNativeValue(el, value);
        // Report back the field as it now stands, so validation errors surface.
        await new Promise((r) => setTimeout(r, 50));
        return { success: true, message: `${label} set`, data: { element: describeElement(el) } };
      }

      return { success: false, message: `${roleOf(el)} "${label}" can't take a value; try activateElement.` };
    }

    case "focusElement": {
      const ref = String(args.ref);
      const el = findByRef(ref);
      if (!el || isIgnored(el)) return stale(ref);
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.focus({ preventScroll: true });
      return { success: true, message: `Focused ${roleOf(el)} "${accessibleName(el)}"` };
    }

    case "readSection": {
      const section = readSection(String(args.target ?? ""));
      return section
        ? { success: true, message: `Section "${section.heading}"`, data: section }
        : { success: false, message: `No heading or landmark matching "${args.target}". Try describePage.` };
    }
  }
  return null;
}
