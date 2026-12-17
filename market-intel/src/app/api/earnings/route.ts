import { NextResponse, type NextRequest } from "next/server";
import { sanitizeTicker } from "@/lib/assets";
import { getEarningsManyWithFailures } from "@/lib/earnings";

/** GET /api/earnings?symbols=PANW,CRWD → next earnings date, time of day, EPS consensus, last report. */
export async function GET(req: NextRequest) {
  const symbols = (req.nextUrl.searchParams.get("symbols") ?? "")
    .split(",")
    .map(sanitizeTicker)
    .filter(Boolean)
    .slice(0, 30);
  const { items, failed } = await getEarningsManyWithFailures(symbols);
  return NextResponse.json({ items, failed, fetched_at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
