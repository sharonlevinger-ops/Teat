import type { Candle } from "@/types/assetIntel";

/** "איפה הוא ביחס לשיא": the highest price, when, and how far today's price is below it. */
export interface PeakInfo {
  price: number;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  /** % below the peak (0 or negative). */
  pct_from_peak: number;
  /** all_time: true all-time high (CoinGecko). history: the highest in the history the app has. */
  scope: "all_time" | "history";
  /** For scope "history": how many years the history covers (rounded). */
  years: number | null;
}

/** Highest high in the candles the app has (weekly up to 5 years, plus recent daily). */
export function peakFromCandles(weekly: Candle[], daily: Candle[], price: number | null): PeakInfo | null {
  const all = [...weekly, ...daily];
  if (!all.length || price === null || !(price > 0)) return null;
  let best = all[0];
  for (const c of all) if (c.high > best.high) best = c;
  const first = Math.min(...all.map((c) => c.timestamp));
  const last = Math.max(...all.map((c) => c.timestamp));
  const peak = Math.max(best.high, price);
  return {
    price: peak,
    date: new Date((peak === price && price > best.high ? last : best.timestamp) * 1000).toISOString().slice(0, 10),
    pct_from_peak: (price / peak - 1) * 100,
    scope: "history",
    years: Math.max(1, Math.round((last - first) / (365.25 * 86400))),
  };
}

/** All-time high from CoinGecko markets (ath, ath_date). */
export function peakFromAth(ath: number | null | undefined, athDate: string | null | undefined, price: number | null): PeakInfo | null {
  if (!ath || !athDate || price === null || !(price > 0)) return null;
  const peak = Math.max(ath, price);
  return { price: peak, date: athDate.slice(0, 10), pct_from_peak: (price / peak - 1) * 100, scope: "all_time", years: null };
}
