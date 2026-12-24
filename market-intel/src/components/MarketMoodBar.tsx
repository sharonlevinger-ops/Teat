"use client";

import { CalendarClock, Bitcoin, LineChart } from "lucide-react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { SPX_PROXY, useLiveMarket } from "@/hooks/useLiveMarket";
import { useMarketMood } from "@/hooks/useMoveExplain";
import { MACRO_EXPLAIN_HE, MACRO_TITLE_HE, israelTime, recentEvent, upcomingEvent } from "@/lib/macroEvents";
import { Delta } from "./ui";
import { Term } from "./Term";

const SESSION_SHORT = { PRE: "לפני פתיחה", REGULAR: "השוק פתוח", POST: "אחרי סגירה", CLOSED: "השוק סגור" } as const;

/** "מצב השוק היום": one glance at crypto, US stocks and today's big scheduled event. */
export function MarketMoodBar({ list }: { list: WatchlistEntry[] }) {
  const { quotes, session } = useLiveMarket();
  const mood = useMarketMood();

  const coins = list.filter((e) => e.asset_type === "crypto");
  const fresh = coins.map((e) => quotes[e.ticker]).filter((q) => q && !q.is_stale && typeof q.change_24h_pct === "number");
  const up = fresh.filter((q) => q!.change_24h_pct! > 0).length;
  const btc = quotes.BTC?.change_24h_pct ?? null;
  const spx = quotes[SPX_PROXY]?.is_stale ? null : (quotes[SPX_PROXY]?.change_24h_pct ?? null);

  const upcoming = upcomingEvent();
  const recent = recentEvent();
  const ev = upcoming
    ? { e: upcoming.event, text: `${upcoming.when === "today" ? "היום" : "מחר"} ב-${israelTime(upcoming.event)}: ${MACRO_TITLE_HE[upcoming.event.kind]}` }
    : recent
      ? { e: recent.event, text: `${recent.when === "today" ? "היום" : "אתמול"} היה: ${MACRO_TITLE_HE[recent.event.kind]}` }
      : null;

  if (!fresh.length && btc === null && spx === null && !ev) return null;

  return (
    <section aria-label="מצב השוק היום" className="mt-3 space-y-1.5 rounded-2xl border border-line bg-card px-3 py-2.5 text-sm">
      <h2 className="text-xs font-semibold text-muted">מצב השוק היום</h2>
      <p className="flex flex-wrap items-center gap-x-1.5 leading-relaxed">
        <Bitcoin className="size-4 shrink-0 text-amber-300" aria-hidden />
        <span>קריפטו:</span>
        {fresh.length ? (
          <span>
            {up} מתוך {fresh.length} עולים
          </span>
        ) : null}
        {btc !== null ? (
          <span>
            · ביטקוין <Delta value={btc} />
          </span>
        ) : null}
        {mood?.fear_greed ? (
          <span>
            · <Term id="fear_greed">מצב רוח</Term>: {mood.fear_greed.label} ({mood.fear_greed.value})
          </span>
        ) : null}
      </p>
      <p className="flex flex-wrap items-center gap-x-1.5 leading-relaxed">
        <LineChart className="size-4 shrink-0 text-accent" aria-hidden />
        <span>מניות: <Term id="sp500">S&amp;P 500</Term></span>
        {spx !== null ? <Delta value={spx} /> : <span className="text-muted">—</span>}
        <span className="text-muted">· {SESSION_SHORT[session]}</span>
      </p>
      {ev ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-amber-200">
            <CalendarClock className="size-4 shrink-0" aria-hidden />
            <span>{ev.text}</span>
            <span className="text-xs text-accent group-open:hidden">מה זה?</span>
          </summary>
          <p className="mt-1 text-xs leading-relaxed text-muted">{MACRO_EXPLAIN_HE[ev.e.kind]}</p>
        </details>
      ) : null}
      {mood?.fear_greed ? (
        <p className="text-[11px] text-muted">
          מצב רוח = מדד הפחד והחמדנות של שוק הקריפטו, 0 עד 100. מתחת ל-25: פחד קיצוני. מעל 75: חמדנות קיצונית.
        </p>
      ) : null}
    </section>
  );
}
