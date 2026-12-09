import { NextResponse, type NextRequest } from "next/server";
import { sanitizeTicker } from "@/lib/assets";
import { getEarningsMany } from "@/lib/earnings";

/** GET /api/earnings?symbols=PANW,CRWD → next earnings date, time of day, EPS consensus, last report. */
export async function GET(req: NextRequest) {
  const symbols = (req.nextUrl.searchParams.get("symbols") ?? "")
    .split(",")
    .map(sanitizeTicker)
    .filter(Boolean)
    .slice(0, 30);
  const items = await getEarningsMany(symbols);
  return NextResponse.json({ items, fetched_at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
