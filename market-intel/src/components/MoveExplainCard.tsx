"use client";

import { CalendarDays, Globe2, Layers, Newspaper, Ruler, Sparkles, Thermometer, UserRound } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { headlineTopicsHe } from "@/lib/headlineHe";
import { earningsSymbolsFor, useEarnings } from "@/hooks/useEarnings";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { useMoveExplain } from "@/hooks/useMoveExplain";
import { useMoveReasons } from "@/hooks/useMoveReasons";
import { useWatchlist } from "@/hooks/useWatchlist";
import { dailyVolPct } from "@/lib/alertRules";
import { getAssetMeta, getSectorMeta } from "@/lib/assets";
import { formatPct, relativeTimeHe } from "@/lib/format";
import { behaviorLineHe, type ReasonKind } from "@/lib/moveExplain";
import { usePositions } from "@/lib/portfolio";
import { Card } from "./ui";
import { Term } from "./Term";
import type { GlossaryId } from "@/lib/glossary";

const ICON: Record<ReasonKind, React.ReactNode> = {
  earnings: <CalendarDays className="size-4 shrink-0 text-sky-300" />,
  market: <Globe2 className="size-4 shrink-0 text-accent" />,
  sector: <Layers className="size-4 shrink-0 text-accent" />,
  own: <UserRound className="size-4 shrink-0 text-amber-300" />,
  event: <Sparkles className="size-4 shrink-0 text-amber-300" />,
  mood: <Thermometer className="size-4 shrink-0 text-muted" />,
  size: <Ruler className="size-4 shrink-0 text-muted" />,
};

/** "למה זה זז היום?" on the asset page: possible reasons, the newest headline, and how the asset usually behaves. */
const TERM: Record<ReasonKind, GlossaryId> = {
  earnings: "earnings",
  market: "market_move",
  own: "own_move",
  sector: "sector_move",
  event: "macro",
  mood: "fear_greed",
  size: "unusual",
};

export function MoveExplainCard({ data, change, name }: { data: AssetIntelPayload; change: number | null; name: string }) {
  const type = data.asset_type;
  const { list } = useWatchlist();
  const [positions] = usePositions();
  const { quotes } = useLiveMarket();
  const { items } = useEarnings(type === "equity" ? earningsSymbolsFor(list, positions) : []);
  const usualPct = dailyVolPct(data.technicals.volatility_annual_pct, type === "crypto" ? "crypto" : "equity");
  const beta = data.behavior?.beta ?? null;
  const ex = useMoveExplain({
    ticker: data.ticker,
    type,
    change,
    usualPct,
    beta,
    earnings: items.find((e) => e.ticker === data.ticker) ?? null,
  });
  const reasons = useMoveReasons(type === "sector" || !ex ? [] : [{ ticker: data.ticker, type }]);
  const headline = reasons[data.ticker];

  // Sector page: which stock moved most today.
  const sector = type === "sector" ? getSectorMeta(data.ticker) : undefined;
  const topMover = sector
    ? sector.constituents
        .map((t) => ({ t, ch: quotes[t]?.change_24h_pct }))
        .filter((x): x is { t: string; ch: number } => typeof x.ch === "number")
        .sort((a, b) => Math.abs(b.ch) - Math.abs(a.ch))[0]
    : undefined;

  return (
    <Card className="!p-3">
      <h2 className="mb-1 text-sm font-semibold">למה זה זז היום?</h2>
      {ex ? (
        <>
          <p className="text-base font-semibold">{ex.summary}</p>
          <ul className="mt-2 space-y-1.5">
            {ex.reasons.map((r) => (
              <li key={r.kind} className="flex items-start gap-2 text-sm leading-snug">
                {ICON[r.kind]}
                <span>
                  {r.text} <Term id={TERM[r.kind]}>מה זה?</Term>
                </span>
              </li>
            ))}
            {topMover ? (
              <li className="flex items-start gap-2 text-sm leading-snug">
                {ICON.sector}
                <span>
                  הכי זזה בתחום היום: {getAssetMeta(topMover.t)?.name_he ?? topMover.t} {formatPct(topMover.ch, 1)}.
                </span>
              </li>
            ) : null}
            {headline ? (
              <li className="flex items-start gap-2 text-sm leading-snug">
                <Newspaper className="size-4 shrink-0 text-muted" />
                <span>
                  כותרת שאולי קשורה ({headline.source}
                  {headline.published_at ? `, ${relativeTimeHe(Date.parse(headline.published_at))}` : ""}): <span dir="auto">{headline.title}</span>
                  {headlineTopicsHe(headline.title).length ? <span className="block text-xs text-muted">נושא: {headlineTopicsHe(headline.title).join(", ")}</span> : null}
                </span>
              </li>
            ) : null}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted">{change === null ? "מחכה למחיר עדכני…" : "היום כמעט אין תנועה, אז אין מה להסביר."}</p>
      )}
      {data.behavior ? (
        <p className="mt-2 rounded-lg bg-card-2 px-2.5 py-2 text-xs leading-relaxed text-muted">
          <span className="font-medium text-white/80"><Term id="beta">איך הנכס מתנהג</Term>: </span>
          {behaviorLineHe(name, data.behavior.ref_label_he, data.behavior.beta, data.behavior.correlation, usualPct)}
        </p>
      ) : null}
      <p className="mt-1.5 text-[11px] text-muted">אלה סיבות אפשריות לפי הנתונים, לא ודאות.</p>
    </Card>
  );
}
