"use client";

import { useState } from "react";
import { ListChecks, Plus, RotateCcw } from "lucide-react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { DEFAULT_WATCHLIST, sanitizeTicker } from "@/lib/assets";
import { searchByName, type NameHit } from "@/lib/hebrewNames";
import { QuickCheck, type CheckTarget } from "./QuickCheck";
import { Segmented, Sheet } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
  list: WatchlistEntry[];
  onAdd: (e: Omit<WatchlistEntry, "added_at">) => void;
  onReset: () => void;
}

export function AddAssetSheet({ open, onClose, list, onAdd, onReset }: Props) {
  const [type, setType] = useState<"crypto" | "equity">("crypto");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<{ kind: "idle" | "loading" | "error" | "ok"; msg?: string }>({ kind: "idle" });

  const [check, setCheck] = useState<CheckTarget | null>(null);

  const missingDefaults = DEFAULT_WATCHLIST.filter((d) => !list.some((e) => e.ticker === d.ticker && e.asset_type === d.asset_type));

  const hebrew = /[\u0590-\u05FF]/.test(query);
  const hits = query.trim() ? searchByName(query) : [];

  /** mode "check": show the 6-question check first, and add only if the user confirms. */
  const submit = async (pick?: NameHit, mode: "add" | "check" = "add"): Promise<void> => {
    const typ = pick?.asset_type ?? type;
    if (!pick && hebrew) {
      if (hits[0]) return submit(hits[0], mode);
      setStatus({ kind: "error", msg: "לא מצאנו נכס בשם הזה. נסו שם אחר או את הסימול באנגלית." });
      return;
    }
    const q = sanitizeTicker(pick?.ticker ?? query);
    if (!q) return;
    if (list.some((e) => e.ticker === q && e.asset_type === typ)) {
      setStatus({ kind: "error", msg: "הנכס כבר נמצא ברשימה." });
      return;
    }
    setStatus({ kind: "loading" });
    setCheck(null);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=${typ}`);
      if (!res.ok) throw new Error("not found");
      const data = (await res.json()) as { ticker: string; name: string; asset_type: "crypto" | "equity"; coingecko_id: string | null };
      const name = pick?.name_he ?? data.name;
      if (mode === "check") {
        setCheck({ ticker: data.ticker, name, asset_type: data.asset_type, coingecko_id: data.coingecko_id ?? undefined });
        setStatus({ kind: "idle" });
        return;
      }
      onAdd({ ticker: data.ticker, asset_type: data.asset_type, name, coingecko_id: data.coingecko_id ?? undefined });
      setStatus({ kind: "ok", msg: `${name} נוסף לרשימה.` });
      setQuery("");
    } catch {
      setStatus({ kind: "error", msg: typ === "crypto" ? "לא מצאנו מטבע כזה. נסו את הסימול, למשל DOGE." : "לא מצאנו מניה כזו. נסו את הסימול בבורסה, למשל NVDA." });
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="הוספת נכס">
      <div className="space-y-4">
        <Segmented
          ariaLabel="סוג נכס"
          value={type}
          onChange={setType}
          options={[
            { value: "crypto", label: "קריפטו" },
            { value: "equity", label: "מניה / קרן סל" },
          ]}
        />
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={type === "crypto" ? "שם או סימול, למשל דוג'קוין או DOGE" : "שם או סימול, למשל טסלה או TSLA"}
            autoCorrect="off"
            dir="auto"
            aria-label="שם או סימול"
            className="min-h-12 flex-1 rounded-xl border border-line bg-card px-3 outline-none focus:border-accent"
          />
          <button disabled={status.kind === "loading"} className="flex min-h-12 items-center gap-1 rounded-xl bg-accent-strong px-4 font-medium text-white disabled:opacity-50">
            <Plus className="size-4" /> {status.kind === "loading" ? "בודק…" : "הוספה"}
          </button>
        </form>
        <button
          type="button"
          disabled={status.kind === "loading" || !query.trim()}
          onClick={() => void submit(undefined, "check")}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-card text-sm disabled:opacity-50"
        >
          <ListChecks className="size-4 text-accent" /> בדיקה מהירה לפני ההוספה
        </button>
        {check ? (
          <QuickCheck
            target={check}
            onClose={() => setCheck(null)}
            onAdd={() => {
              onAdd({ ticker: check.ticker, asset_type: check.asset_type, name: check.name, coingecko_id: check.coingecko_id });
              setStatus({ kind: "ok", msg: `${check.name} נוסף לרשימה.` });
              setCheck(null);
              setQuery("");
            }}
          />
        ) : null}
        {hits.length ? (
          <ul className="space-y-1.5" aria-label="תוצאות חיפוש">
            {hits.map((h) => {
              const inList = list.some((e) => e.ticker === h.ticker && e.asset_type === h.asset_type);
              return (
                <li key={`${h.asset_type}:${h.ticker}`}>
                  <button
                    type="button"
                    disabled={inList || status.kind === "loading"}
                    onClick={() => void submit(h)}
                    className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-line bg-card px-3 text-start text-sm disabled:opacity-50"
                  >
                    <span>
                      {h.name_he} <bdi dir="ltr" className="text-xs text-muted">{h.ticker}</bdi>
                    </span>
                    <span className="text-xs text-muted">{inList ? "כבר ברשימה" : h.asset_type === "crypto" ? "קריפטו · הוספה" : "מניה · הוספה"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {status.msg ? <p className={`text-sm ${status.kind === "error" ? "text-rose-300" : "text-emerald-300"}`}>{status.msg}</p> : null}

        {missingDefaults.length > 0 ? (
          <div>
            <p className="mb-2 text-sm text-muted">נכסים מהרשימה המקורית שהוסרו:</p>
            <div className="flex flex-wrap gap-2">
              {missingDefaults.map((d) => (
                <button key={`${d.asset_type}:${d.ticker}`} onClick={() => onAdd(d)} className="rounded-full border border-line bg-card px-3 py-1.5 text-sm">
                  + {d.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <button
          onClick={() => {
            if (window.confirm("לאפס את הרשימה לברירת המחדל? נכסים שהוספת יוסרו.")) onReset();
          }}
          className="flex items-center gap-2 text-sm text-muted"
        >
          <RotateCcw className="size-4" /> איפוס לרשימה המקורית
        </button>
      </div>
    </Sheet>
  );
}
