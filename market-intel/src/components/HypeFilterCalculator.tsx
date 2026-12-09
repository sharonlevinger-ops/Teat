"use client";

import { useEffect, useMemo, useState } from "react";
import { Calculator } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatCompact, formatNumber } from "@/lib/format";
import { Card, SectionTitle } from "./ui";

interface RefCap {
  id: string;
  label_he: string;
  market_cap: number;
  approximate: boolean;
}

/**
 * Hype filter ("שווי שוק ריאלי"): what market cap would a target price imply, and how does that
 * compare to Bitcoin / the whole crypto market / gold?
 */
export function HypeFilterCalculator({ data, livePrice }: { data: AssetIntelPayload; livePrice: number | null }) {
  const price = livePrice ?? data.valuation.current_price;
  const autoSupply = useMemo(() => {
    if (data.onchain_market?.circulating_supply) return data.onchain_market.circulating_supply;
    if (data.profile.market_cap && data.valuation.current_price) return data.profile.market_cap / data.valuation.current_price;
    return null;
  }, [data]);

  const [target, setTarget] = useState<string>("");
  const [supplyInput, setSupplyInput] = useState<string>("");
  const [caps, setCaps] = useState<RefCap[]>([]);

  useEffect(() => {
    fetch("/api/reference-caps")
      .then((r) => r.json() as Promise<{ caps: RefCap[] }>)
      .then((d) => setCaps(d.caps))
      .catch(() => setCaps([]));
  }, []);

  const supply = supplyInput ? Number(supplyInput) : autoSupply;
  const t = Number(target);
  const required = supply && t > 0 ? supply * t : null;
  const multiple = price && t > 0 ? t / price : null;

  return (
    <Card>
      <SectionTitle icon={<Calculator className="size-4 text-accent" />}>מסנן הייפ: שווי שוק ריאלי</SectionTitle>
      <p className="mb-3 text-xs leading-relaxed text-muted">
        מכניסים מחיר יעד ורואים כמה כל הנכס יצטרך להיות שווה כדי להגיע אליו. ככה בודקים אם יעד ששמעתם &quot;ברשת&quot; בכלל הגיוני.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          מחיר יעד ($)
          <input
            inputMode="decimal"
            type="number"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            placeholder={price ? String(Number((price * 2).toPrecision(3))) : ""}
            className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-sm text-slate-100"
          />
        </label>
        <label className="text-xs text-muted">
          כמות יחידות במחזור
          <input
            inputMode="decimal"
            type="number"
            value={supplyInput}
            onChange={(e) => setSupplyInput(e.target.value)}
            placeholder={autoSupply ? String(Math.round(autoSupply)) : "לא ידוע, הזינו ידנית"}
            className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-sm text-slate-100"
          />
        </label>
      </div>

      {required ? (
        <div className="mt-3 space-y-2">
          <div className="rounded-xl bg-card-2 p-3">
            <div className="text-xs text-muted">שווי השוק שיידרש</div>
            <div className="num text-xl font-bold">{formatCompact(required)}</div>
            {multiple ? <div className="text-xs text-muted">פי {formatNumber(multiple, 1)} מהמחיר הנוכחי</div> : null}
          </div>
          {caps.length ? (
            <ul className="space-y-1.5">
              {caps.map((c) => {
                const ratio = required / c.market_cap;
                const pct = Math.min(100, ratio * 100);
                return (
                  <li key={c.id} className="text-sm">
                    <div className="flex justify-between">
                      <span>{c.label_he}</span>
                      <span className="num text-xs text-muted">
                        {ratio >= 1 ? `פי ${formatNumber(ratio, 1)}` : `${formatNumber(ratio * 100, 1)}%`} מ-{formatCompact(c.market_cap)}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded bg-card-2">
                      <div className={`h-full ${ratio >= 1 ? "bg-rose-400" : ratio > 0.3 ? "bg-amber-300" : "bg-emerald-400"}`} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="text-xs leading-relaxed text-muted">
            {caps.find((c) => c.id === "btc") && required > caps.find((c) => c.id === "btc")!.market_cap
              ? "היעד הזה מחייב שהנכס יהיה שווה יותר מכל הביטקוין שקיים. זה תרחיש קיצוני מאוד."
              : caps.find((c) => c.id === "crypto") && required > 0.25 * caps.find((c) => c.id === "crypto")!.market_cap
                ? "היעד הזה מחייב נתח ענק מכל שוק הקריפטו. זה אפשרי, אבל אופטימי מאוד."
                : "היעד נשמע אפשרי מבחינת שווי שוק. זה לא אומר שהוא יקרה."}
          </p>
        </div>
      ) : null}
    </Card>
  );
}
