"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CalendarRange } from "lucide-react";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { SECTORS } from "@/lib/assets";
import { deltaClass, formatPct } from "@/lib/format";
import { explainMove } from "@/lib/moveExplain";
import { Card } from "./ui";

const hrefFor = (e: WatchlistEntry) => `/asset/${encodeURIComponent(e.ticker)}?type=${e.asset_type}${e.coingecko_id ? `&cg=${e.coingecko_id}` : ""}`;
const avg = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);

interface Row {
  e: WatchlistEntry;
  ch: number;
  reason: string | null;
}

/** "השבוע שלי": what moved most in the watchlist over the last week, each with a possible reason. */
export function WeekCard({ list, summaries, keyOf }: { list: WatchlistEntry[]; summaries: Record<string, AssetSummary>; keyOf: (e: WatchlistEntry) => string }) {
  const { week } = useLiveMarket();
  const data = useMemo(() => {
    const assets = list.filter((e) => e.asset_type !== "sector");
    const wk = (e: { ticker: string; asset_type: string }) => (e.asset_type === "crypto" ? week[e.ticker] : undefined) ?? summaries[`${e.asset_type}:${e.ticker}`]?.change_7d_pct ?? null;
    const btc = wk({ ticker: "BTC", asset_type: "crypto" });
    const rows: Row[] = [];
    for (const e of assets) {
      const s = summaries[keyOf(e)];
      const ch = wk(e);
      if (!s || ch === null) continue;
      const crypto = e.asset_type === "crypto";
      // The usual weekly move, from the usual daily move.
      const usual = typeof s.vol_daily_pct === "number" ? s.vol_daily_pct * Math.sqrt(crypto ? 7 : 5) : null;
      const sec = crypto ? undefined : SECTORS.find((x) => x.constituents.includes(e.ticker));
      const peers = sec ? sec.constituents.filter((t) => t !== e.ticker).map((t) => wk({ ticker: t, asset_type: "equity" })).filter((v): v is number => v !== null) : [];
      const ex = explainMove({
        type: e.asset_type as "crypto" | "equity",
        change: ch,
        usualPct: usual,
        ref: crypto && e.ticker !== "BTC" ? { label: "ביטקוין", change: btc } : null,
        beta: crypto && s.beta_ref === "BTC" ? (s.beta ?? null) : null,
        sector: sec && peers.length >= 2 ? { name: sec.name_he, avg: avg(peers) } : null,
      });
      rows.push({ e, ch, reason: ex && ex.reasons.some((r) => r.kind !== "size") ? ex.summary : null });
    }
    const sorted = [...rows].sort((a, b) => b.ch - a.ch);
    const up = sorted.filter((r) => r.ch > 0).slice(0, 2);
    const down = sorted.filter((r) => r.ch < 0).reverse().slice(0, 2);
    const coins = rows.filter((r) => r.e.asset_type === "crypto");
    return { up, down, coinsUp: coins.filter((r) => r.ch > 0).length, coins: coins.length, btc };
  }, [list, summaries, keyOf, week]);

  if (!data.up.length && !data.down.length) return null;
  const line = (r: Row) => (
    <li key={keyOf(r.e)}>
      <Link href={hrefFor(r.e)} className="flex items-start justify-between gap-2 rounded-lg bg-card-2 px-2.5 py-2 text-sm leading-snug">
        <span>
          {r.e.name}
          {r.reason ? <span className="block text-xs text-muted">סיבה אפשרית: {r.reason}</span> : null}
        </span>
        <bdi dir="ltr" className={`num shrink-0 font-medium ${deltaClass(r.ch)}`}>{formatPct(r.ch, 1)}</bdi>
      </Link>
    </li>
  );
  return (
    <Card className="mt-3 !p-3">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <CalendarRange className="size-4 text-accent" /> השבוע שלי (7 הימים האחרונים)
      </h2>
      {data.up.length ? (
        <>
          <p className="mb-1 text-xs text-emerald-300">הכי עלו</p>
          <ul className="mb-2 space-y-1.5">{data.up.map(line)}</ul>
        </>
      ) : null}
      {data.down.length ? (
        <>
          <p className="mb-1 text-xs text-rose-300">הכי ירדו</p>
          <ul className="space-y-1.5">{data.down.map(line)}</ul>
        </>
      ) : null}
      {data.coins ? (
        <p className="mt-2 text-xs text-muted">
          קריפטו: {data.coinsUp} מתוך {data.coins} עלו השבוע
          {data.btc !== null ? (
            <>
              {" "}
              · ביטקוין <bdi dir="ltr" className="num">{formatPct(data.btc, 1)}</bdi>
            </>
          ) : null}
          . במניות, שבוע = 5 ימי מסחר.
        </p>
      ) : null}
    </Card>
  );
}
