import "server-only";
import { cached } from "./cache";
import { getEquityQuotes } from "./marketData";
import { isMockMode } from "./mock";
import { fetchNewsHeadlines } from "./news";
import { pickWorldHeadlines, WORLD_GAUGES, WORLD_ORDER, WORLD_TOPICS, type WorldGauge, type WorldHeadline, type WorldPayload, type WorldTopicId } from "./world";

const TTL = 20 * 60_000;
const PER_TOPIC = 6;

async function topicHeadlines(id: WorldTopicId): Promise<WorldHeadline[]> {
  const r = await cached(
    `world2:${id}`,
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

/** At most one round of quotes per 10 minutes, so the free quota stays with the user's own stocks. */
async function loadGauges(): Promise<WorldGauge[]> {
  const r = await cached(
    "world:gauges",
    10 * 60_000,
    async () => {
      const { quotes } = await getEquityQuotes(WORLD_GAUGES.map((g) => g.ticker));
      const out = WORLD_GAUGES.map((g, i) => {
        const q = quotes[i];
        // A saved price is fine for a daily change while it is from the last few hours.
        const fresh = q && Date.now() - q.updated_at < 6 * 3600_000;
        return { id: g.id, ticker: g.ticker, change_pct: fresh ? q.change_24h_pct : null };
      });
      if (out.every((g) => g.change_pct === null)) throw new Error("no gauge prices");
      return out;
    },
    { persist: true, keepLastGood: true, maxStaleMs: 6 * 3600_000 },
  );
  return r.value;
}

export async function getWorld(): Promise<WorldPayload> {
  const failed: WorldTopicId[] = [];
  const [lists, gauges] = await Promise.all([
    Promise.all(
      WORLD_ORDER.map((id) =>
        topicHeadlines(id).catch((err: Error) => {
          console.error(`[world] ${id}: ${err.message}`);
          failed.push(id);
          return [] as WorldHeadline[];
        }),
      ),
    ),
    isMockMode() ? null : loadGauges().catch(() => null),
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
    gauges: gauges ?? [],
    failed,
    fetched_at: new Date().toISOString(),
  };
}
