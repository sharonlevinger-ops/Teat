"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type {
  CryptoSnapshotResponse,
  EquityQuotesResponse,
  LiveQuote,
  MarketSession,
  SourceHealthStatus,
  SourceKey,
  SourceState,
  WatchlistEntry,
} from "@/types/assetIntel";
import { resolveMeta } from "@/lib/assets";
import { equityPollInterval, SESSION_LABEL_HE, usMarketSession } from "@/lib/marketSession";
import { evaluatePriceRules } from "@/lib/thresholdAlerts";
import { liveTickersFor, useWatchlist } from "./useWatchlist";
import { positionEntries, usePositions } from "@/lib/portfolio";

/**
 * Global live market layer:
 *  - Crypto: Binance public WebSocket (miniTicker, ~1s) with REST fallback via /api/crypto.
 *  - Equities/ETFs: polling /api/quotes every 15–30s in US trading hours (5 min when closed).
 *  - Source health for the top bar.
 *  - Threshold-alert evaluation on every flushed price update.
 */

const BINANCE_WS_HOSTS = ["wss://stream.binance.com:9443/stream?streams=", "wss://data-stream.binance.vision/stream?streams="];
const FLUSH_MS = 1000;
const WS_SILENCE_MS = 15_000;
const REST_FALLBACK_MS = 20_000;

interface LiveMarketContextValue {
  quotes: Record<string, LiveQuote>;
  health: Record<SourceKey, SourceHealthStatus>;
  session: MarketSession;
  isDemo: boolean;
  /** Adds tickers outside the watchlist (e.g. the asset being viewed) to the live layer. */
  setExtraEntries: (entries: WatchlistEntry[]) => void;
  reportHealth: (source: SourceKey, state: SourceState, message_he?: string, provider?: string) => void;
  refreshNow: () => void;
}

const LiveMarketContext = createContext<LiveMarketContextValue | null>(null);

const HEALTH_MSG: Record<SourceState, string> = {
  live: "מחובר. הנתונים מתעדכנים בזמן אמת.",
  cached: "מוצגים נתונים שנשמרו לאחרונה.",
  fallback: "המקור הראשי לא זמין, אז משתמשים במקור גיבוי.",
  stale: "אין חיבור כרגע. ייתכן שהנתונים ישנים.",
};

function initialHealth(): Record<SourceKey, SourceHealthStatus> {
  const mk = (source: SourceKey, provider: string): SourceHealthStatus => ({
    source,
    state: "stale",
    last_updated: null,
    provider,
    message_he: "מתחבר…",
  });
  return {
    crypto_live: mk("crypto_live", "Binance WebSocket"),
    equities_quotes: mk("equities_quotes", "Nasdaq / Yahoo Finance"),
    news_and_youtube: mk("news_and_youtube", "Google News / YouTube RSS"),
  };
}

export function LiveMarketProvider({ children }: { children: ReactNode }) {
  const { list } = useWatchlist();
  const [extra, setExtra] = useState<WatchlistEntry[]>([]);
  const [quotes, setQuotes] = useState<Record<string, LiveQuote>>({});
  const [health, setHealth] = useState<Record<SourceKey, SourceHealthStatus>>(initialHealth);
  const [session, setSession] = useState<MarketSession>(() => usMarketSession());
  const [isDemo, setIsDemo] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const pending = useRef<Record<string, LiveQuote>>({});
  const lastWsMessage = useRef<number>(0);
  const restFallbackActive = useRef(false);

  const [positions] = usePositions();
  const positionList = useMemo(() => positionEntries(positions), [positions]);

  const merged = useMemo(() => {
    const seen = new Set<string>();
    // Watchlist + open portfolio positions + the asset currently open on screen.
    return [...list, ...positionList, ...extra].filter((e) => {
      const k = `${e.asset_type}:${e.ticker}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [list, positionList, extra]);

  const { crypto, equities } = useMemo(() => liveTickersFor(merged), [merged]);
  const cryptoKey = crypto.map((c) => `${c.ticker}~${c.coingecko_id ?? ""}`).join(",");
  const equitiesKey = equities.join(",");

  const reportHealth = useCallback((source: SourceKey, state: SourceState, message_he?: string, provider?: string) => {
    setHealth((h) => ({
      ...h,
      [source]: {
        ...h[source],
        state,
        provider: provider ?? h[source].provider,
        last_updated: new Date().toISOString(),
        message_he: message_he ?? HEALTH_MSG[state],
      },
    }));
  }, []);

  const queueQuote = useCallback((q: LiveQuote) => {
    pending.current[q.ticker] = q;
  }, []);

  /* ---------- Flush buffered quotes once per second + evaluate alerts ---------- */
  useEffect(() => {
    const id = window.setInterval(() => {
      const batch = pending.current;
      const keys = Object.keys(batch);
      if (keys.length) {
        pending.current = {};
        setQuotes((prev) => ({ ...prev, ...batch }));
        for (const k of keys) evaluatePriceRules(k, batch[k].price, batch[k].change_24h_pct);
      }
      // WebSocket liveness → crypto health
      const since = Date.now() - lastWsMessage.current;
      if (lastWsMessage.current && since < 10_000) {
        setHealth((h) =>
          h.crypto_live.state === "live" && Date.now() - new Date(h.crypto_live.last_updated ?? 0).getTime() < 5000
            ? h
            : { ...h, crypto_live: { ...h.crypto_live, state: "live", provider: "Binance WebSocket", last_updated: new Date().toISOString(), message_he: "מחובר לבייננס. המחירים מתעדכנים כל שנייה." } },
        );
      }
    }, FLUSH_MS);
    return () => window.clearInterval(id);
  }, []);

  /* ---------- Crypto REST snapshot (first paint, non-Binance tokens, fallback) ---------- */
  const fetchCryptoSnapshot = useCallback(
    async (entries: WatchlistEntry[], markHealth: boolean) => {
      if (entries.length === 0) return;
      const ids = entries.filter((e) => e.coingecko_id).map((e) => `${e.ticker}:${e.coingecko_id}`);
      const url = `/api/crypto?tickers=${encodeURIComponent(entries.map((e) => e.ticker).join(","))}${ids.length ? `&ids=${encodeURIComponent(ids.join(","))}` : ""}`;
      try {
        const res = await fetch(url, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as CryptoSnapshotResponse;
        if (data.is_demo) setIsDemo(true);
        for (const it of data.items) {
          if (it.price === null) continue;
          // Never overwrite a fresher WebSocket tick with a REST value.
          const cur = pending.current[it.ticker];
          if (cur && cur.origin === "live" && Date.now() - cur.updated_at < 5000) continue;
          queueQuote({ ticker: it.ticker, price: it.price, change_24h_pct: it.change_24h_pct, updated_at: Date.now(), origin: data.origin });
        }
        if (!markHealth && !data.is_demo) {
          // First paint from REST while the live stream connects: "cached", not "stale".
          setHealth((h) =>
            h.crypto_live.last_updated
              ? h
              : { ...h, crypto_live: { ...h.crypto_live, state: "cached", provider: "CoinGecko REST", last_updated: new Date().toISOString(), message_he: "מחירים ראשוניים מ-CoinGecko. מתחבר לזרם החי של בייננס…" } },
          );
        }
        if (!markHealth && data.is_demo) reportHealth("crypto_live", "cached", "מצב הדגמה: נתונים סינתטיים.", "Demo");
        if (markHealth) {
          reportHealth(
            "crypto_live",
            data.is_demo ? "cached" : "fallback",
            data.is_demo ? "מצב הדגמה: נתונים סינתטיים." : "החיבור החי לבייננס לא זמין, אז המחירים מתעדכנים מ-CoinGecko כל 20 שניות.",
            "CoinGecko REST",
          );
        }
      } catch {
        if (markHealth) reportHealth("crypto_live", "stale", "אין חיבור למקורות הקריפטו כרגע. מוצגים המחירים האחרונים שנשמרו.");
      }
    },
    [queueQuote, reportHealth],
  );

  useEffect(() => {
    void fetchCryptoSnapshot(crypto, false);
    // Tokens that are not on Binance (e.g. XDC) are always polled via REST.
    const restOnly = crypto.filter((c) => !resolveMeta(c.ticker, "crypto", c.coingecko_id).binance_symbol);
    const id = window.setInterval(() => {
      if (restFallbackActive.current) void fetchCryptoSnapshot(crypto, true);
      else if (restOnly.length) void fetchCryptoSnapshot(restOnly, false);
    }, REST_FALLBACK_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cryptoKey, refreshTick, fetchCryptoSnapshot]);

  /* ---------- Binance WebSocket ---------- */
  useEffect(() => {
    const symbols = crypto
      .map((c) => resolveMeta(c.ticker, "crypto", c.coingecko_id).binance_symbol)
      .filter((s): s is string => !!s);
    if (symbols.length === 0) return;
    const symToTicker = new Map(
      crypto.map((c) => [resolveMeta(c.ticker, "crypto", c.coingecko_id).binance_symbol?.toLowerCase() ?? "", c.ticker]),
    );
    const streams = symbols.map((s) => `${s.toLowerCase()}@miniTicker`).join("/");

    let ws: WebSocket | null = null;
    let closedByUs = false;
    let attempt = 0;
    let reconnectTimer: number | undefined;
    let silenceTimer: number | undefined;

    const enterFallback = () => {
      if (!restFallbackActive.current) {
        restFallbackActive.current = true;
        void fetchCryptoSnapshot(crypto, true);
      }
    };

    const connect = () => {
      const host = BINANCE_WS_HOSTS[attempt % BINANCE_WS_HOSTS.length];
      try {
        ws = new WebSocket(host + streams);
      } catch {
        scheduleReconnect();
        return;
      }
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data as string) as { data?: { s: string; c: string; o: string } };
          const d = msg.data;
          if (!d) return;
          const ticker = symToTicker.get(d.s.toLowerCase());
          if (!ticker) return;
          const price = Number(d.c);
          const open = Number(d.o);
          lastWsMessage.current = Date.now();
          attempt = 0;
          if (restFallbackActive.current) restFallbackActive.current = false;
          queueQuote({
            ticker,
            price,
            change_24h_pct: open ? ((price - open) / open) * 100 : null,
            updated_at: Date.now(),
            origin: "live",
          });
        } catch {
          /* ignore malformed frame */
        }
      };
      ws.onclose = () => {
        if (!closedByUs) scheduleReconnect();
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    const scheduleReconnect = () => {
      attempt++;
      if (attempt >= 2) enterFallback();
      const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5));
      reconnectTimer = window.setTimeout(connect, delay);
    };

    // If the socket is open but silent (e.g. blocked network), fall back to REST.
    silenceTimer = window.setInterval(() => {
      if (Date.now() - lastWsMessage.current > WS_SILENCE_MS) enterFallback();
    }, WS_SILENCE_MS);

    connect();
    return () => {
      closedByUs = true;
      window.clearTimeout(reconnectTimer);
      window.clearInterval(silenceTimer);
      ws?.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cryptoKey, queueQuote, fetchCryptoSnapshot]);

  /* ---------- Equities polling ---------- */
  useEffect(() => {
    if (equities.length === 0) return;
    let timer: number | undefined;
    let cancelled = false;
    let failStreak = 0;

    const poll = async () => {
      let nextSession: MarketSession = usMarketSession();
      let ok = false;
      try {
        const res = await fetch(`/api/quotes?symbols=${encodeURIComponent(equities.join(","))}`, { cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as EquityQuotesResponse;
        nextSession = data.session;
        if (data.is_demo) setIsDemo(true);
        for (const q of data.quotes) if (q.price !== null) queueQuote(q);
        if (data.origin === "unavailable") throw new Error("unavailable");
        ok = true;
        failStreak = 0;
        const state: SourceState =
          data.origin === "fallback"
            ? "fallback"
            : data.session === "CLOSED" || data.origin === "cached" || data.origin === "demo"
              ? "cached"
              : "live";
        reportHealth(
          "equities_quotes",
          state,
          data.is_demo
            ? "מצב הדגמה: נתונים סינתטיים."
            : `${SESSION_LABEL_HE[data.session]}. מתעדכן כל ${Math.round(equityPollInterval(data.session) / 1000)} שניות.${data.origin === "fallback" ? " (מקור גיבוי)" : ""}`,
        );
      } catch {
        failStreak++;
        // One failed poll is usually a blip: only show "not updated" after two in a row.
        if (failStreak >= 2) reportHealth("equities_quotes", "stale", "אין חיבור למקור המניות כרגע. מוצגים המחירים האחרונים שנשמרו.");
      }
      if (cancelled) return;
      setSession(nextSession);
      // After a failure, retry soon instead of waiting a full (possibly 5-minute) interval.
      timer = window.setTimeout(poll, ok ? equityPollInterval(nextSession) : Math.min(15_000 * failStreak, equityPollInterval(nextSession)));
    };

    void poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equitiesKey, refreshTick, queueQuote, reportHealth]);

  /* ---------- News / YouTube health from the server ---------- */
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        const data = (await res.json()) as { sources: SourceHealthStatus[]; is_demo: boolean };
        if (cancelled) return;
        if (data.is_demo) setIsDemo(true);
        const news = data.sources.find((s) => s.source === "news_and_youtube");
        if (news?.last_updated) setHealth((h) => ({ ...h, news_and_youtube: news }));
        else setHealth((h) => ({ ...h, news_and_youtube: { ...h.news_and_youtube, message_he: "החדשות נטענות כשנכנסים לנכס או לתדריך הבוקר." } }));
      } catch {
        /* keep previous */
      }
    };
    void load();
    const id = window.setInterval(load, 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [refreshTick]);

  /* ---------- Resume after the app returns from background (iOS) ---------- */
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible") setRefreshTick((t) => t + 1);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const setExtraEntries = useCallback((entries: WatchlistEntry[]) => setExtra(entries), []);
  const refreshNow = useCallback(() => setRefreshTick((t) => t + 1), []);

  const value = useMemo<LiveMarketContextValue>(
    () => ({ quotes, health, session, isDemo, setExtraEntries, reportHealth, refreshNow }),
    [quotes, health, session, isDemo, setExtraEntries, reportHealth, refreshNow],
  );

  return <LiveMarketContext.Provider value={value}>{children}</LiveMarketContext.Provider>;
}

export function useLiveMarket(): LiveMarketContextValue {
  const ctx = useContext(LiveMarketContext);
  if (!ctx) throw new Error("useLiveMarket must be used inside <LiveMarketProvider>");
  return ctx;
}

/** Convenience: live quote for one ticker. */
export function useLiveQuote(ticker: string): LiveQuote | undefined {
  return useLiveMarket().quotes[ticker];
}
