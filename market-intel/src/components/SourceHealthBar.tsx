"use client";

import { useEffect, useState } from "react";
import { Activity, ChevronDown } from "lucide-react";
import type { SourceHealthStatus, SourceKey, SourceState } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { relativeTimeHe } from "@/lib/format";

const SOURCE_LABEL_HE: Record<SourceKey, string> = {
  crypto_live: "קריפטו",
  equities_quotes: "מניות",
  news_and_youtube: "חדשות ויוטיוב",
};

const STATE_STYLE: Record<SourceState, { dot: string; label: string }> = {
  live: { dot: "bg-emerald-400", label: "חי" },
  cached: { dot: "bg-sky-400", label: "שמור" },
  fallback: { dot: "bg-amber-400", label: "גיבוי" },
  stale: { dot: "bg-rose-500", label: "לא מעודכן" },
};

const STATE_EXPLAIN_HE: Record<SourceState, string> = {
  live: "חי: הנתונים מגיעים ישירות מהמקור ברגע זה.",
  cached: "שמור: עותק עדכני שנשמר בשרת, כדי לטעון מהר ולחסוך בבקשות.",
  fallback: "גיבוי: המקור הראשי לא זמין, אז משתמשים במקור חלופי.",
  stale: "לא מעודכן: אין חיבור כרגע, ומוצגים הנתונים האחרונים שנשמרו.",
};

/** Not tried yet (e.g. news loads only when an asset or the morning brief is opened): neutral, not a fault. */
const NOT_LOADED = { dot: "bg-slate-500", label: "עוד לא נטען" };
const isNotLoaded = (s: SourceHealthStatus) => s.state === "stale" && s.last_updated === null;
const styleOf = (s: SourceHealthStatus) => (isNotLoaded(s) ? NOT_LOADED : STATE_STYLE[s.state]);

/** A source needs attention only when it was tried and has no fresh data (a fallback provider still gives fresh prices). */
const isProblem = (s: SourceHealthStatus) => s.state === "stale" && s.last_updated !== null;

/**
 * Shown only when a source has a real problem, or in demo mode; hidden while everything works.
 * Source Health Indicator: compact status chips for crypto_live, equities_quotes and
 * news_and_youtube, expandable into a short Hebrew explanation with timestamps.
 */
export function SourceHealthBar() {
  const { health, isDemo } = useLiveMarket();
  const [open, setOpen] = useState(false);
  const [, setNow] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow((n) => n + 1), 15_000);
    return () => window.clearInterval(id);
  }, []);

  const items: SourceHealthStatus[] = [health.crypto_live, health.equities_quotes, health.news_and_youtube];
  if (!isDemo && !items.some(isProblem)) return null;

  return (
    <div className="rounded-2xl border border-line bg-card/70">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="מצב מקורות הנתונים"
        className="flex w-full items-center gap-2 px-3 py-2 text-xs"
      >
        <Activity className="size-3.5 shrink-0 text-muted" />
        <div className="no-scrollbar flex flex-1 items-center gap-3 overflow-x-auto" tabIndex={0} role="group" aria-label="מצב מקורות הנתונים">
          {items.map((s) => (
            <span key={s.source} className="flex shrink-0 items-center gap-1.5">
              <span className={`size-2 rounded-full ${styleOf(s).dot} ${s.state === "live" ? "animate-pulse" : ""}`} />
              <span>{SOURCE_LABEL_HE[s.source]}</span>
              <span className="text-muted">{styleOf(s).label}</span>
            </span>
          ))}
          {isDemo ? <span className="shrink-0 rounded bg-fuchsia-500/20 px-1.5 text-fuchsia-200">מצב הדגמה</span> : null}
        </div>
        <ChevronDown className={`size-4 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="space-y-3 border-t border-line px-3 py-3 text-sm">
          {items.map((s) => (
            <div key={s.source}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-medium">
                  <span className={`size-2 rounded-full ${styleOf(s).dot}`} />
                  {SOURCE_LABEL_HE[s.source]}: {styleOf(s).label}
                </span>
                <span className="text-xs text-muted">{relativeTimeHe(s.last_updated)}</span>
              </div>
              <p className="mt-0.5 text-xs leading-relaxed text-muted">
                {s.message_he} <span className="opacity-70">(מקור: {s.provider})</span>
              </p>
            </div>
          ))}
          <ul className="space-y-1 border-t border-line pt-2 text-xs leading-relaxed text-muted">
            {(Object.keys(STATE_EXPLAIN_HE) as SourceState[]).map((k) => (
              <li key={k}>{STATE_EXPLAIN_HE[k]}</li>
            ))}
            <li>עוד לא נטען: עדיין לא היה צורך לטעון את המקור הזה. זו לא תקלה.</li>
            {isDemo ? <li className="text-fuchsia-200">מצב הדגמה: כל המחירים סינתטיים ומיועדים לבדיקה בלבד.</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
