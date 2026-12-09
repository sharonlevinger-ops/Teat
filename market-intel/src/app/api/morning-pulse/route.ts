import { NextResponse, type NextRequest } from "next/server";
import { allowAction } from "@/lib/cache";
import { getMorningPulse } from "@/lib/pulse";

export const maxDuration = 60;

/** GET /api/morning-pulse[?force=1] → MorningPulsePayload (3–5 key developments, cached per slot). */
export async function GET(req: NextRequest) {
  const force = req.nextUrl.searchParams.get("force") === "1" && allowAction("pulse", 120_000);
  try {
    return NextResponse.json(await getMorningPulse(force), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json({ error: "pulse unavailable", detail: (err as Error).message }, { status: 502 });
  }
}
