"use client";

import type { ReactNode } from "react";
import { Gauge } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatNumber, formatPct, formatPrice } from "@/lib/format";
import { Card, ScoreBadge, SectionTitle, TrendBadge } from "./ui";
import { Term } from "./Term";

function Stat({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-xl bg-card-2 p-2.5">
      <div className="text-xs text-muted">{label}</div>
      <div className="num mt-0.5 text-sm font-semibold">{value}</div>
      {hint ? <div className="mt-0.5 text-xs leading-tight text-muted">{hint}</div> : null}
    </div>
  );
}

export function TechnicalsPanel({ data }: { data: AssetIntelPayload }) {
  const t = data.technicals;
  const plan = data.execution_plan;
  const isSector = data.asset_type === "sector";
  const fmt = (v: number | null) => (isSector ? (v === null ? "—" : formatNumber(v, 1)) : formatPrice(v));

  return (
    <Card>
      <SectionTitle icon={<Gauge className="size-4 text-accent" />} hint="מתעדכן ב-08:00 וב-17:00">
        ניתוח טכני בעברית פשוטה
      </SectionTitle>
      <div className="mb-3 flex items-center gap-3">
        <ScoreBadge score={plan.overall_score} size="lg" />
        <div>
          <TrendBadge trend={t.trend} />
          <p className="mt-1 text-sm font-medium">{plan.signal_he}</p>
          <p className="text-xs text-muted"><Term id="momentum">ציון מומנטום</Term> מתוך 100</p>
        </div>
      </div>
      <p className="text-sm leading-relaxed">{t.plain_hebrew_summary}</p>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label={<Term id="rsi">RSI (חום)</Term>} value={t.rsi_14?.toFixed(0) ?? "—"} hint="מעל 70 חם, מתחת ל-30 קר" />
        <Stat label={<Term id="sma">ממוצע 50 יום</Term>} value={fmt(t.sma_50)} />
        <Stat label={<Term id="sma">ממוצע 200 יום</Term>} value={fmt(t.sma_200)} />
        <Stat label={<Term id="volatility">תנודתיות שנתית</Term>} value={t.volatility_annual_pct !== null ? `${t.volatility_annual_pct.toFixed(0)}%` : "—"} />
        <Stat label={<Term id="drawdown">ירידה מקסימלית (שנה)</Term>} value={formatPct(t.max_drawdown_1y_pct, 0)} />
        <Stat label={<Term id="volume">מחזור מול ממוצע</Term>} value={t.volume_vs_avg !== null ? `×${t.volume_vs_avg.toFixed(1)}` : "—"} hint="ביום המלא האחרון" />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-2.5">
          <div className="text-xs text-emerald-300"><Term id="floor">רצפות (תמיכה)</Term></div>
          <div className="num mt-1 space-y-0.5">{t.support_levels.length ? t.support_levels.map((s) => <div key={s}>{fmt(s)}</div>) : "—"}</div>
        </div>
        <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-2.5">
          <div className="text-xs text-rose-300"><Term id="ceiling">תקרות (התנגדות)</Term></div>
          <div className="num mt-1 space-y-0.5">{t.resistance_levels.length ? t.resistance_levels.map((s) => <div key={s}>{fmt(s)}</div>) : "—"}</div>
        </div>
      </div>

      {plan.entry_zone ? (
        <div className="mt-3 rounded-xl bg-card-2 p-3 text-sm">
          <p className="mb-2 font-medium">תוכנית מעקב (הערכה אלגוריתמית)</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-xs text-muted">אזור כניסה</div>
              <div className="num text-xs">
                {fmt(plan.entry_zone.low)}–{fmt(plan.entry_zone.high)}
              </div>
            </div>
            <div>
              <div className="text-xs text-muted">יעד ראשון</div>
              <div className="num text-xs text-emerald-300">{fmt(plan.target_price)}</div>
            </div>
            <div>
              <div className="text-xs text-muted">נקודת יציאה בהפסד</div>
              <div className="num text-xs text-rose-300">{fmt(plan.stop_loss)}</div>
            </div>
          </div>
          {typeof plan.reward_risk === "number" && typeof plan.risk_pct === "number" && typeof plan.reward_pct === "number" ? (
            <p className={`mt-2 rounded-lg px-2 py-1.5 text-center text-xs font-medium ${plan.reward_risk >= 1.5 ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-200"}`}>
              סיכון {plan.risk_pct.toFixed(0)}% · רווח אפשרי {Math.max(0, plan.reward_pct).toFixed(0)}% · יחס {Math.max(0, plan.reward_risk).toFixed(1)} {plan.reward_risk >= 1.5 ? "(סביר)" : "(לא משתלם)"}
            </p>
          ) : null}
          <p className="mt-2 text-xs leading-relaxed text-muted">{plan.thesis}</p>
          <p className="mt-1 text-xs text-amber-200/80">{plan.disclaimer_he}</p>
        </div>
      ) : null}
    </Card>
  );
}
