import type { AssetIntelPayload } from "@/types/assetIntel";
import type { CompanyPayload } from "@/types/company";
import { companyMetrics } from "./metrics.ts";
import { healthReport, money, redFlags } from "./analysis.ts";

/** Six quick questions before following a new asset. ok: true = fine, false = attention, null = unknown. */
export interface CheckItem {
  q: string;
  ok: boolean | null;
  a: string;
}

export function quickChecklist(d: AssetIntelPayload, c: CompanyPayload | null): CheckItem[] {
  const out: CheckItem[] = [];
  const vol = d.technicals.volatility_annual_pct;
  const crypto = d.asset_type === "crypto";
  const daily = vol === null ? null : vol / Math.sqrt(crypto ? 365 : 252);
  const volItem: CheckItem = { q: "התנודות סבירות?", ok: daily === null ? null : daily < (crypto ? 5 : 3), a: daily === null ? "אין מספיק היסטוריה." : `ביום רגיל זז כ-${daily.toFixed(1)}%.` };
  const history = d.history["5Y"].length ? Date.now() / 1000 - d.history["5Y"][0].timestamp : 0;
  const ageItem: CheckItem = { q: "נסחר מספיק זמן?", ok: history ? history > 2 * 365 * 86400 : null, a: history ? `יש היסטוריה של ${history > 4.8 * 365 * 86400 ? "5 שנים ומעלה" : history >= 365 * 86400 ? `כ-${(history / 86400 / 365).toFixed(1)} שנים` : `כ-${Math.max(1, Math.round(history / 86400 / 30))} חודשים`}.` : "אין היסטוריה." };

  if (crypto) {
    const o = d.onchain_market;
    const mc = d.profile.market_cap;
    const share = o?.fdv && mc ? (mc / o.fdv) * 100 : null;
    const liq = o?.volume_24h != null && mc ? (o.volume_24h / mc) * 100 : null;
    const pk = d.peak?.pct_from_peak ?? null;
    out.push({ q: "מטבע גדול ומוכר?", ok: mc === null ? null : mc >= 1e9, a: mc === null ? "אין נתון." : `שווי ${money(mc)}${o?.market_cap_rank ? `, מקום ${o.market_cap_rank}` : ""}.` });
    out.push({ q: "רוב המטבעות כבר בשוק?", ok: share === null ? null : share >= 70, a: share === null ? "אין נתון." : `${share.toFixed(0)}% במחזור.` });
    out.push({ q: "קל לקנות ולמכור?", ok: liq === null ? null : liq >= 1, a: liq === null ? "אין נתון." : `ביום נסחרים ${liq.toFixed(1)}% מהשווי.` });
    out.push({ q: "לא קרס מהשיא?", ok: pk === null ? null : pk > -80, a: pk === null ? "אין נתון." : `${Math.abs(pk).toFixed(0)}% מתחת לשיא.` });
    out.push(volItem, ageItem);
    return out;
  }

  const m = companyMetrics(c?.financials);
  if (c && !c.applicable) {
    out.push({ q: "יש דוחות לבדוק?", ok: null, a: "זו כנראה קרן סל, או חברה שלא מדווחת לרשות בארה\"ב. אין דוחות כספיים לבדוק." });
    out.push(volItem, ageItem);
    const pk = d.peak?.pct_from_peak ?? null;
    out.push({ q: "לא קרסה מהשיא?", ok: pk === null ? null : pk > -50, a: pk === null ? "אין נתון." : `${Math.abs(pk).toFixed(0)}% מתחת לשיא.` });
    return out;
  }
  const g = m?.revenue_growth ?? d.fundamentals?.revenue_growth_yoy_pct ?? null;
  const nm = m?.net_margin ?? d.fundamentals?.net_margin_pct ?? null;
  const h = c ? healthReport(c) : null;
  const pe = d.valuation.pe_trailing;
  const ps = d.valuation.ps_ratio;
  const fl = c ? redFlags(c, d) : null;
  out.push({ q: "ההכנסות גדלות?", ok: g === null ? null : g > 3, a: g === null ? "אין נתון." : `${g >= 0 ? "עלו" : "ירדו"} ב-${Math.abs(g).toFixed(0)}% בשנה.` });
  const om = m?.operating_margin ?? null;
  const oneOff = om !== null && om < 0 && nm !== null && nm > 0;
  out.push({ q: "מרוויחה כסף?", ok: nm === null ? null : nm > 0 && !oneOff, a: oneOff ? `מהפעילות עצמה מפסידה ${Math.abs(om!).toFixed(0)}$ על כל 100$ הכנסות. הרווח המדווח לא הגיע מהעסק עצמו.` : nm === null ? "אין נתון." : nm > 0 ? `נשארים ${nm.toFixed(0)}$ מכל 100$ הכנסות.` : `מפסידה ${Math.abs(nm).toFixed(0)}$ על כל 100$ הכנסות.` });
  out.push({ q: "עומדת בתשלומים?", ok: !h || h.verdict === "unknown" ? null : h.verdict !== "weak", a: h ? `${h.verdict_he}.` : "אין נתון." });
  out.push({ q: "המחיר לא קיצוני?", ok: pe !== null && pe > 0 && !(oneOff && ps !== null) ? pe < 50 : ps !== null ? ps < 15 : null, a: pe !== null && pe > 0 && !(oneOff && ps !== null) ? `מכפיל רווח ${pe.toFixed(0)}.` : ps !== null ? `אין רווח מהפעילות. השווי הוא פי ${ps.toFixed(0)} מההכנסות.` : "אין נתון." });
  out.push({ q: "בלי סימני אזהרה חמורים?", ok: fl?.score == null ? null : fl.score < 6, a: fl?.score == null ? "אין מספיק נתונים." : fl.flags[0] ? `${fl.label}. הבולט: ${fl.flags[0].title}.` : "לא נמצאו במה שנבדק." });
  out.push(volItem);
  return out;
}

export function checklistSummary(items: CheckItem[]): string {
  const ok = items.filter((i) => i.ok === true).length;
  const known = items.filter((i) => i.ok !== null).length;
  if (known < 3) return "אין מספיק נתונים לבדיקה מהירה. כדאי לבדוק במקורות נוספים.";
  if (ok === known) return `${ok} מתוך ${known} תקינים. יש בסיס טוב להמשך בדיקה.`;
  if (ok >= known / 2) return `${ok} מתוך ${known} תקינים. כדאי לקרוא על הנקודות המסומנות לפני שממשיכים.`;
  return `רק ${ok} מתוך ${known} תקינים. זה נכס עם סיכון גבוה יחסית.`;
}
