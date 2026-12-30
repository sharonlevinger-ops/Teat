"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Minus, RefreshCw, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import type { MorningPulsePayload, PulseItem } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { getAssetMeta, getSectorMeta } from "@/lib/assets";
import { formatTimeHe } from "@/lib/format";
import { nextSlotLabelHe } from "@/lib/schedule";
import { AiSummaryButton, fetchAiJson } from "./AiSummaryButton";
import { Delta, OriginNote, Skeleton } from "./ui";
import { assetHref } from "./WatchlistRow";
import { WorldCard } from "./WorldNews";

const TONE: Record<PulseItem["tone"], { icon: ReactNode; cls: string; label: string }> = {
  positive: { icon: <TrendingUp className="size-4" aria-hidden />, cls: "text-emerald-300 bg-emerald-500/10", label: "חיובי" },
  negative: { icon: <TrendingDown className="size-4" aria-hidden />, cls: "text-rose-300 bg-rose-500/10", label: "שלילי" },
  neutral: { icon: <Minus className="size-4" aria-hidden />, cls: "text-slate-300 bg-slate-500/10", label: "ניטרלי" },
};

function hrefForTicker(t: string | null): string | null {
  if (!t) return null;
  const m = getAssetMeta(t);
  if (m) return assetHref({ ticker: m.ticker, asset_type: m.asset_type });
  if (getSectorMeta(t)) return assetHref({ ticker: t, asset_type: "sector" });
  return null;
}

/** Daily Morning Pulse: 3–5 key developments across all tracked assets, in plain Hebrew. */
export function MorningPulseView() {
  const { reportHealth } = useLiveMarket();
  const [data, setData] = useState<MorningPulsePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  /** Claude version of the pulse, only when the user taps the button. */
  const runAi = useCallback(async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const d = await fetchAiJson<MorningPulsePayload>("/api/morning-pulse?ai=1");
      if (d.summary_origin !== "llm") throw new Error("ה-AI לא החזיר סיכום כרגע. נסה שוב בעוד חצי דקה.");
      setData(d);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "לא הצלחנו להכין סיכום AI כרגע.");
    } finally {
      setAiLoading(false);
    }
  }, []);

  const load = useCallback(
    async (force = false) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/morning-pulse${force ? "?force=1" : ""}`, { cache: "no-store" });
        if (!res.ok) throw new Error();
        const d = (await res.json()) as MorningPulsePayload;
        setData(d);
        const news = d.sources.find((s) => s.source === "news_and_youtube");
        if (news?.last_updated) reportHealth("news_and_youtube", news.state, news.message_he);
      } catch {
        setError("לא הצלחנו לטעון את התדריך כרגע. נסו שוב בעוד רגע.");
      } finally {
        setLoading(false);
      }
    },
    [reportHealth],
  );

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-6 w-40" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-20" />
        ))}
        <p className="text-center text-xs text-muted">מרכזים את ההתפתחויות מהיממה האחרונה…</p>
      </div>
    );
  }
  if (error && !data) return <p className="text-sm text-rose-300">{error}</p>;
  if (!data) return null;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-lg font-semibold">{data.greeting_he}</p>
          <p className="text-xs text-muted">
            נוצר ב-{formatTimeHe(data.generated_at)} · עדכון הבא {nextSlotLabelHe()}
          </p>
        </div>
        <button onClick={() => void load(true)} disabled={loading} aria-label="רענון התדריך" className="rounded-full bg-card-2 p-2.5 text-muted disabled:opacity-50">
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {data.movers.length > 0 ? (
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1" tabIndex={0} role="group" aria-label="התנועות הבולטות">
          {data.movers.map((m) => (
            <span key={m.ticker} className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-card px-3 py-1 text-xs">
              <span className="num">{m.ticker}</span>
              <Delta value={m.change_24h_pct} />
            </span>
          ))}
        </div>
      ) : null}

      <WorldCard />

      <ol className="space-y-2">
        {data.items.map((it, i) => {
          const href = hrefForTicker(it.ticker);
          const body = (
            <div className="flex gap-3 rounded-2xl border border-line bg-card p-3">
              <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full ${TONE[it.tone].cls}`} role="img" aria-label={TONE[it.tone].label} title={TONE[it.tone].label}>
                {TONE[it.tone].icon}
              </span>
              <div className="min-w-0">
                <p className="font-medium leading-snug">{it.headline_he}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{it.detail_he}</p>
              </div>
            </div>
          );
          return <li key={i}>{href ? <Link href={href}>{body}</Link> : body}</li>;
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        {data.summary_origin === "llm" ? (
          <OriginNote label="סוכם בעברית בעזרת AI, מתוך כותרות ונתוני מחיר" />
        ) : (
          <>
            <OriginNote label="סיכום אוטומטי בסיסי, לפי נתוני מחיר (בלי AI)" />
            <AiSummaryButton onClick={() => void runAi()} loading={aiLoading} error={aiError} />
          </>
        )}
        {data.is_demo ? <OriginNote label="מצב הדגמה" /> : null}
      </div>
      <p className="text-xs leading-relaxed text-muted">התדריך מסכם מידע ציבורי. הוא לא המלצת השקעה.</p>
    </div>
  );
}
