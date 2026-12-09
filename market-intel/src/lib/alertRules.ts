import { formatPct, formatPrice } from "./format";

/** Alert rule types and pure evaluation helpers, shared by the device (thresholdAlerts.ts) and server push jobs. */

export type AlertKind = "price_above" | "price_below" | "move_pct" | "news";

export interface ThresholdRule {
  id: string;
  ticker: string;
  asset_name: string;
  kind: AlertKind;
  /** Price level for price_above/below, absolute % for move_pct, unused for news. */
  value: number | null;
  /** Optional label, e.g. "תקרה" / "רצפה" when created from a detected level. */
  label_he: string | null;
  enabled: boolean;
  armed: boolean;
  created_at: number;
  last_triggered_at: number | null;
  /** For news rules: ISO time of the newest headline already seen. */
  news_marker: string | null;
}

export interface AlertEvent {
  id: string;
  rule_id: string;
  ticker: string;
  message_he: string;
  triggered_at: number;
}

export const ALERT_KIND_LABEL_HE: Record<AlertKind, string> = {
  price_above: "המחיר עולה מעל",
  price_below: "המחיר יורד מתחת",
  move_pct: "תנועה יומית חדה של לפחות",
  news: "כותרת חדשה על הנכס",
};

/** Re-arm cooldown after a rule fires. */
export const COOLDOWN_MS = 30 * 60_000;

export function conditionMet(r: ThresholdRule, price: number | null, change: number | null): boolean {
  if (r.value === null) return false;
  if (r.kind === "price_above") return price !== null && price >= r.value;
  if (r.kind === "price_below") return price !== null && price <= r.value;
  if (r.kind === "move_pct") return change !== null && Math.abs(change) >= r.value;
  return false;
}

export function messageFor(r: ThresholdRule, price: number | null, change: number | null): string {
  if (r.kind === "move_pct") return `${r.asset_name} זז ${formatPct(change)} ביממה האחרונה`;
  const dir = r.kind === "price_above" ? "עלה מעל" : "ירד מתחת";
  return `${r.asset_name} ${dir} ${r.label_he ? `ה${r.label_he} ` : ""}${formatPrice(r.value)}. המחיר עכשיו ${formatPrice(price)}`;
}

