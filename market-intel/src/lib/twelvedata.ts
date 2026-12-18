import "server-only";
import type { Candle } from "@/types/assetIntel";
import { fetchJson, UpstreamError } from "./http";
import { isMockMode } from "./mock";

/**
 * Twelve Data: an official, keyed market-data API meant for servers.
 * Used as the primary source of daily stock history (charts, score, floor/ceiling, volatility) when
 * TWELVEDATA_API_KEY is set; Nasdaq/Yahoo stay as fallbacks. Free tier: 8 calls/minute, 800/day.
 * The key is read on the server only and sent in a header, never in the URL.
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

export function twelveDataConfigured(): boolean {
  return !!process.env.TWELVEDATA_API_KEY && !isMockMode();
}

interface TdSeries {
  status?: "ok" | "error";
  code?: number;
  message?: string;
  values?: Array<{ datetime: string; open: string; high: string; low: string; close: string; volume?: string }>;
}

/** Daily candles, oldest first (up to ~5 years). */
export async function fetchTwelveDataDaily(symbol: string, days = 5 * 366): Promise<Candle[]> {
  const key = process.env.TWELVEDATA_API_KEY;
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
    d = await fetchJson<TdSeries>(url, { timeoutMs: 10_000, headers: { Authorization: `apikey ${key}` } });
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 429) g.__tdBlockedUntil = Date.now() + BACKOFF_MS;
    throw err;
  }
  // Twelve Data reports errors (including rate limits) with HTTP 200 and status "error".
  if (d.status === "error" || !Array.isArray(d.values)) {
    if (d.code === 429) g.__tdBlockedUntil = Date.now() + BACKOFF_MS;
    throw new UpstreamError(`twelvedata ${symbol}: ${d.message ?? "no data"}`, d.code ?? null, "twelvedata");
  }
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
