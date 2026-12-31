import { COIN_RISK } from "./coinNotes.ts";
import { formatCompact, formatPrice } from "./format.ts";
import { isoDate, zonedParts } from "./timeZones.ts";

/**
 * Two coin lists, by fixed rules (no AI):
 *  - weekly gainers of the whole market, with what can be checked about the reason;
 *  - the 10 strongest coins for 1–3 years, scored 0–100 from public data. BTC and ETH are shown apart as the base.
 * Pure logic only: loading is in coinRankLoad.ts.
 */

/** Bump when the scoring changes: the current week's list is then built again. */
export const SCORE_VERSION = 3;
export const TOP_N = 10;
export const BASE_IDS = ["bitcoin", "ethereum"] as const;

export interface MarketRow {
  id: string;
  symbol: string;
  name: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  fully_diluted_valuation: number | null;
  circulating_supply: number | null;
  total_supply: number | null;
  max_supply: number | null;
  ath_change_percentage?: number | null;
  ath_date?: string | null;
  atl_date?: string | null;
  price_change_percentage_7d_in_currency?: number | null;
  price_change_percentage_30d_in_currency?: number | null;
  price_change_percentage_200d_in_currency?: number | null;
  price_change_percentage_1y_in_currency?: number | null;
}

export interface CoinHeadline {
  title: string;
  link: string;
  source: string;
  published_at: string | null;
  topics: string[];
}

export interface Gainer {
  id: string;
  symbol: string;
  name: string;
  rank: number | null;
  price: number | null;
  change_7d: number;
  change_30d: number | null;
  market_cap: number | null;
  /** What can be said about the reason, most important first. */
  reasons: string[];
  headline: CoinHeadline | null;
  warning: string | null;
}

export type PartId = "size" | "usage" | "supply" | "resilience" | "strength";
export const PARTS: Record<PartId, { label: string; max: number; explain: string }> = {
  usage: { label: "שימוש אמיתי", max: 30, explain: "כמה משלמים כדי להשתמש ברשת או במוצר, וכמה כסף מופקד ברשת" },
  size: { label: "גודל ונזילות", max: 20, explain: "שווי השוק, וכמה נסחרים ביום" },
  supply: { label: "היצע", max: 20, explain: "איזה חלק מהמטבעות כבר בשוק" },
  resilience: { label: "עמידות", max: 15, explain: "כמה ירד מהשיא, והאם נסחר כבר לפני משבר 2022" },
  strength: { label: "כוח מול ביטקוין", max: 15, explain: "התשואה בחצי השנה ובשנה האחרונות מול ביטקוין" },
};
export const PART_ORDER: PartId[] = ["usage", "size", "supply", "resilience", "strength"];

/** Yearly numbers in USD. null = no public number was found. */
export interface Usage {
  /** Fees users pay to use the coin's own network. */
  chain_fees: number | null;
  /** Money deposited in apps on the network. */
  tvl: number | null;
  /** What the product behind the coin keeps from its fees (apps such as exchanges and lenders). */
  app_revenue: number | null;
}

export interface StrongCoin {
  id: string;
  symbol: string;
  name: string;
  /** Price when the list was made. */
  price: number;
  score: number;
  parts: Record<PartId, number>;
  why: string[];
  risks: string[];
  /** The first risk is the hand-written one. Missing on lists saved before 1.16.3. */
  noted?: boolean;
  exit: string;
  is_new?: boolean;
}

export interface StrongRecord {
  /** Sunday (Israel) that opens the week, YYYY-MM-DD. */
  week: string;
  version: number;
  made_at: string;
  btc_price: number;
  base: StrongCoin[];
  coins: StrongCoin[];
  /** Left since the previous week's list. */
  left: Array<{ id: string; symbol: string; name: string }>;
}

export interface PastWeek {
  week: string;
  made_at: string;
  /** Average change of the 10 coins since the list was made, in %. */
  avg_pct: number;
  btc_pct: number;
  /** Coins that still had a price. */
  counted: number;
}

export interface CoinsPayload {
  gainers: Gainer[];
  market: { btc_7d: number | null; median_7d: number | null; count: number };
  strong: StrongRecord | null;
  /** The list is temporary: a source was missing, so it was not saved as this week's list. */
  provisional: boolean;
  /** Prices now, by coin id, for the strong list and the base. */
  prices: Record<string, { price: number | null; change_7d: number | null }>;
  history: PastWeek[];
  first_week_at: string | null;
  updated_at: string;
}

/* ----------------------------- Filters ----------------------------- */

const COPY_NAME = /\b(wrapped|bridged|staked|restaked|staking|peg(ged)?|tokenized|xstock|ondo tokenized|treasury|treasuries|money market|liquidity fund|vault|binance-peg|savings)\b/i;
const STABLE_NAME = /\b(usd|eur|gbp|dollar|euro|stablecoin|tether|gold)\b|usd[a-z0-9]{0,3}$|^usd/i;

/** Follows another price (a dollar, gold, bitcoin...) instead of having its own. */
export function isCopy(r: MarketRow, copyIds: ReadonlySet<string>): boolean {
  if (copyIds.has(r.id) || COPY_NAME.test(r.name) || STABLE_NAME.test(r.symbol)) return true;
  const w = r.price_change_percentage_7d_in_currency;
  const m = r.price_change_percentage_30d_in_currency;
  const p = r.current_price ?? 0;
  // Hardly moves in a month: a dollar-like or interest-bearing token, whatever its name.
  if (typeof w === "number" && typeof m === "number" && Math.abs(w) < 0.6 && Math.abs(m) < 1.5) return true;
  return p > 0.98 && p < 1.02 && STABLE_NAME.test(r.name);
}

const MIN_VOLUME = 5_000_000;
/** Enough real trading, so the price is not moved by a few orders. */
export const tradesEnough = (r: MarketRow): boolean =>
  (r.total_volume ?? 0) >= MIN_VOLUME && (r.total_volume ?? 0) / (r.market_cap || Infinity) >= 0.003;

const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/* ----------------------------- Weekly gainers ----------------------------- */

export function pickGainers(rows: MarketRow[], copyIds: ReadonlySet<string>): { rows: MarketRow[]; btc_7d: number | null; median_7d: number | null; count: number } {
  const btc = rows.find((r) => r.id === "bitcoin")?.price_change_percentage_7d_in_currency ?? null;
  const real = rows.filter((r) => !isCopy(r, copyIds) && typeof r.price_change_percentage_7d_in_currency === "number");
  const up = real
    .filter((r) => tradesEnough(r) && r.price_change_percentage_7d_in_currency! > 0)
    .sort((a, b) => b.price_change_percentage_7d_in_currency! - a.price_change_percentage_7d_in_currency!)
    .slice(0, TOP_N);
  return { rows: up, btc_7d: btc, median_7d: median(real.map((r) => r.price_change_percentage_7d_in_currency!)), count: real.length };
}

/** Isolated left-to-right, so a minus sign stays next to its number in Hebrew text. */
const pct = (v: number, sign = false): string => {
  const d = Math.abs(v) < 10 ? 1 : 0;
  const n = Number(v.toFixed(d));
  return `\u2066${sign && n > 0 ? "+" : ""}${(n === 0 ? 0 : n).toFixed(d)}%\u2069`;
};
const abs = (v: number) => pct(Math.abs(v));

/** volumeRatio: this week's trading divided by the week before (null = unknown). */
export function gainerReasons(r: MarketRow, market: { btc_7d: number | null; median_7d: number | null }, volumeRatio: number | null): string[] {
  const c = r.price_change_percentage_7d_in_currency ?? 0;
  const out: string[] = [];
  const mid = market.median_7d;
  if (mid !== null) {
    if (mid > 2 && mid >= c * 0.5) out.push(`חלק גדול מהעלייה הוא של השוק כולו: גם המטבע האמצעי עלה ${pct(mid)}.`);
    else out.push("עלה הרבה יותר מהשוק, אז הסיבה כנראה קשורה אליו ולא לשוק כולו.");
  }
  if (volumeRatio !== null) {
    if (volumeRatio >= 1.3) out.push(`המסחר השבוע גדול פי ${volumeRatio.toFixed(1)} מהשבוע שלפניו: יש בו הרבה יותר עניין.`);
    else if (volumeRatio <= 0.8) out.push(`המסחר השבוע קטן ב-${abs((1 - volumeRatio) * 100)} מהשבוע שלפניו. עלייה בלי יותר מסחר נחשבת חלשה יותר.`);
    else out.push("המסחר השבוע דומה לשבוע שלפניו.");
  }
  const m = r.price_change_percentage_30d_in_currency;
  if (typeof m === "number") {
    if (m < 0) out.push(`זה תיקון אחרי ירידה: בחודש האחרון הוא עדיין ${pct(m)}.`);
    else if (m > c * 1.5 && m > 20) out.push(`העלייה התחילה עוד קודם: ${pct(m, true)} בחודש.`);
  }
  return out;
}

export function gainerWarning(r: MarketRow): string | null {
  const c = r.price_change_percentage_7d_in_currency ?? 0;
  const turnover = (r.total_volume ?? 0) / (r.market_cap || Infinity);
  if (c >= 40) return `זינוק חריג של ${abs(c)} בשבוע. אחרי עלייה כזו ירידות חדות נפוצות.`;
  if (turnover >= 0.5) return `ביממה נסחרו ${abs(turnover * 100)} מכל השווי שלו. זה סימן למסחר ספקולטיבי ולתנודות חדות.`;
  if ((r.market_cap ?? Infinity) < 250e6) return "מטבע קטן יחסית: קל להזיז את המחיר שלו לשני הכיוונים.";
  return null;
}

const NOISE = /\bconvert\b|\bconverter\b|predict|exchange rate|\bto (usd|eur|inr)\b|price today|prediction|forecast|could (reach|hit)|will (reach|hit)|presale|best (crypto|altcoin|coin)|top \d+|to (buy|watch)|price analysis|technical analysis|\d+x\b|how to buy|casino|airdrop guide/i;
const CAUSE = /\bwhy\b|launch|listing|lists?\b|etf|upgrade|mainnet|partner|acqui|buyback|burn|integrat|approv|unveil|hack|exploit|surge|soar|rall|jump|record|inflow|treasury/i;

/** The headline most likely to explain the move, or null. Predictions and ads are skipped. */
export function pickHeadline<T extends { title: string; published_at: string | null }>(items: T[], name: string, symbol: string): T | null {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const byName = new RegExp(`(^|[^A-Za-z0-9])${esc(name)}([^A-Za-z0-9]|$)`, "i");
  // A short ticker is often an ordinary word: it counts only in capitals.
  const bySymbol = new RegExp(`(^|[^A-Za-z0-9])\\$?${esc(symbol.toUpperCase())}([^A-Za-z0-9]|$)`);
  const ok = items.filter((i) => (byName.test(i.title) || (symbol.length >= 3 && bySymbol.test(i.title))) && !NOISE.test(i.title));
  return ok.find((i) => CAUSE.test(i.title)) ?? ok[0] ?? null;
}

/* ----------------------------- Strongest 10 ----------------------------- */

/** Linear points between two values, limited to 0..pts. */
const lin = (x: number, lo: number, hi: number, pts: number) => Math.max(0, Math.min(1, (x - lo) / (hi - lo))) * pts;
const log = (x: number) => Math.log10(Math.max(1, x));
const CRISIS = "2022-05-01";

const oldest = (r: MarketRow): string | null => [r.ath_date, r.atl_date].filter((d): d is string => !!d).sort()[0]?.slice(0, 10) ?? null;
export const inMarketShare = (r: MarketRow): number | null => {
  const full = BURNED.has(r.id) ? r.total_supply : (r.max_supply ?? r.total_supply);
  return r.circulating_supply && full ? Math.min(1, r.circulating_supply / full) : null;
};
/** Coins whose supply shrinks: the original maximum no longer says how many can still come. */
const BURNED = new Set(["binancecoin"]);
/** Renamed coins: the price history starts at the rename, but the project is older. */
const OLDER = new Set(["sky", "polygon-ecosystem-token", "render-token", "vaulta", "sonic-3"]);
const passedCrisis = (r: MarketRow): boolean => OLDER.has(r.id) || (oldest(r) ?? "9") < CRISIS;
const noCap = (r: MarketRow): boolean => !r.max_supply && !BURNED.has(r.id);
/** Return against bitcoin, in %: +20 = did 20% better. */
const versus = (c?: number | null, b?: number | null): number | null => (typeof c === "number" && typeof b === "number" ? ((1 + c / 100) / (1 + b / 100) - 1) * 100 : null);

export function scoreParts(r: MarketRow, u: Usage | undefined, btc: MarketRow): Record<PartId, number> {
  const chain = lin(log(u?.chain_fees ?? 0), 6, 8.7, 20) + lin(log(u?.tvl ?? 0), 7.7, 9.7, 10);
  const app = lin(log(u?.app_revenue ?? 0), 6, 8.5, 30);
  const share = inMarketShare(r);
  const y = versus(r.price_change_percentage_1y_in_currency, btc.price_change_percentage_1y_in_currency);
  const h = versus(r.price_change_percentage_200d_in_currency, btc.price_change_percentage_200d_in_currency);
  return {
    size: lin(log(r.market_cap ?? 0), 8.7, 11, 12) + lin(log(r.total_volume ?? 0), 7, 9.5, 8),
    usage: Math.max(chain, app),
    supply: share === null ? 0 : Math.min(noCap(r) ? 16 : 20, lin(share, 0.3, 1, 20)),
    resilience: lin(r.ath_change_percentage ?? -100, -95, -45, 9) + (passedCrisis(r) ? 6 : 0),
    strength: (y === null ? 0 : lin(y, -50, 75, 9)) + (h === null ? 0 : lin(h, -40, 50, 6)),
  };
}

export const totalOf = (p: Record<PartId, number>): number => Math.round(PART_ORDER.reduce((s, k) => s + p[k], 0));

function whyText(part: PartId, r: MarketRow, u: Usage | undefined, btc: MarketRow): string | null {
  const y = versus(r.price_change_percentage_1y_in_currency, btc.price_change_percentage_1y_in_currency);
  const share = inMarketShare(r);
  switch (part) {
    case "usage": {
      const bits: string[] = [];
      if (u?.app_revenue && u.app_revenue >= (u.chain_fees ?? 0)) bits.push(`המוצר מכניס כ-${formatCompact(u.app_revenue)} בשנה`);
      else if (u?.chain_fees) bits.push(`משתמשים משלמים כ-${formatCompact(u.chain_fees)} בשנה על שימוש ברשת`);
      if (u?.tvl && u.tvl >= 1e8) bits.push(`${bits.length ? "ו" : ""}מופקדים בה ${formatCompact(u.tvl)}`);
      return bits.length ? `יש בו שימוש אמיתי: ${bits.join(" ")}.` : null;
    }
    case "size":
      return `גדול וקל לקנות ולמכור: שווי ${formatCompact(r.market_cap)}, ונסחרים ${formatCompact(r.total_volume)} ביום.`;
    case "supply":
      if (share === null || share < 0.7) return null;
      if (noCap(r)) return `${share >= 0.995 ? "כל המטבעות הקיימים" : `${abs(share * 100)} מהמטבעות הקיימים`} כבר בשוק. אין תקרה קבועה, אז ייתכן שייווצרו עוד.`;
      if (share >= 0.995) return "כל המטבעות כבר בשוק, אז לא צפוי היצע חדש שילחץ על המחיר.";
      return share >= 0.9 ? `${abs(share * 100)} מהמטבעות כבר בשוק, אז אין הרבה היצע חדש שילחץ על המחיר.` : `רוב המטבעות (${abs(share * 100)}) כבר בשוק.`;
    case "resilience":
      if ((r.ath_change_percentage ?? -100) >= -70) return `החזיק טוב יחסית: ${abs(r.ath_change_percentage ?? 0)} מתחת לשיא${passedCrisis(r) ? ", וכבר עבר את משבר 2022" : ""}.`;
      return passedCrisis(r) ? "ותיק: כבר עבר את משבר 2022 ועדיין פעיל." : null;
    case "strength":
      return y !== null && y > 0 ? `בשנה האחרונה עשה טוב יותר מביטקוין, ב-${abs(y)}.` : null;
  }
}

function riskText(part: PartId, r: MarketRow, u: Usage | undefined, btc: MarketRow): string | null {
  const y = versus(r.price_change_percentage_1y_in_currency, btc.price_change_percentage_1y_in_currency);
  const share = inMarketShare(r);
  switch (part) {
    case "usage": {
      const best = Math.max(u?.chain_fees ?? 0, u?.app_revenue ?? 0);
      if (!u || (u.chain_fees === null && u.app_revenue === null)) return "לא מצאנו נתון ציבורי על הכנסות מהשימוש בו, אז קשה לדעת כמה באמת משתמשים.";
      return `השימוש קטן ביחס לשווי: כ-${formatCompact(best)} בשנה, מול שווי של ${formatCompact(r.market_cap)}.`;
    }
    case "size":
      return (r.market_cap ?? 0) < 5e9 ? `קטן יחסית (${formatCompact(r.market_cap)}), ולכן תנודתי יותר.` : null;
    case "supply":
      return share === null
        ? "אין תקרה או נתון ברור על כמות המטבעות, אז ייתכן היצע חדש."
        : `רק ${abs(share * 100)} מהמטבעות בשוק. השאר ייכנסו עם הזמן ועלולים ללחוץ על המחיר.`;
    case "resilience":
      return passedCrisis(r) ? `ירד ${abs(r.ath_change_percentage ?? 0)} מהשיא, ולא בטוח שיחזור אליו.` : "מטבע צעיר: לא מצאנו שנסחר לפני משבר 2022, אז לא יודעים איך יתנהג במשבר דומה.";
    case "strength":
      return y !== null && y < 0 ? `בשנה האחרונה עשה פחות טוב מביטקוין, ב-${abs(y)}.` : null;
  }
}

function explain(r: MarketRow, u: Usage | undefined, btc: MarketRow, parts: Record<PartId, number>, exchange: boolean): Pick<StrongCoin, "why" | "risks" | "noted"> {
  const share = (k: PartId) => parts[k] / PARTS[k].max;
  const isBtc = r.id === "bitcoin";
  const order = PART_ORDER.filter((k) => !(isBtc && k === "strength"));
  const why = [...order]
    .sort((a, b) => parts[b] - parts[a])
    .filter((k) => share(k) >= 0.45)
    .map((k) => whyText(k, r, u, btc))
    .filter((x): x is string => !!x)
    .slice(0, 3);
  const risks: string[] = COIN_RISK[r.id] ? [COIN_RISK[r.id]] : [];
  if (exchange && !risks.length) risks.push("קשור לבורסה אחת: בעיה בחברה או ברגולציה עליה תפגע ישר במטבע.");
  const lost = [...order]
    .sort((a, b) => PARTS[b].max - parts[b] - (PARTS[a].max - parts[a]))
    .filter((k) => share(k) < 0.7 && !(isBtc && k === "usage"))
    .map((k) => riskText(k, r, u, btc))
    .filter((x): x is string => !!x);
  risks.push(...lost);
  const paid = Math.max(u?.chain_fees ?? 0, u?.app_revenue ?? 0);
  if (risks.length < 2 && !isBtc && paid > 0 && r.market_cap && r.market_cap / paid > 100)
    risks.push(`יקר: השווי הוא פי ${Math.round(r.market_cap / paid).toLocaleString("en-US")} ממה שמשלמים בשנה על שימוש בו.`);
  if (!risks.length) risks.push("כמו כל מטבע, הוא יורד חזק כשביטקוין יורד.");
  return { why, risks: risks.slice(0, 2), noted: !!COIN_RISK[r.id] };
}

const upper = (s: string) => s.toUpperCase();

export interface StrongInput {
  rows: MarketRow[];
  usage: ReadonlyMap<string, Usage>;
  copyIds: ReadonlySet<string>;
  memeIds: ReadonlySet<string>;
  exchangeIds: ReadonlySet<string>;
}

export function buildStrong(input: StrongInput, now: Date, previous: StrongRecord | null): StrongRecord | null {
  const { rows, usage, copyIds, memeIds, exchangeIds } = input;
  const btc = rows.find((r) => r.id === "bitcoin");
  if (!btc?.current_price) return null;
  const base = (id: string): boolean => (BASE_IDS as readonly string[]).includes(id);
  const candidates = rows
    .filter(
      (r) =>
        !base(r.id) &&
        !isCopy(r, copyIds) &&
        !memeIds.has(r.id) &&
        !!r.current_price &&
        (r.market_cap ?? 0) >= 500e6 &&
        tradesEnough(r) &&
        // A 1–3 year view needs at least one year of prices.
        typeof r.price_change_percentage_1y_in_currency === "number",
    )
    .map((r) => {
      const parts = scoreParts(r, usage.get(r.id), btc);
      return { r, parts, raw: PART_ORDER.reduce((s, k) => s + parts[k], 0) };
    })
    .sort((a, b) => b.raw - a.raw);
  const picked = candidates.slice(0, TOP_N);
  if (picked.length < TOP_N) return null;
  const next = candidates[TOP_N];
  const bar = next ? Math.round(next.raw) : 0;
  const before = previous ? new Set(previous.coins.map((c) => c.id)) : null;

  const make = (r: MarketRow, parts: Record<PartId, number>, exit: string): StrongCoin => ({
    id: r.id,
    symbol: upper(r.symbol),
    name: r.name,
    price: r.current_price!,
    score: totalOf(parts),
    parts: Object.fromEntries(PART_ORDER.map((k) => [k, Math.round(parts[k])])) as Record<PartId, number>,
    ...explain(r, usage.get(r.id), btc, parts, exchangeIds.has(r.id)),
    exit,
  });
  const coins = picked.map(({ r, parts, raw }) => {
    const gap = Math.max(1, Math.round(raw) - bar);
    const lead = [...PART_ORDER].sort((a, b) => parts[b] - parts[a])[0];
    const drop = {
      usage: "ירידה גדולה בשימוש",
      size: "ירידה גדולה בשווי ובמסחר",
      supply: "שחרור של הרבה מטבעות חדשים",
      resilience: "ירידה חדה במחיר",
      strength: "תקופה ארוכה של חולשה מול ביטקוין",
    }[lead];
    const exit = next
      ? `${gap <= 3 ? "קרוב לגבול: ייצא" : "ייצא"} אם יאבד ${gap === 1 ? "נקודה אחת" : `כ-${gap} נקודות`}${gap <= 3 ? "" : `, למשל בגלל ${drop}`}. במקום ה-11 נמצא ${next.r.name} עם ${bar}.`
      : `ייצא בגלל ${drop}.`;
    return { ...make(r, parts, exit), ...(before && !before.has(r.id) ? { is_new: true } : {}) };
  });
  const now10 = new Set(coins.map((c) => c.id));
  return {
    week: weekOf(now),
    version: SCORE_VERSION,
    made_at: now.toISOString(),
    btc_price: btc.current_price,
    base: BASE_IDS.map((id) => rows.find((r) => r.id === id))
      .filter((r): r is MarketRow => !!r?.current_price)
      .map((r) => make(r, scoreParts(r, usage.get(r.id), btc), "")),
    coins,
    left: previous ? previous.coins.filter((c) => !now10.has(c.id)).map(({ id, symbol, name }) => ({ id, symbol, name })) : [],
  };
}

/** A saved list with today's hand-written risk in place of the one it was saved with. */
export function withNotes(rec: StrongRecord, notes: Readonly<Record<string, string>> = COIN_RISK): StrongRecord {
  const fresh = (c: StrongCoin): StrongCoin => {
    const note = notes[c.id];
    if (!note) return c;
    const rest = (c.noted ?? true) ? c.risks.slice(1) : c.risks;
    return { ...c, noted: true, risks: [note, ...rest].slice(0, 2) };
  };
  return { ...rec, base: rec.base.map(fresh), coins: rec.coins.map(fresh) };
}

/* ----------------------------- Weeks and track record ----------------------------- */

/** The Sunday (Israel time) that opens the week. */
export function weekOf(now: Date): string {
  const p = zonedParts(now, "Asia/Jerusalem");
  return isoDate(zonedParts(new Date(Date.UTC(p.year, p.month - 1, p.day - p.weekday, 12)), "UTC"));
}

/** How a saved list did since it was made, against bitcoin. Equal amounts in each coin. */
export function pastWeek(rec: StrongRecord, priceOf: (id: string) => number | null): PastWeek | null {
  const btc = priceOf("bitcoin");
  if (!btc) return null;
  const moves = rec.coins.map((c) => ({ from: c.price, to: priceOf(c.id) })).filter((x): x is { from: number; to: number } => !!x.to && x.from > 0);
  if (!moves.length) return null;
  return {
    week: rec.week,
    made_at: rec.made_at,
    avg_pct: moves.reduce((s, x) => s + (x.to / x.from - 1) * 100, 0) / moves.length,
    btc_pct: (btc / rec.btc_price - 1) * 100,
    counted: moves.length,
  };
}

export const priceHe = (v: number | null | undefined) => formatPrice(v);
