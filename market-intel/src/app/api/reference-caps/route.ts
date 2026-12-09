import { NextResponse } from "next/server";
import { cached } from "@/lib/cache";
import { fetchJson } from "@/lib/http";
import { fetchYahooChart, getCoinGeckoMarketsCached } from "@/lib/marketData";
import { isMockMode } from "@/lib/mock";

/** Above-ground gold ≈ 216,000 tonnes (World Gold Council estimate) ≈ 6.94B troy oz. Approximate. */
const GOLD_TROY_OZ = 6.94e9;

interface RefCap {
  id: string;
  label_he: string;
  market_cap: number;
  approximate: boolean;
}

/** GET /api/reference-caps → live benchmark market caps for the hype-filter calculator. */
export async function GET() {
  if (isMockMode()) {
    return NextResponse.json({
      caps: [
        { id: "btc", label_he: "ביטקוין (הדגמה)", market_cap: 1.95e12, approximate: true },
        { id: "eth", label_he: "את'ריום (הדגמה)", market_cap: 4.3e11, approximate: true },
        { id: "crypto", label_he: "כל שוק הקריפטו (הדגמה)", market_cap: 3.4e12, approximate: true },
        { id: "gold", label_he: "זהב (הדגמה)", market_cap: 2.2e13, approximate: true },
      ] satisfies RefCap[],
    });
  }
  const caps: RefCap[] = [];
  const [markets, global, gold] = await Promise.allSettled([
    getCoinGeckoMarketsCached(["bitcoin", "ethereum"]),
    cached("cg:global:raw", 30 * 60_000, () =>
      fetchJson<{ data: { total_market_cap: Record<string, number> } }>("https://api.coingecko.com/api/v3/global"),
    ),
    cached("gold:price", 60 * 60_000, () => fetchYahooChart("GC=F", "5d", "1d")),
  ]);
  if (markets.status === "fulfilled") {
    for (const m of markets.value.value) {
      if (m.market_cap) caps.push({ id: m.id === "bitcoin" ? "btc" : "eth", label_he: m.id === "bitcoin" ? "ביטקוין" : "את'ריום", market_cap: m.market_cap, approximate: false });
    }
  }
  if (global.status === "fulfilled" && global.value.value.data.total_market_cap.usd) {
    caps.push({ id: "crypto", label_he: "כל שוק הקריפטו", market_cap: global.value.value.data.total_market_cap.usd, approximate: false });
  }
  if (gold.status === "fulfilled") {
    const last = gold.value.value.candles.at(-1)?.close;
    if (last) caps.push({ id: "gold", label_he: "כל הזהב בעולם (הערכה)", market_cap: last * GOLD_TROY_OZ, approximate: true });
  }
  return NextResponse.json({ caps }, { headers: { "Cache-Control": "no-store" } });
}
