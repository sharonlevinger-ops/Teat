import "server-only";
import type { Candle, NewsItem, YoutubeBrief } from "@/types/assetIntel";

/**
 * DEMO MODE ONLY (MARKET_DATA_MOCK=1): deterministic synthetic data so the UI can be developed
 * offline. Every payload built from this module is flagged `is_demo: true` and labeled in the UI.
 */

export function isMockMode(): boolean {
  return process.env.MARKET_DATA_MOCK === "1";
}

const BASE_PRICES: Record<string, number> = {
  BTC: 98000, ETH: 3600, XRP: 2.3, SOL: 190, ADA: 0.85, POL: 0.42, BABY: 0.11, LINK: 21,
  XLM: 0.38, ALGO: 0.31, SUI: 3.9, ONDO: 1.4, HBAR: 0.27, QNT: 105, XDC: 0.07, IOTA: 0.29,
  SPCX: 132, PANW: 195, CRWD: 420, FTNT: 98, CHKP: 215, CIBR: 72, IONQ: 48, RGTI: 18,
  QBTS: 9, QTUM: 95, "^GSPC": 6400,
};

function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1_000_000) / 1_000_000;
  };
}

/** Random-walk daily candles ending today at roughly the base price. */
export function mockDailyCandles(ticker: string, days: number, crypto: boolean): Candle[] {
  const rand = rng(seedFrom(ticker));
  const end = BASE_PRICES[ticker] ?? 10 + (seedFrom(ticker) % 200);
  const vol = crypto ? 0.035 : 0.02;
  const closes: number[] = [];
  let p = 1;
  for (let i = 0; i < days; i++) {
    p *= Math.exp((rand() - 0.49) * vol * 2);
    closes.push(p);
  }
  const scale = end / closes[closes.length - 1];
  const today = Math.floor(Date.now() / 86400000) * 86400;
  const out: Candle[] = [];
  for (let i = 0; i < days; i++) {
    const close = closes[i] * scale;
    const open = (i > 0 ? closes[i - 1] : closes[i]) * scale;
    const high = Math.max(open, close) * (1 + rand() * vol * 0.6);
    const low = Math.min(open, close) * (1 - rand() * vol * 0.6);
    out.push({
      timestamp: today - (days - 1 - i) * 86400,
      open,
      high,
      low,
      close,
      volume: Math.round(1e6 * (0.5 + rand())),
    });
  }
  if (!crypto) {
    return out.filter((c) => {
      const d = new Date(c.timestamp * 1000).getUTCDay();
      return d !== 0 && d !== 6;
    });
  }
  return out;
}

export function mockQuote(ticker: string): { price: number; prevClose: number } {
  const daily = mockDailyCandles(ticker, 3, false);
  const minuteJitter = 1 + Math.sin(Date.now() / 20000 + seedFrom(ticker)) * 0.002;
  const last = daily[daily.length - 1];
  const prev = daily[daily.length - 2] ?? last;
  return { price: last.close * minuteJitter, prevClose: prev.close };
}

export function mockNews(label: string): NewsItem[] {
  const now = Date.now();
  return [1, 2, 3, 4].map((i) => ({
    title: `[הדגמה] כותרת לדוגמה ${i} על ${label}`,
    link: "https://example.com/demo",
    source: "מצב הדגמה",
    published_at: new Date(now - i * 3600_000).toISOString(),
  }));
}

export function mockYoutube(label: string): YoutubeBrief[] {
  return ["Coin Bureau", "Benjamin Cowen"].map((channel, i) => ({
    channel,
    video_id: `demo${i}`,
    title: `[הדגמה] סרטון לדוגמה על ${label}`,
    url: "https://www.youtube.com/",
    published_at: new Date(Date.now() - (i + 1) * 7200_000).toISOString(),
    thumbnail: null,
    takeaway_he: "זה מצב הדגמה. כשהמערכת מחוברת לאינטרנט, כאן יופיע סיכום אמיתי של הסרטון בעברית.",
  }));
}
