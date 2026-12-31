"use client";

import { useEffect, useMemo, useState } from "react";
import type { EarningsInfo } from "@/types/assetIntel";
import { SPX_PROXY, useLiveMarket } from "@/hooks/useLiveMarket";
import { SECTORS } from "@/lib/assets";
import { breadth } from "@/lib/breadth";
import { MACRO_TITLE_HE, recentEvent } from "@/lib/macroEvents";
import { explainMove, type MoveExplanation } from "@/lib/moveExplain";
import { isoDate, zonedParts } from "@/lib/timeZones";

/* ----------------------------- Market mood (fear & greed, BTC dominance) ----------------------------- */

export interface MarketMood {
  fear_greed: { value: number; label: string } | null;
  btc_dominance: number | null;
}

const MOOD_TTL_MS = 30 * 60_000;
let moodCache: { at: number; mood: MarketMood } | null = null;
let moodInflight: Promise<MarketMood | null> | null = null;

async function loadMood(): Promise<MarketMood | null> {
  if (moodCache && Date.now() - moodCache.at < MOOD_TTL_MS) return moodCache.mood;
  moodInflight ??= fetch("/api/market-mood")
    .then((r) => (r.ok ? (r.json() as Promise<MarketMood>) : null))
    .then((m) => {
      if (m) moodCache = { at: Date.now(), mood: m };
      return m;
    })
    .catch(() => null)
    .finally(() => {
      moodInflight = null;
    });
  return moodInflight;
}

export function useMarketMood(): MarketMood | null {
  const [mood, setMood] = useState<MarketMood | null>(moodCache?.mood ?? null);
  useEffect(() => {
    let alive = true;
    void loadMood().then((m) => alive && m && setMood(m));
    return () => {
      alive = false;
    };
  }, []);
  return mood;
}

/* ----------------------------- "למה זה זז היום?" ----------------------------- */

const nyToday = () => isoDate(zonedParts(new Date(), "America/New_York"));
const dayBefore = (iso: string) => new Date(Date.parse(`${iso}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10);

/** Report today or yesterday (New York dates): from the next date or the last report. */
export function earningsWhen(e: EarningsInfo | undefined | null): "today" | "yesterday" | null {
  if (!e || !e.applicable) return null;
  const today = nyToday();
  const yesterday = dayBefore(today);
  if (e.next_date === today || e.last_report?.date === today) return "today";
  if (e.next_date === yesterday || e.last_report?.date === yesterday) return "yesterday";
  return null;
}

export interface ExplainArgs {
  ticker: string;
  type: "crypto" | "equity" | "sector";
  change: number | null;
  usualPct: number | null;
  beta: number | null;
  earnings?: EarningsInfo | null;
}

export function useMoveExplain(a: ExplainArgs): MoveExplanation | null {
  const { quotes } = useLiveMarket();
  const mood = useMarketMood();
  const refTicker = a.type === "crypto" && a.ticker !== "BTC" ? "BTC" : SPX_PROXY;
  // With Wall Street closed, the S&P 500 change is from the last trading day and says nothing about a coin right now.
  const refQuote = quotes[refTicker];
  const refChange = a.type === "crypto" && refTicker !== "BTC" && refQuote?.session !== "REGULAR" ? null : (refQuote?.change_24h_pct ?? null);

  // A stock inside a sector: the other stocks' average move today.
  const sector = useMemo(() => {
    if (a.type !== "equity") return null;
    const s = SECTORS.find((x) => x.constituents.includes(a.ticker));
    if (!s) return null;
    const b = breadth(s.constituents.filter((t) => t !== a.ticker).map((t) => ({ ticker: t, change: quotes[t]?.change_24h_pct })));
    // "The whole sector moved" needs most of the stocks, not one that jumped.
    return { name: s.name_he, avg: b && b.n >= 2 && b.broad && !b.driver ? b.avg : null };
  }, [a.type, a.ticker, quotes]);

  return useMemo(() => {
    const ev = recentEvent();
    return explainMove({
      type: a.type,
      change: a.change,
      usualPct: a.usualPct,
      ref: { label: refTicker === "BTC" ? "ביטקוין" : "S&P 500", change: refChange },
      beta: a.beta,
      sector,
      earnings: earningsWhen(a.earnings),
      event: ev ? { title: MACRO_TITLE_HE[ev.event.kind], when: ev.when } : null,
      fearGreed: mood?.fear_greed ?? null,
    });
  }, [a.type, a.change, a.usualPct, a.beta, a.earnings, refTicker, refChange, sector, mood]);
}
