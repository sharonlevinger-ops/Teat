import { NextResponse, type NextRequest } from "next/server";
import { getAssetMeta, sanitizeTicker } from "@/lib/assets";
import { cached } from "@/lib/cache";
import { lookupEquityName, searchCoinGeckoId } from "@/lib/marketData";
import { isMockMode } from "@/lib/mock";

/**
 * GET /api/search?q=DOGE&type=crypto|equity → validates a user-entered ticker before adding it.
 * crypto: resolves the CoinGecko id; equity: checks Nasdaq (or Yahoo) knows the symbol.
 */
export async function GET(req: NextRequest) {
  const q = sanitizeTicker(req.nextUrl.searchParams.get("q") ?? "");
  const type = req.nextUrl.searchParams.get("type") === "equity" ? "equity" : "crypto";
  if (!q) return NextResponse.json({ error: "missing query" }, { status: 400 });
  const known = getAssetMeta(q);
  if (known) return NextResponse.json({ ticker: known.ticker, name: known.name_he, asset_type: known.asset_type, coingecko_id: known.coingecko_id });
  if (isMockMode()) return NextResponse.json({ ticker: q, name: q, asset_type: type, coingecko_id: null });
  try {
    if (type === "crypto") {
      const r = await cached(`search:cg:${q}`, 24 * 3600_000, () => searchCoinGeckoId(q));
      if (!r.value) return NextResponse.json({ error: "not found" }, { status: 404 });
      return NextResponse.json({ ticker: r.value.symbol, name: r.value.name, asset_type: "crypto", coingecko_id: r.value.id });
    }
    // "Not found" is not cached, so a passing outage at a data source does not block the symbol for a day.
    const r = await cached(`search:eq2:${q}`, 24 * 3600_000, async () => {
      const name = await lookupEquityName(q);
      if (!name) throw new Error("not found");
      return name;
    });
    if (!r.value) return NextResponse.json({ error: "not found" }, { status: 404 });
    return NextResponse.json({ ticker: q, name: r.value, asset_type: "equity", coingecko_id: null });
  } catch {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
}
