"use client";

import { useCallback, useEffect, useState } from "react";
import type { AssetIntelPayload, AssetType } from "@/types/assetIntel";

/** In-memory client cache so navigating back and forth between assets is instant. */
const memoryCache = new Map<string, { data: AssetIntelPayload; at: number }>();
const CLIENT_TTL = 10 * 60_000;

export function intelUrl(ticker: string, type: AssetType, cg?: string, force = false): string {
  const p = new URLSearchParams({ ticker, type });
  if (cg) p.set("cg", cg);
  if (force) p.set("force", "1");
  return `/api/intel?${p.toString()}`;
}

export async function fetchIntel(ticker: string, type: AssetType, cg?: string, force = false): Promise<AssetIntelPayload> {
  const key = `${type}:${ticker}:${cg ?? ""}`;
  const hit = memoryCache.get(key);
  if (!force && hit && Date.now() - hit.at < CLIENT_TTL) return hit.data;
  const res = await fetch(intelUrl(ticker, type, cg, force), { cache: "no-store" });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message_he?: string };
    throw new Error(body.message_he ?? "לא הצלחנו לטעון את הנתונים כרגע.");
  }
  const data = (await res.json()) as AssetIntelPayload;
  memoryCache.set(key, { data, at: Date.now() });
  return data;
}

export function useAssetIntel(ticker: string, type: AssetType, cg?: string) {
  const [data, setData] = useState<AssetIntelPayload | null>(() => memoryCache.get(`${type}:${ticker}:${cg ?? ""}`)?.data ?? null);
  const [loading, setLoading] = useState(!data);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchIntel(ticker, type, cg)
      .then((d) => !cancelled && setData(d))
      .catch((e: Error) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [ticker, type, cg]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setData(await fetchIntel(ticker, type, cg, true));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }, [ticker, type, cg]);

  return { data, loading, refreshing, error, refresh };
}
