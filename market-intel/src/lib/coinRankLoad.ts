import "server-only";
import { cached } from "./cache";
import { BASE_IDS, buildStrong, gainerReasons, gainerWarning, pastWeek, pickGainers, pickHeadline, SCORE_VERSION, weekOf, withNotes, type CoinHeadline, type CoinsPayload, type Gainer, type MarketRow, type PastWeek, type StrongRecord, type Usage } from "./coinRank";
import { headlineTopicsHe, isQuotePage } from "./headlineHe";
import { fetchJson } from "./http";
import { kv } from "./kv";
import { coingeckoHeaders, fetchBinanceKlines } from "./marketData";
import { fetchNewsHeadlines } from "./news";

const CG = "https://api.coingecko.com/api/v3";
const H = 3600_000;
const DAY = 24 * H;

/* ----------------------------- Sources ----------------------------- */

const MARKET_QUERY = "vs_currency=usd&order=market_cap_desc&per_page=250&page=1&price_change_percentage=7d,30d,200d,1y";

/** Only the fields we use: the raw answer is about 300 KB. */
const slim = (r: MarketRow): MarketRow => ({
  id: r.id,
  symbol: r.symbol,
  name: r.name,
  current_price: r.current_price,
  market_cap: r.market_cap,
  market_cap_rank: r.market_cap_rank,
  total_volume: r.total_volume,
  fully_diluted_valuation: r.fully_diluted_valuation,
  circulating_supply: r.circulating_supply,
  total_supply: r.total_supply,
  max_supply: r.max_supply,
  ath_change_percentage: r.ath_change_percentage,
  ath_date: r.ath_date,
  atl_date: r.atl_date,
  price_change_percentage_7d_in_currency: r.price_change_percentage_7d_in_currency,
  price_change_percentage_30d_in_currency: r.price_change_percentage_30d_in_currency,
  price_change_percentage_200d_in_currency: r.price_change_percentage_200d_in_currency,
  price_change_percentage_1y_in_currency: r.price_change_percentage_1y_in_currency,
});

async function markets(): Promise<{ rows: MarketRow[]; at: number }> {
  const r = await cached(
    "coins:markets",
    30 * 60_000,
    async () => {
      const rows = await fetchJson<MarketRow[]>(`${CG}/coins/markets?${MARKET_QUERY}`, { headers: coingeckoHeaders(), timeoutMs: 12_000 });
      if (!Array.isArray(rows) || rows.length < 100) throw new Error("short market list");
      return rows.map(slim);
    },
    { persist: true, keepLastGood: true, maxStaleMs: DAY },
  );
  return { rows: r.value, at: r.storedAt };
}

async function categoryIds(category: string): Promise<string[]> {
  const r = await cached(
    `coins:cat:${category}`,
    7 * DAY,
    async () => (await fetchJson<Array<{ id: string }>>(`${CG}/coins/markets?vs_currency=usd&category=${category}&order=market_cap_desc&per_page=250&page=1`, { headers: coingeckoHeaders(), timeoutMs: 10_000 })).map((x) => x.id),
    { persist: true, keepLastGood: true, maxStaleMs: 60 * DAY },
  );
  return r.value;
}

/** Coins that copy another price. The name rules in isCopy() are the second net. */
const COPY_CATEGORIES = ["stablecoins", "wrapped-tokens", "bridged-tokens", "liquid-staking-tokens", "liquid-restaking-tokens", "asset-backed-tokens", "tokenized-stock", "tokenized-gold"];

interface Groups {
  copyIds: Set<string>;
  memeIds: Set<string>;
  exchangeIds: Set<string>;
  complete: boolean;
}

async function groups(): Promise<Groups> {
  const get = async (c: string): Promise<string[] | null> =>
    categoryIds(c).catch((err: Error) => {
      console.error(`[coins] category ${c}: ${err.message}`);
      return null;
    });
  // One at a time: the free quota is counted per minute.
  const meme = await get("meme-token");
  const exchange = await get("centralized-exchange-token-cex");
  const copies: Array<string[] | null> = [];
  for (const c of COPY_CATEGORIES) copies.push(await get(c));
  return {
    copyIds: new Set(copies.flatMap((x) => x ?? [])),
    memeIds: new Set(meme ?? []),
    exchangeIds: new Set(exchange ?? []),
    // The name rules cover a missing copy category; memes have no such second net.
    complete: !!meme && !!copies[0],
  };
}

interface LlamaRow {
  name: string;
  displayName?: string;
  protocolType?: string;
  linkedProtocols?: string[];
  total30d?: number | null;
}
interface LlamaChain {
  gecko_id: string | null;
  name: string;
  tvl: number;
}

/** CoinGecko ids whose product has another name on DefiLlama. */
const APP_NAME: Record<string, string> = {
  "lido-dao": "lido",
  "curve-dao-token": "curve finance",
  "pump-fun": "pump",
  "jupiter-exchange-solana": "jupiter",
  "aerodrome-finance": "aerodrome",
  "pancakeswap-token": "pancakeswap",
  "ether-fi": "ether.fi",
  "jito-governance-token": "jito",
};
const norm = (s: string) => s.toLowerCase().replace(/[\s._-]+/g, "").replace(/(dao|finance|protocol|exchange|fun)$/, "");

/** Fees, deposits and product revenue per coin (DefiLlama, free). Yearly = last 30 days × 365/30. */
async function usageMap(rows: MarketRow[]): Promise<Map<string, Usage>> {
  const FEES = "https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=";
  const r = await cached(
    "coins:usage",
    DAY,
    async () => {
      const [chains, fees, revenue] = await Promise.all([
        fetchJson<LlamaChain[]>("https://api.llama.fi/v2/chains", { timeoutMs: 15_000 }),
        fetchJson<{ protocols: LlamaRow[] }>(`${FEES}dailyFees`, { timeoutMs: 25_000 }),
        fetchJson<{ protocols: LlamaRow[] }>(`${FEES}dailyRevenue`, { timeoutMs: 25_000 }),
      ]);
      const yearly = (v: number) => (v * 365) / 30;
      const feeOf = new Map(fees.protocols.filter((p) => p.protocolType === "chain" && typeof p.total30d === "number").map((p) => [p.name, yearly(p.total30d!)]));
      const chain: Record<string, { fees: number | null; tvl: number }> = {};
      for (const c of chains) {
        if (!c.gecko_id) continue;
        const f = feeOf.get(c.name) ?? null;
        const cur = (chain[c.gecko_id] ??= { fees: null, tvl: 0 });
        cur.tvl += c.tvl;
        if (f !== null) cur.fees = (cur.fees ?? 0) + f;
      }
      const app: Record<string, number> = {};
      for (const p of revenue.protocols) {
        if (p.protocolType === "chain" || typeof p.total30d !== "number") continue;
        // The first linked name is the product as a whole (Aave = Aave V2 + V3 + ...).
        const k = norm(p.linkedProtocols?.[0] ?? p.displayName ?? p.name);
        app[k] = (app[k] ?? 0) + yearly(p.total30d);
      }
      if (Object.keys(chain).length < 50 || Object.keys(app).length < 100) throw new Error("short usage data");
      return { chain, app };
    },
    { persist: true, keepLastGood: true, maxStaleMs: 14 * DAY },
  );
  const { chain, app } = r.value;
  return new Map(
    rows.map((x) => {
      const c = chain[x.id];
      const a = app[norm(APP_NAME[x.id] ?? x.name)];
      return [x.id, { chain_fees: c?.fees ?? null, tvl: c ? c.tvl : null, app_revenue: a ?? null }] as const;
    }),
  );
}

/* ----------------------------- Gainers ----------------------------- */

/** Trading in the last 7 days against the 7 before, from Binance. null when it is not traded there. */
async function volumeRatio(r: MarketRow): Promise<number | null> {
  if (!/^[a-z0-9]{2,12}$/i.test(r.symbol)) return null;
  const k = await fetchBinanceKlines(`${r.symbol.toUpperCase()}USDT`, "1d", 15);
  const last = k.at(-1);
  // Same ticker, different coin: the prices would not match.
  if (k.length < 15 || !last || !r.current_price || Math.abs(last.close / r.current_price - 1) > 0.15) return null;
  const sum = (xs: typeof k) => xs.reduce((s, c) => s + c.close * (c.volume ?? 0), 0);
  // Today is included: a jump often happens in the last hours.
  const before = sum(k.slice(-14, -7));
  return before > 0 ? sum(k.slice(-7)) / before : null;
}

/** The stock-market labels, adjusted: a coin is listed on an exchange, not issued; and a fall elsewhere in the title only confuses. */
const coinTopics = (title: string): string[] =>
  headlineTopicsHe(title, 4)
    .filter((t) => t !== "ירידה חדה")
    .map((t) => (t === "הנפקה" ? "רישום למסחר בבורסה" : t))
    .slice(0, 2);

async function headlineFor(r: MarketRow): Promise<CoinHeadline | null> {
  const c = await cached(
    `coins:news3:${r.id}`,
    6 * H,
    async () => {
      const items = (await fetchNewsHeadlines(`"${r.name}" ${r.symbol.toUpperCase()} crypto`, 25, "en", 7)).filter((i) => !isQuotePage(i.title));
      const h = pickHeadline(items, r.name, r.symbol);
      return { h: h ? { title: h.title, link: h.link, source: h.source, published_at: h.published_at, topics: coinTopics(h.title) } : null };
    },
    { persist: true },
  );
  return c.value.h;
}

async function gainers(rows: MarketRow[], g: Groups): Promise<Pick<CoinsPayload, "gainers" | "market">> {
  const picked = pickGainers(rows, g.copyIds);
  const market = { btc_7d: picked.btc_7d, median_7d: picked.median_7d, count: picked.count };
  const list = await Promise.all(
    picked.rows.map(async (r): Promise<Gainer> => {
      const [vol, headline] = await Promise.all([
        cached(`coins:vol2:${r.id}`, 6 * H, async () => ({ v: await volumeRatio(r).catch(() => null) }), { persist: true }).then((x) => x.value.v, () => null),
        headlineFor(r).catch(() => null),
      ]);
      return {
        id: r.id,
        symbol: r.symbol.toUpperCase(),
        name: r.name,
        rank: r.market_cap_rank,
        price: r.current_price,
        change_7d: r.price_change_percentage_7d_in_currency!,
        change_30d: r.price_change_percentage_30d_in_currency ?? null,
        market_cap: r.market_cap,
        reasons: gainerReasons(r, market, vol),
        headline,
        warning: gainerWarning(r),
      };
    }),
  );
  return { gainers: list, market };
}

/* ----------------------------- The weekly list and its history ----------------------------- */

const HISTORY_KEY = "coins/strong/history";
const KEEP_WEEKS = 160;

/** This week's list. Built once a week and then kept, so its results can be measured honestly. */
async function weeklyStrong(rows: MarketRow[], g: Groups): Promise<{ record: StrongRecord | null; provisional: boolean; history: StrongRecord[] }> {
  const now = new Date();
  const week = weekOf(now);
  const history = (await kv().get<StrongRecord[]>(HISTORY_KEY)) ?? [];
  const current = history.find((h) => h.week === week);
  if (current && current.version === SCORE_VERSION) return { record: current, provisional: false, history };

  const previous = history.filter((h) => h.week < week).at(-1) ?? null;
  const usage = await usageMap(rows).catch((err: Error) => {
    console.error(`[coins] usage: ${err.message}`);
    return null;
  });
  if (!usage) return { record: previous, provisional: false, history };
  const record = buildStrong({ rows, usage, copyIds: g.copyIds, memeIds: g.memeIds, exchangeIds: g.exchangeIds }, now, previous);
  if (!record) return { record: previous, provisional: false, history };
  if (!g.complete) return { record, provisional: true, history };
  const next = [...history.filter((h) => h.week !== week), record].sort((a, b) => a.week.localeCompare(b.week)).slice(-KEEP_WEEKS);
  await kv().set(HISTORY_KEY, next);
  return { record, provisional: false, history: next };
}

async function pricesFor(ids: string[], rows: MarketRow[]): Promise<Map<string, number>> {
  const out = new Map(rows.filter((r) => r.current_price).map((r) => [r.id, r.current_price!]));
  const missing = ids.filter((id) => !out.has(id)).sort();
  if (missing.length) {
    const r = await cached(`coins:old:${missing.join(",").slice(0, 300)}`, H, () =>
      fetchJson<MarketRow[]>(`${CG}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(missing.join(","))}&per_page=250`, { headers: coingeckoHeaders() }),
    ).catch(() => null);
    r?.value.forEach((x) => x.current_price && out.set(x.id, x.current_price));
  }
  return out;
}

export async function getCoins(): Promise<CoinsPayload> {
  const { rows, at } = await markets();
  const g = await groups();
  const [up, strong] = await Promise.all([
    gainers(rows, g),
    weeklyStrong(rows, g).catch((err: Error) => {
      console.error(`[coins] strong: ${err.message}`);
      return { record: null, provisional: false, history: [] as StrongRecord[] };
    }),
  ]);
  const week = weekOf(new Date());
  const past = strong.history.filter((h) => h.week < week);
  const price = await pricesFor([...new Set(past.flatMap((h) => h.coins.map((c) => c.id)))], rows);
  const shown = [...(strong.record?.coins.map((c) => c.id) ?? []), ...BASE_IDS];
  return {
    ...up,
    strong: strong.record && withNotes(strong.record),
    provisional: strong.provisional,
    prices: Object.fromEntries(shown.map((id) => [id, { price: price.get(id) ?? null, change_7d: rows.find((r) => r.id === id)?.price_change_percentage_7d_in_currency ?? null }])),
    history: past.map((h) => pastWeek(h, (id) => price.get(id) ?? null)).filter((x): x is PastWeek => !!x).reverse(),
    first_week_at: strong.history[0]?.made_at ?? null,
    updated_at: new Date(at).toISOString(),
  };
}

/** Hourly job: makes this week's list even when nobody opens the page. One storage read when it already exists. */
export async function ensureWeeklyCoins(): Promise<string> {
  const history = (await kv().get<StrongRecord[]>(HISTORY_KEY)) ?? [];
  const week = weekOf(new Date());
  if (history.some((h) => h.week === week && h.version === SCORE_VERSION)) return "exists";
  const { rows } = await markets();
  const r = await weeklyStrong(rows, await groups());
  return r.record?.week === week && !r.provisional ? "made" : "waiting for data";
}


