import { NextResponse, type NextRequest } from "next/server";
import type { AssetType } from "@/types/assetIntel";
import { getSectorMeta, sanitizeTicker } from "@/lib/assets";
import { buildAiSummary } from "@/lib/buildIntel";
import { allowShared } from "@/lib/rateLimit";
import { llmUsable } from "@/lib/summarize";

export const maxDuration = 60;

/** GET /api/ai-summary?ticker=BTC&type=crypto[&cg=id] → AiSummaryPayload. Calls Claude only on this explicit request. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const ticker = sanitizeTicker(sp.get("ticker") ?? "");
  const typeParam = sp.get("type");
  const type: AssetType = typeParam === "crypto" || typeParam === "equity" || typeParam === "sector" ? typeParam : "crypto";
  const cg = sp.get("cg") ?? undefined;
  if (!ticker) return NextResponse.json({ error: "missing ticker" }, { status: 400 });
  if (type === "sector" && !getSectorMeta(ticker)) return NextResponse.json({ error: "unknown sector" }, { status: 404 });
  if (cg && !/^[a-z0-9-]{1,80}$/.test(cg)) return NextResponse.json({ error: "bad coingecko id" }, { status: 400 });
  const llm = await llmUsable();
  if (!llm.usable) return NextResponse.json({ error: "llm_unavailable", message_he: llm.reason_he }, { status: 503 });
  if (!(await allowShared(`ai:${type}:${ticker}:${cg ?? ""}`, 30_000))) {
    return NextResponse.json({ error: "too soon", message_he: "ביקשת סיכום לפני רגע. נסה שוב בעוד חצי דקה." }, { status: 429 });
  }
  try {
    const payload = await buildAiSummary(ticker, type, cg);
    if (payload.news_origin !== "llm" && Object.keys(payload.youtube_takeaways).length === 0) {
      // Claude produced nothing: say why instead of returning the rule-based text as a "success".
      const after = await llmUsable();
      return NextResponse.json(
        { error: "llm_failed", message_he: after.reason_he ?? "ה-AI לא החזיר סיכום כרגע. נסה שוב בעוד חצי דקה." },
        { status: after.usable ? 502 : 503 },
      );
    }
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { error: "ai unavailable", message_he: "לא הצלחנו להכין סיכום AI כרגע.", detail: (err as Error).message },
      { status: 502 },
    );
  }
}
