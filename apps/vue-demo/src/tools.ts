import { reactive } from "vue";
import type { ToolDefinition, ToolResult } from "@vox-reactor/vue";

export interface Item {
  id: number;
  name: string;
  category: string;
  packed: boolean;
}

let nextId = 1;
const seed = (name: string, category: string): Item => ({ id: nextId++, name, category, packed: false });

/** The app's state: a plain Vue reactive store the voice tools act on. */
export const list = reactive({
  trip: "Weekend camping",
  items: [seed("Tent", "Shelter"), seed("Headlamp", "Gear"), seed("Rain jacket", "Clothes")] as Item[],
});

const find = (name: string) => {
  const q = name.trim().toLowerCase();
  return (
    list.items.find((i) => i.name.toLowerCase() === q) ??
    list.items.find((i) => i.name.toLowerCase().includes(q) || q.includes(i.name.toLowerCase()))
  );
};

export const tools: ToolDefinition[] = [
  {
    type: "function",
    name: "addItems",
    description: "Add one or more things to the packing list.",
    parameters: {
      type: "object",
      properties: {
        items: { type: "array", items: { type: "string" }, description: "Item names, singular, capitalised" },
        category: { type: "string", description: "Shelter, Gear, Clothes, Food, Kitchen, or Other" },
      },
      required: ["items"],
    },
  },
  {
    type: "function",
    name: "setPacked",
    description: "Mark an item packed (or not packed).",
    parameters: {
      type: "object",
      properties: { name: { type: "string" }, packed: { type: "boolean" } },
      required: ["name", "packed"],
    },
  },
  {
    type: "function",
    name: "removeItem",
    description: "Remove an item from the list.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
  {
    type: "function",
    name: "renameTrip",
    description: "Change the trip name at the top of the list.",
    parameters: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
  {
    type: "function",
    name: "getList",
    description: "Read the current list: what is packed and what is still missing.",
    parameters: { type: "object", properties: {}, required: [] },
  },
];

export async function runTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  switch (name) {
    case "addItems": {
      const names = (args.items as string[] | undefined)?.filter(Boolean) ?? [];
      const category = (args.category as string) || "Other";
      const added = names.filter((n) => !find(n));
      for (const n of added) list.items.push(seed(n, category));
      return added.length
        ? { success: true, message: `Added ${added.join(", ")}` }
        : { success: false, message: "Those are already on the list" };
    }
    case "setPacked": {
      const item = find(String(args.name ?? ""));
      if (!item) return { success: false, message: `No "${args.name}" on the list` };
      item.packed = args.packed !== false;
      return { success: true, message: `${item.name} ${item.packed ? "packed" : "unpacked"}` };
    }
    case "removeItem": {
      const item = find(String(args.name ?? ""));
      if (!item) return { success: false, message: `No "${args.name}" on the list` };
      list.items.splice(list.items.indexOf(item), 1);
      return { success: true, message: `Removed ${item.name}` };
    }
    case "renameTrip":
      list.trip = String(args.name ?? list.trip);
      return { success: true, message: `Trip renamed to ${list.trip}` };
    case "getList": {
      const packed = list.items.filter((i) => i.packed).map((i) => i.name);
      const missing = list.items.filter((i) => !i.packed).map((i) => i.name);
      return { success: true, message: `${packed.length} packed, ${missing.length} to go`, data: { trip: list.trip, packed, missing } };
    }
    default:
      return { success: false, message: `Unknown tool ${name}` };
  }
}

export const instructions = `You are the voice assistant for a packing-list app built with Vue.
Use the tools to change the list; never claim a change you didn't make with a tool.
Keep replies to one short sentence. After an action, confirm in a few words.
When asked what's left, call getList first.`;
