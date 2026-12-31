import type { BtcLink, MarketBehavior } from "@/lib/correlation";
import type { PeakInfo } from "@/lib/peak";
/**
 * Unified asset intelligence schema.
 * Every tracked asset (crypto / equity) and every sector card normalizes into AssetIntelPayload.
 * Factual market data and model/algorithmic interpretation are kept in separate fields:
 * anything under `technicals.plain_hebrew_summary`, `execution_plan` and `scenarios` is an estimate.
 */

export type AssetType = "crypto" | "equity" | "sector";
export type Trend = "BULLISH" | "BEARISH" | "NEUTRAL";
export type HistoryRange = "6M" | "1Y" | "3Y" | "5Y";
export const HISTORY_RANGES: readonly HistoryRange[] = ["6M", "1Y", "3Y", "5Y"] as const;

/** Where a block of data actually came from on this request. */
export type DataOrigin = "live" | "cached" | "fallback" | "demo" | "unavailable";

/** One OHLCV bar. `timestamp` is UNIX seconds (UTC). */
export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface AssetProfile {
  name: string;
  name_he: string;
  sector: string;
  industry: string;
  market_cap: number | null;
  moat_notes: string;
}

export interface Fundamentals {
  revenue_growth_yoy_pct: number | null;
  gross_margin_pct: number | null;
  net_margin_pct: number | null;
  eps_ttm: number | null;
  beta: number | null;
  week52_high: number | null;
  week52_low: number | null;
  dividend_yield_pct: number | null;
}

export interface OnchainMarket {
  circulating_supply: number | null;
  max_supply: number | null;
  total_supply: number | null;
  fdv: number | null;
  volume_24h: number | null;
  market_cap_rank: number | null;
  btc_dominance_note: string;
}

export interface Valuation {
  current_price: number | null;
  change_24h_pct: number | null;
  pe_trailing: number | null;
  pe_forward: number | null;
  peg_ratio: number | null;
  ps_ratio: number | null;
  ev_to_ebitda: number | null;
}

export type MacdSignal = "BULLISH_CROSS" | "BEARISH_CROSS" | "ABOVE_SIGNAL" | "BELOW_SIGNAL";

export interface Technicals {
  trend: Trend;
  sma_50: number | null;
  sma_200: number | null;
  rsi_14: number | null;
  macd_signal: MacdSignal | null;
  macd: { macd: number; signal: number; histogram: number } | null;
  support_levels: number[];
  resistance_levels: number[];
  volume_vs_avg: number | null;
  volatility_annual_pct: number | null;
  max_drawdown_1y_pct: number | null;
  plain_hebrew_summary: string;
}

export type CatalystKind = "earnings" | "unlock" | "macro" | "event" | "news";

export interface UpcomingEvent {
  date: string | null;
  title_he: string;
  kind: CatalystKind;
  source: string;
}

export interface FearGreed {
  value: number;
  label_he: string;
  updated: string;
}

export interface SentimentAndCatalysts {
  analyst_target_mean: number | null;
  upside_potential_pct: number | null;
  short_interest_pct: number | null;
  next_earnings_date: string | null;
  /** Short plain-Hebrew catalyst lines. */
  catalysts: string[];
  upcoming_events: UpcomingEvent[];
  fear_greed_index: FearGreed | null;
  reddit_buzz_he: string | null;
}

export type ExecutionSignal = "ACCUMULATE_ZONE" | "WAIT" | "CAUTION";

export interface ExecutionPlan {
  /** 1–100 momentum/quality score computed from technicals. */
  overall_score: number;
  signal: ExecutionSignal;
  signal_he: string;
  entry_zone: { low: number; high: number } | null;
  target_price: number | null;
  stop_loss: number | null;
  /** From the middle of the entry zone, in % (added in 1.17.0). */
  risk_pct?: number | null;
  reward_pct?: number | null;
  /** Reward divided by risk; below 1.5 the plan does not pay. */
  reward_risk?: number | null;
  thesis: string;
  disclaimer_he: string;
}

export type HistorySeries = Record<HistoryRange, Candle[]>;

export interface ScenarioCase {
  price: number | null;
  change_pct: number | null;
  reasoning_he: string;
}

export interface ScenarioHorizon {
  bull: ScenarioCase;
  base: ScenarioCase;
  bear: ScenarioCase;
}

export interface Scenarios {
  horizon_6m: ScenarioHorizon;
  horizon_1y: ScenarioHorizon;
  method_he: string;
  is_estimate: true;
}

export interface NewsItem {
  title: string;
  link: string;
  source: string;
  published_at: string | null;
}

export type SummaryOrigin = "llm" | "rule_based" | "none";

export interface DailyNews {
  headlines: NewsItem[];
  /** Exactly up to 3 bullets: "מה קרה היום?" */
  summary_he: string[];
  summary_origin: SummaryOrigin;
  generated_at: string;
}

/** On-demand Claude summary for one asset (only built when the user taps "סכם עם AI"). */
export interface AiSummaryPayload {
  ticker: string;
  news_summary_he: string[];
  news_origin: SummaryOrigin;
  /** video_id → Hebrew takeaway */
  youtube_takeaways: Record<string, string>;
  generated_at: string;
}

export interface YoutubeBrief {
  channel: string;
  video_id: string;
  title: string;
  url: string;
  published_at: string | null;
  thumbnail: string | null;
  takeaway_he: string;
}

export interface SectorConstituent {
  ticker: string;
  name: string;
  price: number | null;
  change_24h_pct: number | null;
  change_1y_pct: number | null;
}

export interface BenchmarkSeries {
  ticker: string;
  label_he: string;
  /** Daily/weekly closes aligned to the asset history ranges. */
  history: Record<HistoryRange, Array<{ timestamp: number; close: number }>>;
}

/** An open merger the asset is part of. */
export interface DealInfo {
  role: "target" | "acquirer";
  other: string;
  other_he: string;
  ratio: number;
  announced: string;
  closes_he: string;
  /** What one target share gets, at today's price of the buyer. */
  offer_value: number | null;
  /** Offer value against the target's price now, in %. */
  gap_pct: number | null;
  price_before: number;
  target_holders_pct: number;
  url: string;
}

export interface AssetIntelPayload {
  ticker: string;
  last_updated: string;
  asset_type: AssetType;
  profile: AssetProfile;
  fundamentals: Fundamentals | null;
  onchain_market: OnchainMarket | null;
  valuation: Valuation;
  technicals: Technicals;
  sentiment_and_catalysts: SentimentAndCatalysts;
  execution_plan: ExecutionPlan;
  history: HistorySeries;
  scenarios: Scenarios;
  daily_news: DailyNews;
  youtube_briefs: YoutubeBrief[];
  /** Present only for asset_type === "sector". */
  constituents?: SectorConstituent[];
  benchmark: BenchmarkSeries | null;
  /** Equities and sectors only: how closely daily moves followed Bitcoin over the last 90 days. */
  btc_link?: BtcLink | null;
  /** How daily moves follow the market reference (coins: Bitcoin; Bitcoin, stocks, sectors: S&P 500). */
  behavior?: MarketBehavior | null;
  /** Last week: exactly 7 days for coins, 5 sessions for stocks and sectors (null when it cannot be known). */
  change_7d_pct?: number | null;
  /** Built while a price history was missing or old, so it is kept only for a few minutes (added in 1.17.4). */
  partial?: boolean;
  deal?: DealInfo | null;
  /** Highest price and the distance from it (added in 1.13.0). */
  peak?: PeakInfo | null;
  /** Earliest available data point if history is shorter than requested (e.g. recent IPO). */
  history_note_he: string | null;
  data_sources: {
    prices: DataOrigin;
    history: DataOrigin;
    fundamentals: DataOrigin;
    news: DataOrigin;
    youtube: DataOrigin;
  };
  is_demo: boolean;
}

/* ---------------------------- Source health ---------------------------- */

export type SourceKey = "crypto_live" | "equities_quotes" | "news_and_youtube";
export type SourceState = "live" | "cached" | "fallback" | "stale";

export interface SourceHealthStatus {
  source: SourceKey;
  state: SourceState;
  last_updated: string | null;
  provider: string;
  message_he: string;
}

/* ---------------------------- Live quotes ---------------------------- */

export type MarketSession = "PRE" | "REGULAR" | "POST" | "CLOSED";

export interface LiveQuote {
  ticker: string;
  price: number | null;
  change_24h_pct: number | null;
  /** Extended-hours price when in PRE/POST session. */
  extended_price?: number | null;
  extended_change_pct?: number | null;
  session?: MarketSession;
  updated_at: number;
  origin: DataOrigin;
  /** True when every provider failed and this is the last saved price (updated_at = when it was fetched). */
  is_stale?: boolean;
}

export interface EquityQuotesResponse {
  quotes: LiveQuote[];
  session: MarketSession;
  session_he: string;
  origin: DataOrigin;
  fetched_at: string;
  is_demo: boolean;
}

export interface CryptoSnapshotItem {
  ticker: string;
  price: number | null;
  change_24h_pct: number | null;
  /** Rolling 7 days (added in 1.17.1). */
  change_7d_pct?: number | null;
  market_cap: number | null;
  volume_24h: number | null;
}

export interface CryptoSnapshotResponse {
  items: CryptoSnapshotItem[];
  origin: DataOrigin;
  fetched_at: string;
  is_demo: boolean;
}

/* ---------------------------- Morning pulse ---------------------------- */

export interface PulseItem {
  ticker: string | null;
  headline_he: string;
  detail_he: string;
  tone: "positive" | "negative" | "neutral";
}

export interface MorningPulsePayload {
  slot_id: string;
  generated_at: string;
  greeting_he: string;
  items: PulseItem[];
  movers: Array<{ ticker: string; change_24h_pct: number }>;
  summary_origin: SummaryOrigin;
  sources: SourceHealthStatus[];
  is_demo: boolean;
}

/* ---------------------------- Watchlist (client) ---------------------------- */

export interface WatchlistEntry {
  ticker: string;
  asset_type: AssetType;
  /** Display name, Hebrew where available. */
  name: string;
  /** For custom crypto: CoinGecko id resolved at add-time. */
  coingecko_id?: string;
  added_at: number;
}

/** Lightweight per-asset digest for watchlist cards (from /api/summary). */
export interface AssetSummary {
  ticker: string;
  asset_type: AssetType;
  score: number;
  trend: Trend;
  tag_he: string;
  signal_he: string;
  sparkline: number[];
  last_close: number | null;
  change_24h_pct: number | null;
  /** Nearest floor / ceiling (added in 1.1.0; absent in summaries cached by older versions). */
  support?: number | null;
  resistance?: number | null;
  /** Change over the last week (7 days crypto, 5 trading days equities). */
  change_7d_pct?: number | null;
  /** Built while a price history was missing or old: worth asking again soon (added in 1.17.4). */
  partial?: boolean;
  /** Usual daily move in % (from annualized volatility; added in 1.5.0). */
  vol_daily_pct?: number | null;
  /** Average move for a 1% move of the market reference (added in 1.10.0). */
  beta?: number | null;
  beta_ref?: "BTC" | "SPX" | null;
  ok: boolean;
}

/* ----------------------------- Sync / backup ----------------------------- */

/** Snapshot of the device's local data, stored server-side (Netlify Blobs) as a backup. */
export interface BackupPayload {
  app_version: string;
  /** localStorage key → parsed JSON value (only the keys listed in SYNCED_KEYS). */
  keys: Record<string, unknown>;
  saved_at: string;
}

/* ----------------------------- Portfolio / FX ----------------------------- */

export interface FxRate {
  base: "USD";
  quote: "ILS";
  rate: number;
  /** Date the rate refers to (YYYY-MM-DD). */
  as_of: string;
  provider: string;
  origin: DataOrigin;
}

/* ----------------------------- Earnings ----------------------------- */

export type EarningsTime = "pre_market" | "after_hours" | "unknown";

export interface EarningsInfo {
  ticker: string;
  name: string | null;
  /** Next report date (YYYY-MM-DD) or null when unknown. */
  next_date: string | null;
  /** confirmed/estimated by the data vendor, or projected by us from the last report (+~91 days). */
  date_basis: "vendor" | "vendor_estimate" | "projected" | "none";
  time: EarningsTime;
  eps_forecast: number | null;
  last_report: { date: string; eps: number | null; forecast: number | null; surprise_pct: number | null } | null;
  /** ETFs and crypto have no earnings. */
  applicable: boolean;
}

/* ----------------------------- Push ----------------------------- */

export interface PushPrefs {
  morning: boolean;
  alerts: boolean;
  weekly: boolean;
  earnings: boolean;
  journal: boolean;
  /** A whole watched sector moved 3% or more today (added in 1.9.0). */
  sectors: boolean;
  /** A watched asset broke its floor or ceiling (added in 1.9.0). */
  levels: boolean;
  /** Evening summary after the US close (added in 1.11.0; off by default). */
  evening: boolean;
  /** Morning warning on an interest-rate or inflation day (1.14.0). */
  events: boolean;
}
