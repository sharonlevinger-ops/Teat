"use client";

import type { AssetType } from "@/types/assetIntel";
import { STORAGE_KEYS, readStore, writeStore } from "./storage";

/**
 * "מאז שהתחלתי לעקוב": the first live price seen for each watched asset, so the list can show the
 * change since then. Backed up with the other lists. Assets already in the list before this feature
 * start counting from the first price seen after the update.
 */

export interface TrackingBaseline {
  /** ms epoch when the baseline price was recorded. */
  at: number;
  price: number;
}

export type TrackingMap = Record<string, TrackingBaseline>;
export const EMPTY_TRACKING: TrackingMap = {};

export const trackingKey = (ticker: string, type: AssetType) => `${type}:${ticker}`;

export function forgetTracking(ticker: string, type: AssetType): void {
  const map = readStore<TrackingMap>(STORAGE_KEYS.tracking, EMPTY_TRACKING);
  const k = trackingKey(ticker, type);
  if (!(k in map)) return;
  const next = { ...map };
  delete next[k];
  writeStore(STORAGE_KEYS.tracking, next);
}

