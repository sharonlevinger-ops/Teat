"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { History, TrendingDown, TrendingUp, X } from "lucide-react";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { formatPct, formatPrice, relativeTimeHe } from "@/lib/format";
import { STORAGE_KEYS, readStore, writeStore } from "@/lib/storage";
import { Card } from "./ui";

interface VisitSnapshot {
  ts: number;
  prices: Record<string, number>;
}

interface Item {
  id: string;
  href: string;
  icon: "up" | "down";
  text: string;
}

const MIN_GAP_MS = 15 * 60_000;
const MOVE_THRESHOLD = { crypto: 5, equity: 3 } as const;

const ICONS = {
  up: <TrendingUp className="size-4 shrink-0 text-emerald-300" />,
  down: <TrendingDown className="size-4 shrink-0 text-rose-300" />,
};

const hrefFor = (e: Pick<WatchlistEntry, "ticker" | "asset_type">) => `/asset/${encodeURIComponent(e.ticker)}?type=${e.asset_type}`;

/**
 * "מה השתנה מאז הביקור האחרון": price moves and floor/ceiling crossings compared with the snapshot saved
 * when the app was last left. Alerts, earnings and journal reminders are in the attention card (AttentionCard).
 */
export function SinceLastVisitCard({ list, summaries }: { list: WatchlistEntry[]; summaries: Record<string, AssetSummary> }) {
  const { quotes } = useLiveMarket();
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
    return out;
  }, [prev, list, quotes, summaries]);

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
