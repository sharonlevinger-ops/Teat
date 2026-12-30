"use client";

import { useEffect, useState } from "react";
import { Check, CircleHelp, TriangleAlert } from "lucide-react";
import { fetchIntel } from "@/hooks/useAssetIntel";
import { fetchCompany } from "@/hooks/useCompany";
import { checklistSummary, quickChecklist, type CheckItem } from "@/lib/company/checklist";
import { Skeleton } from "./ui";

export interface CheckTarget {
  ticker: string;
  name: string;
  asset_type: "crypto" | "equity";
  coingecko_id?: string;
}

/** Six quick questions about an asset, before adding it to the list. */
export function QuickCheck({ target, onAdd, onClose }: { target: CheckTarget; onAdd: () => void; onClose: () => void }) {
  const [items, setItems] = useState<CheckItem[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    setItems(null);
    setError(false);
    Promise.all([
      fetchIntel(target.ticker, target.asset_type, target.coingecko_id),
      target.asset_type === "equity" ? fetchCompany(target.ticker).catch(() => null) : Promise.resolve(null),
    ])
      .then(([d, c]) => alive && setItems(quickChecklist(d, c)))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [target]);

  return (
    <section aria-label={`בדיקה מהירה: ${target.name}`} className="rounded-2xl border border-line bg-card p-3">
      <h3 className="mb-2 font-medium">
        בדיקה מהירה: {target.name} <bdi className="num text-xs text-muted">{target.ticker}</bdi>
      </h3>
      {error ? (
        <p className="text-sm text-rose-300">לא הצלחנו לטעון נתונים לבדיקה. אפשר להוסיף ולנסות מדף הנכס.</p>
      ) : !items ? (
        <Skeleton className="h-52" />
      ) : (
        <>
          <ul className="divide-y divide-line">
            {items.map((i) => (
              <li key={i.q} className="flex items-start gap-2 py-2 text-sm">
                {i.ok === true ? (
                  <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-label="תקין" />
                ) : i.ok === false ? (
                  <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-200" aria-label="לשים לב" />
                ) : (
                  <CircleHelp className="mt-0.5 size-4 shrink-0 text-muted" aria-label="לא ידוע" />
                )}
                <span>
                  <span className="font-medium">{i.q}</span> <span className="text-muted">{i.a}</span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 rounded-xl bg-card-2 p-2.5 text-sm">{checklistSummary(items)}</p>
        </>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onAdd} className="min-h-11 flex-1 rounded-xl bg-accent-strong text-sm font-medium text-white">
          הוספה לרשימה
        </button>
        <button type="button" onClick={onClose} className="min-h-11 flex-1 rounded-xl border border-line text-sm">
          לא עכשיו
        </button>
      </div>
      <p className="mt-2 text-xs text-muted">הבדיקה עוזרת להחליט אם לחקור הלאה. היא לא המלצה.</p>
    </section>
  );
}
