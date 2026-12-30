"use client";

import { useEffect, useState } from "react";
import type { CoinsPayload } from "@/lib/coinRank";

/** Weekly gainers and the strongest coins, shared by the home card and the coins screen (one request per 10 minutes). */
const TTL_MS = 10 * 60_000;
let cache: { at: number; data: CoinsPayload } | null = null;
let inflight: Promise<CoinsPayload | null> | null = null;

async function load(force = false): Promise<CoinsPayload | null> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.data;
  inflight ??= fetch("/api/coins", { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<CoinsPayload>) : null))
    .then((d) => {
      if (d) cache = { at: Date.now(), data: d };
      return d;
    })
    .catch(() => null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useCoins() {
  const [data, setData] = useState<CoinsPayload | null>(cache?.data ?? null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    void load(tick > 0).then((d) => {
      if (!alive) return;
      if (d) setData(d);
      setFailed(!d);
    });
    return () => {
      alive = false;
    };
  }, [tick]);
  return { data, failed, retry: () => setTick((t) => t + 1) };
}
