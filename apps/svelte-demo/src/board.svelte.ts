import type { ToolDefinition, ToolResult } from "@vox-reactor/svelte";

export const COLUMNS = ["To do", "Doing", "Done"] as const;
export type Column = (typeof COLUMNS)[number];

export interface Card {
  id: number;
  title: string;
  column: Column;
}

let nextId = 1;
const card = (title: string, column: Column): Card => ({ id: nextId++, title, column });

/** The app's state: plain Svelte 5 $state the voice tools act on. */
export const board = $state({
  name: "Launch week",
  cards: [
    card("Write the announcement", "To do"),
    card("Record the demo video", "Doing"),
    card("Fix the signup bug", "Done"),
  ] as Card[],
});

const toColumn = (v: unknown): Column | undefined => {
  const q = String(v ?? "").trim().toLowerCase();
  if (["todo", "to do", "backlog", "later", "not started"].includes(q)) return "To do";
  if (["doing", "in progress", "started", "working"].includes(q)) return "Doing";
  if (["done", "finished", "complete", "completed"].includes(q)) return "Done";
  return COLUMNS.find((c) => c.toLowerCase() === q);
};

const find = (title: string) => {
  const q = title.trim().toLowerCase();
  return (
    board.cards.find((c) => c.title.toLowerCase() === q) ??
    board.cards.find((c) => c.title.toLowerCase().includes(q) || q.includes(c.title.toLowerCase()))
  );
};

/** Every column's card titles. Returned after each change so the model never works from a stale board. */
const snapshot = () => ({
  board: board.name,
  ...Object.fromEntries(COLUMNS.map((col) => [col, board.cards.filter((c) => c.column === col).map((c) => c.title)])),
});

const columnEnum = { type: "string", enum: [...COLUMNS] };

export const tools: ToolDefinition[] = [
  {
    type: "function",
    name: "addCard",
    description: "Add a task card to the board.",
    parameters: {
      type: "object",
      properties: { title: { type: "string", description: "Short task, sentence case" }, column: columnEnum },
      required: ["title"],
    },
  },
  {
    type: "function",
    name: "moveCard",
    description: "Move a card to another column (start it, finish it, or put it back).",
    parameters: {
      type: "object",
      properties: { title: { type: "string", description: "Words from the card's title" }, column: columnEnum },
      required: ["title", "column"],
    },
  },
  {
    type: "function",
    name: "removeCard",
    description: "Delete a card.",
    parameters: { type: "object", properties: { title: { type: "string" } }, required: ["title"] },
  },
  {
    type: "function",
    name: "renameBoard",
    description: "Rename the board.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
  {
    type: "function",
    name: "getBoard",
    description: "Read every card and the column it is in.",
    parameters: { type: "object", properties: {}, required: [] },
  },
];

export async function runTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  switch (name) {
    case "addCard": {
      const title = String(args.title ?? "").trim();
      if (!title) return { success: false, message: "A card needs a title" };
      if (find(title)?.title.toLowerCase() === title.toLowerCase()) return { success: false, message: "That card already exists" };
      const column = toColumn(args.column) ?? "To do";
      board.cards.push(card(title, column));
      return { success: true, message: `Added "${title}" to ${column}`, data: snapshot() };
    }
    case "moveCard": {
      const c = find(String(args.title ?? ""));
      if (!c) return { success: false, message: `No card matching "${args.title}"` };
      const column = toColumn(args.column);
      if (!column) return { success: false, message: `Columns are ${COLUMNS.join(", ")}` };
      c.column = column;
      return { success: true, message: `Moved "${c.title}" to ${column}`, data: snapshot() };
    }
    case "removeCard": {
      const c = find(String(args.title ?? ""));
      if (!c) return { success: false, message: `No card matching "${args.title}"` };
      board.cards.splice(board.cards.indexOf(c), 1);
      return { success: true, message: `Removed "${c.title}"`, data: snapshot() };
    }
    case "renameBoard":
      board.name = String(args.name ?? board.name);
      return { success: true, message: `Board renamed to ${board.name}` };
    case "getBoard": {
      const data = snapshot() as Record<string, string[] | string>;
      return { success: true, message: COLUMNS.map((col) => `${data[col]!.length} ${col}`).join(", "), data };
    }
    default:
      return { success: false, message: `Unknown tool ${name}` };
  }
}

export const instructions = `You are the voice assistant for a task board built with Svelte.
Columns: To do, Doing, Done. Use the tools to change the board; never claim a change you didn't make with a tool.
When the user says they started, finished or reopened something, that is an existing card: use moveCard (call getBoard first if you're unsure of the exact title). Only use addCard for genuinely new tasks, titled in sentence case.
Keep replies to one short sentence. After an action, confirm in a few words.
Before answering any question about the board, call getBoard again, even if you called it earlier: the user can also change the board by hand, so earlier results go stale.`;
