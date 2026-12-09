import { test } from "node:test";
import assert from "node:assert/strict";
import { annualizedVolatility, macd, maxDrawdown, rsi, sma, supportResistance, toWeekly, volumeVsAverage } from "../src/lib/indicators.ts";
import { computeExecutionPlan, computeScenarios, computeScore, computeTechnicals, computeTrend } from "../src/lib/analysis.ts";
import { currentSlotId, nextSlotLabelHe } from "../src/lib/schedule.ts";
import { usMarketSession } from "../src/lib/marketSession.ts";

const DAY = 86400;
function series(closes: number[]) {
  return closes.map((c, i) => ({ timestamp: 1_700_006_400 + i * DAY, open: c, high: c * 1.01, low: c * 0.99, close: c, volume: 1000 + i }));
}

test("sma averages the last N values", () => {
  assert.equal(sma([1, 2, 3, 4, 5], 5), 3);
  assert.equal(sma([1, 2, 3, 4, 5], 2), 4.5);
  assert.equal(sma([1, 2], 3), null);
});

test("rsi is 100 for a monotonic rise and ~0 for a monotonic fall", () => {
  const up = Array.from({ length: 30 }, (_, i) => 100 + i);
  const down = Array.from({ length: 30 }, (_, i) => 100 - i);
  assert.equal(rsi(up), 100);
  assert.ok((rsi(down) ?? 100) < 1);
  assert.equal(rsi([1, 2, 3]), null);
});

test("macd histogram is positive in an accelerating uptrend", () => {
  const closes = Array.from({ length: 80 }, (_, i) => 100 + i * i * 0.05);
  const m = macd(closes);
  assert.ok(m);
  assert.ok(m!.histogram > 0);
});

test("volatility, drawdown and volume ratio", () => {
  assert.equal(annualizedVolatility(Array(30).fill(10), 365), 0);
  assert.equal(maxDrawdown([100, 120, 60, 90]), -50);
  assert.equal(volumeVsAverage([...Array(20).fill(100), 300]), 3);
});

test("support below and resistance above the current price", () => {
  const closes: number[] = [];
  for (let k = 0; k < 6; k++) for (let i = 0; i < 20; i++) closes.push(100 + 20 * Math.sin((i / 20) * Math.PI * 2));
  closes.push(100);
  const sr = supportResistance(series(closes), 100);
  assert.ok(sr.support.length > 0 && sr.support.every((s) => s < 100));
  assert.ok(sr.resistance.length > 0 && sr.resistance.every((r) => r > 100));
});

test("toWeekly groups daily candles by ISO week", () => {
  const weekly = toWeekly(series(Array.from({ length: 14 }, (_, i) => i + 1)));
  assert.ok(weekly.length >= 2 && weekly.length <= 3);
  assert.equal(weekly.reduce((a, w) => a + w.volume, 0), series(Array.from({ length: 14 }, (_, i) => i + 1)).reduce((a, c) => a + c.volume, 0));
});

test("trend classification", () => {
  assert.equal(computeTrend(120, 110, 100), "BULLISH");
  assert.equal(computeTrend(80, 90, 100), "BEARISH");
  assert.equal(computeTrend(95, 90, 100), "NEUTRAL");
});

test("analysis pipeline produces bounded score, ordered scenarios and Hebrew text", () => {
  const closes = Array.from({ length: 400 }, (_, i) => 100 * Math.exp(i * 0.002) * (1 + 0.03 * Math.sin(i / 7)));
  const candles = series(closes);
  const t = computeTechnicals(candles, "crypto");
  assert.equal(t.trend, "BULLISH");
  assert.match(t.plain_hebrew_summary, /[֐-׿]/);
  const score = computeScore(t, candles);
  assert.ok(score >= 1 && score <= 100);
  const price = closes[closes.length - 1];
  const plan = computeExecutionPlan(t, score, price);
  assert.ok(plan.stop_loss! < price);
  const sc = computeScenarios(price, t);
  const h = sc.horizon_1y;
  assert.ok(h.bear.price! < h.base.price! && h.base.price! < h.bull.price!);
  assert.ok(h.bear.change_pct! >= -95);
  assert.equal(sc.is_estimate, true);
});

test("refresh slots follow 08:00 / 17:00 Asia/Jerusalem", () => {
  // 2026-12-09 is winter time in Israel (UTC+2).
  assert.equal(currentSlotId(new Date("2026-12-09T05:30:00Z")), "2026-12-08T17"); // 07:30 local
  assert.equal(currentSlotId(new Date("2026-12-09T06:10:00Z")), "2026-12-09T08"); // 08:10 local
  assert.equal(currentSlotId(new Date("2026-12-09T15:00:00Z")), "2026-12-09T17"); // 17:00 local
  assert.equal(nextSlotLabelHe(new Date("2026-12-09T10:00:00Z")), "היום ב-17:00");
});

test("US market session from New York wall clock", () => {
  assert.equal(usMarketSession(new Date("2026-12-09T15:00:00Z")), "REGULAR"); // 10:00 ET Wed
  assert.equal(usMarketSession(new Date("2026-12-09T12:00:00Z")), "PRE"); // 07:00 ET
  assert.equal(usMarketSession(new Date("2026-12-09T22:00:00Z")), "POST"); // 17:00 ET
  assert.equal(usMarketSession(new Date("2026-12-12T15:00:00Z")), "CLOSED"); // Saturday
  assert.equal(usMarketSession(new Date("2026-12-25T15:00:00Z")), "CLOSED"); // Christmas
});
