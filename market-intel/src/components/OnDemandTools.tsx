"use client";

import { useMemo, useState } from "react";
import { Calculator, Check, Copy, FileText, UserRoundSearch, WandSparkles } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import type { CompanyPayload } from "@/types/company";
import { managementReport, money } from "@/lib/company/analysis";
import { defaultScenarios, impliedGrowth, runDcf, type ScenarioInputs, type ScenarioKey } from "@/lib/company/dcf";
import { companyMetrics, periodHe } from "@/lib/company/metrics";
import { claudePrompt, fullReport, reportAsText } from "@/lib/company/report";
import { formatDateHe, formatPct, formatPrice } from "@/lib/format";
import { ExtLink } from "./CompanyPanel";
import { Card, SectionTitle, Segmented, Sheet } from "./ui";

type Tool = "report" | "management" | "dcf";

function CopyButton({ text, label, icon }: { text: string; label: string; icon?: React.ReactNode }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("ok");
    } catch {
      setState("fail");
    }
    window.setTimeout(() => setState("idle"), 2500);
  };
  return (
    <button onClick={() => void copy()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-card px-3 text-sm">
      {state === "ok" ? <Check className="size-4 text-emerald-300" /> : (icon ?? <Copy className="size-4" />)}
      {state === "ok" ? "הועתק" : state === "fail" ? "ההעתקה נחסמה בדפדפן" : label}
    </button>
  );
}

function FullReport({ data, company, name }: { data: AssetIntelPayload; company: CompanyPayload | null; name: string }) {
  const sections = useMemo(() => fullReport(data, company), [data, company]);
  return (
    <div className="space-y-4">
      {sections.map((s) => (
        <section key={s.title}>
          <h3 className="flex items-center gap-2 font-semibold">
            {s.title}
            <span className={`rounded-full px-2 py-0.5 text-xs font-normal ${s.kind === "fact" ? "bg-sky-500/15 text-sky-300" : "bg-amber-400/15 text-amber-200"}`}>{s.kind === "fact" ? "עובדות" : "הערכה"}</span>
          </h3>
          <ul className="mt-1 list-disc space-y-1 ps-5 text-sm leading-relaxed">
            {s.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
      ))}
      <div className="space-y-2">
        <CopyButton text={reportAsText(name, data.ticker, sections)} label="העתקת הדוח" />
        <CopyButton text={claudePrompt("report", name, data.ticker, sections)} label="העתקת שאלה ל-Claude להעמקה" icon={<WandSparkles className="size-4" />} />
        {data.asset_type === "equity" ? <CopyButton text={claudePrompt("call", name, data.ticker, sections)} label="העתקת שאלה על שיחת הדוחות" icon={<WandSparkles className="size-4" />} /> : null}
      </div>
      <p className="text-xs leading-relaxed text-muted">מדביקים את השאלה בצ&apos;אט עם Claude, והוא מחפש ברשת ומשלים מה שאין כאן, כמו שיחת הדוחות. המידע הוא ללמידה, לא המלצת השקעה.</p>
    </div>
  );
}

function Management({ data, company, name }: { data: AssetIntelPayload; company: CompanyPayload; name: string }) {
  const r = managementReport(company);
  return (
    <div className="space-y-4">
      <div className="rounded-xl bg-card p-3 text-center">
        <p className="text-3xl font-bold">
          <bdi className="num">{r.score ?? "?"}</bdi> <span className="text-base font-normal text-muted">מתוך 5</span>
        </p>
        <p className="text-sm text-muted">{r.score === null ? "אין מספיק נתונים לציון" : "לפי מה שאפשר למדוד במספרים"}</p>
      </div>
      <ul className="divide-y divide-line">
        {r.parts.map((p) => (
          <li key={p.label} className="py-2.5">
            <div className="flex justify-between text-sm font-medium">
              <span>{p.label}</span>
              <bdi className="num">{p.score === null ? "—" : p.score.toFixed(1)}</bdi>
            </div>
            <p className="text-sm leading-relaxed text-muted">{p.text}</p>
          </li>
        ))}
      </ul>
      {r.notes.map((n) => (
        <p key={n} className="text-sm leading-relaxed text-muted">
          {n}
        </p>
      ))}
      {r.proxy_url ? <ExtLink href={r.proxy_url}>המסמך לבעלי המניות: שכר והנהלה</ExtLink> : null}
      <CopyButton text={claudePrompt("management", name, data.ticker, fullReport(data, company))} label="העתקת שאלה ל-Claude על ההנהלה" icon={<WandSparkles className="size-4" />} />
    </div>
  );
}

const SC_HE: Record<ScenarioKey, string> = { bull: "אופטימי", base: "ריאלי", bear: "זהיר" };
const FIELDS: Array<{ k: keyof ScenarioInputs; label: string; hint: string; min: number; max: number }> = [
  { k: "growth", label: "צמיחה בשנה הראשונה", hint: "יורדת בהדרגה במשך 10 שנים", min: -20, max: 80 },
  { k: "margin_target", label: "תזרים חופשי מההכנסות בעוד 10 שנים", hint: "כמה מזומן נשאר מכל 100$ הכנסות", min: 0, max: 50 },
  { k: "wacc", label: "ריבית היוון (WACC)", hint: "התשואה שמשקיעים דורשים. גבוהה יותר = שווי נמוך יותר", min: 5, max: 18 },
  { k: "terminal", label: "צמיחה לטווח ארוך", hint: "אחרי שנה 10. בדרך כלל 2–3", min: 0, max: 4 },
];

function Dcf({ data, company, price }: { data: AssetIntelPayload; company: CompanyPayload; price: number | null }) {
  const m = companyMetrics(company.financials);
  const cap = data.profile.market_cap;
  // Shares behind the current market value include recent changes and splits; the report's count is the backup.
  const quote = data.valuation.current_price;
  const shares = cap !== null && quote ? cap / quote : (m?.diluted_shares ?? null);
  const defaults = useMemo(() => (m ? defaultScenarios(m, data.fundamentals?.beta ?? null) : null), [m?.as_of, data.fundamentals?.beta]); // eslint-disable-line react-hooks/exhaustive-deps
  const [edits, setEdits] = useState<Partial<Record<ScenarioKey, Partial<ScenarioInputs>>>>({});
  const [key, setKey] = useState<ScenarioKey>("base");
  if (!m || !defaults || !m.revenue || !shares) return <p className="text-sm text-muted">חסרים נתונים (הכנסות או מספר מניות), ולכן אי אפשר לחשב.</p>;
  if (m.currency !== "USD") return <p className="text-sm text-muted">החברה מדווחת ב-{m.currency} והמניה נסחרת בדולרים. החישוב לא זמין, כדי לא לערבב מטבעות.</p>;

  const inputs = (k: ScenarioKey): ScenarioInputs => ({ ...defaults[k], ...edits[k] });
  const base = { revenue: (m.revenue * 12) / m.months, margin_now: m.fcf_margin ?? 0, net_cash: m.net_cash ?? 0, shares, dilution: Math.min(5, Math.max(0, m.share_growth ?? 0)) };
  const run = (k: ScenarioKey, over: Partial<ScenarioInputs> = {}) => runDcf({ ...base, ...inputs(k), ...over });
  const cur = inputs(key);
  const res = run(key);
  const implied = price !== null ? impliedGrowth({ ...base, ...inputs("base") }, price) : null;
  const vs = (v: number) => (price ? formatPct((v / price - 1) * 100, 0) : "—");

  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted">כמה שווה החברה לפי המזומן שהיא אמורה לייצר בעתיד. ההנחות הן נקודת התחלה: שנו אותן ותראו כמה התוצאה רגישה.</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        {(["bear", "base", "bull"] as const).map((k) => {
          const r = run(k);
          return (
            <div key={k} className="rounded-xl bg-card p-2">
              <p className="text-xs text-muted">{SC_HE[k]}</p>
              <p className="num font-bold">{r ? formatPrice(r.per_share) : "—"}</p>
              <p className="num text-xs text-muted">{r ? vs(r.per_share) : ""}</p>
            </div>
          );
        })}
      </div>
      <p className="text-center text-xs text-muted">
        שווי מחושב למניה, והפער מהמחיר היום ({formatPrice(price)})
      </p>
      {price !== null ? (
        <p className="rounded-xl bg-card p-3 text-sm leading-relaxed">
          {implied !== null
            ? `מה המחיר היום מניח: צמיחה של כ-${implied.toFixed(0)}% בשנה הראשונה, לפי שאר ההנחות בתרחיש הריאלי. בפועל ההכנסות ${m.revenue_growth === null ? "לא ידועות" : m.revenue_growth >= 0 ? `צמחו ב-${m.revenue_growth.toFixed(0)}%` : `ירדו ב-${Math.abs(m.revenue_growth).toFixed(0)}%`} בשנה האחרונה.`
            : "המחיר היום מחוץ לטווח שהמודל יכול להסביר, גם עם צמיחה קיצונית. זה קורה בחברות צעירות, שהשווי שלהן תלוי בעתיד רחוק."}
        </p>
      ) : null}
      <div>
        <Segmented ariaLabel="תרחיש לעריכה" value={key} onChange={setKey} options={(["bear", "base", "bull"] as const).map((k) => ({ value: k, label: SC_HE[k] }))} />
        <div className="mt-3 space-y-3">
          {FIELDS.map((f) => (
            <label key={f.k} className="block text-sm">
              <span className="flex justify-between">
                {f.label}
                <bdi className="num font-medium">{cur[f.k]}%</bdi>
              </span>
              <input
                type="range"
                min={f.min}
                max={f.max}
                step={0.5}
                value={cur[f.k]}
                onChange={(e) => setEdits((p) => ({ ...p, [key]: { ...p[key], [f.k]: Number(e.target.value) } }))}
                className="h-11 w-full accent-[#5b8cff]"
              />
              <span className="block text-xs text-muted">{f.hint}</span>
            </label>
          ))}
        </div>
        {edits[key] ? (
          <button onClick={() => setEdits((p) => ({ ...p, [key]: undefined }))} className="mt-1 min-h-11 text-sm text-accent">
            חזרה להנחות ההתחלה
          </button>
        ) : null}
      </div>
      <div>
        <p className="mb-1 text-sm font-medium">כמה התוצאה רגישה ({SC_HE[key]})</p>
        <table className="w-full overflow-hidden rounded-xl text-center text-sm">
          <thead className="bg-card text-xs text-muted">
            <tr>
              <th className="p-2 font-normal">ריבית היוון</th>
              {[-5, 0, 5].map((d) => (
                <th key={d} className="p-2 font-normal">
                  צמיחה <bdi className="num">{(cur.growth + d).toFixed(0)}%</bdi>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {[-1, 0, 1].map((w) => (
              <tr key={w}>
                <td className="num p-2 text-muted">{(cur.wacc + w).toFixed(1)}%</td>
                {[-5, 0, 5].map((d) => {
                  const r = run(key, { wacc: cur.wacc + w, growth: cur.growth + d });
                  return (
                    <td key={d} className={`num p-2 ${w === 0 && d === 0 ? "font-bold" : ""}`}>
                      {r ? formatPrice(r.per_share) : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {res ? `${Math.round(res.terminal_share * 100)}% מהשווי מגיע מאחרי שנה 10, כלומר מהעתיד הרחוק. ` : ""}
        בסיס: הכנסות {money(m.revenue)}, תזרים חופשי {money(m.fcf)} ({periodHe(m)}{m.months === 3 ? ", כפול 4" : ""})
        {m.net_cash !== null ? `, ${m.net_cash >= 0 ? "קופה נטו" : "חוב נטו"} ${money(Math.abs(m.net_cash))}` : ", בלי נתון חוב"}, לפי דוחות עד {formatDateHe(m.as_of)}. תגמול במניות לא מנוכה, ולכן השווי עלול לצאת גבוה מדי. זה תרגיל בהנחות, לא מחיר יעד ולא המלצה.
      </p>
    </div>
  );
}

const TITLE: Record<Tool, string> = { report: "דוח מלא", management: "איכות ההנהלה", dcf: "הערכת שווי (DCF)" };

/** Deep tools that open only when asked for. */
export function OnDemandTools({ data, company, price, name }: { data: AssetIntelPayload; company: CompanyPayload | null; price: number | null; name: string }) {
  const [open, setOpen] = useState<Tool | null>(null);
  const deep = data.asset_type === "equity" && !!company?.applicable;
  const btn = "flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-xl bg-card-2 px-2 text-sm";
  return (
    <Card>
      <SectionTitle hint="נפתח בלחיצה">להעמיק</SectionTitle>
      <div className="flex gap-2">
        <button onClick={() => setOpen("report")} className={btn}>
          <FileText className="size-5 text-accent" /> דוח מלא
        </button>
        {deep ? (
          <>
            <button onClick={() => setOpen("management")} className={btn}>
              <UserRoundSearch className="size-5 text-accent" /> הנהלה
            </button>
            <button onClick={() => setOpen("dcf")} className={btn}>
              <Calculator className="size-5 text-accent" /> שווי (DCF)
            </button>
          </>
        ) : null}
      </div>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? `${TITLE[open]}: ${name}` : ""}>
        {open === "report" ? <FullReport data={data} company={company} name={name} /> : null}
        {open === "management" && company ? <Management data={data} company={company} name={name} /> : null}
        {open === "dcf" && company ? <Dcf data={data} company={company} price={price} /> : null}
      </Sheet>
    </Card>
  );
}
