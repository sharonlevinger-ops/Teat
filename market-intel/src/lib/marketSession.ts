import type { MarketSession } from "@/types/assetIntel";
import { isoDate, zonedParts } from "./timeZones.ts";

/** NYSE/Nasdaq full-day holidays (US market closed). */
const US_MARKET_HOLIDAYS = new Set<string>([
  "2026-01-01", "2026-01-19", "2026-02-16", "2026-04-03", "2026-05-25", "2026-06-19",
  "2026-07-03", "2026-09-07", "2026-11-26", "2026-12-25",
  "2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18",
  "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24",
]);

/** Current US equity session from the wall clock in New York. */
export function usMarketSession(now: Date = new Date()): MarketSession {
  const p = zonedParts(now, "America/New_York");
  if (p.weekday === 0 || p.weekday === 6) return "CLOSED";
  if (US_MARKET_HOLIDAYS.has(isoDate(p))) return "CLOSED";
  const minutes = p.hour * 60 + p.minute;
  if (minutes >= 4 * 60 && minutes < 9 * 60 + 30) return "PRE";
  if (minutes >= 9 * 60 + 30 && minutes < 16 * 60) return "REGULAR";
  if (minutes >= 16 * 60 && minutes < 20 * 60) return "POST";
  return "CLOSED";
}

export const SESSION_LABEL_HE: Record<MarketSession, string> = {
  PRE: "מסחר מוקדם (לפני הפתיחה)",
  REGULAR: "השוק פתוח",
  POST: "מסחר מאוחר (אחרי הסגירה)",
  CLOSED: "השוק סגור. מוצג מחיר הסגירה האחרון",
};

/**
 * Equity polling interval in ms: once a minute while trading, every 5 minutes when closed.
 * With ~30 stocks this keeps the price source (Finnhub free tier: 60 calls/minute) within its free quota.
 */
export function equityPollInterval(session: MarketSession): number {
  if (session === "CLOSED") return 5 * 60_000;
  return 60_000;
}
