import { test } from "node:test";
import assert from "node:assert/strict";
import { btcCorrelation, btcLinkLabelHe } from "../src/lib/correlation.ts";

const DAY = 86400;
function series(closes: number[], start = 1_700_000_000): { timestamp: number; open: number; high: number; low: number; close: number; volume: number }[] {
  return closes.map((c, i) => ({ timestamp: start + i * DAY, open: c, high: c, low: c, close: c, volume: 0 }));
}
function walk(n: number, seed: number): number[] {
  let x = 100;
  let s = seed;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    s = (s * 9301 + 49297) % 233280;
    x *= 1 + (s / 233280 - 0.5) * 0.06;
    out.push(x);
  }
  return out;
}

test("identical moves give correlation 1", () => {
  const b = walk(80, 7);
  const r = btcCorrelation(series(b.map((v) => v * 2)), series(b));
  assert.ok(r);
  assert.equal(r.correlation, 1);
  assert.equal(btcLinkLabelHe(r.correlation).label, "חזק");
});

test("mirrored moves give a negative correlation", () => {
  const b = walk(80, 11);
  const mirror = [100];
  for (let i = 1; i < b.length; i++) mirror.push(mirror[i - 1] * (1 - (b[i] / b[i - 1] - 1)));
  const r = btcCorrelation(series(mirror), series(b));
  assert.ok(r);
  assert.ok(r.correlation < -0.9);
  assert.equal(btcLinkLabelHe(r.correlation).label, "הפוך");
});

test("too few matching days returns null", () => {
  const b = walk(20, 3);
  assert.equal(btcCorrelation(series(b), series(b)), null);
});

test("only days present in both series are compared", () => {
  const b = walk(120, 5);
  // Equity-like: drop every 7th and 6th day (weekends).
  const asset = series(b).filter((_, i) => i % 7 !== 5 && i % 7 !== 6);
  const r = btcCorrelation(asset, series(b));
  assert.ok(r);
  assert.ok(r.samples < 90 && r.samples >= 30);
});
