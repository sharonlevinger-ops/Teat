"use client";

import { useEffect, useState } from "react";
import type { DailyNews } from "@/types/assetIntel";

/**
 * "למה זה זז?": the newest headline (last 36 hours) for assets that made an unusual move.
 * Uses the same cached news the asset page shows (refreshed at 08:00 / 17:00), so it costs no new API.
 * At most MAX tickers are looked up, and each answer is kept for the session.
 */

export interface MoveReason {
  title: string;
  source: string;
  published_at: string | null;
}

const MAX = 3;
const FRESH_MS = 36 * 3600_000;
const cache = new Map<string, MoveReason | null>();

export function useMoveReasons(items: Array<{ ticker: string; type: "crypto" | "equity" }>): Record<string, MoveReason | null> {
  const key = items
    .slice(0, MAX)
    .map((i) => `${i.type}:${i.ticker}`)
    .join(",");
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const todo = key.split(",").filter((k) => !cache.has(k));
    if (!todo.length) return;
    void Promise.all(
      todo.map(async (k) => {
        const [type, ticker] = k.split(":");
        try {
          const res = await fetch(`/api/news?ticker=${encodeURIComponent(ticker)}&type=${type}`);
          if (!res.ok) return; // try again next time the card renders
          const data = (await res.json()) as { news?: DailyNews };
          const now = Date.now();
          const fresh = (data.news?.headlines ?? [])
            .filter((h) => h.published_at && now - Date.parse(h.published_at) <= FRESH_MS)
            .sort((a, b) => Date.parse(b.published_at!) - Date.parse(a.published_at!));
          cache.set(k, fresh[0] ? { title: fresh[0].title, source: fresh[0].source, published_at: fresh[0].published_at } : null);
        } catch {
          /* offline: no reason shown */
        }
      }),
    ).then(() => {
      if (!cancelled) setTick((t) => t + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const out: Record<string, MoveReason | null> = {};
  for (const k of key ? key.split(",") : []) if (cache.has(k)) out[k.split(":")[1]] = cache.get(k)!;
  return out;
}
