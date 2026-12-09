import { NextResponse, type NextRequest } from "next/server";
import { getSectorMeta, resolveMeta, sanitizeTicker } from "@/lib/assets";
import { getYoutubeDigest } from "@/lib/buildIntel";

/** GET /api/youtube?ticker=BTC&type=crypto → { briefs: YoutubeBrief[], origin } */
export async function GET(req: NextRequest) {
  const ticker = sanitizeTicker(req.nextUrl.searchParams.get("ticker") ?? "BTC");
  const type = req.nextUrl.searchParams.get("type");
  const sector = type === "sector" ? getSectorMeta(ticker) : undefined;
  if (sector) {
    return NextResponse.json(await getYoutubeDigest(sector.id, [...sector.constituents, sector.name_en.split(" ")[0]], "equity"));
  }
  const meta = resolveMeta(ticker, type === "equity" ? "equity" : "crypto");
  return NextResponse.json(await getYoutubeDigest(meta.ticker, [meta.ticker, meta.name], meta.asset_type === "crypto" ? "crypto" : "equity"));
}
