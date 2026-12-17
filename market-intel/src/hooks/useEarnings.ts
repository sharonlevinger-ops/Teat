"use client";

import { useEffect, useMemo, useState } from "react";
import type { EarningsInfo, WatchlistEntry } from "@/types/assetIntel";
import { SECTORS } from "@/lib/assets";
import { parsePositionKey, type Positions } from "@/lib/portfolio";
import { readStore, writeStore } from "@/lib/storage";

const CACHE_KEY = "mi.earnings.cache.v1";
const MAX_AGE_MS = 6 * 3600_000;

/** Every US stock the user follows: watchlist equities, sector constituents and portfolio equities. */
export function earningsSymbolsFor(list: WatchlistEntry[], positions: Positions): string[] {
  const set = new Set<string>();
  for (const e of list) {
    if (e.asset_type === "equity") set.add(e.ticker);
    if (e.asset_type === "sector") SECTORS.find((s) => s.id === e.ticker)?.constituents.forEach((c) => set.add(c));
  }
  for (const [key, p] of Object.entries(positions)) {
    const k = parsePositionKey(key);
    if (k?.asset_type === "equity" && p.units > 0) set.add(k.ticker);
  }
  return [...set].sort();
}

interface Cached {
  key: string;
  fetched_at: number;
  items: EarningsInfo[];
}

/** When the source failed for some symbols: try again after this long (and keep the saved rows meanwhile). */
const RETRY_MS = 5 * 60_000;

export function useEarnings(symbols: string[]) {
  const key = symbols.join(",");
  const [items, setItems] = useState<EarningsInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Symbols with no data at all right now (source down and nothing saved). */
  const [missing, setMissing] = useState<string[]>([]);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    if (!key) {
      setItems([]);
      setMissing([]);
      return;
    }
    const c = readStore<Cached | null>(CACHE_KEY, null);
    if (c && c.key === key) setItems(c.items);
    if (retryTick === 0 && c && c.key === key && Date.now() - c.fetched_at < MAX_AGE_MS) return;
    let cancelled = false;
    let retry: number | undefined;
    setLoading(true);
    fetch(`/api/earnings?symbols=${encodeURIComponent(key)}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ items: EarningsInfo[]; failed?: string[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (cancelled) return;
        const failed = Array.isArray(d.failed) ? d.failed : [];
        if (failed.length === 0) {
          setItems(d.items);
          setMissing([]);
          setError(null);
          writeStore<Cached>(CACHE_KEY, { key, fetched_at: Date.now(), items: d.items });
          return;
        }
        // Partial answer: keep the saved rows for the symbols that failed, never replace them with nothing.
        const savedRows = (c?.items ?? []).filter((i) => failed.includes(i.ticker));
        const merged = [...d.items, ...savedRows];
        const stillMissing = failed.filter((t) => !savedRows.some((i) => i.ticker === t));
        setItems(merged);
        setMissing(stillMissing);
        setError(
          stillMissing.length === failed.length && d.items.length === 0 && savedRows.length === 0
            ? "מקור הדוחות לא זמין כרגע. ננסה שוב בעוד כמה דקות."
            : null,
        );
        // Saved with an old timestamp, so the next open (or the retry below) asks again soon.
        if (merged.length) writeStore<Cached>(CACHE_KEY, { key, fetched_at: Date.now() - MAX_AGE_MS + RETRY_MS, items: merged });
        retry = window.setTimeout(() => setRetryTick((t) => t + 1), RETRY_MS);
      })
      .catch(() => {
        if (cancelled) return;
        setError("לא הצלחנו לטעון את לוח הדוחות כרגע. ננסה שוב בעוד כמה דקות.");
        retry = window.setTimeout(() => setRetryTick((t) => t + 1), RETRY_MS);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
      window.clearTimeout(retry);
    };
  }, [key, retryTick]);

  const upcoming = useMemo(
    () => items.filter((i) => i.applicable && i.next_date).sort((a, b) => a.next_date!.localeCompare(b.next_date!)),
    [items],
  );
  return { items, upcoming, loading, error, missing };
}
