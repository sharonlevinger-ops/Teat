"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Pencil, Plus, RefreshCw, Search, Sunrise } from "lucide-react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { AddAssetSheet } from "@/components/AddAssetSheet";
import { Header } from "@/components/Header";
import { MorningPulseView } from "@/components/MorningPulseView";
import { QuickCompareModal } from "@/components/QuickCompareModal";
import { SectorCard } from "@/components/SectorCard";
import { SinceLastVisitCard } from "@/components/SinceLastVisitCard";
import { SourceHealthBar } from "@/components/SourceHealthBar";
import { Sheet } from "@/components/ui";
import { WatchlistRow } from "@/components/WatchlistRow";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { useSummaries } from "@/hooks/useSummaries";
import { useWatchlist } from "@/hooks/useWatchlist";
import { SESSION_LABEL_HE } from "@/lib/marketSession";
import { nextSlotLabelHe } from "@/lib/schedule";

export default function WatchlistPage() {
  const { list, add, remove, reset } = useWatchlist();
  const { summaries, loading: summariesLoading, reload, keyOf } = useSummaries(list);
  const { session, refreshNow } = useLiveMarket();
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [pulseOpen, setPulseOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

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

  const crypto = filtered.filter((e) => e.asset_type === "crypto");
  const equities = filtered.filter((e) => e.asset_type === "equity");
  const sectors = filtered.filter((e) => e.asset_type === "sector");

  const refreshAll = async () => {
    setRefreshing(true);
    setRefreshMsg(null);
    try {
      const res = await fetch("/api/refresh", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { message_he?: string };
      if (res.status === 429) setRefreshMsg(body.message_he ?? "רוענן ממש עכשיו.");
      refreshNow();
      await reload(true);
      if (res.ok) setRefreshMsg("הנתונים רועננו.");
    } catch {
      setRefreshMsg("הרענון נכשל. בדקו את החיבור לאינטרנט.");
    } finally {
      setRefreshing(false);
    }
  };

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

  return (
    <main>
      <Header />
      <SourceHealthBar />

      <div className="mt-3 grid grid-cols-3 gap-2">
        <button onClick={() => setPulseOpen(true)} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card text-xs">
          <Sunrise className="size-5 text-amber-300" /> תדריך בוקר
        </button>
        <button onClick={() => setCompareOpen(true)} className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card text-xs">
          <ArrowLeftRight className="size-5 text-accent" /> השוואה מהירה
        </button>
        <button
          onClick={() => void refreshAll()}
          disabled={refreshing}
          className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-2xl border border-line bg-card text-xs disabled:opacity-60"
        >
          <RefreshCw className={`size-5 text-emerald-300 ${refreshing ? "animate-spin" : ""}`} /> רענן נתונים עכשיו
        </button>
      </div>
      <p className="mt-1.5 text-center text-[11px] text-muted">
        {refreshMsg ?? `חדשות, ניתוחים ותרחישים מתעדכנים אוטומטית ב-08:00 וב-17:00. העדכון הבא: ${nextSlotLabelHe()}`}
      </p>

      <SinceLastVisitCard list={list} summaries={summaries} />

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
        <button onClick={() => setAddOpen(true)} aria-label="הוספת נכס" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-accent text-white">
          <Plus className="size-5" />
        </button>
      </div>

      {crypto.length > 0 ? (
        <section className="mt-5">
          <h2 className="mb-2 flex items-center justify-between text-sm font-semibold text-muted">
            <span>קריפטו</span>
            <span className="text-[11px] font-normal">{summariesLoading ? "מחשב ציונים…" : "מחירים חיים"}</span>
          </h2>
          {renderRows(crypto)}
        </section>
      ) : null}

      {equities.length > 0 ? (
        <section className="mt-5">
          <h2 className="mb-2 flex items-center justify-between text-sm font-semibold text-muted">
            <span>מניות</span>
            <span className="text-[11px] font-normal">{SESSION_LABEL_HE[session]}</span>
          </h2>
          {renderRows(equities)}
        </section>
      ) : null}

      {sectors.length > 0 ? (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-semibold text-muted">תחומים</h2>
          {renderRows(sectors)}
        </section>
      ) : null}

      {filtered.length === 0 ? <p className="mt-10 text-center text-sm text-muted">לא נמצאו נכסים. אפשר להוסיף נכס בכפתור +</p> : null}

      <p className="mt-8 text-center text-[11px] leading-relaxed text-muted">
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
