import type { AssetIntelPayload } from "@/types/assetIntel";
import { openDealFiling } from "../deals.ts";
import type { CompanyPayload, FilingEvent } from "@/types/company";
import { formatCompact, formatDateHe, formatPct } from "../format.ts";
import { companyMetrics, periodHe, yearBefore, type CompanyMetrics } from "./metrics.ts";

/**
 * "בדיקת החברה": red flags, last-report breakdown, financial strength and management review.
 * Everything is computed from reported numbers with fixed rules (no AI), so nothing can be invented.
 * A check whose data is missing is reported as "not checked", never as "fine".
 */

const DAY = 86400_000;
const cur = (c: string) => (c === "USD" ? "$" : `${c} `);
export const money = (v: number | null, currency = "USD") => {
  if (v === null) return "—";
  const s = formatCompact(Math.abs(v), cur(currency));
  return v < 0 ? `מינוס ${s}` : s;
};
const p0 = (v: number) => `${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}%`;
/** One decimal, isolated left-to-right so a minus sign stays next to its number; never "-0.0%". */
const pct1 = (v: number) => `\u2066${(Math.abs(v) < 0.05 ? 0 : v).toFixed(1)}%\u2069`;
const within = (iso: string, days: number, now: number) => now - Date.parse(iso) <= days * DAY;
const hasItem = (f: FilingEvent, item: string) => f.form.startsWith("8-K") && f.items.split(",").some((x) => x.trim() === item);

/* ----------------------------- Red flags ----------------------------- */

export interface Flag {
  id: string;
  title: string;
  /** 1–10. */
  severity: number;
  issue: string;
  why: string;
  evidence: string;
  url?: string;
}
export interface FlagReport {
  /** 1 (clean) – 10 (many serious warnings). Null when too little could be checked. */
  score: number | null;
  label: string;
  flags: Flag[];
  passed: string[];
  not_checked: string[];
}

/** The worst flag dominates; more flags push the score up. */
export function overallFlagScore(severities: number[]): number {
  if (!severities.length) return 1;
  const s = [...severities].sort((a, b) => b - a);
  const rest = s.slice(1).reduce((a, b) => a + b, 0);
  return Math.min(10, Math.max(1, Math.round(s[0] * 0.85 + rest * 0.1)));
}

export const flagLabel = (score: number | null) =>
  score === null ? "אין מספיק נתונים" : score <= 2 ? "כמעט בלי סימני אזהרה" : score <= 4 ? "כמה דברים לשים לב אליהם" : score <= 6 ? "סימני אזהרה ממשיים" : "סימני אזהרה חמורים";

const LEGAL = /\b(lawsuit|class action|sued|sues|subpoena|sec (probe|investigation|charges)|doj|fraud|accounting (probe|irregularit)|short[- ]seller|whistleblower|antitrust)\b/i;

export function redFlags(c: CompanyPayload, d: AssetIntelPayload | null, nowMs = Date.now()): FlagReport {
  const m = companyMetrics(c.financials);
  const flags: Flag[] = [];
  const passed: string[] = [];
  const not_checked: string[] = [];
  const asOf = m ? `לפי דוחות עד ${formatDateHe(m.as_of)}${m.basis === "latest_quarter" ? " (רבעון אחד, כי החברה נסחרת פחות משנה)" : ""}${c.financials?.filed ? `, הוגשו ${formatDateHe(c.financials.filed)}` : ""}` : "";
  /** ready=false → the data is missing. */
  const check = (name: string, ready: boolean, flag: Flag | null) => {
    if (!ready) not_checked.push(name);
    else if (flag) flags.push(flag);
    else passed.push(name);
  };

  const g = m?.revenue_growth ?? null;
  check("קצב ההכנסות", g !== null, g !== null && g < 0
    ? { id: "revenue", title: "ההכנסות יורדות", severity: g < -20 ? 8 : g < -5 ? 6 : 4, issue: `ההכנסות ${periodHe(m!)} נמוכות ב-${p0(g)} מהתקופה המקבילה בשנה שלפניה.`, why: "כשהמכירות יורדות קשה לשמור על רווח, והשוק נוטה להוריד את מחיר המניה.", evidence: `הכנסות: ${money(m!.revenue, m!.currency)}. ${asOf}` }
    : null);

  const rg = m?.receivables_growth ?? null;
  check("איכות ההכנסות", rg !== null && g !== null, rg !== null && g !== null && rg > 15 && rg - g > 20
    ? { id: "quality", title: "לקוחות חייבים יותר ויותר כסף", severity: rg - g > 50 ? 7 : 5, issue: `החובות של הלקוחות גדלו ב-${p0(rg)}, ${g >= 0 ? `וההכנסות גדלו רק ב-${p0(g)}` : `אבל ההכנסות ירדו ב-${p0(g)}`}.`, why: "זה יכול לרמז שהחברה רושמת מכירות לפני שהכסף מגיע. לפעמים הסיבה תמימה, למשל עסקאות גדולות בסוף הרבעון.", evidence: asOf }
    : null);

  const cfoPositive = m?.cfo != null && m.cfo > 0;
  const om = m?.operating_margin ?? null;
  const omc = m?.operating_margin_change ?? null;
  check("רווחיות", om !== null, om !== null && om < 0
    ? {
        id: "loss",
        title: om > -3 ? "כמעט באיזון, עדיין לא ברווח" : "מפסידה כסף מהפעילות",
        // A loss while cash still comes in is milder than one that empties the bank account.
        severity: Math.max(2, (om < -100 ? 8 : om < -25 ? 6 : om < -3 ? 4 : 2) - (cfoPositive && om < -3 ? 1 : 0)),
        issue: `על כל 100$ הכנסות החברה מפסידה ${Math.max(1, Math.abs(om)).toFixed(0)}$ מהפעילות השוטפת.`,
        why: cfoPositive ? "בפועל הפעילות מכניסה מזומן. הפער נובע בדרך כלל משכר שמשולם במניות ומהוצאות שאינן במזומן." : "חברה מפסידה תלויה בקופה שלה או בגיוס כסף, עד שתהיה רווחית.",
        evidence: asOf,
      }
    : om !== null && omc !== null && omc <= -5
      ? { id: "margin", title: "הרווחיות נשחקת", severity: omc <= -12 ? 6 : 4, issue: `שיעור הרווח התפעולי ירד מ-${(om - omc).toFixed(0)}% ל-${om.toFixed(0)}%.`, why: "העלויות גדלות מהר יותר מההכנסות, או שהחברה נאלצת להוריד מחירים.", evidence: asOf }
      : null);

  const cfo = m?.cfo ?? null;
  const ni = m?.net_income ?? null;
  check("ייצור מזומן", cfo !== null, cfo !== null && cfo < 0
    ? { id: "cash", title: "הפעילות שורפת מזומן", severity: m!.runway_months !== null && m!.runway_months < 12 ? 9 : m!.runway_months !== null && m!.runway_months < 24 ? 7 : 5, issue: `${periodHe(m!)} יצאו מהפעילות ${money(-cfo, m!.currency)} יותר ממה שנכנס.`, why: m!.runway_months !== null ? `בקצב הזה הקופה תספיק לעוד כ-${m!.runway_months > 60 ? "5 שנים ומעלה" : `${m!.runway_months.toFixed(0)} חודשים`}.` : "אם זה יימשך, החברה תצטרך לגייס כסף.", evidence: `קופה: ${money(m!.cash, m!.currency)}. ${asOf}` }
    : cfo !== null && ni !== null && ni > 0 && cfo < ni * 0.6
      ? { id: "accrual", title: "הרווח על הנייר גדול מהמזומן", severity: 5, issue: `הרווח המדווח הוא ${money(ni, m!.currency)}, אבל מהפעילות נכנסו רק ${money(cfo, m!.currency)}.`, why: "רווח שלא הופך למזומן לאורך זמן הוא סימן קלאסי לבעיה בדוחות. לפעמים הסיבה היא רווח חד-פעמי.", evidence: asOf }
      : null);

  const ic = m?.interest_coverage ?? null;
  const nc = m?.net_cash ?? null;
  // A software company can show a loss on paper and still pay its interest many times over in cash.
  const cashPays = (m?.cash_interest_coverage ?? 0) >= 6;
  check("חוב", nc !== null || ic !== null, ic !== null && ic < 2.5 && (nc === null || nc < 0) && !cashPays
    ? { id: "debt", title: "הרווח בקושי מכסה את הריבית", severity: ic < 1 ? 8 : 6, issue: ic <= 0 ? "אין רווח תפעולי שמכסה את תשלומי הריבית." : `הרווח התפעולי גדול רק פי ${ic.toFixed(1)} מתשלומי הריבית.`, why: "ירידה קטנה בעסקים או עלייה בריבית עלולה להקשות על תשלום החוב.", evidence: `חוב: ${money(m!.debt, m!.currency)}, קופה: ${money(m!.cash, m!.currency)}. ${asOf}` }
    : m?.debt_to_equity != null && m.debt_to_equity > 3 && nc !== null && nc < 0
      ? { id: "leverage", title: "חוב גבוה ביחס להון", severity: 5, issue: `החוב גדול פי ${m.debt_to_equity.toFixed(1)} מההון של בעלי המניות.`, why: "חוב גבוה מגדיל את הסיכון בתקופות חלשות. בחברות חשמל זה נפוץ יותר.", evidence: `חוב: ${money(m.debt, m.currency)}. ${asOf}` }
      : null);

  const sg = m?.share_growth ?? null;
  const deal = d?.deal ?? null;
  const filing = openDealFiling(c.filings, nowMs);
  check("עסקות מיזוג פתוחות", c.filings !== null || !!deal, deal
    ? deal.role === "target"
      ? { id: "deal", title: "החברה בתהליך רכישה", severity: 4, issue: `${deal.other_he} קונה אותה תמורת ${deal.ratio} מניות שלה לכל מניה. הסגירה צפויה ${deal.closes_he}.`, why: "המחיר צמוד עכשיו לקונה. אם העסקה תתבטל, המניה עלולה לרדת חזק.", evidence: `הודעה רשמית מ-${formatDateHe(deal.announced)}`, url: deal.url }
      : { id: "deal", title: "רכישה גדולה שמשולמת במניות", severity: 5, issue: `היא קונה את ${deal.other_he} במניות שלה. אחרי הסגירה (${deal.closes_he}) כ-${deal.target_holders_pct}% מהחברה המאוחדת יהיו של בעלי המניות של ${deal.other_he}.`, why: "החלק של כל בעל מניות קטן, והצלחת העסקה תלויה בחיבור בין שתי חברות גדולות.", evidence: `הודעה רשמית מ-${formatDateHe(deal.announced)}`, url: deal.url }
    : filing
      ? { id: "deal", title: "עסקת מיזוג או רכישה פתוחה", severity: 3, issue: "הוגש מסמך רשמי על עסקה שעוד לא דווחה כסגורה.", why: "עסקה גדולה יכולה לשנות את המחיר, את מספר המניות ואת החוב. כדאי לקרוא את התנאים.", evidence: `מסמך ${filing.form} מ-${formatDateHe(filing.date)}`, url: filing.url }
      : null);

  check(deal?.role === "acquirer" ? "דילול בעלי המניות (עד היום)" : "דילול בעלי המניות", sg !== null, sg !== null && sg > 3
    ? { id: "dilution", title: "מספר המניות גדל", severity: sg > 25 ? 8 : sg > 10 ? 6 : 3, issue: `מספר המניות גדל ב-${p0(sg)} בשנה.`, why: "כל מניה מייצגת חלק קטן יותר מהחברה, כמו עוגה שנחתכת ליותר פרוסות.", evidence: asOf }
    : null);

  const sbc = m?.sbc_pct ?? null;
  check("שכר במניות", sbc !== null, sbc !== null && sbc > 15
    ? { id: "sbc", title: "שכר גבוה במניות", severity: sbc > 40 ? 5 : 3, issue: `התגמול לעובדים במניות שווה ${p0(sbc)} מההכנסות.`, why: "זו הוצאה אמיתית לבעלי המניות, גם אם החברה מציגה רווח \"מתואם\" בלעדיה.", evidence: asOf }
    : null);

  const ins = c.insiders;
  check("מכירות של בכירים", ins !== null, ins && ins.sells >= 5 && ins.sell_value > 5e6 && ins.sell_value > ins.buy_value * 10
    ? { id: "insiders", title: "בכירים מוכרים מניות", severity: ins.sell_value > 100e6 ? 4 : 3, issue: `בחצי השנה האחרונה: ${ins.sells} עסקאות מכירה בשווי ${money(ins.sell_value)}, מול ${ins.buys} קניות.`, why: "זה סימן חלש: בכירים מוכרים גם מסיבות אישיות ובתוכניות שנקבעו מראש. קניות שלהם אומרות יותר.", evidence: `דיווחי בכירים מאז ${formatDateHe(ins.since)} (Finnhub)` }
    : null);

  const fl = c.filings;
  const bad = fl?.filter((f) => within(f.date, 400, nowMs) && (hasItem(f, "4.02") || /^NT 10/.test(f.form) || hasItem(f, "3.01") || hasItem(f, "4.01"))) ?? [];
  const worst = bad.find((f) => hasItem(f, "4.02")) ?? bad.find((f) => /^NT 10/.test(f.form)) ?? bad.find((f) => hasItem(f, "3.01")) ?? bad[0];
  // "NT 10-Q" is a notice of delay; the matching 10-Q filed afterwards means the delay is over.
  const lateFiled = worst && /^NT 10/.test(worst.form) ? fl?.filter((f) => f.form.startsWith(worst.form.slice(3, 7)) && f.date >= worst.date).at(-1) : undefined;
  check("אמינות הדיווח", fl !== null, worst
    ? hasItem(worst, "4.02")
      ? { id: "restate", title: "דוחות קודמים לא אמינים", severity: 10, issue: "החברה הודיעה שאי אפשר להסתמך על דוחות שכבר פרסמה.", why: "זה אחד מסימני האזהרה החמורים ביותר בחשבונאות.", evidence: `דיווח 8-K מ-${formatDateHe(worst.date)}`, url: worst.url }
      : /^NT 10/.test(worst.form)
        ? { id: "late", title: "איחור בהגשת דוח", severity: lateFiled ? 4 : 7, issue: lateFiled ? `החברה הודיעה על איחור, והגישה את הדוח ב-${formatDateHe(lateFiled.date)}.` : "החברה הודיעה שלא תגיש דוח בזמן, והוא עדיין לא הוגש.", why: "איחור מרמז לפעמים על בעיה בחשבונות או במערכות הבקרה.", evidence: `טופס ${worst.form} מ-${formatDateHe(worst.date)}`, url: worst.url }
        : hasItem(worst, "3.01")
          ? { id: "listing", title: "אזהרה מהבורסה", severity: 7, issue: "החברה דיווחה על הודעה בנוגע לתנאי הרישום שלה בבורסה, או על מעבר בורסה.", why: "אם זו אזהרה ולא מעבר מתוכנן, המניה עלולה להימחק מהמסחר.", evidence: `דיווח 8-K מ-${formatDateHe(worst.date)}`, url: worst.url }
          : { id: "auditor", title: "החלפת רואה חשבון", severity: 4, issue: "החברה החליפה את רואה החשבון שמבקר אותה.", why: "לרוב זה שגרתי, אבל כדאי לקרוא אם הייתה מחלוקת.", evidence: `דיווח 8-K מ-${formatDateHe(worst.date)}`, url: worst.url }
    : null);

  const news = d?.daily_news.headlines ?? null;
  const legal = news?.find((h) => LEGAL.test(h.title));
  check("כותרות על תביעות וחקירות", !!news?.length, legal
    ? { id: "legal", title: "כותרת על תביעה או חקירה", severity: 4, issue: `"${legal.title}"`, why: "תביעה או חקירה יכולה לעלות כסף ולפגוע באמון. משרדי עורכי דין מפרסמים לפעמים הודעות כאלה אחרי כל ירידה, אז כדאי לקרוא.", evidence: `${legal.source}, ${formatDateHe(legal.published_at)}`, url: legal.link }
    : null);
  not_checked.push("תלות בלקוח גדול (מופיע רק בטקסט של הדוח השנתי)");

  flags.sort((a, b) => b.severity - a.severity);
  const enough = passed.length + flags.length >= 4;
  const score = enough ? overallFlagScore(flags.map((f) => f.severity)) : null;
  return { score, label: flagLabel(score), flags, passed, not_checked };
}

/** Coins have no reports; their warning signs are supply, liquidity and behavior. */
export function cryptoFlags(d: AssetIntelPayload): FlagReport {
  const flags: Flag[] = [];
  const passed: string[] = [];
  const not_checked: string[] = [];
  const at = `לפי נתוני ${formatDateHe(d.last_updated)}`;
  const check = (name: string, ready: boolean, f: Flag | null) => (!ready ? not_checked.push(name) : f ? flags.push(f) : passed.push(name));
  const o = d.onchain_market;
  const mc = d.profile.market_cap;

  const share = o?.fdv && mc ? (mc / o.fdv) * 100 : null;
  check("מטבעות שעוד ישוחררו", share !== null, share !== null && share < 70
    ? { id: "unlock", title: "הרבה מטבעות עוד ישוחררו", severity: share < 30 ? 8 : share < 50 ? 6 : 4, issue: `רק ${p0(share)} מהמטבעות נסחרים היום.`, why: "כשהשאר ייכנסו לשוק יהיה יותר היצע, וזה לוחץ על המחיר.", evidence: `CoinGecko, ${at}` }
    : null);
  check("תקרת היצע", !!o, o && !o.max_supply
    ? { id: "supply", title: "אין תקרה לכמות המטבעות", severity: 2, issue: "אפשר ליצור עוד מטבעות בלי הגבלה קבועה.", why: "זה נפוץ וגם לאת'ריום אין תקרה, אבל כדאי לדעת בכמה ההיצע גדל כל שנה.", evidence: `CoinGecko, ${at}` }
    : null);
  const liq = o?.volume_24h != null && mc ? (o.volume_24h / mc) * 100 : null;
  check("נזילות", liq !== null, liq !== null && liq < 1
    ? { id: "liquidity", title: "מעט מסחר", severity: liq < 0.3 ? 6 : 4, issue: `ביום נסחרים רק ${liq.toFixed(2)}% מהשווי.`, why: "כשיש מעט מסחר, מכירה גדולה אחת מפילה את המחיר, וקשה לצאת במחיר טוב.", evidence: `מחזור: ${money(o!.volume_24h)}. ${at}` }
    : null);
  check("גודל", mc !== null, mc !== null && mc < 300e6
    ? { id: "size", title: "מטבע קטן", severity: mc < 50e6 ? 7 : 5, issue: `השווי הכולל הוא ${money(mc)}.`, why: "מטבעות קטנים תנודתיים יותר וקל יותר להשפיע על המחיר שלהם.", evidence: at }
    : null);
  const v = d.technicals.volatility_annual_pct;
  check("תנודתיות", v !== null, v !== null && v > 100
    ? { id: "vol", title: "תנודתיות קיצונית", severity: v > 150 ? 6 : 4, issue: `ביום רגיל המחיר זז כ-${(v / Math.sqrt(365)).toFixed(1)}%.`, why: "גם אם הכיוון נכון, קשה להחזיק בנכס שזז כל כך חזק.", evidence: at }
    : null);
  const pk = d.peak?.pct_from_peak ?? null;
  check("מרחק מהשיא", pk !== null, pk !== null && pk < -85
    ? { id: "peak", title: "רחוק מאוד מהשיא", severity: pk < -95 ? 6 : 4, issue: `המחיר נמוך ב-${p0(pk)} מהשיא.`, why: "הרבה מטבעות שירדו כך לא חזרו לשיא.", evidence: `השיא: ${formatDateHe(d.peak!.date)}` }
    : null);
  not_checked.push("ריכוז אצל מחזיקים גדולים (אין מקור חינמי)");
  flags.sort((a, b) => b.severity - a.severity);
  const score = passed.length + flags.length >= 4 ? overallFlagScore(flags.map((f) => f.severity)) : null;
  return { score, label: flagLabel(score), flags, passed, not_checked };
}

/* ----------------------------- Last report ----------------------------- */

export interface ReportRow {
  label: string;
  latest: string;
  prior: string;
  change: string;
  good: boolean | null;
  why: string;
}
export interface ReportBreakdown {
  period_end: string;
  /** The company files with the SEC once a year only. */
  annual: boolean;
  filed: string | null;
  rows: ReportRow[];
  takeaways: string[];
  positives: string[];
  negatives: string[];
  watch: string[];
  eps: { actual: number; estimate: number; surprise_pct: number | null } | null;
  analysts: string | null;
  /** Official documents of the last report. */
  links: Array<{ label: string; url: string }>;
}

export function reportBreakdown(c: CompanyPayload): ReportBreakdown | null {
  const f = c.financials;
  if (!f) return null;
  const rowsSrc = f.quarters.length >= 1 && (!f.years[0] || f.quarters[0].end >= f.years[0].end) ? f.quarters : f.years;
  const a = rowsSrc[0];
  if (!a) return null;
  const annual = rowsSrc === f.years;
  const lastQ = annual ? " ברבעון האחרון" : "";
  const b = yearBefore(rowsSrc, a.end);
  const C = f.currency;
  const positives: string[] = [];
  const negatives: string[] = [];
  const rows: ReportRow[] = [];

  const add = (label: string, now: number | null, then: number | null, why: string, he: { up: string; down: string }) => {
    if (now === null) return;
    const ch = then !== null && then > 0 ? (now / then - 1) * 100 : null;
    const good = then === null ? null : now > then ? true : now < then ? false : null;
    const text = then === null ? "—" : ch !== null && now >= 0 ? formatPct(ch, 0) : now > then ? "השתפר" : "הורע";
    rows.push({ label, latest: money(now, C), prior: money(then, C), change: text, good, why });
    if (then === null || good === null) return;
    const flipped = now > 0 && then <= 0 ? `${label}: עבר ממינוס לפלוס (${money(now, C)}).` : now < 0 && then >= 0 ? `${label}: עבר מפלוס למינוס (${money(now, C)}).` : null;
    if (good && (flipped || ch === null || ch >= 5)) positives.push(flipped ?? (ch !== null ? `${he.up} ב-${p0(ch)}.` : `${label}: ההפסד קטן.`));
    if (!good && (flipped || ch === null || ch <= -5)) negatives.push(flipped ?? (ch !== null && now >= 0 ? `${he.down} ב-${p0(ch)}.` : `${label}: ההפסד גדל.`));
  };
  add("הכנסות", a.revenue, b?.revenue ?? null, "כמה כסף נכנס ממכירות. זה הבסיס לכל השאר.", { up: "ההכנסות עלו", down: "ההכנסות ירדו" });
  add("רווח תפעולי", a.operating_income, b?.operating_income ?? null, "מה שנשאר מהעסק עצמו, לפני ריבית ומסים.", { up: "הרווח התפעולי עלה", down: "הרווח התפעולי ירד" });
  add("רווח נקי", a.net_income, b?.net_income ?? null, "השורה התחתונה. לפעמים מושפע מאירוע חד-פעמי.", { up: "הרווח הנקי עלה", down: "הרווח הנקי ירד" });
  add("מזומן מהפעילות", a.cfo, b?.cfo ?? null, "כסף אמיתי שנכנס. קשה יותר \"לייפות\" אותו מאשר רווח.", { up: "המזומן מהפעילות עלה", down: "המזומן מהפעילות ירד" });
  const mg = (x: typeof a | null | undefined, k: "gross_profit" | "operating_income") => (x && x[k] !== null && x.revenue ? (x[k]! / x.revenue) * 100 : null);
  for (const [label, k, why] of [
    ["שולי רווח גולמי", "gross_profit", "כמה נשאר מכל מכירה אחרי עלות הייצור. מראה כוח מול לקוחות."],
    ["שולי רווח תפעולי", "operating_income", "כמה נשאר מכל 100$ הכנסות אחרי כל הוצאות העסק."],
  ] as const) {
    const now = mg(a, k);
    const then = mg(b, k);
    if (now === null) continue;
    const diff = then === null ? null : now - then;
    rows.push({ label, latest: pct1(now), prior: then === null ? "—" : pct1(then), change: diff === null ? "—" : `${diff > 0 ? "+" : ""}${diff.toFixed(1)} נק'`, good: diff === null || Math.abs(diff) < 0.1 ? null : diff > 0, why });
    if (diff !== null && diff >= 2) positives.push(`${label} השתפרו מ-${pct1(then!)} ל-${pct1(now)}.`);
    if (diff !== null && diff <= -2) negatives.push(`${label} ירדו מ-${pct1(then!)} ל-${pct1(now)}.`);
  }

  const m = companyMetrics(f);
  const eRow = c.eps_history?.find((e) => e.actual !== null && e.estimate !== null) ?? null;
  const eps = eRow ? { actual: eRow.actual!, estimate: eRow.estimate!, surprise_pct: eRow.surprise_pct } : null;
  if (eps) {
    const diff = eps.actual - eps.estimate;
    if (diff > 0.004) positives.push(`הרווח למניה${lastQ} (${eps.actual.toFixed(2)}$) היה גבוה מתחזית האנליסטים (${eps.estimate.toFixed(2)}$).`);
    else if (diff < -0.004) negatives.push(`הרווח למניה${lastQ} (${eps.actual.toFixed(2)}$) היה נמוך מתחזית האנליסטים (${eps.estimate.toFixed(2)}$).`);
  }
  const accel = m?.quarter_growth != null && m.prev_quarter_growth != null ? m.quarter_growth - m.prev_quarter_growth : null;
  const takeaways: string[] = [];
  if (a.revenue !== null && b?.revenue) takeaways.push(`ההכנסות: ${money(a.revenue, C)}, ${formatPct((a.revenue / b.revenue - 1) * 100, 0)} מול התקופה המקבילה.`);
  if (accel !== null && Math.abs(accel) >= 2) takeaways.push(accel > 0 ? `הצמיחה האיצה: ${m!.prev_quarter_growth!.toFixed(0)}% ברבעון הקודם, ${m!.quarter_growth!.toFixed(0)}% עכשיו.` : `הצמיחה האטה: ${m!.prev_quarter_growth!.toFixed(0)}% ברבעון הקודם, ${m!.quarter_growth!.toFixed(0)}% עכשיו.`);
  if (a.net_income !== null) takeaways.push(a.net_income >= 0 ? `רווח נקי של ${money(a.net_income, C)}.` : `הפסד נקי של ${money(-a.net_income, C)}.`);
  if (eps) takeaways.push(Math.abs(eps.actual - eps.estimate) <= 0.004 ? `הרווח למניה${lastQ} היה בדיוק לפי התחזית.` : `הרווח למניה${lastQ} ${eps.actual > eps.estimate ? "עקף" : "פספס"} את תחזית האנליסטים.`);
  if (m?.net_cash != null) takeaways.push(m.net_cash >= 0 ? `בקופה יש ${money(m.net_cash, C)} יותר מהחוב.` : `החוב גדול מהקופה ב-${money(-m.net_cash, C)}.`);

  const watch: string[] = [];
  if (accel !== null && accel <= -2) watch.push("האם הצמיחה ממשיכה להאט ברבעון הבא.");
  else if (m?.quarter_growth != null && m.quarter_growth >= 15) watch.push(`האם החברה שומרת על קצב צמיחה של כ-${m.quarter_growth.toFixed(0)}%.`);
  if (m?.operating_margin != null && m.operating_margin < 0) watch.push("האם ההפסד התפעולי קטן.");
  else if (m?.operating_margin_change != null && m.operating_margin_change <= -2) watch.push("האם שולי הרווח מתייצבים.");
  if (m?.runway_months != null) watch.push(`קצב שריפת המזומן: הקופה מספיקה לכ-${Math.min(m.runway_months, 60).toFixed(0)}${m.runway_months > 60 ? "+" : ""} חודשים.`);
  if (m?.share_growth != null && m.share_growth > 5) watch.push("האם החברה ממשיכה להנפיק מניות חדשות.");
  watch.push("התחזית של ההנהלה לרבעון הבא: לרוב היא מזיזה את המניה יותר מהתוצאות עצמן.");

  const r = c.recommendations?.[0];
  const r3 = c.recommendations?.[3] ?? c.recommendations?.at(-1);
  const total = r ? r.buy + r.hold + r.sell : 0;
  const analysts = r && total > 0
    ? `${r.buy} מתוך ${total} אנליסטים ממליצים לקנות, ${r.hold} להחזיק ו-${r.sell} למכור.` + (r3 && r3 !== r && r3.buy !== r.buy ? ` לפני כמה חודשים: ${r3.buy} המלצות קנייה.` : "")
    : null;

  const links: ReportBreakdown["links"] = [];
  const press = c.filings?.find((x) => hasItem(x, "2.02"));
  const doc = c.filings?.find((x) => /^(10-Q|10-K|20-F|40-F)$/.test(x.form));
  if (press) links.push({ label: `הודעת התוצאות (${formatDateHe(press.date)})`, url: press.url });
  if (doc) links.push({ label: `הדוח המלא ${doc.form} (${formatDateHe(doc.date)})`, url: doc.url });
  return { period_end: a.end, annual, filed: f.filed, rows, takeaways: takeaways.slice(0, 5), positives, negatives, watch: watch.slice(0, 4), eps, analysts, links };
}

/* ----------------------------- Financial strength ----------------------------- */

export type Level = "good" | "ok" | "bad" | "unknown";
export interface HealthRow {
  label: string;
  value: string;
  level: Level;
  explain: string;
}
export interface HealthReport {
  verdict: "strong" | "ok" | "weak" | "unknown";
  verdict_he: string;
  rows: HealthRow[];
  /** Does the business need to raise money / face refinancing risk? */
  funding_he: string;
  as_of: string;
}

export function healthReport(c: CompanyPayload, nowMs = Date.now()): HealthReport | null {
  const m = companyMetrics(c.financials);
  if (!m) return null;
  const C = m.currency;
  const rows: HealthRow[] = [];
  rows.push({
    label: "קופה מול חוב",
    value: m.net_cash === null ? "—" : m.net_cash >= 0 ? `עודף ${money(m.net_cash, C)}` : `חוב נטו ${money(-m.net_cash, C)}`,
    level: m.net_cash === null ? "unknown" : m.net_cash >= 0 ? "good" : m.cfo !== null && m.cfo > 0 && -m.net_cash < ((m.cfo * 12) / m.months) * 4 ? "ok" : "bad",
    explain: m.net_cash === null ? "סכום החוב לא מופיע בדיווח בצורה מלאה, ולכן לא חישבנו אותו." : `קופה, כולל השקעות: ${money(m.cash, C)}. חוב: ${m.debt === 0 ? "לא דווח" : money(m.debt, C)}.${m.net_cash < 0 && m.cfo && m.cfo > 0 ? ` בקצב המזומן הנוכחי, כ-${(-m.net_cash / ((m.cfo * 12) / m.months)).toFixed(1)} שנים להחזיר.` : ""}`,
  });
  rows.push({
    label: "חוב ביחס להון",
    value: m.debt_to_equity === null ? "—" : m.debt_to_equity.toFixed(2),
    level: m.debt_to_equity === null ? (m.equity !== null && m.equity <= 0 ? "bad" : "unknown") : m.debt_to_equity < 0.7 ? "good" : m.debt_to_equity < 2 ? "ok" : "bad",
    explain: m.equity !== null && m.equity <= 0 ? "ההון שלילי: ההתחייבויות גדולות מהנכסים. קורה גם בחברות רווחיות שקנו הרבה מניות של עצמן." : "מתחת ל-1: יותר כסף של בעלי המניות מאשר של מלווים.",
  });
  rows.push({
    label: "כיסוי הריבית",
    value: m.interest_coverage === null ? (m.debt === 0 ? "אין חוב" : "—") : m.interest_coverage <= 0 ? "אין כיסוי" : `פי ${m.interest_coverage > 99 ? "99+" : m.interest_coverage.toFixed(1)}`,
    level: m.interest_coverage === null ? (m.debt === 0 ? "good" : "unknown") : m.interest_coverage >= 6 ? "good" : m.interest_coverage >= 2.5 ? "ok" : (m.net_cash !== null && m.net_cash > 0) || (m.cash_interest_coverage ?? 0) >= 6 ? "ok" : "bad",
    explain: `כמה פעמים הרווח התפעולי מכסה את תשלומי הריבית. מעל 6 נוח, מתחת ל-2.5 לחוץ.${m.interest_coverage !== null && m.interest_coverage < 2.5 && m.net_cash !== null && m.net_cash > 0 ? " כאן הקופה גדולה מהחוב, אז זה פחות מדאיג." : m.interest_coverage !== null && m.interest_coverage < 2.5 && (m.cash_interest_coverage ?? 0) >= 6 ? " כאן המזומן מהפעילות מכסה את הריבית הרבה פעמים, אז זה פחות מדאיג." : ""}`,
  });
  rows.push({
    label: "כמה זמן הקופה תספיק",
    value: m.fcf === null ? "—" : m.fcf >= 0 ? "לא שורפת מזומן" : m.runway_months === null ? "—" : m.runway_months > 60 ? "יותר מ-5 שנים" : `כ-${m.runway_months.toFixed(0)} חודשים`,
    level: m.fcf === null ? "unknown" : m.fcf >= 0 ? "good" : m.runway_months === null ? "unknown" : m.runway_months >= 24 ? "ok" : "bad",
    explain: m.fcf === null ? "חסר נתון מזומן בדוח." : `תזרים חופשי ${periodHe(m)}: ${money(m.fcf, C)}.${m.cfo !== null && m.cfo > 0 && m.fcf < 0 ? " הפעילות עצמה מכניסה מזומן, וההוצאה היא על השקעות." : ""}`,
  });
  const trend = m.current_ratio !== null && m.current_ratio_year_ago !== null ? m.current_ratio - m.current_ratio_year_ago : null;
  rows.push({
    label: "כסף לשנה הקרובה",
    value: m.current_ratio === null ? "—" : m.current_ratio.toFixed(2),
    level: m.current_ratio === null ? "unknown" : m.current_ratio >= 1.5 ? "good" : m.current_ratio >= 1 ? "ok" : m.cfo !== null && m.cfo > 0 ? "ok" : "bad",
    explain: `מעל 1: הנכסים לטווח קצר מכסים את התשלומים של השנה הקרובה.${trend === null ? "" : Math.abs(trend) < 0.1 ? " יציב מול לפני שנה." : trend > 0 ? ` השתפר מ-${m.current_ratio_year_ago!.toFixed(2)} לפני שנה.` : ` ירד מ-${m.current_ratio_year_ago!.toFixed(2)} לפני שנה.`}`,
  });

  const bad = rows.filter((r) => r.level === "bad").length;
  const known = rows.filter((r) => r.level !== "unknown").length;
  const good = rows.filter((r) => r.level === "good").length;
  const verdict: HealthReport["verdict"] = known < 3 ? "unknown" : bad >= 2 ? "weak" : bad === 0 && good >= 3 ? "strong" : "ok";
  const raise = c.filings?.find((x) => /^(S-3|S-3ASR|424B[2345]|F-3)/.test(x.form) && within(x.date, 200, nowMs));
  const funding: string[] = [];
  if (m.fcf !== null && m.fcf < 0) {
    funding.push(m.runway_months !== null && m.runway_months < 18 ? "סביר שתצטרך לגייס כסף בשנה הקרובה." : m.runway_months !== null && m.runway_months < 36 ? "ייתכן שתצטרך לגייס כסף בשנתיים-שלוש הקרובות." : "הקופה גדולה ביחס לשריפה, אז אין לחץ מיידי לגייס.");
  } else if (m.fcf !== null) funding.push("העסק מממן את עצמו מהפעילות.");
  if (m.net_cash !== null && m.net_cash < 0 && m.interest_coverage !== null && m.interest_coverage < 2.5 && (m.cash_interest_coverage ?? 0) < 6) funding.push("יש סיכון במיחזור החוב, במיוחד אם הריבית תעלה.");
  if (raise) funding.push(`ב-${formatDateHe(raise.date)} הגישה מסמך שמאפשר הנפקת ניירות ערך (${raise.form}). זה לא אומר שבהכרח תגייס.`);
  return {
    verdict,
    verdict_he: { strong: "מצב פיננסי חזק", ok: "מצב פיננסי סביר", weak: "מצב פיננסי חלש", unknown: "אין מספיק נתונים" }[verdict],
    rows,
    funding_he: funding.join(" ") || "אין מספיק נתונים כדי להעריך אם תצטרך לגייס כסף.",
    as_of: m.as_of,
  };
}

/* ----------------------------- Management ----------------------------- */

export interface ManagementReport {
  /** 1–5 with one decimal, or null when fewer than 3 parts could be scored. */
  score: number | null;
  parts: Array<{ label: string; score: number | null; text: string }>;
  notes: string[];
  proxy_url: string | null;
}

export function managementReport(c: CompanyPayload, nowMs = Date.now()): ManagementReport {
  const m = companyMetrics(c.financials);
  const parts: ManagementReport["parts"] = [];
  const clamp = (v: number) => Math.max(1, Math.min(5, v));

  const rg = m?.revenue_growth ?? null;
  const omc = m?.operating_margin_change ?? null;
  parts.push({
    label: "ביצועים בשנה האחרונה",
    score: rg === null ? null : clamp(3 + (rg >= 20 ? 1 : rg >= 5 ? 0.5 : rg < 0 ? -1 : 0) + (omc === null ? 0 : omc >= 2 ? 1 : omc <= -5 ? -1 : 0)),
    text: rg === null ? "אין נתונים." : `הכנסות ${formatPct(rg, 0)}${omc === null ? "" : `, שולי הרווח התפעולי ${omc >= 0 ? "עלו" : "ירדו"} ב-${Math.abs(omc).toFixed(1)} נקודות`}.`,
  });

  const e = (c.eps_history ?? []).filter((x) => x.actual !== null && x.estimate !== null).slice(0, 4);
  const beats = e.filter((x) => x.actual! >= x.estimate! - 0.004).length;
  parts.push({
    label: "עמידה בציפיות",
    score: e.length < 3 ? null : clamp(1 + (beats / e.length) * 4),
    text: e.length ? `ב-${beats} מתוך ${e.length} הרבעונים האחרונים הרווח עמד בתחזית האנליסטים או עקף אותה. זו תחזית האנליסטים, לא התחזית של ההנהלה.` : "אין נתונים.",
  });

  const sg = m?.share_growth ?? null;
  const bb = m?.buybacks ?? null;
  parts.push({
    label: "שימוש בכסף של בעלי המניות",
    score: sg === null ? null : clamp(sg <= -1 ? 5 : sg <= 1 ? 4 : sg <= 3 ? 3 : sg <= 10 ? 2 : 1),
    text: sg === null ? "אין נתון אמין על מספר המניות (ייתכן פיצול מניות או הנפקה)." : `מספר המניות ${Math.abs(sg) < 0.5 ? "כמעט לא השתנה" : sg > 0 ? `גדל ב-${p0(sg)}` : `קטן ב-${p0(sg)}`} בשנה.${bb && bb > 0 ? ` החברה קנתה מניות של עצמה ב-${money(bb, m!.currency)}.` : ""}`,
  });

  const ins = c.insiders;
  parts.push({
    label: "קניות ומכירות של בכירים",
    score: ins === null ? null : ins.buy_value > 100_000 && ins.buy_value >= ins.sell_value ? 5 : ins.buys > 0 ? 3.5 : ins.sells === 0 ? 3 : ins.sell_value > 100e6 ? 2 : 2.5,
    text: ins === null ? "אין נתונים." : ins.buys + ins.sells === 0 ? "לא היו קניות או מכירות בבורסה בחצי השנה האחרונה." : `${ins.buys ? `${ins.buys} קניות (${money(ins.buy_value)})` : "אין קניות"}, ${ins.sells ? `${ins.sells} עסקאות מכירה (${money(ins.sell_value)})` : "אין מכירות"} בחצי השנה האחרונה.`,
  });

  const sbc = m?.sbc_pct ?? null;
  parts.push({
    label: "תגמול במניות",
    score: sbc === null ? null : clamp(sbc < 3 ? 5 : sbc < 8 ? 4 : sbc < 15 ? 3 : sbc < 30 ? 2 : 1),
    text: sbc === null ? "אין נתונים." : `שווה ${p0(sbc)} מההכנסות (כל העובדים, לא רק ההנהלה).`,
  });

  const scored = parts.filter((x) => x.score !== null);
  const score = scored.length >= 3 ? Math.round((scored.reduce((a, x) => a + x.score!, 0) / scored.length) * 10) / 10 : null;
  const notes: string[] = [];
  const changes = c.filings?.filter((f) => hasItem(f, "5.02") && within(f.date, 365, nowMs)) ?? [];
  if (c.filings) notes.push(changes.length ? `${changes.length} דיווחים בשנה האחרונה על שינויים בהנהלה, בדירקטוריון או בתגמול שלהם (האחרון: ${formatDateHe(changes[0].date)}).` : "לא נמצאו דיווחים על שינויים בהנהלה או בדירקטוריון בשנה האחרונה.");
  notes.push("הציון לא בודק אופי, חזון או את שכר המנכ\"ל. אלה מופיעים במסמך לבעלי המניות.");
  return { score, parts, notes, proxy_url: c.filings?.find((f) => f.form === "DEF 14A")?.url ?? null };
}

export type { CompanyMetrics };
