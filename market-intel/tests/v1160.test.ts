import { test } from "node:test";
import assert from "node:assert/strict";
import { buildStrong, gainerReasons, gainerWarning, isCopy, pastWeek, pickGainers, pickHeadline, scoreParts, totalOf, weekOf, withNotes, PARTS, PART_ORDER, type MarketRow, type Usage } from "../src/lib/coinRank.ts";

const row = (id: string, over: Partial<MarketRow> = {}): MarketRow => ({
  id, symbol: id.slice(0, 4), name: id, current_price: 10, market_cap: 5e9, market_cap_rank: 20, total_volume: 2e8, fully_diluted_valuation: 5e9,
  circulating_supply: 90, total_supply: 100, max_supply: 100, ath_change_percentage: -70, ath_date: "2021-11-01T00:00:00Z", atl_date: "2018-01-01T00:00:00Z",
  price_change_percentage_7d_in_currency: 5, price_change_percentage_30d_in_currency: -8, price_change_percentage_200d_in_currency: -10, price_change_percentage_1y_in_currency: -40, ...over,
});
const BTC = row("bitcoin", { symbol: "btc", name: "Bitcoin", current_price: 48552, market_cap: 977e9, total_volume: 22e9, price_change_percentage_7d_in_currency: 3.1, price_change_percentage_200d_in_currency: -23.9, price_change_percentage_1y_in_currency: -44.6 });
const ETH = row("ethereum", { symbol: "eth", name: "Ethereum", current_price: 1572, market_cap: 192e9, total_volume: 7.7e9 });
const none = new Set<string>();

test("copies and dollar coins are not real gainers", () => {
  assert.ok(isCopy(row("tether", { symbol: "usdt", current_price: 1, price_change_percentage_7d_in_currency: 0, price_change_percentage_30d_in_currency: 0 }), none));
  assert.ok(isCopy(row("x", { name: "Wrapped Bitcoin" }), none));
  assert.ok(isCopy(row("y", { symbol: "usde" }), none));
  assert.ok(isCopy(row("fund", { price_change_percentage_7d_in_currency: 0.1, price_change_percentage_30d_in_currency: 0.3 }), none));
  assert.ok(isCopy(row("steth"), new Set(["steth"])));
  for (const n of ["Solana", "Sui", "Ondo", "Hyperliquid", "Fetch.ai", "Lido DAO", "Stellar"]) assert.ok(!isCopy(row(n.toLowerCase(), { name: n }), none), n);
});

test("gainers: 10 at most, only rising coins with real trading, biggest first", () => {
  const rows = [BTC, ...Array.from({ length: 14 }, (_, i) => row(`c${i}`, { price_change_percentage_7d_in_currency: i * 3 - 3 })), row("thin", { total_volume: 1e5, price_change_percentage_7d_in_currency: 900 })];
  const g = pickGainers(rows, none);
  assert.equal(g.rows.length, 10);
  assert.equal(g.rows[0].id, "c13");
  assert.ok(g.rows.every((r) => r.id !== "thin" && r.price_change_percentage_7d_in_currency! > 0));
  assert.equal(g.btc_7d, 3.1);
});

test("reasons tell a market-wide rise from a coin's own", () => {
  assert.match(gainerReasons(row("a", { price_change_percentage_7d_in_currency: 60 }), { btc_7d: 3, median_7d: 1 }, 2.4)[0], /הרבה יותר מהשוק/);
  assert.match(gainerReasons(row("a", { price_change_percentage_7d_in_currency: 14 }), { btc_7d: 9, median_7d: 8 }, null)[0], /של השוק כולו/);
  assert.match(gainerReasons(row("a"), { btc_7d: 3, median_7d: 1 }, 2.4).join(" "), /פי 2\.4/);
  assert.match(gainerWarning(row("a", { price_change_percentage_7d_in_currency: 62 }))!, /זינוק חריג/);
  assert.equal(gainerWarning(row("a")), null);
});

test("headline: about this coin, not a prediction", () => {
  const h = (title: string) => ({ title, published_at: null });
  assert.equal(pickHeadline([h("Near Price Prediction: could hit $10"), h("Investors are near a deal"), h("NEAR jumps after Coinbase listing")], "NEAR Protocol", "near")?.title, "NEAR jumps after Coinbase listing");
  assert.equal(pickHeadline([h("Best crypto to buy now: Zcash")], "Zcash", "zec"), null);
});

test("facts: burned, uncapped and renamed coins are described correctly", () => {
  const u = new Map<string, Usage>();
  const base = [BTC, ETH, ...Array.from({ length: 10 }, (_, i) => row(`z${i}`, { market_cap: 6e8 }))];
  const one = (r: MarketRow) => buildStrong({ rows: [...base, r], usage: u, copyIds: none, memeIds: none, exchangeIds: none }, new Date("2026-12-30T10:00:00Z"), null)!.coins.find((c) => c.id === r.id)!;
  const text = (r: MarketRow) => JSON.stringify(one(r));
  assert.doesNotMatch(text(row("binancecoin", { circulating_supply: 132, total_supply: 132, max_supply: 200 })), /ייכנסו עם הזמן/);
  assert.match(text(row("near", { circulating_supply: 100, total_supply: 100, max_supply: null })), /אין תקרה/);
  assert.doesNotMatch(text(row("sky", { ath_date: "2024-12-01T00:00:00Z", atl_date: "2025-02-01T00:00:00Z", market_cap: 9e8 })), /צעיר/);
  assert.doesNotMatch(text(row("uniswap", { ath_change_percentage: -90 })), /החזיק טוב/);
  assert.equal(pickHeadline([{ title: "Convert 10 COP (Colombian Peso) to JTO (JITO)", published_at: null }, { title: "100 JTO to CAD: Convert Jito", published_at: null }, { title: "Jito is Predicted to Drop", published_at: null }], "Jito", "jto"), null);
});

test("score stays within its limits and rewards real usage", () => {
  const max: Usage = { chain_fees: 1e12, tvl: 1e12, app_revenue: 1e12 };
  const best = scoreParts(row("m", { market_cap: 1e13, total_volume: 1e12, circulating_supply: 100, ath_change_percentage: 0, price_change_percentage_1y_in_currency: 900, price_change_percentage_200d_in_currency: 900 }), max, BTC);
  assert.equal(totalOf(best), 100);
  for (const k of PART_ORDER) assert.ok(best[k] <= PARTS[k].max + 1e-9);
  assert.equal(PART_ORDER.reduce((s, k) => s + PARTS[k].max, 0), 100);
  // Hyperliquid's real numbers (Dec 2026): $84M of revenue in 30 days.
  assert.ok(scoreParts(row("h"), { chain_fees: null, tvl: 2.2e9, app_revenue: 1.02e9 }, BTC).usage > scoreParts(row("h"), undefined, BTC).usage + 20);
});

test("strong list: 10 coins, base apart, no memes, changes since last week", () => {
  const usage = new Map<string, Usage>(Array.from({ length: 14 }, (_, i) => [`c${i}`, { chain_fees: 10 ** (6 + i / 5), tvl: 1e9, app_revenue: null }] as [string, Usage]));
  const rows = [BTC, ETH, ...Array.from({ length: 14 }, (_, i) => row(`c${i}`)), row("meme", { market_cap: 5e10 }), row("young", { price_change_percentage_1y_in_currency: null })];
  const input = { rows, usage, copyIds: none, memeIds: new Set(["meme"]), exchangeIds: new Set(["c13"]) };
  const a = buildStrong(input, new Date("2026-12-30T10:00:00Z"), null)!;
  assert.equal(a.week, "2026-12-27");
  assert.deepEqual(a.coins.map((c) => c.id), ["c13", "c12", "c11", "c10", "c9", "c8", "c7", "c6", "c5", "c4"]);
  assert.deepEqual(a.base.map((c) => c.id), ["bitcoin", "ethereum"]);
  assert.match(a.coins[0].risks[0], /בורסה אחת/);
  assert.ok(a.coins.every((c) => c.why.length >= 1 && c.risks.length >= 1 && c.exit && !c.is_new));
  assert.doesNotMatch(JSON.stringify(a), /NaN|undefined|Infinity|-0\.0/);
  usage.set("c0", { chain_fees: 1e9, tvl: 1e10, app_revenue: null });
  const b = buildStrong(input, new Date("2027-01-04T10:00:00Z"), a)!;
  assert.equal(b.week, "2027-01-03");
  assert.ok(b.coins.find((c) => c.id === "c0")!.is_new);
  assert.deepEqual(b.left.map((c) => c.id), ["c4"]);
  const p = pastWeek(a, (id) => (id === "bitcoin" ? 48552 * 1.1 : id === "c13" ? null : 12))!;
  assert.equal(p.counted, 9);
  assert.equal(Math.round(p.avg_pct), 20);
  assert.equal(Math.round(p.btc_pct), 10);
});

test("the week opens on Sunday, Israel time", () => {
  assert.equal(weekOf(new Date("2027-01-02T21:30:00Z")), "2026-12-27");
  assert.equal(weekOf(new Date("2027-01-02T22:30:00Z")), "2027-01-03");
});

test("a new hand-written risk replaces the saved one, and scores stay", () => {
  const coin = { id: "a", symbol: "A", name: "A", price: 1, score: 70, parts: Object.fromEntries(PART_ORDER.map((k) => [k, 10])) as Record<(typeof PART_ORDER)[number], number>, why: ["w"], risks: ["old", "data"], exit: "" };
  const rec = { week: "2026-12-27", version: 3, made_at: "2026-12-30T00:00:00Z", btc_price: 1, base: [], coins: [coin, { ...coin, id: "b", noted: false }, { ...coin, id: "c" }], left: [] };
  const out = withNotes(rec, { a: "new", b: "new" });
  assert.deepEqual(out.coins.map((c) => c.risks), [["new", "data"], ["new", "old"], ["old", "data"]]);
  assert.equal(out.coins[0].score, 70);
});
