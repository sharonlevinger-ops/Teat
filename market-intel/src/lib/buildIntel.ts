import "server-only";
import type {
  AiSummaryPayload,
  AssetIntelPayload,
  AssetType,
  BenchmarkSeries,
  Candle,
  DailyNews,
  DataOrigin,
  Fundamentals,
  HistorySeries,
  OnchainMarket,
  SectorConstituent,
  UpcomingEvent,
  Valuation,
  YoutubeBrief,
} from "@/types/assetIntel";
import { HISTORY_RANGES } from "@/types/assetIntel";
import { completeDays, computeExecutionPlan, computeScenarios, computeScore, computeTechnicals } from "./analysis";
import { BENCHMARKS, CRYPTO_ASSETS, getSectorMeta, resolveMeta, type AssetMeta } from "./assets";
import { cached, invalidateKey, invalidatePrefix, peekCache } from "./cache";
import { formatDateHe } from "./format";
import { applyDeal, dealFor, dealInfo } from "./deals";
import { pctChangeOver, rollingChange, toWeekly } from "./indicators";
import { fullSupply } from "./supply";
import { APP_VERSION } from "./version";
import { alignToLastSession } from "./lastSession";
import {
  fetchBtcDominance,
  fetchCryptoHistory,
  fetchEquityFundamentals,
  fetchEquityHistory,
  fetchFearGreed,
  getCoinMarket,
  getEquityQuotes,
  getHistoryCached,
  toHistorySeries,
  type RawHistory,
} from "./marketData";
import { isMockMode } from "./mock";
import { getEarnings } from "./earnings";
import { peakFromAth, peakFromCandles } from "./peak";
import { btcCorrelation, marketBehavior, type BtcLink, type MarketBehavior } from "./correlation";
import { fetchNewsHeadlines, filterVideosFor, getAllChannelVideos, toBriefs } from "./news";
import { currentSlotId } from "./schedule";
import { recordHealth } from "./serverHealth";
import { isQuotePage } from "./headlineHe";
import { summarizeNewsHe, youtubeTakeawaysHe } from "./summarize";

const SLOT_TTL = 13 * 3600_000;

/* ----------------------------- News & YouTube digests ----------------------------- */

export async function getNewsDigest(
  key: string,
  label: string,
  query: string,
  force = false,
): Promise<{ news: DailyNews; origin: DataOrigin }> {
  const slot = currentSlotId();
  try {
    const r = await cached(
      `news3:${key}:${slot}`,
      SLOT_TTL,
      async (): Promise<DailyNews> => {
        // Quote pages are dropped; ask for a few extra so the list still has up to 8 real headlines.
        const headlines = (await fetchNewsHeadlines(query, 20)).filter((h) => !isQuotePage(h.title)).slice(0, 8);
        const s = await summarizeNewsHe(label, headlines);
        return { headlines, summary_he: s.bullets, summary_origin: s.origin, generated_at: new Date().toISOString() };
      },
      { force, persist: true },
    );
    const origin: DataOrigin = isMockMode() ? "demo" : r.status === "live" ? "live" : "cached";
    recordHealth("news_and_youtube", r.status === "stale" ? "stale" : r.status);
    return { news: r.value, origin };
  } catch (err) {
    console.error(`[news] ${key} failed: ${(err as Error).message}`);
    recordHealth("news_and_youtube", "stale", undefined, "לא הצלחנו למשוך חדשות כרגע. ננסה שוב ברענון הבא.");
    return {
      news: { headlines: [], summary_he: ["החדשות לא זמינות כרגע. נסו לרענן מאוחר יותר."], summary_origin: "none", generated_at: new Date().toISOString() },
      origin: "unavailable",
    };
  }
}

export async function getYoutubeDigest(
  key: string,
  keywords: string[],
  focus: "crypto" | "equity",
  force = false,
): Promise<{ briefs: YoutubeBrief[]; origin: DataOrigin }> {
  const slot = currentSlotId();
  try {
    const r = await cached(
      `ytbrief:${key}:${slot}`,
      SLOT_TTL,
      async () => {
        const all = await getAllChannelVideos();
        const picked = filterVideosFor(all.videos, keywords, focus, 4);
        const takeaways = await youtubeTakeawaysHe(picked);
        return { briefs: toBriefs(picked, takeaways), failed: all.failed };
      },
      { force, persist: true },
    );
    if (r.value.failed.length) {
      recordHealth("news_and_youtube", "fallback", undefined, `חלק מערוצי היוטיוב לא זמינים כרגע (${r.value.failed.join(", ")}). מוצגים הערוצים האחרים.`);
    }
    return { briefs: r.value.briefs, origin: isMockMode() ? "demo" : r.status === "live" ? "live" : "cached" };
  } catch {
    return { briefs: [], origin: "unavailable" };
  }
}

/** "Lite" builds (watchlist digests) skip news, YouTube and their Claude calls: only prices and technicals are needed. */
async function skippedNews(): Promise<{ news: DailyNews; origin: DataOrigin }> {
  return { news: { headlines: [], summary_he: [], summary_origin: "none", generated_at: new Date().toISOString() }, origin: "unavailable" };
}
async function skippedYoutube(): Promise<{ briefs: YoutubeBrief[]; origin: DataOrigin }> {
  return { briefs: [], origin: "unavailable" };
}

/* ----------------------------- Helpers ----------------------------- */

function benchmarkFrom(raw: RawHistory, ticker: string, label_he: string): BenchmarkSeries {
  const series = toHistorySeries(raw);
  const history = {} as BenchmarkSeries["history"];
  for (const r of HISTORY_RANGES) history[r] = series[r].map((c) => ({ timestamp: c.timestamp, close: c.close }));
  return { ticker, label_he, history };
}

async function loadBenchmark(assetType: AssetType, selfTicker: string, force: boolean): Promise<BenchmarkSeries | null> {
  try {
    if (assetType === "crypto" && selfTicker !== "BTC") {
      const btc = resolveMeta("BTC", "crypto");
      const { raw } = await getHistoryCached("crypto:BTC", () => fetchCryptoHistory(btc), force);
      return benchmarkFrom(raw, "BTC", BENCHMARKS.crypto.label_he);
    }
    const { raw } = await getHistoryCached("eq:^GSPC", () => fetchEquityHistory("^GSPC"), force);
    return benchmarkFrom(raw, "^GSPC", BENCHMARKS.equity.label_he);
  } catch {
    return null;
  }
}

/** How closely an equity / sector follows Bitcoin over the last 90 days (null when not enough data). */
async function loadBtcLink(daily: Candle[], force: boolean): Promise<BtcLink | null> {
  if (daily.length < 2) return null;
  try {
    const btc = resolveMeta("BTC", "crypto");
    const { raw } = await getHistoryCached("crypto:BTC", () => fetchCryptoHistory(btc), force);
    return btcCorrelation(daily, raw.daily);
  } catch {
    return null;
  }
}

/** How the asset moves with its market: coins vs Bitcoin, Bitcoin / stocks / sectors vs the S&P 500 (90 days). */
async function loadBehavior(daily: Candle[], ref: MarketBehavior["ref"], force: boolean): Promise<MarketBehavior | null> {
  if (daily.length < 2) return null;
  try {
    const { raw } =
      ref === "BTC"
        ? await getHistoryCached("crypto:BTC", () => fetchCryptoHistory(resolveMeta("BTC", "crypto")), force)
        : await getHistoryCached("eq:^GSPC", () => fetchEquityHistory("^GSPC"), force);
    return marketBehavior(daily, raw.daily, ref);
  } catch {
    return null;
  }
}

function historyNote(daily: Candle[]): string | null {
  if (daily.length === 0) return "אין כרגע נתוני היסטוריה זמינים לנכס הזה.";
  const first = daily[0].timestamp * 1000;
  if (Date.now() - first < 360 * 86400_000) {
    return `יש נתונים רק מ-${formatDateHe(first)}, ולכן בכל הטווחים מוצג כל המידע הזמין.`;
  }
  return null;
}

function nthWeekdayOfMonth(year: number, month: number, weekday: number, n: number): Date {
  const d = new Date(Date.UTC(year, month, 1));
  const offset = (weekday - d.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(year, month, 1 + offset + (n - 1) * 7));
}

function lastWeekdayOfMonth(year: number, month: number, weekday: number): Date {
  const d = new Date(Date.UTC(year, month + 1, 0));
  const offset = (d.getUTCDay() - weekday + 7) % 7;
  return new Date(Date.UTC(year, month + 1, -offset));
}

/** Calendar-derived events (deterministic, no guessing): monthly options expiries. */
function calendarEvents(assetType: AssetType): UpcomingEvent[] {
  const now = new Date();
  const out: UpcomingEvent[] = [];
  for (let k = 0; k < 2; k++) {
    const y = now.getUTCFullYear() + Math.floor((now.getUTCMonth() + k) / 12);
    const m = (now.getUTCMonth() + k) % 12;
    const d =
      assetType === "crypto" ? lastWeekdayOfMonth(y, m, 5) : nthWeekdayOfMonth(y, m, 5, 3);
    if (d.getTime() < now.getTime() - 86400_000) continue;
    out.push({
      date: d.toISOString().slice(0, 10),
      kind: "event",
      source: assetType === "crypto" ? "לוח פקיעות חודשי (Deribit)" : "לוח פקיעות חודשי (בורסות ארה\"ב)",
      title_he:
        assetType === "crypto"
          ? "פקיעת אופציות חודשית על קריפטו. ביום כזה המחיר לפעמים קופץ."
          : "פקיעת אופציות חודשית. ביום כזה המחזור גבוה, ויש לפעמים תנודתיות.",
    });
    if (out.length >= 1) break;
  }
  return out;
}

function emptyFundamentals(daily: Candle[]): Fundamentals {
  const lastYear = daily.slice(-252);
  return {
    revenue_growth_yoy_pct: null,
    gross_margin_pct: null,
    net_margin_pct: null,
    eps_ttm: null,
    beta: null,
    week52_high: lastYear.length ? Math.max(...lastYear.map((c) => c.high)) : null,
    week52_low: lastYear.length ? Math.min(...lastYear.map((c) => c.low)) : null,
    dividend_yield_pct: null,
  };
}

interface CoreParts {
  ticker: string;
  asset_type: AssetType;
  meta: Pick<AssetMeta, "name" | "name_he" | "sector" | "industry" | "moat_notes">;
  raw: RawHistory;
  historyStale: boolean;
  price: number | null;
  change: number | null;
  valuationExtras: Omit<Valuation, "current_price" | "change_24h_pct">;
  fundamentals: Fundamentals | null;
  onchain: OnchainMarket | null;
  market_cap: number | null;
  sentimentExtras: {
    analyst_target_mean: number | null;
    next_earnings_date: string | null;
    /** Who provided next_earnings_date (shown as the event source). */
    earnings_source?: string;
    fear_greed_index: AssetIntelPayload["sentiment_and_catalysts"]["fear_greed_index"];
  };
  news: { news: DailyNews; origin: DataOrigin };
  youtube: { briefs: YoutubeBrief[]; origin: DataOrigin };
  benchmark: BenchmarkSeries | null;
  constituents?: SectorConstituent[];
  priceOrigin: DataOrigin;
  fundamentalsOrigin: DataOrigin;
}

function assemble(p: CoreParts): AssetIntelPayload {
  const daily = p.raw.daily;
  const history: HistorySeries = toHistorySeries(p.raw);
  const technicals = computeTechnicals(daily, p.asset_type);
  const score = computeScore(technicals, daily, completeDays(daily, p.asset_type));
  const price = p.price ?? daily[daily.length - 1]?.close ?? null;
  const plan = computeExecutionPlan(technicals, score, price, p.asset_type);
  const scenarios = computeScenarios(price, technicals, score);

  const events: UpcomingEvent[] = [];
  if (p.sentimentExtras.next_earnings_date) {
    events.push({
      date: p.sentimentExtras.next_earnings_date,
      kind: "earnings",
      source: p.sentimentExtras.earnings_source ?? "Finnhub",
      title_he: "דוח רבעוני. החברה מפרסמת תוצאות, ובדרך כלל המחיר זז בחדות סביב הדוח.",
    });
  }
  events.push(...calendarEvents(p.asset_type === "sector" ? "equity" : p.asset_type));

  const catalysts = p.news.news.summary_origin !== "none" ? p.news.news.summary_he.slice(0, 3) : [];
  const target = p.sentimentExtras.analyst_target_mean;

  return {
    ticker: p.ticker,
    last_updated: new Date().toISOString(),
    asset_type: p.asset_type,
    profile: { ...p.meta, market_cap: p.market_cap },
    fundamentals: p.fundamentals,
    onchain_market: p.onchain,
    valuation: { current_price: price, change_24h_pct: p.change, ...p.valuationExtras },
    technicals,
    sentiment_and_catalysts: {
      analyst_target_mean: target,
      upside_potential_pct: target && price ? ((target - price) / price) * 100 : null,
      short_interest_pct: null,
      next_earnings_date: p.sentimentExtras.next_earnings_date,
      catalysts,
      upcoming_events: events.sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9")),
      fear_greed_index: p.sentimentExtras.fear_greed_index,
      reddit_buzz_he: null,
    },
    execution_plan: plan,
    history,
    scenarios,
    daily_news: p.news.news,
    youtube_briefs: p.youtube.briefs,
    constituents: p.constituents,
    benchmark: p.benchmark,
    history_note_he: historyNote(daily),
    data_sources: {
      prices: p.priceOrigin,
      history: p.historyStale ? "cached" : p.raw.origin,
      fundamentals: p.fundamentalsOrigin,
      news: p.news.origin,
      youtube: p.youtube.origin,
    },
    is_demo: isMockMode(),
  };
}

const NO_VALUATION_EXTRAS = { pe_trailing: null, pe_forward: null, peg_ratio: null, ps_ratio: null, ev_to_ebitda: null };

/* ----------------------------- Crypto ----------------------------- */

const OWN_COINS = CRYPTO_ASSETS.map((a) => a.coingecko_id).filter((x): x is string => !!x);

async function buildCrypto(meta: AssetMeta, force: boolean, lite = false): Promise<AssetIntelPayload> {
  const [hist, market, dominance, fng, news, youtube, benchmark] = await Promise.all([
    getHistoryCached(`crypto:${meta.ticker}`, () => fetchCryptoHistory(meta), force),
    meta.coingecko_id && !isMockMode()
      ? getCoinMarket(meta.coingecko_id, OWN_COINS).catch(() => null)
      : Promise.resolve(null),
    isMockMode() ? Promise.resolve(null) : fetchBtcDominance(),
    fetchFearGreed(),
    lite ? skippedNews() : getNewsDigest(meta.ticker, meta.name, meta.news_query, force),
    lite ? skippedYoutube() : getYoutubeDigest(meta.ticker, [meta.ticker, meta.name], "crypto", force),
    loadBenchmark("crypto", meta.ticker, force),
  ]);

  const daily = hist.raw.daily;
  const behavior = await loadBehavior(daily, meta.ticker === "BTC" ? "SPX" : "BTC", force);
  const lastClose = daily[daily.length - 1]?.close ?? null;
  const price = market?.current_price ?? lastClose;
  const change = market?.price_change_percentage_24h ?? rollingChange(daily, 1);
  const change_7d_pct = market?.price_change_percentage_7d_in_currency ?? rollingChange(daily, 7);
  // CoinGecko's own full value leaves out coins that were not mined yet (Bitcoin, Zcash), so it is computed here.
  const full = fullSupply(meta.coingecko_id, market?.max_supply, market?.total_supply);

  const domNote =
    dominance !== null
      ? meta.ticker === "BTC"
        ? `ביטקוין מהווה כרגע כ-${dominance.toFixed(1)}% משווי כל שוק הקריפטו. ככל שהאחוז עולה, כסף עובר ממטבעות אחרים לביטקוין.`
        : `ביטקוין מהווה כרגע כ-${dominance.toFixed(1)}% מהשוק. כשהאחוז יורד, זה בדרך כלל זמן טוב יותר למטבעות האחרים.`
      : "נתון הדומיננטיות של ביטקוין לא זמין כרגע.";

  const payload = assemble({
    ticker: meta.ticker,
    asset_type: "crypto",
    meta,
    raw: hist.raw,
    historyStale: hist.stale,
    price,
    change,
    valuationExtras: NO_VALUATION_EXTRAS,
    fundamentals: null,
    onchain: {
      circulating_supply: market?.circulating_supply ?? null,
      max_supply: market?.max_supply ?? null,
      total_supply: market?.total_supply ?? null,
      fdv: full && price ? full * price : (market?.fully_diluted_valuation ?? null),
      volume_24h: market?.total_volume ?? null,
      market_cap_rank: market?.market_cap_rank ?? null,
      btc_dominance_note: domNote,
    },
    market_cap: market?.market_cap ?? null,
    sentimentExtras: { analyst_target_mean: null, next_earnings_date: null, fear_greed_index: fng },
    news,
    youtube,
    benchmark,
    priceOrigin: isMockMode() ? "demo" : market ? "live" : lastClose !== null ? "fallback" : "unavailable",
    fundamentalsOrigin: isMockMode() ? "demo" : market ? "live" : "unavailable",
  });
  const peak = peakFromAth(market?.ath, market?.ath_date, price) ?? peakFromCandles(hist.raw.weekly, daily, price);
  return { ...payload, behavior, peak, change_7d_pct };
}

/* ----------------------------- Equity ----------------------------- */

async function buildEquity(meta: AssetMeta, force: boolean, lite = false): Promise<AssetIntelPayload> {
  const symbol = meta.yahoo_symbol ?? meta.ticker;
  const [hist, quotes, fund, news, youtube, benchmark, earnings] = await Promise.all([
    getHistoryCached(`eq:${symbol}`, () => fetchEquityHistory(symbol), force),
    getEquityQuotes([symbol]),
    fetchEquityFundamentals(symbol).catch(() => null),
    lite ? skippedNews() : getNewsDigest(meta.ticker, meta.name, meta.news_query, force),
    lite ? skippedYoutube() : getYoutubeDigest(meta.ticker, [meta.ticker, meta.name], "equity", force),
    loadBenchmark("equity", meta.ticker, force),
    lite ? Promise.resolve(null) : getEarnings(symbol),
  ]);
  const q = quotes.quotes[0];
  const earningsDate = fund?.next_earnings_date ?? earnings?.next_date ?? null;
  const earningsSource = fund?.next_earnings_date
    ? "Finnhub"
    : earnings?.date_basis === "projected"
      ? "הערכה שלנו לפי הדוח הקודם"
      : earnings?.date_basis === "vendor_estimate"
        ? "ספק הנתונים (תאריך משוער)"
        : "ספק הנתונים";
  const daily = hist.raw.daily;
  const price = q?.price ?? daily[daily.length - 1]?.close ?? null;
  const change = q?.change_24h_pct ?? pctChangeOver(daily.map((c) => c.close), 1);
  const base = emptyFundamentals(daily);
  const [btc_link, behavior] = await Promise.all([lite ? null : loadBtcLink(daily, force), loadBehavior(daily, "SPX", force)]);

  const payload = assemble({
    ticker: meta.ticker,
    asset_type: "equity",
    meta,
    raw: hist.raw,
    historyStale: hist.stale,
    price,
    change,
    valuationExtras: {
      pe_trailing: fund?.pe_trailing ?? null,
      pe_forward: null,
      peg_ratio: fund?.peg_ratio ?? null,
      ps_ratio: fund?.ps_ratio ?? null,
      ev_to_ebitda: fund?.ev_to_ebitda ?? null,
    },
    fundamentals: { ...base, ...Object.fromEntries(Object.entries(fund?.fundamentals ?? {}).filter(([, v]) => v !== null)) },
    onchain: null,
    market_cap: fund?.market_cap ?? null,
    sentimentExtras: {
      analyst_target_mean: fund?.analyst_target_mean ?? null,
      next_earnings_date: earningsDate,
      earnings_source: earningsSource,
      fear_greed_index: null,
    },
    news,
    youtube,
    benchmark,
    priceOrigin: q?.origin ?? "unavailable",
    fundamentalsOrigin: fund ? fund.origin : isMockMode() ? "demo" : "unavailable",
  });
  const [aligned] = alignToLastSession([daily], [q]);
  const full = {
    ...payload,
    btc_link,
    behavior,
    peak: peakFromCandles(hist.raw.weekly, daily, price),
    change_7d_pct: aligned ? pctChangeOver(aligned.map((c) => c.close), 5) : null,
    partial: hist.stale || !aligned,
  };
  const deal = dealFor(meta.ticker);
  if (!deal) return full;
  const other = deal.target === meta.ticker ? deal.acquirer : deal.target;
  const otherPrice = await getEquityQuotes([other]).then((r) => r.quotes[0]?.price ?? null).catch(() => null);
  return applyDeal(full, dealInfo(deal, meta.ticker, price, otherPrice));
}

/* ----------------------------- Sector ----------------------------- */

/** Equal-weight index (base 100) over dates common to all constituents. */
export function equalWeightIndex(series: Candle[][]): Candle[] {
  const valid = series.filter((s) => s.length > 0);
  if (valid.length === 0) return [];
  const dayKey = (t: number) => Math.floor(t / 86400);
  const maps = valid.map((s) => new Map(s.map((c) => [dayKey(c.timestamp), c])));
  const commonDays = [...maps[0].keys()].filter((d) => maps.every((m) => m.has(d))).sort((a, b) => a - b);
  if (commonDays.length === 0) return [];
  const bases = maps.map((m) => m.get(commonDays[0])!.close);
  return commonDays.map((d) => {
    let o = 0, h = 0, l = 0, c = 0, v = 0;
    maps.forEach((m, i) => {
      const k = m.get(d)!;
      o += k.open / bases[i];
      h += k.high / bases[i];
      l += k.low / bases[i];
      c += k.close / bases[i];
      v += k.volume;
    });
    const n = maps.length;
    return { timestamp: d * 86400, open: (o / n) * 100, high: (h / n) * 100, low: (l / n) * 100, close: (c / n) * 100, volume: v };
  });
}

async function buildSector(sectorId: string, force: boolean, lite = false): Promise<AssetIntelPayload> {
  const sector = getSectorMeta(sectorId);
  if (!sector) throw new Error(`unknown sector ${sectorId}`);
  const metas = sector.constituents.map((t) => resolveMeta(t, "equity"));

  const [hists, quotes, news, youtube, benchmark] = await Promise.all([
    Promise.all(
      metas.map((m) =>
        getHistoryCached(`eq:${m.ticker}`, () => fetchEquityHistory(m.ticker), force).catch(() => null),
      ),
    ),
    getEquityQuotes(metas.map((m) => m.ticker)),
    lite ? skippedNews() : getNewsDigest(sector.id, sector.name_en, sector.news_query, force),
    lite ? skippedYoutube() : getYoutubeDigest(sector.id, [...sector.constituents, sector.name_en.split(" ")[0]], "equity", force),
    loadBenchmark("sector", sector.id, force),
  ]);

  const dailySeries = hists.map((h) => h?.raw.daily ?? []);
  // All members must end on the same session, or the index mixes different weeks.
  const aligned = alignToLastSession(dailySeries, quotes.quotes);
  const usable = aligned.filter((s): s is Candle[] => !!s);
  const enough = usable.length >= 0.7 * metas.length;
  const weeklySeries = hists.map((h) => (h ? (h.raw.weekly.length ? h.raw.weekly : (toWeekly(h.raw.daily) as Candle[])) : []));
  const daily = equalWeightIndex(enough ? usable : dailySeries);
  const weekly = equalWeightIndex(weeklySeries);

  const constituents: SectorConstituent[] = metas.map((m, i) => {
    const q = quotes.quotes[i];
    const closes = dailySeries[i].map((c) => c.close);
    return {
      ticker: m.ticker,
      name: m.name_he,
      price: q?.price ?? closes[closes.length - 1] ?? null,
      change_24h_pct: q?.change_24h_pct ?? pctChangeOver(closes, 1),
      change_1y_pct: pctChangeOver(closes, Math.min(252, closes.length - 1)),
    };
  });
  const changes = constituents.map((c) => c.change_24h_pct).filter((x): x is number => x !== null);
  const avgChange = changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : null;
  const anyHistoryOrigin: DataOrigin = hists.find((h) => h)?.raw.origin ?? "unavailable";
  const [btc_link, behavior] = await Promise.all([lite ? null : loadBtcLink(daily, force), loadBehavior(daily, "SPX", force)]);

  const payload = assemble({
    ticker: sector.id,
    asset_type: "sector",
    meta: {
      name: sector.name_en,
      name_he: sector.name_he,
      sector: sector.name_he,
      industry: `סל שווה-משקל של ${sector.constituents.length} מניות וקרנות`,
      moat_notes: sector.description_he,
    },
    raw: { daily, weekly, origin: anyHistoryOrigin },
    historyStale: hists.some((h) => h?.stale),
    price: daily[daily.length - 1]?.close ?? null,
    change: avgChange,
    valuationExtras: NO_VALUATION_EXTRAS,
    fundamentals: null,
    onchain: null,
    market_cap: null,
    sentimentExtras: { analyst_target_mean: null, next_earnings_date: null, fear_greed_index: null },
    news,
    youtube,
    benchmark,
    constituents,
    priceOrigin: quotes.allFailed ? "unavailable" : quotes.quotes[0]?.origin ?? "unavailable",
    fundamentalsOrigin: "unavailable",
  });
  return {
    ...payload,
    btc_link,
    behavior,
    peak: peakFromCandles(weekly, daily, payload.valuation.current_price),
    change_7d_pct: enough ? pctChangeOver(daily.map((c) => c.close), 5) : null,
    partial: usable.length < metas.length || hists.some((h) => !h || h.stale),
  };
}

/* ----------------------------- On-demand AI summary ----------------------------- */

/**
 * Claude summary of the asset's news and expert videos, built only on explicit user request.
 * Reuses the (rule-based) intel payload for the headlines and picked videos; a successful result
 * is cached per slot so repeated taps do not call Claude again.
 */
export async function buildAiSummary(ticker: string, assetType: AssetType, coingeckoId?: string): Promise<AiSummaryPayload> {
  const key = `ai:${assetType}:${ticker}:${coingeckoId ?? ""}:${currentSlotId()}`;
  const r = await cached(key, SLOT_TTL, async (): Promise<AiSummaryPayload> => {
    const intel = await buildAssetIntel(ticker, assetType, { coingeckoId });
    const label = assetType === "sector" ? (getSectorMeta(ticker)?.name_en ?? ticker) : resolveMeta(ticker, assetType, coingeckoId).name;
    const ids = new Set(intel.youtube_briefs.map((b) => b.video_id));
    const [news, takeaways] = await Promise.all([
      summarizeNewsHe(label, intel.daily_news.headlines, true),
      ids.size
        ? getAllChannelVideos().then((all) => youtubeTakeawaysHe(all.videos.filter((v) => ids.has(v.video_id)), true))
        : Promise.resolve(new Map<string, string>()),
    ]);
    return {
      ticker,
      news_summary_he: news.bullets,
      news_origin: news.origin,
      youtube_takeaways: Object.fromEntries(takeaways),
      generated_at: new Date().toISOString(),
    };
  }, { persist: true });
  // Do not keep a result where Claude produced nothing: the next tap should try again.
  if (r.value.news_origin !== "llm" && Object.keys(r.value.youtube_takeaways).length === 0) await invalidateKey(key);
  return r.value;
}

/* ----------------------------- Public entry ----------------------------- */

export interface BuildOptions {
  coingeckoId?: string;
  force?: boolean;
  /** Prices + technicals only (no news / YouTube / Claude calls). Used by the watchlist digest. */
  lite?: boolean;
}

/** A new app version may calculate differently, so it never reads an analysis saved by an older one. */
const RULES = APP_VERSION;

/**
 * Full intel payload. Analysis-heavy parts (technicals, scenarios, news, YouTube) are cached per
 * twice-daily slot (08:00 / 17:00 Asia/Jerusalem); `force` rebuilds immediately.
 */
export async function buildAssetIntel(ticker: string, assetType: AssetType, opts: BuildOptions = {}): Promise<AssetIntelPayload> {
  const slot = currentSlotId();
  const fullKey = `intel:${assetType}:${ticker}:${opts.coingeckoId ?? ""}:${slot}:${RULES}`;
  const key = opts.lite ? `intel-lite:${assetType}:${ticker}:${opts.coingeckoId ?? ""}:${slot}:${RULES}` : fullKey;
  if (opts.lite && !opts.force) {
    // A full build already has everything a lite one needs.
    const full = peekCache<AssetIntelPayload>(fullKey);
    if (full && !full.value.partial && Date.now() - full.storedAt < SLOT_TTL) return full.value;
  }
  if (opts.force) {
    invalidatePrefix(`intel:${assetType}:${ticker}:`);
    invalidatePrefix(`intel-lite:${assetType}:${ticker}:`);
    invalidatePrefix(`news3:${ticker}:`);
    invalidatePrefix(`ytbrief:${ticker}:`);
  }
  const r = await cached(
    key,
    SLOT_TTL,
    async () => {
      const lite = !!opts.lite;
      if (assetType === "sector") return buildSector(ticker, !!opts.force, lite);
      const meta = resolveMeta(ticker, assetType, opts.coingeckoId);
      return assetType === "crypto" ? buildCrypto(meta, !!opts.force, lite) : buildEquity(meta, !!opts.force, lite);
    },
    // Built from an incomplete history: try again soon, not only at the next slot.
    { force: opts.force, persist: true, ttlOf: (v) => ((v as AssetIntelPayload).partial ? 10 * 60_000 : SLOT_TTL) },
  );
  return r.value;
}

