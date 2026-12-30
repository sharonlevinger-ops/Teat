import { NextResponse } from "next/server";
import { getWorld } from "@/lib/worldLoad";

export const maxDuration = 60;

/** GET /api/world → world events that move markets, by topic, plus oil / gold / dollar moves. */
export async function GET() {
  return NextResponse.json(await getWorld(), { headers: { "Cache-Control": "no-store" } });
}
