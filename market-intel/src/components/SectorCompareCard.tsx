"use client";

import Link from "next/link";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { getAssetMeta, getSectorMeta } from "@/lib/assets";
import { breadth } from "@/lib/breadth";
import { formatPct } from "@/lib/format";
import { Delta } from "./ui";
import { assetHref } from "./WatchlistRow";

/** Side-by-side view of the watched sectors: today's average move (live) and the last week, strongest first. */
export function SectorCompareCard({
  sectors,
  summaries,
  keyOf,
}: {
  sectors: WatchlistEntry[];
  summaries: Record<string, AssetSummary | undefined>;
  keyOf: (e: WatchlistEntry) => string;
}) {
  const { quotes } = useLiveMarket();
  if (sectors.length < 2) return null;

  const rows = sectors
    .map((e) => {
      const meta = getSectorMeta(e.ticker);
      if (!meta) return null;
      const s = summaries[keyOf(e)];
      const b = breadth(meta.constituents.map((t) => ({ ticker: t, change: quotes[t]?.change_24h_pct })));
      const today = b?.avg ?? s?.change_24h_pct ?? null;
      return { entry: e, name: meta.name_he, today, b, week: s?.change_7d_pct ?? null };
    })
    .filter((r): r is NonNullable<typeof r> => r !== null)
    .sort((a, b) => (b.today ?? -Infinity) - (a.today ?? -Infinity));

  return (
    <div className="mb-2 rounded-2xl border border-line bg-card px-3 py-2">
      <div className="flex items-center text-xs text-muted">
        <span className="flex-1">השוואת תחומים</span>
        <span className="w-16 text-end">היום</span>
        <span className="w-16 text-end">שבוע</span>
      </div>
      <ul className="mt-1 divide-y divide-line">
        {rows.map((r) => (
          <li key={r.entry.ticker}>
            <Link href={assetHref(r.entry)} className="flex min-h-10 items-center text-sm active:bg-card-2">
              <span className="min-w-0 flex-1 py-1">
                <span className="block truncate">{r.name}</span>
                {r.b ? (
                  <span className={`block text-[11px] leading-tight ${r.b.driver ? "text-amber-200/90" : "text-muted"}`}>
                    {r.b.driver
                      ? `בעיקר ${getAssetMeta(r.b.driver.ticker)?.name_he ?? r.b.driver.ticker}. בלעדיה \u2066${formatPct(r.b.driver.rest, 1)}\u2069, ו-${r.b.up} מתוך ${r.b.n} עלו`
                      : `${r.b.up} מתוך ${r.b.n} עלו`}
                  </span>
                ) : null}
              </span>
              <Delta value={r.today} className="w-16 text-end text-xs" />
              <Delta value={r.week} className="w-16 text-end text-xs" />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[11px] text-muted">ממוצע של המניות בכל תחום, מהחזק לחלש לפי היום.</p>
    </div>
  );
}
