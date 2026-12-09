import "server-only";
import { kv, sharedKvConfigured } from "./kv";
import { isoDate, zonedParts } from "./timeZones";
import { REFRESH_TZ } from "./schedule";

/**
 * Daily cap on Claude calls (protects against surprise bills).
 * Counter per Israel calendar day in shared storage (atomic in Redis).
 * LLM_DAILY_CAP overrides the default.
 */

const DEFAULT_CAP = 250;

export function llmDailyCap(): number {
  const n = Number(process.env.LLM_DAILY_CAP);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_CAP;
}

const dayKey = () => `llm-usage/${isoDate(zonedParts(new Date(), REFRESH_TZ))}`;
/** Counters outlive the Israel day comfortably and then expire on their own. */
const COUNTER_TTL_MS = 36 * 3600_000;

export async function llmCallsToday(): Promise<number> {
  try {
    const raw = await kv().get<unknown>(dayKey());
    if (typeof raw === "number") return raw;
    // Format used before 1.4.0: { count }.
    if (raw && typeof raw === "object" && typeof (raw as { count?: unknown }).count === "number") return (raw as { count: number }).count;
    return 0;
  } catch {
    return 0;
  }
}

/**
 * Reserves one call with an atomic increment (Redis INCR). Returns false when today's cap is reached.
 * When shared storage is configured but unreachable, it refuses (fail closed) so the budget guard cannot be bypassed.
 */
export async function reserveLlmCall(): Promise<boolean> {
  try {
    const n = await kv().incr(dayKey(), COUNTER_TTL_MS);
    return n <= llmDailyCap();
  } catch {
    return !sharedKvConfigured();
  }
}
