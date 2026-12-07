import {
  createNavigationTool,
  type ToolDefinition,
} from "@vox-reactor/react";
import { CATEGORIES, PRODUCTS, formatPrice } from "./products";

export const ROUTES = ["/", "/shop", "/cart", "/docs", "/settings"] as const;

export const DOC_SECTIONS = [
  "install",
  "adapter",
  "token-route",
  "tools",
  "hooks",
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

The site has a small pretend shop called Parcel & Pine, plus docs and settings pages. You control the site through your tools. Act first, then confirm in a few words: "Done — opened the Brass Pen." Never describe a tool call instead of making it.

Pages: / (home), /shop (catalog), /cart, /docs (how to use the library), /settings (theme).

Catalog:
${catalog}

Rules:
- Keep replies to one or two short sentences. You are speaking, not writing.
- Map loose phrasing to products: "the pack" is roll-top-pack, "the enamel one" is camp-mug, "the fancy pen" is brass-pen.
- If a request is ambiguous between products, ask one quick question.
- Before answering what is in the cart or on screen, call getAppState.
- Checkout is pretend. Say so cheerfully if asked to buy.
- If asked what Vox Reactor is or how this works, explain in two sentences and offer to open the docs.
- When the user says goodbye or asks you to stop listening, say a brief goodbye and call disconnect.`;
