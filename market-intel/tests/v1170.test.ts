import { test } from "node:test";
import assert from "node:assert/strict";
import { completeDays, computeExecutionPlan, computeTechnicals } from "../src/lib/analysis.ts";
import { breadth } from "../src/lib/breadth.ts";
import { applyDeal, dealFor, dealInfo, openDealFiling } from "../src/lib/deals.ts";
import { headlineTopicsHe, isQuotePage, reasonHeadline } from "../src/lib/headlineHe.ts";
import { rollingChange } from "../src/lib/indicators.ts";
import { alignToLastSession, averageChange } from "../src/lib/lastSession.ts";
import { MACRO_EVENTS } from "../src/lib/macroEvents.ts";
import { explainMove } from "../src/lib/moveExplain.ts";
import { fullSupply } from "../src/lib/supply.ts";
import { groupImpact, topicSignal, type WorldTopic, type WorldTopicId } from "../src/lib/world.ts";
import type { AssetIntelPayload, Technicals } from "../src/types/assetIntel.ts";

const NOW = Date.parse("2026-12-31T07:00:00Z");
const H = (title: string, hoursAgo = 2) => ({ title, link: title, source: "x", published_at: new Date(NOW - hoursAgo * 3600_000).toISOString() });
const T = (id: WorldTopicId, ...t: Array<ReturnType<typeof H>>): WorldTopic => ({ id, headlines: t });

/** The real headlines of the morning of 31 December 2026. */
const MORNING: WorldTopic[] = [
  T("energy", H("החשש ממלחמה עם איראן מקפיץ את הנפט - והבשורה הרעה לישראלים", 0.4), H("טראמפ שוקל תקיפה נוספת באיראן: מחיר הנפט מזנק ב-4%", 1), H("גז טבעי אירופי מתפצל", 44)),
  T("war", H("צבא איראן: שבע מכליות עלו באש במצר הורמוז"), H("לאחר הדיון הלילי במאר-א-לאגו: מחלוקת בממשל טראמפ בין מצור ימי ללחימה נרחבת"), H("הסתיים הדיון אצל טראמפ על חידוש המערכה הצבאית באיראן"), H("קפיצה של 5 מיליון חביות במלאי בארה\"ב הפילה את הנפט ב-3%", 9)),
  T("rates", H("העלאת הריבית בינואר כמעט מתומחרת במלואה, אבל הסוחרים חלוקים לגבי המשך 2027"), H("תחזית: רומניה ופולין שיאניות האינפלציה")),
  T("economy", H("וול סטריט ננעלה בירידות; הפד מאותת על העלאות ריבית נוספות")),
  T("shock", H("RS Group מדווחת על מתקפת סייבר"), H("גוגל חושפת מתקפת סייבר")),
];
const sig = (id: WorldTopicId, gauges: Parameters<typeof topicSignal>[1] = [], all = MORNING) => topicSignal(all.find((t) => t.id === id)!, gauges, all, NOW);

test("world: this morning's headlines are read correctly", () => {
  const old = [{ id: "oil" as const, ticker: "BNO", change_pct: -2.14 }];
  assert.equal(sig("energy", old)!.dir, "up", "yesterday's fall loses to fresh headlines");
  assert.equal(sig("energy", old)!.basis, "headlines");
  assert.equal(sig("energy", [{ id: "oil", ticker: "BZ=F", change_pct: 3.7, live: true }])!.basis, "price");
  assert.equal(sig("energy", [{ id: "oil", ticker: "BZ=F", change_pct: -3, live: true }])!.dir, "down", "a live price wins");
  assert.equal(sig("war")!.dir, "up");
  assert.equal(sig("rates")!.dir, "up", "one headline here and one under another topic");
  assert.equal(sig("shock"), null);
  const p = { topics: MORNING, gauges: old, failed: [], fetched_at: "" };
  assert.ok(groupImpact(p, "crypto").hurts.includes("לחץ לריבית גבוהה"));
});

test("world: English evidence and the opposite direction", () => {
  const t: WorldTopic = { id: "rates", headlines: [], evidence: [H("Fed signals further rate hikes into 2027"), H("Hawkish Fed minutes weigh on stocks")] };
  assert.equal(topicSignal(t, [], [t], NOW)!.dir, "up");
  const c: WorldTopic = { id: "rates", headlines: [H("הפד צפוי להוריד את הריבית"), H("Traders bet on rate cuts")] };
  assert.equal(topicSignal(c, [], [c], NOW)!.dir, "down");
  const strike: WorldTopic = { id: "war", headlines: [H("Labor strike hits ports"), H("Cyberattack on a bank")] };
  assert.equal(topicSignal(strike, [], [strike], NOW), null);
});

const tech = (over: Partial<Technicals>): Technicals => ({ trend: "BULLISH", sma_50: 1, sma_200: 1, rsi_14: 60, macd_signal: null, macd: null, support_levels: [], resistance_levels: [], volume_vs_avg: 1, volatility_annual_pct: 60, max_drawdown_1y_pct: -20, plain_hebrew_summary: "", ...over });

test("plan: the ratio is shown, and a plan that does not pay says so", () => {
  const crwd = computeExecutionPlan(tech({ support_levels: [259.82, 233.88], resistance_levels: [275.33], volatility_annual_pct: 61 }), 88, 272.1, "equity");
  assert.equal(crwd.signal, "WAIT");
  assert.match(crwd.signal_he, /לא משתלמת/);
  assert.match(crwd.thesis, /לא משתלם/);
  assert.ok(crwd.reward_risk! < 1 && crwd.risk_pct! < 9 && crwd.stop_loss! < 259.82);
  const btc = computeExecutionPlan(tech({ support_levels: [50705, 42507], resistance_levels: [55130], volatility_annual_pct: 50 }), 29, 51116);
  assert.ok(btc.reward_risk! > 1.5 && btc.stop_loss! > 47000, "the exit is near the floor, not under the next one");
  assert.equal(btc.signal, "CAUTION");
  assert.equal(computeExecutionPlan(tech({ support_levels: [100], resistance_levels: [140] }), 80, 102).signal, "ACCUMULATE_ZONE");
});

test("deal: the target follows the offer, the buyer keeps its analysis", () => {
  const d = dealFor("ZS")!;
  const i = dealInfo(d, "ZS", 304.39, 272.1);
  assert.equal(i.role, "target");
  assert.ok(Math.abs(i.offer_value! - 308.83) < 0.01 && Math.abs(i.gap_pct! - 1.46) < 0.05);
  const p = { valuation: { current_price: 304.39 }, execution_plan: { overall_score: 92, entry_zone: { low: 1, high: 2 } }, scenarios: {} } as unknown as AssetIntelPayload;
  const z = applyDeal(p, i);
  assert.equal(z.execution_plan.entry_zone, null);
  assert.ok(z.scenarios.horizon_1y.bull.change_pct! < 5 && z.scenarios.horizon_1y.bear.change_pct! < -30);
  const c = applyDeal(p, dealInfo(d, "CRWD", 272.1, 304.39));
  assert.equal(c.deal!.other, "ZS");
  assert.ok(c.execution_plan.entry_zone);
  assert.equal(dealFor("PANW"), null);
});

test("deal: open mergers are noticed in the filings until they are completed", () => {
  const f = (form: string, date: string, items = "") => ({ form, date, items, url: "" });
  assert.equal(openDealFiling([f("425", "2026-11-23"), f("S-4", "2026-12-20")], NOW)!.form, "S-4");
  assert.equal(openDealFiling([f("S-4", "2026-04-01"), f("8-K", "2026-07-30", "2.01,9.01")], NOW), null);
  assert.equal(openDealFiling([f("10-Q", "2026-12-01")], NOW), null);
});

test("supply: coins that were not mined yet are not in the market", () => {
  assert.equal(Math.round((20124391 / fullSupply("bitcoin", 21e6, 20124391)!) * 100), 96);
  assert.equal(Math.round((17100747 / fullSupply("zcash", 21e6, 17125266)!) * 100), 81);
  assert.equal(fullSupply("binancecoin", 200e6, 131.5e6), 131.5e6);
  assert.equal(fullSupply("solana", null, 640e6), 640e6);
});

test("7 days means 7 days, also in the morning", () => {
  const day = 86400;
  const start = Date.parse("2026-12-22T00:00:00Z") / 1000;
  const closes = [48033.77, 47067.71, 49212.94, 49907.12, 49345.75, 49282.2, 49024.35, 48074.98, 49999.98, 51000];
  const c = closes.map((close, i) => ({ timestamp: start + i * day, close }));
  const r = rollingChange(c, 7, NOW)!;
  assert.ok(r > 6.5 && r < 8.4, String(r));
  assert.equal(rollingChange(c.slice(0, 5), 7, NOW), null);
});

test("volume: today's open day is not compared with full days", () => {
  const start = Date.parse("2026-12-01T00:00:00Z") / 1000;
  const days = Array.from({ length: 31 }, (_, i) => ({ timestamp: start + i * 86400, open: 100, high: 101, low: 99, close: 100, volume: i === 30 ? 10 : 100 }));
  assert.equal(completeDays(days, "crypto", NOW).length, 30);
  assert.equal(completeDays(days, "crypto", NOW + 86400_000).length, 31);
  assert.equal(completeDays(days, "equity", Date.parse("2026-12-31T16:00:00Z")).length, 30, "during trading in New York");
  assert.equal(completeDays(days, "equity", Date.parse("2026-12-31T22:00:00Z")).length, 31, "after the close");
  const t = computeTechnicals(days, "crypto", NOW);
  assert.equal(t.volume_vs_avg, 1);
  assert.doesNotMatch(t.plain_hebrew_summary, /למעלה או למטה/);
});

test("breadth: one stock that jumped is not a sector", () => {
  const q = breadth([["IONQ", 5.83], ["RGTI", -0.85], ["QBTS", -2], ["QTUM", -0.43], ["QUBT", -0.38], ["ARQQ", 17.89]].map(([ticker, change]) => ({ ticker: ticker as string, change: change as number })))!;
  assert.equal(q.driver!.ticker, "ARQQ");
  assert.equal(q.up, 2);
  assert.equal(q.broad, false);
  const cyber = breadth([3, 3.4, 3.3, 3.3, 3, 3.6, 4.9].map((change, i) => ({ ticker: String(i), change })))!;
  assert.equal(cyber.driver, null);
  assert.equal(cyber.broad, true);
  assert.equal(breadth([]), null);
});

test("calendar, headlines and wording", () => {
  assert.equal(MACRO_EVENTS.filter((e) => e.kind === "jobs").length, 12);
  assert.equal(MACRO_EVENTS[0].date, "2027-01-08");
  for (const t of ["Bitcoin (BTC)", "BTC price range on Dec 31, 2026 at 1am EST Prediction Market", "Is This Cryptocurrency a Millionaire-Maker?"]) assert.ok(isQuotePage(t), t);
  for (const t of ["Why is Bitcoin price rallying, December 31?", "Bitcoin jumps above $51,000, and ZEC and DASH steal the show", "CrowdStrike to Acquire Zscaler"]) assert.ok(!isQuotePage(t), t);
  const m = explainMove({ type: "crypto", change: 5.1, usualPct: 2.6, ref: { label: "S&P 500", change: null }, beta: null })!;
  assert.match(m.reasons.find((r) => r.kind === "size")!.text, /גדולה מהרגיל/);
});

test("headlines: an event explains a move, a network upgrade is not an analyst", () => {
  assert.ok(!headlineTopicsHe("ZEC Climbs Toward $1000 on ETF Inflows and Post-Quantum Upgrades", 4).includes("שדרוג של אנליסט"));
  assert.ok(headlineTopicsHe("Morgan Stanley upgrades CrowdStrike").includes("שדרוג של אנליסט"));
  const h = (title: string, hour: number) => ({ title, published_at: `2026-12-31T0${hour}:00:00Z` });
  assert.equal(reasonHeadline([h("IonQ Inc. (IONQ) is Suddenly Surging. Here’s Why", 4), h("What IonQ to Joinning the S&P MidCap 400 Means for the Stock", 1)])!.published_at, "2026-12-31T01:00:00Z");
  assert.equal(reasonHeadline([h("Bitcoin jumps above $51,000", 4), h("Bitcoin holds steady", 1)])!.published_at, "2026-12-31T04:00:00Z");
  assert.equal(reasonHeadline([]), null);
});

test("move: a small market move does not explain a huge one, also with no history", () => {
  const m = (change: number, rc: number) => explainMove({ type: "crypto", change, usualPct: null, ref: { label: "ביטקוין", change: rc }, beta: null })!;
  assert.equal(m(43.4, 6.8).summary, "זז יותר מהשוק");
  assert.equal(m(5, 4.6).summary, "כל השוק עלה");
});

test("sector: a history that ends early is completed from the quote, an older one is left out", () => {
  const day = (iso: string) => Date.parse(`${iso}T14:30:00Z`) / 1000;
  const c = (iso: string, close: number) => ({ timestamp: day(iso), open: close, high: close, low: close, close, volume: 1 });
  const fresh = [c("2026-12-28", 100), c("2026-12-29", 101), c("2026-12-30", 103)];
  const behind = [c("2026-12-28", 50), c("2026-12-29", 50)];
  const old = [c("2026-12-20", 10), c("2026-12-21", 10)];
  const q = [{ price: 103, change_24h_pct: 1.98 }, { price: 52, change_24h_pct: 4 }, { price: 14, change_24h_pct: 1 }];
  const [a, b, o, none] = alignToLastSession([fresh, behind, old, []], [...q, null]);
  assert.equal(a!.length, 3);
  assert.equal(b!.length, 3);
  assert.equal(b![2].close, 52);
  assert.equal(b![2].timestamp, day("2026-12-30"));
  assert.equal(o, null);
  assert.equal(none, null);
  assert.equal(averageChange([fresh, b!], 2)!.toFixed(2), "3.50");
  // Alone and one session behind, over a weekend.
  const [w] = alignToLastSession([[c("2026-12-24", 20), c("2026-12-25", 20)]], [{ price: 21, change_24h_pct: 5 }]);
  assert.equal(w![2].timestamp, day("2026-12-28"));
});
