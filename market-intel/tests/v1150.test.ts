import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCompanyFacts, quarterSeries } from "../src/lib/company/secFacts.ts";
import { companyMetrics } from "../src/lib/company/metrics.ts";
import { cryptoFlags, healthReport, managementReport, overallFlagScore, redFlags, reportBreakdown } from "../src/lib/company/analysis.ts";
import { defaultScenarios, impliedGrowth, runDcf } from "../src/lib/company/dcf.ts";
import { buildDebate } from "../src/lib/company/debate.ts";
import { quickChecklist } from "../src/lib/company/checklist.ts";
import { fullReport, reportAsText } from "../src/lib/company/report.ts";
import { moatDirection, moatRatings } from "../src/lib/company/moat.ts";
import { buildCatalysts } from "../src/lib/catalystCalendar.ts";
import { assetGroup, groupImpact, pickWorldHeadlines, topicSignal, WORLD_ORDER, WORLD_TOPICS } from "../src/lib/world.ts";
import { EQUITY_ASSETS } from "../src/lib/assets.ts";
import { liveFacts } from "../src/lib/assetFacts.ts";

/* CrowdStrike's real cash-flow rows (SEC, fiscal year from February): year-to-date numbers only. */
const CF = [
  ["2024-02-01", "2024-04-30", 383228000], ["2024-02-01", "2024-07-31", 709869000], ["2024-02-01", "2024-10-31", 1036005000], ["2024-02-01", "2025-01-31", 1381727000],
  ["2025-02-01", "2025-04-30", 384107000], ["2025-02-01", "2025-07-31", 716939000], ["2025-02-01", "2025-10-31", 1114480000], ["2025-02-01", "2026-01-31", 1612349000],
  ["2026-02-01", "2026-04-30", 590937000], ["2026-02-01", "2026-07-31", 1121205000], ["2026-02-01", "2026-10-31", 1786381000],
].map(([start, end, val]) => ({ start, end, val, form: "10-Q", filed: "2026-11-23" })) as Array<{ start: string; end: string; val: number; form: string; filed: string }>;

const scale = (k: number) => CF.map((r) => ({ ...r, val: r.val * k }));
const quarters = (vals: Record<string, number>) => Object.entries(vals).map(([end, val]) => ({ start: new Date(Date.parse(end) - 90 * 86400_000).toISOString().slice(0, 10), end, val, filed: "2026-11-23" }));
const inst = (vals: Record<string, number>) => Object.entries(vals).map(([end, val]) => ({ end, val, filed: "2026-11-23" }));

const RAW = (over: Record<string, unknown> = {}) => ({
  facts: { "us-gaap": {
    RevenueFromContractWithCustomerExcludingAssessedTax: { units: { USD: scale(3) } },
    GrossProfit: { units: { USD: scale(2.25) } },
    OperatingIncomeLoss: { units: { USD: scale(0.3) } },
    NetIncomeLoss: { units: { USD: scale(0.2) } },
    NetCashProvidedByUsedInOperatingActivities: { units: { USD: CF } },
    PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: scale(0.2) } },
    WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: quarters({ "2025-10-31": 1000, "2026-10-31": 1020 }) } },
    CashAndCashEquivalentsAtCarryingValue: { units: { USD: inst({ "2025-10-31": 4e9, "2026-10-31": 5e9 }) } },
    LongTermDebtNoncurrent: { units: { USD: inst({ "2026-10-31": 7e8 }) } },
    StockholdersEquity: { units: { USD: inst({ "2025-10-31": 3e9, "2026-10-31": 4e9 }) } },
    AssetsCurrent: { units: { USD: inst({ "2025-10-31": 6e9, "2026-10-31": 7e9 }) } },
    LiabilitiesCurrent: { units: { USD: inst({ "2025-10-31": 3e9, "2026-10-31": 4e9 }) } },
    ...over,
  } },
});
const NOW = Date.parse("2026-12-30T12:00:00Z");
const company = (fin: ReturnType<typeof parseCompanyFacts>, over = {}) => ({ ticker: "CRWD", applicable: true, name: "X", cik: "1", financials: fin, filings: [], eps_history: null, recommendations: null, insiders: null, fetched_at: "", ...over }) as never;

const intel = (over: Record<string, unknown> = {}) => ({
  ticker: "CRWD", asset_type: "equity", last_updated: "2026-12-30T10:00:00Z",
  profile: { name: "X", name_he: "איקס", sector: "סייבר", industry: "ענן", market_cap: 1e11, moat_notes: "מובילה." },
  fundamentals: { beta: 1.2, revenue_growth_yoy_pct: null, net_margin_pct: null }, onchain_market: null,
  valuation: { current_price: 100, pe_trailing: 80, ps_ratio: 20 },
  technicals: { volatility_annual_pct: 45, rsi_14: 50, support_levels: [90], resistance_levels: [], sma_50: 1, sma_200: 1 },
  sentiment_and_catalysts: { next_earnings_date: "2027-03-02", upcoming_events: [], catalysts: [], analyst_target_mean: null, upside_potential_pct: null },
  execution_plan: { overall_score: 55 }, history: { "6M": [], "1Y": [], "3Y": [], "5Y": [] },
  scenarios: { horizon_1y: { bull: { price: 150, change_pct: 50 }, base: { price: 105, change_pct: 5 }, bear: { price: 60, change_pct: -40 } } },
  daily_news: { headlines: [] }, peak: { pct_from_peak: -10, date: "2026-11-01" }, ...over,
}) as never;

test("quarters are derived from year-to-date numbers, 4th quarter included", () => {
  const q = quarterSeries(CF);
  assert.equal(q.get("2026-10-31"), 1786381000 - 1121205000);
  assert.equal(q.get("2026-01-31"), 1612349000 - 1114480000);
  assert.equal(q.get("2026-04-30"), 590937000);
});

test("metrics: last 12 months, growth, margins, net cash", () => {
  const m = companyMetrics(parseCompanyFacts(RAW()))!;
  const ttm = 1786381000 + 1612349000 - 1114480000;
  const prev = 1114480000 + 1381727000 - 1036005000;
  assert.equal(m.basis, "quarters");
  assert.equal(Math.round(m.cfo!), ttm);
  assert.ok(Math.abs(m.revenue_growth! - (ttm / prev - 1) * 100) < 1e-6);
  assert.ok(Math.abs(m.gross_margin! - 75) < 1e-6);
  assert.ok(Math.abs(m.share_growth! - 2) < 1e-6);
  assert.equal(m.net_cash, 5e9 - 7e8);
  assert.equal(m.runway_months, null);
});

test("the latest filing wins (restatements, splits) and a split is not dilution", () => {
  const f = parseCompanyFacts(RAW({ WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: [
    ...quarters({ "2025-10-31": 250 }).map((r) => ({ ...r, filed: "2025-12-03" })), ...quarters({ "2025-10-31": 1000, "2026-10-31": 1020 }),
  ] } } }));
  assert.ok(Math.abs(companyMetrics(f)!.share_growth! - 2) < 1e-6);
  const split = parseCompanyFacts(RAW({ WeightedAverageNumberOfDilutedSharesOutstanding: { units: { shares: quarters({ "2025-10-31": 250, "2026-10-31": 1020 }) } } }));
  assert.equal(companyMetrics(split)!.share_growth, null);
});

test("unknown debt is never shown as zero", () => {
  const noDebt = RAW({ LongTermDebtNoncurrent: { units: {} } });
  assert.equal(companyMetrics(parseCompanyFacts(noDebt))!.debt, 0);
  const paysInterest = RAW({ LongTermDebtNoncurrent: { units: {} }, InterestExpense: { units: { USD: scale(0.01) } } });
  const m = companyMetrics(parseCompanyFacts(paysInterest))!;
  assert.equal(m.debt, null);
  assert.equal(m.net_cash, null);
});

test("annual-only and foreign-currency companies", () => {
  const f = parseCompanyFacts({ facts: { "ifrs-full": {
    Revenue: { units: { CAD: [{ start: "2024-01-01", end: "2024-12-31", val: 100 }, { start: "2025-01-01", end: "2025-12-31", val: 120 }] } },
    ProfitLoss: { units: { CAD: [{ start: "2025-01-01", end: "2025-12-31", val: 10 }] } },
  } } })!;
  const m = companyMetrics(f)!;
  assert.equal(m.basis, "year");
  assert.equal(m.currency, "CAD");
  assert.equal(Math.round(m.revenue_growth!), 20);
  assert.equal(parseCompanyFacts({ facts: {} }), null);
});

test("red flags: clean company, burning company, unreliable reports", () => {
  const ok = redFlags(company(parseCompanyFacts(RAW())), intel(), NOW);
  assert.deepEqual(ok.flags, []);
  assert.equal(ok.score, 1);
  assert.ok(ok.not_checked.some((x) => x.includes("בכירים")), "missing insider data is reported as not checked");
  const burn = redFlags(company(parseCompanyFacts(RAW({
    OperatingIncomeLoss: { units: { USD: scale(-1.5) } }, NetIncomeLoss: { units: { USD: scale(-1.5) } }, NetCashProvidedByUsedInOperatingActivities: { units: { USD: scale(-2) } },
  })), { filings: [{ date: "2026-10-01", form: "8-K", items: "4.02,9.01", url: "u" }] }), intel(), NOW);
  assert.equal(burn.flags[0].id, "restate");
  assert.ok(burn.flags.some((f) => f.id === "cash" && f.severity === 9));
  assert.equal(burn.score, 10);
  assert.equal(redFlags(company(null, { filings: null }), null, NOW).score, null);
  assert.equal(overallFlagScore([3]), 3);
});

test("report, strength, management", () => {
  const c = company(parseCompanyFacts(RAW()), { eps_history: [1, 2, 3, 4].map((i) => ({ period: `2026-0${i}-01`, actual: 1.1, estimate: 1, surprise_pct: 10 })), insiders: { buys: 0, sells: 3, buy_value: 0, sell_value: 1e6, since: "2026-06-30" } });
  const r = reportBreakdown(c)!;
  assert.equal(r.period_end, "2026-10-31");
  assert.equal(r.rows[0].label, "הכנסות");
  assert.ok(r.takeaways.length >= 3 && r.takeaways.length <= 5);
  assert.ok(r.positives.some((x) => x.includes("תחזית")));
  assert.equal(healthReport(c, NOW)!.verdict, "strong");
  const mg = managementReport(c, NOW);
  assert.ok(mg.score! >= 1 && mg.score! <= 5);
  assert.equal(managementReport(company(null), NOW).score, null);
});

test("DCF: known value, monotonic, implied growth", () => {
  const flat = { revenue: 100, growth: 0, margin_now: 10, margin_target: 10, wacc: 10, terminal: 0, net_cash: 0, shares: 1, dilution: 0 };
  assert.ok(Math.abs(runDcf(flat)!.per_share - 100) < 1e-9, "a flat 10 a year at 10% is worth 100");
  assert.ok(runDcf({ ...flat, growth: 10 })!.per_share > 100);
  assert.ok(runDcf({ ...flat, wacc: 12 })!.per_share < 100);
  assert.equal(runDcf({ ...flat, wacc: 2, terminal: 2 }), null);
  const { growth: _g, ...rest } = flat;
  const target = runDcf({ ...flat, growth: 17 })!.per_share;
  assert.ok(Math.abs(impliedGrowth(rest, target)! - 17) < 0.01);
  const s = defaultScenarios({ revenue_growth: -10, fcf_margin: -50, gross_margin: 60 }, null);
  assert.ok(s.bull.growth > s.base.growth && s.base.growth > s.bear.growth);
  assert.ok(s.bear.wacc > s.bull.wacc);
});

test("debate, checklist and full report never print missing values", () => {
  const c = company(parseCompanyFacts(RAW()));
  const bare = intel({ valuation: { current_price: null, pe_trailing: null, ps_ratio: null }, fundamentals: null, technicals: { volatility_annual_pct: null, rsi_14: null, support_levels: [], resistance_levels: [] }, peak: null });
  const coin = intel({ asset_type: "crypto", ticker: "SUI", fundamentals: null, onchain_market: { fdv: 4e11, volume_24h: 1e8, max_supply: null, market_cap_rank: 9 } });
  for (const [d, co] of [[intel(), c], [bare, null], [bare, company(null)], [coin, null]] as Array<[never, never]>) {
    const text = JSON.stringify([buildDebate(d, co), quickChecklist(d, co)]) + reportAsText("א", "A", fullReport(d, co, new Date(NOW)));
    assert.doesNotMatch(text, /NaN|undefined|Infinity|\bnull\b(?!,?"?ok|[,}])/);
  }
  assert.equal(quickChecklist(intel(), c).length, 6);
  assert.equal(quickChecklist(coin, null).length, 6);
  assert.ok(cryptoFlags(coin).flags.some((f) => f.id === "unlock" && f.severity === 8));
});

test("moat ratings are complete", () => {
  for (const a of EQUITY_ASSETS) {
    const r = moatRatings(a.ticker);
    if (a.industry.includes("ETF")) assert.equal(r, null, a.ticker);
    else assert.ok(r && r.length === 9 && r.every((x) => x >= 1 && x <= 5), a.ticker);
  }
  assert.equal(moatDirection(null), null);
});

test("catalysts: three separate windows, good and bad for each", () => {
  const w = buildCatalysts(intel(), [{ name: "פורטינט", info: { next_date: "2027-02-05" } as never }], new Date(NOW));
  assert.deepEqual(w.map((x) => x.id), ["3m", "6m", "12m"]);
  assert.ok(w[0].items.some((i) => i.kind === "competitor") && w[0].items.some((i) => i.kind === "earnings" && i.date === "2027-03-02"));
  assert.ok(w[2].items.length > 0);
  for (const i of w.flatMap((x) => x.items)) assert.ok((i.kind === "expiry" || i.kind === "jobs" ? i.note : i.good && i.bad) && i.date >= "2026-12-30");
});

const H = (title: string, published_at = "2026-12-30T10:00:00Z") => ({ title, link: title, source: "x", published_at });
test("world: direction from real Hebrew headlines", () => {
  const sig = (id: never, ...t: string[]) => topicSignal({ id, headlines: (t.length === 1 ? [t[0], t[0]] : t).map((x) => H(x)) });
  assert.equal(topicSignal({ id: "war", headlines: [H("תקיפה באיראן")] }), null, "one headline is not a trend");
  assert.equal(sig("war" as never, "היעדים המסתמנים לתקיפה באיראן - והחשש מהסלמה במפרץ")?.dir, "up");
  assert.equal(sig("war" as never, "טראמפ: הפסקת אש נוספת בין רוסיה לאוקראינה לקראת השנה החדשה")?.dir, "down");
  assert.equal(sig("war" as never, "חשש מהסלמה", "הפסקת אש באוקראינה")?.dir, "mixed");
  assert.equal(sig("rates" as never, "הפד רומז על הורדת ריבית במרץ")?.dir, "down");
  assert.equal(sig("trade" as never, "טראמפ הטיל מכסים חדשים על סין")?.dir, "up");
  assert.equal(sig("economy" as never, "הכלכלה העולמית בשנת 2027"), null);
  assert.equal(sig("energy" as never, "מחירי הנפט בכלכלה העולמית"), null, "'עולמית' is not 'עולה'");
  // Oil follows the real price, even against the headlines.
  const oil = { id: "energy" as const, headlines: [H("מחיר הנפט זינק")] };
  assert.equal(topicSignal(oil, [{ id: "oil", ticker: "BNO", change_pct: -2 }])?.dir, "down");
  assert.equal(topicSignal(oil, [{ id: "oil", ticker: "BNO", change_pct: 0.2 }]), null);
});

test("world: relevance filter, groups and impact", () => {
  const picked = pickWorldHeadlines("war", [H("פעל עבור איראן: 5 שנות מאסר על תושב פתח תקווה"), H("מתקפה על מכליות נפט", "2026-12-30T09:00:00Z"), H("טראמפ: איראן נואשת להגיע להסכם", "2026-12-30T11:00:00Z")], 6);
  assert.deepEqual(picked.map((h) => h.title), ["טראמפ: איראן נואשת להגיע להסכם", "מתקפה על מכליות נפט"]);
  assert.equal(assetGroup("sector", "DEFENSE"), "defense");
  assert.equal(assetGroup("equity", "CRWD", "סייבר"), "tech");
  assert.equal(assetGroup("equity", "NVDA", "מניות"), "stocks");
  const p = { topics: [{ id: "war" as const, headlines: [H("תקיפה באיראן"), H("הסלמה במפרץ")] }], gauges: [], failed: [], fetched_at: "" };
  assert.deepEqual(groupImpact(p, "defense"), { helps: ["המתיחות עולה"], hurts: [] });
  assert.deepEqual(groupImpact(p, "crypto").hurts, ["המתיחות עולה"]);
  for (const id of WORLD_ORDER) assert.equal((WORLD_TOPICS[id].query.match(/"/g) ?? []).length % 2, 0, id);
});

test("1.15.1: one-time profit is not shown as a profitable business", () => {
  const f = parseCompanyFacts(RAW({ OperatingIncomeLoss: { units: { USD: scale(-1.5) } }, NetIncomeLoss: { units: { USD: scale(1) } } }));
  const d = intel({ fundamentals: { net_margin_pct: 67, revenue_growth_yoy_pct: 30, beta: 1 } });
  assert.equal(quickChecklist(d, company(f)).find((i) => i.q.startsWith("מרוויחה"))!.ok, false);
  const lf = liveFacts(d, companyMetrics(f)!.operating_margin);
  assert.ok(!lf.strengths.some((x) => x.includes("רווחית מאוד")) && lf.risks.some((x) => x.includes("הרווח המדווח")));
  assert.ok(liveFacts(d).strengths.some((x) => x.includes("רווחית מאוד")), "unchanged without filings");
  assert.match(buildDebate(d, company(f)).rounds.find((r) => r.topic === "תמחור")!.bear, /מההכנסות/);
});

test("1.15.1: long-term investments count, basic shares measure dilution", () => {
  const m = companyMetrics(parseCompanyFacts(RAW({
    LongTermInvestments: { units: { USD: inst({ "2026-10-31": 1e9 }) } },
    WeightedAverageNumberOfSharesOutstandingBasic: { units: { shares: quarters({ "2025-10-31": 1000, "2026-10-31": 1010 }) } },
  })))!;
  assert.equal(m.cash, 6e9);
  assert.ok(Math.abs(m.share_growth! - 1) < 1e-6);
});

test("1.15.1: weak sources and metaphors are dropped", () => {
  const h = (title: string, source: string) => ({ ...H(title), source });
  const got = pickWorldHeadlines("shock", [h("רעידת אדמה בבנק ישראל: פרישת הנגיד", "מעריב"), h("הוריקן פגע בנמל", "Vietnam.vn"), h("שיבוש בשרשרת האספקה", "גלובס"), h("סנקציות", "شبكة"), h("מתקפת סייבר על בנק", "כלכליסט")], 6);
  assert.deepEqual(got.map((x) => x.source), ["גלובס", "כלכליסט"]);
});

test("1.15.2: a company listed less than a year ago is analyzed by its last quarter", () => {
  const two = (a: number, b: number) => ({ units: { USD: quarters({ "2025-09-30": a, "2026-09-30": b }) } });
  const f = parseCompanyFacts({ facts: { "us-gaap": {
    Revenues: two(5576, 14575), OperatingIncomeLoss: two(-273, 2791), NetIncomeLoss: two(-1054, 4404),
    NetCashProvidedByUsedInOperatingActivities: two(3769, 9631), PaymentsToAcquirePropertyPlantAndEquipment: two(6881, 19593),
    CashAndCashEquivalentsAtCarryingValue: { units: { USD: inst({ "2026-09-30": 89855 }) } }, LongTermDebtNoncurrent: { units: { USD: inst({ "2026-09-30": 38844 }) } },
    StockholdersEquity: { units: { USD: inst({ "2026-09-30": 176768 }) } },
  } } });
  const m = companyMetrics(f)!;
  assert.equal(m.basis, "latest_quarter");
  assert.equal(m.months, 3);
  assert.equal(Math.round(m.revenue_growth!), 161);
  assert.equal(Math.round(m.runway_months!), 27);
  assert.ok(redFlags(company(f), intel(), NOW).score !== null);
  assert.ok(reportBreakdown(company(f))!.rows.length >= 4);
});

test("1.15.2: debt that cannot explain the interest paid is unknown (Elbit)", () => {
  const y = (v: number) => ({ units: { USD: [{ start: "2025-01-01", end: "2025-12-31", val: v }] } });
  const f = parseCompanyFacts({ facts: { "us-gaap": {
    Revenues: y(7938), NetIncomeLoss: y(534), OperatingIncomeLoss: y(671), InterestExpense: y(146),
    CashAndCashEquivalentsAtCarryingValue: { units: { USD: inst({ "2025-12-31": 635 }) } }, LongTermDebtNoncurrent: { units: { USD: inst({ "2025-12-31": 101 }) } },
    StockholdersEquity: { units: { USD: inst({ "2025-12-31": 4129 }) } },
  } } });
  assert.equal(companyMetrics(f)!.debt, null);
  assert.ok(!healthReport(company(f), NOW)!.rows[0].explain.includes("101"));
});

test("1.15.2: no negative zero, and one hacked company is not a world shock", () => {
  const f = parseCompanyFacts(RAW({ OperatingIncomeLoss: { units: { USD: CF.map((r) => ({ ...r, val: r.end < "2026" ? -r.val * 0.2 : -1 })) } } }));
  assert.doesNotMatch(JSON.stringify(reportBreakdown(company(f))), /-0\.0%|--/);
  assert.equal(topicSignal({ id: "shock", headlines: [H("מניית RS Group קורסת בעקבות מתקפת סייבר"), H("גוגל חושפת מתקפת סייבר")] }), null);
});

test("1.15.4: a late report that was filed since is a milder flag (Nvidia, December 2026)", () => {
  const fin = parseCompanyFacts(RAW({}));
  const nt = { date: "2026-12-04", form: "NT 10-Q", items: "", url: "" };
  const now = Date.parse("2026-12-30");
  const late = (filings: unknown[]) => redFlags(company(fin, { filings }), intel(), now).flags.find((f) => f.id === "late")!;
  assert.equal(late([nt]).severity, 7);
  const done = late([{ date: "2026-12-09", form: "10-Q", items: "", url: "" }, nt, { date: "2026-08-26", form: "10-Q", items: "", url: "" }]);
  assert.equal(done.severity, 4);
  assert.match(done.issue, /9 בדצ/);
});
