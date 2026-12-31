import type { Candle } from "../types/assetIntel";

/**
 * The free history source has a per-minute limit, so a saved history can end a day or more before the last session.
 * Averaging such histories mixes different weeks. Here every history is brought to the same last session with the
 * live quote (price and day change), and one that is older than that is left out.
 */

const DAY = 86400;
const TOLERANCE = 0.003;
const dayOf = (t: number) => Math.floor(t / DAY);
const near = (a: number, b: number) => b > 0 && Math.abs(a / b - 1) <= TOLERANCE;

function nextWeekday(day: number): number {
  let d = day + 1;
  while ([0, 6].includes(new Date(d * DAY * 1000).getUTCDay())) d++;
  return d;
}

/** The plain average of the members' own change over `sessions` trading days, like the average shown for today. */
export function averageChange(series: Candle[][], sessions: number): number | null {
  const xs = series.filter((s) => s.length > sessions && s[s.length - 1 - sessions].close > 0).map((s) => (s[s.length - 1].close / s[s.length - 1 - sessions].close - 1) * 100);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export interface QuoteLike {
  price: number | null;
  change_24h_pct: number | null;
}

/** Same order as the input. null: the history is missing or too old to compare. */
export function alignToLastSession(series: Candle[][], quotes: Array<QuoteLike | null | undefined>): Array<Candle[] | null> {
  const info = series.map((s, i) => {
    const last = s.at(-1);
    const price = quotes[i]?.price ?? null;
    const ch = quotes[i]?.change_24h_pct ?? null;
    if (!last) return null;
    const day = dayOf(last.timestamp);
    // The history ends exactly one session before the quote.
    const behind = price !== null && ch !== null && near(last.close, price / (1 + ch / 100));
    return { last, day, price, behind, sure: behind && Math.abs(ch!) >= 2 * TOLERANCE * 100 };
  });
  const session = Math.max(...info.map((x) => (x ? (x.sure ? nextWeekday(x.day) : x.day) : -1)));
  return series.map((s, i) => {
    const x = info[i];
    if (!x) return null;
    if (x.day >= session) return s;
    if (!x.behind || x.price === null) return null;
    return [...s, { ...x.last, timestamp: session * DAY + (x.last.timestamp % DAY), open: x.last.close, high: Math.max(x.last.close, x.price), low: Math.min(x.last.close, x.price), close: x.price }];
  });
}
