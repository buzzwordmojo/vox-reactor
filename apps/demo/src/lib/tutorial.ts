import type { TutorialDefinition } from "@vox-reactor/react";
import { PRODUCTS, getProduct } from "./products";
import type { CartLine } from "./cart";
import { validate, type FormValues } from "./form";
import type { Scheme } from "./theme";

/** What the tutorial's checks can see. Read live, at check time. */
export interface TutorialContext {
  path: string;
  search: string;
  cart: CartLine[];
  scheme: Scheme;
  form: FormValues;
}

const cartTotal = (lines: CartLine[]) =>
  lines.reduce((n, l) => n + (getProduct(l.slug)?.price ?? 0) * l.quantity, 0);

const qty = (lines: CartLine[], slug: string) =>
  lines.filter((l) => l.slug === slug).reduce((n, l) => n + l.quantity, 0);

const cheapest = [...PRODUCTS].sort((a, b) => a.price - b.price)[0]!;

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "$64", "64 dollars", "sixty-four", "a hundred and twelve" → number. */
export function parseDollars(text: string): number | null {
  const digits = text.replace(/,/g, "").match(/\d+(\.\d+)?/);
  if (digits) return Number(digits[0]);
  let total = 0;
  let current = 0;
  let seen = false;
  for (const w of text.toLowerCase().split(/[^a-z]+/)) {
    if (w in NUMBER_WORDS) {
      current += NUMBER_WORDS[w]!;
      seen = true;
    } else if (w === "hundred") {
      current = (current || 1) * 100;
      seen = true;
    } else if (w === "thousand") {
      total += (current || 1) * 1000;
      current = 0;
      seen = true;
    }
  }
  return seen ? total + current : null;
}

export const TUTORIAL: TutorialDefinition<TutorialContext> = {
  id: "voice-basics",
  title: "Voice basics",
  intro: "Six quick steps that teach how to drive this site by voice, with a grade at the end.",
  steps: [
    {
      id: "browse",
      title: "Browse a category",
      goal: "Ask me to show you just the bags in the shop.",
      hints: ["Name the shop category you want to see.", 'Try saying: "show me the bags."'],
      answer: 'Say "show me the bags," and I open the shop filtered to bags.',
      check: (c) => c.path === "/shop" && new URLSearchParams(c.search).get("category") === "bags",
    },
    {
      id: "add",
      title: "Add to cart",
      goal: "Put a Canvas Tote in your cart, in the colour you like best.",
      hints: [
        "Say the product and a colour in one sentence.",
        "The tote comes in natural, olive and black.",
      ],
      answer: 'Say "add an olive canvas tote to my cart."',
      begin: (c) => qty(c.cart, "canvas-tote"),
      check: (c, before) => qty(c.cart, "canvas-tote") > (before as number),
    },
    {
      id: "cheapest",
      title: "Find the bargain",
      kind: "quiz",
      goal: "Question: what is the cheapest product in the whole shop? You can ask me to read the shop first.",
      coach:
        "If they ask you to read the shop, use readSection or describePage, but let them name the product themselves.",
      hints: ["Ask me to read out the prices on the shop page.", "It's in the pens."],
      answer: `The ${cheapest.name}, at $${cheapest.price}.`,
      accept: (answer) => {
        const a = answer.toLowerCase();
        // "Click Pen Set", "the click pens", "the pen set", or just its price.
        const words = cheapest.name.toLowerCase().split(" ");
        const hits = words.filter((w) => a.includes(w.replace(/s$/, ""))).length;
        if (hits >= 2 || parseDollars(a) === cheapest.price) return true;
        const named = PRODUCTS.find((p) => a.includes(p.name.toLowerCase().split(" ")[0]!.toLowerCase()));
        return {
          correct: false,
          feedback: named ? `The ${named.name} is $${named.price}; something costs less.` : undefined,
        };
      },
    },
    {
      id: "scheme",
      title: "Change the look",
      goal: "Ask me to switch the site between light and dark mode.",
      hints: ['Say "dark mode" or "light mode", whichever it isn\'t now.'],
      answer: 'Say "switch to dark mode" (or light mode if it\'s already dark).',
      begin: (c) => c.scheme,
      check: (c, before) => c.scheme !== before,
    },
    {
      id: "form",
      title: "Fill a form",
      goal: "Start a workshop registration by telling me a name and an email address. A made-up one is fine.",
      hints: [
        "Say both in one go; I'll put them in the right fields.",
        'Try: "Sign me up as Ada Lovelace, ada at example dot com."',
      ],
      answer: 'Say "my name is Ada Lovelace and my email is ada@example.com."',
      check: (c) => {
        const bad = new Set(validate(c.form).map((i) => i.key));
        return !bad.has("fullName") && !bad.has("email");
      },
    },
    {
      id: "total",
      title: "Do the math",
      kind: "quiz",
      goal: "Last question: what's the total of your cart right now, in dollars?",
      coach: "They may ask what's in the cart; tell them the items and prices but let them add it up.",
      hints: ["Ask me what's in your cart.", "Multiply each price by its quantity, then add them up."],
      answer: (c) => `$${cartTotal(c.cart)}.`,
      accept: (answer, c) => {
        const said = parseDollars(answer);
        const total = cartTotal(c.cart);
        if (said === null) return { correct: false, feedback: "I didn't catch a number." };
        if (Math.abs(said - total) < 0.5) return true;
        return { correct: false, feedback: said > total ? "Too high." : "Too low." };
      },
    },
  ],
};
