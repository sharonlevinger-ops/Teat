"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Pencil, Plus, Search, Sunrise } from "lucide-react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { AddAssetSheet } from "@/components/AddAssetSheet";
import { AttentionCard } from "@/components/AttentionCard";
import { CollapsibleSection } from "@/components/CollapsibleSection";
import { Header } from "@/components/Header";
import { MarketMoodBar } from "@/components/MarketMoodBar";
import { MorningPulseView } from "@/components/MorningPulseView";
import { PushLostBanner } from "@/components/PushLostBanner";
import { EveningTrialBanner } from "@/components/EveningTrialBanner";
import { TopCoinsCard } from "@/components/TopCoins";
import { WeekCard } from "@/components/WeekCard";
import { WorldCard } from "@/components/WorldNews";
import { QuickCompareModal } from "@/components/QuickCompareModal";
import { SectorCard } from "@/components/SectorCard";
import { SectorCompareCard } from "@/components/SectorCompareCard";
import { SinceLastVisitCard } from "@/components/SinceLastVisitCard";
import { SourceHealthBar } from "@/components/SourceHealthBar";
import { Segmented, Sheet } from "@/components/ui";
import { WatchlistRow } from "@/components/WatchlistRow";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { useSummaries } from "@/hooks/useSummaries";
import { useWatchlist } from "@/hooks/useWatchlist";
import { getSectorMeta } from "@/lib/assets";
import { SESSION_LABEL_HE } from "@/lib/marketSession";
import { useStoredState } from "@/lib/storage";
import { nextSlotLabelHe } from "@/lib/schedule";

type SortMode = "mine" | "movers";
/** Device-only: how the home lists are ordered. */
const SORT_KEY = "mi.home.sort.v1";

export default function WatchlistPage() {
  const { list, add, remove, reset } = useWatchlist();
  const { summaries, loading: summariesLoading, keyOf } = useSummaries(list);
  const { session, quotes } = useLiveMarket();
  const [sortMode, setSortMode] = useStoredState<SortMode>(SORT_KEY, "mine");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  // Opened from the morning-brief push notification (/?pulse=1).
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("pulse") === "1") {
      setPulseOpen(true);
      window.history.replaceState(null, "", "/");
    }
  }, []);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((e) => e.ticker.toLowerCase().includes(q) || e.name.toLowerCase().includes(q));
  }, [list, filter]);

  const searching = filter.trim().length > 0;
  // "הכי זז היום": biggest move today first (up or down), using live prices; sectors by their average.
  const moveOf = (e: WatchlistEntry): number | null => {
    if (e.asset_type !== "sector") return quotes[e.ticker]?.change_24h_pct ?? summaries[keyOf(e)]?.change_24h_pct ?? null;
    const ch = (getSectorMeta(e.ticker)?.constituents ?? []).map((t) => quotes[t]?.change_24h_pct).filter((x): x is number => typeof x === "number");
    return ch.length ? ch.reduce((a, b) => a + b, 0) / ch.length : summaries[keyOf(e)]?.change_24h_pct ?? null;
  };
  const ordered = (items: WatchlistEntry[]) =>
    sortMode === "movers" ? [...items].sort((a, b) => Math.abs(moveOf(b) ?? 0) - Math.abs(moveOf(a) ?? 0)) : items;
  const crypto = ordered(filtered.filter((e) => e.asset_type === "crypto"));
  const equities = ordered(filtered.filter((e) => e.asset_type === "equity"));
  const sectors = ordered(filtered.filter((e) => e.asset_type === "sector"));
  // While the US market is open, stocks and sectors come first; otherwise (evenings, weekends) crypto does.
  const stocksFirst = session === "REGULAR";

  const renderRows = (items: WatchlistEntry[]) => (
    <ul className="space-y-2">
      {items.map((e) =>
        e.asset_type === "sector" ? (
          <SectorCard key={keyOf(e)} entry={e} summary={summaries[keyOf(e)]} editing={editing} onRemove={() => remove(e.ticker, e.asset_type)} />
        ) : (
          <WatchlistRow key={keyOf(e)} entry={e} summary={summaries[keyOf(e)]} editing={editing} onRemove={() => remove(e.ticker, e.asset_type)} />
        ),
      )}
    </ul>
  );

  const cryptoSection =
    crypto.length > 0 ? (
      <CollapsibleSection id="crypto" title="קריפטו" count={crypto.length} forceOpen={searching} aside={summariesLoading ? "מחשב ציונים…" : "מחירים חיים"}>
        {renderRows(crypto)}
      </CollapsibleSection>
    ) : null;

  return (
    <main>
      <Header />
      <SourceHealthBar />
      <PushLostBanner />
      <EveningTrialBanner />
      <MarketMoodBar list={list} />
      <WorldCard />
      <TopCoinsCard />
      <AttentionCard list={list} summaries={summaries} />

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={() => setPulseOpen(true)} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card text-xs">
          <Sunrise className="size-5 text-amber-300" /> תדריך בוקר
        </button>
        <button onClick={() => setCompareOpen(true)} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card text-xs">
          <ArrowLeftRight className="size-5 text-accent" /> השוואה מהירה
        </button>
      </div>
      <p className="mt-1.5 text-center text-xs text-muted">
        חדשות, ניתוחים ותרחישים מתעדכנים אוטומטית ב-08:00 וב-17:00. העדכון הבא: {nextSlotLabelHe()}
      </p>

      <SinceLastVisitCard list={list} summaries={summaries} />
      <WeekCard list={list} summaries={summaries} keyOf={keyOf} />

      <div className="mt-3 flex items-center gap-2">
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-line bg-card px-3">
          <Search className="size-4 text-muted" />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="חיפוש ברשימה" className="w-full bg-transparent text-sm outline-none" />
        </label>
        <button
          onClick={() => setEditing((v) => !v)}
          aria-pressed={editing}
          aria-label="עריכת הרשימה"
          className={`flex min-h-11 min-w-11 items-center justify-center rounded-xl border ${editing ? "border-accent bg-accent/20 text-accent" : "border-line bg-card text-muted"}`}
        >
          <Pencil className="size-4" />
        </button>
        <button onClick={() => setAddOpen(true)} aria-label="הוספת נכס" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-accent-strong text-white">
          <Plus className="size-5" />
        </button>
      </div>

      {filtered.length > 0 ? (
        <div className="mt-3 flex items-center justify-between text-xs text-muted">
          <span>{stocksFirst ? "השוק בארה\"ב פתוח: מניות קודם" : "השוק בארה\"ב סגור: קריפטו קודם"}</span>
          <Segmented
            ariaLabel="סדר הרשימה"
            value={sortMode}
            onChange={setSortMode}
            options={[
              { value: "mine", label: "הסדר שלי" },
              { value: "movers", label: "הכי זז היום" },
            ]}
          />
        </div>
      ) : null}

      {stocksFirst ? null : cryptoSection}
      {equities.length > 0 ? (
        <CollapsibleSection id="equities" title="מניות" count={equities.length} forceOpen={searching} aside={SESSION_LABEL_HE[session]}>
          {renderRows(equities)}
        </CollapsibleSection>
      ) : null}
      {sectors.length > 0 ? (
        <CollapsibleSection id="sectors" title="תחומים" count={sectors.length} forceOpen={searching}>
          {searching ? null : <SectorCompareCard sectors={sectors} summaries={summaries} keyOf={keyOf} />}
          {renderRows(sectors)}
        </CollapsibleSection>
      ) : null}
      {stocksFirst ? cryptoSection : null}

      {filtered.length === 0 ? <p className="mt-10 text-center text-sm text-muted">לא נמצאו נכסים. אפשר להוסיף נכס בכפתור +</p> : null}

      <p className="mt-8 text-center text-xs leading-relaxed text-muted">
        העיגול בצד ימין הוא ציון המומנטום (1–100): ירוק חזק, צהוב בינוני, אדום חלש. המידע באפליקציה הוא לצורכי מעקב ולמידה בלבד, ולא המלצת השקעה.
      </p>

      <AddAssetSheet open={addOpen} onClose={() => setAddOpen(false)} list={list} onAdd={add} onReset={reset} />
      <Sheet open={pulseOpen} onClose={() => setPulseOpen(false)} title="תדריך הבוקר">
        {pulseOpen ? <MorningPulseView /> : null}
      </Sheet>
      <QuickCompareModal open={compareOpen} onClose={() => setCompareOpen(false)} list={list} />
    </main>
  );
}
