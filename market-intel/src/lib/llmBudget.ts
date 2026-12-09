import "server-only";
import { kv } from "./kv";
import { isoDate, zonedParts } from "./timeZones";
import { REFRESH_TZ } from "./schedule";

/**
 * Daily cap on Claude calls (protects against surprise bills).
 * Counter per Israel calendar day in Netlify Blobs; approximate under concurrency, which is fine for a budget guard.
 * LLM_DAILY_CAP overrides the default.
 */

const DEFAULT_CAP = 250;

export function llmDailyCap(): number {
  const n = Number(process.env.LLM_DAILY_CAP);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_CAP;
}

const dayKey = () => `llm-usage/${isoDate(zonedParts(new Date(), REFRESH_TZ))}`;

export async function llmCallsToday(): Promise<number> {
  try {
    return (await kv().get<{ count: number }>(dayKey()))?.count ?? 0;
  } catch {
    return 0;
  }
}

/** Reserves one call. Returns false when today's cap is reached (callers then use the rule-based fallback). */
export async function reserveLlmCall(): Promise<boolean> {
  const key = dayKey();
  try {
    const store = kv();
    const count = (await store.get<{ count: number }>(key))?.count ?? 0;
    if (count >= llmDailyCap()) return false;
    await store.set(key, { count: count + 1 });
    return true;
  } catch {
    // Storage unavailable: do not block summaries because of the budget guard itself.
    return true;
  }
}
