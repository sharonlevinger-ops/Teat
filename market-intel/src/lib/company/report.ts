import type { AssetIntelPayload } from "@/types/assetIntel";
import type { CompanyPayload } from "@/types/company";
import { formatDateHe, formatNumber, formatPct, formatPrice } from "../format.ts";
import { companyMetrics, periodHe } from "./metrics.ts";
import { cryptoFlags, healthReport, managementReport, money, redFlags, reportBreakdown } from "./analysis.ts";
import { buildDebate } from "./debate.ts";
import { buildCatalysts } from "../catalystCalendar.ts";

/** The full report as titled sections. The screen and the "copy" button both use it. */
export interface ReportSection {
  title: string;
  /** "fact" = reported data; "estimate" = computed by the app or an opinion. */
  kind: "fact" | "estimate";
  lines: string[];
}

export function fullReport(d: AssetIntelPayload, c: CompanyPayload | null, now = new Date()): ReportSection[] {
  const out: ReportSection[] = [];
  const add = (title: string, kind: ReportSection["kind"], lines: Array<string | null | undefined | false>) => {
    const l = lines.filter((x): x is string => !!x);
    if (l.length) out.push({ title, kind, lines: l });
  };
  const m = companyMetrics(c?.financials);
  const v = d.valuation;
  const s = d.sentiment_and_catalysts;
  const C = m?.currency ?? "USD";
  const equity = d.asset_type === "equity";

  add("מה זה ואיך מרוויחים", "fact", [d.profile.moat_notes, `תחום: ${d.profile.sector}, ${d.profile.industry}.`, d.profile.market_cap !== null && `שווי שוק: ${money(d.profile.market_cap)}.`]);
  if (m) {
    add("ביצועים", "fact", [
      `הכנסות ${periodHe(m)}: ${money(m.revenue, C)}${m.revenue_growth !== null ? ` (${formatPct(m.revenue_growth, 0)} מול התקופה המקבילה)` : ""}.`,
      m.gross_margin !== null && `שולי רווח גולמי: ${m.gross_margin.toFixed(0)}% (מה שנשאר אחרי עלות הייצור).`,
      m.operating_margin !== null && `שולי רווח תפעולי: \u2066${m.operating_margin.toFixed(0)}%\u2069 (מה שנשאר אחרי כל הוצאות העסק).`,
      m.net_income !== null && `${m.net_income >= 0 ? "רווח" : "הפסד"} נקי: ${money(Math.abs(m.net_income), C)}.`,
      m.fcf !== null && `תזרים חופשי: ${money(m.fcf, C)} (המזומן שנשאר אחרי השקעות).`,
      m.debt !== null && `קופה: ${money(m.cash, C)}. חוב: ${m.debt === 0 ? "לא דווח" : money(m.debt, C)}.`,
      `לפי דוחות רשמיים עד ${formatDateHe(m.as_of)}${c?.financials?.filed ? ` (הוגשו ${formatDateHe(c.financials.filed)})` : ""}.`,
    ]);
  }
  const rb = c ? reportBreakdown(c) : null;
  if (rb) add("הדוח האחרון", "fact", [...rb.takeaways, rb.analysts]);
  if (equity) {
    add("תמחור", "fact", [
      v.pe_trailing !== null && v.pe_trailing > 0 && `מכפיל רווח: ${formatNumber(v.pe_trailing, 1)} (כמה שנות רווח משלמים על המניה).`,
      v.ps_ratio !== null && `מכפיל מכירות: ${formatNumber(v.ps_ratio, 1)}.`,
      s.analyst_target_mean !== null && `יעד ממוצע של אנליסטים: ${formatPrice(s.analyst_target_mean)} (${formatPct(s.upside_potential_pct, 0)}). זו דעה, לא עובדה.`,
      v.current_price !== null && `מחיר: ${formatPrice(v.current_price)}, נכון ל-${formatDateHe(d.last_updated)}.`,
    ]);
  }
  const h = c ? healthReport(c) : null;
  if (h) add("חוסן פיננסי", "estimate", [`${h.verdict_he}.`, h.funding_he]);
  const fl = d.asset_type === "crypto" ? cryptoFlags(d) : c?.applicable ? redFlags(c, d) : null;
  if (fl) add(`דגלים אדומים${fl.score !== null ? ` (${fl.score} מתוך 10)` : ""}`, "estimate", [`${fl.label}.`, ...fl.flags.slice(0, 5).map((f) => `${f.title} (חומרה ${f.severity}): ${f.issue}`), `לא נבדק: ${fl.not_checked.join(", ")}.`]);
  const mg = c?.applicable ? managementReport(c, now.getTime()) : null;
  if (mg?.score != null) add(`הנהלה (${mg.score} מתוך 5)`, "estimate", mg.parts.map((p) => `${p.label}: ${p.text}`));
  const cats = buildCatalysts(d, [], now).flatMap((w) => w.items).filter((x) => x.strength >= 2).slice(0, 5);
  add("אירועים קרובים", "fact", cats.map((x) => `${formatDateHe(x.date)}: ${x.title}. טוב: ${x.good}. רע: ${x.bad}.`));
  const sc = d.scenarios.horizon_1y;
  add("שלושה תרחישים לשנה", "estimate", [
    sc.bull.price !== null && `אופטימי: ${formatPrice(sc.bull.price)} (${formatPct(sc.bull.change_pct, 0)}).`,
    sc.base.price !== null && `ריאלי: ${formatPrice(sc.base.price)} (${formatPct(sc.base.change_pct, 0)}).`,
    sc.bear.price !== null && `זהיר: ${formatPrice(sc.bear.price)} (${formatPct(sc.bear.change_pct, 0)}).`,
    "הטווח מחושב לפי תנודתיות המחיר בעבר, ולא לפי העסק.",
  ]);
  const db = buildDebate(d, c);
  add("סיכום", "estimate", [db.judge, db.change_mind.length ? `מה יכול לשנות את התמונה: ${db.change_mind.join(", ")}.` : null]);
  return out;
}

export function reportAsText(name: string, ticker: string, sections: ReportSection[]): string {
  return [`דוח מחקר: ${name} (${ticker})`, ...sections.map((s) => `\n${s.title} [${s.kind === "fact" ? "עובדות" : "הערכה"}]\n${s.lines.map((l) => `• ${l}`).join("\n")}`), "\nהמידע הוא למעקב וללמידה, לא המלצת השקעה."].join("\n");
}

/** A question for Claude with the app's own numbers attached: for what needs reading texts (calls, strategy, tone). */
export function claudePrompt(kind: "call" | "report" | "management", name: string, ticker: string, sections: ReportSection[]): string {
  const ask = {
    call: `מצא ברשת את שיחת הדוחות האחרונה של ${name} (${ticker}) ונתח אותה: 5 הנקודות החשובות, התחזית של ההנהלה לרבעון הבא, הטון של ההנהלה, מה הטריד את האנליסטים, הפתעות לטובה ולרעה, ומה כדאי לעקוב אחריו.`,
    report: `הכן דוח מחקר מקיף ובשפה פשוטה על ${name} (${ticker}): מודל עסקי, מקורות הכנסה, מגמות בתחום, מתחרות, תמחור מול מתחרות, הזדמנויות, סיכונים ושלושה תרחישים.`,
    management: `בדוק את איכות ההנהלה של ${name} (${ticker}): הניסיון של המנכ"ל, החלטות על כסף, דיוק התחזיות שההנהלה נתנה, אחזקות של בכירים ומבנה השכר. סיים בציון מ-1 עד 5.`,
  }[kind];
  return `${ask}\n\nכללים: השתמש במקורות עדכניים וציין תאריך לכל מקור. הפרד בין עובדות להערכות. אם נתון חסר, כתוב שהוא חסר. בלי המלצת קנייה או מכירה.\n\nנתונים שכבר יש לי:\n${sections.filter((s) => s.kind === "fact").flatMap((s) => s.lines).slice(0, 18).map((l) => `- ${l}`).join("\n")}`;
}
