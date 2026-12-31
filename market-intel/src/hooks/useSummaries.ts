"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { currentSlotId } from "@/lib/schedule";
import { STORAGE_KEYS, readStore, writeStore } from "@/lib/storage";
import { APP_VERSION } from "@/lib/version";

interface StoredSummaries {
  slot_id: string;
  items: Record<string, AssetSummary>;
}

/** Saved digests belong to one slot and one app version: new rules replace them at once. */
const stamp = (slot: string) => `${slot}@${APP_VERSION}`;
const keyOf = (e: Pick<WatchlistEntry, "asset_type" | "ticker">) => `${e.asset_type}:${e.ticker}`;

/**
 * Momentum score / status tag / sparkline per watchlist item.
 * Stored locally per refresh slot, so reopening the app shows them instantly.
 */
export function useSummaries(list: WatchlistEntry[]) {
  const [items, setItems] = useState<Record<string, AssetSummary>>({});
  const [loading, setLoading] = useState(false);
  const inflight = useRef(false);
  /** The watchlist changed during a request (the saved list, with the added coins, arrives right after the default one). */
  const again = useRef(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    setItems(readStore<StoredSummaries>(STORAGE_KEYS.summaries, { slot_id: "", items: {} }).items);
  }, []);

  const load = useCallback(
    async (force = false) => {
      if (inflight.current) {
        again.current = true;
        return;
      }
      const stored = readStore<StoredSummaries>(STORAGE_KEYS.summaries, { slot_id: "", items: {} });
      const slot = stamp(currentSlotId());
      const missing = list.filter((e) => force || stored.slot_id !== slot || !stored.items[keyOf(e)]?.ok || stored.items[keyOf(e)]?.partial);
      if (missing.length === 0) return;
      inflight.current = true;
      setLoading(true);
      try {
        const param = missing.map((e) => `${e.asset_type}:${e.ticker}${e.coingecko_id ? `~${e.coingecko_id}` : ""}`).join(",");
        const res = await fetch(`/api/summary?items=${encodeURIComponent(param)}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { slot_id: string; items: AssetSummary[] };
        const base = stored.slot_id === stamp(data.slot_id) ? stored.items : {};
        const next = { ...base };
        for (const it of data.items) next[keyOf(it)] = it;
        writeStore<StoredSummaries>(STORAGE_KEYS.summaries, { slot_id: stamp(data.slot_id), items: next });
        setItems(next);
      } catch {
        /* keep showing the stored copy */
      } finally {
        inflight.current = false;
        setLoading(false);
        if (again.current) {
          again.current = false;
          setRound((n) => n + 1);
        }
      }
    },
    [list],
  );

  const listKey = list.map(keyOf).join(",");
  // The free history source fills up within a few minutes: ask again for the incomplete ones, a few times.
  const retries = useRef(0);
  const incomplete = list.some((e) => items[keyOf(e)]?.partial);
  useEffect(() => {
    if (!incomplete || loading || retries.current >= 3) return;
    const t = setTimeout(() => {
      retries.current++;
      void load();
    }, 11 * 60_000);
    return () => clearTimeout(t);
  }, [incomplete, loading, load]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listKey, round]);

  return { summaries: items, loading, reload: load, keyOf };
}
