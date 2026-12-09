import { NextResponse, type NextRequest } from "next/server";
import { getSectorMeta, resolveMeta, sanitizeTicker } from "@/lib/assets";
import { getNewsDigest } from "@/lib/buildIntel";

/** GET /api/news?ticker=SOL&type=crypto → { news: DailyNews, origin } (cached per 08:00/17:00 slot). */
export async function GET(req: NextRequest) {
  const ticker = sanitizeTicker(req.nextUrl.searchParams.get("ticker") ?? "");
  const type = req.nextUrl.searchParams.get("type");
  if (!ticker) return NextResponse.json({ error: "missing ticker" }, { status: 400 });
  const sector = type === "sector" ? getSectorMeta(ticker) : undefined;
  if (sector) return NextResponse.json(await getNewsDigest(sector.id, sector.name_en, sector.news_query));
  const meta = resolveMeta(ticker, type === "equity" ? "equity" : "crypto");
  return NextResponse.json(await getNewsDigest(meta.ticker, meta.name, meta.news_query));
}
