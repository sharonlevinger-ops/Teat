import { formatPct, formatPrice } from "./format.ts";

/** Alert rule types and pure evaluation helpers, shared by the device (thresholdAlerts.ts) and server push jobs. */

export type AlertKind = "price_above" | "price_below" | "move_pct" | "move_vol" | "news";

export interface ThresholdRule {
  id: string;
  ticker: string;
  asset_name: string;
  kind: AlertKind;
  /** Price level for price_above/below, absolute % for move_pct, multiple of the usual daily move for move_vol, unused for news. */
  value: number | null;
  /** move_vol only: the asset's usual daily move in % (daily volatility), refreshed when the asset page is opened. */
  vol_daily_pct?: number | null;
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
  move_vol: "תנועה חריגה ביחס לרגיל, פי",
  news: "כותרת חדשה על הנכס",
};

/** Re-arm cooldown after a rule fires. */
export const COOLDOWN_MS = 30 * 60_000;

export function conditionMet(r: ThresholdRule, price: number | null, change: number | null): boolean {
  if (r.value === null) return false;
  if (r.kind === "price_above") return price !== null && price >= r.value;
  if (r.kind === "price_below") return price !== null && price <= r.value;
  if (r.kind === "move_pct") return change !== null && Math.abs(change) >= r.value;
  if (r.kind === "move_vol") return change !== null && !!r.vol_daily_pct && r.vol_daily_pct > 0 && Math.abs(change) >= r.value * r.vol_daily_pct;
  return false;
}

export function messageFor(r: ThresholdRule, price: number | null, change: number | null): string {
  if (r.kind === "move_pct") return `${r.asset_name} זז ${formatPct(change)} ביממה האחרונה`;
  if (r.kind === "move_vol") {
    const usual = r.vol_daily_pct ? ` (תנועה רגילה: כ-\u2066${r.vol_daily_pct.toFixed(1)}%\u2069)` : "";
    return `${r.asset_name} זז ${formatPct(change)} ביממה האחרונה, תנועה חריגה${usual}`;
  }
  const dir = r.kind === "price_above" ? "עלה מעל" : "ירד מתחת";
  return `${r.asset_name} ${dir} ${r.label_he ? `ה${r.label_he} ` : ""}${formatPrice(r.value)}. המחיר עכשיו ${formatPrice(price)}`;
}


/** Usual daily move in % from annualized volatility (365 trading days for crypto, 252 for stocks). */
export function dailyVolPct(annualPct: number | null | undefined, assetType: string): number | null {
  if (typeof annualPct !== "number" || !(annualPct > 0)) return null;
  return annualPct / Math.sqrt(assetType === "crypto" ? 365 : 252);
}

/** The part of a journal entry the exit-condition check needs (shared by the device and the server push job). */
export interface JournalExitLike {
  id: string;
  ticker: string;
  name: string;
  exit_below?: number | null;
  exit_above?: number | null;
  exit_closed_at?: number | null;
}

/** Journal exit conditions as price rules, so the server push job checks them like any other price alert. */
export function exitRulesFromJournal(entries: JournalExitLike[]): ThresholdRule[] {
  const out: ThresholdRule[] = [];
  for (const e of entries) {
    if (!e || typeof e.ticker !== "string" || e.exit_closed_at) continue;
    const base = { ticker: e.ticker, asset_name: e.name, enabled: true, armed: true, created_at: 0, last_triggered_at: null, news_marker: null };
    if (typeof e.exit_below === "number" && e.exit_below > 0) out.push({ ...base, id: `jx-${e.id}-below`, kind: "price_below", value: e.exit_below, label_he: "רצפת התזה" });
    if (typeof e.exit_above === "number" && e.exit_above > 0) out.push({ ...base, id: `jx-${e.id}-above`, kind: "price_above", value: e.exit_above, label_he: "יעד התזה" });
  }
  return out;
}

/** Which exit condition of an entry holds at this price, if any. */
export function exitHit(e: JournalExitLike, price: number | null): "below" | "above" | null {
  if (price === null || e.exit_closed_at) return null;
  if (typeof e.exit_below === "number" && e.exit_below > 0 && price <= e.exit_below) return "below";
  if (typeof e.exit_above === "number" && e.exit_above > 0 && price >= e.exit_above) return "above";
  return null;
}

/** A watched sector whose stocks moved this much on average today triggers a server alert. */
export const SECTOR_MOVE_PCT = 3;

/** Average daily move of a sector from its stocks' live changes; null when fewer than half have a live price. */
export function sectorMove(changes: Array<number | null | undefined>): number | null {
  const fresh = changes.filter((c): c is number => typeof c === "number" && Number.isFinite(c));
  if (fresh.length === 0 || fresh.length < Math.ceil(changes.length / 2)) return null;
  return fresh.reduce((a, b) => a + b, 0) / fresh.length;
}
