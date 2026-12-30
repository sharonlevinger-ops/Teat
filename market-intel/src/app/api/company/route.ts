import { NextResponse, type NextRequest } from "next/server";
import { sanitizeTicker } from "@/lib/assets";
import { getCompany } from "@/lib/company/load";

export const maxDuration = 60;

/** GET /api/company?ticker=CRWD → CompanyPayload (official filings, EPS history, analysts, insider trades). */
export async function GET(req: NextRequest) {
  const ticker = sanitizeTicker(req.nextUrl.searchParams.get("ticker") ?? "");
  if (!ticker || ticker.startsWith("^")) return NextResponse.json({ error: "missing ticker" }, { status: 400 });
  try {
    return NextResponse.json(await getCompany(ticker), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error(`[company] ${ticker}: ${(err as Error).message}`);
    return NextResponse.json({ error: "company unavailable", message_he: "הדוחות הרשמיים לא זמינים כרגע. נסו שוב בעוד כמה דקות." }, { status: 502 });
  }
}
