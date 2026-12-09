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

export function useEarnings(symbols: string[]) {
  const key = symbols.join(",");
  const [items, setItems] = useState<EarningsInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!key) {
      setItems([]);
      return;
    }
    const c = readStore<Cached | null>(CACHE_KEY, null);
    if (c && c.key === key) setItems(c.items);
    if (c && c.key === key && Date.now() - c.fetched_at < MAX_AGE_MS) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/earnings?symbols=${encodeURIComponent(key)}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ items: EarningsInfo[] }>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        if (cancelled) return;
        setItems(d.items);
        setError(null);
        writeStore<Cached>(CACHE_KEY, { key, fetched_at: Date.now(), items: d.items });
      })
      .catch(() => !cancelled && setError("לא הצלחנו לטעון את לוח הדוחות כרגע."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const upcoming = useMemo(
    () => items.filter((i) => i.applicable && i.next_date).sort((a, b) => a.next_date!.localeCompare(b.next_date!)),
    [items],
  );
  return { items, upcoming, loading, error };
}
