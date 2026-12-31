import { NextResponse, type NextRequest } from "next/server";
import { logThrottled } from "@/lib/logThrottle";
import type { AssetSummary, AssetType } from "@/types/assetIntel";
import { sanitizeTicker } from "@/lib/assets";
import { statusTagHe } from "@/lib/analysis";
import { buildAssetIntel } from "@/lib/buildIntel";
import { dailyVolPct } from "@/lib/alertRules";
import { pctChangeOver } from "@/lib/indicators";
import { currentSlotId } from "@/lib/schedule";

export const maxDuration = 60;

/**
 * GET /api/summary?items=crypto:BTC,equity:SPCX,sector:CYBER,crypto:DOGE~dogecoin
 * Lightweight per-asset digest for the watchlist (score badge, status tag, sparkline).
 * Uses "lite" intel builds (prices + technicals, no news or Claude calls) so the whole list fits in one short request.
 */
export async function GET(req: NextRequest) {
  const raw = (req.nextUrl.searchParams.get("items") ?? "").split(",").filter(Boolean).slice(0, 40);
  const items = raw
    .map((s) => {
      const [type, rest = ""] = s.split(":");
      const [t, cg] = rest.split("~");
      const assetType: AssetType | null = type === "crypto" || type === "equity" || type === "sector" ? type : null;
      return assetType ? { type: assetType, ticker: sanitizeTicker(t), cg: cg && /^[a-z0-9-]{1,80}$/.test(cg) ? cg : undefined } : null;
    })
    .filter((x): x is { type: AssetType; ticker: string; cg: string | undefined } => !!x && !!x.ticker);

  const out: AssetSummary[] = [];
  const queue = [...items];
  while (queue.length) {
    const batch = queue.splice(0, 8);
    const results = await Promise.allSettled(batch.map((i) => buildAssetIntel(i.ticker, i.type, { coingeckoId: i.cg, lite: true })));
    results.forEach((r, idx) => {
      const it = batch[idx];
      if (r.status === "fulfilled") {
        const p = r.value;
        const closes = p.history["6M"].map((c) => c.close);
        const step = Math.max(1, Math.floor(closes.length / 40));
        out.push({
          ticker: it.ticker,
          asset_type: it.type,
          score: p.execution_plan.overall_score,
          trend: p.technicals.trend,
          tag_he: statusTagHe(p.technicals, p.valuation.change_24h_pct),
          signal_he: p.execution_plan.signal_he,
          sparkline: closes.filter((_, i) => i % step === 0 || i === closes.length - 1).map((v) => Number(v.toPrecision(6))),
          last_close: p.valuation.current_price,
          change_24h_pct: p.valuation.change_24h_pct,
          support: p.technicals.support_levels[0] ?? null,
          resistance: p.technicals.resistance_levels[0] ?? null,
          change_7d_pct: p.change_7d_pct !== undefined ? p.change_7d_pct : pctChangeOver(closes, it.type === "crypto" ? 7 : 5),
          vol_daily_pct: dailyVolPct(p.technicals.volatility_annual_pct, it.type),
          beta: p.behavior?.beta ?? null,
          beta_ref: p.behavior?.ref ?? null,
          ...(p.partial ? { partial: true } : {}),
          ok: true,
        });
      } else {
        logThrottled(`summary:${it.type}:${it.ticker}`, `[summary] ${it.type}:${it.ticker} failed: ${(r.reason as Error)?.message}`);
        out.push({ ticker: it.ticker, asset_type: it.type, score: 50, trend: "NEUTRAL", tag_he: "אין נתונים כרגע", signal_he: "", sparkline: [], last_close: null, change_24h_pct: null, ok: false });
      }
    });
  }
  return NextResponse.json({ slot_id: currentSlotId(), items: out }, { headers: { "Cache-Control": "no-store" } });
}
