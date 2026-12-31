/**
 * Pure technical-indicator math. No I/O, no framework imports (unit-tested with node:test).
 * Inputs are oldest → newest.
 */

export interface OhlcvLike {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export function sma(values: number[], period: number): number | null {
  if (period <= 0 || values.length < period) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i++) sum += values[i];
  return sum / period;
}

export function emaSeries(values: number[], period: number): number[] {
  if (values.length === 0) return [];
  const k = 2 / (period + 1);
  const out: number[] = [];
  let prev = values[0];
  for (let i = 0; i < values.length; i++) {
    prev = i === 0 ? values[0] : values[i] * k + prev * (1 - k);
    out.push(prev);
  }
  return out;
}

/** Wilder RSI. Returns null when there is not enough data. */
export function rsi(closes: number[], period = 14): number | null {
  if (closes.length <= period) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period;
  }
  if (avgLoss === 0) return avgGain === 0 ? 50 : 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

export interface MacdResult {
  macd: number;
  signal: number;
  histogram: number;
  prevHistogram: number;
}

export function macd(closes: number[], fast = 12, slow = 26, signalPeriod = 9): MacdResult | null {
  if (closes.length < slow + signalPeriod) return null;
  const emaFast = emaSeries(closes, fast);
  const emaSlow = emaSeries(closes, slow);
  const line = closes.map((_, i) => emaFast[i] - emaSlow[i]);
  const signal = emaSeries(line.slice(slow - 1), signalPeriod);
  const n = signal.length;
  const lastLine = line[line.length - 1];
  const prevLine = line[line.length - 2];
  return {
    macd: lastLine,
    signal: signal[n - 1],
    histogram: lastLine - signal[n - 1],
    prevHistogram: prevLine - signal[n - 2],
  };
}

/** Annualized volatility (%) from log returns. */
export function annualizedVolatility(closes: number[], periodsPerYear: number): number | null {
  if (closes.length < 20) return null;
  const rets: number[] = [];
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) rets.push(Math.log(closes[i] / closes[i - 1]));
  }
  if (rets.length < 10) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(variance) * Math.sqrt(periodsPerYear) * 100;
}

/** Largest peak-to-trough decline (%), returned as a negative number. */
export function maxDrawdown(closes: number[]): number | null {
  if (closes.length < 2) return null;
  let peak = closes[0];
  let worst = 0;
  for (const c of closes) {
    if (c > peak) peak = c;
    if (peak > 0) worst = Math.min(worst, (c - peak) / peak);
  }
  return worst * 100;
}

export function volumeVsAverage(volumes: number[], lookback = 20): number | null {
  if (volumes.length < lookback + 1) return null;
  const last = volumes[volumes.length - 1];
  const prior = volumes.slice(-lookback - 1, -1);
  const avg = prior.reduce((a, b) => a + b, 0) / prior.length;
  if (!avg) return null;
  return last / avg;
}

/** Percent change between the close `bars` periods ago and the latest close. */
export function pctChangeOver(closes: number[], bars: number): number | null {
  if (closes.length <= bars) return null;
  const from = closes[closes.length - 1 - bars];
  const to = closes[closes.length - 1];
  if (!from) return null;
  return ((to - from) / from) * 100;
}

/**
 * Change over exactly `days` × 24 hours. The newest daily candle is still open, so the starting price is taken
 * between the two closes around that hour. Candle timestamps are the start of the day (UTC).
 */
export function rollingChange(candles: Array<Pick<OhlcvLike, "timestamp" | "close">>, days: number, nowMs = Date.now()): number | null {
  const n = candles.length;
  if (n < days + 2) return null;
  const last = candles[n - 1];
  const f = Math.max(0, Math.min(1, (nowMs / 1000 - last.timestamp) / 86400));
  const from = candles[n - 1 - days].close * f + candles[n - 2 - days].close * (1 - f);
  return from ? (last.close / from - 1) * 100 : null;
}

/**
 * Support ("רצפה") and resistance ("תקרה") levels from swing pivots,
 * clustered within `tolerancePct`. Returns up to 3 of each, nearest first.
 */
export function supportResistance(
  candles: OhlcvLike[],
  currentPrice: number,
  window = 5,
  tolerancePct = 2.5,
): { support: number[]; resistance: number[] } {
  const lows: number[] = [];
  const highs: number[] = [];
  for (let i = window; i < candles.length - window; i++) {
    let isLow = true;
    let isHigh = true;
    for (let j = i - window; j <= i + window; j++) {
      if (j === i) continue;
      if (candles[j].low < candles[i].low) isLow = false;
      if (candles[j].high > candles[i].high) isHigh = false;
    }
    if (isLow) lows.push(candles[i].low);
    if (isHigh) highs.push(candles[i].high);
  }

  const cluster = (levels: number[]): Array<{ level: number; touches: number }> => {
    const sorted = [...levels].sort((a, b) => a - b);
    const groups: number[][] = [];
    for (const l of sorted) {
      const g = groups[groups.length - 1];
      if (g && Math.abs(l - g[g.length - 1]) / g[g.length - 1] <= tolerancePct / 100) g.push(l);
      else groups.push([l]);
    }
    return groups.map((g) => ({ level: g.reduce((a, b) => a + b, 0) / g.length, touches: g.length }));
  };

  const all = cluster([...lows, ...highs]);
  let support = all
    .filter((c) => c.level < currentPrice * 0.995)
    .sort((a, b) => b.level - a.level)
    .slice(0, 3)
    .map((c) => c.level);
  let resistance = all
    .filter((c) => c.level > currentPrice * 1.005)
    .sort((a, b) => a.level - b.level)
    .slice(0, 3)
    .map((c) => c.level);

  if (support.length === 0 && candles.length > 0) {
    const min = Math.min(...candles.map((c) => c.low));
    if (min < currentPrice) support = [min];
  }
  if (resistance.length === 0 && candles.length > 0) {
    const max = Math.max(...candles.map((c) => c.high));
    if (max > currentPrice) resistance = [max];
  }
  return { support, resistance };
}

/** Aggregates daily candles into weekly candles (weeks starting Monday UTC). */
export function toWeekly<T extends OhlcvLike>(daily: T[]): OhlcvLike[] {
  const out: OhlcvLike[] = [];
  let cur: OhlcvLike | null = null;
  let curWeek = -1;
  for (const c of daily) {
    const d = new Date(c.timestamp * 1000);
    const dayIdx = (d.getUTCDay() + 6) % 7; // Monday = 0
    const weekStart = Math.floor(c.timestamp / 86400) - dayIdx;
    if (weekStart !== curWeek) {
      if (cur) out.push(cur);
      curWeek = weekStart;
      cur = { timestamp: weekStart * 86400, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume };
    } else if (cur) {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.close = c.close;
      cur.volume += c.volume;
    }
  }
  if (cur) out.push(cur);
  return out;
}
