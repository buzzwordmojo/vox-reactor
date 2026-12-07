// ═══════════════════════════════════════════════════════════
// Usage & cost metering
// Realtime APIs report exact token counts on every response.done (and on
// each input transcription). We add them up and price them, so an app can
// show "this turn cost $0.004" and log what a session really spent.
// ═══════════════════════════════════════════════════════════

/** Token counts, split the way they are billed. */
export interface TokenCounts {
  textIn: number;
  textInCached: number;
  audioIn: number;
  audioInCached: number;
  textOut: number;
  audioOut: number;
  /** Input-audio transcription (billed separately, by its own model) */
  transcribeIn: number;
  transcribeOut: number;
}

/** USD per 1M tokens. */
export interface ModelPricing {
  textIn: number;
  textInCached: number;
  audioIn: number;
  audioInCached: number;
  textOut: number;
  audioOut: number;
}

export interface TranscriptionPricing {
  audioIn: number;
  textOut: number;
}

/**
 * Published list prices (USD per 1M tokens), checked 2026-12-07.
 * Prices change: pass your own `pricing` to override, and treat the
 * provider's billing dashboard as the source of truth.
 */
export const REALTIME_PRICING: Record<string, ModelPricing> = {
  "gpt-realtime-mini": { textIn: 0.6, textInCached: 0.06, audioIn: 10, audioInCached: 0.3, textOut: 2.4, audioOut: 20 },
  "gpt-realtime-2.1-mini": { textIn: 0.6, textInCached: 0.06, audioIn: 10, audioInCached: 0.3, textOut: 2.4, audioOut: 20 },
  "gpt-realtime": { textIn: 4, textInCached: 0.4, audioIn: 32, audioInCached: 0.4, textOut: 16, audioOut: 64 },
};

export const TRANSCRIPTION_PRICING: Record<string, TranscriptionPricing> = {
  "gpt-4o-mini-transcribe": { audioIn: 1.25, textOut: 5 },
  "gpt-4o-transcribe": { audioIn: 2.5, textOut: 10 },
};

export function emptyCounts(): TokenCounts {
  return { textIn: 0, textInCached: 0, audioIn: 0, audioInCached: 0, textOut: 0, audioOut: 0, transcribeIn: 0, transcribeOut: 0 };
}

export function addCounts(a: TokenCounts, b: Partial<TokenCounts>): TokenCounts {
  const out = { ...a };
  for (const k of Object.keys(out) as (keyof TokenCounts)[]) out[k] += b[k] ?? 0;
  return out;
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});

/**
 * Parse `response.usage` from a response.done event.
 * Cached tokens are reported inside the input totals, so they are moved
 * out of the uncached buckets here to avoid billing them twice.
 */
export function parseResponseUsage(usage: unknown): Partial<TokenCounts> | null {
  const u = obj(usage);
  if (!("input_tokens" in u) && !("output_tokens" in u)) return null;
  const inD = obj(u.input_token_details);
  const outD = obj(u.output_token_details);
  const cachedD = obj(inD.cached_tokens_details);

  const textInAll = num(inD.text_tokens);
  const audioInAll = num(inD.audio_tokens);
  let textCached = num(cachedD.text_tokens);
  let audioCached = num(cachedD.audio_tokens);
  // Older payloads give only a cached total: attribute it to text first.
  if (!("cached_tokens_details" in inD) && num(inD.cached_tokens) > 0) {
    textCached = Math.min(num(inD.cached_tokens), textInAll);
    audioCached = Math.min(num(inD.cached_tokens) - textCached, audioInAll);
  }
  // No breakdown at all: treat everything as text (cheapest guess, flagged by the caller's dashboard).
  const hasBreakdown = "text_tokens" in inD || "audio_tokens" in inD;

  return {
    textIn: hasBreakdown ? Math.max(0, textInAll - textCached) : num(u.input_tokens),
    textInCached: textCached,
    audioIn: Math.max(0, audioInAll - audioCached),
    audioInCached: audioCached,
    textOut: "text_tokens" in outD ? num(outD.text_tokens) : num(u.output_tokens) - num(outD.audio_tokens),
    audioOut: num(outD.audio_tokens),
  };
}

/** Parse `usage` from conversation.item.input_audio_transcription.completed. */
export function parseTranscriptionUsage(usage: unknown): Partial<TokenCounts> | null {
  const u = obj(usage);
  if (u.type === "tokens" || "input_tokens" in u) {
    return { transcribeIn: num(u.input_tokens), transcribeOut: num(u.output_tokens) };
  }
  if (u.type === "duration") {
    // Duration-billed models: ~10 audio tokens/second is close enough for an estimate.
    return { transcribeIn: Math.round(num(u.seconds) * 10) };
  }
  return null;
}

/** USD cost of a set of counts. */
export function priceCounts(
  c: TokenCounts,
  model: ModelPricing,
  transcription?: TranscriptionPricing
): number {
  const m = 1_000_000;
  return (
    (c.textIn * model.textIn +
      c.textInCached * model.textInCached +
      c.audioIn * model.audioIn +
      c.audioInCached * model.audioInCached +
      c.textOut * model.textOut +
      c.audioOut * model.audioOut +
      c.transcribeIn * (transcription?.audioIn ?? 0) +
      c.transcribeOut * (transcription?.textOut ?? 0)) /
    m
  );
}

/** Look up pricing by model id, tolerating dated snapshots ("gpt-realtime-mini-2025-12-15"). */
export function lookupPricing<T>(table: Record<string, T>, model: string | undefined): T | undefined {
  if (!model) return undefined;
  if (table[model]) return table[model];
  const key = Object.keys(table)
    .sort((a, b) => b.length - a.length)
    .find((k) => model.startsWith(k));
  return key ? table[key] : undefined;
}

/** One user turn: everything from the user starting to speak until the next time they do. */
export interface TurnUsage {
  index: number;
  startedAt: number;
  /** Responses the model produced in this turn (tool calls add extra ones) */
  responses: number;
  tokens: TokenCounts;
  costUsd: number;
}

export interface UsageSnapshot {
  model?: string;
  /** False if the model has no known price; costs are then 0 */
  priced: boolean;
  startedAt: number;
  responses: number;
  turns: number;
  tokens: TokenCounts;
  costUsd: number;
  /** Most recent turns, newest last (capped) */
  recentTurns: TurnUsage[];
}

export interface UsageMeterOptions {
  pricing?: ModelPricing;
  transcriptionPricing?: TranscriptionPricing;
  transcriptionModel?: string;
  /** How many recent turns to keep. Default 20. */
  keepTurns?: number;
}

/**
 * Accumulates usage events into session and per-turn totals.
 * Framework-neutral: call the record* methods from your event handler and
 * read `snapshot()` (or subscribe) to display it.
 */
export class UsageMeter {
  private model?: string;
  private startedAt = Date.now();
  private responses = 0;
  private tokens = emptyCounts();
  private turns: TurnUsage[] = [];
  private turnCount = 0;
  private listeners = new Set<(s: UsageSnapshot) => void>();

  constructor(private opts: UsageMeterOptions = {}) {}

  private get pricing() {
    return this.opts.pricing ?? lookupPricing(REALTIME_PRICING, this.model);
  }
  private get transcription() {
    return (
      this.opts.transcriptionPricing ??
      lookupPricing(TRANSCRIPTION_PRICING, this.opts.transcriptionModel ?? "gpt-4o-mini-transcribe")
    );
  }
  private cost(c: TokenCounts) {
    const p = this.pricing;
    return p ? priceCounts(c, p, this.transcription) : 0;
  }

  setModel(model: string | undefined) {
    if (model) this.model = model;
    this.emit();
  }

  /** Mark the start of a new user turn (call on speech start or a typed message). */
  startTurn() {
    this.turnCount += 1;
    this.turns.push({ index: this.turnCount, startedAt: Date.now(), responses: 0, tokens: emptyCounts(), costUsd: 0 });
    const keep = this.opts.keepTurns ?? 20;
    if (this.turns.length > keep) this.turns.splice(0, this.turns.length - keep);
  }

  private add(delta: Partial<TokenCounts>, isResponse: boolean) {
    this.tokens = addCounts(this.tokens, delta);
    if (isResponse) this.responses += 1;
    // Responses before any user speech (a welcome greeting) count as turn 0.
    if (this.turns.length === 0) {
      this.turns.push({ index: 0, startedAt: Date.now(), responses: 0, tokens: emptyCounts(), costUsd: 0 });
    }
    const turn = this.turns[this.turns.length - 1]!;
    turn.tokens = addCounts(turn.tokens, delta);
    if (isResponse) turn.responses += 1;
    turn.costUsd = this.cost(turn.tokens);
    this.emit();
  }

  recordResponseUsage(usage: unknown) {
    const d = parseResponseUsage(usage);
    if (d) this.add(d, true);
  }

  recordTranscriptionUsage(usage: unknown) {
    const d = parseTranscriptionUsage(usage);
    if (d) this.add(d, false);
  }

  reset() {
    this.startedAt = Date.now();
    this.responses = 0;
    this.tokens = emptyCounts();
    this.turns = [];
    this.turnCount = 0;
    this.emit();
  }

  snapshot(): UsageSnapshot {
    return {
      model: this.model,
      priced: !!this.pricing,
      startedAt: this.startedAt,
      responses: this.responses,
      turns: this.turnCount,
      tokens: { ...this.tokens },
      costUsd: this.cost(this.tokens),
      recentTurns: this.turns.map((t) => ({ ...t, tokens: { ...t.tokens } })),
    };
  }

  subscribe(fn: (s: UsageSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const s = this.snapshot();
    for (const fn of this.listeners) fn(s);
  }
}

/** "$0.0042" for small amounts, "$1.23" otherwise. */
export function formatUsd(usd: number): string {
  if (usd === 0) return "$0.00";
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}
