/**
 * Decision quality score (ציון איכות החלטות) from the decision journal. Pure functions, shared by the
 * weekly review and tests. Three parts, each a share of the entries it applies to:
 *  - direction: decisions at least a week old whose price went the way the decision implied
 *  - plan: decisions written with an exit condition (a price where the thesis breaks, or a target)
 *  - on time: due reviews done within 3 days of the reminder
 * The overall score is the average of the parts that have enough entries.
 */

export interface QualityEntry {
  ticker: string;
  action: "buy" | "sell" | "watch" | "idea";
  price_at: number | null;
  created_at: number;
  revisit_at: number | null;
  revisited_at: number | null;
  exit_below?: number | null;
  exit_above?: number | null;
}

export interface QualityPart {
  hits: number;
  total: number;
  /** 0–100, or null when there are fewer than MIN_SAMPLE entries. */
  pct: number | null;
}

export interface DecisionQuality {
  direction: QualityPart;
  plan: QualityPart;
  on_time: QualityPart;
  /** 0–100 average of the parts that have a pct, or null when none does. */
  score: number | null;
}

export const MIN_SAMPLE = 3;
const WEEK_MS = 7 * 86400_000;
const ON_TIME_GRACE_MS = 3 * 86400_000;

const part = (hits: number, total: number): QualityPart => ({ hits, total, pct: total >= MIN_SAMPLE ? Math.round((hits / total) * 100) : null });

export function decisionQuality(entries: QualityEntry[], priceOf: (ticker: string) => number | null, now = Date.now()): DecisionQuality {
  let dirHits = 0;
  let dirTotal = 0;
  for (const e of entries) {
    if (now - e.created_at < WEEK_MS || e.price_at === null || e.price_at <= 0) continue;
    const price = priceOf(e.ticker);
    if (price === null || price === e.price_at) continue;
    dirTotal++;
    const up = price > e.price_at;
    if (e.action === "sell" ? !up : up) dirHits++;
  }
  const planHits = entries.filter((e) => (e.exit_below ?? 0) > 0 || (e.exit_above ?? 0) > 0).length;
  const dueList = entries.filter((e) => e.revisit_at !== null && e.revisit_at <= now);
  const onTimeHits = dueList.filter((e) => e.revisited_at !== null && e.revisited_at - (e.revisit_at as number) <= ON_TIME_GRACE_MS).length;

  const direction = part(dirHits, dirTotal);
  const plan = part(planHits, entries.length);
  const on_time = part(onTimeHits, dueList.length);
  const pcts = [direction.pct, plan.pct, on_time.pct].filter((p): p is number => p !== null);
  return { direction, plan, on_time, score: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null };
}
