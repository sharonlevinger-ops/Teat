"use client";

import Link from "next/link";
import { Briefcase } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { deltaClass, formatPct, formatPrice } from "@/lib/format";
import { usePositions, type Position } from "@/lib/portfolio";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { Card, SectionTitle } from "./ui";

interface Note {
  text: string;
  planned_entry: number | null;
  planned_exit: number | null;
  updated_at: number;
}

const EMPTY_NOTES: Record<string, Note> = {};

const numOrNull = (s: string): number | null => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

/** This asset's line in "התיק שלי" (shared store with /portfolio) + personal entry/exit note. */
export function PortfolioNotesPanel({ data, livePrice, coingeckoId }: { data: AssetIntelPayload; livePrice: number | null; coingeckoId?: string }) {
  const [positions, setPositions] = usePositions();
  const [notes, setNotes] = useStoredState<Record<string, Note>>(STORAGE_KEYS.notes, EMPTY_NOTES);
  const key = `${data.asset_type}:${data.ticker}`;
  const pos = positions[key] ?? { units: 0, avg_cost: 0 };
  const note = notes[key] ?? { text: "", planned_entry: null, planned_exit: null, updated_at: 0 };
  const price = livePrice ?? data.valuation.current_price;
  const isSector = data.asset_type === "sector";

  const value = price !== null ? pos.units * price : null;
  const cost = pos.units * pos.avg_cost;
  const pnl = value !== null && cost > 0 ? value - cost : null;
  const pnlPct = pnl !== null && cost > 0 ? (pnl / cost) * 100 : null;

  const setPos = (patch: Partial<Position>) =>
    setPositions((p) => ({
      ...p,
      [key]: { ...pos, ...patch, name: data.profile.name_he ?? data.profile.name, coingecko_id: coingeckoId ?? pos.coingecko_id, opened_at: pos.opened_at ?? Date.now() },
    }));
  const setNote = (patch: Partial<Note>) => setNotes((n) => ({ ...n, [key]: { ...note, ...patch, updated_at: Date.now() } }));

  return (
    <Card>
      <SectionTitle icon={<Briefcase className="size-4 text-accent" />} hint={<Link href="/portfolio" className="text-accent">לכל התיק</Link>}>
        התיק שלי והערות
      </SectionTitle>
      {!isSector ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              כמות יחידות
              <input
                type="number"
                inputMode="decimal"
                value={pos.units || ""}
                onChange={(e) => setPos({ units: Number(e.target.value) || 0 })}
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-sm text-slate-100"
              />
            </label>
            <label className="text-xs text-muted">
              מחיר קנייה ממוצע ($)
              <input
                type="number"
                inputMode="decimal"
                value={pos.avg_cost || ""}
                onChange={(e) => setPos({ avg_cost: Number(e.target.value) || 0 })}
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-sm text-slate-100"
              />
            </label>
          </div>
          {pos.units > 0 ? (
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-card-2 p-3 text-sm">
              <div>
                <div className="text-[11px] text-muted">שווי עכשיו</div>
                <div className="num font-semibold">{formatPrice(value)}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted">רווח / הפסד</div>
                <div className={`num font-semibold ${deltaClass(pnl)}`}>
                  {pnl === null ? "—" : `${pnl >= 0 ? "+" : "-"}${formatPrice(Math.abs(pnl))}`} <span className="text-xs">({formatPct(pnlPct, 1)})</span>
                </div>
              </div>
            </div>
          ) : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-xs text-muted">
              מחיר כניסה מתוכנן
              <input
                type="number"
                inputMode="decimal"
                value={note.planned_entry ?? ""}
                onChange={(e) => setNote({ planned_entry: numOrNull(e.target.value) })}
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-sm text-slate-100"
              />
            </label>
            <label className="text-xs text-muted">
              מחיר יציאה מתוכנן
              <input
                type="number"
                inputMode="decimal"
                value={note.planned_exit ?? ""}
                onChange={(e) => setNote({ planned_exit: numOrNull(e.target.value) })}
                className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-sm text-slate-100"
              />
            </label>
          </div>
        </>
      ) : null}
      <label className="mt-3 block text-xs text-muted">
        הערה אישית
        <textarea
          value={note.text}
          onChange={(e) => setNote({ text: e.target.value })}
          rows={3}
          placeholder="למה אני עוקב אחרי זה? מתי הייתי נכנס או יוצא?"
          className="mt-1 w-full rounded-xl border border-line bg-card-2 p-3 text-sm text-slate-100"
        />
      </label>
    </Card>
  );
}
