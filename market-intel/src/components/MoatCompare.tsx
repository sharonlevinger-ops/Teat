"use client";

import { useEffect, useState } from "react";
import type { CompanyPayload } from "@/types/company";
import { fetchCompany } from "@/hooks/useCompany";
import { money } from "@/lib/company/analysis";
import { companyMetrics } from "@/lib/company/metrics";
import { MOAT_DIR_HE, MOAT_FACTORS, moatAverage, moatDirection, moatRatings } from "@/lib/company/moat";
import { formatPct } from "@/lib/format";
import { Skeleton } from "./ui";

/** Quick compare, two stocks: the business itself and the competitive advantage. */
export function MoatCompare({ a, b }: { a: { ticker: string; name: string }; b: { ticker: string; name: string } }) {
  const [res, setRes] = useState<{ key: string; ca: CompanyPayload | null; cb: CompanyPayload | null } | null>(null);
  const key = `${a.ticker}|${b.ticker}`;
  useEffect(() => {
    let alive = true;
    void Promise.all([fetchCompany(a.ticker).catch(() => null), fetchCompany(b.ticker).catch(() => null)]).then(([ca, cb]) => alive && setRes({ key, ca, cb }));
    return () => {
      alive = false;
    };
  }, [key, a.ticker, b.ticker]);

  if (!res || res.key !== key) return <Skeleton className="h-40" />;
  const ma = companyMetrics(res.ca?.financials);
  const mb = companyMetrics(res.cb?.financials);
  const ra = moatRatings(a.ticker);
  const rb = moatRatings(b.ticker);
  if (!ma && !mb && !ra && !rb) return null;
  const da = moatDirection(ma, mb);
  const dbb = moatDirection(mb, ma);
  const yearly = (m: typeof ma) => (m?.revenue == null ? "—" : `${m.months === 3 ? "כ-" : ""}${money((m.revenue * 12) / m.months, m.currency)}`);
  const p = (v: number | null | undefined, d = 0) => (v === null || v === undefined ? "—" : `${v.toFixed(d)}%`);
  const rows: Array<[string, string, string]> = [
    ["הכנסות בשנה", yearly(ma), yearly(mb)],
    ["צמיחה", formatPct(ma?.revenue_growth, 0), formatPct(mb?.revenue_growth, 0)],
    ["שולי רווח גולמי", p(ma?.gross_margin), p(mb?.gross_margin)],
    ["שולי רווח תפעולי", p(ma?.operating_margin), p(mb?.operating_margin)],
    ["מחקר ופיתוח מההכנסות", p(ma?.rnd_pct), p(mb?.rnd_pct)],
  ];
  const Dots = ({ n }: { n: number }) => (
    <span dir="ltr" role="img" aria-label={`${n} מתוך 5`} className="tracking-tight">
      <span className="text-accent">{"●".repeat(n)}</span>
      <span className="text-line">{"●".repeat(5 - n)}</span>
    </span>
  );
  return (
    <div className="space-y-3 rounded-2xl border border-line p-3">
      <h3 className="font-medium">היתרון התחרותי</h3>
      <table className="w-full text-sm">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-1.5 text-start font-normal"> </th>
            <th className="py-1.5 text-start font-semibold text-slate-100">{a.name}</th>
            <th className="py-1.5 text-start font-semibold text-slate-100">{b.name}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {(ma || mb ? rows : []).map(([l, x, y]) => (
            <tr key={l}>
              <td className="py-1.5 pe-2 text-xs text-muted">{l}</td>
              <td className="py-1.5">
                <bdi>{x}</bdi>
              </td>
              <td className="py-1.5">
                <bdi>{y}</bdi>
              </td>
            </tr>
          ))}
          {ra || rb
            ? MOAT_FACTORS.map((f, i) => (
                <tr key={f}>
                  <td className="py-1.5 pe-2 text-xs text-muted">{f}</td>
                  <td className="py-1.5">{ra ? <Dots n={ra[i]} /> : "—"}</td>
                  <td className="py-1.5">{rb ? <Dots n={rb[i]} /> : "—"}</td>
                </tr>
              ))
            : null}
          {ra || rb ? (
            <tr>
              <td className="py-1.5 pe-2 text-xs text-muted">ממוצע</td>
              <td className="num py-1.5 font-medium">{ra ? moatAverage(ra).toFixed(1) : "—"}</td>
              <td className="num py-1.5 font-medium">{rb ? moatAverage(rb).toFixed(1) : "—"}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      {[
        [a.name, da],
        [b.name, dbb],
      ].map(([n, d]) =>
        d && typeof d === "object" ? (
          <p key={String(n)} className="text-sm leading-relaxed">
            {String(n)}: היתרון <b className={d.dir === "expanding" ? "text-emerald-300" : d.dir === "shrinking" ? "text-rose-300" : ""}>{MOAT_DIR_HE[d.dir]}</b> ({d.why}).
          </p>
        ) : null,
      )}
      <p className="text-xs leading-relaxed text-muted">
        העיגולים הם הערכה ידנית מדצמבר 2026, ולא מדידה.{(!ra || !rb) && (ra || rb) ? " לחברה בלי עיגולים אין הערכה." : ""} הכיוון (מתרחב, יציב, מצטמצם) מחושב מהדוחות.
      </p>
    </div>
  );
}
