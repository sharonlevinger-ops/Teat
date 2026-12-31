"use client";

import { Info } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatCompact, formatDateHe, formatNumber, formatPct, formatPrice } from "@/lib/format";
import { Card, SectionTitle } from "./ui";
import { Term } from "./Term";
import { GUIDE_CHECKED_HE, getAssetGuide, type AssetGuide } from "@/lib/assetGuide";
import { liveFacts, type LiveFacts } from "@/lib/assetFacts";
import type { PeakInfo } from "@/lib/peak";

function Row({ label, value, hint }: { label: React.ReactNode; value: string; hint?: string }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <div>
        <div className="text-sm">{label}</div>
        {hint ? <div className="text-xs leading-tight text-muted">{hint}</div> : null}
      </div>
      <div className="num shrink-0 text-sm font-medium">{value}</div>
    </div>
  );
}

function PeakLine({ peak, isSector }: { peak: PeakInfo; isSector: boolean }) {
  const near = peak.pct_from_peak > -1;
  const where = peak.scope === "all_time" ? "מהשיא של כל הזמנים" : `מהשיא ב-${peak.years === 1 ? "השנה האחרונה" : `${peak.years} השנים האחרונות`}`;
  const value = isSector ? formatNumber(peak.price, 1) : formatPrice(peak.price);
  return (
    <div className="mt-3 rounded-xl bg-card-2 p-2.5 text-sm">
      <span className="font-medium">איפה הוא ביחס לשיא: </span>
      {near ? (
        <span className="text-emerald-300">ממש בשיא, או קרוב מאוד אליו</span>
      ) : (
        <span>
          נמוך ב-<bdi dir="ltr" className="num">{Math.abs(peak.pct_from_peak).toFixed(0)}%</bdi> {where}
        </span>
      )}
      <span className="text-muted">
        {" "}
        (<bdi dir="ltr" className="num">{value}</bdi>, {formatDateHe(peak.date)}).
      </span>
      {!near && peak.pct_from_peak <= -50 ? (
        <p className="mt-1 text-xs leading-relaxed text-muted">
          כדי לחזור לשיא, המחיר צריך לעלות פי <bdi dir="ltr" className="num">{(100 / (100 + peak.pct_from_peak)).toFixed(1)}</bdi>. מרחק גדול מהשיא לא אומר שהנכס "זול": לפעמים הוא ירד מסיבה טובה.
        </p>
      ) : null}
    </div>
  );
}

function FactList({ items, live }: { items: string[]; live: string[] }) {
  return (
    <ul className="list-disc space-y-0.5 ps-5 leading-snug">
      {items.map((d) => (
        <li key={d}>{d}</li>
      ))}
      {live.map((d) => (
        <li key={d}>
          {d} <span className="whitespace-nowrap rounded bg-card-2 px-1 text-[10px] text-muted">לפי נתוני היום</span>
        </li>
      ))}
    </ul>
  );
}

function GuideDetails({ guide, live }: { guide: AssetGuide | null; live: LiveFacts }) {
  if (!guide && !live.strengths.length && !live.risks.length) return null;
  return (
    <div className="mt-3 space-y-3 text-sm">
      {guide ? (
        <div>
          <p className="mb-1 font-medium">מה בדרך כלל מזיז את המחיר</p>
          <ul className="list-disc space-y-0.5 ps-5 leading-snug">
            {guide.drivers.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-2">
        {(guide?.strengths.length ?? 0) + live.strengths.length ? (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-2.5">
            <p className="mb-1 text-xs font-medium text-emerald-300">חוזקות</p>
            <FactList items={guide?.strengths ?? []} live={live.strengths} />
          </div>
        ) : null}
        {(guide?.risks.length ?? 0) + live.risks.length ? (
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-2.5">
            <p className="mb-1 text-xs font-medium text-rose-300">סיכונים</p>
            <FactList items={guide?.risks ?? []} live={live.risks} />
          </div>
        ) : null}
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {guide ? `ההסבר נבדק לאחרונה ב${GUIDE_CHECKED_HE}. ` : ""}שורות עם &quot;לפי נתוני היום&quot; ומרחק מהשיא מתעדכנים לבד בכל עדכון.
      </p>
    </div>
  );
}

/** Profile + fundamentals (equities) or on-chain market data (crypto). Facts only. */
export function KeyStatsPanel({ data, operatingMargin = null }: { data: AssetIntelPayload; operatingMargin?: number | null }) {
  const p = data.profile;
  const v = data.valuation;
  const f = data.fundamentals;
  const o = data.onchain_market;
  const s = data.sentiment_and_catalysts;
  const guide = getAssetGuide(data.ticker);

  // A reported profit while the business itself loses money (for example, a gain on paper).
  const paper = (data.fundamentals?.net_margin_pct ?? 0) > 0 && operatingMargin !== null && operatingMargin < 0;
  return (
    <Card>
      <SectionTitle icon={<Info className="size-4 text-accent" />}>על הנכס</SectionTitle>
      {guide ? <p className="text-sm leading-relaxed">{guide.simple}</p> : null}
      <p className={guide ? "mt-1.5 text-sm leading-relaxed text-muted" : "text-sm leading-relaxed"}>{p.moat_notes}</p>
      <p className="mt-1 text-xs text-muted">
        {p.sector} · {p.industry}
      </p>
      {data.peak ? <PeakLine peak={data.peak} isSector={data.asset_type === "sector"} /> : null}
      <GuideDetails guide={guide} live={liveFacts(data, operatingMargin)} />
      <div className="mt-3 divide-y divide-line">
        {p.market_cap !== null ? <Row label={<Term id="market_cap">שווי שוק</Term>} value={formatCompact(p.market_cap)} hint="מחיר × כמות היחידות שבמחזור" /> : null}

        {o ? (
          <>
            {o.market_cap_rank ? <Row label="דירוג לפי שווי" value={`#${o.market_cap_rank}`} /> : null}
            <Row label="מחזור מסחר ב-24 שעות" value={formatCompact(o.volume_24h)} />
            <Row label={<Term id="supply">היצע במחזור</Term>} value={formatNumber(o.circulating_supply, 0)} hint="כמה מטבעות קיימים וזמינים למסחר כרגע" />
            <Row label={<Term id="supply">היצע מקסימלי</Term>} value={o.max_supply ? formatNumber(o.max_supply, 0) : "ללא תקרה"} hint="כמה מטבעות יהיו בסוף. בלי תקרה, יכולה להיות הדפסה נוספת" />
            <Row label="שווי מלא (FDV)" value={formatCompact(o.fdv)} hint="השווי אם כל המטבעות העתידיים כבר היו במחזור" />
            {o.fdv && p.market_cap ? (
              <Row
                label="אחוז שכבר במחזור"
                value={`${Math.round((p.market_cap / o.fdv) * 100)}%`}
                hint="אחוז נמוך אומר שעוד הרבה מטבעות ייכנסו לשוק, וזה עלול ללחוץ על המחיר"
              />
            ) : null}
            <p className="py-2 text-xs leading-relaxed text-muted">{o.btc_dominance_note}</p>
          </>
        ) : null}

        {f ? (
          <>
            <Row label={<Term id="pe">מכפיל רווח (P/E)</Term>} value={v.pe_trailing !== null && v.pe_trailing > 0 ? formatNumber(v.pe_trailing, 1) : "—"} hint={paper ? "הרווח לא הגיע מהעסק עצמו, ולכן המספר לא אומר הרבה" : v.pe_trailing !== null && v.pe_trailing >= 300 ? "הרווח כמעט אפסי, ולכן המספר לא אומר הרבה" : "כמה שנות רווח משלמים על המניה. גבוה = ציפיות גבוהות"} />
            <Row label={<Term id="ps">מכפיל מכירות (P/S)</Term>} value={formatNumber(v.ps_ratio, 1)} />
            {v.peg_ratio !== null && v.peg_ratio > 0 && (v.pe_trailing ?? 0) < 300 && !paper ? <Row label={<Term id="peg">מכפיל צמיחה (PEG)</Term>} value={formatNumber(v.peg_ratio, 2)} hint="מתחת ל-1 נחשב זול ביחס לצמיחה" /> : null}
            <Row label="צמיחה בהכנסות (שנתי)" value={formatPct(f.revenue_growth_yoy_pct, 1)} />
            <Row label="שולי רווח נקי" value={formatPct(f.net_margin_pct, 1)} hint={paper ? "רווח שלא מהפעילות: העסק עצמו מפסיד" : undefined} />
            <Row label="טווח 52 שבועות" value={`${formatPrice(f.week52_low)} – ${formatPrice(f.week52_high)}`} />
            {f.beta !== null ? <Row label={<Term id="beta">בטא</Term>} value={formatNumber(f.beta, 2)} hint="מעל 1 = זז חזק יותר מהשוק" /> : null}
            {s.analyst_target_mean !== null ? (
              <Row label="יעד אנליסטים (ממוצע)" value={`${formatPrice(s.analyst_target_mean)} (${formatPct(s.upside_potential_pct, 0)})`} hint="תחזית של אנליסטים, לא ודאות" />
            ) : null}
            {s.next_earnings_date ? <Row label={<Term id="earnings">הדוח הבא</Term>} value={formatDateHe(s.next_earnings_date)} /> : null}
          </>
        ) : null}

        {data.asset_type === "sector" && data.constituents ? (
          <div className="py-2">
            <div className="mb-1 text-sm">המרכיבים</div>
            <ul className="space-y-1 text-sm">
              {data.constituents.map((c) => (
                <li key={c.ticker} className="flex justify-between">
                  <span>
                    {c.name} <span className="num text-xs text-muted">{c.ticker}</span>
                  </span>
                  <span className="num text-xs text-muted">שנה: {formatPct(c.change_1y_pct, 0)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {f && data.data_sources.fundamentals === "unavailable" ? (
        <p className="mt-2 text-xs text-muted">נתוני יסוד מלאים (מכפילים, רווחיות) יופיעו אחרי שמגדירים מפתח FINNHUB_API_KEY בשרת.</p>
      ) : null}
    </Card>
  );
}
