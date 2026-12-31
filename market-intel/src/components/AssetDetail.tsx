"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, ChartCandlestick, ChartLine, ChevronRight, RefreshCw, Star } from "lucide-react";
import type { AssetType, HistoryRange, WatchlistEntry } from "@/types/assetIntel";
import { HISTORY_RANGES } from "@/types/assetIntel";
import { useAiSummary } from "@/hooks/useAiSummary";
import { useAssetIntel } from "@/hooks/useAssetIntel";
import { useCompany } from "@/hooks/useCompany";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { useWatchlist } from "@/hooks/useWatchlist";
import { getAssetMeta, getSectorMeta } from "@/lib/assets";
import { companyMetrics } from "@/lib/company/metrics";
import { formatNumber, relativeTimeHe } from "@/lib/format";
import { SESSION_LABEL_HE } from "@/lib/marketSession";
import { evaluateNewsRules } from "@/lib/thresholdAlerts";
import { BenchmarkChart } from "./BenchmarkChart";
import { BtcLinkCard } from "./BtcLinkCard";
import { CatalystsPanel } from "./CatalystsPanel";
import { ChartAlertBar } from "./ChartAlertBar";
import { CompanyPanel, CryptoFlagsCard } from "./CompanyPanel";
import { DealCard } from "./DealCard";
import { DebateCard } from "./DebateCard";
import { DecisionJournalPanel } from "./DecisionJournalPanel";
import { HypeFilterCalculator } from "./HypeFilterCalculator";
import { KeyStatsPanel } from "./KeyStatsPanel";
import { MoveExplainCard } from "./MoveExplainCard";
import { NewsPanel } from "./NewsPanel";
import { OnDemandTools } from "./OnDemandTools";
import { PortfolioNotesPanel } from "./PortfolioNotesPanel";
import { PriceChart, type ChartMode } from "./PriceChart";
import { QuickCompareModal } from "./QuickCompareModal";
import { ScenariosPanel } from "./ScenariosPanel";
import { SourceHealthBar } from "./SourceHealthBar";
import { TechnicalsPanel } from "./TechnicalsPanel";
import { Term } from "./Term";
import { ThresholdAlertsPanel } from "./ThresholdAlertsPanel";
import { Card, Delta, OriginNote, Segmented, Skeleton, TickPrice } from "./ui";
import { WorldImpactCard } from "./WorldNews";
import { YoutubePanel } from "./YoutubePanel";

const RANGE_LABEL: Record<HistoryRange, string> = { "6M": "חצי שנה", "1Y": "שנה", "3Y": "3 שנים", "5Y": "5 שנים" };
const RANGE_SHORT: Record<HistoryRange, string> = { "6M": "6ח׳", "1Y": "1ש׳", "3Y": "3ש׳", "5Y": "5ש׳" };

export function AssetDetail({ ticker, type, cg: cgParam }: { ticker: string; type: AssetType; cg?: string }) {
  const { list, add, remove } = useWatchlist();
  // A coin the user added has no built-in id. Short links (alerts, attention card, portfolio) find it in the watchlist.
  const cg = cgParam ?? (getAssetMeta(ticker) ? undefined : list.find((e) => e.ticker === ticker && e.asset_type === type)?.coingecko_id ?? undefined);
  const { data, loading, refreshing, error, refresh } = useAssetIntel(ticker, type, cg);
  const ai = useAiSummary(ticker, type, cg);
  const company = useCompany(type === "equity" ? ticker : null);
  const { quotes, session, setExtraEntries, reportHealth } = useLiveMarket();
  const [range, setRange] = useState<HistoryRange>("1Y");
  const [mode, setMode] = useState<ChartMode>("line");
  const [compareOpen, setCompareOpen] = useState(false);

  const meta = getAssetMeta(ticker);
  const sector = type === "sector" ? getSectorMeta(ticker) : undefined;
  const displayName = sector?.name_he ?? meta?.name_he ?? list.find((e) => e.ticker === ticker)?.name ?? ticker;
  const selfEntry: WatchlistEntry = useMemo(
    () => ({ ticker, asset_type: type, name: displayName, coingecko_id: cg, added_at: Date.now() }),
    [ticker, type, displayName, cg],
  );
  const inWatchlist = list.some((e) => e.ticker === ticker && e.asset_type === type);

  // Stream this asset even if it is not on the watchlist.
  useEffect(() => {
    setExtraEntries([selfEntry]);
    return () => setExtraEntries([]);
  }, [selfEntry, setExtraEntries]);

  useEffect(() => {
    if (!data) return;
    const newest = [...data.daily_news.headlines].sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))[0];
    evaluateNewsRules(data.ticker, newest ?? null);
    const n = data.data_sources.news;
    if (n !== "unavailable") reportHealth("news_and_youtube", n === "live" ? "live" : "cached", n === "demo" ? "מצב הדגמה." : undefined);
    else reportHealth("news_and_youtube", "stale", "החדשות לא זמינות כרגע.");
  }, [data, reportHealth]);

  const live = type !== "sector" ? quotes[ticker] : undefined;
  const sectorAvg = useMemo(() => {
    if (!sector) return null;
    const ch = sector.constituents.map((t) => quotes[t]?.change_24h_pct).filter((x): x is number => typeof x === "number");
    return ch.length ? ch.reduce((a, b) => a + b, 0) / ch.length : null;
  }, [sector, quotes]);
  const livePrice = live?.price ?? null;
  const price = livePrice ?? data?.valuation.current_price ?? null;
  const change = type === "sector" ? (sectorAvg ?? data?.valuation.change_24h_pct ?? null) : (live?.change_24h_pct ?? data?.valuation.change_24h_pct ?? null);

  const compareList = inWatchlist ? list : [selfEntry, ...list];
  const candles = data?.history[range] ?? [];
  const benchAsset = useMemo(() => candles.map((c) => ({ timestamp: c.timestamp, close: c.close })), [candles]);
  const benchSeries = data?.benchmark?.history[range] ?? [];

  return (
    <main className="pt-3">
      <div className="mb-2 flex items-center justify-between">
        <Link href="/" className="flex min-h-11 items-center gap-1 text-sm text-muted">
          <ChevronRight className="size-5" /> לרשימה
        </Link>
        <div className="flex items-center gap-1">
          <button onClick={() => setCompareOpen(true)} aria-label="השוואה מהירה" className="rounded-full p-2.5 text-muted">
            <ArrowLeftRight className="size-5" />
          </button>
          <button
            onClick={() => (inWatchlist ? remove(ticker, type) : add({ ticker, asset_type: type, name: displayName, coingecko_id: cg }))}
            aria-label={inWatchlist ? "הסרה מהרשימה" : "הוספה לרשימה"}
            className="rounded-full p-2.5"
          >
            <Star className={`size-5 ${inWatchlist ? "fill-amber-300 text-amber-300" : "text-muted"}`} />
          </button>
          <button onClick={() => void refresh()} disabled={refreshing} aria-label="רענן נתונים עכשיו" className="rounded-full p-2.5 text-muted disabled:opacity-50">
            <RefreshCw className={`size-5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="mb-3">
        <div className="flex items-baseline gap-2">
          <h1 className="text-2xl font-bold">{displayName}</h1>
          <span className="num text-sm text-muted">{ticker}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          {type === "sector" ? (
            <span className="num text-3xl font-bold">{price !== null ? `${formatNumber(price, 1)} נק'` : "—"}</span>
          ) : (
            <TickPrice value={price} className="text-3xl font-bold" />
          )}
          <Delta value={change} className="text-lg" />
          <span className="text-xs text-muted">{type === "sector" ? "שינוי ממוצע היום" : "ב-24 שעות"}</span>
        </div>
        {type !== "crypto" ? <p className="mt-1 text-xs text-muted">{SESSION_LABEL_HE[session]}</p> : null}
        {live?.is_stale ? (
          <p className="text-xs text-amber-200" role="status">
            מחיר שמור מ{relativeTimeHe(live.updated_at)}: אין חיבור למקורות המניות כרגע.
          </p>
        ) : null}
        {live?.extended_price && (live.session === "PRE" || live.session === "POST") ? (
          <p className="text-xs text-muted">
            {live.session === "PRE" ? "מסחר מוקדם" : "מסחר מאוחר"}: <TickPrice value={live.extended_price} /> <Delta value={live.extended_change_pct} />
          </p>
        ) : null}
        {type === "sector" ? <p className="mt-1 text-xs text-muted">מדד שווה-משקל שבנינו מהמרכיבים, החל מ-100 נקודות.</p> : null}
      </div>

      <SourceHealthBar />

      {loading && !data ? (
        <div className="mt-3 space-y-3">
          <Skeleton className="h-80" />
          <Skeleton className="h-48" />
          <Skeleton className="h-64" />
        </div>
      ) : error && !data ? (
        <Card className="mt-3">
          <p className="text-sm text-rose-300">{error}</p>
          <button onClick={() => void refresh()} className="mt-2 text-sm text-accent">
            נסו שוב
          </button>
        </Card>
      ) : data ? (
        <div className="mt-3 space-y-3">
          {data.is_demo ? (
            <p className="rounded-xl bg-fuchsia-500/10 p-2 text-center text-xs text-fuchsia-200">מצב הדגמה: כל הנתונים במסך הזה סינתטיים.</p>
          ) : null}

          <Card className="!p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <Segmented ariaLabel="טווח זמן" value={range} onChange={setRange} options={HISTORY_RANGES.map((r) => ({ value: r, label: <span aria-label={RANGE_LABEL[r]}>{RANGE_SHORT[r]}</span> }))} />
              <Segmented
                ariaLabel="סוג גרף"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "line", label: <ChartLine className="size-4" aria-label="קו" /> },
                  { value: "candle", label: <ChartCandlestick className="size-4" aria-label="נרות" /> },
                ]}
              />
            </div>
            {candles.length ? (
              <PriceChart
                candles={candles}
                mode={mode}
                support={data.technicals.support_levels}
                resistance={data.technicals.resistance_levels}
                livePrice={range === "6M" || range === "1Y" ? livePrice : null}
              />
            ) : (
              <p className="py-16 text-center text-sm text-muted">אין נתוני היסטוריה לטווח הזה.</p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1">
                <span className="h-0 w-4 border-t border-dashed border-emerald-400" /> <Term id="floor">רצפה</Term>: אזור שבו קונים נכנסו בעבר
              </span>
              <span className="flex items-center gap-1">
                <span className="h-0 w-4 border-t border-dashed border-rose-400" /> <Term id="ceiling">תקרה</Term>: אזור שבו מוכרים נכנסו בעבר
              </span>
            </div>
            <ChartAlertBar data={data} price={price} />
            {mode === "candle" ? <p className="mt-1 text-xs text-muted">כל נר הוא {range === "3Y" || range === "5Y" ? "שבוע" : "יום"}. ירוק: נסגר גבוה ממה שנפתח. אדום: נסגר נמוך ממה שנפתח.</p> : null}
            {data.history_note_he ? <p className="mt-1 text-xs text-amber-200/80">{data.history_note_he}</p> : null}
          </Card>

          {data.deal ? <DealCard deal={data.deal} name={displayName} /> : null}
          <MoveExplainCard data={data} change={change} name={displayName} />
          <WorldImpactCard data={data} />

          {data.benchmark && benchSeries.length > 1 && benchAsset.length > 1 ? (
            <Card className="!p-3">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-sm font-semibold">השוואה מול {data.benchmark.label_he}</h2>
                <span className="text-xs text-muted">{RANGE_LABEL[range]}</span>
              </div>
              <BenchmarkChart asset={benchAsset} benchmark={benchSeries} />
              <div className="mt-1 flex gap-4 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <span className="h-0.5 w-4 bg-[#5b8cff]" /> {displayName}
                </span>
                <span className="flex items-center gap-1">
                  <span className="h-0 w-4 border-t-2 border-dashed border-[#f5b942]" /> {data.benchmark.label_he}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted">כמה אחוזים כל אחד עלה או ירד מתחילת התקופה. ככה רואים אם הנכס עשה יותר טוב מהשוק.</p>
            </Card>
          ) : null}

          {type !== "crypto" && data.btc_link ? <BtcLinkCard link={data.btc_link} /> : null}

          <TechnicalsPanel data={data} />
          {type === "equity" ? <CompanyPanel data={data} company={company.data} loading={company.loading} error={company.error} onRetry={company.retry} /> : null}
          {type === "crypto" ? <CryptoFlagsCard data={data} /> : null}
          {type !== "sector" ? <OnDemandTools data={data} company={company.data} price={price} name={displayName} /> : null}
          <ScenariosPanel data={data} />
          <NewsPanel data={data} ai={ai} />
          <YoutubePanel data={data} ai={ai} />
          <CatalystsPanel data={data} />
          {type !== "sector" ? <HypeFilterCalculator data={data} livePrice={livePrice} /> : null}
          <ThresholdAlertsPanel data={data} livePrice={livePrice} />
          <DebateCard data={data} company={company.data} />
          <DecisionJournalPanel data={data} livePrice={price} />
          <PortfolioNotesPanel data={data} livePrice={livePrice} coingeckoId={cg ?? meta?.coingecko_id ?? undefined} />
          <KeyStatsPanel data={data} operatingMargin={companyMetrics(company.data?.financials)?.operating_margin ?? null} />

          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <OriginNote label={`ניתוח עודכן ${relativeTimeHe(data.last_updated)}`} />
            <OriginNote label={`היסטוריה: ${data.data_sources.history}`} />
          </div>
          <p className="text-center text-xs leading-relaxed text-muted">
            הנתונים העובדתיים (מחירים, היסטוריה, חדשות) מוצגים בנפרד מהפרשנות (ניתוח, ציון, תרחישים). הפרשנות היא הערכה אוטומטית ולא המלצת השקעה.
          </p>
        </div>
      ) : null}

      <QuickCompareModal open={compareOpen} onClose={() => setCompareOpen(false)} list={compareList} initialA={`${type}:${ticker}`} />
    </main>
  );
}
