"use client";

import { useCallback, useEffect } from "react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { DEFAULT_WATCHLIST, SECTORS, WATCHLIST_ADDITIONS } from "@/lib/assets";
import { STORAGE_KEYS, readStore, useStoredState, writeStore } from "@/lib/storage";
import { forgetTracking } from "@/lib/trackingStore";

/** Device-only record of which later additions (new sectors/coins) were already offered to this watchlist. */
const ADDITIONS_KEY = "mi.watchlist.additions.v1";

export function useWatchlist() {
  const [list, setList] = useStoredState<WatchlistEntry[]>(STORAGE_KEYS.watchlist, DEFAULT_WATCHLIST);

  // New sectors and coins from later versions reach an existing watchlist once; removing them later sticks.
  useEffect(() => {
    const applied = readStore<string[]>(ADDITIONS_KEY, []);
    const pending = WATCHLIST_ADDITIONS.filter((a) => !applied.includes(a.id));
    if (pending.length === 0) return;
    setList((prev) => {
      const next = [...prev];
      let t = Date.now();
      for (const a of pending)
        for (const e of a.entries)
          if (!next.some((x) => x.ticker === e.ticker && x.asset_type === e.asset_type)) next.push({ ...e, added_at: t++ });
      return next;
    });
    writeStore(ADDITIONS_KEY, [...applied, ...pending.map((a) => a.id)]);
  }, [setList]);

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
    (ticker: string, assetType: WatchlistEntry["asset_type"]) => {
      setList((prev) => prev.filter((e) => !(e.ticker === ticker && e.asset_type === assetType)));
      // Adding it again later starts a new count.
      forgetTracking(ticker, assetType);
    },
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
