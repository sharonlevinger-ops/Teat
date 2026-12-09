"use client";

import { useState } from "react";
import { BookOpen, Check, Flag, Trash2 } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatDateHe, formatPct, formatPrice } from "@/lib/format";
import {
  JOURNAL_ACTION_HE,
  REVISIT_OPTIONS,
  dueEntries,
  entryOutcome,
  newJournalId,
  useJournal,
  type JournalAction,
  type JournalEntry,
} from "@/lib/journal";
import { exitHit } from "@/lib/alertRules";
import { Card, SectionTitle } from "./ui";

const toPrice = (v: string): number | null => {
  const n = Number(v);
  return v.trim() && Number.isFinite(n) && n > 0 ? n : null;
};

/** Decision journal for one asset: record a decision with its reason and price, revisit it later. */
export function DecisionJournalPanel({ data, livePrice }: { data: AssetIntelPayload; livePrice: number | null }) {
  const [entries, setEntries] = useJournal();
  const [action, setAction] = useState<JournalAction>("watch");
  const [thesis, setThesis] = useState("");
  const [revisitDays, setRevisitDays] = useState<number | null>(30);
  const [exitBelow, setExitBelow] = useState("");
  const [exitAbove, setExitAbove] = useState("");
  const mine = entries.filter((e) => e.ticker === data.ticker && e.asset_type === data.asset_type).sort((a, b) => b.created_at - a.created_at);
  const due = new Set(dueEntries(mine).map((e) => e.id));

  const add = () => {
    if (!thesis.trim()) return;
    const entry: JournalEntry = {
      id: newJournalId(),
      ticker: data.ticker,
      asset_type: data.asset_type,
      name: data.profile.name_he,
      action,
      price_at: livePrice,
      thesis: thesis.trim().slice(0, 2000),
      created_at: Date.now(),
      revisit_at: revisitDays === null ? null : Date.now() + revisitDays * 86400_000,
      revisited_at: null,
      outcome_note: null,
      exit_below: toPrice(exitBelow),
      exit_above: toPrice(exitAbove),
      exit_closed_at: null,
    };
    setEntries((prev) => [entry, ...prev]);
    setThesis("");
    setExitBelow("");
    setExitAbove("");
  };

  const markRevisited = (id: string, note: string) =>
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, revisited_at: Date.now(), outcome_note: note.trim() || null } : e)));
  const closeExit = (id: string) => setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, exit_closed_at: Date.now() } : e)));
  const remove = (id: string) => setEntries((prev) => prev.filter((e) => e.id !== id));

  const inputCls = "mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-2 text-sm text-slate-100";
  return (
    <Card>
      <SectionTitle icon={<BookOpen className="size-4 text-accent" />} hint="למה החלטתי מה שהחלטתי">
        יומן החלטות
      </SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          מה עשיתי
          <select value={action} onChange={(e) => setAction(e.target.value as JournalAction)} className={inputCls}>
            {(Object.keys(JOURNAL_ACTION_HE) as JournalAction[]).map((a) => (
              <option key={a} value={a}>
                {JOURNAL_ACTION_HE[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs text-muted">
          לבדוק שוב
          <select value={revisitDays ?? "none"} onChange={(e) => setRevisitDays(e.target.value === "none" ? null : Number(e.target.value))} className={inputCls}>
            {REVISIT_OPTIONS.map((o) => (
              <option key={o.label} value={o.days ?? "none"}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-2 block text-xs text-muted">
        למה? (מה אני מצפה שיקרה, ומה יגרום לי לשנות דעה)
        <textarea value={thesis} onChange={(e) => setThesis(e.target.value)} rows={3} className="mt-1 w-full rounded-xl border border-line bg-card-2 p-3 text-sm text-slate-100" />
      </label>
      <fieldset className="mt-2">
        <legend className="text-xs text-muted">תנאי יציאה (לא חובה). האפליקציה בודקת אותם לבד ומתריעה כשהם מתקיימים</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          <label className="text-xs text-muted">
            התזה נשברת מתחת ל-($)
            <input type="number" inputMode="decimal" value={exitBelow} onChange={(e) => setExitBelow(e.target.value)} className={inputCls} />
          </label>
          <label className="text-xs text-muted">
            יעד לבדיקה מחדש מעל ($)
            <input type="number" inputMode="decimal" value={exitAbove} onChange={(e) => setExitAbove(e.target.value)} className={inputCls} />
          </label>
        </div>
      </fieldset>
      <button onClick={add} disabled={!thesis.trim()} className="mt-2 min-h-11 w-full rounded-xl bg-accent-strong text-sm font-medium text-white disabled:opacity-50">
        שמירה ביומן {livePrice !== null ? `(במחיר ${formatPrice(livePrice)})` : ""}
      </button>

      {mine.length ? (
        <ul className="mt-3 space-y-2">
          {mine.map((e) => (
            <JournalItem key={e.id} e={e} price={livePrice} due={due.has(e.id)} onRevisit={markRevisited} onCloseExit={closeExit} onDelete={remove} />
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

function JournalItem({
  e,
  price,
  due,
  onRevisit,
  onCloseExit,
  onDelete,
}: {
  e: JournalEntry;
  price: number | null;
  due: boolean;
  onRevisit: (id: string, note: string) => void;
  onCloseExit: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [note, setNote] = useState("");
  const o = entryOutcome(e, price);
  const hit = exitHit(e, price);
  const hasExit = !!(e.exit_below || e.exit_above);
  return (
    <li className={`rounded-xl p-3 text-sm ${due || hit ? "border border-amber-400/40 bg-amber-400/5" : "bg-card-2"}`}>
      <div className="flex items-center justify-between gap-2 text-xs text-muted">
        <span>
          <span className="font-semibold text-slate-200">{JOURNAL_ACTION_HE[e.action]}</span> · {formatDateHe(e.created_at)}
          {e.price_at !== null ? ` · ${formatPrice(e.price_at)}` : ""}
        </span>
        <button onClick={() => onDelete(e.id)} aria-label="מחיקה" className="p-1 text-rose-300">
          <Trash2 className="size-3.5" />
        </button>
      </div>
      <p className="mt-1 whitespace-pre-wrap leading-relaxed">{e.thesis}</p>
      {o.change_pct !== null ? (
        <p className={`mt-1 text-xs ${o.with_you ? "text-emerald-300" : "text-rose-300"}`}>
          מאז: <bdi className="num">{formatPct(o.change_pct, 1)}</bdi> · {o.with_you ? "המחיר הלך בכיוון של ההחלטה" : "המחיר הלך נגד ההחלטה"}
        </p>
      ) : null}
      {hasExit ? (
        <div className="mt-1.5 text-xs">
          <p className={`flex flex-wrap items-center gap-x-2 ${e.exit_closed_at ? "text-muted line-through" : "text-slate-300"}`}>
            <Flag className="size-3.5 text-amber-300" aria-hidden />
            {e.exit_below ? <span>יציאה מתחת ל-{formatPrice(e.exit_below)}</span> : null}
            {e.exit_above ? <span>יעד מעל {formatPrice(e.exit_above)}</span> : null}
          </p>
          {hit ? (
            <div className="mt-1.5">
              <p className="text-amber-200">
                {hit === "below"
                  ? `המחיר ירד מתחת ל-${formatPrice(e.exit_below ?? null)}. לפי מה שכתבת, התזה נשברה.`
                  : `המחיר הגיע ליעד ${formatPrice(e.exit_above ?? null)}. זה הזמן להחליט אם לממש או להמשיך.`}
              </p>
              <button onClick={() => onCloseExit(e.id)} className="mt-1 flex min-h-10 items-center gap-1 rounded-lg bg-accent-strong px-3 text-xs text-white">
                <Check className="size-3.5" /> טיפלתי, להפסיק לבדוק
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {e.revisited_at ? (
        <p className="mt-1 text-xs text-muted">
          נבדק ב-{formatDateHe(e.revisited_at)}
          {e.outcome_note ? `: ${e.outcome_note}` : ""}
        </p>
      ) : e.revisit_at ? (
        due ? (
          <div className="mt-2">
            <p className="text-xs text-amber-200">הגיע הזמן לבדוק שוב. האם הסיבה עדיין נכונה?</p>
            <div className="mt-1 flex gap-2">
              <input value={note} onChange={(ev) => setNote(ev.target.value)} placeholder="מה למדתי? (לא חובה)" className="min-h-10 flex-1 rounded-lg border border-line bg-card px-2 text-xs" />
              <button onClick={() => onRevisit(e.id, note)} className="flex min-h-10 items-center gap-1 rounded-lg bg-accent-strong px-3 text-xs text-white">
                <Check className="size-3.5" /> בדקתי
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-1 text-xs text-muted">תזכורת לבדיקה: {formatDateHe(e.revisit_at)}</p>
        )
      ) : null}
    </li>
  );
}
