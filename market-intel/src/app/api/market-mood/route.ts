import { NextResponse } from "next/server";
import { fetchBtcDominance, fetchFearGreed } from "@/lib/marketData";

/** GET /api/market-mood → crypto fear & greed index and Bitcoin dominance (both cached on the server). */
export async function GET() {
  const [fng, dom] = await Promise.all([fetchFearGreed().catch(() => null), fetchBtcDominance().catch(() => null)]);
  return NextResponse.json(
    { fear_greed: fng ? { value: fng.value, label: fng.label_he } : null, btc_dominance: dom },
    { headers: { "Cache-Control": "public, max-age=600" } },
  );
}
