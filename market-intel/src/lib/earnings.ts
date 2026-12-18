import "server-only";
import type { EarningsInfo, EarningsTime } from "@/types/assetIntel";
import { getAssetMeta } from "./assets";
import { cached } from "./cache";
import { finnhubConfigured, finnhubGet, type FinnhubEarningsRow } from "./finnhub";
import { fetchJson } from "./http";
import { isMockMode } from "./mock";

/**
 * Next earnings date per US stock, from Nasdaq's public analyst endpoints (keyless):
 *  - /analyst/{sym}/earnings-date   → vendor (Zacks) date, confirmed or estimated, + EPS consensus
 *  - /company/{sym}/earnings-surprise → last reports (date, EPS vs forecast)
 *  - /calendar/earnings?date=…       → time of day (before open / after close) for that date
 * When the vendor has no date yet, we project last report + 91 days and label it as our estimate.
 */

const NASDAQ = "https://api.nasdaq.com/api";
const HEADERS = { Origin: "https://www.nasdaq.com", Referer: "https://www.nasdaq.com/" };
const TTL = 12 * 3600_000;

interface NasdaqEnvelope<T> {
  data: T | null;
}
interface EarningsDateData {
  reportText?: string | null;
}
interface SurpriseData {
  earningsSurpriseTable?: {
    rows?: Array<{ dateReported?: string; eps?: number | string | null; consensusForecast?: string | null; percentageSurprise?: string | null }> | null;
  } | null;
}
interface CalendarData {
  rows?: Array<{ symbol?: string; time?: string; epsForecast?: string }> | null;
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[$,%\s]/g, ""));
  return Number.isFinite(n) ? n : null;
};

/** "MM/DD/YYYY" or "M/D/YYYY" → "YYYY-MM-DD". */
export function usDateToIso(s: string): string | null {
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

/** Parses the vendor sentence, e.g. "…is estimated to report earnings on 01/19/2027… consensus EPS forecast for the quarter is $0.31." */
export function parseReportText(text: string): { date: string | null; estimated: boolean; eps: number | null } {
  const date = usDateToIso(text);
  const estimated = /estimated|algorithm/i.test(text);
  const epsMatch = text.match(/EPS forecast for the quarter is \$?(-?\d+(?:\.\d+)?)/i);
  return { date, estimated, eps: epsMatch ? Number(epsMatch[1]) : null };
}

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);
const todayIso = () => new Date().toISOString().slice(0, 10);

async function calendarTime(dateIso: string, symbol: string): Promise<{ time: EarningsTime; eps: number | null }> {
  try {
    const r = await cached(`earn:cal:${dateIso}`, TTL, () =>
      fetchJson<NasdaqEnvelope<CalendarData>>(`${NASDAQ}/calendar/earnings?date=${dateIso}`, { timeoutMs: 8000, headers: HEADERS }),
      { persist: true },
    );
    const row = r.value.data?.rows?.find((x) => x.symbol?.toUpperCase() === symbol);
    if (!row) return { time: "unknown", eps: null };
    const time: EarningsTime = row.time === "time-pre-market" ? "pre_market" : row.time === "time-after-hours" ? "after_hours" : "unknown";
    return { time, eps: num(row.epsForecast) };
  } catch {
    return { time: "unknown", eps: null };
  }
}

/**
 * Finnhub earnings calendar (when FINNHUB_API_KEY is set). Returns null when Finnhub has no dates for a company,
 * so the Nasdaq path can try; an ETF (no company profile) comes back as not applicable.
 */
async function loadFromFinnhub(symbol: string, base: EarningsInfo): Promise<EarningsInfo | null> {
  const s = encodeURIComponent(symbol);
  const today = todayIso();
  const cal = await finnhubGet<{ earningsCalendar?: FinnhubEarningsRow[] | null }>(
    `/calendar/earnings?symbol=${s}&from=${addDays(today, -200)}&to=${addDays(today, 200)}`,
  );
  const rows = (cal?.earningsCalendar ?? []).filter((r) => typeof r.date === "string" && r.date.length >= 10);
  if (rows.length === 0) {
    const profile = await finnhubGet<{ ticker?: string }>(`/stock/profile2?symbol=${s}`);
    return profile?.ticker ? null : { ...base, applicable: false };
  }
  const next = rows.filter((r) => r.date! >= today).sort((a, b) => a.date!.localeCompare(b.date!))[0];
  const last = rows
    .filter((r) => r.date! < today && typeof r.epsActual === "number")
    .sort((a, b) => b.date!.localeCompare(a.date!))[0];
  const surprise =
    last && typeof last.epsActual === "number" && typeof last.epsEstimate === "number" && last.epsEstimate !== 0
      ? ((last.epsActual - last.epsEstimate) / Math.abs(last.epsEstimate)) * 100
      : null;
  const last_report = last
    ? { date: last.date!.slice(0, 10), eps: num(last.epsActual), forecast: num(last.epsEstimate), surprise_pct: surprise }
    : null;

  let next_date: string | null = next ? next.date!.slice(0, 10) : null;
  // Finnhub does not say whether a date is confirmed, so it is labelled as the vendor's estimate.
  let date_basis: EarningsInfo["date_basis"] = next_date ? "vendor_estimate" : "none";
  if (!next_date && last_report) {
    let projected = addDays(last_report.date, 91);
    while (projected < today) projected = addDays(projected, 91);
    next_date = projected;
    date_basis = "projected";
  }
  if (!next_date) return null;
  const time: EarningsTime = next?.hour === "bmo" ? "pre_market" : next?.hour === "amc" ? "after_hours" : "unknown";
  return { ...base, next_date, date_basis, time, eps_forecast: next ? num(next.epsEstimate) : null, last_report };
}

async function loadEarnings(symbol: string): Promise<EarningsInfo> {
  const name = getAssetMeta(symbol)?.name_he ?? null;
  const base: EarningsInfo = { ticker: symbol, name, next_date: null, date_basis: "none", time: "unknown", eps_forecast: null, last_report: null, applicable: true };
  if (isMockMode()) return { ...base, next_date: addDays(todayIso(), 20), date_basis: "vendor_estimate", eps_forecast: 0.42 };

  /** Finnhub answered and knows the company, but has no report dates for it (e.g. a recent listing). */
  let finnhubNoDates = false;
  if (finnhubConfigured()) {
    try {
      const fh = await loadFromFinnhub(symbol, base);
      if (fh) return fh;
      finnhubNoDates = true;
    } catch (err) {
      console.error(`[earnings] finnhub failed for ${symbol}: ${(err as Error).message}; trying Nasdaq`);
    }
  }

  const [dateRes, surpriseRes] = await Promise.all([
    fetchJson<NasdaqEnvelope<EarningsDateData>>(`${NASDAQ}/analyst/${encodeURIComponent(symbol)}/earnings-date`, { timeoutMs: 8000, headers: HEADERS }).catch(() => null),
    fetchJson<NasdaqEnvelope<SurpriseData>>(`${NASDAQ}/company/${encodeURIComponent(symbol)}/earnings-surprise`, { timeoutMs: 8000, headers: HEADERS }).catch(() => null),
  ]);
  // ETFs (and unknown symbols) come back with data: null on both endpoints.
  if (!dateRes?.data && !surpriseRes?.data?.earningsSurpriseTable?.rows?.length) {
    if (dateRes && !dateRes.data) return { ...base, applicable: false };
    // No date anywhere we can reach: say "no known date" rather than "source unavailable".
    if (finnhubNoDates) return base;
    throw new Error(`earnings ${symbol}: nasdaq unavailable`);
  }

  const lastRow = surpriseRes?.data?.earningsSurpriseTable?.rows?.[0];
  const lastDate = lastRow?.dateReported ? usDateToIso(lastRow.dateReported) : null;
  const last_report = lastDate
    ? { date: lastDate, eps: num(lastRow?.eps), forecast: num(lastRow?.consensusForecast), surprise_pct: num(lastRow?.percentageSurprise) }
    : null;

  const parsed = parseReportText(dateRes?.data?.reportText ?? "");
  let next_date: string | null = parsed.date && parsed.date >= todayIso() ? parsed.date : null;
  let date_basis: EarningsInfo["date_basis"] = next_date ? (parsed.estimated ? "vendor_estimate" : "vendor") : "none";
  if (!next_date && lastDate) {
    let projected = addDays(lastDate, 91);
    while (projected < todayIso()) projected = addDays(projected, 91);
    next_date = projected;
    date_basis = "projected";
  }

  let time: EarningsTime = "unknown";
  let eps = parsed.eps;
  if (next_date && date_basis !== "projected") {
    const cal = await calendarTime(next_date, symbol);
    time = cal.time;
    eps = eps ?? cal.eps;
  }
  return { ...base, next_date, date_basis, time, eps_forecast: eps, last_report };
}

export async function getEarnings(symbol: string): Promise<EarningsInfo | null> {
  try {
    return (await cached(`earn:${symbol}`, TTL, () => loadEarnings(symbol), { maxStaleMs: 3 * 86400_000, persist: true, keepLastGood: true }))
      .value;
  } catch (err) {
    console.error(`[earnings] ${symbol}: ${(err as Error).message}`);
    return null;
  }
}

/** Several symbols, 4 at a time (polite to the free endpoint). */
export async function getEarningsMany(symbols: string[]): Promise<EarningsInfo[]> {
  return (await getEarningsManyWithFailures(symbols)).items;
}

/** Like getEarningsMany, plus the symbols that had neither fresh nor saved data (so the caller can tell "partial" from "complete"). */
export async function getEarningsManyWithFailures(symbols: string[]): Promise<{ items: EarningsInfo[]; failed: string[] }> {
  const items: EarningsInfo[] = [];
  const failed: string[] = [];
  const queue = [...new Set(symbols)];
  while (queue.length) {
    const batch = queue.splice(0, 4);
    const res = await Promise.all(batch.map(getEarnings));
    res.forEach((r, i) => (r ? items.push(r) : failed.push(batch[i])));
  }
  return { items, failed };
}
