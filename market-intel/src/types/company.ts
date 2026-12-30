/** Company check (1.15.0): official filings (SEC), analyst history and insider trades (Finnhub). Facts only. */

/** One reported period. `end` is the last day of the period. Money is in `currency`, shares in units. */
export interface PeriodFacts {
  end: string;
  revenue: number | null;
  gross_profit: number | null;
  operating_income: number | null;
  net_income: number | null;
  cfo: number | null;
  capex: number | null;
  sbc: number | null;
  rnd: number | null;
  interest_expense: number | null;
  buybacks: number | null;
  diluted_shares: number | null;
  basic_shares: number | null;
}

export interface BalanceFacts {
  end: string;
  /** Cash plus short- and long-term investments. */
  cash: number | null;
  /** All reported borrowings, short and long term. */
  debt: number | null;
  equity: number | null;
  current_assets: number | null;
  current_liabilities: number | null;
  receivables: number | null;
}

export interface CompanyFinancials {
  currency: string;
  /** Newest first. */
  quarters: PeriodFacts[];
  /** Newest first. */
  years: PeriodFacts[];
  /** Newest first. */
  balances: BalanceFacts[];
  /** Filing date of the newest facts. */
  filed: string | null;
  form: string | null;
}

export interface FilingEvent {
  date: string;
  form: string;
  /** 8-K item numbers, e.g. "4.02,9.01". */
  items: string;
  url: string;
}

export interface EpsRow {
  period: string;
  actual: number | null;
  estimate: number | null;
  surprise_pct: number | null;
}

export interface RecommendationRow {
  period: string;
  buy: number;
  hold: number;
  sell: number;
}

/** Open-market insider trades over the last 6 months (transaction codes P and S only). */
export interface InsiderSummary {
  buys: number;
  sells: number;
  buy_value: number;
  sell_value: number;
  since: string;
}

export interface CompanyPayload {
  ticker: string;
  /** False for funds and for companies that do not report to the SEC. */
  applicable: boolean;
  name: string | null;
  cik: string | null;
  financials: CompanyFinancials | null;
  /** Newest first; last ~14 months. Null when the source was unavailable. */
  filings: FilingEvent[] | null;
  eps_history: EpsRow[] | null;
  recommendations: RecommendationRow[] | null;
  insiders: InsiderSummary | null;
  fetched_at: string;
}
