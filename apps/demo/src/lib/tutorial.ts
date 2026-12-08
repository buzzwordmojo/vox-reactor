import type { QuizVerdict, TutorialDefinition } from "@vox-reactor/react";
import { CATEGORIES, PRODUCTS, getProduct } from "./products";

// A self-contained lesson: every step is answered inside the stepper on
// /tutorial, by clicking, typing, or saying it. The checks below are plain
// code, so the stepper and the voice assistant agree on what is right.

/** The steps only check answers against the catalog, so they need no app state. */
export type TutorialContext = Record<string, never>;

const NUMBER_WORDS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "$36", "36 dollars", "thirty-six", "a hundred and twelve" → number. */
export function parseNumber(text: string): number | null {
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
    }
  }
  return seen ? total + current : null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ");

/** Which of `options` the answer names (by its first word, so "olive" or "the olive one" both work). */
function pick(answer: string, options: string[]): string | undefined {
  const a = ` ${norm(answer)} `;
  return options.find((o) => a.includes(` ${norm(o).trim()} `) || a.includes(` ${norm(o).split(" ")[0]} `));
}

const tote = getProduct("canvas-tote")!;
const mug = getProduct("camp-mug")!;
const cheapest = [...PRODUCTS].sort((a, b) => a.price - b.price)[0]!;
const COLOR_CHOICES = ["Natural", "Olive", "Red", "Black", "Navy"];

export const TUTORIAL: TutorialDefinition<TutorialContext> = {
  id: "voice-basics",
  title: "Voice basics",
  intro: "Six short questions about this demo shop, answered by voice or by clicking, with a grade at the end.",
  steps: [
    {
      id: "category",
      title: "Find the category",
      kind: "quiz",
      goal: `Which shop category is the ${tote.name} in?`,
      input: { type: "choice", options: CATEGORIES.map((c) => c.label) },
      hints: ["It's something you carry things in."],
      answer: "Bags.",
      accept: (a): QuizVerdict => {
        const chosen = pick(a, CATEGORIES.map((c) => c.label));
        if (chosen === "Bags") return { correct: true };
        return { correct: false, feedback: chosen ? `No ${tote.name} in ${chosen}.` : "Pick one of the categories." };
      },
    },
    {
      id: "colour",
      title: "Pick a colour",
      kind: "quiz",
      goal: `Pick a colour the ${tote.name} actually comes in.`,
      input: { type: "choice", options: COLOR_CHOICES },
      hints: ["Two of these are made up.", "Think earthy: a plain canvas colour, a green, or a classic dark."],
      answer: `Any of ${tote.colors.join(", ")}.`,
      accept: (a): QuizVerdict => {
        const chosen = pick(a, COLOR_CHOICES);
        if (chosen && tote.colors.includes(chosen.toLowerCase())) return { correct: true };
        return {
          correct: false,
          feedback: chosen ? `The tote doesn't come in ${chosen.toLowerCase()}.` : "Pick one of the colours.",
        };
      },
    },
    {
      id: "cheapest",
      title: "Find the bargain",
      kind: "quiz",
      goal: "What's the cheapest product in the whole shop?",
      input: { type: "text", placeholder: "Product name" },
      coach: "They can ask you for prices; tell them, but let them name the product.",
      hints: ["Ask me what things cost.", "It's in the pens."],
      answer: `The ${cheapest.name}, at $${cheapest.price}.`,
      accept: (a): QuizVerdict => {
        const said = norm(a);
        const words = norm(cheapest.name).split(" ");
        const hits = words.filter((w) => said.includes(w.replace(/s$/, ""))).length;
        if (hits >= 2 || parseNumber(a) === cheapest.price) return { correct: true };
        const named = PRODUCTS.find((p) => p !== cheapest && said.includes(norm(p.name).split(" ")[0]!));
        return {
          correct: false,
          feedback: named ? `The ${named.name} is $${named.price}; something costs less.` : undefined,
        };
      },
    },
    {
      id: "math",
      title: "Do the math",
      kind: "quiz",
      goal: `How much would two ${mug.name}s cost, in dollars?`,
      input: { type: "number", placeholder: "Dollars" },
      hints: [`Ask me what one ${mug.name} costs.`, "Then double it."],
      answer: `$${mug.price * 2} (two at $${mug.price}).`,
      accept: (a): QuizVerdict => {
        const n = parseNumber(a);
        if (n === null) return { correct: false, feedback: "I need a number." };
        if (Math.abs(n - mug.price * 2) < 0.5) return { correct: true };
        return {
          correct: false,
          feedback: n === mug.price ? "That's the price of one." : n > mug.price * 2 ? "Too high." : "Too low.",
        };
      },
    },
    {
      id: "feedback",
      title: "Quiet mode",
      kind: "quiz",
      goal: "Which feedback mode plays a short sound instead of talking after each action?",
      input: { type: "choice", options: ["Spoken", "Chime", "Silent"] },
      hints: ["It's on the Settings page, and on the bell button by the mic."],
      answer: "Chime.",
      accept: (a): QuizVerdict => {
        const chosen = pick(a, ["Spoken", "Chime", "Silent"]);
        if (chosen === "Chime") return { correct: true };
        return {
          correct: false,
          feedback:
            chosen === "Silent" ? "Silent makes no sound at all." : chosen === "Spoken" ? "Spoken talks." : undefined,
        };
      },
    },
    {
      id: "tools",
      title: "How it works",
      kind: "quiz",
      goal: "When the assistant wants this app to do something, what does it call?",
      input: { type: "choice", options: ["A webhook", "A tool", "A cookie"] },
      hints: ["The docs page has a section with this name."],
      answer: "A tool: a function your app describes, which the model calls with arguments.",
      accept: (a): QuizVerdict => {
        const chosen = pick(a, ["Webhook", "Tool", "Cookie"]) ?? (/\bfunction\b/i.test(a) ? "Tool" : undefined);
        if (chosen === "Tool") return { correct: true };
        return { correct: false, feedback: chosen ? `Not a ${chosen.toLowerCase()}.` : undefined };
      },
    },
  ],
};
