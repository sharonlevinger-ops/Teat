import { test } from "node:test";
import assert from "node:assert/strict";
import { explainMove } from "../src/lib/moveExplain.ts";
import { eventInstant, israelTime, recentEvent, upcomingEvent } from "../src/lib/macroEvents.ts";
import { marketBehavior } from "../src/lib/correlation.ts";

test("a coin that moved with Bitcoin: the market is the main reason", () => {
  const r = explainMove({ type: "crypto", change: 5, usualPct: 3, ref: { label: "ביטקוין", change: 4 }, beta: 1.2 });
  assert.ok(r);
  assert.equal(r.reasons[0].kind, "market");
  assert.equal(r.summary, "כל השוק עלה");
  assert.equal(r.unusual, false);
});

test("a move against the market is the asset's own", () => {
  const r = explainMove({ type: "equity", change: -6, usualPct: 2, ref: { label: "S&P 500", change: 1 }, beta: 1 });
  assert.ok(r);
  assert.equal(r.reasons[0].kind, "own");
  assert.equal(r.summary, "זז נגד השוק");
  assert.equal(r.unusual, true);
});

test("earnings outrank everything else", () => {
  const r = explainMove({ type: "equity", change: 9, usualPct: 3, ref: { label: "S&P 500", change: 0.2 }, beta: 1, earnings: "yesterday" });
  assert.equal(r?.reasons[0].kind, "earnings");
});

test("whole sector moving is reported", () => {
  const r = explainMove({ type: "equity", change: -4, usualPct: 2.5, ref: { label: "S&P 500", change: 0.1 }, beta: 1, sector: { name: "ביטחון", avg: -3.5 } });
  assert.ok(r?.reasons.some((x) => x.kind === "sector"));
});

test("tiny moves are not explained", () => {
  assert.equal(explainMove({ type: "crypto", change: 0.2, usualPct: 3, ref: null, beta: null }), null);
});

test("Fed decision at 14:00 New York is 21:00 in Israel in January", () => {
  const e = { date: "2027-01-27", time_et: "14:00", kind: "fomc" as const };
  assert.equal(eventInstant(e).toISOString(), "2027-01-27T19:00:00.000Z");
  assert.equal(israelTime(e), "21:00");
});

test("recent and upcoming events", () => {
  assert.equal(recentEvent(new Date("2027-01-27T20:00:00Z"))?.when, "today");
  assert.equal(recentEvent(new Date("2027-01-28T15:00:00Z"))?.when, "yesterday");
  assert.equal(recentEvent(new Date("2027-01-20T15:00:00Z")), null);
  assert.equal(upcomingEvent(new Date("2027-01-26T15:00:00Z"))?.when, "tomorrow");
  assert.equal(upcomingEvent(new Date("2027-01-27T10:00:00Z"))?.when, "today");
});

test("beta of an asset that moves twice the market is about 2", () => {
  const DAY = 86400;
  let a = 100, b = 100, s = 3;
  const ac = [], bc = [];
  for (let i = 0; i < 60; i++) {
    s = (s * 9301 + 49297) % 233280;
    const r = (s / 233280 - 0.5) * 0.04;
    b *= 1 + r; a *= 1 + 2 * r;
    ac.push({ timestamp: 1_700_000_000 + i * DAY, open: a, high: a, low: a, close: a, volume: 0 });
    bc.push({ timestamp: 1_700_000_000 + i * DAY, open: b, high: b, low: b, close: b, volume: 0 });
  }
  const m = marketBehavior(ac, bc, "BTC");
  assert.ok(m && Math.abs(m.beta - 2) < 0.01);
});

import { behaviorLineHe } from "../src/lib/moveExplain.ts";
test("behavior line: weak link and Latin names", () => {
  assert.match(behaviorLineHe("את'ריום", "ביטקוין", -0.04, 0.05, 2), /כמעט לא קשורה לביטקוין/);
  assert.match(behaviorLineHe("אלביט", "S&P 500", 1.5, 0.6, 2), /^כש-S&P 500 זז 1%, אלביט זז בממוצע 1\.5%, כלומר זז בדרך כלל יותר חזק מ-S&P 500/);
});

import { eveningBody } from "../src/lib/moveExplain.ts";
test("evening summary text", () => {
  const t = eveningBody(
    [
      { name: "קראטוס", change: 6.2, reason: "כל תחום ביטחון ורחפנים עלה" },
      { name: "ספייס-X", change: -4.1, reason: "דוח כספי היום" },
      { name: "ביטקוין", change: 1, reason: null },
    ],
    { up: 15, total: 22 },
    0.8,
  );
  assert.equal(t, "הכי עלה: קראטוס +6.2% (כל תחום ביטחון ורחפנים עלה). הכי ירד: ספייס-X -4.1% (דוח כספי היום). קריפטו: 15 מתוך 22 עלו · S&P 500 +0.8%.");
  assert.equal(eveningBody([], { up: 0, total: 0 }, null), "היום היה יום שקט ברשימה שלך.");
});
