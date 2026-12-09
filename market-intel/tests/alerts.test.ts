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
