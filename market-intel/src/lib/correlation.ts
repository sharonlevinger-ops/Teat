import type { Candle } from "@/types/assetIntel";

/**
 * How closely an asset's daily moves follow Bitcoin's (Pearson correlation of daily returns).
 * Days are matched by UTC calendar date; an equity's return between two trading days is compared with
 * Bitcoin's return between the same two dates (Bitcoin also trades on weekends, so those are skipped).
 */

export interface BtcLink {
  /** -1 … 1: 1 = moves with Bitcoin, 0 = unrelated, -1 = moves against it. */
  correlation: number;
  /** Number of daily returns compared. */
  samples: number;
  /** Calendar window in days. */
  days: number;
}

const MIN_SAMPLES = 30;
const dayKey = (ts: number) => Math.floor(ts / 86400);

/** Daily returns of `asset` and `ref` over the last `days` calendar days, matched by UTC date. */
function pairedReturns(asset: Candle[], ref: Candle[], days: number): { ra: number[]; rb: number[] } {
  const refClose = new Map(ref.map((c) => [dayKey(c.timestamp), c.close]));
  const lastDay = dayKey(asset[asset.length - 1].timestamp);
  const points = asset
    .filter((c) => dayKey(c.timestamp) > lastDay - days && refClose.has(dayKey(c.timestamp)))
    .map((c) => ({ a: c.close, b: refClose.get(dayKey(c.timestamp))! }));
  const ra: number[] = [];
  const rb: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1];
    const p1 = points[i];
    if (p0.a > 0 && p0.b > 0) {
      ra.push(p1.a / p0.a - 1);
      rb.push(p1.b / p0.b - 1);
    }
  }
  return { ra, rb };
}

function stats(ra: number[], rb: number[]): { cov: number; va: number; vb: number } {
  const mean = (x: number[]) => x.reduce((s, v) => s + v, 0) / x.length;
  const ma = mean(ra);
  const mb = mean(rb);
  let cov = 0;
  let va = 0;
  let vb = 0;
  for (let i = 0; i < ra.length; i++) {
    cov += (ra[i] - ma) * (rb[i] - mb);
    va += (ra[i] - ma) ** 2;
    vb += (rb[i] - mb) ** 2;
  }
  return { cov, va, vb };
}

export function btcCorrelation(asset: Candle[], btc: Candle[], days = 90): BtcLink | null {
  if (asset.length < 2 || btc.length < 2) return null;
  const { ra, rb } = pairedReturns(asset, btc, days);
  if (ra.length < MIN_SAMPLES) return null;
  const { cov, va, vb } = stats(ra, rb);
  if (va === 0 || vb === 0) return null;
  const r = cov / Math.sqrt(va * vb);
  return { correlation: Math.max(-1, Math.min(1, Number(r.toFixed(2)))), samples: ra.length, days };
}

/** How an asset moves relative to a market reference (Bitcoin for coins, the S&P 500 for stocks). */
export interface MarketBehavior {
  ref: "BTC" | "SPX";
  ref_label_he: string;
  /** Average move of the asset for a 1% move of the reference (regression slope of daily returns). */
  beta: number;
  correlation: number;
  samples: number;
  days: number;
}

export function marketBehavior(asset: Candle[], refCandles: Candle[], ref: MarketBehavior["ref"], days = 90): MarketBehavior | null {
  if (asset.length < 2 || refCandles.length < 2) return null;
  const { ra, rb } = pairedReturns(asset, refCandles, days);
  if (ra.length < MIN_SAMPLES) return null;
  const { cov, va, vb } = stats(ra, rb);
  if (va === 0 || vb === 0) return null;
  return {
    ref,
    ref_label_he: ref === "BTC" ? "ביטקוין" : "S&P 500",
    beta: Number((cov / vb).toFixed(2)),
    correlation: Math.max(-1, Math.min(1, Number((cov / Math.sqrt(va * vb)).toFixed(2)))),
    samples: ra.length,
    days,
  };
}

/** Plain-Hebrew strength label for the correlation. */
export function btcLinkLabelHe(r: number): { label: string; explain: string } {
  const a = Math.abs(r);
  if (r <= -0.3) return { label: "הפוך", explain: "כשהביטקוין עולה, הנכס הזה נוטה דווקא לרדת." };
  if (a < 0.3) return { label: "חלש", explain: "התנועה של הנכס כמעט לא קשורה לביטקוין." };
  if (a < 0.6) return { label: "בינוני", explain: "הנכס זז לעיתים קרובות באותו כיוון כמו הביטקוין, אבל לא תמיד." };
  return { label: "חזק", explain: "הנכס זז בדרך כלל יחד עם הביטקוין. מבחינת סיכון, זו כמעט השקעה בקריפטו." };
}
