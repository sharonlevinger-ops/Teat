import { NextResponse, type NextRequest } from "next/server";
import type { DataOrigin, EquityQuotesResponse } from "@/types/assetIntel";
import { sanitizeTicker } from "@/lib/assets";
import { getEquityQuotes } from "@/lib/marketData";
import { SESSION_LABEL_HE, usMarketSession } from "@/lib/marketSession";
import { isMockMode } from "@/lib/mock";
import { recordHealth } from "@/lib/serverHealth";

/** GET /api/quotes?symbols=SPCX,PANW  → equity/ETF quotes with US session state. */
export async function GET(req: NextRequest) {
  const symbols = (req.nextUrl.searchParams.get("symbols") ?? "")
    .split(",")
    .map(sanitizeTicker)
    .filter(Boolean)
    .slice(0, 40);
  const session = usMarketSession();
  const { quotes, anyStale, allFailed, usedFallback } = await getEquityQuotes(symbols);
  const anyFresh = quotes.some((q) => q.origin === "live" || q.origin === "fallback");
  const origin: DataOrigin = isMockMode()
    ? "demo"
    : allFailed
      ? "unavailable"
      : anyFresh
        ? usedFallback && !quotes.some((q) => q.origin === "live")
          ? "fallback"
          : "live"
        : "cached";
  recordHealth(
    "equities_quotes",
    allFailed ? "stale" : origin === "live" ? "live" : origin === "fallback" ? "fallback" : anyStale ? "stale" : "cached",
    "Finnhub / Nasdaq / Yahoo Finance",
    allFailed
      ? "אין חיבור למקורות המניות כרגע, ואין עדיין מחיר שמור להצגה."
      : !anyFresh && anyStale
        ? "אין חיבור למקורות המניות כרגע. מוצגים המחירים האחרונים שנשמרו."
        : undefined,
  );
  const body: EquityQuotesResponse = {
    quotes,
    session,
    session_he: SESSION_LABEL_HE[session],
    origin,
    fetched_at: new Date().toISOString(),
    is_demo: isMockMode(),
  };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
