<script lang="ts">
  import {
    useRealtimeVoice,
    runA11yTool,
    formatUsd,
    A11Y_TOOLS,
    A11Y_INSTRUCTIONS,
    type ToolResult,
  } from "@vox-reactor/svelte";
  import { board, COLUMNS, runTool, tools, instructions, type Column } from "./board.svelte";

  interface Activity {
    id: number;
    tool: string;
    ok: boolean;
    message: string;
  }
  let activity = $state<Activity[]>([]);
  let activityId = 0;

  const voice = useRealtimeVoice(
    {
      onToolCall: async (name, args): Promise<ToolResult> => {
        // Generic page tools first (describePage, findElements…), then this app's tools.
        const result = (await runA11yTool(name, args)) ?? (await runTool(name, args));
        activity = [{ id: ++activityId, tool: name, ok: result.success, message: result.message }, ...activity].slice(0, 20);
        return result;
      },
    },
    {
      adapter: {
        getRealtimeToken: async (provider) => {
          const res = await fetch("/api/realtime-token", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ provider }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Couldn't start voice");
          return data;
        },
      },
      tools: [...tools, ...A11Y_TOOLS],
      systemInstructions: `${instructions}\n\n${A11Y_INSTRUCTIONS}`,
      defaultProvider: "openai",
      autoFallback: false,
    }
  );

  // `$voice` is the live session state: voice is a Svelte store.
  const status = $derived(
    $voice.connectionState === "connecting"
      ? "Connecting…"
      : $voice.error
        ? $voice.error
        : !$voice.isConnected
          ? "Tap the mic to talk"
          : $voice.userIsSpeaking
            ? "Listening…"
            : $voice.isSpeaking
              ? "Speaking…"
              : "Listening. Try “I started the announcement”."
  );
  const lastReply = $derived(
    [...$voice.conversationHistory].reverse().find((m) => m.role === "assistant")?.content
  );

  const toggle = () => ($voice.isConnected ? voice.disconnect() : voice.connect());

  let draft = $state("");
  function send(e: SubmitEvent) {
    e.preventDefault();
    if (!draft.trim() || !$voice.isConnected) return;
    voice.sendTextMessage(draft);
    draft = "";
  }

  // Same cost guard as the other demos: sessions end after 5 minutes,
  // and their token totals go to the server-side cost log.
  // A primitive $derived only changes when the value does, so this effect
  // runs on connect/disconnect, not on every state update.
  const connected = $derived($voice.isConnected);
  let reported = true;
  $effect(() => {
    if (!connected) return;
    reported = false;
    const cap = setTimeout(() => voice.disconnect(), 5 * 60_000);
    return () => {
      clearTimeout(cap);
      reportUsage();
    };
  });
  function reportUsage() {
    if (reported) return;
    reported = true;
    const u = voice.get().usage;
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
      mode: "svelte",
    });
    navigator.sendBeacon?.("/api/usage", new Blob([payload], { type: "application/json" }));
  }

  let newCard = $state("");
  function addManual(e: SubmitEvent) {
    e.preventDefault();
    if (newCard.trim()) runTool("addCard", { title: newCard.trim() });
    newCard = "";
  }
  const move = (title: string, column: Column) => runTool("moveCard", { title, column });
</script>

<svelte:window onpagehide={reportUsage} />

<div class="mx-auto max-w-4xl px-4 pb-72 pt-6 sm:px-6">
  <header class="flex items-center justify-between gap-3">
    <a href="/" class="flex items-center gap-2 whitespace-nowrap font-semibold">
      <span class="grid size-8 place-items-center rounded-full bg-accent text-sm font-bold text-accent-ink">S</span>
      Vox Reactor
      <span class="rounded-full border border-line px-2 py-0.5 text-xs font-medium text-ink-2">Svelte</span>
    </a>
    <nav class="flex gap-4 text-sm text-ink-2">
      <a href="/vue" class="hidden hover:text-ink sm:inline">Vue</a>
      <a href="/element" class="hidden hover:text-ink sm:inline">Web component</a>
      <a href="/docs" class="hover:text-ink">Docs</a>
    </nav>
  </header>

  <main id="content" class="mt-8">
    <p class="text-sm text-ink-2">@vox-reactor/svelte · the same engine as the React and Vue demos</p>
    <h1 class="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">{board.name}</h1>
    <p class="mt-2 max-w-2xl text-ink-2">
      A task board in Svelte 5: one <code class="font-mono text-sm">$state</code> object and five tools.
      Add cards, move them along, or ask what's still in progress.
    </p>

    <div class="mt-6 grid gap-4 sm:grid-cols-3">
      {#each COLUMNS as col, i (col)}
        <section aria-labelledby="col-{i}" class="rounded-2xl border border-line bg-surface p-3">
          <h2 id="col-{i}" class="flex items-baseline justify-between px-1 text-sm font-semibold uppercase tracking-wide text-ink-2">
            {col}
            <span class="font-mono text-xs">{board.cards.filter((c) => c.column === col).length}</span>
          </h2>
          <ul class="mt-2 space-y-2">
            {#each board.cards.filter((c) => c.column === col) as c (c.id)}
              <li class="rounded-xl border border-line bg-paper px-3 py-2">
                <p class={col === "Done" ? "text-ink-2 line-through" : ""}>{c.title}</p>
                <div class="mt-1 flex flex-wrap gap-1">
                  {#each COLUMNS.filter((x) => x !== col) as target (target)}
                    <button
                      class="rounded-full border border-line px-2 py-0.5 text-xs text-ink-2 hover:border-accent hover:text-ink"
                      aria-label="Move {c.title} to {target}"
                      onclick={() => move(c.title, target)}
                    >
                      → {target}
                    </button>
                  {/each}
                  <button
                    class="ml-auto rounded-full px-2 text-xs text-ink-2 hover:text-ink"
                    aria-label="Delete {c.title}"
                    onclick={() => runTool("removeCard", { title: c.title })}
                  >
                    ✕
                  </button>
                </div>
              </li>
            {:else}
              <li class="px-1 py-2 text-sm text-ink-2">Nothing here</li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>

    <form class="mt-6 flex max-w-xl gap-2" onsubmit={addManual}>
      <label for="new-card" class="sr-only">Add a card</label>
      <input
        id="new-card"
        bind:value={newCard}
        placeholder="Add a card"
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
      <div id="vox-panel" class="max-h-[18vh] overflow-y-auto border-b border-line px-4 py-3 text-sm sm:max-h-[30vh]">
        <div class="mb-1 flex justify-between text-xs text-ink-2">
          <span>What the AI did</span>
          <span>Cost {formatUsd($voice.usage.costUsd)} · {$voice.usage.turns} turns</span>
        </div>
        {#if activity.length === 0 && $voice.conversationHistory.length === 0}
          <p class="text-ink-2">Tool calls and the conversation show up here.</p>
        {/if}
        <ul class="space-y-1">
          {#each activity as a (a.id)}
            <li class="text-xs">
              <code class="font-mono {a.ok ? 'text-accent' : 'text-red-500'}">{a.tool}</code>
              <span class="text-ink-2"> · {a.message}</span>
            </li>
          {/each}
        </ul>
        {#if $voice.conversationHistory.length}
          <p class="mt-2 text-xs"><span class="font-semibold text-accent">Vox</span> {lastReply ?? "…"}</p>
        {/if}
      </div>
      <div class="flex items-center gap-3 p-2 sm:p-3">
        <button
          class="grid size-12 shrink-0 place-items-center rounded-full text-accent-ink transition-colors sm:size-14 {$voice.isConnected ? 'bg-accent' : 'bg-ink'}"
          aria-pressed={$voice.isConnected}
          aria-label={$voice.isConnected ? "Stop voice" : "Start voice"}
          onclick={toggle}
        >
          <svg viewBox="0 0 24 24" class="size-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <rect x="9" y="2" width="6" height="12" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0M12 17v5" />
          </svg>
        </button>
        <div class="min-w-0 flex-1">
          <div class="truncate text-sm font-medium" role="status">{status}</div>
          <div class="truncate text-xs text-ink-2">{$voice.streamingTranscript || "Voice + page tools, one Svelte store"}</div>
        </div>
      </div>
      <form class="flex gap-2 px-3 pb-3" onsubmit={send}>
        <label for="vox-text" class="sr-only">Type a request</label>
        <input
          id="vox-text"
          bind:value={draft}
          disabled={!$voice.isConnected}
          placeholder="Or type a request…"
          class="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2 text-sm outline-none focus:border-accent disabled:opacity-50"
        />
        <button class="rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper disabled:opacity-50" disabled={!$voice.isConnected}>Send</button>
      </form>
    </div>
  </div>
</div>
