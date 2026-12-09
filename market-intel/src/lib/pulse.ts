import "server-only";
import type { MorningPulsePayload, NewsItem } from "@/types/assetIntel";
import { CRYPTO_ASSETS, SECTORS, getAssetMeta } from "./assets";
import { cached, invalidateKey } from "./cache";
import { fetchFearGreed, getCryptoSnapshot, getEquityQuotes } from "./marketData";
import { isMockMode } from "./mock";
import { fetchNewsHeadlines, getAllChannelVideos } from "./news";
import { REFRESH_TZ, currentSlotId } from "./schedule";
import { getHealthSnapshot, recordHealth } from "./serverHealth";
import { morningPulseHe } from "./summarize";
import { zonedParts } from "./timeZones";

function greetingHe(): string {
  const h = zonedParts(new Date(), REFRESH_TZ).hour;
  if (h >= 5 && h < 12) return "בוקר טוב שרון";
  if (h >= 12 && h < 17) return "צהריים טובים שרון";
  if (h >= 17 && h < 22) return "ערב טוב שרון";
  return "לילה טוב שרון";
}

async function buildPulse(useLlm: boolean): Promise<MorningPulsePayload> {
  const equitySymbols = ["SPCX", ...SECTORS.flatMap((s) => s.constituents)];
  const [crypto, equities, fng, videos, ...headlineSets] = await Promise.all([
    getCryptoSnapshot(CRYPTO_ASSETS.map((a) => ({ ticker: a.ticker, coingecko_id: a.coingecko_id, binance_symbol: a.binance_symbol }))).catch(
      () => null,
    ),
    getEquityQuotes(equitySymbols),
    fetchFearGreed(),
    getAllChannelVideos().catch(() => ({ videos: [], failed: [], stale: true })),
    fetchNewsHeadlines("crypto market", 6).catch(() => [] as NewsItem[]),
    fetchNewsHeadlines("stock market today", 5).catch(() => [] as NewsItem[]),
    fetchNewsHeadlines("SpaceX", 3).catch(() => [] as NewsItem[]),
    fetchNewsHeadlines("cybersecurity OR quantum computing stocks", 4).catch(() => [] as NewsItem[]),
  ]);

  const movers: Array<{ ticker: string; name_he: string; change_24h_pct: number }> = [];
  for (const it of crypto?.items ?? []) {
    if (it.change_24h_pct !== null) movers.push({ ticker: it.ticker, name_he: getAssetMeta(it.ticker)?.name_he ?? it.ticker, change_24h_pct: it.change_24h_pct });
  }
  const spcx = equities.quotes.find((q) => q.ticker === "SPCX");
  if (spcx?.change_24h_pct !== null && spcx?.change_24h_pct !== undefined) {
    movers.push({ ticker: "SPCX", name_he: "ספייס-X", change_24h_pct: spcx.change_24h_pct });
  }
  const sectors = SECTORS.map((s) => {
    const ch = equities.quotes
      .filter((q) => s.constituents.includes(q.ticker) && q.change_24h_pct !== null)
      .map((q) => q.change_24h_pct as number);
    return { name_he: s.name_he, avg_change_pct: ch.length ? ch.reduce((a, b) => a + b, 0) / ch.length : null };
  });

  const headlines = headlineSets.flat();
  if (headlines.length) recordHealth("news_and_youtube", "live");
  const summary = await morningPulseHe({
    movers,
    sectors,
    fearGreed: fng ? { value: fng.value, label_he: fng.label_he } : null,
    headlines,
    videos: videos.videos,
  }, useLlm);

  return {
    slot_id: currentSlotId(),
    generated_at: new Date().toISOString(),
    greeting_he: greetingHe(),
    items: summary.items,
    movers: [...movers].sort((a, b) => Math.abs(b.change_24h_pct) - Math.abs(a.change_24h_pct)).slice(0, 6),
    summary_origin: summary.origin,
    sources: getHealthSnapshot(),
    is_demo: isMockMode(),
  };
}

/**
 * Default pulse is rule-based (no Claude). `ai` builds the Claude version, only on explicit user request;
 * an AI attempt that fell back to rule-based is not kept, so the next request tries again.
 */
export async function getMorningPulse(force = false, ai = false): Promise<MorningPulsePayload> {
  const key = `${ai ? "pulse-ai" : "pulse"}:${currentSlotId()}`;
  const r = await cached(key, 13 * 3600_000, () => buildPulse(ai), { force, persist: true });
  if (ai && r.value.summary_origin !== "llm") await invalidateKey(key);
  return { ...r.value, greeting_he: greetingHe(), sources: getHealthSnapshot() };
}
