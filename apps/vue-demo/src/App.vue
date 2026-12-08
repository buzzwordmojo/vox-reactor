<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRealtimeVoice, runA11yTool, formatUsd, type ToolResult } from "@vox-reactor/vue";
import { list, runTool } from "./tools";

interface Activity {
  id: number;
  tool: string;
  args: Record<string, unknown>;
  ok: boolean;
  message: string;
}
const activity = ref<Activity[]>([]);
let activityId = 0;

const voice = useRealtimeVoice({
  onToolCall: async (name, args): Promise<ToolResult> => {
    // Generic page tools first (describePage, findElements…), then this app's tools.
    const result = (await runA11yTool(name, args)) ?? (await runTool(name, args));
    activity.value = [{ id: ++activityId, tool: name, args, ok: result.success, message: result.message }, ...activity.value].slice(0, 20);
    return result;
  },
});

const { isConnected, connectionState, userIsSpeaking, isSpeaking, streamingTranscript, conversationHistory, usage, error } = voice;

const status = computed(() => {
  if (connectionState.value === "connecting") return "Connecting…";
  if (error.value) return error.value;
  if (!isConnected.value) return "Tap the mic to talk";
  if (userIsSpeaking.value) return "Listening…";
  if (isSpeaking.value) return "Speaking…";
  return "Listening. Try “add marshmallows and a lighter”.";
});

const toggle = () => (isConnected.value ? voice.disconnect() : voice.connect());

const draft = ref("");
const send = () => {
  if (!draft.value.trim()) return;
  if (!isConnected.value) return;
  voice.sendTextMessage(draft.value);
  draft.value = "";
};

// Same cost guard as the React demo: sessions end after 5 minutes.
let cap: ReturnType<typeof setTimeout> | undefined;
watch(isConnected, (on) => {
  clearTimeout(cap);
  if (on) cap = setTimeout(() => voice.disconnect(), 5 * 60_000);
  else reportUsage();
});

// Post the session's token totals for the server-side cost log.
let reported = true;
watch(isConnected, (on) => {
  if (on) reported = false;
});
function reportUsage() {
  if (reported) return;
  reported = true;
  const u = usage.value;
  if (u.responses === 0) return;
  const payload = JSON.stringify({
    model: u.model,
    priced: u.priced,
    durationMs: Date.now() - u.startedAt,
    turns_count: u.turns,
    responses: u.responses,
    costUsd: u.costUsd,
    tokens: u.tokens,
    turns: u.recentTurns.map((t) => ({ responses: t.responses, costUsd: t.costUsd })),
    mode: "vue",
  });
  navigator.sendBeacon?.("/api/usage", new Blob([payload], { type: "application/json" }));
}
window.addEventListener("pagehide", reportUsage);
onBeforeUnmount(() => window.removeEventListener("pagehide", reportUsage));

const packedCount = computed(() => list.items.filter((i) => i.packed).length);
const categories = computed(() => [...new Set(list.items.map((i) => i.category))]);
const newItem = ref("");
const addManual = () => {
  if (newItem.value.trim()) runTool("addItems", { items: [newItem.value.trim()] });
  newItem.value = "";
};
</script>

<template>
  <div class="mx-auto max-w-2xl px-4 pb-72 pt-6 sm:px-6">
    <header class="flex items-center justify-between gap-3">
      <a href="/" class="flex items-center gap-2 font-semibold">
        <span class="grid size-8 place-items-center rounded-full bg-accent text-sm font-bold text-accent-ink">V</span>
        Vox Reactor
        <span class="rounded-full border border-line px-2 py-0.5 text-xs font-medium text-ink-2">Vue</span>
      </a>
      <a href="/docs" class="text-sm text-ink-2 hover:text-ink">Docs</a>
    </header>

    <main id="content" class="mt-8">
      <p class="text-sm text-ink-2">@vox-reactor/vue · the same engine as the React demo</p>
      <h1 class="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{{ list.trip }}</h1>
      <p class="mt-2 text-ink-2">
        A packing list in plain Vue: a <code class="font-mono text-sm">reactive()</code> store and five tools.
        Add, pack and remove things by voice, or ask what's left.
      </p>

      <section aria-labelledby="progress" class="mt-6 rounded-2xl border border-line bg-surface p-4">
        <div class="flex items-baseline justify-between">
          <h2 id="progress" class="font-semibold">Packed</h2>
          <span class="font-mono text-sm">{{ packedCount }}/{{ list.items.length }}</span>
        </div>
        <!-- One segment per item: no inline width styles needed -->
        <div
          class="mt-2 flex h-2 gap-1"
          role="progressbar"
          :aria-valuenow="packedCount"
          aria-valuemin="0"
          :aria-valuemax="list.items.length"
          aria-label="Items packed"
        >
          <span
            v-for="n in list.items.length"
            :key="n"
            class="flex-1 rounded-full transition-colors"
            :class="n <= packedCount ? 'bg-accent' : 'bg-line'"
          />
        </div>
      </section>

      <section v-for="cat in categories" :key="cat" class="mt-6" :aria-labelledby="`cat-${cat}`">
        <h2 :id="`cat-${cat}`" class="text-sm font-semibold uppercase tracking-wide text-ink-2">{{ cat }}</h2>
        <ul class="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface">
          <li v-for="item in list.items.filter((i) => i.category === cat)" :key="item.id" class="flex items-center gap-3 px-4 py-3">
            <input :id="`item-${item.id}`" v-model="item.packed" type="checkbox" class="size-5 accent-accent" />
            <label :for="`item-${item.id}`" class="flex-1" :class="item.packed ? 'text-ink-2 line-through' : ''">{{ item.name }}</label>
            <button
              class="rounded-full px-2 text-sm text-ink-2 hover:text-ink"
              :aria-label="`Remove ${item.name}`"
              @click="runTool('removeItem', { name: item.name })"
            >
              ✕
            </button>
          </li>
        </ul>
      </section>

      <form class="mt-6 flex gap-2" @submit.prevent="addManual">
        <label for="new-item" class="sr-only">Add an item</label>
        <input
          id="new-item"
          v-model="newItem"
          placeholder="Add an item"
          class="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2 outline-none focus:border-accent"
        />
        <button class="rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper">Add</button>
      </form>
    </main>

    <!-- Voice bar: excluded from the page tools so the assistant doesn't read itself -->
    <div
      data-vox-ignore
      role="region"
      aria-label="Voice assistant"
      class="fixed inset-x-0 bottom-0 z-40 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-4"
    >
      <div class="mx-auto max-w-2xl overflow-hidden rounded-3xl border-2 border-accent bg-surface shadow-2xl shadow-black/10">
        <div id="vox-panel" class="max-h-[18vh] overflow-y-auto border-b sm:max-h-[30vh] border-line px-4 py-3 text-sm">
          <div class="mb-1 flex justify-between text-xs text-ink-2">
            <span>What the AI did</span>
            <span>Cost {{ formatUsd(usage.costUsd) }} · {{ usage.turns }} turns</span>
          </div>
          <p v-if="activity.length === 0 && conversationHistory.length === 0" class="text-ink-2">
            Tool calls and the conversation show up here.
          </p>
          <ul class="space-y-1">
            <li v-for="a in activity" :key="a.id" class="text-xs">
              <code class="font-mono" :class="a.ok ? 'text-accent' : 'text-red-500'">{{ a.tool }}</code>
              <span class="text-ink-2"> · {{ a.message }}</span>
            </li>
          </ul>
          <p v-if="conversationHistory.length" class="mt-2 text-xs">
            <span class="font-semibold text-accent">Vox</span>
            {{ [...conversationHistory].reverse().find((m) => m.role === "assistant")?.content ?? "…" }}
          </p>
        </div>
        <div class="flex items-center gap-3 p-2 sm:p-3">
          <button
            class="grid size-12 shrink-0 place-items-center rounded-full text-accent-ink transition-colors sm:size-14"
            :class="isConnected ? 'bg-accent' : 'bg-ink'"
            :aria-pressed="isConnected"
            :aria-label="isConnected ? 'Stop voice' : 'Start voice'"
            @click="toggle"
          >
            <svg viewBox="0 0 24 24" class="size-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <rect x="9" y="2" width="6" height="12" rx="3" />
              <path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
            </svg>
          </button>
          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-medium" role="status">{{ status }}</div>
            <div class="truncate text-xs text-ink-2">{{ streamingTranscript || "Voice + page tools, wired in ~20 lines of Vue" }}</div>
          </div>
        </div>
        <form class="flex gap-2 px-3 pb-3" @submit.prevent="send">
          <label for="vox-text" class="sr-only">Type a request</label>
          <input
            id="vox-text"
            v-model="draft"
            :disabled="!isConnected"
            placeholder="Or type a request…"
            class="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2 text-sm outline-none focus:border-accent disabled:opacity-50"
          />
          <button class="rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper disabled:opacity-50" :disabled="!isConnected">Send</button>
        </form>
      </div>
    </div>
  </div>
</template>
