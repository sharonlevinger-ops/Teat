"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BellRing, BookOpen, Briefcase, CalendarDays, ClipboardList, Gauge, Scale } from "lucide-react";
import type { WatchlistEntry } from "@/types/assetIntel";
import { earningsSymbolsFor, useEarnings } from "@/hooks/useEarnings";
import { useFx } from "@/hooks/useFx";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { useSummaries } from "@/hooks/useSummaries";
import { useWatchlist } from "@/hooks/useWatchlist";
import { daysLabelHe, daysUntil } from "@/lib/dates";
import { MIN_SAMPLE, decisionQuality, type QualityPart } from "@/lib/decisionQuality";
import { deltaClass, formatPct, formatPrice } from "@/lib/format";
import { JOURNAL_ACTION_HE, dueEntries, useJournal } from "@/lib/journal";
import { buildPortfolio, usePositions } from "@/lib/portfolio";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import type { AlertEvent } from "@/lib/thresholdAlerts";
import { Card, SectionTitle, Skeleton } from "./ui";

const BENCH: WatchlistEntry[] = [
  { ticker: "BTC", asset_type: "crypto", name: "ביטקוין", added_at: 0 },
  { ticker: "SPY", asset_type: "equity", name: "S&P 500", added_at: 0 },
];
const WEEK_MS = 7 * 86400_000;
const EMPTY_HISTORY: AlertEvent[] = [];

/** Weekly review: how each asset did over the week vs Bitcoin / the S&P 500, the portfolio's week, alerts, journal, earnings ahead. */
export function WeeklyReviewView() {
  const { list } = useWatchlist();
  const [positions] = usePositions();
  const [journal] = useJournal();
  const [history] = useStoredState<AlertEvent[]>(STORAGE_KEYS.alertHistory, EMPTY_HISTORY);
  const { quotes } = useLiveMarket();
  const fx = useFx();
  const assets = useMemo(() => list.filter((e) => e.asset_type !== "sector"), [list]);
  const withBench = useMemo(() => {
    const keys = new Set(assets.map((e) => `${e.asset_type}:${e.ticker}`));
    return [...assets, ...BENCH.filter((b) => !keys.has(`${b.asset_type}:${b.ticker}`))];
  }, [assets]);
  const { summaries, loading, keyOf } = useSummaries(withBench);
  const { upcoming } = useEarnings(earningsSymbolsFor(list, positions));

  const ch7 = (e: Pick<WatchlistEntry, "asset_type" | "ticker">) => summaries[keyOf(e)]?.change_7d_pct ?? null;
  const btc = ch7(BENCH[0]);
  const spy = ch7(BENCH[1]);

  const rows = assets
    .map((e) => {
      const c = ch7(e);
      const bench = e.asset_type === "crypto" ? btc : spy;
      return { e, c, vs: c !== null && bench !== null ? c - bench : null };
    })
    .sort((a, b) => (b.c ?? -999) - (a.c ?? -999));

  const { rows: posRows, totals } = useMemo(() => buildPortfolio(positions, (t) => quotes[t]), [positions, quotes]);
  const weekValueChange = posRows.reduce((s, r) => {
    const c = summaries[`${r.asset_type}:${r.ticker}`]?.change_7d_pct;
    return r.value !== null && typeof c === "number" ? s + (r.value - r.value / (1 + c / 100)) : s;
  }, 0);
  const weekPct = totals.value > 0 && totals.value - weekValueChange > 0 ? (weekValueChange / (totals.value - weekValueChange)) * 100 : null;
  const rate = fx?.rate ?? null;

  const since = Date.now() - WEEK_MS;
  const alertsThisWeek = history.filter((h) => h.triggered_at >= since);
  const journalThisWeek = journal.filter((j) => j.created_at >= since);
  const due = dueEntries(journal);
  const quality = useMemo(
    () => decisionQuality(journal, (t) => quotes[t]?.price ?? Object.values(summaries).find((x) => x.ticker === t)?.last_close ?? null),
    [journal, quotes, summaries],
  );
  const earningsNextWeek = upcoming.filter((u) => daysUntil(u.next_date!) <= 7);

  return (
    <main className="pt-4">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-bold">
        <ClipboardList className="size-6 text-accent" /> הסקירה השבועית
      </h1>
      <p className="mb-3 text-sm text-muted">השבוע האחרון במבט אחד: מי עשה יותר טוב מהשוק, מה קרה בתיק ומה מחכה לבדיקה.</p>

      <div className="space-y-3">
        <Card>
          <SectionTitle icon={<Scale className="size-4 text-accent" />}>השוק השבוע</SectionTitle>
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-card-2 p-2.5">
              <div className="text-xs text-muted">ביטקוין</div>
              <div className={`num text-lg font-bold ${deltaClass(btc)}`}>{formatPct(btc, 1)}</div>
            </div>
            <div className="rounded-xl bg-card-2 p-2.5">
              <div className="text-xs text-muted">S&amp;P 500</div>
              <div className={`num text-lg font-bold ${deltaClass(spy)}`}>{formatPct(spy, 1)}</div>
            </div>
          </div>
        </Card>

        {posRows.length ? (
          <Card>
            <SectionTitle icon={<Briefcase className="size-4 text-accent" />} hint={<Link href="/portfolio" className="text-accent">לתיק</Link>}>
              התיק השבוע
            </SectionTitle>
            <div className={`num text-2xl font-bold ${deltaClass(weekValueChange)}`}>
              {weekValueChange >= 0 ? "+" : "-"}
              {rate ? formatPrice(Math.abs(weekValueChange) * rate, "₪") : formatPrice(Math.abs(weekValueChange))} <span className="text-base">({formatPct(weekPct, 1)})</span>
            </div>
            <p className="mt-1 text-xs text-muted">לפי השינוי השבועי של כל נכס בתיק ושווי ההחזקה היום.</p>
          </Card>
        ) : null}

        <Card>
          <SectionTitle icon={<Scale className="size-4 text-accent" />} hint="מול ביטקוין / S&P 500">
            הנכסים שלי השבוע
          </SectionTitle>
          {loading && rows.every((r) => r.c === null) ? (
            <Skeleton className="h-40" />
          ) : (
            <ul className="divide-y divide-line">
              {rows.map(({ e, c, vs }) => (
                <li key={keyOf(e)}>
                  <Link href={`/asset/${encodeURIComponent(e.ticker)}?type=${e.asset_type}`} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <span className="min-w-0 truncate">{e.name}</span>
                    <span className="flex shrink-0 items-baseline gap-3">
                      <span className={`num font-medium ${deltaClass(c)}`}>{formatPct(c, 1)}</span>
                      <span className={`num w-24 text-end text-xs ${deltaClass(vs)}`}>
                        {vs === null ? "" : vs >= 0 ? `ניצח ב-${vs.toFixed(1)}` : `פיגר ב-${Math.abs(vs).toFixed(1)}`}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-xs text-muted">&quot;ניצח ב-X&quot; = כמה נקודות אחוז יותר מהמדד (קריפטו מול ביטקוין, מניות מול S&amp;P 500).</p>
        </Card>

        {journal.length ? <DecisionQualityCard q={quality} /> : null}

        {due.length || journalThisWeek.length ? (
          <Card>
            <SectionTitle icon={<BookOpen className="size-4 text-accent" />}>יומן החלטות</SectionTitle>
            {due.length ? (
              <ul className="mb-2 space-y-1.5">
                {due.map((j) => (
                  <li key={j.id}>
                    <Link href={`/asset/${encodeURIComponent(j.ticker)}?type=${j.asset_type}`} className="block rounded-lg border border-amber-400/40 bg-amber-400/5 px-2.5 py-2 text-sm">
                      לבדוק שוב: {JOURNAL_ACTION_HE[j.action]} {j.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            {journalThisWeek.length ? <p className="text-xs text-muted">השבוע נרשמו {journalThisWeek.length} החלטות חדשות.</p> : null}
          </Card>
        ) : null}

        <Card>
          <SectionTitle icon={<BellRing className="size-4 text-accent" />}>התראות השבוע</SectionTitle>
          {alertsThisWeek.length ? (
            <ul className="space-y-1 text-xs">
              {alertsThisWeek.slice(0, 8).map((h) => (
                <li key={h.id} className="rounded-lg bg-card-2 px-2 py-1.5">
                  {h.message_he}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">לא היו התראות השבוע.</p>
          )}
        </Card>

        {earningsNextWeek.length ? (
          <Card>
            <SectionTitle icon={<CalendarDays className="size-4 text-accent" />} hint={<Link href="/earnings" className="text-accent">ללוח</Link>}>
              דוחות בשבוע הבא
            </SectionTitle>
            <ul className="space-y-1 text-sm">
              {earningsNextWeek.map((e) => (
                <li key={e.ticker} className="flex justify-between">
                  <span>{e.name ?? e.ticker}</span>
                  <span className="text-muted">{daysLabelHe(daysUntil(e.next_date!))}</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </main>
  );
}

function QualityRow({ label, explain, p }: { label: string; explain: string; p: QualityPart }) {
  return (
    <li className="rounded-lg bg-card-2 px-2.5 py-2">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="num font-semibold">{p.pct !== null ? `${p.pct}%` : "—"}</span>
      </div>
      <p className="mt-0.5 text-xs text-muted">
        {p.total ? `${p.hits} מתוך ${p.total}. ` : ""}
        {p.pct === null ? `צריך לפחות ${MIN_SAMPLE} החלטות כדי לחשב.` : explain}
      </p>
    </li>
  );
}

/** Decision quality from the journal: direction, exit plans and on-time reviews. */
function DecisionQualityCard({ q }: { q: ReturnType<typeof decisionQuality> }) {
  const tone = q.score === null ? "text-muted" : q.score >= 70 ? "text-emerald-300" : q.score >= 40 ? "text-amber-300" : "text-rose-300";
  return (
    <Card>
      <SectionTitle icon={<Gauge className="size-4 text-accent" />} hint="מתוך יומן ההחלטות">
        ציון איכות ההחלטות
      </SectionTitle>
      <div className="flex items-baseline gap-2">
        <span className={`num text-3xl font-bold ${tone}`}>{q.score ?? "—"}</span>
        <span className="text-xs text-muted">{q.score === null ? "עוד אין מספיק החלטות ביומן" : "מתוך 100"}</span>
      </div>
      <ul className="mt-2 space-y-1.5">
        <QualityRow label="בכיוון הנכון" explain="החלטות בנות שבוע לפחות שהמחיר הלך בכיוון שלהן." p={q.direction} />
        <QualityRow label="עם תוכנית יציאה" explain="החלטות שנכתב להן מחיר שבו התזה נשברת, או יעד." p={q.plan} />
        <QualityRow label="בדיקה חוזרת בזמן" explain="תזכורות שבדקת עד 3 ימים אחרי שהגיעו." p={q.on_time} />
      </ul>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        הציון הוא ממוצע של החלקים שאפשר לחשב. כיוון המחיר תלוי גם במזל. תוכנית יציאה ובדיקה בזמן הם החלקים שבשליטתך.
      </p>
    </Card>
  );
}
