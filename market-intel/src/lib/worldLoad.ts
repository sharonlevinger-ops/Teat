import "server-only";
import { cached } from "./cache";
import { getEquityQuotes } from "./marketData";
import { isMockMode } from "./mock";
import { fetchNewsHeadlines } from "./news";
import { pickWorldHeadlines, WORLD_GAUGES, WORLD_ORDER, WORLD_TOPICS, type WorldGauge, type WorldHeadline, type WorldPayload, type WorldTopicId } from "./world";

const TTL = 20 * 60_000;
const PER_TOPIC = 6;

/** Topics where the direction matters most: English headlines are read too, for the direction only. */
const WITH_EVIDENCE: WorldTopicId[] = ["energy", "war", "rates"];

interface TopicLists {
  shown: WorldHeadline[];
  evidence: WorldHeadline[];
}

async function topicHeadlines(id: WorldTopicId): Promise<TopicLists> {
  const r = await cached(
    `world3:${id}`,
    TTL,
    async () => {
      const t = WORLD_TOPICS[id];
      // Hebrew sources first; English fills in only when there are few.
      const he = pickWorldHeadlines(id, await fetchNewsHeadlines(t.query, 40, "he").catch(() => []), PER_TOPIC);
      const need = he.length < 3;
      if (!need && !WITH_EVIDENCE.includes(id)) return { shown: he, evidence: [] };
      const load = fetchNewsHeadlines(t.query_en, 20).then((x) => pickWorldHeadlines(id, x, PER_TOPIC));
      if (need) return { shown: [...he, ...(await load)].slice(0, PER_TOPIC), evidence: [] };
      return { shown: he, evidence: await load.catch(() => []) };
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
          return { shown: [], evidence: [] } as TopicLists;
        }),
      ),
    ),
    isMockMode() ? null : loadGauges().catch(() => null),
  ]);
  // The same story is shown once, under the first topic it fits.
  const seen = new Set<string>();
  const topics = WORLD_ORDER.map((id, i) => ({
    id,
    evidence: lists[i].evidence,
    headlines: lists[i].shown.filter((h) => {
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
