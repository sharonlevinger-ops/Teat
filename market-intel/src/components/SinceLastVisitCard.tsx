"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { BellRing, BookOpen, CalendarDays, History, TrendingDown, TrendingUp, X } from "lucide-react";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { earningsSymbolsFor, useEarnings } from "@/hooks/useEarnings";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { daysLabelHe, daysUntil } from "@/lib/dates";
import { formatPct, formatPrice, relativeTimeHe } from "@/lib/format";
import { dueEntries, useJournal } from "@/lib/journal";
import { usePositions } from "@/lib/portfolio";
import { STORAGE_KEYS, readStore, useStoredState, writeStore } from "@/lib/storage";
import type { AlertEvent } from "@/lib/thresholdAlerts";
import { Card } from "./ui";

interface VisitSnapshot {
  ts: number;
  prices: Record<string, number>;
}

interface Item {
  id: string;
  href: string;
  icon: "up" | "down" | "alert" | "earnings" | "journal";
  text: string;
}

const MIN_GAP_MS = 15 * 60_000;
const MOVE_THRESHOLD = { crypto: 5, equity: 3 } as const;
const EMPTY_HISTORY: AlertEvent[] = [];

const ICONS = {
  up: <TrendingUp className="size-4 shrink-0 text-emerald-300" />,
  down: <TrendingDown className="size-4 shrink-0 text-rose-300" />,
  alert: <BellRing className="size-4 shrink-0 text-amber-300" />,
  earnings: <CalendarDays className="size-4 shrink-0 text-sky-300" />,
  journal: <BookOpen className="size-4 shrink-0 text-accent" />,
};

const hrefFor = (e: Pick<WatchlistEntry, "ticker" | "asset_type">) => `/asset/${encodeURIComponent(e.ticker)}?type=${e.asset_type}`;

/**
 * "מה השתנה מאז הביקור האחרון": price moves, floor/ceiling crossings, alerts that fired,
 * earnings in the next 3 days and journal entries due — compared with the snapshot saved when the app was last left.
 */
export function SinceLastVisitCard({ list, summaries }: { list: WatchlistEntry[]; summaries: Record<string, AssetSummary> }) {
  const { quotes } = useLiveMarket();
  const [history] = useStoredState<AlertEvent[]>(STORAGE_KEYS.alertHistory, EMPTY_HISTORY);
  const [journal] = useJournal();
  const [positions] = usePositions();
  const { upcoming } = useEarnings(earningsSymbolsFor(list, positions));
  const [prev, setPrev] = useState<VisitSnapshot | null>(null);
  const [dismissed, setDismissed] = useState(false);

  // Freeze the previous visit for this session, and save a fresh snapshot whenever the app goes to the background.
  const quotesRef = useRef(quotes);
  quotesRef.current = quotes;
  const listRef = useRef(list);
  listRef.current = list;
  useEffect(() => {
    setPrev(readStore<VisitSnapshot | null>(STORAGE_KEYS.lastVisit, null));
    const save = () => {
      const prices: Record<string, number> = {};
      for (const e of listRef.current) {
        const p = quotesRef.current[e.ticker]?.price;
        if (typeof p === "number") prices[e.ticker] = p;
      }
      if (Object.keys(prices).length) writeStore<VisitSnapshot>(STORAGE_KEYS.lastVisit, { ts: Date.now(), prices });
    };
    const onVis = () => document.visibilityState === "hidden" && save();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", save);
    };
  }, []);

  const items = useMemo<Item[]>(() => {
    if (!prev || Date.now() - prev.ts < MIN_GAP_MS) return [];
    const out: Item[] = [];
    for (const e of list) {
      if (e.asset_type === "sector") continue;
      const before = prev.prices[e.ticker];
      const now = quotes[e.ticker]?.price;
      if (typeof before !== "number" || typeof now !== "number" || before <= 0) continue;
      const s = summaries[`${e.asset_type}:${e.ticker}`];
      const change = ((now - before) / before) * 100;
      if (s?.support && before > s.support && now < s.support) {
        out.push({ id: `sr-${e.ticker}`, href: hrefFor(e), icon: "down", text: `${e.name} שבר את הרצפה ${formatPrice(s.support)} (עכשיו ${formatPrice(now)})` });
      } else if (s?.resistance && before < s.resistance && now > s.resistance) {
        out.push({ id: `sr-${e.ticker}`, href: hrefFor(e), icon: "up", text: `${e.name} פרץ את התקרה ${formatPrice(s.resistance)} (עכשיו ${formatPrice(now)})` });
      } else if (Math.abs(change) >= MOVE_THRESHOLD[e.asset_type]) {
        out.push({ id: `mv-${e.ticker}`, href: hrefFor(e), icon: change > 0 ? "up" : "down", text: `${e.name} ${change > 0 ? "עלה" : "ירד"} ${formatPct(Math.abs(change), 1).replace("+", "")}` });
      }
    }
    const fired = history.filter((h) => h.triggered_at > prev.ts);
    for (const h of fired.slice(0, 3)) {
      const e = list.find((x) => x.ticker === h.ticker);
      out.push({ id: `al-${h.id}`, href: e ? hrefFor(e) : "/", icon: "alert", text: h.message_he });
    }
    if (fired.length > 3) out.push({ id: "al-more", href: "/", icon: "alert", text: `ועוד ${fired.length - 3} התראות` });
    for (const er of upcoming.filter((u) => daysUntil(u.next_date!) <= 3)) {
      out.push({ id: `er-${er.ticker}`, href: "/earnings", icon: "earnings", text: `דוח של ${er.name ?? er.ticker} ${daysLabelHe(daysUntil(er.next_date!))}` });
    }
    for (const j of dueEntries(journal)) {
      out.push({ id: `jr-${j.id}`, href: hrefFor(j), icon: "journal", text: `הגיע הזמן לבדוק שוב את ההחלטה על ${j.name}` });
    }
    return out;
  }, [prev, list, quotes, summaries, history, upcoming, journal]);

  if (dismissed || !prev || items.length === 0) return null;
  return (
    <Card className="mt-3 border-accent/30">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <History className="size-4 text-accent" /> מאז הביקור האחרון ({relativeTimeHe(prev.ts)})
        </h2>
        <button onClick={() => setDismissed(true)} aria-label="הסתרה" className="rounded-full p-1.5 text-muted">
          <X className="size-4" />
        </button>
      </div>
      <ul className="space-y-1.5">
        {items.map((it) => (
          <li key={it.id}>
            <Link href={it.href} className="flex items-start gap-2 rounded-lg bg-card-2 px-2.5 py-2 text-sm leading-snug">
              {ICONS[it.icon]}
              <span>{it.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
