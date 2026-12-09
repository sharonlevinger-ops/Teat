"use client";

import type { AssetType, LiveQuote, WatchlistEntry } from "@/types/assetIntel";
import { getAssetMeta } from "./assets";
import { STORAGE_KEYS, useStoredState } from "./storage";

/**
 * "התיק שלי": real holdings entered by the user (local-first, key mi.portfolio.v1).
 * Same store the asset page has always used, so positions entered there appear here.
 * Keys are `${asset_type}:${ticker}`.
 */

export interface Position {
  units: number;
  avg_cost: number;
  /** Optional metadata (added in 1.1.0) so positions outside the watchlist can be priced and labelled. */
  name?: string;
  coingecko_id?: string;
  opened_at?: number;
}

export type Positions = Record<string, Position>;

export const EMPTY_POSITIONS: Positions = {};

/** Israeli capital-gains tax rate on securities and crypto for individuals (basic rate). */
export const CAPITAL_GAINS_TAX_RATE = 0.25;

/** Gains already realized this tax year, entered by the user (the app does not track sales). Key mi.taxyear.v1. */
export interface TaxYear {
  year: number;
  realized_gain_usd: number;
}

const EMPTY_TAX_YEAR: TaxYear = { year: 0, realized_gain_usd: 0 };

export function useTaxYear() {
  return useStoredState<TaxYear>(STORAGE_KEYS.taxYear, EMPTY_TAX_YEAR);
}

export interface LossOffset {
  /** Positions currently at a loss, biggest loss first. */
  losers: PositionRow[];
  /** Sum of unrealized losses (positive number). */
  total_loss: number;
  /** Tax that selling the losers would save against this year's realized gains. */
  saving: number;
}

/** Loss offset ("קיזוז הפסדים"): realized losses reduce the tax on gains realized in the same tax year. */
export function lossOffset(rows: PositionRow[], realizedGain: number): LossOffset {
  const losers = rows.filter((r) => r.pnl !== null && r.pnl < 0).sort((a, b) => (a.pnl ?? 0) - (b.pnl ?? 0));
  const total = losers.reduce((s, r) => s + Math.abs(r.pnl ?? 0), 0);
  return { losers, total_loss: total, saving: Math.min(total, Math.max(0, realizedGain)) * CAPITAL_GAINS_TAX_RATE };
}

/** December in Israel: the last month to realize losses against this year's gains. */
export function isYearEndWindow(now = new Date()): boolean {
  return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", month: "numeric" }).format(now) === "12";
}

export function usePositions() {
  return useStoredState<Positions>(STORAGE_KEYS.portfolio, EMPTY_POSITIONS);
}

export function parsePositionKey(key: string): { asset_type: AssetType; ticker: string } | null {
  const [type, ticker] = key.split(":");
  if ((type === "crypto" || type === "equity") && ticker) return { asset_type: type, ticker };
  return null;
}

/** Open positions as watchlist-like entries, so the live layer streams their prices. */
export function positionEntries(positions: Positions): WatchlistEntry[] {
  const out: WatchlistEntry[] = [];
  for (const [key, p] of Object.entries(positions)) {
    const k = parsePositionKey(key);
    if (!k || !(p.units > 0)) continue;
    const meta = getAssetMeta(k.ticker);
    out.push({
      ticker: k.ticker,
      asset_type: k.asset_type,
      name: p.name ?? meta?.name_he ?? k.ticker,
      coingecko_id: p.coingecko_id ?? meta?.coingecko_id ?? undefined,
      added_at: p.opened_at ?? 0,
    });
  }
  return out;
}

export interface PositionRow {
  key: string;
  ticker: string;
  asset_type: AssetType;
  name: string;
  units: number;
  avg_cost: number;
  price: number | null;
  value: number | null;
  cost: number;
  pnl: number | null;
  pnl_pct: number | null;
  day_change_value: number | null;
  day_change_pct: number | null;
  weight_pct: number | null;
}

export interface PortfolioTotals {
  value: number;
  cost: number;
  pnl: number;
  pnl_pct: number | null;
  day_change: number;
  /** Positions without a current price are excluded from totals. */
  unpriced: number;
  by_class: Record<"crypto" | "equity", number>;
  /** Tax if everything were sold now: 25% of the net gain (losses offset gains), never negative. */
  tax_estimate: number;
}

export function buildPortfolio(
  positions: Positions,
  priceOf: (ticker: string) => Pick<LiveQuote, "price" | "change_24h_pct"> | undefined,
): { rows: PositionRow[]; totals: PortfolioTotals } {
  const rows: PositionRow[] = [];
  for (const [key, p] of Object.entries(positions)) {
    const k = parsePositionKey(key);
    if (!k || !(p.units > 0)) continue;
    const q = priceOf(k.ticker);
    const price = q?.price ?? null;
    const value = price !== null ? p.units * price : null;
    const cost = p.units * (p.avg_cost || 0);
    const pnl = value !== null && cost > 0 ? value - cost : null;
    const ch = q?.change_24h_pct ?? null;
    // Value change today: value − value / (1 + ch).
    const dayChange = value !== null && ch !== null ? value - value / (1 + ch / 100) : null;
    rows.push({
      key,
      ticker: k.ticker,
      asset_type: k.asset_type,
      name: p.name ?? getAssetMeta(k.ticker)?.name_he ?? k.ticker,
      units: p.units,
      avg_cost: p.avg_cost,
      price,
      value,
      cost,
      pnl,
      pnl_pct: pnl !== null && cost > 0 ? (pnl / cost) * 100 : null,
      day_change_value: dayChange,
      day_change_pct: ch,
      weight_pct: null,
    });
  }
  const priced = rows.filter((r) => r.value !== null);
  const value = priced.reduce((s, r) => s + (r.value ?? 0), 0);
  const costPriced = priced.reduce((s, r) => s + r.cost, 0);
  const pnl = priced.reduce((s, r) => s + (r.pnl ?? 0), 0);
  const byClass = { crypto: 0, equity: 0 };
  for (const r of priced) byClass[r.asset_type === "crypto" ? "crypto" : "equity"] += r.value ?? 0;
  for (const r of rows) r.weight_pct = r.value !== null && value > 0 ? (r.value / value) * 100 : null;
  rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  return {
    rows,
    totals: {
      value,
      cost: costPriced,
      pnl,
      pnl_pct: costPriced > 0 ? (pnl / costPriced) * 100 : null,
      day_change: priced.reduce((s, r) => s + (r.day_change_value ?? 0), 0),
      unpriced: rows.length - priced.length,
      by_class: byClass,
      tax_estimate: Math.max(0, pnl) * CAPITAL_GAINS_TAX_RATE,
    },
  };
}

export interface ConcentrationWarning {
  message_he: string;
}

/** Plain-language concentration warnings (thresholds: one asset > 35%, one class > 75%). */
export function concentrationWarnings(rows: PositionRow[], totals: PortfolioTotals): ConcentrationWarning[] {
  const out: ConcentrationWarning[] = [];
  if (totals.value <= 0 || rows.length === 0) return out;
  for (const r of rows) {
    if ((r.weight_pct ?? 0) > 35) {
      out.push({ message_he: `${r.name} הוא ${Math.round(r.weight_pct!)}% מהתיק. אם הוא ירד חזק, זה ישפיע על כל התיק.` });
    }
  }
  const cryptoPct = (totals.by_class.crypto / totals.value) * 100;
  if (cryptoPct > 75) out.push({ message_he: `${Math.round(cryptoPct)}% מהתיק בקריפטו. קריפטו תנודתי יותר ממניות, ולכן התיק כולו תנודתי.` });
  return out;
}
