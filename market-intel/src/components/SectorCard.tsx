"use client";

import Link from "next/link";
import { useState } from "react";
import { Atom, ChevronDown, ChevronLeft, Plane, Shield, Trash2, Zap } from "lucide-react";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { getAssetMeta, getSectorMeta } from "@/lib/assets";
import { Delta, ScoreBadge, Sparkline, TickPrice } from "./ui";
import { assetHref } from "./WatchlistRow";

const SECTOR_ICONS: Record<string, typeof Shield> = { QUANTUM: Atom, CYBER: Shield, DEFENSE: Plane, ENERGY: Zap };

export function SectorCard({
  entry,
  summary,
  editing,
  onRemove,
}: {
  entry: WatchlistEntry;
  summary?: AssetSummary;
  editing: boolean;
  onRemove: () => void;
}) {
  const sector = getSectorMeta(entry.ticker);
  const { quotes } = useLiveMarket();
  const [open, setOpen] = useState(false);
  if (!sector) return null;

  const changes = sector.constituents.map((t) => quotes[t]?.change_24h_pct).filter((x): x is number => typeof x === "number");
  const avg = changes.length ? changes.reduce((a, b) => a + b, 0) / changes.length : summary?.change_24h_pct ?? null;
  const Icon = SECTOR_ICONS[sector.id] ?? Shield;

  return (
    <li className="flex items-start gap-2">
      <div className="flex-1 overflow-hidden rounded-2xl border border-line bg-card">
        <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-start">
          {summary?.ok ? <ScoreBadge score={summary.score} /> : <span className="size-9 shrink-0 rounded-full border-2 border-line" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 font-semibold">
              <Icon className="size-4 text-accent" />
              {sector.name_he}
              <span className="text-xs font-normal text-muted">{sector.constituents.length} נכסים</span>
            </div>
            <div className="truncate text-xs text-muted">{summary?.tag_he ?? "תחום"}</div>
          </div>
          <Sparkline values={summary?.sparkline ?? []} />
          <div className="flex min-w-[70px] flex-col items-end">
            <Delta value={avg} className="text-sm" />
            <span className="text-xs text-muted">שינוי ממוצע</span>
          </div>
          <ChevronDown className={`size-4 text-muted transition ${open ? "rotate-180" : ""}`} />
        </button>
        {open ? (
          <div className="border-t border-line">
            <ul className="divide-y divide-line">
              {sector.constituents.map((t) => {
                const q = quotes[t];
                const meta = getAssetMeta(t);
                return (
                  <li key={t}>
                    <Link href={assetHref({ ticker: t, asset_type: "equity" })} className="flex items-center gap-3 px-4 py-2.5 text-sm active:bg-card-2">
                      <span className="num w-12 text-xs text-muted">{t}</span>
                      <span className="flex-1 truncate">{meta?.name_he ?? t}</span>
                      <TickPrice value={q?.price} className="text-sm" />
                      <Delta value={q?.change_24h_pct} className="w-16 text-end text-xs" />
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Link href={assetHref(entry)} className="flex items-center justify-center gap-1 border-t border-line py-2.5 text-sm text-accent">
              ניתוח מלא של התחום <ChevronLeft className="size-4" />
            </Link>
          </div>
        ) : null}
      </div>
      {editing ? (
        <button onClick={onRemove} aria-label={`הסרת ${sector.name_he}`} className="mt-3 rounded-xl bg-rose-500/15 p-3 text-rose-300">
          <Trash2 className="size-4" />
        </button>
      ) : null}
    </li>
  );
}
