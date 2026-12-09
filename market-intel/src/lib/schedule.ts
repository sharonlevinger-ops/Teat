import { isoDate, zonedParts } from "./timeZones.ts";

/** Twice-daily refresh slots for news / YouTube / technicals / scenarios (Asia/Jerusalem). */
export const REFRESH_HOURS = [8, 17] as const;
export const REFRESH_TZ = "Asia/Jerusalem";

/**
 * Returns the id of the most recent scheduled slot, e.g. "2026-12-09T08".
 * Server caches for digests are keyed by this id, so content regenerates
 * automatically once per slot even without an external cron.
 */
export function currentSlotId(now: Date = new Date()): string {
  const p = zonedParts(now, REFRESH_TZ);
  if (p.hour >= REFRESH_HOURS[1]) return `${isoDate(p)}T${REFRESH_HOURS[1]}`;
  if (p.hour >= REFRESH_HOURS[0]) return `${isoDate(p)}T0${REFRESH_HOURS[0]}`;
  const y = zonedParts(new Date(now.getTime() - 24 * 3600 * 1000), REFRESH_TZ);
  return `${isoDate(y)}T${REFRESH_HOURS[1]}`;
}

/** Hebrew label for the next scheduled refresh, e.g. "היום ב-17:00". */
export function nextSlotLabelHe(now: Date = new Date()): string {
  const p = zonedParts(now, REFRESH_TZ);
  if (p.hour < REFRESH_HOURS[0]) return "היום ב-08:00";
  if (p.hour < REFRESH_HOURS[1]) return "היום ב-17:00";
  return "מחר ב-08:00";
}
