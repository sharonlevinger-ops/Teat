import type { AssetIntelPayload } from "@/types/assetIntel";

/**
 * "מה המספרים אומרים עכשיו": strengths and risks computed from today's data, so they never go out of date
 * (unlike the hand-written texts). Each line appears only when the number is clear-cut.
 */
export interface LiveFacts {
  strengths: string[];
  risks: string[];
}

const pct = (v: number) => `${Math.abs(v).toFixed(0)}%`;

/** `operatingMargin` (from the official filings, when loaded) tells a real profit from a one-time gain. */
export function liveFacts(d: AssetIntelPayload, operatingMargin: number | null = null): LiveFacts {
  const strengths: string[] = [];
  const risks: string[] = [];
  const crypto = d.asset_type === "crypto";

  // One-year move from the 1Y history.
  const y = d.history?.["1Y"] ?? [];
  const first = y[0]?.close;
  const last = d.valuation.current_price ?? y[y.length - 1]?.close;
  if (first && last && y.length > 150) {
    const ch = (last / first - 1) * 100;
    if (ch >= 100) risks.push(`עלה ${pct(ch)} בשנה האחרונה. אחרי עליות חזקות כאלה, ירידות חדות נפוצות יותר.`);
    else if (ch >= 30) strengths.push(`עלה ${pct(ch)} בשנה האחרונה.`);
    else if (ch <= -50) risks.push(`ירד ${pct(ch)} בשנה האחרונה.`);
  }

  // Volatility: the usual daily move.
  const vol = d.technicals.volatility_annual_pct;
  if (vol !== null && vol !== undefined) {
    const daily = vol / Math.sqrt(crypto ? 365 : 252);
    if (vol >= (crypto ? 90 : 60)) risks.push(`תנודתי מאוד: ביום רגיל זז בערך ${daily.toFixed(1)}%.`);
    else if (vol <= (crypto ? 45 : 25)) strengths.push(`יציב יחסית לתחום: ביום רגיל זז בערך ${daily.toFixed(1)}%.`);
  }

  // Coins: how much of the supply is already trading.
  const o = d.onchain_market;
  const mc = d.profile.market_cap;
  if (o?.fdv && mc && o.fdv > 0) {
    const share = (mc / o.fdv) * 100;
    if (share < 70) risks.push(`רק ${pct(share)} מהמטבעות כבר במחזור. השאר ייכנסו לשוק עם הזמן, וזה עלול ללחוץ על המחיר.`);
    else if (share >= 95) strengths.push(`כמעט כל המטבעות כבר במחזור (${pct(share)}), אז אין \"הצפה\" צפויה של מטבעות חדשים.`);
  }

  // Stocks: valuation, profit and growth.
  const f = d.fundamentals;
  const pe = d.valuation.pe_trailing;
  const ps = d.valuation.ps_ratio;
  if (f) {
    if (f.net_margin_pct !== null && f.net_margin_pct < 0) risks.push(`מפסידה כסף כרגע (שולי רווח ${f.net_margin_pct.toFixed(0)}%).`);
    else if (f.net_margin_pct !== null && f.net_margin_pct > 0 && operatingMargin !== null && operatingMargin < 0) risks.push("הרווח המדווח לא הגיע מהעסק עצמו: מהפעילות השוטפת החברה מפסידה.");
    else if (f.net_margin_pct !== null && f.net_margin_pct >= 20) strengths.push(`רווחית מאוד: מכל 100$ הכנסות נשארים כ-${f.net_margin_pct.toFixed(0)}$ רווח.`);
    if (pe !== null && pe >= 300) risks.push("הרווח כמעט אפסי ביחס למחיר, ולכן מכפיל הרווח לא אומר כאן הרבה. עדיף להסתכל על מכפיל המכירות.");
    else if (pe !== null && pe >= 60) risks.push(`יקרה יחסית לרווחים: מכפיל רווח ${pe.toFixed(0)} (משלמים ${pe.toFixed(0)} שנות רווח).`);
    else if ((pe === null || pe <= 0) && ps !== null && ps >= 20) risks.push(`יקרה יחסית להכנסות: השווי הוא פי ${ps.toFixed(0)} מההכנסות השנתיות.`);
    if (f.revenue_growth_yoy_pct !== null && f.revenue_growth_yoy_pct >= 25) strengths.push(`ההכנסות צומחות מהר: ${pct(f.revenue_growth_yoy_pct)} בשנה.`);
    else if (f.revenue_growth_yoy_pct !== null && f.revenue_growth_yoy_pct < 0) risks.push(`ההכנסות ירדו ב-${pct(f.revenue_growth_yoy_pct)} בשנה האחרונה.`);
  }

  // Short trading history.
  if (d.history_note_he && d.asset_type === "equity" && y.length > 0) risks.push("נסחרת זמן קצר, אז יש מעט היסטוריה לבדוק איך היא מתנהגת.");

  return { strengths, risks };
}
