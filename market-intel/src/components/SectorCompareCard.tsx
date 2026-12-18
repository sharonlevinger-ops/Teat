"use client";

import Link from "next/link";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { getSectorMeta } from "@/lib/assets";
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
      const changes = meta.constituents.map((t) => quotes[t]?.change_24h_pct).filter((x): x is number => typeof x === "number");
      const today = changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : s?.change_24h_pct ?? null;
      return { entry: e, name: meta.name_he, today, week: s?.change_7d_pct ?? null };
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
              <span className="flex-1 truncate">{r.name}</span>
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
