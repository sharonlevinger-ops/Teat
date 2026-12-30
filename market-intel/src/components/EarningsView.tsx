"use client";

import Link from "next/link";
import { useState } from "react";
import { CalendarDays } from "lucide-react";
import type { EarningsInfo } from "@/types/assetIntel";
import { earningsSymbolsFor, useEarnings } from "@/hooks/useEarnings";
import { useWatchlist } from "@/hooks/useWatchlist";
import { useCompany } from "@/hooks/useCompany";
import { usePositions } from "@/lib/portfolio";
import { daysLabelHe, daysUntil, isoDateHe as dateHe } from "@/lib/dates";
import { CalendarSubscribe } from "./CalendarSubscribe";
import { ReportView } from "./CompanyPanel";
import { Card, Skeleton } from "./ui";

const TIME_HE: Record<EarningsInfo["time"], string> = {
  pre_market: "לפני פתיחת המסחר",
  after_hours: "אחרי סגירת המסחר",
  unknown: "שעה לא ידועה",
};

const BASIS_HE: Record<EarningsInfo["date_basis"], { label: string; cls: string }> = {
  vendor: { label: "תאריך מאושר", cls: "bg-emerald-500/15 text-emerald-300" },
  vendor_estimate: { label: "תאריך משוער", cls: "bg-amber-400/15 text-amber-200" },
  projected: { label: "הערכה שלנו", cls: "bg-slate-500/20 text-slate-300" },
  none: { label: "", cls: "" },
};

export function EarningsView() {
  const { list } = useWatchlist();
  const [positions] = usePositions();
  const symbols = earningsSymbolsFor(list, positions);
  const { items, upcoming, loading, error, missing } = useEarnings(symbols);
  const held = new Set(Object.entries(positions).filter(([, p]) => p.units > 0).map(([k]) => k.split(":")[1]));
  const notApplicable = items.filter((i) => !i.applicable);
  const noDate = items.filter((i) => i.applicable && !i.next_date);

  const groups: Array<{ title: string; rows: EarningsInfo[] }> = [
    { title: "בשבוע הקרוב", rows: upcoming.filter((i) => daysUntil(i.next_date!) <= 7) },
    { title: "בחודש הקרוב", rows: upcoming.filter((i) => daysUntil(i.next_date!) > 7 && daysUntil(i.next_date!) <= 31) },
    { title: "בהמשך", rows: upcoming.filter((i) => daysUntil(i.next_date!) > 31) },
  ];

  return (
    <main className="pt-4">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold">
        <CalendarDays className="size-6 text-accent" /> לוח דוחות כספיים
      </h1>
      <p className="mb-3 text-sm text-muted">מתי כל חברה שאתם עוקבים אחריה מפרסמת תוצאות. סביב דוח המחיר זז בדרך כלל בחדות.</p>
      {symbols.length > 0 ? <CalendarSubscribe /> : null}

      {symbols.length === 0 ? (
        <Card>
          <p className="text-sm">אין מניות ברשימה או בתיק. מוסיפים מניות, והדוחות שלהן יופיעו כאן.</p>
        </Card>
      ) : loading && items.length === 0 ? (
        <div className="space-y-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : (
        <div className="space-y-4">
          {error && items.length === 0 ? (
            <Card>
              <p className="text-sm text-rose-300" role="status">
                {error}
              </p>
            </Card>
          ) : null}
          {!error && missing.length ? (
            <p className="text-sm text-amber-200" role="status">
              מקור הדוחות לא זמין כרגע עבור <bdi className="num">{missing.join(", ")}</bdi>. ננסה שוב בעוד כמה דקות.
            </p>
          ) : null}
          {!error && !loading && upcoming.length === 0 && missing.length === 0 && noDate.length === 0 ? (
            <Card>
              <p className="text-sm">אין כרגע מועדי דוחות ידועים למניות שלך.</p>
            </Card>
          ) : null}
          {groups.map((g) =>
            g.rows.length ? (
              <section key={g.title}>
                <h2 className="mb-2 text-sm font-semibold text-muted">{g.title}</h2>
                <ul className="space-y-2">
                  {g.rows.map((e) => (
                    <EarningsRow key={e.ticker} e={e} held={held.has(e.ticker)} />
                  ))}
                </ul>
              </section>
            ) : null,
          )}
          {noDate.length ? (
            <p className="text-xs text-muted">
              אין עדיין תאריך דוח ידוע: <bdi className="num">{noDate.map((i) => i.ticker).join(", ")}</bdi>
            </p>
          ) : null}
          {notApplicable.length ? (
            <p className="text-xs text-muted">
              אין דוחות לקרנות סל: <bdi className="num">{notApplicable.map((i) => i.ticker).join(", ")}</bdi>
            </p>
          ) : null}
          <p className="text-xs leading-relaxed text-muted">
            מקור: Finnhub, ובגיבוי Nasdaq (נתוני Zacks). &quot;תאריך משוער&quot; הוא הערכה של ספק הנתונים, ו&quot;הערכה שלנו&quot; היא הדוח הקודם ועוד כ-3 חודשים. החברה עשויה לשנות את התאריך. רוצים תזכורת יום לפני? מפעילים
            התראות בהגדרות.
          </p>
        </div>
      )}
    </main>
  );
}

function EarningsRow({ e, held }: { e: EarningsInfo; held: boolean }) {
  const d = daysUntil(e.next_date!);
  const basis = BASIS_HE[e.date_basis];
  const last = e.last_report;
  return (
    <li className="rounded-2xl border border-line bg-card p-3">
      <Link href={`/asset/${encodeURIComponent(e.ticker)}?type=equity`} className="flex gap-3">
        <div className={`flex w-16 shrink-0 flex-col items-center justify-center rounded-xl ${d <= 1 ? "bg-amber-400/15 text-amber-200" : "bg-card-2"}`}>
          <span className="text-sm font-bold">{daysLabelHe(d)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-1.5">
            <span className="font-medium">{e.name ?? e.ticker}</span>
            <span className="num text-xs text-muted">{e.ticker}</span>
            {held ? <span className="rounded-full bg-accent/20 px-1.5 text-xs text-accent">בתיק</span> : null}
          </div>
          <div className="text-xs text-muted">
            {dateHe(e.next_date!)} · {TIME_HE[e.time]}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            {basis.label ? <span className={`rounded-full px-1.5 py-0.5 ${basis.cls}`}>{basis.label}</span> : null}
            {e.eps_forecast !== null ? (
              <span className="text-muted">
                צפי רווח למניה: <bdi className="num">${e.eps_forecast.toFixed(2)}</bdi>
              </span>
            ) : null}
          </div>
          {last && last.surprise_pct !== null ? (
            <p className="mt-1 text-xs text-muted">
              בדוח הקודם ({dateHe(last.date)}):{" "}
              {Math.abs(last.surprise_pct) < 0.05 ? (
                "עמדה בדיוק בצפי"
              ) : (
                <>
                  {last.surprise_pct > 0 ? "עקפה את הצפי" : "פספסה את הצפי"} ב-<bdi className="num">{Math.abs(last.surprise_pct).toFixed(1)}%</bdi>
                </>
              )}
            </p>
          ) : null}
        </div>
      </Link>
      <LastReport ticker={e.ticker} />
    </li>
  );
}

/** "מה היה בדוח האחרון?": loads the breakdown only when opened. */
function LastReport({ ticker }: { ticker: string }) {
  const [open, setOpen] = useState(false);
  const { data, loading, error, retry } = useCompany(open ? ticker : null);
  return (
    <div className="mt-2 border-t border-line pt-1">
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="min-h-11 text-sm text-accent">
        {open ? "לסגור" : "מה היה בדוח האחרון?"}
      </button>
      {!open ? null : loading ? (
        <Skeleton className="h-40" />
      ) : error ? (
        <button onClick={retry} className="min-h-11 text-sm text-rose-300">
          {error} לחצו כדי לנסות שוב.
        </button>
      ) : data?.applicable ? (
        <ReportView c={data} />
      ) : data ? (
        <p className="text-sm text-muted">אין דוח שאפשר לנתח.</p>
      ) : null}
    </div>
  );
}
