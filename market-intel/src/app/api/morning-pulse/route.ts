import { NextResponse, type NextRequest } from "next/server";
import { allowShared } from "@/lib/rateLimit";
import { getMorningPulse } from "@/lib/pulse";
import { llmUsable } from "@/lib/summarize";

export const maxDuration = 60;

/** GET /api/morning-pulse[?force=1][&ai=1] → MorningPulsePayload (3–5 key developments, cached per slot). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const force = sp.get("force") === "1" && (await allowShared("pulse", 120_000));
  // ai=1: Claude summary, only when the user tapped "סכם עם AI".
  const ai = sp.get("ai") === "1";
  if (ai) {
    const llm = await llmUsable();
    if (!llm.usable) return NextResponse.json({ error: "llm_unavailable", message_he: llm.reason_he }, { status: 503 });
  }
  if (ai && !(await allowShared("pulse-ai", 30_000))) {
    return NextResponse.json({ error: "too soon", message_he: "ביקשת סיכום לפני רגע. נסה שוב בעוד חצי דקה." }, { status: 429 });
  }
  try {
    const pulse = await getMorningPulse(force, ai);
    if (ai && pulse.summary_origin !== "llm") {
      const after = await llmUsable();
      return NextResponse.json(
        { error: "llm_failed", message_he: after.reason_he ?? "ה-AI לא החזיר סיכום כרגע. נסה שוב בעוד חצי דקה." },
        { status: after.usable ? 502 : 503 },
      );
    }
    return NextResponse.json(pulse, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ error: "pulse unavailable", detail: (err as Error).message }, { status: 502 });
  }
}
