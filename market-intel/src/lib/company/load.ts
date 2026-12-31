import "server-only";
import type { CompanyPayload, EpsRow, FilingEvent, InsiderSummary, RecommendationRow } from "@/types/company";
import { cached } from "../cache";
import { finnhubConfigured, finnhubGet } from "../finnhub";
import { fetchJson, UpstreamError } from "../http";
import { isMockMode } from "../mock";
import { parseCompanyFacts, type RawCompanyFacts } from "./secFacts";

/** Company check data: SEC filings (official, free, no key) + Finnhub's free endpoints. Each part fails on its own. */

const HOUR = 3600_000;
/** The SEC asks automated clients to identify themselves. */
const SEC_HEADERS = { "User-Agent": "SharonMarketIntel/1.15 (personal app; https://sharon-market-intel.vercel.app)", Accept: "application/json" };

async function findCik(ticker: string): Promise<{ cik: string; name: string } | null> {
  const r = await cached(
    `sec:cik:${ticker}`,
    7 * 24 * HOUR,
    async () => {
      const all = await fetchJson<Record<string, { cik_str: number; ticker: string; title: string }>>("https://www.sec.gov/files/company_tickers.json", { timeoutMs: 12000, headers: SEC_HEADERS });
      const t = ticker.replace(".", "-");
      const hit = Object.values(all).find((x) => x.ticker?.toUpperCase() === t);
      return { hit: hit ? { cik: String(hit.cik_str).padStart(10, "0"), name: hit.title } : null };
    },
    { persist: true, maxStaleMs: 60 * 24 * HOUR },
  );
  return r.value.hit;
}

interface Submissions {
  filings?: { recent?: { form?: string[]; filingDate?: string[]; items?: string[]; accessionNumber?: string[]; primaryDocument?: string[] } };
}

const KEEP = /^(10-K|10-Q|20-F|40-F|8-K|NT 10|S-3|S-1$|F-3|424B[2345]|DEF 14A|425|S-4|F-4|DEFM14A|PREM14A|SC TO-T|SC 14D9)/;

async function loadFilings(cik: string): Promise<FilingEvent[]> {
  const s = await fetchJson<Submissions>(`https://data.sec.gov/submissions/CIK${cik}.json`, { timeoutMs: 12000, headers: SEC_HEADERS });
  const r = s.filings?.recent;
  const since = new Date(Date.now() - 430 * 24 * HOUR).toISOString().slice(0, 10);
  const out: FilingEvent[] = [];
  (r?.form ?? []).forEach((form, i) => {
    const date = r?.filingDate?.[i] ?? "";
    if (date < since || !KEEP.test(form)) return;
    const acc = (r?.accessionNumber?.[i] ?? "").replace(/-/g, "");
    out.push({ date, form, items: r?.items?.[i] ?? "", url: `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${acc}/${r?.primaryDocument?.[i] ?? ""}` });
  });
  return out.slice(0, 120);
}

async function loadInsiders(symbol: string): Promise<InsiderSummary> {
  const since = new Date(Date.now() - 182 * 24 * HOUR).toISOString().slice(0, 10);
  const r = await finnhubGet<{ data?: Array<{ change?: number; transactionPrice?: number; transactionDate?: string; transactionCode?: string }> }>(
    `/stock/insider-transactions?symbol=${encodeURIComponent(symbol)}&from=${since}`,
  );
  const s: InsiderSummary = { buys: 0, sells: 0, buy_value: 0, sell_value: 0, since };
  for (const t of r.data ?? []) {
    if (!t.transactionDate || t.transactionDate < since) continue;
    const value = Math.abs(t.change ?? 0) * (t.transactionPrice ?? 0);
    // P / S are trades on the market; grants, option exercises and tax withholding are left out.
    if (t.transactionCode === "P") (s.buys++, (s.buy_value += value));
    if (t.transactionCode === "S") (s.sells++, (s.sell_value += value));
  }
  return s;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

async function loadEps(symbol: string): Promise<EpsRow[]> {
  const r = await finnhubGet<Array<{ period?: string; actual?: number; estimate?: number; surprisePercent?: number }>>(`/stock/earnings?symbol=${encodeURIComponent(symbol)}`);
  return (Array.isArray(r) ? r : [])
    .filter((x) => x.period)
    .map((x) => ({ period: x.period!, actual: num(x.actual), estimate: num(x.estimate), surprise_pct: num(x.surprisePercent) }))
    .sort((a, b) => b.period.localeCompare(a.period))
    .slice(0, 8);
}

async function loadRecs(symbol: string): Promise<RecommendationRow[]> {
  const r = await finnhubGet<Array<{ period?: string; buy?: number; strongBuy?: number; hold?: number; sell?: number; strongSell?: number }>>(`/stock/recommendation?symbol=${encodeURIComponent(symbol)}`);
  return (Array.isArray(r) ? r : [])
    .filter((x) => x.period)
    .map((x) => ({ period: x.period!, buy: (x.buy ?? 0) + (x.strongBuy ?? 0), hold: x.hold ?? 0, sell: (x.sell ?? 0) + (x.strongSell ?? 0) }))
    .sort((a, b) => b.period.localeCompare(a.period))
    .slice(0, 6);
}

const soft = <T,>(label: string, p: Promise<T>): Promise<T | null> =>
  p.catch((err: Error) => {
    console.error(`[company] ${label}: ${err.message}`);
    return null;
  });

async function load(ticker: string): Promise<CompanyPayload> {
  const base: CompanyPayload = { ticker, applicable: false, name: null, cik: null, financials: null, filings: null, eps_history: null, recommendations: null, insiders: null, fetched_at: new Date().toISOString() };
  if (isMockMode()) return base;
  const id = await findCik(ticker);
  if (!id) return base;
  const fh = finnhubConfigured();
  const [facts, filings, eps_history, recommendations, insiders] = await Promise.all([
    fetchJson<RawCompanyFacts>(`https://data.sec.gov/api/xbrl/companyfacts/CIK${id.cik}.json`, { timeoutMs: 20000, headers: SEC_HEADERS }).catch((err: unknown) => {
      // 404 = the filer has no tagged numbers (funds, very new listings). Anything else is an outage: do not save it.
      if (err instanceof UpstreamError && err.status === 404) return null;
      throw err;
    }),
    soft(`${ticker} filings`, loadFilings(id.cik)),
    fh ? soft(`${ticker} eps`, loadEps(ticker)) : null,
    fh ? soft(`${ticker} recommendations`, loadRecs(ticker)) : null,
    fh ? soft(`${ticker} insiders`, loadInsiders(ticker)) : null,
  ]);
  const financials = facts ? parseCompanyFacts(facts) : null;
  return { ...base, applicable: financials !== null, name: id.name, cik: id.cik, financials, filings, eps_history, recommendations, insiders };
}

/** Cached for 12 hours; the last good copy is served for up to 30 days if the SEC is unreachable. */
export async function getCompany(ticker: string): Promise<CompanyPayload> {
  return (await cached(`company3:${ticker}`, 12 * HOUR, () => load(ticker), { persist: true, keepLastGood: true, maxStaleMs: 30 * 24 * HOUR })).value;
}
