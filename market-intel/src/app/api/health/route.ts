import { NextResponse } from "next/server";
import { isMockMode } from "@/lib/mock";
import { currentSlotId, nextSlotLabelHe } from "@/lib/schedule";
import { getHealthSnapshot } from "@/lib/serverHealth";
import { llmAvailable } from "@/lib/summarize";

/** GET /api/health → server-side view of each data source + schedule info. */
export async function GET() {
  return NextResponse.json(
    {
      sources: getHealthSnapshot(),
      slot_id: currentSlotId(),
      next_refresh_he: nextSlotLabelHe(),
      llm_summaries: llmAvailable(),
      fundamentals_provider: process.env.FINNHUB_API_KEY ? "Finnhub" : null,
      is_demo: isMockMode(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
