"use client";

import { useEffect, useMemo, useState } from "react";
import type { AssetIntelPayload, WatchlistEntry } from "@/types/assetIntel";
import { fetchIntel } from "@/hooks/useAssetIntel";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { TREND_LABEL_HE } from "@/lib/analysis";
import { deltaClass, formatPct, formatPrice } from "@/lib/format";
import { btcCorrelation } from "@/lib/correlation";
import { MoatCompare } from "./MoatCompare";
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

function perfDays(p: AssetIntelPayload, days: number): number | null {
  const s = p.history["1Y"];
  if (s.length < 2) return null;
  const last = s[s.length - 1];
  const since = last.timestamp - days * 86400;
  const start = s.find((c) => c.timestamp >= since);
  return start && start !== last ? ((last.close - start.close) / start.close) * 100 : null;
}

function usualDaily(p: AssetIntelPayload): number | null {
  const v = p.technicals.volatility_annual_pct;
  return v === null ? null : v / Math.sqrt(p.asset_type === "crypto" ? 365 : 252);
}

/** How closely the two move together (daily moves, last 90 days). */
function linkHe(a: AssetIntelPayload, b: AssetIntelPayload): string | null {
  const r = btcCorrelation(a.history["1Y"], b.history["1Y"], 90)?.correlation;
  if (r === undefined || r === null) return null;
  const na = a.profile.name_he;
  const nb = b.profile.name_he;
  if (r >= 0.7) return `${na} ו${nb} זזים כמעט תמיד יחד (קשר ${r.toFixed(2)}). להחזיק את שניהם זה כמעט כמו להחזיק אחד.`;
  if (r >= 0.3) return `${na} ו${nb} זזים לרוב באותו כיוון, אבל לא תמיד (קשר ${r.toFixed(2)}).`;
  if (r > -0.3) return `${na} ו${nb} כמעט לא קשורים (קשר ${r.toFixed(2)}): כל אחד זז מסיבות משלו.`;
  return `${na} ו${nb} נוטים לזוז הפוך (קשר ${r.toFixed(2)}).`;
}

const COLORS = ["#60a5fa", "#f59e0b"];

/** Both assets on one chart: % change from the start of the year, so different prices are comparable. */
function CompareChart({ a, b }: { a: AssetIntelPayload; b: AssetIntelPayload }) {
  const series = [a, b].map((p) => {
    const s = p.history["1Y"];
    const base = s[0]?.close;
    return base ? s.map((c) => ({ t: c.timestamp, v: (c.close / base - 1) * 100 })) : [];
  });
  if (series.some((x) => x.length < 2)) return null;
  const all = series.flat();
  const t0 = Math.min(...all.map((x) => x.t));
  const t1 = Math.max(...all.map((x) => x.t));
  const lo = Math.min(0, ...all.map((x) => x.v));
  const hi = Math.max(0, ...all.map((x) => x.v));
  const W = 320;
  const H = 140;
  const X = (t: number) => ((t - t0) / (t1 - t0 || 1)) * W;
  const Y = (v: number) => H - ((v - lo) / (hi - lo || 1)) * H;
  const path = (pts: { t: number; v: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`).join("");
  return (
    <div className="rounded-2xl border border-line p-3">
      <p className="mb-1 text-sm font-medium">שנה אחרונה, באחוזים מההתחלה</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" role="img" aria-label="גרף השוואה של שנה" preserveAspectRatio="none" style={{ direction: "ltr" }}>
        <line x1="0" x2={W} y1={Y(0)} y2={Y(0)} stroke="currentColor" strokeOpacity="0.25" strokeDasharray="3 3" />
        {series.map((pts, i) => (
          <path key={i} d={path(pts)} fill="none" stroke={COLORS[i]} strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      <div className="mt-1 flex flex-wrap gap-3 text-xs">
        {[a, b].map((p, i) => (
          <span key={p.ticker} className="flex items-center gap-1">
            <span className="inline-block size-2.5 rounded-full" style={{ background: COLORS[i] }} />
            {p.profile.name_he} <bdi dir="ltr" className={`num ${deltaClass(series[i][series[i].length - 1].v)}`}>{formatPct(series[i][series[i].length - 1].v, 0)}</bdi>
          </span>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">הקו המקווקו הוא 0%: מעליו הנכס שווה יותר ממה שהיה לפני שנה, מתחתיו פחות.</p>
    </div>
  );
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

  const nameOf = (k: string, p: AssetIntelPayload) => list.find((e) => keyOf(e) === k)?.name ?? p.profile.name_he;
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
      { label: "שינוי בחודש", a: cell(perfDays(a, 30)), b: cell(perfDays(b, 30)) },
      { label: "תשואה בשנה", a: cell(perf1y(a)), b: cell(perf1y(b)) },
      { label: "מרחק מהשיא", a: cell(a.peak?.pct_from_peak ?? null), b: cell(b.peak?.pct_from_peak ?? null) },
      {
        label: "ביום רגיל זז בערך",
        a: <span className="num">{usualDaily(a) !== null ? `${usualDaily(a)!.toFixed(1)}%` : "—"}</span>,
        b: <span className="num">{usualDaily(b) !== null ? `${usualDaily(b)!.toFixed(1)}%` : "—"}</span>,
      },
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
            <CompareChart a={a} b={b} />
            {a.asset_type === "equity" && b.asset_type === "equity" && a.ticker !== b.ticker ? (
              <MoatCompare a={{ ticker: a.ticker, name: nameOf(aKey, a) }} b={{ ticker: b.ticker, name: nameOf(bKey, b) }} />
            ) : null}
            <div className="rounded-2xl bg-card p-3 text-sm leading-relaxed">
              <p className="mb-1 font-medium">בקצרה</p>
              {buildSummaryHe(a, b)}
              {linkHe(a, b) ? <p className="mt-1">{linkHe(a, b)}</p> : null}
            </div>
            <p className="text-xs text-muted">* תרחישים הם הערכה אוטומטית לפי תנודתיות העבר, ולא תחזית או המלצה.</p>
          </>
        ) : null}
      </div>
    </Sheet>
  );
}
