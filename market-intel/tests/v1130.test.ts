import { test } from "node:test";
import assert from "node:assert/strict";
import { peakFromAth, peakFromCandles } from "../src/lib/peak.ts";
import { ASSET_GUIDES } from "../src/lib/assetGuide.ts";

const c = (day: number, high: number) => ({ timestamp: day * 86400, open: high, high, low: high, close: high, volume: 1 });

test("peak from candles", () => {
  const weekly = [c(0, 100), c(700, 300), c(1400, 150)];
  const p = peakFromCandles(weekly, [c(1460, 160)], 150)!;
  assert.equal(p.price, 300);
  assert.equal(p.scope, "history");
  assert.equal(p.years, 4);
  assert.equal(Math.round(p.pct_from_peak), -50);
  assert.equal(p.date, new Date(700 * 86400_000).toISOString().slice(0, 10));
  // price above every candle → at the peak
  assert.equal(peakFromCandles(weekly, [], 400)!.pct_from_peak, 0);
  assert.equal(peakFromCandles([], [], 10), null);
});

test("peak from all-time high", () => {
  const p = peakFromAth(293, "2025-01-19T11:15:27.957Z", 102.55)!;
  assert.equal(p.scope, "all_time");
  assert.equal(p.date, "2025-01-19");
  assert.equal(Math.round(p.pct_from_peak), -65);
  assert.equal(peakFromAth(null, null, 1), null);
});

test("every guide is complete", () => {
  for (const [k, g] of Object.entries(ASSET_GUIDES)) {
    assert.ok(g.simple.length > 20, k);
    assert.ok(g.drivers.length >= 1 && g.strengths.length >= 1 && g.risks.length >= 1, k);
  }
});

import { eventWarningBody } from "../src/lib/moveExplain.ts";
test("event warning text", () => {
  assert.match(eventWarningBody("fomc", "21:00"), /^היום ב-21:00 הבנק המרכזי/);
  assert.match(eventWarningBody("cpi", "15:30"), /אינפלציה/);
});
