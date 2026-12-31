import "server-only";
import { logThrottled } from "./logThrottle";
import type {
  Candle,
  CryptoSnapshotItem,
  DataOrigin,
  FearGreed,
  Fundamentals,
  HistoryRange,
  HistorySeries,
  LiveQuote,
  MarketSession,
} from "@/types/assetIntel";
import type { AssetMeta } from "./assets";
import { cached } from "./cache";
import { finnhubConfigured, finnhubGet, type FinnhubQuote } from "./finnhub";
import { fetchTwelveDataDaily, twelveDataConfigured } from "./twelvedata";
import { fetchJson, fetchJsonFirst, UpstreamError } from "./http";
import { toWeekly } from "./indicators";
import { usMarketSession } from "./marketSession";
import { isMockMode, mockDailyCandles, mockQuote } from "./mock";

/* =====================================================================
 * Server-side market data access. Upstreams (all free / keyless by default):
 *  - Binance public market data (crypto klines + 24h tickers)
 *  - CoinGecko public API (crypto fallback, supply / FDV / non-Binance tokens)
 *  - Nasdaq public quote API (equities/ETFs: live quotes + 5y daily history)
 *  - Yahoo Finance chart API (equities fallback, S&P 500 index)
 *  - alternative.me Fear & Greed
 *  - Finnhub (optional, FINNHUB_API_KEY) for equity fundamentals
 * ===================================================================== */

const BINANCE_HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];
const YAHOO_HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];
const COINGECKO = "https://api.coingecko.com/api/v3";

export function coingeckoHeaders(): Record<string, string> {
  const key = process.env.COINGECKO_DEMO_API_KEY;
  return key ? { "x-cg-demo-api-key": key } : {};
}

/* ----------------------------- Binance ----------------------------- */

type BinanceKline = [number, string, string, string, string, string, ...unknown[]];

export async function fetchBinanceKlines(symbol: string, interval: "1d" | "1w", limit: number): Promise<Candle[]> {
  const q = `/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`;
  const rows = await fetchJsonFirst<BinanceKline[]>(BINANCE_HOSTS.map((h) => h + q));
  return rows.map((r) => ({
    timestamp: Math.floor(r[0] / 1000),
    open: Number(r[1]),
    high: Number(r[2]),
    low: Number(r[3]),
    close: Number(r[4]),
    volume: Number(r[5]),
  }));
}

interface Binance24h {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  quoteVolume: string;
}

export async function fetchBinance24h(symbols: string[]): Promise<Binance24h[]> {
  if (symbols.length === 0) return [];
  const q = `/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(symbols))}`;
  return fetchJsonFirst<Binance24h[]>(BINANCE_HOSTS.map((h) => h + q));
}

/* ----------------------------- CoinGecko ----------------------------- */

export interface CoinGeckoMarket {
  id: string;
  symbol: string;
  name: string;
  current_price: number | null;
  price_change_percentage_24h: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  circulating_supply: number | null;
  total_supply: number | null;
  max_supply: number | null;
  fully_diluted_valuation: number | null;
  ath?: number | null;
  ath_date?: string | null;
}

export async function fetchCoinGeckoMarkets(ids: string[]): Promise<CoinGeckoMarket[]> {
  if (ids.length === 0) return [];
  const url = `${COINGECKO}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids.join(","))}&price_change_percentage=24h,7d&per_page=250`;
  return fetchJson<CoinGeckoMarket[]>(url, { headers: coingeckoHeaders() });
}

/** Cached CoinGecko markets snapshot (60s). Shared by /api/crypto, intel and pulse. */
export async function getCoinGeckoMarketsCached(ids: string[]) {
  const key = `cg:markets:${[...ids].sort().join(",")}`;
  return cached(key, 60_000, () => fetchCoinGeckoMarkets(ids));
}

/** One coin's market row. The app's own coins share one request, so a full list does not use up the free quota. */
export async function getCoinMarket(id: string, own: string[]): Promise<CoinGeckoMarket | null> {
  const ids = own.includes(id) ? own : [id];
  return (await getCoinGeckoMarketsCached(ids)).value.find((r) => r.id === id) ?? null;
}

export async function fetchBtcDominance(): Promise<number | null> {
  const r = await cached("cg:global", 30 * 60_000, () =>
    fetchJson<{ data: { market_cap_percentage: Record<string, number> } }>(`${COINGECKO}/global`, {
      headers: coingeckoHeaders(),
    }),
  ).catch(() => null);
  return r?.value.data.market_cap_percentage.btc ?? null;
}

async function fetchCoinGeckoDaily(id: string, days = 365): Promise<Candle[]> {
  const url = `${COINGECKO}/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}&interval=daily`;
  const data = await fetchJson<{ prices: [number, number][]; total_volumes: [number, number][] }>(url, {
    headers: coingeckoHeaders(),
  });
  const vols = new Map(data.total_volumes.map(([t, v]) => [Math.floor(t / 86400000), v]));
  const out: Candle[] = [];
  let prev: number | null = null;
  for (const [t, p] of data.prices) {
    const open = prev ?? p;
    out.push({
      timestamp: Math.floor(t / 1000),
      open,
      high: Math.max(open, p),
      low: Math.min(open, p),
      close: p,
      volume: vols.get(Math.floor(t / 86400000)) ?? 0,
    });
    prev = p;
  }
  return out;
}

export async function searchCoinGeckoId(query: string): Promise<{ id: string; name: string; symbol: string } | null> {
  const url = `${COINGECKO}/search?query=${encodeURIComponent(query)}`;
  const data = await fetchJson<{ coins: Array<{ id: string; name: string; symbol: string; market_cap_rank: number | null }> }>(
    url,
    { headers: coingeckoHeaders() },
  );
  const q = query.toUpperCase();
  const exact = data.coins.filter((c) => c.symbol.toUpperCase() === q);
  const pick = (exact.length ? exact : data.coins).sort(
    (a, b) => (a.market_cap_rank ?? 1e9) - (b.market_cap_rank ?? 1e9),
  )[0];
  return pick ? { id: pick.id, name: pick.name, symbol: pick.symbol.toUpperCase() } : null;
}

/* ----------------------------- Yahoo Finance ----------------------------- */

interface YahooChartResponse {
  chart: {
    result: Array<{
      meta: {
        symbol: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        longName?: string;
        shortName?: string;
        firstTradeDate?: number;
      };
      timestamp?: number[];
      indicators: {
        quote: Array<{
          open: Array<number | null>;
          high: Array<number | null>;
          low: Array<number | null>;
          close: Array<number | null>;
          volume: Array<number | null>;
        }>;
      };
    }> | null;
    error: { description: string } | null;
  };
}

/** Yahoo rate-limits cloud IPs (HTTP 429). After a 429 we back off for a while instead of piling on. */
const YAHOO_BACKOFF_MS = 5 * 60_000;
const yahooState = globalThis as unknown as { __yahooBlockedUntil?: number };

export async function fetchYahooChart(symbol: string, range: string, interval: string, includePrePost = false) {
  if ((yahooState.__yahooBlockedUntil ?? 0) > Date.now()) throw new UpstreamError("yahoo: backing off after 429", 429, "yahoo");
  const q = `/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=${includePrePost}`;
  let data: YahooChartResponse;
  try {
    data = await fetchJsonFirst<YahooChartResponse>(YAHOO_HOSTS.map((h) => h + q));
  } catch (err) {
    if (err instanceof UpstreamError && err.status === 429) yahooState.__yahooBlockedUntil = Date.now() + YAHOO_BACKOFF_MS;
    throw err;
  }
  const result = data.chart.result?.[0];
  if (!result) throw new Error(data.chart.error?.description ?? "yahoo: empty result");
  const ts = result.timestamp ?? [];
  const q0 = result.indicators.quote[0];
  const candles: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const c = q0.close[i];
    if (c === null || c === undefined) continue;
    candles.push({
      timestamp: ts[i],
      open: q0.open[i] ?? c,
      high: q0.high[i] ?? c,
      low: q0.low[i] ?? c,
      close: c,
      volume: q0.volume[i] ?? 0,
    });
  }
  return { meta: result.meta, candles };
}

/* ----------------------------- Nasdaq ----------------------------- */

const NASDAQ = "https://api.nasdaq.com/api/quote";

interface NasdaqSessionData {
  lastSalePrice?: string;
  netChange?: string;
  percentageChange?: string;
}
interface NasdaqResponse<T> {
  data: T | null;
  status?: { rCode?: number; bCodeMessage?: Array<{ errorMessage?: string }> | null };
}
interface NasdaqInfo {
  symbol: string;
  companyName?: string;
  primaryData?: NasdaqSessionData;
  secondaryData?: NasdaqSessionData | null;
}
interface NasdaqHistorical {
  tradesTable?: { rows?: Array<{ date: string; close: string; volume: string; open: string; high: string; low: string }> | null };
}

/** "$1,234.50" / "-1.77%" / "+3.2" → number. Empty or "N/A" → null. */
export function parseNasdaqNumber(v: string | undefined | null): number | null {
  if (!v) return null;
  const n = Number(v.replace(/[$,%+\s]/g, ""));
  return Number.isFinite(n) && v.trim() !== "" && !/n\/a/i.test(v) ? n : null;
}

const nasdaqClass = globalThis as unknown as { __nasdaqClass?: Map<string, "stocks" | "etf"> };
const classCache: Map<string, "stocks" | "etf"> = (nasdaqClass.__nasdaqClass ??= new Map());

/** Calls a Nasdaq quote endpoint, trying "stocks" then "etf" (the API needs the right asset class). */
/** When Nasdaq times out or rate-limits (it does this to cloud IPs), skip it for a while and go straight to Yahoo. */
const NASDAQ_BACKOFF_MS = 5 * 60_000;
const nasdaqState = globalThis as unknown as { __nasdaqBlockedUntil?: number };

async function nasdaqGet<T>(symbol: string, path: string, extra = ""): Promise<T> {
  if ((nasdaqState.__nasdaqBlockedUntil ?? 0) > Date.now()) throw new UpstreamError("nasdaq: backing off after timeout/429", null, "nasdaq");
  try {
    return await nasdaqGetOnce<T>(symbol, path, extra);
  } catch (err) {
    if (err instanceof UpstreamError && (err.status === null || err.status === 429 || err.status === 403)) {
      nasdaqState.__nasdaqBlockedUntil = Date.now() + NASDAQ_BACKOFF_MS;
    }
    throw err;
  }
}

async function nasdaqGetOnce<T>(symbol: string, path: string, extra = ""): Promise<T> {
  const known = classCache.get(symbol);
  const classes: Array<"stocks" | "etf"> = known ? [known, known === "stocks" ? "etf" : "stocks"] : ["stocks", "etf"];
  let lastMsg = "nasdaq: no data";
  for (const cls of classes) {
    const url = `${NASDAQ}/${encodeURIComponent(symbol)}/${path}?assetclass=${cls}${extra}`;
    const res = await fetchJson<NasdaqResponse<T>>(url, {
      timeoutMs: 8000,
      headers: { Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" },
    });
    if (res.data) {
      classCache.set(symbol, cls);
      return res.data;
    }
    lastMsg = res.status?.bCodeMessage?.[0]?.errorMessage ?? lastMsg;
  }
  throw new Error(`nasdaq ${symbol}: ${lastMsg}`);
}

export async function fetchNasdaqQuote(symbol: string, session: MarketSession): Promise<LiveQuote> {
  const d = await nasdaqGet<NasdaqInfo>(symbol, "info");
  const primary = d.primaryData ?? {};
  const secondary = d.secondaryData ?? {};
  const pPrice = parseNasdaqNumber(primary.lastSalePrice);
  const sPrice = parseNasdaqNumber(secondary.lastSalePrice);
  // Outside regular hours Nasdaq puts the extended-hours trade in primaryData and the last regular close in secondaryData.
  const extendedSession = sPrice !== null;
  const price = extendedSession ? sPrice : pPrice;
  if (price === null) throw new Error(`nasdaq ${symbol}: no price`);
  const change = parseNasdaqNumber(extendedSession ? secondary.percentageChange : primary.percentageChange);
  const showExtended = extendedSession && (session === "PRE" || session === "POST");
  return {
    ticker: symbol,
    price,
    change_24h_pct: change,
    extended_price: showExtended ? pPrice : null,
    extended_change_pct: showExtended ? parseNasdaqNumber(primary.percentageChange) : null,
    session,
    updated_at: Date.now(),
    origin: "live",
  };
}

export async function fetchNasdaqHistory(symbol: string, years = 5): Promise<Candle[]> {
  const to = new Date();
  const from = new Date(to.getTime() - years * 366 * 86400_000);
  const ymd = (d: Date) => d.toISOString().slice(0, 10);
  const d = await nasdaqGet<NasdaqHistorical>(symbol, "historical", `&fromdate=${ymd(from)}&todate=${ymd(to)}&limit=9999`);
  const rows = d.tradesTable?.rows ?? [];
  const candles: Candle[] = [];
  for (const r of rows) {
    const [mm, dd, yyyy] = r.date.split("/").map(Number);
    const close = parseNasdaqNumber(r.close);
    if (!yyyy || close === null) continue;
    candles.push({
      timestamp: Math.floor(Date.UTC(yyyy, mm - 1, dd, 14, 30) / 1000),
      open: parseNasdaqNumber(r.open) ?? close,
      high: parseNasdaqNumber(r.high) ?? close,
      low: parseNasdaqNumber(r.low) ?? close,
      close,
      volume: parseNasdaqNumber(r.volume) ?? 0,
    });
  }
  candles.sort((a, b) => a.timestamp - b.timestamp);
  if (candles.length === 0) throw new Error(`nasdaq ${symbol}: empty history`);
  return candles;
}

/** Validates a user-entered equity ticker and returns its display name (Nasdaq first, then Yahoo). */
export async function lookupEquityName(symbol: string): Promise<string | null> {
  // Finnhub first: on the hosted server Nasdaq and Yahoo are often blocked or slow.
  if (finnhubConfigured()) {
    try {
      const p = await finnhubGet<{ name?: string; ticker?: string }>(`/stock/profile2?symbol=${encodeURIComponent(symbol)}`);
      if (p?.name) return p.name;
      const q = await finnhubGet<FinnhubQuote>(`/quote?symbol=${encodeURIComponent(symbol)}`);
      if (q && typeof q.c === "number" && q.c > 0) return symbol;
    } catch {
      /* fall through */
    }
  }
  try {
    const d = await nasdaqGet<NasdaqInfo>(symbol, "info");
    if (parseNasdaqNumber(d.primaryData?.lastSalePrice) !== null) return d.companyName ?? symbol;
  } catch {
    /* fall through to Yahoo */
  }
  const r = await fetchYahooChart(symbol, "5d", "1d");
  if (r.candles.length === 0) return null;
  return r.meta.shortName ?? r.meta.longName ?? symbol;
}

async function fetchYahooQuote(symbol: string, session: MarketSession): Promise<LiveQuote> {
  const { meta, candles } = await fetchYahooChart(symbol, "1d", "5m", true);
  const regular = meta.regularMarketPrice ?? candles[candles.length - 1]?.close ?? null;
  const prevClose = meta.chartPreviousClose ?? meta.previousClose ?? null;
  const latest = candles[candles.length - 1]?.close ?? regular;
  const change = regular !== null && prevClose ? ((regular - prevClose) / prevClose) * 100 : null;
  const extended = session === "PRE" || session === "POST" ? latest : null;
  const base = session === "PRE" ? prevClose : regular;
  return {
    ticker: symbol,
    price: regular,
    change_24h_pct: change,
    extended_price: extended,
    extended_change_pct: extended !== null && base ? ((extended - base) / base) * 100 : null,
    session,
    updated_at: Date.now(),
    origin: "live",
  };
}

async function fetchFinnhubQuote(symbol: string, session: MarketSession): Promise<LiveQuote> {
  const q = await finnhubGet<FinnhubQuote>(`/quote?symbol=${encodeURIComponent(symbol)}`);
  if (!q || typeof q.c !== "number" || q.c <= 0) throw new Error(`finnhub ${symbol}: no price`);
  const change = typeof q.dp === "number" ? q.dp : q.pc ? ((q.c - q.pc) / q.pc) * 100 : null;
  return {
    ticker: symbol,
    price: q.c,
    change_24h_pct: change,
    // Finnhub's free quote has no pre/after-market price.
    extended_price: null,
    extended_change_pct: null,
    session,
    updated_at: Date.now(),
    origin: "live",
  };
}

/** Finnhub first (when FINNHUB_API_KEY is set), then Nasdaq, then Yahoo. */
export async function fetchEquityQuote(symbol: string, session: MarketSession): Promise<LiveQuote> {
  if (isMockMode()) {
    const m = mockQuote(symbol);
    return {
      ticker: symbol,
      price: m.price,
      change_24h_pct: ((m.price - m.prevClose) / m.prevClose) * 100,
      session,
      updated_at: Date.now(),
      origin: "demo",
    };
  }
  const useFinnhub = finnhubConfigured() && !symbol.startsWith("^");
  if (useFinnhub) {
    try {
      return await fetchFinnhubQuote(symbol, session);
    } catch (err) {
      logThrottled(`quotes:finnhub:${symbol}`, `[quotes] finnhub failed for ${symbol}: ${(err as Error).message}; trying Nasdaq`);
    }
  }
  try {
    const q = await fetchNasdaqQuote(symbol, session);
    return useFinnhub ? { ...q, origin: "fallback" } : q;
  } catch (err) {
    logThrottled(`quotes:nasdaq:${symbol}`, `[quotes] nasdaq failed for ${symbol}: ${(err as Error).message}; trying Yahoo`);
    const q = await fetchYahooQuote(symbol, session);
    return { ...q, origin: "fallback" };
  }
}

/** Runs fn over items with at most `limit` calls in flight (polite to free upstreams). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

const QUOTE_CONCURRENCY = 4;
const SAVED_AFTER_MS = 3 * 60_000;
/** One minute while trading (matches the device's polling and the free Finnhub quota), 5 minutes when closed. */
const quoteTtl = (session: MarketSession) => (session === "CLOSED" ? 5 * 60_000 : 60_000);

/**
 * Quotes for many symbols: cached per symbol (1 min, 5 min when closed), at most 4 upstream calls at a time.
 * When every provider fails, the last good price (up to 7 days, kept in Redis) is returned with is_stale.
 */
export async function getEquityQuotes(
  symbols: string[],
): Promise<{ quotes: LiveQuote[]; anyStale: boolean; allFailed: boolean; failures: number; usedFallback: boolean }> {
  const session = usMarketSession();
  let anyStale = false;
  let usedFallback = false;
  let failures = 0;
  const quotes = await mapLimit(symbols, QUOTE_CONCURRENCY, async (s): Promise<LiveQuote> => {
    try {
      const r = await cached(`quote:${s}`, quoteTtl(session), () => fetchEquityQuote(s, session), {
        maxStaleMs: 7 * 24 * 3600_000,
        keepLastGood: true,
      });
      // One missed refresh (busy source) is not an outage: the price is called saved only after 3 minutes.
      const old = r.status === "stale" && Date.now() - r.storedAt > SAVED_AFTER_MS;
      if (old) anyStale = true;
      if (r.value.origin === "fallback") usedFallback = true;
      const origin: DataOrigin =
        r.value.origin === "demo" ? "demo" : r.status === "live" ? (r.value.origin === "fallback" ? "fallback" : "live") : "cached";
      return { ...r.value, session, origin, is_stale: old };
    } catch (err) {
      failures++;
      console.error(`[quotes] all providers failed for ${s}: ${(err as Error).message}`);
      return { ticker: s, price: null, change_24h_pct: null, session, updated_at: Date.now(), origin: "unavailable" };
    }
  });
  return { quotes, anyStale, allFailed: symbols.length > 0 && failures === symbols.length, failures, usedFallback };
}

/* ----------------------------- History ----------------------------- */

export interface RawHistory {
  daily: Candle[];
  weekly: Candle[];
  origin: DataOrigin;
}

const DAY = 86400;

/** Slices raw daily/weekly series into the 4 schema ranges. */
export function toHistorySeries(raw: RawHistory): HistorySeries {
  const now = Math.floor(Date.now() / 1000);
  const since = (days: number) => now - days * DAY;
  const daily = raw.daily;
  const weekly = raw.weekly.length ? raw.weekly : (toWeekly(daily) as Candle[]);
  return {
    "6M": daily.filter((c) => c.timestamp >= since(183)),
    "1Y": daily.filter((c) => c.timestamp >= since(366)),
    "3Y": weekly.filter((c) => c.timestamp >= since(3 * 366)),
    "5Y": weekly.filter((c) => c.timestamp >= since(5 * 366)),
  };
}

export async function fetchCryptoHistory(meta: Pick<AssetMeta, "ticker" | "binance_symbol" | "coingecko_id">): Promise<RawHistory> {
  if (isMockMode()) {
    const daily = mockDailyCandles(meta.ticker, 5 * 365, true);
    return { daily, weekly: toWeekly(daily) as Candle[], origin: "demo" };
  }
  if (meta.binance_symbol) {
    try {
      const [daily, weekly] = await Promise.all([
        fetchBinanceKlines(meta.binance_symbol, "1d", 1000),
        fetchBinanceKlines(meta.binance_symbol, "1w", 270),
      ]);
      if (daily.length > 0) return { daily, weekly, origin: "live" };
    } catch {
      /* fall through to CoinGecko */
    }
  }
  if (meta.coingecko_id) {
    const daily = await fetchCoinGeckoDaily(meta.coingecko_id, 365);
    return { daily, weekly: toWeekly(daily) as Candle[], origin: "fallback" };
  }
  throw new Error(`no history source for ${meta.ticker}`);
}

export async function fetchEquityHistory(symbol: string): Promise<RawHistory> {
  if (isMockMode()) {
    const daily = mockDailyCandles(symbol, 5 * 365, false);
    return { daily, weekly: toWeekly(daily) as Candle[], origin: "demo" };
  }
  const viaNasdaq = async (sym: string, origin: DataOrigin): Promise<RawHistory> => {
    const daily = await fetchNasdaqHistory(sym, 5);
    return { daily, weekly: toWeekly(daily) as Candle[], origin };
  };
  const viaYahoo = async (origin: DataOrigin): Promise<RawHistory> => {
    const [d, w] = await Promise.all([fetchYahooChart(symbol, "2y", "1d"), fetchYahooChart(symbol, "5y", "1wk")]);
    return { daily: d.candles, weekly: w.candles, origin };
  };
  const viaTwelveData = async (sym: string, origin: DataOrigin): Promise<RawHistory> => {
    const daily = await fetchTwelveDataDaily(sym, 5 * 366);
    return { daily, weekly: toWeekly(daily) as Candle[], origin };
  };
  // Indices (^GSPC) are not on Nasdaq's quote API: try Yahoo, then SPY (tracks the S&P 500) via Nasdaq.
  if (symbol.startsWith("^")) {
    try {
      return await viaYahoo("live");
    } catch (err) {
      logThrottled(`history:yahoo:${symbol}`, `[history] yahoo failed for ${symbol}: ${(err as Error).message}; using SPY instead`);
      if (symbol !== "^GSPC") throw err;
      // SPY tracks the S&P 500.
      if (twelveDataConfigured()) {
        try {
          return await viaTwelveData("SPY", "fallback");
        } catch (e) {
          logThrottled("history:twelvedata:SPY", `[history] twelvedata failed for SPY: ${(e as Error).message}; trying Nasdaq`);
        }
      }
      return viaNasdaq("SPY", "fallback");
    }
  }
  if (twelveDataConfigured()) {
    try {
      return await viaTwelveData(symbol, "live");
    } catch (err) {
      logThrottled(`history:twelvedata:${symbol}`, `[history] twelvedata failed for ${symbol}: ${(err as Error).message}; trying Nasdaq`);
    }
  }
  try {
    return await viaNasdaq(symbol, "live");
  } catch (err) {
    logThrottled(`history:nasdaq:${symbol}`, `[history] nasdaq failed for ${symbol}: ${(err as Error).message}; trying Yahoo`);
    return viaYahoo("fallback");
  }
}

/**
 * History cached for 30 minutes; stock history for 3 hours, shared across server instances through Redis,
 * because its source (Twelve Data, free tier: 800 calls a day) is metered and daily candles change once a day
 * (the client overlays the live price). Stock history is also kept in Redis for 30 days as the last good copy,
 * so charts stay visible while the sources are unreachable.
 */
export async function getHistoryCached(
  key: string,
  loader: () => Promise<RawHistory>,
  force = false,
): Promise<{ raw: RawHistory; stale: boolean }> {
  const isEquity = key.startsWith("eq:");
  const r = await cached(`history:${key}`, isEquity ? 3 * 3600_000 : 30 * 60_000, loader, {
    force,
    persist: isEquity,
    maxStaleMs: (isEquity ? 30 : 7) * 24 * 3600_000,
    keepLastGood: isEquity,
  });
  return { raw: r.value, stale: r.status === "stale" };
}

/* ----------------------------- Sentiment ----------------------------- */

const FNG_LABEL_HE: Record<string, string> = {
  "Extreme Fear": "פחד קיצוני",
  Fear: "פחד",
  Neutral: "ניטרלי",
  Greed: "חמדנות",
  "Extreme Greed": "חמדנות קיצונית",
};

export async function fetchFearGreed(): Promise<FearGreed | null> {
  if (isMockMode()) return { value: 55, label_he: "ניטרלי (הדגמה)", updated: new Date().toISOString() };
  try {
    const r = await cached("fng", 60 * 60_000, () =>
      fetchJson<{ data: Array<{ value: string; value_classification: string; timestamp: string }> }>(
        "https://api.alternative.me/fng/?limit=1",
      ),
    );
    const d = r.value.data[0];
    return {
      value: Number(d.value),
      label_he: FNG_LABEL_HE[d.value_classification] ?? d.value_classification,
      updated: new Date(Number(d.timestamp) * 1000).toISOString(),
    };
  } catch {
    return null;
  }
}

/* ----------------------------- Finnhub (optional) ----------------------------- */

export interface EquityFundamentalsResult {
  fundamentals: Partial<Fundamentals>;
  market_cap: number | null;
  pe_trailing: number | null;
  ps_ratio: number | null;
  peg_ratio: number | null;
  ev_to_ebitda: number | null;
  next_earnings_date: string | null;
  analyst_target_mean: number | null;
  origin: DataOrigin;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export async function fetchEquityFundamentals(symbol: string): Promise<EquityFundamentalsResult | null> {
  const token = process.env.FINNHUB_API_KEY;
  if (!token || isMockMode() || symbol.startsWith("^")) return null;
  const base = "https://finnhub.io/api/v1";
  const t = encodeURIComponent(token);
  const s = encodeURIComponent(symbol);
  const today = new Date().toISOString().slice(0, 10);
  const in120 = new Date(Date.now() + 120 * DAY * 1000).toISOString().slice(0, 10);

  const r = await cached(`finnhub:${symbol}`, 6 * 3600_000, async () => {
    const [metric, profile, earnings, target] = await Promise.all([
      fetchJson<{ metric: Record<string, unknown> }>(`${base}/stock/metric?symbol=${s}&metric=all&token=${t}`).catch(() => null),
      fetchJson<{ marketCapitalization?: number }>(`${base}/stock/profile2?symbol=${s}&token=${t}`).catch(() => null),
      fetchJson<{ earningsCalendar?: Array<{ date: string }> }>(
        `${base}/calendar/earnings?symbol=${s}&from=${today}&to=${in120}&token=${t}`,
      ).catch(() => null),
      fetchJson<{ targetMean?: number }>(`${base}/stock/price-target?symbol=${s}&token=${t}`).catch(() => null),
    ]);
    const m = metric?.metric ?? {};
    return {
      fundamentals: {
        revenue_growth_yoy_pct: num(m.revenueGrowthTTMYoy),
        gross_margin_pct: num(m.grossMarginTTM),
        net_margin_pct: num(m.netProfitMarginTTM),
        eps_ttm: num(m.epsTTM) ?? num(m.epsBasicExclExtraItemsTTM),
        beta: num(m.beta),
        dividend_yield_pct: num(m.currentDividendYieldTTM) ?? num(m.dividendYieldIndicatedAnnual),
      },
      market_cap: num(profile?.marketCapitalization) !== null ? (profile!.marketCapitalization as number) * 1e6 : null,
      pe_trailing: num(m.peTTM) ?? num(m.peBasicExclExtraTTM),
      ps_ratio: num(m.psTTM),
      // A negative PEG (a loss, or falling profit) has no meaning, and would read as "cheap".
      peg_ratio: (num(m.pegTTM) ?? 0) > 0 ? num(m.pegTTM) : null,
      ev_to_ebitda: num(m["enterpriseValueOverEBITDATTM"]) ?? num(m.evEbitdaTTM),
      next_earnings_date: earnings?.earningsCalendar?.map((e) => e.date).sort()[0] ?? null,
      analyst_target_mean: num(target?.targetMean),
      origin: "live" as DataOrigin,
    };
  });
  return { ...r.value, origin: r.status === "live" ? "live" : "cached" };
}

/* ----------------------------- Crypto snapshot ----------------------------- */

export interface CryptoSnapshotRequest {
  ticker: string;
  coingecko_id: string | null;
  binance_symbol: string | null;
}

/** Prices for many crypto assets: CoinGecko first (covers non-Binance tokens), Binance 24h as fallback. */
export async function getCryptoSnapshot(
  reqs: CryptoSnapshotRequest[],
): Promise<{ items: CryptoSnapshotItem[]; origin: DataOrigin; markets: CoinGeckoMarket[] }> {
  if (isMockMode()) {
    return {
      items: reqs.map((r) => {
        const m = mockQuote(r.ticker);
        return {
          ticker: r.ticker,
          price: m.price,
          change_24h_pct: ((m.price - m.prevClose) / m.prevClose) * 100,
          market_cap: null,
          volume_24h: null,
        };
      }),
      origin: "demo",
      markets: [],
    };
  }
  const ids = reqs.map((r) => r.coingecko_id).filter((x): x is string => !!x);
  try {
    const r = await getCoinGeckoMarketsCached(ids);
    const byId = new Map(r.value.map((m) => [m.id, m]));
    const items = reqs.map((q) => {
      const m = q.coingecko_id ? byId.get(q.coingecko_id) : undefined;
      return {
        ticker: q.ticker,
        price: m?.current_price ?? null,
        change_24h_pct: m?.price_change_percentage_24h ?? null,
        change_7d_pct: m?.price_change_percentage_7d_in_currency ?? null,
        market_cap: m?.market_cap ?? null,
        volume_24h: m?.total_volume ?? null,
      };
    });
    // Fill missing (custom tokens without CoinGecko id) from Binance
    const missing = reqs.filter((q, i) => items[i].price === null && q.binance_symbol);
    if (missing.length) {
      const tick = await fetchBinance24h(missing.map((m) => m.binance_symbol!)).catch(() => [] as Binance24h[]);
      const bySym = new Map(tick.map((t) => [t.symbol, t]));
      items.forEach((it, i) => {
        const sym = reqs[i].binance_symbol;
        const t = sym ? bySym.get(sym) : undefined;
        if (it.price === null && t) {
          it.price = Number(t.lastPrice);
          it.change_24h_pct = Number(t.priceChangePercent);
          it.volume_24h = Number(t.quoteVolume);
        }
      });
    }
    return { items, origin: r.status === "live" ? "live" : r.status === "cached" ? "cached" : "fallback", markets: r.value };
  } catch {
    const syms = reqs.map((r) => r.binance_symbol).filter((x): x is string => !!x);
    const tick = await cached(`binance:24h:${syms.join(",")}`, 30_000, () => fetchBinance24h(syms));
    const bySym = new Map(tick.value.map((t) => [t.symbol, t]));
    return {
      items: reqs.map((q) => {
        const t = q.binance_symbol ? bySym.get(q.binance_symbol) : undefined;
        return {
          ticker: q.ticker,
          price: t ? Number(t.lastPrice) : null,
          change_24h_pct: t ? Number(t.priceChangePercent) : null,
          market_cap: null,
          volume_24h: t ? Number(t.quoteVolume) : null,
        };
      }),
      origin: "fallback",
      markets: [],
    };
  }
}

export const RANGE_DAYS: Record<HistoryRange, number> = { "6M": 183, "1Y": 366, "3Y": 3 * 366, "5Y": 5 * 366 };
