import { NextResponse, type NextRequest } from "next/server";
import type { AssetType } from "@/types/assetIntel";
import { getSectorMeta, sanitizeTicker } from "@/lib/assets";
import { buildAssetIntel } from "@/lib/buildIntel";
import { allowShared } from "@/lib/rateLimit";

export const maxDuration = 60;

/** GET /api/intel?ticker=BTC&type=crypto[&cg=coingecko-id][&force=1] → AssetIntelPayload */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ticker = sanitizeTicker(sp.get("ticker") ?? "");
  const typeParam = sp.get("type");
  const type: AssetType = typeParam === "crypto" || typeParam === "equity" || typeParam === "sector" ? typeParam : "crypto";
  const cg = sp.get("cg") ?? undefined;
  if (!ticker) return NextResponse.json({ error: "missing ticker" }, { status: 400 });
  if (type === "sector" && !getSectorMeta(ticker)) return NextResponse.json({ error: "unknown sector" }, { status: 404 });
  if (cg && !/^[a-z0-9-]{1,80}$/.test(cg)) return NextResponse.json({ error: "bad coingecko id" }, { status: 400 });

  // Manual refresh is allowed once per 60s per asset to protect free-tier limits.
  const force = sp.get("force") === "1" && (await allowShared(`intel:${type}:${ticker}`, 60_000));
  try {
    const payload = await buildAssetIntel(ticker, type, { coingeckoId: cg, force });
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { error: "intel unavailable", message_he: "לא הצלחנו לטעון את הנתונים של הנכס הזה כרגע.", detail: (err as Error).message },
      { status: 502 },
    );
  }
}
