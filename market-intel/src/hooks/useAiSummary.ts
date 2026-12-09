"use client";

import { useCallback, useEffect, useState } from "react";
import type { AiSummaryPayload, AssetType } from "@/types/assetIntel";
import { fetchAiJson } from "@/components/AiSummaryButton";

/** Keeps a successful AI summary for the session, so returning to an asset does not ask Claude again. */
const sessionCache = new Map<string, AiSummaryPayload>();

/** On-demand AI summary for one asset: nothing is requested until run() is called. */
export function useAiSummary(ticker: string, type: AssetType, cg?: string) {
  const key = `${type}:${ticker}:${cg ?? ""}`;
  const [summary, setSummary] = useState<AiSummaryPayload | null>(() => sessionCache.get(key) ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSummary(sessionCache.get(key) ?? null);
    setError(null);
  }, [key]);

  const run = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const p = new URLSearchParams({ ticker, type });
      if (cg) p.set("cg", cg);
      const data = await fetchAiJson<AiSummaryPayload>(`/api/ai-summary?${p.toString()}`);
      if (data.news_origin !== "llm" && Object.keys(data.youtube_takeaways).length === 0) {
        throw new Error("ה-AI לא החזיר סיכום כרגע. נסה שוב בעוד חצי דקה.");
      }
      sessionCache.set(key, data);
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "לא הצלחנו להכין סיכום AI כרגע.");
    } finally {
      setLoading(false);
    }
  }, [key, ticker, type, cg]);

  return { summary, loading, error, run };
}
