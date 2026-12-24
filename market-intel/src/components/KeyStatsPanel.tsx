"use client";

import { Info } from "lucide-react";
import type { AssetIntelPayload } from "@/types/assetIntel";
import { formatCompact, formatDateHe, formatNumber, formatPct, formatPrice } from "@/lib/format";
import { Card, SectionTitle } from "./ui";
import { Term } from "./Term";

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

/** Profile + fundamentals (equities) or on-chain market data (crypto). Facts only. */
export function KeyStatsPanel({ data }: { data: AssetIntelPayload }) {
  const p = data.profile;
  const v = data.valuation;
  const f = data.fundamentals;
  const o = data.onchain_market;
  const s = data.sentiment_and_catalysts;

  return (
    <Card>
      <SectionTitle icon={<Info className="size-4 text-accent" />}>על הנכס</SectionTitle>
      <p className="text-sm leading-relaxed">{p.moat_notes}</p>
      <p className="mt-1 text-xs text-muted">
        {p.sector} · {p.industry}
      </p>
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
            <Row label={<Term id="pe">מכפיל רווח (P/E)</Term>} value={formatNumber(v.pe_trailing, 1)} hint="כמה שנות רווח משלמים על המניה. גבוה = ציפיות גבוהות" />
            <Row label={<Term id="ps">מכפיל מכירות (P/S)</Term>} value={formatNumber(v.ps_ratio, 1)} />
            {v.peg_ratio !== null ? <Row label={<Term id="peg">מכפיל צמיחה (PEG)</Term>} value={formatNumber(v.peg_ratio, 2)} hint="מתחת ל-1 נחשב זול ביחס לצמיחה" /> : null}
            <Row label="צמיחה בהכנסות (שנתי)" value={formatPct(f.revenue_growth_yoy_pct, 1)} />
            <Row label="שולי רווח נקי" value={formatPct(f.net_margin_pct, 1)} />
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
