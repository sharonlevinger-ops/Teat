import "server-only";
import type { SourceHealthStatus, SourceKey, SourceState } from "@/types/assetIntel";

/** Records the outcome of the latest upstream call per source, for /api/health and the morning pulse. */

interface HealthGlobals {
  __marketIntelHealth?: Map<SourceKey, SourceHealthStatus>;
}
const g = globalThis as unknown as HealthGlobals;
const registry: Map<SourceKey, SourceHealthStatus> = (g.__marketIntelHealth ??= new Map());

const PROVIDERS: Record<SourceKey, string> = {
  crypto_live: "Binance / CoinGecko",
  equities_quotes: "Finnhub / Nasdaq / Yahoo Finance",
  news_and_youtube: "Google News RSS / YouTube RSS",
};

const MESSAGES: Record<SourceState, string> = {
  live: "הנתונים מגיעים ישירות מהמקור ומתעדכנים.",
  cached: "מוצגים נתונים שנשמרו לאחרונה, כדי לחסוך בבקשות. הם עדיין עדכניים.",
  fallback: "המקור הראשי לא זמין, אז משתמשים במקור גיבוי.",
  stale: "אין חיבור למקור. מוצגים הנתונים האחרונים שנשמרו, וייתכן שהם ישנים.",
};

export function recordHealth(source: SourceKey, state: SourceState, provider?: string, message?: string): void {
  registry.set(source, {
    source,
    state,
    provider: provider ?? PROVIDERS[source],
    last_updated: new Date().toISOString(),
    message_he: message ?? MESSAGES[state],
  });
}

export function getHealthSnapshot(): SourceHealthStatus[] {
  return (Object.keys(PROVIDERS) as SourceKey[]).map(
    (k) =>
      registry.get(k) ?? {
        source: k,
        state: "stale" as const,
        provider: PROVIDERS[k],
        last_updated: null,
        message_he: "עדיין לא היה ניסיון למשוך נתונים מהמקור הזה.",
      },
  );
}

export function cacheStatusToState(status: "live" | "cached" | "stale", usedFallback: boolean): SourceState {
  if (status === "stale") return "stale";
  if (usedFallback) return "fallback";
  return status;
}
