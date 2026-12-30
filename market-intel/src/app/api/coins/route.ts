import { NextResponse } from "next/server";
import { getCoins } from "@/lib/coinRankLoad";

export const maxDuration = 60;

/** GET /api/coins → the week's biggest gainers with reasons, and the 10 strongest coins by fixed rules. */
export async function GET() {
  try {
    return NextResponse.json(await getCoins(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error(`[coins] ${(err as Error).message}`);
    return NextResponse.json({ error: "coin data unavailable" }, { status: 502 });
  }
}
