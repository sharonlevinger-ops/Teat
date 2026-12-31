/** How wide a sector's move is: an average can come from one stock only. Pure. */
export interface Breadth {
  avg: number;
  up: number;
  down: number;
  n: number;
  /** The stock that makes most of the average, when without it the picture is clearly different. */
  driver: { ticker: string; change: number; rest: number } | null;
  /** Most of the stocks moved in the direction of the average. */
  broad: boolean;
}

export function breadth(rows: Array<{ ticker: string; change: number | null | undefined }>): Breadth | null {
  const r = rows.filter((x): x is { ticker: string; change: number } => typeof x.change === "number" && Number.isFinite(x.change));
  if (!r.length) return null;
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const avg = mean(r.map((x) => x.change));
  const up = r.filter((x) => x.change > 0).length;
  const down = r.filter((x) => x.change < 0).length;
  let driver: Breadth["driver"] = null;
  if (r.length >= 3) {
    const top = [...r].sort((a, b) => Math.abs(b.change - avg) - Math.abs(a.change - avg))[0];
    const rest = mean(r.filter((x) => x !== top).map((x) => x.change));
    if (Math.abs(avg - rest) >= 1 && Math.abs(rest) < Math.abs(avg) * 0.5) driver = { ticker: top.ticker, change: top.change, rest };
  }
  return { avg, up, down, n: r.length, driver, broad: avg > 0 ? up * 2 > r.length : avg < 0 ? down * 2 > r.length : true };
}
