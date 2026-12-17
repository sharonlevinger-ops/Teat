"use client";

import { Bell, BellRing } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatPrice } from "@/lib/format";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { addRule, removeRule, type AlertKind, type ThresholdRule } from "@/lib/thresholdAlerts";
import { deliverNewRule } from "@/lib/alertSetup";

const EMPTY_RULES: ThresholdRule[] = [];

interface Level {
  kind: AlertKind;
  value: number;
  label: string;
  text: string;
  cls: string;
}

/** One-tap alerts for the levels drawn on the chart (floor, ceiling, 200-day average). Tap again to remove. */
export function ChartAlertBar({ data, price }: { data: AssetIntelPayload; price: number | null }) {
  const [rules] = useStoredState<ThresholdRule[]>(STORAGE_KEYS.alertRules, EMPTY_RULES);
  if (data.asset_type === "sector") return null;
  const t = data.technicals;
  const levels: Level[] = [];
  if (t.support_levels[0]) levels.push({ kind: "price_below", value: t.support_levels[0], label: "רצפה", text: "שבירת הרצפה", cls: "border-emerald-500/40 text-emerald-300" });
  if (t.resistance_levels[0]) levels.push({ kind: "price_above", value: t.resistance_levels[0], label: "תקרה", text: "פריצת התקרה", cls: "border-rose-500/40 text-rose-300" });
  if (t.sma_200 && price !== null) {
    const above = price >= t.sma_200;
    levels.push({
      kind: above ? "price_below" : "price_above",
      value: t.sma_200,
      label: "ממוצע 200 יום",
      text: above ? "ירידה מתחת לממוצע 200 יום" : "עלייה מעל ממוצע 200 יום",
      cls: "border-sky-500/40 text-sky-300",
    });
  }
  if (!levels.length) return null;

  const existing = (l: Level) =>
    rules.find((r) => r.ticker === data.ticker && r.kind === l.kind && r.value !== null && Math.abs(r.value - l.value) / l.value < 0.001);

  const toggle = (l: Level) => {
    const r = existing(l);
    if (r) removeRule(r.id);
    else {
      addRule({ ticker: data.ticker, asset_name: data.profile.name_he, kind: l.kind, value: l.value, label_he: l.label });
      void deliverNewRule(l.kind);
    }
  };

  return (
    <div className="mt-2">
      <p className="mb-1 text-xs text-muted">התראה בלחיצה (לחיצה נוספת מבטלת):</p>
      <div className="flex flex-wrap gap-1.5">
        {levels.map((l) => {
          const on = !!existing(l);
          return (
            <button
              key={l.label}
              onClick={() => toggle(l)}
              aria-pressed={on}
              className={`flex min-h-9 items-center gap-1 rounded-full border px-2.5 text-xs ${on ? "bg-card-2 " + l.cls : l.cls + " opacity-80"}`}
            >
              {on ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
              {l.text} <bdi className="num">{formatPrice(l.value)}</bdi>
            </button>
          );
        })}
      </div>
    </div>
  );
}
