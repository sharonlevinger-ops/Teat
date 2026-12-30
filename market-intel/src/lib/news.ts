import "server-only";
import { XMLParser } from "fast-xml-parser";
import type { NewsItem, YoutubeBrief } from "@/types/assetIntel";
import { cached } from "./cache";
import { fetchText } from "./http";
import { isMockMode, mockNews, mockYoutube } from "./mock";

const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/** RSS endpoints fail now and then from cloud IPs: one retry after a short pause covers most blips. */
async function fetchTextRetry(url: string, opts: Parameters<typeof fetchText>[1] = {}): Promise<string> {
  try {
    return await fetchText(url, opts);
  } catch (err) {
    console.error(`[rss] ${url.split("?")[0]} failed: ${(err as Error).message}; retrying`);
    await new Promise((r) => setTimeout(r, 700));
    return fetchText(url, opts);
  }
}

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text" });

const asArray = <T,>(v: T | T[] | undefined | null): T[] => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);

const textOf = (v: unknown): string => {
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (v && typeof v === "object" && "#text" in v) return String((v as Record<string, unknown>)["#text"]);
  return "";
};

/* ----------------------------- Google News RSS ----------------------------- */

interface RssItem {
  title?: unknown;
  link?: unknown;
  pubDate?: unknown;
  source?: unknown;
}

export async function fetchNewsHeadlines(query: string, limit = 8, lang: "en" | "he" = "en", days = 2): Promise<NewsItem[]> {
  if (isMockMode()) return mockNews(query);
  const edition = lang === "he" ? "hl=he&gl=IL&ceid=IL:he" : "hl=en-US&gl=US&ceid=US:en";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:${days}d`)}&${edition}`;
  const xml = await fetchTextRetry(url, { timeoutMs: 8000, headers: { "User-Agent": DESKTOP_UA } });
  const doc = parser.parse(xml) as { rss?: { channel?: { item?: RssItem | RssItem[] } } };
  const items = asArray(doc.rss?.channel?.item);
  const seen = new Set<string>();
  const out: NewsItem[] = [];
  for (const it of items) {
    const source = textOf(it.source) || "Google News";
    let title = textOf(it.title).trim();
    const suffix = ` - ${source}`;
    if (title.endsWith(suffix)) title = title.slice(0, -suffix.length);
    const key = title.toLowerCase().slice(0, 60);
    if (!title || seen.has(key)) continue;
    seen.add(key);
    const pub = textOf(it.pubDate);
    out.push({
      title,
      link: textOf(it.link),
      source,
      published_at: pub ? new Date(pub).toISOString() : null,
    });
    if (out.length >= limit) break;
  }
  return out;
}

/* ----------------------------- YouTube RSS ----------------------------- */

export interface YoutubeChannel {
  name: string;
  handle: string;
  /** Best-known channel id; verified at runtime and re-resolved from the handle if it fails. */
  channel_id: string | null;
  focus: "crypto" | "equity";
}

export const YOUTUBE_CHANNELS: YoutubeChannel[] = [
  { name: "Coin Bureau", handle: "CoinBureau", channel_id: "UCqK_GSMbpiV8spgD3ZGloSw", focus: "crypto" },
  { name: "Benjamin Cowen", handle: "intothecryptoverse", channel_id: "UCRvqjQPSeaWn-uEx-w0XOIg", focus: "crypto" },
  { name: "Altcoin Daily", handle: "AltcoinDaily", channel_id: "UCbLhGKVY-bJPcawebgtNfbw", focus: "crypto" },
  { name: "DataDash", handle: "DataDash", channel_id: "UCCatR7nWbYrkVXdxXb4cGXw", focus: "crypto" },
  { name: "Nanalyze", handle: "Nanalyze", channel_id: "UCLesNX-Yc1bb7mSMefESgSw", focus: "equity" },
  { name: "Chip Stock Investor", handle: "ChipStockInvestor", channel_id: "UC3aD-gfmHV_MhMmcwyIu1wA", focus: "equity" },
];

async function resolveChannelId(handle: string): Promise<string> {
  const r = await cached(`yt:handle:${handle}`, 7 * 24 * 3600_000, async () => {
    const html = await fetchText(`https://www.youtube.com/@${encodeURIComponent(handle)}`, {
      timeoutMs: 8000,
      // A desktop UA: with a mobile UA YouTube redirects to m.youtube.com, whose page lacks the channel id.
      headers: { "Accept-Language": "en-US,en;q=0.9", "User-Agent": DESKTOP_UA },
    });
    const m =
      html.match(/"externalId":"(UC[\w-]{22})"/) ??
      html.match(/<meta itemprop="identifier" content="(UC[\w-]{22})"/) ??
      html.match(/"channelId":"(UC[\w-]{22})"/) ??
      html.match(/channel\/(UC[\w-]{22})/);
    if (!m) throw new Error(`cannot resolve channel id for @${handle}`);
    return m[1];
  });
  return r.value;
}

interface FeedEntry {
  "yt:videoId"?: unknown;
  title?: unknown;
  published?: unknown;
  "media:group"?: { "media:thumbnail"?: { "@_url"?: string }; "media:description"?: unknown };
}

export interface RawVideo {
  channel: string;
  focus: "crypto" | "equity";
  video_id: string;
  title: string;
  description: string;
  url: string;
  published_at: string | null;
  thumbnail: string | null;
}

async function fetchFeed(channelId: string): Promise<FeedEntry[]> {
  const xml = await fetchTextRetry(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`, {
    timeoutMs: 8000,
    headers: { "User-Agent": DESKTOP_UA },
  });
  const doc = parser.parse(xml) as { feed?: { entry?: FeedEntry | FeedEntry[] } };
  return asArray(doc.feed?.entry);
}

async function fetchChannelVideos(ch: YoutubeChannel): Promise<RawVideo[]> {
  let entries: FeedEntry[];
  try {
    if (!ch.channel_id) throw new Error("no id");
    entries = await fetchFeed(ch.channel_id);
  } catch {
    entries = await fetchFeed(await resolveChannelId(ch.handle));
  }
  return entries.slice(0, 8).map((e) => {
    const id = textOf(e["yt:videoId"]);
    const pub = textOf(e.published);
    return {
      channel: ch.name,
      focus: ch.focus,
      video_id: id,
      title: textOf(e.title),
      description: textOf(e["media:group"]?.["media:description"]).slice(0, 400),
      url: `https://www.youtube.com/watch?v=${id}`,
      published_at: pub ? new Date(pub).toISOString() : null,
      thumbnail: e["media:group"]?.["media:thumbnail"]?.["@_url"] ?? null,
    };
  });
}

/** Latest videos from all curated channels, cached for 2 hours. Returns also which channels failed. */
export async function getAllChannelVideos(force = false): Promise<{ videos: RawVideo[]; failed: string[]; stale: boolean }> {
  if (isMockMode()) {
    return {
      videos: mockYoutube("שוק").map((b) => ({ ...b, focus: "crypto" as const, description: "" })),
      failed: [],
      stale: false,
    };
  }
  const r = await cached(
    "yt:all",
    2 * 3600_000,
    async () => {
      const results = await Promise.allSettled(YOUTUBE_CHANNELS.map(fetchChannelVideos));
      const videos: RawVideo[] = [];
      const failed: string[] = [];
      results.forEach((res, i) => {
        if (res.status === "fulfilled") videos.push(...res.value);
        else {
          failed.push(YOUTUBE_CHANNELS[i].name);
          console.error(`[youtube] ${YOUTUBE_CHANNELS[i].name} failed: ${(res.reason as Error)?.message}`);
        }
      });
      if (videos.length === 0) throw new Error("all youtube feeds failed");
      videos.sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""));
      return { videos, failed };
    },
    { force, persist: true },
  );
  return { ...r.value, stale: r.status === "stale" };
}

/** Selects videos relevant to an asset by keyword match (ticker/name), most recent first. */
export function filterVideosFor(videos: RawVideo[], keywords: string[], focus: "crypto" | "equity", limit = 4): RawVideo[] {
  const patterns = keywords
    .filter((k) => k.length >= 2)
    .map((k) => new RegExp(`(^|[^A-Za-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9]|$)`, "i"));
  const matches = videos.filter((v) => patterns.some((p) => p.test(v.title) || p.test(v.description)));
  if (matches.length > 0) return matches.slice(0, limit);
  // No direct mention: show the latest general videos from channels with the same focus.
  return videos.filter((v) => v.focus === focus).slice(0, Math.min(2, limit));
}

export function toBriefs(videos: RawVideo[], takeaways: Map<string, string>): YoutubeBrief[] {
  return videos.map((v) => ({
    channel: v.channel,
    video_id: v.video_id,
    title: v.title,
    url: v.url,
    published_at: v.published_at,
    thumbnail: v.thumbnail,
    takeaway_he: takeaways.get(v.video_id) ?? `סרטון חדש מ-${v.channel}. הכותרת מופיעה למעלה (באנגלית).`,
  }));
}
