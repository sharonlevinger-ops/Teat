import { test } from "node:test";
import assert from "node:assert/strict";
import { conditionMet, dailyVolPct, exitHit, exitRulesFromJournal, type ThresholdRule } from "../src/lib/alertRules.ts";

const rule = (over: Partial<ThresholdRule>): ThresholdRule => ({
  id: "r1", ticker: "BTC", asset_name: "ביטקוין", kind: "move_vol", value: 2, label_he: null,
  enabled: true, armed: true, created_at: 0, last_triggered_at: null, news_marker: null, ...over,
});

test("dailyVolPct scales annual volatility by trading days", () => {
  assert.equal(dailyVolPct(null, "crypto"), null);
  assert.ok(Math.abs(dailyVolPct(Math.sqrt(365) * 3, "crypto")! - 3) < 1e-9);
  assert.ok(Math.abs(dailyVolPct(Math.sqrt(252) * 2, "equity")! - 2) < 1e-9);
});

test("move_vol fires at the multiple of the usual daily move", () => {
  const r = rule({ vol_daily_pct: 3 });
  assert.equal(conditionMet(r, 100, 5.9), false);
  assert.equal(conditionMet(r, 100, -6), true);
  assert.equal(conditionMet(rule({ vol_daily_pct: null }), 100, 50), false);
});

test("journal exit conditions become price rules and are detected", () => {
  const e = { id: "j1", ticker: "SPCX", name: "ספייס-X", exit_below: 90, exit_above: 150, exit_closed_at: null };
  const rules = exitRulesFromJournal([e]);
  assert.deepEqual(rules.map((r) => [r.id, r.kind, r.value]), [["jx-j1-below", "price_below", 90], ["jx-j1-above", "price_above", 150]]);
  assert.equal(exitHit(e, 89), "below");
  assert.equal(exitHit(e, 151), "above");
  assert.equal(exitHit(e, 120), null);
  assert.equal(exitRulesFromJournal([{ ...e, exit_closed_at: 1 }]).length, 0);
  assert.equal(exitHit({ ...e, exit_closed_at: 1 }, 10), null);
});

import { decisionQuality } from "../src/lib/decisionQuality.ts";

test("decision quality: direction, plan and on-time parts", () => {
  const now = 100 * 86400_000;
  const old = now - 30 * 86400_000;
  const entries = [
    { ticker: "A", action: "buy" as const, price_at: 10, created_at: old, revisit_at: old + 86400_000, revisited_at: old + 2 * 86400_000, exit_below: 8 },
    { ticker: "B", action: "buy" as const, price_at: 10, created_at: old, revisit_at: old + 86400_000, revisited_at: null },
    { ticker: "C", action: "sell" as const, price_at: 10, created_at: old, revisit_at: old + 86400_000, revisited_at: old + 20 * 86400_000, exit_above: 12 },
    { ticker: "D", action: "buy" as const, price_at: 10, created_at: now - 86400_000, revisit_at: null, revisited_at: null },
  ];
  const prices: Record<string, number> = { A: 12, B: 9, C: 8, D: 20 };
  const q = decisionQuality(entries, (t) => prices[t] ?? null, now);
  assert.deepEqual([q.direction.hits, q.direction.total, q.direction.pct], [2, 3, 67]); // D is under a week old
  assert.deepEqual([q.plan.hits, q.plan.total, q.plan.pct], [2, 4, 50]);
  assert.deepEqual([q.on_time.hits, q.on_time.total, q.on_time.pct], [1, 3, 33]);
  assert.equal(q.score, 50);
  assert.equal(decisionQuality([], () => null, now).score, null);
});

import { headlineTopicsHe } from "../src/lib/headlineHe.ts";

test("headline topics in Hebrew", () => {
  assert.deepEqual(headlineTopicsHe("Why Did Fortinet Stock Jump?"), ["הסבר לתנועה במחיר", "עלייה חדה"]);
  assert.deepEqual(headlineTopicsHe("CrowdStrike Q3 earnings beat estimates"), ["דוחות ותוצאות"]);
  assert.deepEqual(headlineTopicsHe("Analyst downgrades IonQ, cuts price target"), ["הורדת המלצה של אנליסט", "יעד מחיר של אנליסט"]);
  assert.deepEqual(headlineTopicsHe("Bitcoin ETF inflows hit record"), ["קרן סל (ETF)", "כסף גדול נכנס"]);
  assert.deepEqual(headlineTopicsHe("Was CrowdStrike Stock’s Rise The Company Or Its Industry?"), ["עלייה חדה"]);
  assert.deepEqual(headlineTopicsHe("Why CrowdStrike Stock Rallied on Tuesday"), ["הסבר לתנועה במחיר", "עלייה חדה"]);
  assert.deepEqual(headlineTopicsHe("Hello world"), []);
});

import { isQuotePage } from "../src/lib/headlineHe.ts";

test("quote pages are not news", () => {
  assert.equal(isQuotePage("CrowdStrike Holdings, Inc. (CRWD) Stock Price, News, Quote & History"), true);
  assert.equal(isQuotePage("$SpaceX (SPCX.US)$"), true);
  assert.equal(isQuotePage("Bitcoin price today: BTC trades at $50k"), true);
  assert.equal(isQuotePage("Why CrowdStrike Stock Rallied on Tuesday"), false);
  assert.equal(isQuotePage("Fortinet raises guidance after strong quarter"), false);
});
