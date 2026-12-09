"use client";

import { useState } from "react";
import { Route } from "lucide-react";
import type { AssetIntelPayload, ScenarioCase } from "@/types/assetIntel";
import { formatNumber, formatPct, formatPrice } from "@/lib/format";
import { Card, SectionTitle, Segmented } from "./ui";

const CASES: Array<{ key: "bull" | "base" | "bear"; label: string; cls: string }> = [
  { key: "bull", label: "אופטימי", cls: "border-emerald-500/30 bg-emerald-500/5 text-emerald-300" },
  { key: "base", label: "ריאלי", cls: "border-sky-500/30 bg-sky-500/5 text-sky-300" },
  { key: "bear", label: "זהיר/סיכון", cls: "border-rose-500/30 bg-rose-500/5 text-rose-300" },
];

export function ScenariosPanel({ data }: { data: AssetIntelPayload }) {
  const [h, setH] = useState<"horizon_6m" | "horizon_1y">("horizon_1y");
  const horizon = data.scenarios[h];
  const isSector = data.asset_type === "sector";
  const fmt = (c: ScenarioCase) => (isSector ? `${formatNumber(c.price, 1)} נק'` : formatPrice(c.price));

  return (
    <Card>
      <SectionTitle icon={<Route className="size-4 text-accent" />}>3 תרחישים</SectionTitle>
      <div className="mb-3">
        <Segmented
          ariaLabel="טווח זמן"
          value={h}
          onChange={setH}
          options={[
            { value: "horizon_6m", label: "חצי שנה" },
            { value: "horizon_1y", label: "שנה" },
          ]}
        />
      </div>
      <div className="space-y-2">
        {CASES.map((c) => {
          const sc = horizon[c.key];
          return (
            <div key={c.key} className={`rounded-xl border p-3 ${c.cls}`}>
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{c.label}</span>
                <span className="num text-sm">
                  {fmt(sc)} <span className="opacity-80">({formatPct(sc.change_pct, 0)})</span>
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">{sc.reasoning_he}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-muted">{data.scenarios.method_he}</p>
    </Card>
  );
}
