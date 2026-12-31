import { isoDate, pad2, zonedParts } from "./timeZones.ts";

/**
 * Scheduled US economic events that often move the whole market (stocks and crypto alike).
 * Static list from the official calendars; dates are tentative and can change. Update once a year.
 *  - Fed rate decisions: second day of each FOMC meeting, 14:00 New York time (federalreserve.gov,
 *    revised 2027 schedule of 12 Nov 2026). The 26–27 Oct 2027 meeting is strategy-only (no decision), so it is left out.
 *  - CPI (inflation): 08:30 New York time (bls.gov release schedule for 2027).
 *  - Jobs report: 08:30 New York time (bls.gov release schedule for 2027, checked 31 Dec 2026).
 */

export type MacroKind = "fomc" | "cpi" | "jobs";

export interface MacroEvent {
  date: string; // YYYY-MM-DD, New York date
  time_et: string; // HH:MM, New York time
  kind: MacroKind;
}

const FOMC_2027 = ["2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15", "2027-11-17"];
const CPI_2027 = [
  "2027-01-13", "2027-02-11", "2027-03-10", "2027-04-13", "2027-05-12", "2027-06-10",
  "2027-07-14", "2027-08-11", "2027-09-14", "2027-10-14", "2027-11-10", "2027-12-10",
];

const JOBS_2027 = [
  "2027-01-08", "2027-02-05", "2027-03-05", "2027-04-02", "2027-05-07", "2027-06-04",
  "2027-07-02", "2027-08-06", "2027-09-03", "2027-10-08", "2027-11-05", "2027-12-03",
];

export const MACRO_EVENTS: MacroEvent[] = [
  ...FOMC_2027.map((date) => ({ date, time_et: "14:00", kind: "fomc" as const })),
  ...CPI_2027.map((date) => ({ date, time_et: "08:30", kind: "cpi" as const })),
  ...JOBS_2027.map((date) => ({ date, time_et: "08:30", kind: "jobs" as const })),
].sort((a, b) => (a.date + a.time_et).localeCompare(b.date + b.time_et));

export const MACRO_TITLE_HE: Record<MacroKind, string> = {
  fomc: "החלטת ריבית בארה\"ב",
  cpi: "נתוני אינפלציה בארה\"ב",
  jobs: "דוח התעסוקה בארה\"ב",
};

export const MACRO_EXPLAIN_HE: Record<MacroKind, string> = {
  fomc: "הבנק המרכזי של ארה\"ב מחליט על הריבית. ריבית נמוכה יותר בדרך כלל טובה למניות ולקריפטו, ריבית גבוהה יותר פוגעת בהם. גם רמז לגבי ההמשך מזיז את השוק.",
  cpi: "כמה המחירים בארה\"ב עלו בחודש האחרון. אינפלציה גבוהה מהצפוי מגדילה את הסיכוי לריבית גבוהה, ולכן בדרך כלל מורידה מניות וקריפטו. נמוכה מהצפוי עושה את ההפך.",
  jobs: "כמה משרות נוספו בארה\"ב ומה שיעור האבטלה. נתון חזק מאוד מגדיל את הסיכוי לריבית גבוהה, ונתון חלש מאוד מעורר חשש ממיתון. לכן אין כיוון קבוע, אבל התנועה יכולה להיות חדה.",
};

/** The moment an event happens (New York wall time → real instant, daylight saving included). */
export function eventInstant(e: MacroEvent): Date {
  const [y, m, d] = e.date.split("-").map(Number);
  const [hh, mm] = e.time_et.split(":").map(Number);
  for (const offset of [4, 5]) {
    const cand = new Date(Date.UTC(y, m - 1, d, hh + offset, mm));
    const p = zonedParts(cand, "America/New_York");
    if (p.hour === hh && p.minute === mm) return cand;
  }
  return new Date(Date.UTC(y, m - 1, d, hh + 5, mm));
}

/** Israel time of the event, e.g. "21:00". */
export function israelTime(e: MacroEvent): string {
  const p = zonedParts(eventInstant(e), "Asia/Jerusalem");
  return `${pad2(p.hour)}:${pad2(p.minute)}`;
}

/** Events on a given New York date. */
export function eventsOn(dateIso: string): MacroEvent[] {
  return MACRO_EVENTS.filter((e) => e.date === dateIso);
}

const nyDate = (d: Date) => isoDate(zonedParts(d, "America/New_York"));
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);

/** An event that already happened today or yesterday (New York dates): a likely cause of a big move. */
export function recentEvent(now = new Date()): { event: MacroEvent; when: "today" | "yesterday" } | null {
  const today = nyDate(now);
  const t = eventsOn(today).filter((e) => eventInstant(e).getTime() <= now.getTime());
  if (t.length) return { event: t[t.length - 1], when: "today" };
  const y = eventsOn(shift(today, -1));
  return y.length ? { event: y[y.length - 1], when: "yesterday" } : null;
}

/** The next event within `days` days (for the "today / tomorrow" notice on the home page). */
export function upcomingEvent(now = new Date(), days = 1): { event: MacroEvent; when: "today" | "tomorrow" } | null {
  const today = nyDate(now);
  const next = MACRO_EVENTS.find((e) => eventInstant(e).getTime() > now.getTime());
  if (!next) return null;
  if (next.date === today) return { event: next, when: "today" };
  if (days >= 1 && next.date === shift(today, 1)) return { event: next, when: "tomorrow" };
  return null;
}
