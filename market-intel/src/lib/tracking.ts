"use client";

import { useEffect } from "react";
import type { AssetType } from "@/types/assetIntel";
import { useLiveQuote } from "@/hooks/useLiveMarket";
import { STORAGE_KEYS, readStore, useStoredState, writeStore } from "./storage";
import { EMPTY_TRACKING, trackingKey, type TrackingBaseline, type TrackingMap } from "./trackingStore";

/** Baseline for one crypto/equity row; records it from the first fresh live price. */
export function useTracking(ticker: string, type: AssetType): TrackingBaseline | null {
  const [map] = useStoredState<TrackingMap>(STORAGE_KEYS.tracking, EMPTY_TRACKING);
  const live = useLiveQuote(ticker);
  const k = trackingKey(ticker, type);
  const base = map[k] ?? null;
  const price = live && !live.is_stale && typeof live.price === "number" && live.price > 0 ? live.price : null;

  useEffect(() => {
    if (type === "sector" || price === null) return;
    const cur = readStore<TrackingMap>(STORAGE_KEYS.tracking, EMPTY_TRACKING);
    if (cur[k]) return;
    writeStore(STORAGE_KEYS.tracking, { ...cur, [k]: { at: Date.now(), price } });
  }, [k, type, price]);

  return base;
}

/** "12 ימים" / "היום" style label for the time since the baseline. */
export function sinceLabelHe(at: number, now = Date.now()): string {
  const days = Math.floor((now - at) / 86400_000);
  if (days <= 0) return "מהיום";
  if (days === 1) return "מאתמול";
  return `${days} ימים`;
}
