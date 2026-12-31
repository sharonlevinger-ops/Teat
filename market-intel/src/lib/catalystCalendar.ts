import type { AssetIntelPayload, EarningsInfo } from "@/types/assetIntel";
import { MACRO_EVENTS, MACRO_TITLE_HE } from "./macroEvents.ts";

/**
 * Upcoming events for 12 months, in three windows. Scheduled events have no known direction in advance,
 * so each one has a strength (1–3) and says what would count as good and as bad news.
 */
export interface Catalyst {
  date: string;
  title: string;
  kind: "earnings" | "rates" | "inflation" | "jobs" | "expiry" | "competitor";
  strength: 1 | 2 | 3;
  /** Empty when the event has no usual direction. */
  good: string;
  bad: string;
  note?: string;
}
export interface CatalystWindow {
  id: "3m" | "6m" | "12m";
  title: string;
  items: Catalyst[];
}

const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

export function buildCatalysts(d: AssetIntelPayload, competitors: Array<{ name: string; info: EarningsInfo }>, now = new Date()): CatalystWindow[] {
  const today = now.toISOString().slice(0, 10);
  const end = addDays(today, 365);
  const all: Catalyst[] = [];
  const crypto = d.asset_type === "crypto";
  const ea = d.sentiment_and_catalysts.next_earnings_date;
  if (ea && d.asset_type === "equity") {
    for (let k = 0, date = ea; k < 4 && date <= end; k++, date = addDays(ea, 91 * k)) {
      all.push({ date, title: k ? "דוח רבעוני" : "הדוח הרבעוני הבא", kind: "earnings", strength: 3, good: "תוצאות ותחזית מעל הציפיות", bad: "תחזית חלשה, גם אם התוצאות טובות", note: k ? "תאריך משוער לפי הדוח הקודם" : undefined });
    }
  }
  for (const e of MACRO_EVENTS) {
    if (e.date < today || e.date > end) continue;
    all.push(
      e.kind === "fomc"
        ? { date: e.date, title: MACRO_TITLE_HE.fomc, kind: "rates", strength: crypto ? 3 : 2, good: "ריבית נמוכה מהצפוי, או מסר רגוע", bad: "ריבית גבוהה מהצפוי, או רמז לעוד העלאות" }
        : e.kind === "jobs"
          ? { date: e.date, title: MACRO_TITLE_HE.jobs, kind: "jobs", strength: 2, good: "", bad: "", note: "אין כיוון קבוע: נתון חזק מדי דוחף את הריבית למעלה, וחלש מדי מעורר חשש ממיתון" }
          : { date: e.date, title: MACRO_TITLE_HE.cpi, kind: "inflation", strength: 2, good: "אינפלציה נמוכה מהצפוי", bad: "אינפלציה גבוהה מהצפוי" },
    );
  }
  for (const c of competitors) {
    if (!c.info.next_date || c.info.next_date < today || c.info.next_date > end) continue;
    all.push({ date: c.info.next_date, title: `דוח של ${c.name}`, kind: "competitor", strength: 1, good: "ביקוש חזק בתחום כולו", bad: "חולשה בתחום, או מתחרה שלוקחת לקוחות" });
  }
  for (const e of d.sentiment_and_catalysts.upcoming_events) {
    if (e.kind === "event" && e.date && e.date >= today && e.date <= end) all.push({ date: e.date, title: "פקיעת אופציות חודשית", kind: "expiry", strength: 1, good: "", bad: "", note: "אין כיוון קבוע, אבל ייתכנו תנודות חדות לזמן קצר" });
  }
  all.sort((a, b) => a.date.localeCompare(b.date) || b.strength - a.strength);
  const cut3 = addDays(today, 91);
  const cut6 = addDays(today, 182);
  return [
    { id: "3m", title: "3 חודשים", items: all.filter((c) => c.date <= cut3) },
    { id: "6m", title: "3–6 חודשים", items: all.filter((c) => c.date > cut3 && c.date <= cut6) },
    { id: "12m", title: "6–12 חודשים", items: all.filter((c) => c.date > cut6) },
  ];
}
