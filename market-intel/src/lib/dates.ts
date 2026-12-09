import { REFRESH_TZ } from "./schedule";
import { isoDate, zonedParts } from "./timeZones";

/** Today's date in Israel (YYYY-MM-DD). */
export const todayIsrael = (): string => isoDate(zonedParts(new Date(), REFRESH_TZ));

/** Whole days from today (Israel date) to an ISO date (negative = past). */
export function daysUntil(iso: string): number {
  return Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${todayIsrael()}T12:00:00Z`)) / 86400_000);
}

export function daysLabelHe(d: number): string {
  if (d <= 0) return "היום";
  if (d === 1) return "מחר";
  if (d === 2) return "מחרתיים";
  return `בעוד ${d} ימים`;
}

/** "יום ג׳, 19 בינואר" for an ISO date. */
export const isoDateHe = (iso: string): string =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("he-IL", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
