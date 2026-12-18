import "server-only";
import type { Candle } from "@/types/assetIntel";
import { UpstreamError } from "./http";
import { isMockMode } from "./mock";

/**
 * Twelve Data: an official, keyed market-data API meant for servers.
 * Used as the primary source of daily stock history (charts, score, floor/ceiling, volatility) when
 * TWELVEDATA_API_KEY is set; Nasdaq/Yahoo stay as fallbacks. Free tier: 8 calls/minute, 800/day.
 * The key is read on the server only; it is sent in a header, with the query parameter as a fallback.
 */

const TWELVEDATA = "https://api.twelvedata.com";
/** Free tier allows 8 calls a minute; keep one spare per server instance. */
const MAX_PER_MINUTE = 7;
const BACKOFF_MS = 60_000;

interface TdGlobals {
  __tdWindow?: { start: number; n: number };
  __tdBlockedUntil?: number;
}
const g = globalThis as unknown as TdGlobals;

/** The key as saved in Vercel, without stray spaces or line breaks from copy-paste. */
const apiKey = (): string => (process.env.TWELVEDATA_API_KEY ?? "").trim();

export function twelveDataConfigured(): boolean {
  return !!apiKey() && !isMockMode();
}

/** Twelve Data reports errors as JSON { code, message, status: "error" }, sometimes with HTTP 200. */
async function tdGet(url: string, headers: Record<string, string>): Promise<TdSeries> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(10_000), cache: "no-store" });
  } catch (err) {
    throw new UpstreamError(`network error: ${(err as Error).message}`, null, "twelvedata");
  }
  const body = (await res.json().catch(() => null)) as TdSeries | null;
  if (!res.ok || !body || body.status === "error") {
    const code = body?.code ?? res.status;
    // The provider's own message (never the URL or the key) makes a wrong key easy to tell apart from a limit.
    throw new UpstreamError(`HTTP ${res.status}${body?.message ? `: ${body.message.slice(0, 160)}` : ""}`, code, "twelvedata");
  }
  return body;
}

interface TdSeries {
  status?: "ok" | "error";
  code?: number;
  message?: string;
  values?: Array<{ datetime: string; open: string; high: string; low: string; close: string; volume?: string }>;
}

/** Daily candles, oldest first (up to ~5 years). */
export async function fetchTwelveDataDaily(symbol: string, days = 5 * 366): Promise<Candle[]> {
  const key = apiKey();
  if (!key) throw new UpstreamError("twelvedata: no API key", null, "twelvedata");
  const now = Date.now();
  if ((g.__tdBlockedUntil ?? 0) > now) throw new UpstreamError("twelvedata: backing off after rate limit", 429, "twelvedata");
  const w = g.__tdWindow && now - g.__tdWindow.start < 60_000 ? g.__tdWindow : { start: now, n: 0 };
  if (w.n >= MAX_PER_MINUTE) throw new UpstreamError("twelvedata: local per-minute limit reached", 429, "twelvedata");
  w.n++;
  g.__tdWindow = w;

  const outputsize = Math.min(5000, Math.ceil((days * 252) / 365) + 10);
  const url = `${TWELVEDATA}/time_series?symbol=${encodeURIComponent(symbol)}&interval=1day&outputsize=${outputsize}&order=asc`;
  let d: TdSeries;
  try {
    try {
      d = await tdGet(url, { Authorization: `apikey ${key}` });
    } catch (err) {
      // If the header form is not accepted, use the documented query parameter instead (server-side only;
      // the URL is never logged: errors carry only the provider's message).
      if (!(err instanceof UpstreamError) || err.status !== 401) throw err;
      d = await tdGet(`${url}&apikey=${encodeURIComponent(key)}`, {});
    }
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 429) g.__tdBlockedUntil = Date.now() + BACKOFF_MS;
    throw err;
  }
  if (!Array.isArray(d.values)) throw new UpstreamError(`twelvedata ${symbol}: ${d.message ?? "no data"}`, d.code ?? null, "twelvedata");
  const candles: Candle[] = [];
  for (const v of d.values) {
    // Same convention as the Nasdaq history: the session open, 14:30 UTC.
    const t = Date.parse(`${v.datetime.slice(0, 10)}T14:30:00Z`);
    const close = Number(v.close);
    if (!Number.isFinite(t) || !Number.isFinite(close)) continue;
    const num = (s: string | undefined, fb: number) => (s !== undefined && Number.isFinite(Number(s)) ? Number(s) : fb);
    candles.push({
      timestamp: Math.floor(t / 1000),
      open: num(v.open, close),
      high: num(v.high, close),
      low: num(v.low, close),
      close,
      volume: num(v.volume, 0),
    });
  }
  candles.sort((a, b) => a.timestamp - b.timestamp);
  if (candles.length === 0) throw new Error(`twelvedata ${symbol}: empty history`);
  return candles;
}
