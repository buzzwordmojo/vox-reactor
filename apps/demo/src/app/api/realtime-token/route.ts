import { NextRequest, NextResponse } from "next/server";

/**
 * Mint an ephemeral OpenAI Realtime token for the browser.
 *
 * This is a PUBLIC demo, so every request here can cost money. Guards, in order:
 *   1. Same-origin only — other sites can't borrow this endpoint.
 *   2. Per-IP rate limit — best effort (in-memory, per serverless instance).
 *   3. Per-instance hourly ceiling — a blunt circuit breaker.
 *   4. The token expires 60s after minting, so it can't be hoarded.
 * The real backstop is a dedicated OpenAI project key with a hard budget cap:
 * none of the above survives a determined abuser, the budget does.
 *
 * xAI is deliberately not served: the xAI provider needs the raw API key in the
 * browser, which a public page must never hand out.
 */

const MODEL = process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-mini";
const VOICE = process.env.OPENAI_REALTIME_VOICE ?? "marin";

const PER_IP_LIMIT = Number(process.env.TOKEN_PER_IP_LIMIT ?? 6);
const PER_IP_WINDOW_MS = 10 * 60_000;
const HOURLY_CEILING = Number(process.env.TOKEN_HOURLY_CEILING ?? 120);

const hitsByIp = new Map<string, number[]>();
let hourWindowStart = Date.now();
let hourCount = 0;

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip") ??
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** Returns seconds to wait, or 0 if the request may proceed. */
function rateLimit(ip: string): number {
  const now = Date.now();

  if (now - hourWindowStart > 60 * 60_000) {
    hourWindowStart = now;
    hourCount = 0;
  }
  if (hourCount >= HOURLY_CEILING) {
    return Math.ceil((hourWindowStart + 60 * 60_000 - now) / 1000);
  }

  const recent = (hitsByIp.get(ip) ?? []).filter(
    (t) => now - t < PER_IP_WINDOW_MS
  );
  if (recent.length >= PER_IP_LIMIT) {
    return Math.ceil((recent[0] + PER_IP_WINDOW_MS - now) / 1000);
  }

  recent.push(now);
  hitsByIp.set(ip, recent);
  hourCount++;
  return 0;
}

function fail(status: number, error: string, headers?: HeadersInit) {
  return NextResponse.json({ error }, { status, headers });
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return fail(403, "Cross-origin token requests are not allowed.");
  }

  const body = (await request.json().catch(() => ({}))) as {
    provider?: string;
  };
  if (body.provider && body.provider !== "openai") {
    return fail(400, "Only the OpenAI provider is enabled on this demo.");
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return fail(500, "The demo's OpenAI key is not configured.");
  }

  const wait = rateLimit(clientIp(request));
  if (wait > 0) {
    return fail(
      429,
      `The demo is catching its breath. Try again in ${Math.ceil(wait / 60)} min.`,
      { "Retry-After": String(wait) }
    );
  }

  try {
    // GA endpoint. The beta POST /v1/realtime/sessions was removed: config now
    // wraps in `session`, audio settings nest under audio.*, and the key comes
    // back at the top level as { value, expires_at }.
    const response = await fetch(
      "https://api.openai.com/v1/realtime/client_secrets",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          expires_after: { anchor: "created_at", seconds: 60 },
          session: {
            type: "realtime",
            model: MODEL,
            // Placeholder; the client's session.update supplies the real prompt.
            instructions: "You are the Vox Reactor demo voice assistant.",
            audio: { output: { voice: VOICE } },
          },
        }),
      }
    );

    if (!response.ok) {
      const text = await response.text();
      console.error("[realtime-token] OpenAI", response.status, text);
      return fail(502, `OpenAI refused the session (${response.status}).`);
    }

    const data = (await response.json()) as { value?: string };
    if (!data.value) {
      return fail(502, "OpenAI returned no token.");
    }
    return NextResponse.json({ token: data.value });
  } catch (err) {
    console.error("[realtime-token]", err);
    return fail(502, "Could not reach OpenAI.");
  }
}
