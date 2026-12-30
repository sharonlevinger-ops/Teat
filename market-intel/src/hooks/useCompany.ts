"use client";

import { useEffect, useState } from "react";
import type { CompanyPayload } from "@/types/company";

const cache = new Map<string, { at: number; data: CompanyPayload }>();
const TTL_MS = 60 * 60_000;

export async function fetchCompany(ticker: string): Promise<CompanyPayload> {
  const hit = cache.get(ticker);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.data;
  const res = await fetch(`/api/company?ticker=${encodeURIComponent(ticker)}`, { cache: "no-store" });
  if (!res.ok) {
    const b = (await res.json().catch(() => ({}))) as { message_he?: string };
    throw new Error(b.message_he ?? "הדוחות הרשמיים לא זמינים כרגע.");
  }
  const data = (await res.json()) as CompanyPayload;
  cache.set(ticker, { at: Date.now(), data });
  return data;
}

/** Official company data. Pass null to skip (coins, sectors, or a closed panel). */
export function useCompany(ticker: string | null) {
  const [data, setData] = useState<CompanyPayload | null>(ticker ? (cache.get(ticker)?.data ?? null) : null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!ticker) return;
    let alive = true;
    setError(null);
    setData(cache.get(ticker)?.data ?? null);
    fetchCompany(ticker)
      .then((d) => alive && setData(d))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [ticker, tick]);
  return { data, error, loading: !!ticker && !data && !error, retry: () => setTick((t) => t + 1) };
}
