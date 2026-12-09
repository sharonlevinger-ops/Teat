"use client";

import { useState } from "react";
import { Plus, RotateCcw } from "lucide-react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { DEFAULT_WATCHLIST, sanitizeTicker } from "@/lib/assets";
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

  const missingDefaults = DEFAULT_WATCHLIST.filter((d) => !list.some((e) => e.ticker === d.ticker && e.asset_type === d.asset_type));

  const submit = async () => {
    const q = sanitizeTicker(query);
    if (!q) return;
    if (list.some((e) => e.ticker === q && e.asset_type === type)) {
      setStatus({ kind: "error", msg: "הנכס כבר נמצא ברשימה." });
      return;
    }
    setStatus({ kind: "loading" });
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=${type}`);
      if (!res.ok) throw new Error("not found");
      const data = (await res.json()) as { ticker: string; name: string; asset_type: "crypto" | "equity"; coingecko_id: string | null };
      onAdd({ ticker: data.ticker, asset_type: data.asset_type, name: data.name, coingecko_id: data.coingecko_id ?? undefined });
      setStatus({ kind: "ok", msg: `${data.name} נוסף לרשימה.` });
      setQuery("");
    } catch {
      setStatus({ kind: "error", msg: type === "crypto" ? "לא מצאנו מטבע כזה. נסו את הסימול, למשל DOGE." : "לא מצאנו מניה כזו. נסו את הסימול בבורסה, למשל NVDA." });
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
            placeholder={type === "crypto" ? "סימול, למשל DOGE" : "סימול, למשל NVDA"}
            autoCapitalize="characters"
            autoCorrect="off"
            dir="ltr"
            className="min-h-12 flex-1 rounded-xl border border-line bg-card px-3 text-left uppercase outline-none focus:border-accent"
          />
          <button disabled={status.kind === "loading"} className="flex min-h-12 items-center gap-1 rounded-xl bg-accent-strong px-4 font-medium text-white disabled:opacity-50">
            <Plus className="size-4" /> {status.kind === "loading" ? "בודק…" : "הוספה"}
          </button>
        </form>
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
