import type { CompanyMetrics } from "./metrics.ts";

/**
 * Competitive advantage ("moat"). The nine 1–5 ratings are a hand-written estimate for the known companies
 * (same approach as assetGuide.ts, checked December 2026); the direction is computed from the reported numbers.
 */
export const MOAT_FACTORS = ["מותג", "אפקט רשת", "קשה לעזוב", "יתרון עלות", "גודל בשוק", "פטנטים וידע", "הפצה", "רגולציה", "נאמנות לקוחות"] as const;

const R: Record<string, string> = {
  SPCX: "545554454",
  PANW: "425344434",
  CRWD: "445344434",
  FTNT: "424444434",
  CHKP: "324333334",
  ZS: "334333333",
  NET: "443443434",
  IONQ: "312124222",
  RGTI: "211113122",
  QBTS: "312124222",
  QUBT: "111112111",
  ARQQ: "111113121",
  LMT: "525355455",
  RTX: "525455455",
  NOC: "415345455",
  ESLT: "414334454",
  AVAV: "313334344",
  KTOS: "213423343",
  VST: "213442342",
  CEG: "315453354",
  GEV: "524455434",
  CCJ: "313443354",
  LNG: "315443454",
};

export function moatRatings(ticker: string): number[] | null {
  const s = R[ticker];
  return s ? [...s].map(Number) : null;
}

export const moatAverage = (r: number[]) => r.reduce((a, b) => a + b, 0) / r.length;

export type MoatDirection = "expanding" | "stable" | "shrinking";
export const MOAT_DIR_HE: Record<MoatDirection, string> = { expanding: "מתרחב", stable: "יציב", shrinking: "מצטמצם" };

/** Growth relative to the rival, plus the change in margins, say whether the advantage is growing or shrinking. */
export function moatDirection(m: CompanyMetrics | null, rival?: CompanyMetrics | null): { dir: MoatDirection; why: string } | null {
  if (!m || m.revenue_growth === null) return null;
  let s = 0;
  const why: string[] = [];
  const gm = m.gross_margin_change;
  if (gm !== null && gm >= 1) (s++, why.push("שולי הרווח הגולמי עולים"));
  if (gm !== null && gm <= -1) (s--, why.push("שולי הרווח הגולמי יורדים"));
  const om = m.operating_margin_change;
  if (om !== null && om >= 2) (s++, why.push("הרווחיות התפעולית משתפרת"));
  if (om !== null && om <= -2) (s--, why.push("הרווחיות התפעולית נחלשת"));
  if (rival?.revenue_growth != null) {
    const d = m.revenue_growth - rival.revenue_growth;
    if (d >= 5) (s++, why.push("צומחת מהר יותר מהמתחרה"));
    if (d <= -5) (s--, why.push("צומחת לאט יותר מהמתחרה"));
  } else if (m.revenue_growth < 0) (s--, why.push("ההכנסות יורדות"));
  return { dir: s >= 2 ? "expanding" : s <= -2 ? "shrinking" : "stable", why: why.join(", ") || "אין שינוי בולט במספרים" };
}
