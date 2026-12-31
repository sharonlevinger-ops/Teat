"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Check, Plus, RefreshCw, Trophy } from "lucide-react";
import { useCoins } from "@/hooks/useCoins";
import { useWatchlist } from "@/hooks/useWatchlist";
import { CRYPTO_ASSETS, getAssetMeta, sanitizeTicker } from "@/lib/assets";
import { COIN_ABOUT, NOTES_CHECKED_HE } from "@/lib/coinNotes";
import { BASE_IDS, PARTS, PART_ORDER, TOP_N, type CoinsPayload, type Gainer, type StrongCoin } from "@/lib/coinRank";
import { formatDateHe, formatPct, formatPrice, relativeTimeHe } from "@/lib/format";
import { assetHref } from "./WatchlistRow";
import { Card, Delta, Segmented, Skeleton } from "./ui";

/** Hebrew name and one sentence about the coin, when we have them. */
function describe(id: string, name: string): { he: string; about: string | null } {
  const own = CRYPTO_ASSETS.find((a) => a.coingecko_id === id);
  if (own) return { he: own.name_he, about: own.moat_notes };
  const x = COIN_ABOUT[id];
  return x ? { he: x.he, about: x.about } : { he: name, about: null };
}

function AddButton({ id, symbol, name }: { id: string; symbol: string; name: string }) {
  const { list, add } = useWatchlist();
  const ticker = sanitizeTicker(symbol);
  const known = getAssetMeta(ticker);
  // The same ticker already belongs to another asset in the app: adding it would show the wrong price.
  if (!ticker || (known && known.coingecko_id !== id)) return null;
  const entry = { ticker, asset_type: "crypto" as const, name: describe(id, name).he, coingecko_id: known ? undefined : id };
  const has = list.some((e) => e.ticker === ticker && e.asset_type === "crypto");
  return (
    <div className="mt-2 flex gap-2">
      <Link href={assetHref(entry)} className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-line bg-card-2 text-sm">
        לדף המטבע
      </Link>
      <button
        onClick={() => add(entry)}
        disabled={has}
        className="flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-line bg-card-2 text-sm text-accent disabled:text-muted"
      >
        {has ? <Check className="size-4" /> : <Plus className="size-4" />} {has ? "כבר ברשימה" : "הוספה לרשימה"}
      </button>
    </div>
  );
}

function Name({ id, name, symbol }: { id: string; name: string; symbol: string }) {
  return (
    <span className="min-w-0">
      <span className="font-semibold">{describe(id, name).he}</span>{" "}
      <bdi dir="ltr" className="text-xs text-muted">
        {symbol}
      </bdi>
    </span>
  );
}

function GainerCard({ g, place }: { g: Gainer; place: number }) {
  const { about } = describe(g.id, g.name);
  return (
    <Card className="!p-3">
      <div className="flex items-start gap-3">
        <span className="num flex size-8 shrink-0 items-center justify-center rounded-full bg-card-2 text-sm font-bold">{place}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Name id={g.id} name={g.name} symbol={g.symbol} />
            <span className="shrink-0 text-end">
              <Delta value={g.change_7d} className="block" />
              <span className="num text-xs text-muted">{formatPrice(g.price)}</span>
            </span>
          </div>
          {about ? <p className="text-xs leading-relaxed text-muted">{about}</p> : null}
        </div>
      </div>
      <h3 className="mt-2 text-xs font-medium text-muted">למה עלה?</h3>
      <ul className="mt-1 list-disc space-y-1 ps-5 text-sm leading-relaxed marker:text-muted">
        {g.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
        {g.headline ? (
          <li>
            כותרת שאולי קשורה{g.headline.topics.length ? ` (${g.headline.topics.join(", ")})` : ""}:{" "}
            <a href={g.headline.link} target="_blank" rel="noopener noreferrer" className="text-accent">
              <bdi>{g.headline.title}</bdi>
            </a>{" "}
            <span className="text-xs text-muted">
              <bdi>{g.headline.source}</bdi>
              {g.headline.published_at ? ` · ${relativeTimeHe(g.headline.published_at)}` : ""}
            </span>
          </li>
        ) : (
          <li>לא נמצאה כותרת שמסבירה את העלייה.</li>
        )}
      </ul>
      {g.warning ? (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-amber-500/10 p-2 text-sm text-amber-200">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {g.warning}
        </p>
      ) : null}
      <AddButton id={g.id} symbol={g.symbol} name={g.name} />
    </Card>
  );
}

function Breakdown({ c }: { c: StrongCoin }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="min-h-9 cursor-pointer py-1.5 text-accent">איך חושב הציון</summary>
      <ul className="space-y-2 pb-1">
        {PART_ORDER.map((k) => (
          <li key={k}>
            <div className="flex justify-between text-xs">
              <span>{PARTS[k].label}</span>
              <span className="num text-muted">
                {c.parts[k]} / {PARTS[k].max}
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-card-2">
              <div className="h-full rounded-full bg-accent" style={{ width: `${(c.parts[k] / PARTS[k].max) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </details>
  );
}

function StrongCard({ c, place, now }: { c: StrongCoin; place?: number; now?: { price: number | null; change_7d: number | null } }) {
  const { about } = describe(c.id, c.name);
  const cls = c.score >= 65 ? "border-emerald-400/40 text-emerald-300" : c.score >= 45 ? "border-amber-300/40 text-amber-200" : "border-rose-400/40 text-rose-300";
  return (
    <Card className="!p-3">
      <div className="flex items-start gap-3">
        <span title="ציון חוזק 0–100" className={`num flex size-11 shrink-0 items-center justify-center rounded-full border-2 font-bold ${cls}`}>
          {c.score}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              {place ? <span className="num me-1.5 text-muted">#{place}</span> : null}
              <Name id={c.id} name={c.name} symbol={c.symbol} />
              {c.is_new ? <span className="ms-1.5 rounded-full bg-accent/20 px-2 py-0.5 text-xs text-accent">חדש השבוע</span> : null}
            </span>
            <span className="shrink-0 text-end">
              <span className="num block text-sm">{formatPrice(now?.price ?? c.price)}</span>
              <span className="text-xs">
                <Delta value={now?.change_7d} /> <span className="text-muted">בשבוע</span>
              </span>
            </span>
          </div>
          {about ? <p className="mt-0.5 text-xs leading-relaxed text-muted">{about}</p> : null}
        </div>
      </div>
      <h3 className="mt-2 text-xs font-medium text-emerald-300">{place ? "למה הוא ברשימה" : "מה חזק בו"}</h3>
      <ul className="mt-1 list-disc space-y-1 ps-5 text-sm leading-relaxed marker:text-muted">
        {c.why.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      <h3 className="mt-2 text-xs font-medium text-rose-300">הסיכון</h3>
      <ul className="mt-1 list-disc space-y-1 ps-5 text-sm leading-relaxed marker:text-muted">
        {c.risks.map((w) => (
          <li key={w}>{w}</li>
        ))}
      </ul>
      {c.exit ? (
        <>
          <h3 className="mt-2 text-xs font-medium text-muted">מה יוציא אותו מהרשימה</h3>
          <p className="mt-1 text-sm leading-relaxed">{c.exit}</p>
        </>
      ) : null}
      <Breakdown c={c} />
      <AddButton id={c.id} symbol={c.symbol} name={c.name} />
    </Card>
  );
}

function TrackRecord({ data }: { data: CoinsPayload }) {
  const won = data.history.filter((h) => h.avg_pct > h.btc_pct).length;
  return (
    <Card className="!p-3">
      <h2 className="text-sm font-semibold">האם ההערכה עובדת?</h2>
      {data.history.length ? (
        <>
          <p className="mt-1 text-sm">
            {won} מתוך {data.history.length} רשימות קודמות עשו עד היום יותר מביטקוין.
          </p>
          <ul className="mt-2 space-y-1 text-sm">
            {data.history.slice(0, 8).map((h) => (
              <li key={h.week} className="flex items-center justify-between gap-2 rounded-lg bg-card-2 px-2.5 py-1.5">
                <span className="text-xs text-muted">{formatDateHe(h.made_at)}</span>
                <span>
                  הרשימה <Delta value={h.avg_pct} />
                </span>
                <span>
                  ביטקוין <Delta value={h.btc_pct} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-relaxed text-muted">ממוצע של 10 המטבעות בסכום שווה, מהיום שבו נשמרה הרשימה ועד היום. הרשימה נבנתה לטווח של שנה עד 3 שנים, אז שבועות בודדים לא מוכיחים הרבה.</p>
        </>
      ) : (
        <p className="mt-1 text-sm leading-relaxed text-muted">
          {data.first_week_at ? `הרשימה הראשונה נשמרה ב-${formatDateHe(data.first_week_at)}.` : "הרשימה הראשונה עוד לא נשמרה."} משבוע הבא יופיע כאן איך כל רשימה הצליחה מול ביטקוין, גם כשהיא טעתה.
        </p>
      )}
    </Card>
  );
}

function Gainers({ data }: { data: CoinsPayload }) {
  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-muted">
        המטבעות שעלו הכי הרבה ב-7 הימים האחרונים, מתוך {data.market.count} המטבעות הגדולים. בלי מטבעות שצמודים לדולר, בלי עותקים של מטבעות אחרים ובלי מטבעות שכמעט לא נסחרים.
      </p>
      {data.market.median_7d !== null && data.market.btc_7d !== null ? (
        <p className="rounded-xl bg-card-2 p-2.5 text-sm">
          לשם השוואה: המטבע האמצעי בשוק <Delta value={data.market.median_7d} />, וביטקוין <Delta value={data.market.btc_7d} />.
        </p>
      ) : null}
      {data.gainers.length < TOP_N ? <p className="text-sm">השבוע רק {data.gainers.length} מטבעות עלו ועמדו בתנאים.</p> : null}
      {data.gainers.map((g, i) => (
        <GainerCard key={g.id} g={g} place={i + 1} />
      ))}
      <p className="text-xs leading-relaxed text-muted">ההסברים הם סיבות אפשריות לפי הנתונים והכותרות, לא ודאות. עלייה בשבוע שעבר לא אומרת שהמטבע ימשיך לעלות.</p>
    </div>
  );
}

function Strong({ data }: { data: CoinsPayload }) {
  const s = data.strong;
  if (!s) return <Card><p className="text-sm text-muted">אין כרגע מספיק נתונים לבניית הרשימה. ננסה שוב בפתיחה הבאה.</p></Card>;
  return (
    <div className="space-y-3">
      <p className="text-sm leading-relaxed text-muted">
        10 המטבעות עם הנתונים החזקים ביותר לטווח של שנה עד 3 שנים. זו הערכה לפי כללים קבועים, לא המלצת קנייה ולא הבטחה: אף אחד לא יודע אילו מטבעות יצליחו.
      </p>
      <p className="text-xs text-muted">
        {data.provisional ? "רשימה זמנית: חלק מהנתונים חסרים כרגע." : `הרשימה מ-${formatDateHe(s.made_at)}. מתעדכנת פעם בשבוע, ביום ראשון.`}
      </p>
      {s.left.length ? <p className="text-sm">יצאו השבוע: {s.left.map((x) => describe(x.id, x.name).he).join(", ")}.</p> : null}
      {s.coins.map((c, i) => (
        <StrongCard key={c.id} c={c} place={i + 1} now={data.prices[c.id]} />
      ))}
      <h2 className="pt-2 text-base font-semibold">הבסיס: ביטקוין ואת'ריום</h2>
      <p className="text-sm leading-relaxed text-muted">שני הגדולים מוצגים בנפרד, כי רוב השוק זז אחריהם. אותם כללים, בלי דירוג.</p>
      {s.base.filter((c) => (BASE_IDS as readonly string[]).includes(c.id)).map((c) => (
        <StrongCard key={c.id} c={c} now={data.prices[c.id]} />
      ))}
      <TrackRecord data={data} />
      <Card className="!p-3">
        <h2 className="text-sm font-semibold">לפי מה נקבע הציון</h2>
        <ul className="mt-1 space-y-1 text-sm leading-relaxed">
          {PART_ORDER.map((k) => (
            <li key={k}>
              <b className="font-medium">{PARTS[k].label}</b> (עד {PARTS[k].max}): {PARTS[k].explain}.
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          לא נכללים: מטבעות מם, מטבעות עם פחות משנה של מסחר ומטבעות מתחת לחצי מיליארד דולר. מקורות: CoinGecko ו-DefiLlama. הכללים לא בודקים את איכות הצוות, רגולציה או תחרות עתידית.
        </p>
        <p className="mt-2 text-xs leading-relaxed text-muted">התיאור של כל מטבע והסיכון הראשון שלו נכתבים ידנית. נבדקו לאחרונה: {NOTES_CHECKED_HE}.</p>
      </Card>
    </div>
  );
}

export function TopCoinsView() {
  const { data, failed, retry } = useCoins();
  const [tab, setTab] = useState<"week" | "strong">("week");
  // Opened from the home card's second half (/coins#strong). Read after mount, so server and browser render the same first.
  useEffect(() => {
    if (window.location.hash === "#strong") setTab("strong");
  }, []);
  return (
    <main className="pt-4">
      <Link href="/" className="-mt-2 flex min-h-11 w-fit items-center gap-1 text-sm text-muted">
        <ArrowRight className="size-4" /> לרשימה
      </Link>
      <div className="mb-3 flex items-start justify-between gap-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Trophy className="size-6 text-amber-300" /> מטבעות מובילים
        </h1>
        <button onClick={retry} aria-label="רענון" className="rounded-full p-2.5 text-muted">
          <RefreshCw className="size-5" />
        </button>
      </div>
      <div className="mb-3">
        <Segmented
          ariaLabel="סוג הרשימה"
          value={tab}
          onChange={setTab}
          options={[
            { value: "week", label: "עלו הכי הרבה השבוע" },
            { value: "strong", label: "10 החזקים" },
          ]}
        />
      </div>
      {data ? (
        <>
          {tab === "week" ? <Gainers data={data} /> : <Strong data={data} />}
          <p className="mt-3 text-xs text-muted">מחירים עודכנו {relativeTimeHe(data.updated_at)}.</p>
        </>
      ) : failed ? (
        <Card>
          <p className="text-sm text-rose-300">לא הצלחנו לטעון את נתוני המטבעות.</p>
          <button onClick={retry} className="mt-1 min-h-11 text-sm text-accent">
            לנסות שוב
          </button>
        </Card>
      ) : (
        <div className="space-y-3">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      )}
    </main>
  );
}

/** Home page: the first three of each list, with a link to the full screen. */
export function TopCoinsCard() {
  const { data } = useCoins();
  if (!data || (!data.gainers.length && !data.strong)) return null;
  const row = "flex items-center justify-between gap-2 text-sm";
  return (
    <Card className="mt-3 !p-3">
      <div className="mb-1 flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <Trophy className="size-4 text-amber-300" /> מטבעות מובילים
        </h2>
        <Link href="/coins" className="-my-2 flex min-h-11 items-center text-sm text-accent">
          לרשימות המלאות
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link href="/coins" className="rounded-xl bg-card-2 p-2.5">
          <span className="mb-1 block text-xs text-muted">עלו הכי הרבה השבוע</span>
          {data.gainers.slice(0, 3).map((g) => (
            <span key={g.id} className={row}>
              <span className="truncate">{describe(g.id, g.name).he}</span>
              <span className="num shrink-0 text-emerald-400">{formatPct(g.change_7d, 0)}</span>
            </span>
          ))}
        </Link>
        <Link href="/coins#strong" className="rounded-xl bg-card-2 p-2.5">
          <span className="mb-1 block text-xs text-muted">החזקים לפי הנתונים</span>
          {data.strong?.coins.slice(0, 3).map((c) => (
            <span key={c.id} className={row}>
              <span className="truncate">{describe(c.id, c.name).he}</span>
              <span className="num shrink-0 text-muted">{c.score}</span>
            </span>
          )) ?? <span className="text-sm text-muted">בהכנה</span>}
        </Link>
      </div>
    </Card>
  );
}
