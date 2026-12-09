import { NextResponse, type NextRequest } from "next/server";
import type { EquityQuotesResponse } from "@/types/assetIntel";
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
  const { quotes, anyStale, allFailed } = await getEquityQuotes(symbols);
  const origin = isMockMode() ? "demo" : allFailed ? "unavailable" : anyStale ? "cached" : quotes.some((q) => q.origin === "live") ? "live" : "cached";
  recordHealth("equities_quotes", allFailed ? "stale" : anyStale ? "stale" : origin === "live" ? "live" : "cached");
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
