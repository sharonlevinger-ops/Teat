import "server-only";
import { fetchJson, UpstreamError } from "./http";
import { isMockMode } from "./mock";

/**
 * Finnhub: an official, keyed market-data API meant for servers (free tier: 60 calls/minute).
 * Primary source for US stock quotes and earnings dates when FINNHUB_API_KEY is set; Nasdaq/Yahoo stay as fallbacks.
 * The key is read on the server only and sent in a header, never in the URL.
 */

const FINNHUB = "https://finnhub.io/api/v1";
/** Stay under the free tier's 60/minute, per server instance. */
const MAX_PER_MINUTE = 50;
/** After a 429 from Finnhub, leave it alone for a minute (callers fall back to the other sources). */
const BACKOFF_MS = 60_000;

interface FinnhubGlobals {
  __finnhubWindow?: { start: number; n: number };
  __finnhubBlockedUntil?: number;
}
const g = globalThis as unknown as FinnhubGlobals;

export function finnhubConfigured(): boolean {
  return !!process.env.FINNHUB_API_KEY && !isMockMode();
}

export async function finnhubGet<T>(path: string): Promise<T> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key) throw new UpstreamError("finnhub: no API key", null, "finnhub");
  const now = Date.now();
  if ((g.__finnhubBlockedUntil ?? 0) > now) throw new UpstreamError("finnhub: backing off after 429", 429, "finnhub");
  const w = g.__finnhubWindow && now - g.__finnhubWindow.start < 60_000 ? g.__finnhubWindow : { start: now, n: 0 };
  if (w.n >= MAX_PER_MINUTE) throw new UpstreamError("finnhub: local per-minute limit reached", 429, "finnhub");
  w.n++;
  g.__finnhubWindow = w;
  try {
    return await fetchJson<T>(`${FINNHUB}${path}`, { timeoutMs: 6000, headers: { "X-Finnhub-Token": key } });
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 429) g.__finnhubBlockedUntil = Date.now() + BACKOFF_MS;
    throw err;
  }
}

export interface FinnhubQuote {
  /** Current price (0 when the symbol is unknown). */
  c: number;
  /** Percent change from the previous close. */
  dp: number | null;
  /** Previous close. */
  pc: number;
  /** Unix seconds of the last trade. */
  t: number;
}

export interface FinnhubEarningsRow {
  date?: string;
  /** "bmo" before market open, "amc" after market close, "dmh" during market hours. */
  hour?: string;
  epsActual?: number | null;
  epsEstimate?: number | null;
  symbol?: string;
}
