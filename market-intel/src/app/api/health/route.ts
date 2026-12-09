import { NextResponse } from "next/server";
import { isMockMode } from "@/lib/mock";
import { currentSlotId, nextSlotLabelHe } from "@/lib/schedule";
import { getHealthSnapshot } from "@/lib/serverHealth";
import { llmCallsToday, llmDailyCap } from "@/lib/llmBudget";
import { llmUsable } from "@/lib/summarize";

/** GET /api/health → server-side view of each data source + schedule info. */
export async function GET() {
  const llm = await llmUsable();
  return NextResponse.json(
    {
      sources: getHealthSnapshot(),
      slot_id: currentSlotId(),
      next_refresh_he: nextSlotLabelHe(),
      llm_summaries: llm.usable,
      llm_unavailable_reason_he: llm.reason_he,
      llm_calls_today: await llmCallsToday(),
      llm_daily_cap: llmDailyCap(),
      fundamentals_provider: process.env.FINNHUB_API_KEY ? "Finnhub" : null,
      is_demo: isMockMode(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
