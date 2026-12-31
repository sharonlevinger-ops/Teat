import type { BalanceFacts, CompanyFinancials, PeriodFacts } from "@/types/company";

/** Numbers derived from the filings. All percentages are 0–100. Pure. */
export interface CompanyMetrics {
  currency: string;
  /**
   * "quarters" = last 4 quarters; "year" = last annual report (companies that report once a year);
   * "latest_quarter" = one quarter only (a company listed less than a year ago).
   */
  basis: "quarters" | "year" | "latest_quarter";
  /** How many months the sums (revenue, cash flow...) cover. */
  months: 12 | 3;
  /** Last day covered. */
  as_of: string;
  revenue: number | null;
  revenue_growth: number | null;
  /** Newest quarter against the same quarter a year earlier. */
  quarter_growth: number | null;
  /** The same comparison one quarter earlier (shows speeding up / slowing down). */
  prev_quarter_growth: number | null;
  gross_margin: number | null;
  gross_margin_change: number | null;
  operating_margin: number | null;
  operating_margin_change: number | null;
  net_margin: number | null;
  net_income: number | null;
  cfo: number | null;
  fcf: number | null;
  fcf_margin: number | null;
  sbc_pct: number | null;
  rnd_pct: number | null;
  buybacks: number | null;
  interest_coverage: number | null;
  /** How many times the cash from operations (before interest) covers the interest. */
  cash_interest_coverage: number | null;
  /** Share count against a year earlier. Null when it looks like a share split. */
  share_growth: number | null;
  diluted_shares: number | null;
  cash: number | null;
  debt: number | null;
  /** Positive = more cash than debt. */
  net_cash: number | null;
  equity: number | null;
  debt_to_equity: number | null;
  current_ratio: number | null;
  current_ratio_year_ago: number | null;
  receivables_growth: number | null;
  /** Months of cash at the current burn rate; null when the business does not burn cash. */
  runway_months: number | null;
}

const DAY = 86400_000;
const gap = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / DAY;
const ratio = (a: number | null, b: number | null) => (a === null || b === null || b === 0 ? null : a / b);
const pct = (a: number | null, b: number | null) => {
  const r = b !== null && b > 0 ? ratio(a, b) : null;
  return r === null ? null : r * 100;
};
const growth = (now: number | null, then: number | null) => (now === null || then === null || then <= 0 ? null : (now / then - 1) * 100);
const minus = (a: number | null, b: number | null) => (a === null || b === null ? null : a - b);

export function yearBefore<T extends { end: string }>(rows: T[], end: string): T | null {
  const target = new Date(Date.parse(end) - 365 * DAY).toISOString().slice(0, 10);
  return rows.find((r) => gap(r.end, target) <= 20) ?? null;
}

/** Four consecutive quarters starting at `from` (newest first), or null. */
function fourFrom(q: PeriodFacts[], from: number): PeriodFacts[] | null {
  const four = q.slice(from, from + 4);
  if (four.length < 4) return null;
  const span = gap(four[0].end, four[3].end);
  return span >= 255 && span <= 290 ? four : null;
}

const sumOf = (rows: PeriodFacts[], k: keyof PeriodFacts): number | null => {
  const v = rows.map((r) => r[k] as number | null);
  return v.some((x) => x === null) ? null : (v as number[]).reduce((a, b) => a + b, 0);
};

export function companyMetrics(f: CompanyFinancials | null | undefined): CompanyMetrics | null {
  if (!f) return null;
  const q = f.quarters;
  const y = f.years;
  // Quarters are preferred, unless a newer annual report exists (companies that file only yearly).
  const useQuarters = q.length >= 4 && fourFrom(q, 0) !== null && (!y[0] || q[0].end >= y[0].end);
  const single = !useQuarters && !!q[0] && (!y[0] || Date.parse(q[0].end) - Date.parse(y[0].end) > 200 * DAY);
  const now = useQuarters ? fourFrom(q, 0)! : single ? [q[0]] : y[0] ? [y[0]] : null;
  if (!now) return null;
  const startOfPrev = useQuarters ? q.findIndex((r) => gap(r.end, new Date(Date.parse(q[0].end) - 365 * DAY).toISOString()) <= 20) : -1;
  const before = useQuarters ? (startOfPrev >= 0 ? fourFrom(q, startOfPrev) : null) : single ? (yearBefore(q, q[0].end) ? [yearBefore(q, q[0].end)!] : null) : y[1] && gap(y[0].end, y[1].end) < 380 ? [y[1]] : null;

  const n = (k: keyof PeriodFacts) => sumOf(now, k);
  const p = (k: keyof PeriodFacts) => (before ? sumOf(before, k) : null);
  const revenue = n("revenue");
  const cfo = n("cfo");
  const fcf = cfo === null ? null : cfo - (n("capex") ?? 0);
  const opNow = pct(n("operating_income"), revenue);
  const gmNow = pct(n("gross_profit"), revenue);

  const byQuarter = useQuarters || single;
  const months = single ? 3 : 12;
  const latest = byQuarter ? q[0] : y[0];
  const lastYear = yearBefore(byQuarter ? q : y, latest.end);
  // Basic shares: the diluted count jumps by itself when a company moves from loss to profit.
  const rawShare = growth(latest.basic_shares, lastYear?.basic_shares ?? null) ?? growth(latest.diluted_shares, lastYear?.diluted_shares ?? null);
  const prevQ = byQuarter && q[1] && gap(q[0].end, q[1].end) < 100 ? q[1] : null;
  const prevQYear = prevQ ? yearBefore(q, prevQ.end) : null;

  const bal: BalanceFacts | null = f.balances[0] ?? null;
  const balYear = bal ? yearBefore(f.balances, bal.end) : null;
  const cash = bal?.cash ?? null;
  const interest = n("interest_expense");
  // No debt line and no interest paid = no borrowings. No debt line but interest is paid = unknown, never "zero".
  // Interest far above any normal rate on the reported debt means some borrowings are tagged elsewhere: unknown too.
  const known = bal?.debt ?? (interest ? null : 0);
  const debt = !bal || known === null || (interest !== null && (interest * 12) / months > known * 0.25 && interest > 0) ? null : known;
  const op = n("operating_income");

  return {
    currency: f.currency,
    basis: useQuarters ? "quarters" : single ? "latest_quarter" : "year",
    months,
    as_of: latest.end,
    revenue,
    revenue_growth: growth(revenue, p("revenue")),
    quarter_growth: byQuarter ? growth(q[0].revenue, lastYear?.revenue ?? null) : null,
    prev_quarter_growth: prevQ ? growth(prevQ.revenue, prevQYear?.revenue ?? null) : null,
    gross_margin: gmNow,
    gross_margin_change: minus(gmNow, pct(p("gross_profit"), p("revenue"))),
    operating_margin: opNow,
    operating_margin_change: minus(opNow, pct(p("operating_income"), p("revenue"))),
    net_margin: pct(n("net_income"), revenue),
    net_income: n("net_income"),
    cfo,
    fcf,
    fcf_margin: pct(fcf, revenue),
    sbc_pct: pct(n("sbc"), revenue),
    rnd_pct: pct(n("rnd"), revenue),
    buybacks: n("buybacks"),
    interest_coverage: interest !== null && interest > 0 && op !== null ? op / interest : null,
    cash_interest_coverage: interest !== null && interest > 0 && cfo !== null ? (cfo + interest) / interest : null,
    // More than doubling (or halving) in a year is almost always a split or a listing, not dilution.
    share_growth: rawShare !== null && rawShare < 100 && rawShare > -50 ? rawShare : null,
    diluted_shares: latest.diluted_shares,
    cash,
    debt,
    net_cash: cash === null || debt === null ? null : cash - debt,
    equity: bal?.equity ?? null,
    debt_to_equity: bal && bal.equity !== null && bal.equity > 0 && debt !== null ? debt / bal.equity : null,
    current_ratio: bal ? ratio(bal.current_assets, bal.current_liabilities) : null,
    current_ratio_year_ago: balYear ? ratio(balYear.current_assets, balYear.current_liabilities) : null,
    receivables_growth: bal && balYear ? growth(bal.receivables, balYear.receivables) : null,
    runway_months: fcf !== null && fcf < 0 && cash !== null ? (cash / -fcf) * months : null,
  };
}

/** "ב-12 החודשים האחרונים" / "ברבעון האחרון": what the sums in the metrics cover. */
export const periodHe = (m: CompanyMetrics) => (m.basis === "quarters" ? "ב-12 החודשים האחרונים" : m.basis === "year" ? "בשנת הדיווח האחרונה" : "ברבעון האחרון");
