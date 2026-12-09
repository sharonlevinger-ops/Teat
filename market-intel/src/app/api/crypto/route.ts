import { NextResponse, type NextRequest } from "next/server";
import type { CryptoSnapshotResponse } from "@/types/assetIntel";
import { resolveMeta, sanitizeTicker } from "@/lib/assets";
import { getCryptoSnapshot } from "@/lib/marketData";
import { isMockMode } from "@/lib/mock";
import { recordHealth } from "@/lib/serverHealth";

/**
 * GET /api/crypto?tickers=BTC,ETH&ids=TICKER:coingecko-id,...
 * REST snapshot used for first paint, for non-Binance tokens (XDC) and as WebSocket fallback.
 */
export async function GET(req: NextRequest) {
  const tickers = (req.nextUrl.searchParams.get("tickers") ?? "").split(",").map(sanitizeTicker).filter(Boolean).slice(0, 60);
  const customIds = new Map(
    (req.nextUrl.searchParams.get("ids") ?? "")
      .split(",")
      .map((p) => p.split(":"))
      .filter((p) => p.length === 2 && /^[a-z0-9-]+$/.test(p[1]))
      .map(([t, id]) => [sanitizeTicker(t), id] as const),
  );
  try {
    const reqs = tickers.map((t) => {
      const m = resolveMeta(t, "crypto", customIds.get(t));
      return { ticker: t, coingecko_id: m.coingecko_id, binance_symbol: m.binance_symbol };
    });
    const snap = await getCryptoSnapshot(reqs);
    recordHealth("crypto_live", snap.origin === "fallback" ? "fallback" : snap.origin === "live" ? "live" : "cached", "CoinGecko / Binance REST");
    const body: CryptoSnapshotResponse = { items: snap.items, origin: snap.origin, fetched_at: new Date().toISOString(), is_demo: isMockMode() };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch {
    recordHealth("crypto_live", "stale", "CoinGecko / Binance REST", "מקורות הגיבוי לקריפטו לא זמינים כרגע.");
    return NextResponse.json({ error: "crypto snapshot unavailable" }, { status: 502 });
  }
}
