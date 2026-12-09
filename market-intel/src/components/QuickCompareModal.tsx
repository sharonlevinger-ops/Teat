"use client";

import { useEffect, useMemo, useState } from "react";
import type { AssetIntelPayload, WatchlistEntry } from "@/types/assetIntel";
import { fetchIntel } from "@/hooks/useAssetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { TREND_LABEL_HE } from "@/lib/analysis";
import { deltaClass, formatPct, formatPrice } from "@/lib/format";
import { Sheet, Skeleton } from "./ui";

interface Props {
  open: boolean;
  onClose: () => void;
  list: WatchlistEntry[];
  initialA?: string;
}

const keyOf = (e: WatchlistEntry) => `${e.asset_type}:${e.ticker}`;

function perf1y(p: AssetIntelPayload): number | null {
  const s = p.history["1Y"];
  if (s.length < 2) return null;
  return ((s[s.length - 1].close - s[0].close) / s[0].close) * 100;
}

function rangeCell(p: AssetIntelPayload) {
  const h = p.scenarios.horizon_1y;
  return (
    <span className="text-xs">
      <bdi className="num text-rose-300">{formatPct(h.bear.change_pct, 0)}</bdi> עד <bdi className="num text-emerald-300">{formatPct(h.bull.change_pct, 0)}</bdi>
    </span>
  );
}

function riskLabel(vol: number | null): string {
  if (vol === null) return "—";
  if (vol >= 80) return "גבוה מאוד";
  if (vol >= 45) return "גבוה";
  if (vol >= 25) return "בינוני";
  return "נמוך";
}

function buildSummaryHe(a: AssetIntelPayload, b: AssetIntelPayload): string {
  const na = a.profile.name_he;
  const nb = b.profile.name_he;
  const parts: string[] = [];
  const sa = a.execution_plan.overall_score;
  const sb = b.execution_plan.overall_score;
  if (Math.abs(sa - sb) >= 8) parts.push(`ל${sa > sb ? na : nb} יש כרגע מומנטום חזק יותר (ציון ${Math.max(sa, sb)} לעומת ${Math.min(sa, sb)}).`);
  else parts.push(`המומנטום של שניהם דומה (${sa} מול ${sb}).`);
  const va = a.technicals.volatility_annual_pct;
  const vb = b.technicals.volatility_annual_pct;
  if (va !== null && vb !== null && Math.abs(va - vb) >= 10) {
    parts.push(`${va > vb ? na : nb} תנודתי יותר: יכול לעלות יותר, אבל גם לרדת חזק יותר.`);
  }
  const pa = perf1y(a);
  const pb = perf1y(b);
  if (pa !== null && pb !== null) parts.push(`בשנה האחרונה ${pa > pb ? na : nb} הניב יותר (${formatPct(Math.max(pa, pb), 0)} לעומת ${formatPct(Math.min(pa, pb), 0)}).`);
  const ba = a.scenarios.horizon_1y.base.change_pct;
  const bb = b.scenarios.horizon_1y.base.change_pct;
  if (ba !== null && bb !== null) parts.push(`בתרחיש הריאלי לשנה (הערכה בלבד): ${na} ${formatPct(ba, 0)}, ${nb} ${formatPct(bb, 0)}.`);
  return parts.join(" ");
}

/** Side-by-side quick comparison of two assets or sectors from the watchlist. */
export function QuickCompareModal({ open, onClose, list, initialA }: Props) {
  const { quotes } = useLiveMarket();
  const [aKey, setAKey] = useState<string>(initialA ?? (list[0] ? keyOf(list[0]) : ""));
  const [bKey, setBKey] = useState<string>(list[1] ? keyOf(list[1]) : "");
  const [data, setData] = useState<Record<string, AssetIntelPayload>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialA) setAKey(initialA);
  }, [initialA]);

  useEffect(() => {
    if (!open) return;
    const wanted = [aKey, bKey].filter((k) => k && !data[k]);
    if (wanted.length === 0) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all(
      wanted.map(async (k) => {
        const e = list.find((x) => keyOf(x) === k);
        if (!e) return null;
        return [k, await fetchIntel(e.ticker, e.asset_type, e.coingecko_id)] as const;
      }),
    )
      .then((rows) => {
        if (cancelled) return;
        setData((d) => {
          const n = { ...d };
          for (const r of rows) if (r) n[r[0]] = r[1];
          return n;
        });
      })
      .catch(() => !cancelled && setError("לא הצלחנו לטעון את אחד הנכסים."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, aKey, bKey, data, list]);

  const a = data[aKey];
  const b = data[bKey];

  const rows = useMemo(() => {
    if (!a || !b) return [];
    const live = (p: AssetIntelPayload) => (p.asset_type === "sector" ? null : quotes[p.ticker]);
    const price = (p: AssetIntelPayload) => (p.asset_type === "sector" ? `${p.valuation.current_price?.toFixed(1) ?? "—"} נק'` : formatPrice(live(p)?.price ?? p.valuation.current_price));
    const ch = (p: AssetIntelPayload) => live(p)?.change_24h_pct ?? p.valuation.change_24h_pct;
    const cell = (v: number | null) => <span className={`num ${deltaClass(v)}`}>{formatPct(v, 1)}</span>;
    return [
      { label: "מחיר", a: <span className="num">{price(a)}</span>, b: <span className="num">{price(b)}</span> },
      { label: "שינוי יומי", a: cell(ch(a)), b: cell(ch(b)) },
      { label: "תשואה בשנה", a: cell(perf1y(a)), b: cell(perf1y(b)) },
      { label: "מגמה טכנית", a: TREND_LABEL_HE[a.technicals.trend], b: TREND_LABEL_HE[b.technicals.trend] },
      { label: "ציון מומנטום", a: <b className="num">{a.execution_plan.overall_score}</b>, b: <b className="num">{b.execution_plan.overall_score}</b> },
      { label: "RSI (חום)", a: <span className="num">{a.technicals.rsi_14?.toFixed(0) ?? "—"}</span>, b: <span className="num">{b.technicals.rsi_14?.toFixed(0) ?? "—"}</span> },
      { label: "תנודתיות / סיכון", a: riskLabel(a.technicals.volatility_annual_pct), b: riskLabel(b.technicals.volatility_annual_pct) },
      { label: "ירידה מקסימלית בשנה", a: cell(a.technicals.max_drawdown_1y_pct), b: cell(b.technicals.max_drawdown_1y_pct) },
      { label: "תרחיש ריאלי לשנה*", a: cell(a.scenarios.horizon_1y.base.change_pct), b: cell(b.scenarios.horizon_1y.base.change_pct) },
      {
        label: "טווח תרחישים לשנה*",
        a: rangeCell(a),
        b: rangeCell(b),
      },
    ];
  }, [a, b, quotes]);

  const select = (value: string, onChange: (v: string) => void, label: string) => (
    <label className="flex-1">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="min-h-11 w-full rounded-xl border border-line bg-card px-2 text-sm">
        {list.map((e) => (
          <option key={keyOf(e)} value={keyOf(e)}>
            {e.name} ({e.ticker})
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <Sheet open={open} onClose={onClose} title="השוואה מהירה">
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          {select(aKey, setAKey, "נכס ראשון")}
          <span className="text-muted">מול</span>
          {select(bKey, setBKey, "נכס שני")}
        </div>
        {aKey === bKey ? <p className="text-sm text-amber-300">בחרו שני נכסים שונים.</p> : null}
        {loading && (!a || !b) ? (
          <Skeleton className="h-72" />
        ) : error ? (
          <p className="text-sm text-rose-300">{error}</p>
        ) : a && b ? (
          <>
            <div className="overflow-hidden rounded-2xl border border-line">
              <table className="w-full text-sm">
                <thead className="bg-card-2 text-xs text-muted">
                  <tr>
                    <th className="p-2 text-start font-normal"> </th>
                    <th className="p-2 text-start font-semibold text-slate-100">{a.profile.name_he}</th>
                    <th className="p-2 text-start font-semibold text-slate-100">{b.profile.name_he}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.map((r) => (
                    <tr key={r.label}>
                      <td className="p-2 text-xs text-muted">{r.label}</td>
                      <td className="p-2">{r.a}</td>
                      <td className="p-2">{r.b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="rounded-2xl bg-card p-3 text-sm leading-relaxed">
              <p className="mb-1 font-medium">בקצרה</p>
              {buildSummaryHe(a, b)}
            </div>
            <p className="text-[11px] text-muted">* תרחישים הם הערכה אוטומטית לפי תנודתיות העבר, ולא תחזית או המלצה.</p>
          </>
        ) : null}
      </div>
    </Sheet>
  );
}
