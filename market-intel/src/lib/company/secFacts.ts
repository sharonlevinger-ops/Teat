import type { BalanceFacts, CompanyFinancials, PeriodFacts } from "@/types/company";

/**
 * Turns the SEC "companyfacts" file (every number a company tagged in its filings) into clean quarters, years and
 * balance sheets. Pure, so it is unit-tested.
 *
 * Two quirks handled here:
 *  - Cash-flow numbers are reported year-to-date (3, 6, 9, 12 months), so single quarters are found by subtraction.
 *    The same subtraction gives the 4th quarter, which companies never report on its own.
 *  - The same period appears in several filings; the latest filing wins (it includes restatements and share splits).
 */

export interface RawFact {
  start?: string;
  end: string;
  val: number;
  form?: string;
  filed?: string;
}
export interface RawCompanyFacts {
  entityName?: string;
  facts?: Record<string, Record<string, { units?: Record<string, RawFact[]> }>>;
}

const DAY = 86400_000;
const days = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const isQuarter = (d: number) => d >= 80 && d <= 100;
const isYear = (d: number) => d >= 350 && d <= 380;

const TAGS = {
  revenue: ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues", "SalesRevenueNet", "RevenueFromContractWithCustomerIncludingAssessedTax", "RegulatedAndUnregulatedOperatingRevenue", "Revenue", "RevenueFromContractsWithCustomers"],
  gross_profit: ["GrossProfit"],
  cost_of_revenue: ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsSold", "CostOfSales"],
  operating_income: ["OperatingIncomeLoss", "ProfitLossFromOperatingActivities"],
  net_income: ["NetIncomeLoss", "ProfitLoss", "NetIncomeLossAvailableToCommonStockholdersBasic", "ProfitLossAttributableToOwnersOfParent"],
  cfo: ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations", "CashFlowsFromUsedInOperatingActivities"],
  capex: ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets", "PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities"],
  sbc: ["ShareBasedCompensation", "AdjustmentsForSharebasedPayments"],
  rnd: ["ResearchAndDevelopmentExpense", "ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost"],
  interest_expense: ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"],
  buybacks: ["PaymentsForRepurchaseOfCommonStock", "PaymentsToAcquireOrRedeemEntitysShares"],
  basic_shares: ["WeightedAverageNumberOfSharesOutstandingBasic", "WeightedAverageNumberOfShareOutstandingBasicAndDiluted", "WeightedAverageShares"],
  diluted_shares: ["WeightedAverageNumberOfDilutedSharesOutstanding", "WeightedAverageNumberOfShareOutstandingBasicAndDiluted", "WeightedAverageNumberOfSharesOutstandingBasic", "AdjustedWeightedAverageShares"],
} as const;

const BALANCE_TAGS = {
  cash: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents", "CashAndCashEquivalents"],
  st_investments: ["ShortTermInvestments", "MarketableSecuritiesCurrent", "AvailableForSaleSecuritiesDebtSecuritiesCurrent"],
  lt_investments: ["LongTermInvestments", "MarketableSecuritiesNoncurrent", "AvailableForSaleSecuritiesDebtSecuritiesNoncurrent"],
  cash_and_st: ["CashCashEquivalentsAndShortTermInvestments"],
  debt_long: ["LongTermDebtNoncurrent", "LongTermDebtAndCapitalLeaseObligations", "ConvertibleNotesPayableNoncurrent", "ConvertibleDebtNoncurrent", "SeniorLongTermNotes", "LongtermBorrowings"],
  debt_total: ["LongTermDebt", "DebtLongtermAndShorttermCombinedAmount", "Borrowings"],
  debt_short: ["LongTermDebtCurrent", "DebtCurrent", "LongTermDebtAndCapitalLeaseObligationsCurrent", "ConvertibleNotesPayableCurrent", "ShorttermBorrowings"],
  short_borrowings: ["ShortTermBorrowings", "CommercialPaper"],
  equity: ["StockholdersEquity", "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest", "Equity"],
  current_assets: ["AssetsCurrent", "CurrentAssets"],
  current_liabilities: ["LiabilitiesCurrent", "CurrentLiabilities"],
  receivables: ["AccountsReceivableNetCurrent", "ReceivablesNetCurrent", "AccountsReceivableNet", "TradeAndOtherCurrentReceivables"],
} as const;

type Series = Map<string, number>;

/** Latest filing wins for the same start/end. */
function latestByPeriod(rows: RawFact[]): RawFact[] {
  const m = new Map<string, RawFact>();
  for (const r of rows) {
    if (!r?.end || typeof r.val !== "number" || !Number.isFinite(r.val)) continue;
    const k = `${r.start ?? ""}|${r.end}`;
    const prev = m.get(k);
    if (!prev || (r.filed ?? "") >= (prev.filed ?? "")) m.set(k, r);
  }
  return [...m.values()];
}

/** Single-quarter values keyed by period end, using differences of year-to-date numbers when needed. */
export function quarterSeries(rows: RawFact[], additive = true): Series {
  const facts = latestByPeriod(rows).filter((r) => r.start);
  const out: Series = new Map();
  for (const r of facts) if (isQuarter(days(r.start!, r.end))) out.set(r.end, r.val);
  if (!additive) return out;
  const byStart = new Map<string, RawFact[]>();
  for (const r of facts) byStart.set(r.start!, [...(byStart.get(r.start!) ?? []), r]);
  for (const list of byStart.values()) {
    list.sort((a, b) => a.end.localeCompare(b.end));
    for (let i = 1; i < list.length; i++) {
      if (isQuarter(days(list[i - 1].end, list[i].end)) && !out.has(list[i].end)) out.set(list[i].end, list[i].val - list[i - 1].val);
    }
  }
  return out;
}

export function yearSeries(rows: RawFact[]): Series {
  const out: Series = new Map();
  for (const r of latestByPeriod(rows)) if (r.start && isYear(days(r.start, r.end))) out.set(r.end, r.val);
  return out;
}

function instantSeries(rows: RawFact[]): Series {
  const out: Series = new Map();
  for (const r of latestByPeriod(rows)) if (!r.start) out.set(r.end, r.val);
  return out;
}

/** The tag with the newest data comes first; older periods missing from it are filled from the other tags. */
function mergeTags(series: Series[]): Series {
  const newest = (s: Series) => [...s.keys()].sort().at(-1) ?? "";
  const ranked = series
    .map((s, i) => ({ s, i, n: newest(s) }))
    .filter((x) => x.s.size)
    .sort((a, b) => b.n.localeCompare(a.n) || a.i - b.i);
  const out: Series = new Map();
  for (const { s } of ranked) for (const [k, v] of s) if (!out.has(k)) out.set(k, v);
  return out;
}

export function parseCompanyFacts(raw: RawCompanyFacts): CompanyFinancials | null {
  const gaap = raw.facts?.["us-gaap"] ?? {};
  const ifrs = raw.facts?.["ifrs-full"] ?? {};
  const unitsOf = (tag: string) => gaap[tag]?.units ?? ifrs[tag]?.units ?? {};

  // Reporting currency: the money unit with the newest revenue (or net income) number.
  let currency = "";
  let newest = "";
  for (const tag of [...TAGS.revenue, ...TAGS.net_income]) {
    for (const [unit, rows] of Object.entries(unitsOf(tag))) {
      if (!/^[A-Z]{3}$/.test(unit)) continue;
      const end = rows.reduce((m, r) => (r.end > m ? r.end : m), "");
      if (end > newest || (end === newest && unit === "USD")) {
        newest = end;
        currency = unit;
      }
    }
  }
  if (!currency) return null;

  const rowsOf = (tag: string, unit: string) => unitsOf(tag)[unit] ?? [];
  const flow = (tags: readonly string[], fn: (r: RawFact[]) => Series, unit = currency) => mergeTags(tags.map((t) => fn(rowsOf(t, unit))));
  const build = (fn: (r: RawFact[]) => Series, sharesFn: (r: RawFact[]) => Series): PeriodFacts[] => {
    const s = {
      revenue: flow(TAGS.revenue, fn),
      gross: flow(TAGS.gross_profit, fn),
      cost: flow(TAGS.cost_of_revenue, fn),
      op: flow(TAGS.operating_income, fn),
      net: flow(TAGS.net_income, fn),
      cfo: flow(TAGS.cfo, fn),
      capex: flow(TAGS.capex, fn),
      sbc: flow(TAGS.sbc, fn),
      rnd: flow(TAGS.rnd, fn),
      interest: flow(TAGS.interest_expense, fn),
      buybacks: flow(TAGS.buybacks, fn),
      shares: flow(TAGS.diluted_shares, sharesFn, "shares"),
      basic: flow(TAGS.basic_shares, sharesFn, "shares"),
    };
    const ends = [...new Set([...s.revenue.keys(), ...s.net.keys()])].sort().reverse().slice(0, 12);
    const get = (m: Series, k: string) => m.get(k) ?? null;
    return ends.map((end) => {
      const revenue = get(s.revenue, end);
      const cost = get(s.cost, end);
      const interest = get(s.interest, end);
      return {
        end,
        revenue,
        gross_profit: get(s.gross, end) ?? (revenue !== null && cost !== null ? revenue - cost : null),
        operating_income: get(s.op, end),
        net_income: get(s.net, end),
        cfo: get(s.cfo, end),
        capex: get(s.capex, end) === null ? null : Math.abs(get(s.capex, end)!),
        sbc: get(s.sbc, end),
        rnd: get(s.rnd, end),
        interest_expense: interest === null ? null : Math.abs(interest),
        buybacks: get(s.buybacks, end) === null ? null : Math.abs(get(s.buybacks, end)!),
        diluted_shares: get(s.shares, end),
        basic_shares: get(s.basic, end),
      };
    });
  };
  // Average share counts are not additive: only directly reported quarters are used.
  const quarters = build((r) => quarterSeries(r), (r) => quarterSeries(r, false));
  const years = build(yearSeries, yearSeries).slice(0, 5);

  const inst = (tags: readonly string[]) => mergeTags(tags.map((t) => instantSeries(rowsOf(t, currency))));
  const b = {
    cash: inst(BALANCE_TAGS.cash),
    st: inst(BALANCE_TAGS.st_investments),
    both: inst(BALANCE_TAGS.cash_and_st),
    lt: inst(BALANCE_TAGS.lt_investments),
    dl: inst(BALANCE_TAGS.debt_long),
    dt: inst(BALANCE_TAGS.debt_total),
    ds: inst(BALANCE_TAGS.debt_short),
    sb: inst(BALANCE_TAGS.short_borrowings),
    equity: inst(BALANCE_TAGS.equity),
    ca: inst(BALANCE_TAGS.current_assets),
    cl: inst(BALANCE_TAGS.current_liabilities),
    ar: inst(BALANCE_TAGS.receivables),
  };
  const balanceEnds = [...new Set([...b.equity.keys(), ...b.ca.keys()])].sort().reverse().filter((e) => b.cash.has(e) || b.both.has(e)).slice(0, 12);
  const balances: BalanceFacts[] = balanceEnds.map((end) => {
    const g = (m: Series) => m.get(end) ?? null;
    const sum = (...v: Array<number | null>) => (v.every((x) => x === null) ? null : v.reduce<number>((a, x) => a + (x ?? 0), 0));
    const cashOnly = g(b.cash);
    // Long-term + current portion; the combined tag is used only when it is larger or the parts are missing.
    const parts = sum(g(b.dl), g(b.ds));
    const total = g(b.dt);
    const borrowings = parts === null ? total : total === null ? parts : Math.max(parts, total);
    return {
      end,
      cash: sum(g(b.both) ?? (cashOnly === null ? null : cashOnly + (g(b.st) ?? 0)), g(b.lt)),
      debt: sum(borrowings, g(b.sb)),
      equity: g(b.equity),
      current_assets: g(b.ca),
      current_liabilities: g(b.cl),
      receivables: g(b.ar),
    };
  });

  let filed: string | null = null;
  let form: string | null = null;
  for (const tag of [...TAGS.revenue, ...TAGS.net_income]) {
    for (const r of rowsOf(tag, currency)) {
      if (r.filed && r.filed > (filed ?? "")) {
        filed = r.filed;
        form = r.form ?? null;
      }
    }
  }
  if (!quarters.length && !years.length) return null;
  return { currency, quarters, years, balances, filed, form };
}
