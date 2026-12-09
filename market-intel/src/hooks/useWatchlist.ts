"use client";

import { useCallback } from "react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { DEFAULT_WATCHLIST, SECTORS } from "@/lib/assets";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

export function useWatchlist() {
  const [list, setList] = useStoredState<WatchlistEntry[]>(STORAGE_KEYS.watchlist, DEFAULT_WATCHLIST);

  const add = useCallback(
    (entry: Omit<WatchlistEntry, "added_at">) =>
      setList((prev) =>
        prev.some((e) => e.ticker === entry.ticker && e.asset_type === entry.asset_type)
          ? prev
          : [...prev, { ...entry, added_at: Date.now() }],
      ),
    [setList],
  );

  const remove = useCallback(
    (ticker: string, assetType: WatchlistEntry["asset_type"]) =>
      setList((prev) => prev.filter((e) => !(e.ticker === ticker && e.asset_type === assetType))),
    [setList],
  );

  const reset = useCallback(() => setList(DEFAULT_WATCHLIST), [setList]);

  return { list, add, remove, reset };
}

/** Every ticker the live layer must stream/poll for a watchlist (sector cards need their constituents). */
export function liveTickersFor(list: WatchlistEntry[]): { crypto: WatchlistEntry[]; equities: string[] } {
  const crypto = list.filter((e) => e.asset_type === "crypto");
  const equities = new Set<string>();
  for (const e of list) {
    if (e.asset_type === "equity") equities.add(e.ticker);
    if (e.asset_type === "sector") SECTORS.find((s) => s.id === e.ticker)?.constituents.forEach((c) => equities.add(c));
  }
  return { crypto, equities: [...equities] };
}
