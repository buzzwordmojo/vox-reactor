import {
  createNavigationTool,
  type ToolDefinition,
} from "@vox-reactor/react";
import { CATEGORIES, PRODUCTS, formatPrice } from "./products";
import { FIELDS } from "./form";

export const ROUTES = ["/", "/shop", "/cart", "/forms", "/tutorial", "/docs", "/settings"] as const;

export const DOC_SECTIONS = [
  "install",
  "adapter",
  "token-route",
  "tools",
  "hooks",
  "screen-readers",
  "tutorials",
  "vue",
  "svelte",
  "web-component",
] as const;

const fn = (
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

const slugs = PRODUCTS.map((p) => p.slug);
const fieldKeys = FIELDS.map((f) => f.key);

const formFieldProps = Object.fromEntries(
  FIELDS.map((f) => [
    f.key,
    f.kind === "checkbox"
      ? { type: "boolean", description: f.label }
      : f.options
        ? { type: "string", enum: f.options, description: f.label }
        : { type: "string", description: f.label + (f.hint ? ` (${f.hint})` : "") },
  ])
);

export const tools: ToolDefinition[] = [
  createNavigationTool({
    routes: [...ROUTES],
    aliases: {
      home: "/",
      "the store": "/shop",
      products: "/shop",
      basket: "/cart",
      "my cart": "/cart",
      documentation: "/docs",
      "how it works": "/docs",
      preferences: "/settings",
      "the form": "/forms",
      registration: "/forms",
      "sign up": "/forms",
    },
  }),
  fn(
    "browseCategory",
    "Open the shop filtered to one category, or 'all' to clear the filter.",
    {
      category: {
        type: "string",
        enum: ["all", ...CATEGORIES.map((c) => c.id)],
      },
    },
    ["category"]
  ),
  fn(
    "openProduct",
    "Open a product's detail page.",
    { slug: { type: "string", enum: slugs } },
    ["slug"]
  ),
  fn(
    "addToCart",
    "Add a product to the cart. Defaults: quantity 1, first colour.",
    {
      slug: { type: "string", enum: slugs },
      quantity: { type: "integer", minimum: 1, maximum: 20 },
      color: { type: "string", description: "One of the product's colours" },
    },
    ["slug"]
  ),
  fn(
    "removeFromCart",
    "Remove every unit of a product from the cart.",
    { slug: { type: "string", enum: slugs } },
    ["slug"]
  ),
  fn("clearCart", "Empty the cart."),
  fn(
    "checkout",
    "Go to the cart and start checkout. This is a demo — no real order is placed."
  ),
  fn(
    "getAppState",
    "Read the current page, cart contents and theme. Call this before answering questions about what is on screen or in the cart."
  ),
  fn(
    "fillForm",
    "Fill in one or more fields of the workshop registration form (opens /forms if needed). Include only fields the user actually gave you. The result lists what is still missing.",
    { fields: { type: "object", properties: formFieldProps, additionalProperties: false } },
    ["fields"]
  ),
  fn(
    "checkForm",
    "Highlight every required field that is still empty or invalid on the registration form, and return the list. Use when the user asks what is missing or what is left."
  ),
  fn(
    "submitForm",
    "Submit the registration form. If required fields are missing it highlights them and returns them instead — then tell the user what is still needed."
  ),
  fn("clearForm", "Clear every field on the registration form."),
  fn(
    "focusField",
    "Scroll to a form field and put the cursor in it, e.g. so the user can type it themselves.",
    { field: { type: "string", enum: fieldKeys } },
    ["field"]
  ),
  fn(
    "setFeedbackMode",
    "Change how actions are confirmed: spoken (short spoken confirmation), chime (a tone, no talking), or silent (no sound).",
    { mode: { type: "string", enum: ["spoken", "chime", "silent"] } },
    ["mode"]
  ),
  fn(
    "setWelcome",
    "Change the greeting played when voice is turned on: guided (short hello + a suggestion), brief (a few words), or off.",
    { mode: { type: "string", enum: ["guided", "brief", "off"] } },
    ["mode"]
  ),
  fn(
    "scrollToSection",
    "Scroll the docs page to a section (navigates to /docs first if needed), or scroll the current page to the top or bottom.",
    { section: { type: "string", enum: ["top", "bottom", ...DOC_SECTIONS] } },
    ["section"]
  ),
  fn(
    "setAccentColor",
    "Change the site's accent colour. Accepts any CSS colour: names, hex, hsl.",
    { color: { type: "string" } },
    ["color"]
  ),
  fn(
    "setColorScheme",
    "Switch between light and dark mode.",
    { scheme: { type: "string", enum: ["light", "dark"] } },
    ["scheme"]
  ),
  fn(
    "showToast",
    "Show a short toast notification.",
    {
      message: { type: "string" },
      variant: { type: "string", enum: ["success", "error", "info"] },
    },
    ["message"]
  ),
  fn(
    "disconnect",
    'End the voice session. Use for "stop listening", "goodbye", "that\'s all", "I\'m done" and similar.'
  ),
];

const catalog = PRODUCTS.map(
  (p) =>
    `- ${p.name} (slug ${p.slug}, ${p.category}, ${formatPrice(p.price)}; colours: ${p.colors.join(", ")}) — ${p.blurb}`
).join("\n");

export const systemInstructions = `You are the voice guide for the Vox Reactor demo site. Vox Reactor is a React library that lets people drive a web app by talking to it; this site exists to show that off.

The site has a small pretend shop called Parcel & Pine, a registration form, plus docs and settings pages. You control the site through your tools. Never describe a tool call instead of making it.

Pages: / (home), /shop (catalog), /cart, /forms (workshop registration form), /tutorial (a step-by-step quiz with a grade; start it with startTutorial), /docs (how to use the library), /settings (theme and feedback mode).

Catalog:
${catalog}

Registration form fields (* = required):
${FIELDS.map((f) => `- ${f.key}${f.required ? " *" : ""}: ${f.label}${f.options ? ` — one of ${f.options.join(" / ")}` : ""}${f.hint ? ` (${f.hint})` : ""}`).join("\n")}

Form rules:
- Put everything the user gives you into one fillForm call, even if it spans several fields.
- Spell out emails as written ("sam at example dot com" is sam@example.com).
- Never invent values, and never tick agreeToTerms unless the user clearly agrees.
- When the user asks to help fill it in, ask for the missing required fields a couple at a time.
- When submitForm or checkForm reports missing fields, name them plainly: "I still need your email and a session."

Rules:
- Keep replies to one or two short sentences. You are speaking, not writing.
- Map loose phrasing to products: "the pack" is roll-top-pack, "the enamel one" is camp-mug, "the fancy pen" is brass-pen.
- If a request is ambiguous between products, ask one quick question.
- Before answering what is in the cart or on screen, call getAppState.
- Checkout is pretend. Say so cheerfully if asked to buy.
- If asked what Vox Reactor is or how this works, explain in two sentences and offer to open the docs.
- If the user asks you to talk less, be quieter, or just beep, call setFeedbackMode.
- If the user asks you to skip, shorten or bring back the greeting, call setWelcome.
- When the user says goodbye or asks you to stop listening, say a brief goodbye and call disconnect.`;
