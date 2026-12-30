"use client";

import { useState } from "react";
import { Building2, Check, CircleHelp, ExternalLink, Flag as FlagIcon, Minus, TriangleAlert, X } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import type { CompanyPayload } from "@/types/company";
import { cryptoFlags, healthReport, redFlags, reportBreakdown, type FlagReport, type Level } from "@/lib/company/analysis";
import { formatDateHe } from "@/lib/format";
import { Card, SectionTitle, Segmented, Skeleton } from "./ui";

export const ExtLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 text-sm text-accent">
    {children} <ExternalLink className="size-3.5" aria-hidden />
  </a>
);

const sevCls = (s: number) => (s >= 7 ? "bg-rose-500/20 text-rose-300" : s >= 4 ? "bg-amber-400/20 text-amber-200" : "bg-slate-500/25 text-slate-300");

export function FlagsView({ r }: { r: FlagReport }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3 rounded-xl bg-card-2 p-3">
        <span className={`num flex size-12 shrink-0 items-center justify-center rounded-full text-lg font-bold ${r.score === null ? "bg-slate-500/25 text-slate-300" : r.score >= 7 ? "bg-rose-500/20 text-rose-300" : r.score >= 3 ? "bg-amber-400/20 text-amber-200" : "bg-emerald-500/20 text-emerald-300"}`}>{r.score ?? "?"}</span>
        <div>
          <p className="font-medium">{r.label}</p>
          <p className="text-xs text-muted">ציון אזהרה מ-1 (נקי) עד 10 (חמור)</p>
        </div>
      </div>
      {r.flags.length ? (
        <ul className="space-y-2">
          {r.flags.map((f) => (
            <li key={f.id} className="rounded-xl border border-line p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium">{f.title}</p>
                <span className={`num shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${sevCls(f.severity)}`} aria-label={`חומרה ${f.severity} מתוך 10`}>
                  {f.severity}/10
                </span>
              </div>
              <p dir="auto" className="mt-1 text-sm leading-relaxed">
                {f.issue}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted">{f.why}</p>
              <p className="mt-1 text-xs text-muted">{f.evidence}</p>
              {f.url ? <ExtLink href={f.url}>למקור</ExtLink> : null}
            </li>
          ))}
        </ul>
      ) : r.score !== null ? (
        <p className="text-sm">לא נמצאו סימני אזהרה במה שנבדק.</p>
      ) : null}
      {r.passed.length ? (
        <p className="flex items-start gap-1.5 text-sm text-muted">
          <Check className="mt-0.5 size-4 shrink-0 text-emerald-300" aria-hidden /> <span>נבדק ותקין: {r.passed.join(", ")}.</span>
        </p>
      ) : null}
      {r.not_checked.length ? (
        <p className="flex items-start gap-1.5 text-sm text-muted">
          <CircleHelp className="mt-0.5 size-4 shrink-0" aria-hidden /> <span>לא נבדק: {r.not_checked.join(", ")}.</span>
        </p>
      ) : null}
    </div>
  );
}

function Bullets({ title, items, tone }: { title: string; items: string[]; tone: "good" | "bad" | "none" }) {
  if (!items.length) return null;
  const Icon = tone === "good" ? Check : tone === "bad" ? TriangleAlert : Minus;
  return (
    <div>
      <p className="mb-1 text-sm font-medium">{title}</p>
      <ul className="space-y-1">
        {items.map((x) => (
          <li key={x} className="flex items-start gap-1.5 text-sm leading-snug">
            <Icon className={`mt-0.5 size-4 shrink-0 ${tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-amber-200" : "text-muted"}`} aria-hidden />
            <span>{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReportView({ c }: { c: CompanyPayload }) {
  const r = reportBreakdown(c);
  if (!r) return <p className="text-sm text-muted">אין דוח שאפשר לנתח.</p>;
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        התקופה שהסתיימה ב-{formatDateHe(r.period_end)}
        {r.filed ? `, הדוח הוגש ב-${formatDateHe(r.filed)}` : ""}
        {r.annual ? ". החברה מגישה בארה\"ב דוח מלא רק פעם בשנה, ולכן ייתכנו תוצאות חדשות יותר." : ""}
      </p>
      <Bullets title="העיקר" items={r.takeaways} tone="none" />
      <div className="overflow-hidden rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-card-2 text-xs text-muted">
            <tr>
              <th className="p-2 text-start font-normal">נתון</th>
              <th className="p-2 text-start font-normal">עכשיו</th>
              <th className="p-2 text-start font-normal">לפני שנה</th>
              <th className="p-2 text-start font-normal">שינוי</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {r.rows.map((x) => (
              <tr key={x.label} className="align-top">
                <td className="p-2">
                  {x.label}
                  <span className="block text-xs leading-snug text-muted">{x.why}</span>
                </td>
                <td className="p-2">
                  <bdi className="whitespace-nowrap">{x.latest}</bdi>
                </td>
                <td className="p-2 text-muted">
                  <bdi>{x.prior}</bdi>
                </td>
                <td className={`p-2 ${x.good === null ? "text-muted" : x.good ? "text-emerald-400" : "text-rose-400"}`}>
                  <bdi>{x.change}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Bullets title="הפתעות ושיפורים" items={r.positives} tone="good" />
      <Bullets title="חולשות" items={r.negatives} tone="bad" />
      <Bullets title="מה לבדוק בדוח הבא" items={r.watch} tone="none" />
      {r.analysts ? <p className="text-sm text-muted">{r.analysts}</p> : null}
      {r.links.length ? (
        <div className="flex flex-wrap gap-x-4">
          {r.links.map((l) => (
            <ExtLink key={l.url} href={l.url}>
              {l.label}
            </ExtLink>
          ))}
        </div>
      ) : null}
      <p className="text-xs leading-relaxed text-muted">הניתוח הוא של המספרים בדוח. מה שנאמר בשיחה עם האנליסטים (טון, תשובות לשאלות) לא נכלל, כי אין לו מקור חינמי.</p>
    </div>
  );
}

const LEVEL: Record<Level, { cls: string; icon: React.ReactNode; label: string }> = {
  good: { cls: "text-emerald-300", icon: <Check className="size-4" />, label: "טוב" },
  ok: { cls: "text-amber-200", icon: <Minus className="size-4" />, label: "סביר" },
  bad: { cls: "text-rose-300", icon: <X className="size-4" />, label: "חלש" },
  unknown: { cls: "text-muted", icon: <CircleHelp className="size-4" />, label: "לא ידוע" },
};

export function HealthView({ c }: { c: CompanyPayload }) {
  const h = healthReport(c);
  if (!h) return <p className="text-sm text-muted">אין נתונים מספיקים.</p>;
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-card-2 p-3">
        <p className={`font-medium ${h.verdict === "strong" ? "text-emerald-300" : h.verdict === "weak" ? "text-rose-300" : h.verdict === "ok" ? "text-amber-200" : ""}`}>{h.verdict_he}</p>
        <p className="mt-0.5 text-sm leading-relaxed">{h.funding_he}</p>
      </div>
      <ul className="divide-y divide-line">
        {h.rows.map((r) => (
          <li key={r.label} className="py-2">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span>{r.label}</span>
              <span className={`flex items-center gap-1 font-medium ${LEVEL[r.level].cls}`}>
                <bdi>{r.value}</bdi>
                <span role="img" aria-label={LEVEL[r.level].label}>
                  {LEVEL[r.level].icon}
                </span>
              </span>
            </div>
            <p className="text-xs leading-relaxed text-muted">{r.explain}</p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted">לפי דוחות עד {formatDateHe(h.as_of)}. בחברות חשמל ותשתיות חוב גבוה נפוץ יותר.</p>
    </div>
  );
}

type Tab = "flags" | "report" | "health";

/** "בדיקת החברה": red flags, last report and financial strength, from official filings. */
export function CompanyPanel({ data, company, loading, error, onRetry }: { data: AssetIntelPayload; company: CompanyPayload | null; loading: boolean; error: string | null; onRetry: () => void }) {
  const [tab, setTab] = useState<Tab>("flags");
  return (
    <Card>
      <SectionTitle icon={<Building2 className="size-4 text-accent" />}>בדיקת החברה</SectionTitle>
      {loading ? (
        <Skeleton className="h-48" />
      ) : error ? (
        <>
          <p className="text-sm text-rose-300">{error}</p>
          <button onClick={onRetry} className="min-h-11 text-sm text-accent">
            לנסות שוב
          </button>
        </>
      ) : company && !company.applicable ? (
        <p className="text-sm leading-relaxed text-muted">אין דוחות כספיים לבדוק. כך זה בקרנות סל, ובחברות חדשות מאוד או כאלה שלא מדווחות לרשות ניירות ערך בארה&quot;ב.</p>
      ) : company ? (
        <>
          <div className="mb-3">
            <Segmented
              ariaLabel="סוג הבדיקה"
              value={tab}
              onChange={setTab}
              options={[
                { value: "flags", label: "דגלים אדומים" },
                { value: "report", label: "הדוח האחרון" },
                { value: "health", label: "חוסן" },
              ]}
            />
          </div>
          {tab === "flags" ? <FlagsView r={redFlags(company, data)} /> : tab === "report" ? <ReportView c={company} /> : <HealthView c={company} />}
          <p className="mt-3 text-xs text-muted">מקור: דיווחים רשמיים (SEC) ו-Finnhub. הציון מחושב לפי כללים קבועים, ולא המלצה.</p>
        </>
      ) : null}
    </Card>
  );
}

export function CryptoFlagsCard({ data }: { data: AssetIntelPayload }) {
  return (
    <Card>
      <SectionTitle icon={<FlagIcon className="size-4 text-accent" />}>דגלים אדומים</SectionTitle>
      <FlagsView r={cryptoFlags(data)} />
    </Card>
  );
}
