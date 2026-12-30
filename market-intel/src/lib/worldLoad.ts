import "server-only";
import { cached } from "./cache";
import { getEquityQuotes } from "./marketData";
import { isMockMode } from "./mock";
import { fetchNewsHeadlines } from "./news";
import { pickWorldHeadlines, WORLD_GAUGES, WORLD_ORDER, WORLD_TOPICS, type WorldHeadline, type WorldPayload, type WorldTopicId } from "./world";

const TTL = 20 * 60_000;
const PER_TOPIC = 6;

async function topicHeadlines(id: WorldTopicId): Promise<WorldHeadline[]> {
  const r = await cached(
    `world:${id}`,
    TTL,
    async () => {
      const t = WORLD_TOPICS[id];
      // Hebrew sources first; English fills in only when there are few.
      const he = pickWorldHeadlines(id, await fetchNewsHeadlines(t.query, 40, "he").catch(() => []), PER_TOPIC);
      if (he.length >= 3) return he;
      const en = pickWorldHeadlines(id, await fetchNewsHeadlines(t.query_en, 20), PER_TOPIC);
      return [...he, ...en].slice(0, PER_TOPIC);
    },
    { persist: true, maxStaleMs: 24 * 3600_000 },
  );
  return r.value;
}

export async function getWorld(): Promise<WorldPayload> {
  const failed: WorldTopicId[] = [];
  const [lists, quotes] = await Promise.all([
    Promise.all(
      WORLD_ORDER.map((id) =>
        topicHeadlines(id).catch((err: Error) => {
          console.error(`[world] ${id}: ${err.message}`);
          failed.push(id);
          return [] as WorldHeadline[];
        }),
      ),
    ),
    isMockMode() ? null : getEquityQuotes(WORLD_GAUGES.map((g) => g.ticker)).catch(() => null),
  ]);
  // The same story is shown once, under the first topic it fits.
  const seen = new Set<string>();
  const topics = WORLD_ORDER.map((id, i) => ({
    id,
    headlines: lists[i].filter((h) => {
      const k = h.title.slice(0, 50);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }),
  }));
  return {
    topics,
    gauges: WORLD_GAUGES.map((g, i) => ({ id: g.id, ticker: g.ticker, change_pct: quotes?.quotes[i]?.is_stale ? null : (quotes?.quotes[i]?.change_24h_pct ?? null) })),
    failed,
    fetched_at: new Date().toISOString(),
  };
}
