import { NextRequest } from "next/server";

/**
 * Session cost telemetry. The browser posts the session's token totals when a
 * voice session ends; we write one structured log line per session so costs
 * can be read from the Vercel logs (filter on "vox.session").
 *
 * The numbers come from the client, so they are an estimate, not a bill: the
 * OpenAI usage dashboard for this project's key is the source of truth.
 */

const TOKEN_KEYS = [
  "textIn", "textInCached", "audioIn", "audioInCached",
  "textOut", "audioOut", "transcribeIn", "transcribeOut",
] as const;

const n = (v: unknown, max = 1e8) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, max) : 0;

function sameOrigin(req: NextRequest) {
  if (req.headers.get("sec-fetch-site") === "same-origin") return true;
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  try {
    return !!origin && !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const raw = await req.text();
  if (raw.length > 20_000) return new Response(null, { status: 413 });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }

  const tokensIn = (body.tokens ?? {}) as Record<string, unknown>;
  const tokens = Object.fromEntries(TOKEN_KEYS.map((k) => [k, n(tokensIn[k])]));
  const turns = Array.isArray(body.turns)
    ? body.turns.slice(0, 50).map((t: Record<string, unknown>) => ({
        responses: n(t?.responses, 100),
        costUsd: Number(n(t?.costUsd, 100).toFixed(6)),
      }))
    : [];

  console.log(
    JSON.stringify({
      evt: "vox.session",
      model: typeof body.model === "string" ? body.model.slice(0, 60) : null,
      priced: body.priced === true,
      durationS: Math.round(n(body.durationMs, 86_400_000) / 1000),
      turns: n(body.turns_count, 10_000),
      responses: n(body.responses, 10_000),
      costUsd: Number(n(body.costUsd, 1000).toFixed(6)),
      tokens,
      perTurn: turns,
      mode: typeof body.mode === "string" ? body.mode.slice(0, 30) : null,
    })
  );
  return new Response(null, { status: 204 });
}
