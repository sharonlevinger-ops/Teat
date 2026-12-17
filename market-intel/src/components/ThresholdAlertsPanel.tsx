"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Bell, BellOff, BellRing, Trash2 } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatPrice, relativeTimeHe } from "@/lib/format";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import {
  ALERT_KIND_LABEL_HE,
  addRule,
  clearHistory,
  describeRule,
  findSameRule,
  refreshVolatility,
  removeRule,
  toggleRule,
  type AlertEvent,
  type AlertKind,
  type ThresholdRule,
} from "@/lib/thresholdAlerts";
import { dailyVolPct } from "@/lib/alertRules";
import { announceDelivery, deliverNewRule } from "@/lib/alertSetup";
import { AlertDeliveryStatus } from "./AlertDeliveryStatus";
import { Card, SectionTitle } from "./ui";

/** Kinds offered for new rules. move_pct (fixed %) is replaced by move_vol; existing move_pct rules keep working. */
const NEW_RULE_KINDS: AlertKind[] = ["price_above", "price_below", "move_vol", "news"];
const DEFAULT_VOL_MULTIPLE = 2;

const EMPTY_RULES: ThresholdRule[] = [];
const EMPTY_HISTORY: AlertEvent[] = [];

/** Local threshold alerts for one asset: floor/ceiling crossings, sharp daily moves, fresh news. */
export function ThresholdAlertsPanel({ data, livePrice }: { data: AssetIntelPayload; livePrice: number | null }) {
  const [rules] = useStoredState<ThresholdRule[]>(STORAGE_KEYS.alertRules, EMPTY_RULES);
  const [history] = useStoredState<AlertEvent[]>(STORAGE_KEYS.alertHistory, EMPTY_HISTORY);
  const [kind, setKind] = useState<AlertKind>("price_above");
  const [value, setValue] = useState("");

  const mine = rules.filter((r) => r.ticker === data.ticker);
  const myHistory = history.filter((h) => h.ticker === data.ticker).slice(0, 10);
  const name = data.profile.name_he;
  const s1 = data.technicals.support_levels[0];
  const r1 = data.technicals.resistance_levels[0];
  const isSector = data.asset_type === "sector";
  const volDaily = dailyVolPct(data.technicals.volatility_annual_pct, data.asset_type);

  useEffect(() => {
    refreshVolatility(data.ticker, volDaily);
  }, [data.ticker, volDaily]);

  // rules is read so the chips re-render when a rule is added or removed.
  const existing = (k: AlertKind, v: number | null) => (rules.length ? findSameRule({ ticker: data.ticker, kind: k, value: v }) : undefined);

  const create = (k: AlertKind, v: number | null, label: string | null) => {
    if (existing(k, v)) {
      announceDelivery({ ok: true, message_he: "ההתראה הזאת כבר קיימת." });
      return;
    }
    addRule({ ticker: data.ticker, asset_name: name, kind: k, value: v, label_he: label, vol_daily_pct: k === "move_vol" ? volDaily : null });
    setValue("");
    void deliverNewRule(k);
  };

  /** Quick chips work like the chart bar: tap to add, tap again to remove. */
  const toggleChip = (k: AlertKind, v: number | null, label: string | null) => {
    const r = existing(k, v);
    if (r) removeRule(r.id);
    else create(k, v, label);
  };

  const chip = (k: AlertKind, v: number | null, label: string | null, cls: string, text: ReactNode) => {
    const on = !!existing(k, v);
    return (
      <button
        onClick={() => toggleChip(k, v, label)}
        aria-pressed={on}
        className={`flex min-h-9 items-center gap-1 rounded-full border px-3 py-1.5 text-xs ${cls} ${on ? "bg-card-2" : ""}`}
      >
        {on ? <BellRing className="size-3.5" /> : <span aria-hidden>+</span>}
        {text}
      </button>
    );
  };

  return (
    <Card>
      <SectionTitle icon={<Bell className="size-4 text-accent" />} hint={<Link href="/settings" className="text-accent">התראות לטלפון</Link>}>
        התראות
      </SectionTitle>

      <AlertDeliveryStatus />

      {!isSector ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {s1
            ? chip("price_below", s1, "רצפה", "border-emerald-500/30 text-emerald-300", <>התראה בשבירת הרצפה <bdi className="num">{formatPrice(s1)}</bdi></>)
            : null}
          {r1
            ? chip("price_above", r1, "תקרה", "border-rose-500/30 text-rose-300", <>התראה בפריצת התקרה <bdi className="num">{formatPrice(r1)}</bdi></>)
            : null}
          {volDaily
            ? chip(
                "move_vol",
                DEFAULT_VOL_MULTIPLE,
                null,
                "border-amber-500/30 text-amber-300",
                <>
                  התראה על תנועה חריגה (מעל <bdi className="num">±{(DEFAULT_VOL_MULTIPLE * volDaily).toFixed(1)}%</bdi> ביום)
                </>,
              )
            : null}
          {chip("news", null, null, "border-line", <>התראה על חדשות</>)}
        </div>
      ) : (
        <p className="mb-3 text-xs text-muted">בתחום אפשר להגדיר התראה על חדשות. התראות מחיר מגדירים על כל מניה בנפרד.</p>
      )}

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const v = Number(value);
          if (kind === "news") create("news", null, null);
          else if (kind === "move_vol") create("move_vol", v > 0 ? v : DEFAULT_VOL_MULTIPLE, null);
          else if (v > 0) create(kind, v, null);
        }}
      >
        <label className="flex-1 text-xs text-muted">
          סוג
          <select value={kind} onChange={(e) => setKind(e.target.value as AlertKind)} className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-2 text-sm text-slate-100">
            {NEW_RULE_KINDS.filter((k) => (!isSector || k === "news") && (k !== "move_vol" || volDaily))
              .map((k) => (
                <option key={k} value={k}>
                  {ALERT_KIND_LABEL_HE[k]}
                </option>
              ))}
          </select>
        </label>
        {kind !== "news" ? (
          <label className="w-32 text-xs text-muted">
            {kind === "move_vol" ? "פי כמה מהרגיל" : "מחיר ($)"}
            <input
              type="number"
              inputMode="decimal"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={kind === "move_vol" ? String(DEFAULT_VOL_MULTIPLE) : livePrice ? String(Number(livePrice.toPrecision(4))) : ""}
              className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-2 text-sm text-slate-100"
            />
          </label>
        ) : null}
        <button className="min-h-11 rounded-xl bg-accent-strong px-4 text-sm font-medium text-white">הוספה</button>
      </form>
      {kind === "move_vol" && volDaily ? (
        <p className="mt-2 text-xs text-muted">
          התנועה היומית הרגילה של {name} היא כ-<bdi className="num">±{volDaily.toFixed(1)}%</bdi>. ההתראה תופעל כשהתנועה ביממה תהיה גדולה פי {Number(value) > 0 ? value : DEFAULT_VOL_MULTIPLE} מזה.
        </p>
      ) : null}

      {mine.length ? (
        <ul className="mt-3 space-y-1.5">
          {mine.map((r) => (
            <li key={r.id} className="flex items-center gap-2 rounded-xl bg-card-2 px-3 py-2 text-sm">
              <span className={`flex-1 ${r.enabled ? "" : "text-muted line-through"}`}>{describeRule(r)}</span>
              <button onClick={() => toggleRule(r.id)} aria-label={r.enabled ? "השהיה" : "הפעלה"} className="p-1.5 text-muted">
                {r.enabled ? <Bell className="size-4" /> : <BellOff className="size-4" />}
              </button>
              <button onClick={() => removeRule(r.id)} aria-label="מחיקה" className="p-1.5 text-rose-300">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs text-muted">היסטוריית התראות</span>
          {myHistory.length ? (
            <button onClick={() => clearHistory(data.ticker)} className="text-xs text-accent">
              ניקוי
            </button>
          ) : null}
        </div>
        {myHistory.length ? (
          <ul className="space-y-1 text-xs">
            {myHistory.map((h) => (
              <li key={h.id} className="flex justify-between gap-2 rounded-lg bg-card-2/60 px-2 py-1.5">
                <span>{h.message_he}</span>
                <span className="shrink-0 text-muted">{relativeTimeHe(h.triggered_at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">עדיין לא היו התראות לנכס הזה.</p>
        )}
      </div>
    </Card>
  );
}
