"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertTriangle, Briefcase, CalendarClock, Landmark, Pencil, PieChart, Plus, Scale, Trash2 } from "lucide-react";
import type { AssetType } from "@/types/assetIntel";
import { useFx } from "@/hooks/useFx";
import { useLiveMarket } from "@/hooks/useLiveMarket";
import { useWatchlist } from "@/hooks/useWatchlist";
import { CRYPTO_ASSETS, EQUITY_ASSETS } from "@/lib/assets";
import { deltaClass, formatPct, formatPrice } from "@/lib/format";
import {
  CAPITAL_GAINS_TAX_RATE,
  buildPortfolio,
  concentrationWarnings,
  isYearEndWindow,
  lossOffset,
  usePositions,
  useTaxYear,
  type Position,
  type PositionRow,
} from "@/lib/portfolio";
import { Card, Delta, SectionTitle, Segmented, Sheet } from "./ui";

type Currency = "ILS" | "USD";

interface AssetOption {
  key: string;
  ticker: string;
  asset_type: AssetType;
  name: string;
  coingecko_id?: string;
}

const signed = (v: number, fmt: (n: number) => string) => `${v >= 0 ? "+" : "-"}${fmt(Math.abs(v))}`;

export function PortfolioView() {
  const [positions, setPositions] = usePositions();
  const { quotes } = useLiveMarket();
  const { list } = useWatchlist();
  const fx = useFx();
  const [currency, setCurrency] = useState<Currency>("ILS");
  const [editKey, setEditKey] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const { rows, totals } = useMemo(() => buildPortfolio(positions, (t) => quotes[t]), [positions, quotes]);
  const warnings = useMemo(() => concentrationWarnings(rows, totals), [rows, totals]);

  const useIls = currency === "ILS" && fx !== null;
  const rate = useIls ? fx!.rate : 1;
  const money = (usd: number | null) => (usd === null ? "—" : formatPrice(usd * rate, useIls ? "₪" : "$"));

  const options: AssetOption[] = useMemo(() => {
    const seen = new Set<string>();
    const out: AssetOption[] = [];
    const push = (o: AssetOption) => {
      if (seen.has(o.key)) return;
      seen.add(o.key);
      out.push(o);
    };
    for (const e of list) if (e.asset_type !== "sector") push({ key: `${e.asset_type}:${e.ticker}`, ticker: e.ticker, asset_type: e.asset_type, name: e.name, coingecko_id: e.coingecko_id });
    for (const m of [...CRYPTO_ASSETS, ...EQUITY_ASSETS])
      push({ key: `${m.asset_type}:${m.ticker}`, ticker: m.ticker, asset_type: m.asset_type, name: m.name_he, coingecko_id: m.coingecko_id ?? undefined });
    return out;
  }, [list]);

  const savePosition = (key: string, p: Position) => setPositions((prev) => ({ ...prev, [key]: p }));
  const deletePosition = (key: string) =>
    setPositions((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const cryptoPct = totals.value > 0 ? (totals.by_class.crypto / totals.value) * 100 : 0;

  return (
    <main className="pt-4">
      <div className="mb-3 flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Briefcase className="size-6 text-accent" /> התיק שלי
        </h1>
        <Segmented
          ariaLabel="מטבע תצוגה"
          value={currency}
          onChange={setCurrency}
          options={[
            { value: "ILS", label: "₪" },
            { value: "USD", label: "$" },
          ]}
        />
      </div>

      {rows.length === 0 ? (
        <Card>
          <p className="text-sm leading-relaxed">עוד אין נכסים בתיק. מוסיפים כל נכס שמחזיקים בפועל, עם הכמות ומחיר הקנייה הממוצע, ומקבלים שווי ורווח בזמן אמת, בשקלים ובדולרים.</p>
          <button onClick={() => setAddOpen(true)} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent-strong text-sm font-medium text-white">
            <Plus className="size-4" /> הוספת נכס לתיק
          </button>
        </Card>
      ) : (
        <div className="space-y-3">
          <Card>
            <div className="text-xs text-muted">שווי התיק</div>
            <div className="num mt-0.5 text-3xl font-bold">{totals.unpriced === rows.length ? "טוען מחירים…" : money(totals.value)}</div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <span>
                היום: <span className={`num font-medium ${deltaClass(totals.day_change)}`}>{signed(totals.day_change, (n) => money(n))}</span>
              </span>
              <span>
                מאז הקנייה:{" "}
                <span className={`num font-medium ${deltaClass(totals.pnl)}`}>
                  {signed(totals.pnl, (n) => money(n))} <bdi>({formatPct(totals.pnl_pct, 1)})</bdi>
                </span>
              </span>
            </div>
            <p className="mt-2 text-xs text-muted">
              {fx
                ? `שער: ${fx.rate.toFixed(3)} ₪ לדולר (${fx.provider}, ${fx.as_of}). השקלים מחושבים לפי השער של היום.`
                : currency === "ILS"
                  ? "שער הדולר לא זמין כרגע, לכן הסכומים מוצגים בדולרים."
                  : ""}
              {totals.unpriced > 0 ? ` ${totals.unpriced} נכסים עדיין בלי מחיר ולא נכללים בסיכום.` : ""}
            </p>
          </Card>

          <Card>
            <SectionTitle icon={<PieChart className="size-4 text-accent" />}>איך התיק מחולק</SectionTitle>
            <div className="flex h-3 overflow-hidden rounded-full bg-card-2" aria-hidden>
              <div className="bg-amber-400" style={{ width: `${cryptoPct}%` }} />
              <div className="bg-sky-400" style={{ width: `${100 - cryptoPct}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between text-xs">
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-amber-400" /> קריפטו <bdi className="num">{Math.round(cryptoPct)}%</bdi>
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-sky-400" /> מניות <bdi className="num">{Math.round(100 - cryptoPct)}%</bdi>
              </span>
            </div>
            <ul className="mt-3 space-y-1.5">
              {rows
                .filter((r) => r.weight_pct !== null)
                .map((r) => (
                  <li key={r.key} className="text-xs">
                    <div className="flex justify-between">
                      <span>{r.name}</span>
                      <bdi className="num text-muted">{r.weight_pct!.toFixed(1)}%</bdi>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded-full bg-card-2">
                      <div className={`h-1.5 rounded-full ${r.asset_type === "crypto" ? "bg-amber-400" : "bg-sky-400"}`} style={{ width: `${r.weight_pct}%` }} />
                    </div>
                  </li>
                ))}
            </ul>
          </Card>

          {warnings.length ? (
            <Card className="border-amber-400/30 bg-amber-400/5">
              <SectionTitle icon={<AlertTriangle className="size-4 text-amber-300" />}>שימו לב לריכוזיות</SectionTitle>
              <ul className="list-disc space-y-1 ps-5 text-sm leading-relaxed">
                {warnings.map((w, i) => (
                  <li key={i}>{w.message_he}</li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card>
            <SectionTitle icon={<Landmark className="size-4 text-accent" />} hint="אומדן בלבד">
              מס אם מוכרים הכל היום
            </SectionTitle>
            <div className="num text-2xl font-bold">{money(totals.tax_estimate)}</div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {Math.round(CAPITAL_GAINS_TAX_RATE * 100)}% מהרווח נטו (הפסדים מקזזים רווחים), לפי השער של היום. החישוב הרשמי שונה: מס על ניירות ערך זרים מחושב לפי השער ביום הקנייה ומתואם לאינפלציה, ויש
              מקרים של שיעור גבוה יותר (למשל מס יסף). זה לא ייעוץ מס.
            </p>
          </Card>

          <LossOffsetCard rows={rows} money={money} />

          <Card>
            <SectionTitle icon={<Briefcase className="size-4 text-accent" />}>הנכסים שלי</SectionTitle>
            <ul className="divide-y divide-line">
              {rows.map((r) => (
                <li key={r.key} className="flex items-center gap-2 py-2.5">
                  <Link href={`/asset/${encodeURIComponent(r.ticker)}?type=${r.asset_type}`} className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="truncate font-medium">{r.name}</span>
                      <span className="num text-xs text-muted">{r.ticker}</span>
                    </div>
                    <div className="num text-xs text-muted">
                      {r.units.toLocaleString("en-US", { maximumFractionDigits: 6 })} יח׳ · קנייה {formatPrice(r.avg_cost)}
                    </div>
                  </Link>
                  <div className="text-end">
                    <div className="num text-sm font-semibold">{money(r.value)}</div>
                    <div className={`num text-xs ${deltaClass(r.pnl)}`}>
                      {r.pnl === null ? "—" : signed(r.pnl, (n) => money(n))} <bdi>({formatPct(r.pnl_pct, 1)})</bdi>
                    </div>
                    <div className="text-xs">
                      היום <Delta value={r.day_change_pct} />
                    </div>
                  </div>
                  <button onClick={() => setEditKey(r.key)} aria-label={`עריכת ${r.name}`} className="rounded-full p-2 text-muted">
                    <Pencil className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
            <button onClick={() => setAddOpen(true)} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-line text-sm">
              <Plus className="size-4" /> הוספת נכס
            </button>
          </Card>
          <p className="text-center text-xs text-muted">הנתונים נשמרים במכשיר (ובגיבוי, אם הפעלתם אותו בהגדרות). מחירים: Binance / CoinGecko / Nasdaq.</p>
        </div>
      )}

      <PositionSheet
        open={addOpen || editKey !== null}
        onClose={() => {
          setAddOpen(false);
          setEditKey(null);
        }}
        options={options}
        editKey={editKey}
        existing={editKey ? positions[editKey] : undefined}
        onSave={savePosition}
        onDelete={deletePosition}
      />
    </main>
  );
}

function PositionSheet({
  open,
  onClose,
  options,
  editKey,
  existing,
  onSave,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  options: AssetOption[];
  editKey: string | null;
  existing: Position | undefined;
  onSave: (key: string, p: Position) => void;
  onDelete: (key: string) => void;
}) {
  // Remount the form whenever the target changes so inputs start from the right values.
  return (
    <Sheet open={open} onClose={onClose} title={editKey ? "עריכת נכס בתיק" : "הוספת נכס לתיק"}>
      {open ? <PositionForm key={editKey ?? "new"} {...{ onClose, options, editKey, existing, onSave, onDelete }} /> : null}
    </Sheet>
  );
}

function PositionForm({
  onClose,
  options,
  editKey,
  existing,
  onSave,
  onDelete,
}: {
  onClose: () => void;
  options: AssetOption[];
  editKey: string | null;
  existing: Position | undefined;
  onSave: (key: string, p: Position) => void;
  onDelete: (key: string) => void;
}) {
  const [key, setKey] = useState<string>(editKey ?? options[0]?.key ?? "");
  const [units, setUnits] = useState<string>(existing ? String(existing.units) : "");
  const [cost, setCost] = useState<string>(existing ? String(existing.avg_cost) : "");
  const option = options.find((o) => o.key === key);
  const u = Number(units);
  const c = Number(cost);
  const valid = !!option && Number.isFinite(u) && u > 0 && Number.isFinite(c) && c >= 0;

  const submit = () => {
    if (!valid || !option) return;
    onSave(key, {
      units: u,
      avg_cost: c,
      name: option.name,
      coingecko_id: option.coingecko_id,
      opened_at: existing?.opened_at ?? Date.now(),
    });
    onClose();
  };

  const inputCls = "mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-3 text-sm text-slate-100";
  return (
    <div className="space-y-3">
      <label className="block text-xs text-muted">
        נכס
        <select value={key} onChange={(e) => setKey(e.target.value)} disabled={!!editKey} className={inputCls}>
          {options.map((o) => (
            <option key={o.key} value={o.key}>
              {o.name} ({o.ticker}) · {o.asset_type === "crypto" ? "קריפטו" : "מניה"}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs text-muted">
          כמות יחידות
          <input type="number" inputMode="decimal" value={units} onChange={(e) => setUnits(e.target.value)} className={inputCls} />
        </label>
        <label className="text-xs text-muted">
          מחיר קנייה ממוצע ($)
          <input type="number" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} className={inputCls} />
        </label>
      </div>
      <p className="text-xs text-muted">נכס שלא מופיע ברשימה? מוסיפים אותו קודם לרשימת המעקב בכפתור + במסך הראשי.</p>
      <button onClick={submit} disabled={!valid} className="min-h-11 w-full rounded-xl bg-accent-strong text-sm font-medium text-white disabled:opacity-50">
        שמירה
      </button>
      {editKey ? (
        <button
          onClick={() => {
            onDelete(editKey);
            onClose();
          }}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-400/40 text-sm text-rose-300"
        >
          <Trash2 className="size-4" /> הסרה מהתיק
        </button>
      ) : null}
    </div>
  );
}

/** Loss offset: which positions are at a loss, and how much tax selling them could save against gains realized this year. */
function LossOffsetCard({ rows, money }: { rows: PositionRow[]; money: (usd: number | null) => string }) {
  const [taxYear, setTaxYear] = useTaxYear();
  const year = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", year: "numeric" }).format(new Date()));
  // The realized-gain figure belongs to one tax year; a new year starts from zero.
  const realized = taxYear.year === year ? taxYear.realized_gain_usd : 0;
  const [draft, setDraft] = useState(realized ? String(realized) : "");
  const offset = lossOffset(rows, realized);
  if (!offset.losers.length) return null;
  const save = (v: string) => {
    setDraft(v);
    const n = Number(v);
    setTaxYear({ year, realized_gain_usd: Number.isFinite(n) && n > 0 ? n : 0 });
  };
  return (
    <Card>
      <SectionTitle icon={<Scale className="size-4 text-accent" />} hint="אומדן בלבד">
        קיזוז הפסדים
      </SectionTitle>
      {isYearEndWindow() ? (
        <p className="mb-2 flex items-start gap-2 rounded-xl bg-amber-400/10 p-2.5 text-sm leading-relaxed text-amber-100">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-amber-300" aria-hidden />
          עד 31 בדצמבר אפשר לממש הפסדים ולקזז אותם מרווחים שמימשת השנה. בינואר מתחילה שנת מס חדשה.
        </p>
      ) : null}
      <p className="text-sm leading-relaxed">
        הפסד שלא מומש בתיק: <bdi className="num font-semibold text-rose-300">{money(offset.total_loss)}</bdi>
      </p>
      <ul className="mt-1.5 space-y-1 text-xs">
        {offset.losers.slice(0, 5).map((r) => (
          <li key={r.key} className="flex justify-between gap-2 rounded-lg bg-card-2 px-2.5 py-1.5">
            <span>{r.name}</span>
            <bdi className="num text-rose-300">{money(r.pnl)}</bdi>
          </li>
        ))}
      </ul>
      <label className="mt-3 block text-xs text-muted">
        רווח שכבר מימשתי השנה ($)
        <input
          type="number"
          inputMode="decimal"
          value={draft}
          onChange={(e) => save(e.target.value)}
          placeholder="0"
          className="mt-1 min-h-11 w-full rounded-xl border border-line bg-card-2 px-2 text-sm text-slate-100"
        />
      </label>
      {realized > 0 ? (
        <p className="mt-2 text-sm">
          מימוש ההפסדים יכול לחסוך עד <bdi className="num font-semibold text-emerald-300">{money(offset.saving)}</bdi> במס השנה.
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted">אם מימשת רווחים השנה, כתוב כמה, ותראה כמה מס אפשר לחסוך במימוש ההפסדים.</p>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {Math.round(CAPITAL_GAINS_TAX_RATE * 100)}% מהסכום שמתקזז. הפסד שלא קוזז השנה עובר לשנים הבאות. בפועל החישוב לפי השער ביום הקנייה ובהצמדה למדד, וכדאי לבדוק עם רואה חשבון. זה לא ייעוץ מס.
      </p>
    </Card>
  );
}
