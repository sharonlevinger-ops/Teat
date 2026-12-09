import { NextResponse, type NextRequest } from "next/server";
import { allowAction } from "@/lib/cache";
import { getMorningPulse } from "@/lib/pulse";
import { llmAvailable } from "@/lib/summarize";

export const maxDuration = 60;

/** GET /api/morning-pulse[?force=1][&ai=1] → MorningPulsePayload (3–5 key developments, cached per slot). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const force = sp.get("force") === "1" && allowAction("pulse", 120_000);
  // ai=1: Claude summary, only when the user tapped "סכם עם AI".
  const ai = sp.get("ai") === "1";
  if (ai && !llmAvailable()) {
    return NextResponse.json({ error: "no llm", message_he: "סיכום AI לא מוגדר בשרת." }, { status: 503 });
  }
  if (ai && !allowAction("pulse-ai", 30_000)) {
    return NextResponse.json({ error: "too soon", message_he: "ביקשת סיכום לפני רגע. נסה שוב בעוד חצי דקה." }, { status: 429 });
  }
  try {
    return NextResponse.json(await getMorningPulse(force, ai), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ error: "pulse unavailable", detail: (err as Error).message }, { status: 502 });
  }
}
