/** DCF (value by future cash flow). Pure. All rates are in percent. */
export interface DcfInputs {
  revenue: number;
  /** Revenue growth in year 1; fades in a straight line to the terminal growth by year 10. */
  growth: number;
  /** Free-cash-flow margin today and in year 10 (straight line in between). */
  margin_now: number;
  margin_target: number;
  wacc: number;
  terminal: number;
  net_cash: number;
  shares: number;
  /** Yearly increase in the number of shares. */
  dilution: number;
}
export interface DcfResult {
  per_share: number;
  equity: number;
  /** Share of the value that comes from after year 10. */
  terminal_share: number;
}

const YEARS = 10;

export function runDcf(i: DcfInputs): DcfResult | null {
  if (!(i.revenue > 0) || !(i.shares > 0) || !(i.wacc > i.terminal + 0.5)) return null;
  const r = i.wacc / 100;
  const g = i.terminal / 100;
  let rev = i.revenue;
  let pv = 0;
  let fcf = 0;
  for (let y = 1; y <= YEARS; y++) {
    const t = (y - 1) / (YEARS - 1);
    rev *= 1 + (i.growth + (i.terminal - i.growth) * t) / 100;
    fcf = rev * ((i.margin_now + (i.margin_target - i.margin_now) * (y / YEARS)) / 100);
    pv += fcf / (1 + r) ** y;
  }
  const tv = (fcf * (1 + g)) / (r - g) / (1 + r) ** YEARS;
  const ev = pv + tv;
  const equity = ev + i.net_cash;
  const shares = i.shares * (1 + i.dilution / 100) ** YEARS;
  return { per_share: Math.max(0, equity / shares), equity, terminal_share: ev > 0 ? Math.min(1, Math.max(0, tv / ev)) : 1 };
}

/** The first-year growth the current price already assumes, or null when no growth up to 100% explains it. */
export function impliedGrowth(i: Omit<DcfInputs, "growth">, price: number): number | null {
  const at = (growth: number) => runDcf({ ...i, growth })?.per_share ?? null;
  const lo0 = at(-30);
  const hi0 = at(100);
  if (lo0 === null || hi0 === null || price <= lo0 || price >= hi0) return null;
  let lo = -30;
  let hi = 100;
  for (let k = 0; k < 50; k++) {
    const mid = (lo + hi) / 2;
    if (at(mid)! < price) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export type ScenarioKey = "bull" | "base" | "bear";
export interface ScenarioInputs {
  growth: number;
  margin_target: number;
  wacc: number;
  terminal: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const half = (v: number) => Math.round(v * 2) / 2;

/** Starting assumptions from the company's own numbers. They are a starting point for changing, not a forecast. */
export function defaultScenarios(m: { revenue_growth: number | null; fcf_margin: number | null; gross_margin: number | null }, beta: number | null): Record<ScenarioKey, ScenarioInputs> {
  const g = clamp(m.revenue_growth ?? 6, -5, 40);
  const now = m.fcf_margin ?? 8;
  // A loss-making company is assumed to reach a modest margin; high gross margins allow more.
  const target = now > 5 ? clamp(now, 5, 35) : clamp((m.gross_margin ?? 40) * 0.25, 6, 18);
  const wacc = clamp(4.3 + clamp(beta ?? 1.1, 0.6, 2.2) * 4.7, 7, 14);
  return {
    bull: { growth: half(clamp(g * 1.3 + 2, 2, 55)), margin_target: half(clamp(target * 1.2, 5, 40)), wacc: half(wacc - 0.5), terminal: 3 },
    base: { growth: half(g), margin_target: half(target), wacc: half(wacc), terminal: 2.5 },
    bear: { growth: half(g > 0 ? g * 0.5 : g - 3), margin_target: half(target * 0.7), wacc: half(wacc + 1), terminal: 2 },
  };
}
