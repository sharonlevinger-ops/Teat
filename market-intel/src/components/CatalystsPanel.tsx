"use client";

import { useMemo, useState } from "react";
import { CalendarDays } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { earningsSymbolsFor, useEarnings } from "@/hooks/useEarnings";
import { useWatchlist } from "@/hooks/useWatchlist";
import { SECTORS, getAssetMeta } from "@/lib/assets";
import { buildCatalysts, type CatalystWindow } from "@/lib/catalystCalendar";
import { formatDateHe } from "@/lib/format";
import { usePositions } from "@/lib/portfolio";
import { Card, SectionTitle, Segmented } from "./ui";

const STRENGTH = { 1: "השפעה קטנה", 2: "השפעה בינונית", 3: "השפעה גדולה" } as const;
const STRENGTH_CLS = { 1: "bg-slate-500/25 text-slate-300", 2: "bg-amber-400/15 text-amber-200", 3: "bg-rose-500/15 text-rose-300" } as const;
const FIRST = 5;

/** Upcoming events in three windows, each with its strength and what would be good or bad news. */
export function CatalystsPanel({ data }: { data: AssetIntelPayload }) {
  const s = data.sentiment_and_catalysts;
  const [win, setWin] = useState<CatalystWindow["id"]>("3m");
  const [all, setAll] = useState(false);
  // Competitors: the other companies in the same sector (or a sector's own companies).
  const rivals = useMemo(() => {
    if (data.asset_type === "sector") return SECTORS.find((x) => x.id === data.ticker)?.constituents ?? [];
    if (data.asset_type !== "equity") return [];
    return (SECTORS.find((x) => x.constituents.includes(data.ticker))?.constituents ?? []).filter((t) => t !== data.ticker);
  }, [data.asset_type, data.ticker]);
  // The same symbol list the rest of the app asks for, so the saved earnings calendar is shared.
  const { list } = useWatchlist();
  const [positions] = usePositions();
  const { items } = useEarnings(rivals.length ? earningsSymbolsFor(list, positions) : []);
  const windows = useMemo(
    () => buildCatalysts(data, items.filter((i) => i.applicable && rivals.includes(i.ticker)).map((info) => ({ name: getAssetMeta(info.ticker)?.name_he ?? info.ticker, info }))),
    [data, items, rivals],
  );
  const current = windows.find((w) => w.id === win)!;
  const shown = all ? current.items : current.items.slice(0, FIRST);

  return (
    <Card>
      <SectionTitle icon={<CalendarDays className="size-4 text-accent" />}>יומן אירועים וזרזים</SectionTitle>
      <div className="mb-3">
        <Segmented
          ariaLabel="טווח האירועים"
          value={win}
          onChange={(v) => {
            setWin(v);
            setAll(false);
          }}
          options={windows.map((w) => ({ value: w.id, label: w.title }))}
        />
      </div>
      {shown.length ? (
        <ul className="space-y-2">
          {shown.map((e) => (
            <li key={`${e.date}${e.title}`} className="rounded-xl bg-card-2 p-2.5 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium leading-snug">{e.title}</p>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${STRENGTH_CLS[e.strength]}`}>{STRENGTH[e.strength]}</span>
              </div>
              <p className="text-xs text-muted">
                {formatDateHe(e.date)}
                {e.note ? ` · ${e.note}` : ""}
              </p>
              {e.good ? (
                <>
                  <p className="mt-1 leading-snug">
                    <span className="text-emerald-300">חיובי:</span> {e.good}
                  </p>
                  <p className="leading-snug">
                    <span className="text-rose-300">שלילי:</span> {e.bad}
                  </p>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">אין אירועים ידועים בתקופה הזו.</p>
      )}
      {current.items.length > FIRST ? (
        <button onClick={() => setAll((v) => !v)} className="mt-1 min-h-11 text-sm text-accent">
          {all ? "להציג פחות" : `להציג עוד ${current.items.length - FIRST}`}
        </button>
      ) : null}
      {s.catalysts.length ? (
        <div className="mt-3">
          <p className="mb-1 text-xs text-muted">מה מניע את הנכס עכשיו (מהחדשות):</p>
          <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed">
            {s.catalysts.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {s.fear_greed_index ? (
        <div className="mt-3 flex items-center justify-between rounded-xl bg-card-2 p-2.5 text-sm">
          <span>
            מדד פחד/חמדנות בקריפטו
            <span className="block text-xs text-muted">0 = פחד קיצוני · 100 = התלהבות יתר</span>
          </span>
          <span className="num text-lg font-bold">
            {s.fear_greed_index.value} <span className="text-xs font-normal text-muted">{s.fear_greed_index.label_he}</span>
          </span>
        </div>
      ) : null}
      {data.asset_type === "crypto" ? (
        <p className="mt-2 text-xs text-muted">שחרורי מטבעות נעולים (Unlocks) לא נכללים במקורות החינמיים. כדאי לבדוק אותם באתר כמו token.unlocks.app.</p>
      ) : (
        <p className="mt-2 text-xs text-muted">השקות מוצרים והחלטות רגולציה של חברה מסוימת לא מופיעות כאן, כי אין להן לוח רשמי. הן יופיעו בחדשות.</p>
      )}
    </Card>
  );
}
