"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { BellRing, BookOpen, CalendarDays, CheckCircle2, Flag, Scale, Target, TrendingDown, TrendingUp, Zap } from "lucide-react";
import type { AssetSummary, WatchlistEntry } from "@/types/assetIntel";
import { earningsSymbolsFor, useEarnings } from "@/hooks/useEarnings";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { exitHit, type AlertEvent } from "@/lib/alertRules";
import { daysLabelHe, daysUntil } from "@/lib/dates";
import { formatPct, formatPrice, relativeTimeHe } from "@/lib/format";
import { useMoveReasons } from "@/hooks/useMoveReasons";
import { useMoveExplain } from "@/hooks/useMoveExplain";
import { dueEntries, useJournal } from "@/lib/journal";
import { buildPortfolio, isYearEndWindow, lossOffset, usePositions } from "@/lib/portfolio";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { Card, Sheet } from "./ui";

type Icon = "exit" | "target" | "unusual_up" | "unusual_down" | "floor" | "ceiling" | "alert" | "earnings" | "journal" | "tax";

interface Item {
  id: string;
  href: string;
  icon: Icon;
  text: string;
  /** Lower comes first. */
  rank: number;
  /** Unusual moves: ticker to look up a recent headline for. */
  /** Grouped floor/ceiling line: the assets behind it, shown when it is tapped. */
  group?: Array<{ href: string; text: string }>;
  reasonFor?: { ticker: string; type: "crypto" | "equity"; change: number; usualPct: number | null; beta: number | null };
}

const ICONS: Record<Icon, React.ReactNode> = {
  exit: <Flag className="size-4 shrink-0 text-rose-300" />,
  target: <Target className="size-4 shrink-0 text-emerald-300" />,
  unusual_up: <Zap className="size-4 shrink-0 text-emerald-300" />,
  unusual_down: <Zap className="size-4 shrink-0 text-rose-300" />,
  floor: <TrendingDown className="size-4 shrink-0 text-rose-300" />,
  ceiling: <TrendingUp className="size-4 shrink-0 text-emerald-300" />,
  alert: <BellRing className="size-4 shrink-0 text-amber-300" />,
  earnings: <CalendarDays className="size-4 shrink-0 text-sky-300" />,
  journal: <BookOpen className="size-4 shrink-0 text-accent" />,
  tax: <Scale className="size-4 shrink-0 text-amber-300" />,
};

/** A move this many times the usual daily move counts as unusual. */
const UNUSUAL_MULTIPLE = 2;
/** Fallback when a stored summary has no volatility yet (older cache): fixed % per asset class. */
const FALLBACK_UNUSUAL_PCT = { crypto: 8, equity: 4 } as const;
const EARNINGS_DAYS = 7;

interface LevelRow {
  e: WatchlistEntry;
  href: string;
  text: string;
}
const EMPTY_HISTORY: AlertEvent[] = [];

const hrefFor = (e: { ticker: string; asset_type: string }) => `/asset/${encodeURIComponent(e.ticker)}?type=${e.asset_type}`;
const pctAbs = (v: number) => formatPct(Math.abs(v), 1).replace("+", "");

/**
 * "מה דורש תשומת לב היום": one list of what needs a decision now: journal exit conditions that were met,
 * unusual moves (relative to each asset's own volatility), floor/ceiling breaks, alerts that fired today,
 * earnings this week, journal reviews due and the year-end loss-offset window.
 */
export function AttentionCard({ list, summaries }: { list: WatchlistEntry[]; summaries: Record<string, AssetSummary> }) {
  const { quotes } = useLiveMarket();
  const [history] = useStoredState<AlertEvent[]>(STORAGE_KEYS.alertHistory, EMPTY_HISTORY);
  const [journal] = useJournal();
  const [positions] = usePositions();
  const { upcoming } = useEarnings(earningsSymbolsFor(list, positions));

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    const floors: LevelRow[] = [];
    const ceilings: LevelRow[] = [];

    for (const j of journal) {
      const price = quotes[j.ticker]?.price ?? null;
      const hit = exitHit(j, price);
      if (hit === "below") out.push({ id: `jx-${j.id}`, href: hrefFor(j), icon: "exit", rank: 0, text: `${j.name} ירד מתחת ל-${formatPrice(j.exit_below ?? null)}. לפי היומן, התזה נשברה` });
      if (hit === "above") out.push({ id: `jx-${j.id}`, href: hrefFor(j), icon: "target", rank: 0, text: `${j.name} הגיע ליעד ${formatPrice(j.exit_above ?? null)}. להחליט אם לממש או להמשיך` });
    }

    for (const e of list) {
      if (e.asset_type === "sector") continue;
      const q = quotes[e.ticker];
      const s = summaries[`${e.asset_type}:${e.ticker}`];
      const price = q?.price ?? null;
      const change = q?.change_24h_pct ?? null;
      if (change !== null) {
        const limit = s?.vol_daily_pct ? UNUSUAL_MULTIPLE * s.vol_daily_pct : FALLBACK_UNUSUAL_PCT[e.asset_type];
        if (Math.abs(change) >= limit) {
          const usual = s?.vol_daily_pct ? ` (ביום רגיל: כ-${s.vol_daily_pct.toFixed(1)}%)` : "";
          out.push({
            id: `un-${e.ticker}`,
            href: hrefFor(e),
            icon: change > 0 ? "unusual_up" : "unusual_down",
            rank: 1,
            text: `${e.name} ${change > 0 ? "עלה" : "ירד"} ${pctAbs(change)} ביממה, תנועה חריגה${usual}`,
            reasonFor: { ticker: e.ticker, type: e.asset_type, change, usualPct: s?.vol_daily_pct ?? null, beta: s?.beta ?? null },
          });
        }
      }
      if (price !== null && s?.support && price < s.support) {
        floors.push({ e, href: hrefFor(e), text: `${e.name} מתחת לרצפה ${formatPrice(s.support)} (עכשיו ${formatPrice(price)})` });
      } else if (price !== null && s?.resistance && price > s.resistance) {
        ceilings.push({ e, href: hrefFor(e), text: `${e.name} מעל התקרה ${formatPrice(s.resistance)} (עכשיו ${formatPrice(price)})` });
      }
    }

    // Several assets past their floor/ceiling at once (common when the whole market moves): one line each, not one per asset.
    const levelKinds: Array<{ rows: LevelRow[]; icon: "floor" | "ceiling"; id: string; verb: string }> = [
      { rows: floors, icon: "floor", id: "fl", verb: "מתחת לרצפה" },
      { rows: ceilings, icon: "ceiling", id: "ce", verb: "מעל התקרה" },
    ];
    for (const k of levelKinds) {
      if (k.rows.length === 1) out.push({ id: `${k.id}-${k.rows[0].e.ticker}`, href: k.rows[0].href, icon: k.icon, rank: 2, text: k.rows[0].text });
      else if (k.rows.length > 1) {
        const types = new Set(k.rows.map((r) => r.e.asset_type));
        const noun = types.size === 1 ? (types.has("crypto") ? "מטבעות" : "מניות") : "נכסים";
        const names = k.rows.slice(0, 4).map((r) => r.e.name).join(", ");
        out.push({
          id: `${k.id}-group`,
          href: "/",
          icon: k.icon,
          rank: 2,
          text: `${k.rows.length} ${noun} ${k.verb}: ${names}${k.rows.length > 4 ? ` ועוד ${k.rows.length - 4}` : ""}`,
          group: k.rows.map((r) => ({ href: r.href, text: r.text })),
        });
      }
    }
    const levelTickers = new Set([...floors, ...ceilings].map((r) => r.e.ticker));

    const startOfDay = new Date().setHours(0, 0, 0, 0);
    // A floor/ceiling alert for an asset already listed above as past its level would say the same thing twice.
    const today = history.filter((h) => h.triggered_at >= startOfDay && !(String(h.rule_id ?? "").startsWith("auto-lv:") && levelTickers.has(h.ticker)));
    for (const h of today.slice(0, 3)) {
      const e = list.find((x) => x.ticker === h.ticker);
      out.push({ id: `al-${h.id}`, href: e ? hrefFor(e) : "/", icon: "alert", rank: 3, text: h.message_he });
    }
    if (today.length > 3) out.push({ id: "al-more", href: "/", icon: "alert", rank: 3, text: `ועוד ${today.length - 3} התראות היום` });

    for (const er of upcoming.filter((u) => u.next_date && daysUntil(u.next_date) <= EARNINGS_DAYS)) {
      out.push({ id: `er-${er.ticker}`, href: "/earnings", icon: "earnings", rank: 4, text: `דוח של ${er.name ?? er.ticker} ${daysLabelHe(daysUntil(er.next_date!))}` });
    }

    for (const j of dueEntries(journal)) {
      out.push({ id: `jr-${j.id}`, href: hrefFor(j), icon: "journal", rank: 5, text: `הגיע הזמן לבדוק שוב את ההחלטה על ${j.name}` });
    }

    if (isYearEndWindow()) {
      const { rows } = buildPortfolio(positions, (t) => quotes[t]);
      const loss = lossOffset(rows, 0);
      if (loss.losers.length) {
        out.push({ id: "tax-ye", href: "/portfolio", icon: "tax", rank: 6, text: `עד 31.12 אפשר לממש הפסדים (${loss.losers.length} נכסים בהפסד) ולקזז מרווחי השנה` });
      }
    }

    return out.sort((a, b) => a.rank - b.rank);
  }, [journal, list, quotes, summaries, history, upcoming, positions]);

  const reasons = useMoveReasons(items.flatMap((it) => (it.reasonFor ? [{ ticker: it.reasonFor.ticker, type: it.reasonFor.type }] : [])));
  const [allOpen, setAllOpen] = useState(false);
  const [groupOpen, setGroupOpen] = useState<Item | null>(null);
  const startOfDay = new Date().setHours(0, 0, 0, 0);
  const todayAlerts = history.filter((h) => h.triggered_at >= startOfDay);

  return (
    <Card className={`mt-3 ${items.length ? "border-accent/30" : ""}`}>
      <h2 className="mb-2 text-sm font-semibold">מה דורש תשומת לב היום</h2>
      {items.length ? (
        <ul className="space-y-1.5">
          {items.map((it) => (
            <li key={it.id}>
              {it.group ? (
                <button onClick={() => setGroupOpen(it)} className="flex w-full items-start gap-2 rounded-lg bg-card-2 px-2.5 py-2 text-start text-sm leading-snug">
                  {ICONS[it.icon]}
                  <span className="flex-1">{it.text}</span>
                  <span className="text-xs text-accent">פירוט</span>
                </button>
              ) : it.id === "al-more" ? (
                <button onClick={() => setAllOpen(true)} className="flex w-full items-start gap-2 rounded-lg bg-card-2 px-2.5 py-2 text-start text-sm leading-snug">
                  {ICONS[it.icon]}
                  <span className="flex-1">{it.text}</span>
                  <span className="text-xs text-accent">הצגה</span>
                </button>
              ) : (
              <Link href={it.href} className="flex items-start gap-2 rounded-lg bg-card-2 px-2.5 py-2 text-sm leading-snug">
                {ICONS[it.icon]}
                <span>
                  {it.text}
                  {it.reasonFor ? <ItemReason r={it.reasonFor} /> : null}
                  {it.reasonFor && reasons[it.reasonFor.ticker] ? (
                    <span className="mt-0.5 block text-xs text-muted">
                      כותרת שאולי קשורה ({reasons[it.reasonFor.ticker]!.source}
                      {reasons[it.reasonFor.ticker]!.published_at ? `, ${relativeTimeHe(Date.parse(reasons[it.reasonFor.ticker]!.published_at!))}` : ""}):{" "}
                      <span dir="auto">{reasons[it.reasonFor.ticker]!.title}</span>
                    </span>
                  ) : it.reasonFor && it.reasonFor.ticker in reasons ? (
                    <span className="mt-0.5 block text-xs text-muted">לא נמצאה כותרת מהיממה וחצי האחרונות שמסבירה את התנועה.</span>
                  ) : null}
                </span>
              </Link>
              )}
            </li>
          ))}
        </ul>
      ) : Object.keys(quotes).length === 0 ? (
        <p className="text-sm text-muted">בודק מחירים…</p>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted">
          <CheckCircle2 className="size-4 shrink-0 text-emerald-300" aria-hidden /> הכול רגוע. אין כרגע משהו שדורש פעולה.
        </p>
      )}
      <Sheet open={groupOpen !== null} onClose={() => setGroupOpen(null)} title={groupOpen?.icon === "floor" ? "מתחת לרצפה" : "מעל התקרה"}>
        <ul className="space-y-1.5">
          {(groupOpen?.group ?? []).map((g) => (
            <li key={g.href}>
              <Link href={g.href} onClick={() => setGroupOpen(null)} className="flex items-start gap-2 rounded-lg bg-card-2 px-2.5 py-2 text-sm leading-snug">
                {groupOpen ? ICONS[groupOpen.icon] : null}
                <span>{g.text}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          {groupOpen?.icon === "floor"
            ? "רצפה = מחיר שבו קונים עצרו ירידות בעבר. כשהרבה נכסים שוברים רצפה ביחד, בדרך כלל כל השוק בירידה."
            : "תקרה = מחיר שבו מוכרים עצרו עליות בעבר. כשהרבה נכסים פורצים תקרה ביחד, בדרך כלל כל השוק בעלייה."}
        </p>
      </Sheet>
      <Sheet open={allOpen} onClose={() => setAllOpen(false)} title={`כל ההתראות היום (${todayAlerts.length})`}>
        <ul className="space-y-1.5">
          {todayAlerts.map((h) => {
            const e = list.find((x) => x.ticker === h.ticker);
            return (
              <li key={h.id}>
                <Link
                  href={e ? hrefFor(e) : "/"}
                  onClick={() => setAllOpen(false)}
                  className="flex items-start gap-2 rounded-lg bg-card-2 px-2.5 py-2 text-sm leading-snug"
                >
                  {ICONS.alert}
                  <span className="flex-1">{h.message_he}</span>
                  <span className="num shrink-0 text-xs text-muted">
                    {new Date(h.triggered_at).toLocaleTimeString("he-IL", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Sheet>
    </Card>
  );
}

/** Short "why" line under an unusual move (same reasons as the asset page, without earnings). */
function ItemReason({ r }: { r: NonNullable<Item["reasonFor"]> }) {
  const ex = useMoveExplain({ ticker: r.ticker, type: r.type, change: r.change, usualPct: r.usualPct, beta: r.beta });
  return ex ? <span className="mt-0.5 block text-xs text-amber-200">סיבה אפשרית: {ex.summary}</span> : null;
}
