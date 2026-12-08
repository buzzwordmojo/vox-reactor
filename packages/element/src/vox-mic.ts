// ═══════════════════════════════════════════════════════════
// <vox-mic> — a drop-in voice assistant for any page.
//
//   <script src="vox-mic.js"></script>
//   <vox-mic token-endpoint="/api/realtime-token"></vox-mic>
//
// With no app code at all it can read and operate the page through its
// accessibility tree (headings, links, buttons, form fields). Give it
// `tools` + `onToolCall` to add your own actions.
// ═══════════════════════════════════════════════════════════

import {
  A11Y_INSTRUCTIONS,
  A11Y_TOOLS,
  A11Y_TOOL_NAMES,
  IGNORE_ATTR,
  VoxSession,
  formatUsd,
  runA11yTool,
  type ToolDefinition,
  type ToolResult,
  type UsageSnapshot,
  type VoiceProviderName,
  type VoxReactorConfig,
  type VoxSessionState,
} from "@vox-reactor/core";

export type ToolCallHandler = (name: string, args: Record<string, unknown>) => Promise<ToolResult>;

export interface VoxToolEventDetail {
  name: string;
  args: Record<string, unknown>;
  result: ToolResult;
}

const STYLES = `
:host {
  --vox-accent: #ff5a1f;
  --vox-accent-ink: #ffffff;
  --vox-surface: #ffffff;
  --vox-ink: #1b1a17;
  --vox-ink-2: #5d5a53;
  --vox-line: #e4ded3;
  --vox-radius: 22px;
  --vox-font: system-ui, -apple-system, "Segoe UI", sans-serif;
  position: fixed;
  right: max(12px, env(safe-area-inset-right));
  bottom: max(12px, env(safe-area-inset-bottom));
  z-index: 2147483000;
  font-family: var(--vox-font);
  color: var(--vox-ink);
  color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  :host {
    --vox-surface: #1c1b19;
    --vox-ink: #f1ede6;
    --vox-ink-2: #a39e94;
    --vox-line: #34312c;
  }
}
:host([inline]) { position: static; display: block; }
:host([hidden]) { display: none; }
* { box-sizing: border-box; }
.card {
  display: flex; flex-direction: column; gap: 8px;
  width: min(360px, calc(100vw - 24px));
  padding: 10px;
  background: var(--vox-surface);
  border: 2px solid var(--vox-accent);
  border-radius: var(--vox-radius);
  box-shadow: 0 12px 40px rgb(0 0 0 / 0.14);
}
:host(:not([open])) .card { width: auto; }
.row { display: flex; align-items: center; gap: 10px; min-width: 0; }
.mic {
  flex: none; display: grid; place-items: center;
  width: 48px; height: 48px; border: 0; border-radius: 999px;
  background: var(--vox-ink); color: var(--vox-surface); cursor: pointer;
  transition: background-color 0.15s, transform 0.15s;
}
.mic[aria-pressed="true"] { background: var(--vox-accent); color: var(--vox-accent-ink); }
.mic[data-speaking] { transform: scale(1.06); }
.mic:focus-visible, input:focus-visible, .send:focus-visible { outline: 2px solid var(--vox-accent); outline-offset: 2px; }
.mic svg { width: 22px; height: 22px; }
.text { min-width: 0; flex: 1; }
:host(:not([open])) .text { padding-right: 10px; }
:host(:not([open])) .caption { display: none; }
.status { font-size: 14px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.caption { font-size: 12px; color: var(--vox-ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.reply {
  margin: 0; padding: 8px 10px; font-size: 13px; line-height: 1.4;
  max-height: 22vh; overflow-y: auto;
  border-top: 1px solid var(--vox-line);
}
.reply:empty { display: none; }
.meta { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--vox-ink-2); padding: 0 4px; }
form { display: flex; gap: 6px; }
input {
  min-width: 0; flex: 1; font: inherit; font-size: 14px; color: inherit;
  padding: 8px 12px; border: 1px solid var(--vox-line); border-radius: 999px; background: transparent;
}
.send {
  font: inherit; font-size: 13px; font-weight: 600; padding: 8px 14px; border: 0; border-radius: 999px;
  background: var(--vox-ink); color: var(--vox-surface); cursor: pointer;
}
input:disabled, .send:disabled { opacity: 0.5; cursor: default; }
:host(:not([open])) .reply, :host(:not([open])) .meta, :host(:not([open])) form { display: none; }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
`;

const MIC_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/></svg>`;

const TEMPLATE = `
<div class="card" part="card">
  <div class="row">
    <button class="mic" part="mic" type="button" aria-pressed="false" aria-label="Start voice assistant">${MIC_SVG}</button>
    <div class="text">
      <div class="status" part="status" role="status"></div>
      <div class="caption" part="caption"></div>
    </div>
  </div>
  <p class="reply" part="reply"></p>
  <div class="meta" part="meta"><span class="activity"></span><span class="cost"></span></div>
  <form part="form">
    <label class="sr" for="vox-mic-text">Type a request</label>
    <input id="vox-mic-text" autocomplete="off" placeholder="Or type a request…" disabled />
    <button class="send" type="submit" disabled>Send</button>
  </form>
</div>`;

// Lets the module be imported during SSR without a DOM.
const Base: typeof HTMLElement =
  typeof HTMLElement === "undefined" ? (class {} as unknown as typeof HTMLElement) : HTMLElement;

export class VoxMicElement extends Base {
  static observedAttributes = ["label"];

  /** Your own tools, added to the built-in page tools */
  tools: ToolDefinition[] = [];
  /** Handler for your own tools. Page tools are handled for you. */
  onToolCall?: ToolCallHandler;
  /** Advanced: override any part of the session config (adapter, provider…) */
  config: Partial<VoxReactorConfig> = {};

  private _session: VoxSession | null = null;
  private root!: ShadowRoot;
  private els!: {
    mic: HTMLButtonElement;
    status: HTMLElement;
    caption: HTMLElement;
    reply: HTMLElement;
    activity: HTMLElement;
    cost: HTMLElement;
    input: HTMLInputElement;
    send: HTMLButtonElement;
    form: HTMLFormElement;
  };
  private cap?: ReturnType<typeof setTimeout>;
  private lastTool = "";
  private reported = true;
  private wasConnected = false;
  private greeted = false;
  private onPageHide = () => this.reportUsage();

  constructor() {
    super();
    this.root = this.attachShadow({ mode: "open" });
    this.root.innerHTML = `<style>${STYLES}</style>${TEMPLATE}`;
    const q = <T extends Element>(s: string) => this.root.querySelector(s) as T;
    this.els = {
      mic: q(".mic"),
      status: q(".status"),
      caption: q(".caption"),
      reply: q(".reply"),
      activity: q(".activity"),
      cost: q(".cost"),
      input: q("input"),
      send: q(".send"),
      form: q("form"),
    };
    this.els.mic.addEventListener("click", () => this.toggle());
    this.els.form.addEventListener("submit", (e) => {
      e.preventDefault();
      this.sendText(this.els.input.value);
      this.els.input.value = "";
    });
  }

  connectedCallback() {
    // Keep the page tools from reading the assistant itself.
    this.setAttribute(IGNORE_ATTR, "");
    window.addEventListener("pagehide", this.onPageHide);
    this.render(this.session.getState());
  }

  disconnectedCallback() {
    window.removeEventListener("pagehide", this.onPageHide);
    this._session?.disconnect();
  }

  attributeChangedCallback() {
    if (this.els) this.render(this.session.getState());
  }

  // ─── Public API ─────────────────────────────────────────────

  /** The underlying framework-neutral session (created on first use) */
  get session(): VoxSession {
    if (!this._session) {
      this._session = new VoxSession(this.buildConfig(), {
        onToolCall: (name, args) => this.handleTool(name, args),
        onUsage: (usage) => this.emit<UsageSnapshot>("vox-usage", usage),
      });
      this._session.subscribe((s) => this.onState(s));
    }
    return this._session;
  }

  get state(): VoxSessionState {
    return this.session.getState();
  }

  async connect(): Promise<void> {
    // Pick up any attribute/property changes made since the last session.
    this.session.setConfig(this.buildConfig());
    this.greeted = false;
    await this.session.connect();
  }

  disconnect(): void {
    this.session.disconnect();
  }

  toggle(): void {
    if (this.state.isConnected) this.disconnect();
    else void this.connect();
  }

  sendText(text: string): void {
    if (!text.trim() || !this.state.isConnected) return;
    this.session.sendTextMessage(text);
  }

  // ─── Internals ──────────────────────────────────────────────

  private get pageTools(): boolean {
    return this.getAttribute("page-tools") !== "off";
  }

  private buildConfig(): VoxReactorConfig {
    const endpoint = this.getAttribute("token-endpoint") || "/api/realtime-token";
    const own = this.getAttribute("instructions") || "";
    const base =
      "You are a friendly voice assistant on this web page. Keep replies short: one or two sentences.";
    const instructions = [base, own, this.pageTools ? A11Y_INSTRUCTIONS : ""].filter(Boolean).join("\n\n");
    return {
      adapter: {
        getRealtimeToken: async (provider: VoiceProviderName) => {
          const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ provider }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Couldn't start voice");
          return data;
        },
      },
      tools: [...this.tools, ...(this.pageTools ? A11Y_TOOLS : [])],
      systemInstructions: instructions,
      defaultProvider: "openai",
      autoFallback: false,
      voice: this.getAttribute("voice") || undefined,
      ...this.config,
    };
  }

  private async handleTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
    let result: ToolResult;
    if (this.pageTools && A11Y_TOOL_NAMES.has(name)) {
      result = (await runA11yTool(name, args)) ?? { success: false, message: `Unknown tool ${name}` };
    } else if (this.onToolCall) {
      result = await this.onToolCall(name, args);
    } else {
      result = { success: false, message: `No handler for tool: ${name}` };
    }
    this.lastTool = `${name} · ${result.message}`;
    this.emit<VoxToolEventDetail>("vox-tool", { name, args, result });
    this.render(this.state);
    return result;
  }

  private onState(s: VoxSessionState) {
    if (s.isConnected && !this.wasConnected) {
      this.reported = false;
      clearTimeout(this.cap);
      const minutes = Number(this.getAttribute("max-minutes") || 5);
      if (minutes > 0) this.cap = setTimeout(() => this.disconnect(), minutes * 60_000);
      const greeting = this.getAttribute("greeting");
      if (greeting && !this.greeted) {
        this.greeted = true;
        this.session.sendProactivePrompt(`[System: Greet the user in one short sentence. ${greeting}]`);
      }
    }
    if (!s.isConnected && this.wasConnected) {
      clearTimeout(this.cap);
      this.reportUsage();
    }
    this.wasConnected = s.isConnected;
    this.emit<VoxSessionState>("vox-state", s);
    if (s.error) this.emit<string>("vox-error", s.error);
    this.render(s);
  }

  private render(s: VoxSessionState) {
    const { mic, status, caption, reply, activity, cost, input, send } = this.els;
    const label = this.getAttribute("label") || "Ask the page";
    const open = s.isConnected || s.connectionState === "connecting" || !!s.error;
    this.toggleAttribute("open", open || this.hasAttribute("inline"));

    mic.setAttribute("aria-pressed", String(s.isConnected));
    mic.setAttribute("aria-label", s.isConnected ? "Stop voice assistant" : `Start voice assistant: ${label}`);
    mic.toggleAttribute("data-speaking", s.isSpeaking);

    status.textContent =
      s.connectionState === "connecting"
        ? "Connecting…"
        : s.error
          ? s.error
          : !s.isConnected
            ? label
            : s.userIsSpeaking
              ? "Listening…"
              : s.isSpeaking
                ? "Speaking…"
                : "Listening";
    const last = [...s.conversationHistory].reverse().find((m) => m.role === "assistant");
    // Live words while someone is talking; once the reply is final it shows below instead.
    const live = s.streamingTranscript && s.streamingTranscript !== last?.content ? s.streamingTranscript : "";
    caption.textContent = live || (s.isConnected ? "Talk, or type below" : "");

    reply.textContent = last?.content ?? "";
    activity.textContent = this.lastTool;
    cost.textContent = s.usage.responses ? `${formatUsd(s.usage.costUsd)} · ${s.usage.turns} turns` : "";

    input.disabled = !s.isConnected;
    send.disabled = !s.isConnected;
  }

  private emit<T>(type: string, detail: T) {
    this.dispatchEvent(new CustomEvent<T>(type, { detail, bubbles: true, composed: true }));
  }

  /** Optional: POST the session's totals to `usage-endpoint` for server-side cost logs. */
  private reportUsage() {
    const endpoint = this.getAttribute("usage-endpoint");
    if (this.reported || !endpoint) return;
    this.reported = true;
    const u = this._session?.getState().usage;
    if (!u || u.responses === 0) return;
    const payload = JSON.stringify({
      model: u.model,
      priced: u.priced,
      durationMs: Date.now() - u.startedAt,
      turns_count: u.turns,
      responses: u.responses,
      costUsd: u.costUsd,
      tokens: u.tokens,
      turns: u.recentTurns.map((t) => ({ responses: t.responses, costUsd: t.costUsd })),
      mode: this.getAttribute("usage-mode") || "element",
    });
    navigator.sendBeacon?.(endpoint, new Blob([payload], { type: "application/json" }));
  }
}

/** Register the element (safe to call more than once). */
export function defineVoxMic(tag = "vox-mic"): void {
  if (typeof customElements !== "undefined" && !customElements.get(tag)) {
    customElements.define(tag, VoxMicElement);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "vox-mic": VoxMicElement;
  }
}
