"use client";

import Link from "next/link";
import { Trash2 } from "lucide-react";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { useLiveQuote } from "@/hooks/useLiveMarket";
import { getAssetMeta } from "@/lib/assets";
import { relativeTimeHe } from "@/lib/format";
import { sinceLabelHe, useTracking } from "@/lib/tracking";
import { useMoveExplain } from "@/hooks/useMoveExplain";
import { Delta, ScoreBadge, Sparkline, TickPrice } from "./ui";

export function assetHref(e: Pick<WatchlistEntry, "ticker" | "asset_type" | "coingecko_id">): string {
  const p = new URLSearchParams({ type: e.asset_type });
  if (e.coingecko_id) p.set("cg", e.coingecko_id);
  return `/asset/${encodeURIComponent(e.ticker)}?${p.toString()}`;
}

export function WatchlistRow({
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
  const live = useLiveQuote(entry.ticker);
  const meta = getAssetMeta(entry.ticker);
  const price = live?.price ?? summary?.last_close ?? null;
  const change = live?.change_24h_pct ?? summary?.change_24h_pct ?? null;
  const base = useTracking(entry.ticker, entry.asset_type);
  const sincePct = base && price !== null ? ((price - base.price) / base.price) * 100 : null;
  const ex = useMoveExplain({
    ticker: entry.ticker,
    type: entry.asset_type,
    change: live?.is_stale ? null : change,
    usualPct: summary?.vol_daily_pct ?? null,
    beta: summary?.beta ?? null,
  });
  const showExtended = live?.extended_price !== null && live?.extended_price !== undefined && (live.session === "PRE" || live.session === "POST");

  return (
    <li className="flex items-center gap-2">
      <Link href={assetHref(entry)} className="flex min-h-16 flex-1 items-center gap-3 rounded-2xl border border-line bg-card px-3 py-2.5 active:bg-card-2">
        {summary?.ok ? <ScoreBadge score={summary.score} /> : <span className="size-9 shrink-0 rounded-full border-2 border-line" />}
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate font-semibold">{entry.name}</span>
            <span className="num text-xs text-muted">{entry.ticker}</span>
          </div>
          <div className="truncate text-xs text-muted">{summary?.tag_he ?? meta?.tag_he ?? "טוען…"}</div>
          {ex?.unusual ? <div className="truncate text-[11px] text-amber-200">למה? {ex.summary}</div> : null}
          {/* From the day after the first price: on day one the change is always about 0. */}
          {base && sincePct !== null && Date.now() - base.at >= 86400_000 ? (
            <div className="truncate text-[11px] text-muted">
              מאז שעוקב ({sinceLabelHe(base.at)}): <Delta value={sincePct} />
            </div>
          ) : null}
        </div>
        <Sparkline values={summary?.sparkline ?? []} />
        <div className="flex min-w-[88px] flex-col items-end">
          <TickPrice value={price} className="text-sm font-semibold" />
          <Delta value={change} className="text-xs" />
          {live?.is_stale ? <span className="text-[11px] text-amber-200">שמור, {relativeTimeHe(live.updated_at)}</span> : null}
          {showExtended ? (
            <span className="text-xs text-muted">
              {live?.session === "PRE" ? "לפני פתיחה" : "אחרי סגירה"} <Delta value={live?.extended_change_pct} />
            </span>
          ) : null}
        </div>
      </Link>
      {editing ? (
        <button onClick={onRemove} aria-label={`הסרת ${entry.name}`} className="rounded-xl bg-rose-500/15 p-3 text-rose-300">
          <Trash2 className="size-4" />
        </button>
      ) : null}
    </li>
  );
}
