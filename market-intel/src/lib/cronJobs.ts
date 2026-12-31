import "server-only";
import type { BackupPayload, PushPrefs, WatchlistEntry } from "@/types/assetIntel";
import { COOLDOWN_MS, SECTOR_MOVE_PCT, conditionMet, sectorMove, exitRulesFromJournal, messageFor, type AlertEvent, type JournalExitLike, type ThresholdRule } from "./alertRules";

/** Alerts sent by the server, kept for the device's history (it merges them when the app opens). */
const SENT_LOG_LIMIT = 50;
const SENT_LOG_TTL_MS = 30 * 24 * 3600_000;
import { SECTORS, getAssetMeta, resolveMeta } from "./assets";
import { buildAssetIntel } from "./buildIntel";
import { breadth } from "./breadth";
import { getEarningsMany } from "./earnings";
import { formatPct } from "./format";
import { kv, userIdsFromKeys, userKeys } from "./kv";
import { getCryptoSnapshot, getEquityQuotes } from "./marketData";
import { getMorningPulse } from "./pulse";
import { DEFAULT_PUSH_PREFS, pushConfigured, sendPush, type PushMessage, type PushRecord } from "./push";
import { REFRESH_TZ, currentSlotId } from "./schedule";
import { usMarketSession } from "./marketSession";
import { MACRO_TITLE_HE, israelTime, recentEvent, upcomingEvent } from "./macroEvents";
import { eveningBody, eventWarningBody, explainMove } from "./moveExplain";
import { formatPrice } from "./format";
import { STORAGE_KEYS } from "./storageKeys";
import { isoDate, zonedParts } from "./timeZones";

/**
 * Server-side jobs behind push notifications. Triggered by cron-job.org (manual runs: GitHub Actions,
 * .github/workflows/market-intel-cron.yml) through /api/cron/tick. Input per user = their latest backup.
 */

interface UserCtx {
  uid: string;
  push: PushRecord;
  backup: BackupPayload | null;
}

interface AlertState {
  armed: Record<string, boolean>;
  last: Record<string, number>;
}

interface JournalLike {
  id: string;
  name: string;
  ticker: string;
  asset_type: string;
  revisit_at: number | null;
  revisited_at: number | null;
}

const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

async function loadUsers(pref: keyof PushPrefs): Promise<UserCtx[]> {
  const store = kv();
  const uids = userIdsFromKeys(await store.list(userKeys.prefix));
  const out: UserCtx[] = [];
  // A few users at a time: bounded parallelism keeps the run short without flooding storage.
  const CONCURRENCY = 8;
  for (let i = 0; i < uids.length; i += CONCURRENCY) {
    const batch = await Promise.all(
      uids.slice(i, i + CONCURRENCY).map(async (uid): Promise<UserCtx | null> => {
        try {
          const push = await store.get<PushRecord>(userKeys.push(uid));
          // Users subscribed before a switch existed get its default.
          if (!push || !(push.prefs?.[pref] ?? DEFAULT_PUSH_PREFS[pref])) return null;
          return { uid, push, backup: await store.get<BackupPayload>(userKeys.backup(uid)) };
        } catch {
          return null; // one unreadable user must not stop the run for everyone else
        }
      }),
    );
    for (const u of batch) if (u) out.push(u);
  }
  return out;
}

const watchlistOf = (b: BackupPayload | null) => arr<WatchlistEntry>(b?.keys[STORAGE_KEYS.watchlist]);
const positionsOf = (b: BackupPayload | null) =>
  (b?.keys[STORAGE_KEYS.portfolio] && typeof b.keys[STORAGE_KEYS.portfolio] === "object" ? b.keys[STORAGE_KEYS.portfolio] : {}) as Record<
    string,
    { units?: number; coingecko_id?: string }
  >;

/** Stocks whose earnings matter to this user: watched stocks, the stocks inside watched sectors, and held stocks. */
export function earningsSymbolsOf(b: BackupPayload | null): string[] {
  const symbols = new Set<string>();
  for (const e of watchlistOf(b)) {
    if (e.asset_type === "equity") symbols.add(e.ticker);
    if (e.asset_type === "sector") SECTORS.find((s) => s.id === e.ticker)?.constituents.forEach((c) => symbols.add(c));
  }
  for (const [k, p] of Object.entries(positionsOf(b))) if (k.startsWith("equity:") && (p.units ?? 0) > 0) symbols.add(k.slice(7));
  return [...symbols];
}

/** Resolves a rule's ticker to crypto/equity using the user's own lists, then known metadata. */
function typeOf(ticker: string, list: WatchlistEntry[], positions: Record<string, unknown>): { type: "crypto" | "equity"; cg?: string } | null {
  const w = list.find((e) => e.ticker === ticker && e.asset_type !== "sector");
  if (w) return { type: w.asset_type as "crypto" | "equity", cg: w.coingecko_id };
  if (`crypto:${ticker}` in positions) return { type: "crypto", cg: (positions[`crypto:${ticker}`] as { coingecko_id?: string }).coingecko_id };
  if (`equity:${ticker}` in positions) return { type: "equity" };
  const meta = getAssetMeta(ticker);
  if (meta && meta.asset_type !== "sector") return { type: meta.asset_type as "crypto" | "equity", cg: meta.coingecko_id ?? undefined };
  return null;
}

const nowIsrael = () => zonedParts(new Date(), REFRESH_TZ);
const todayIso = () => isoDate(nowIsrael());
const assetUrl = (ticker: string, type: string) => `/asset/${encodeURIComponent(ticker)}?type=${type}`;

async function markSent(ctx: UserCtx, job: keyof NonNullable<PushRecord["sent"]>, date: string): Promise<void> {
  const fresh = (await kv().get<PushRecord>(userKeys.push(ctx.uid))) ?? ctx.push;
  await kv().set(userKeys.push(ctx.uid), { ...fresh, sent: { ...fresh.sent, [job]: date } });
}

/* ----------------------------- Price alerts (every 5 minutes) ----------------------------- */

export async function runAlerts(): Promise<{ users: number; sent: number }> {
  if (!pushConfigured()) return { users: 0, sent: 0 };
  const users = await loadUsers("alerts");
  let sent = 0;
  for (const u of users) {
    const rules = [
      ...arr<ThresholdRule>(u.backup?.keys[STORAGE_KEYS.alertRules]).filter((r) => r.enabled && r.kind !== "news" && r.value !== null),
      // Exit conditions written in the decision journal are checked like price alerts.
      ...exitRulesFromJournal(arr<JournalExitLike>(u.backup?.keys[STORAGE_KEYS.journal])),
    ];
    if (!rules.length) continue;
    const list = watchlistOf(u.backup);
    const positions = positionsOf(u.backup);
    const types = new Map(rules.map((r) => [r.ticker, typeOf(r.ticker, list, positions)]));
    const equities = [...types].filter(([, t]) => t?.type === "equity").map(([k]) => k);
    const cryptos = [...types].filter(([, t]) => t?.type === "crypto").map(([k, t]) => {
      const meta = resolveMeta(k, "crypto", t?.cg);
      return { ticker: k, coingecko_id: meta.coingecko_id, binance_symbol: meta.binance_symbol };
    });
    const [eq, cr] = await Promise.all([
      equities.length ? getEquityQuotes(equities) : Promise.resolve({ quotes: [] }),
      cryptos.length ? getCryptoSnapshot(cryptos).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
    ]);
    const prices = new Map<string, { price: number | null; change: number | null }>();
    // A saved (stale) price is not a live condition: never alert or re-arm on it.
    for (const q of eq.quotes) if (!q.is_stale) prices.set(q.ticker, { price: q.price, change: q.change_24h_pct });
    for (const c of cr.items) prices.set(c.ticker, { price: c.price, change: c.change_24h_pct });

    const state = (await kv().get<AlertState>(userKeys.alertState(u.uid))) ?? { armed: {}, last: {} };
    const now = Date.now();
    let changed = false;
    const fired: AlertEvent[] = [];
    for (const r of rules) {
      const p = prices.get(r.ticker);
      if (!p || p.price === null) continue;
      const met = conditionMet(r, p.price, p.change);
      const armed = state.armed[r.id] ?? true;
      if (met && armed && (!state.last[r.id] || now - state.last[r.id] > COOLDOWN_MS)) {
        const type = types.get(r.ticker)?.type ?? "crypto";
        const isExit = r.id.startsWith("jx-");
        const msg: PushMessage = {
          title: isExit ? "תנאי מהיומן התקיים" : "התראת מחיר",
          body: isExit ? `${messageFor(r, p.price, p.change)}. זה הזמן לבדוק אם התזה עדיין נכונה.` : messageFor(r, p.price, p.change),
          url: assetUrl(r.ticker, type),
          tag: `rule-${r.id}`,
        };
        if (await sendPush(u.uid, u.push, msg)) sent++;
        fired.push({ id: `srv-${r.id}-${now}`, rule_id: r.id, ticker: r.ticker, message_he: msg.body, triggered_at: now });
        state.armed[r.id] = false;
        state.last[r.id] = now;
        changed = true;
      } else if (!met && !armed) {
        state.armed[r.id] = true;
        changed = true;
      }
    }
    if (changed) await kv().set(userKeys.alertState(u.uid), state);
    if (fired.length) {
      const prev = (await kv().get<AlertEvent[]>(userKeys.alertsSent(u.uid))) ?? [];
      await kv().set(userKeys.alertsSent(u.uid), [...fired, ...(Array.isArray(prev) ? prev : [])].slice(0, SENT_LOG_LIMIT), SENT_LOG_TTL_MS);
    }
  }
  return { users: users.length, sent };
}

/* ----------------------- Automatic alerts: sector moves, floor/ceiling breaks ----------------------- */

/** Floor/ceiling levels: at most this many assets per user. */
const LEVELS_MAX_ASSETS = 40;

interface AutoState {
  date: string;
  sent: string[];
}

interface LevelsDoc {
  slot: string;
  levels: Record<string, { s: number | null; r: number | null }>;
}

async function loadAutoState(uid: string): Promise<AutoState> {
  const st = await kv().get<AutoState>(userKeys.autoAlerts(uid));
  const date = todayIso();
  return st && st.date === date && Array.isArray(st.sent) ? st : { date, sent: [] };
}

async function logSent(uid: string, events: AlertEvent[]): Promise<void> {
  if (!events.length) return;
  const prev = (await kv().get<AlertEvent[]>(userKeys.alertsSent(uid))) ?? [];
  await kv().set(userKeys.alertsSent(uid), [...events, ...(Array.isArray(prev) ? prev : [])].slice(0, SENT_LOG_LIMIT), SENT_LOG_TTL_MS);
}

/** Every 15 minutes while the US market is open: a watched sector moved SECTOR_MOVE_PCT or more today. Once per sector and direction a day. */
export async function runSectorMoves(): Promise<{ users: number; sent: number }> {
  if (!pushConfigured() || usMarketSession() !== "REGULAR") return { users: 0, sent: 0 };
  const users = await loadUsers("sectors");
  let sent = 0;
  for (const u of users) {
    const sectors = watchlistOf(u.backup)
      .filter((e) => e.asset_type === "sector")
      .map((e) => SECTORS.find((s) => s.id === e.ticker))
      .filter((s): s is (typeof SECTORS)[number] => !!s);
    if (!sectors.length) continue;
    const tickers = [...new Set(sectors.flatMap((s) => s.constituents))];
    const { quotes } = await getEquityQuotes(tickers);
    const byTicker = new Map(quotes.filter((q) => !q.is_stale).map((q) => [q.ticker, q]));
    const state = await loadAutoState(u.uid);
    const fired: AlertEvent[] = [];
    const now = Date.now();
    for (const sec of sectors) {
      const avg = sectorMove(sec.constituents.map((t) => byTicker.get(t)?.change_24h_pct));
      if (avg === null || Math.abs(avg) < SECTOR_MOVE_PCT) continue;
      // One stock that jumped is not "a whole sector".
      const wide = breadth(sec.constituents.map((t) => ({ ticker: t, change: byTicker.get(t)?.change_24h_pct })));
      if (wide && (!wide.broad || wide.driver)) continue;
      const key = `sec:${sec.id}:${avg > 0 ? "up" : "down"}`;
      if (state.sent.includes(key)) continue;
      const top = sec.constituents
        .map((t) => ({ t, ch: byTicker.get(t)?.change_24h_pct }))
        .filter((x): x is { t: string; ch: number } => typeof x.ch === "number")
        .sort((a, b) => (avg > 0 ? b.ch - a.ch : a.ch - b.ch))[0];
      const body = `${sec.name_he} ${avg > 0 ? "עלה" : "ירד"} ${formatPct(Math.abs(avg), 1).replace("+", "")} היום (ממוצע ${sec.constituents.length} המניות).${
        top ? ` הכי זזה: ${getAssetMeta(top.t)?.name_he ?? top.t} ${formatPct(top.ch, 1)}.` : ""
      }`;
      if (await sendPush(u.uid, u.push, { title: avg > 0 ? "תחום שלם עולה חזק" : "תחום שלם יורד חזק", body, url: assetUrl(sec.id, "sector"), tag: key })) sent++;
      state.sent.push(key);
      fired.push({ id: `srv-${key}-${now}`, rule_id: `auto-${key}`, ticker: sec.id, message_he: body, triggered_at: now });
    }
    if (fired.length) {
      await kv().set(userKeys.autoAlerts(u.uid), state, 2 * 86400_000);
      await logSent(u.uid, fired);
    }
  }
  return { users: users.length, sent };
}

/**
 * Every 15 minutes: a watched coin or stock went above its nearest ceiling or below its nearest floor
 * (the same levels the app shows). Levels are recomputed once per 08:00/17:00 slot; stocks are checked
 * only while the US market is open. Once per asset and direction a day.
 */
export async function runLevelBreaks(deadline: number): Promise<{ users: number; sent: number }> {
  if (!pushConfigured()) return { users: 0, sent: 0 };
  const users = await loadUsers("levels");
  const slot = currentSlotId();
  const marketOpen = usMarketSession() === "REGULAR";
  let sent = 0;
  for (const u of users) {
    const assets = watchlistOf(u.backup)
      .filter((e) => e.asset_type === "crypto" || e.asset_type === "equity")
      .slice(0, LEVELS_MAX_ASSETS);
    if (!assets.length) continue;
    const key = (e: WatchlistEntry) => `${e.asset_type}:${e.ticker}`;

    let doc = await kv().get<LevelsDoc>(userKeys.levels(u.uid));
    if (!doc || doc.slot !== slot || typeof doc.levels !== "object") doc = { slot, levels: {} };
    const missing = assets.filter((e) => !(key(e) in doc!.levels));
    let changed = false;
    for (let i = 0; i < missing.length && Date.now() < deadline; i += 6) {
      const batch = missing.slice(i, i + 6);
      const res = await Promise.allSettled(batch.map((e) => buildAssetIntel(e.ticker, e.asset_type, { coingeckoId: e.coingecko_id, lite: true })));
      res.forEach((r, j) => {
        if (r.status !== "fulfilled") return; // try again on the next run
        doc!.levels[key(batch[j])] = { s: r.value.technicals.support_levels[0] ?? null, r: r.value.technicals.resistance_levels[0] ?? null };
        changed = true;
      });
    }
    if (changed) await kv().set(userKeys.levels(u.uid), doc, 2 * 86400_000);

    const eqs = marketOpen ? assets.filter((e) => e.asset_type === "equity").map((e) => e.ticker) : [];
    const crs = assets
      .filter((e) => e.asset_type === "crypto")
      .map((e) => {
        const meta = resolveMeta(e.ticker, "crypto", e.coingecko_id);
        return { ticker: e.ticker, coingecko_id: meta.coingecko_id, binance_symbol: meta.binance_symbol };
      });
    const [eq, cr] = await Promise.all([
      eqs.length ? getEquityQuotes(eqs) : Promise.resolve({ quotes: [] }),
      crs.length ? getCryptoSnapshot(crs).catch(() => ({ items: [] })) : Promise.resolve({ items: [] }),
    ]);
    const prices = new Map<string, number>();
    for (const q of eq.quotes) if (!q.is_stale && typeof q.price === "number") prices.set(`equity:${q.ticker}`, q.price);
    for (const c of cr.items) if (typeof c.price === "number") prices.set(`crypto:${c.ticker}`, c.price);

    const state = await loadAutoState(u.uid);
    const lines: string[] = [];
    const fired: AlertEvent[] = [];
    const now = Date.now();
    let first: WatchlistEntry | null = null;
    for (const e of assets) {
      const lv = doc.levels[key(e)];
      const price = prices.get(key(e));
      if (!lv || price === undefined) continue;
      const dir = lv.r !== null && price > lv.r ? "up" : lv.s !== null && price < lv.s ? "down" : null;
      if (!dir) continue;
      const k = `lv:${key(e)}:${dir}`;
      if (state.sent.includes(k)) continue;
      const text =
        dir === "up"
          ? `${e.name} פרץ את התקרה ${formatPrice(lv.r)} (עכשיו ${formatPrice(price)})`
          : `${e.name} שבר את הרצפה ${formatPrice(lv.s)} (עכשיו ${formatPrice(price)})`;
      lines.push(text);
      state.sent.push(k);
      fired.push({ id: `srv-${k}-${now}`, rule_id: `auto-${k}`, ticker: e.ticker, message_he: text, triggered_at: now });
      first ??= e;
    }
    if (!fired.length || !first) continue;
    const body = lines.length === 1 ? `${lines[0]}. כדאי לבדוק אם התנועה מחזיקה.` : `${lines.slice(0, 3).join(" · ")}${lines.length > 3 ? ` ועוד ${lines.length - 3}` : ""}`;
    if (await sendPush(u.uid, u.push, { title: "פריצת תקרה או שבירת רצפה", body, url: lines.length === 1 ? assetUrl(first.ticker, first.asset_type) : "/", tag: "levels" })) sent++;
    await kv().set(userKeys.autoAlerts(u.uid), state, 2 * 86400_000);
    await logSent(u.uid, fired);
  }
  return { users: users.length, sent };
}

/** The 15-minute job: price rules, then sector moves, then floor/ceiling breaks. One failing part does not stop the others. */
export async function runAlertsJob(startedAt = Date.now()): Promise<Record<string, unknown>> {
  const part = async <T,>(fn: () => Promise<T>): Promise<T | { error: string }> => {
    try {
      return await fn();
    } catch (err) {
      console.error(`[cron] alerts part failed: ${(err as Error).message}`);
      return { error: "failed" };
    }
  };
  const rules = await part(runAlerts);
  const sectors = await part(runSectorMoves);
  // Leave time for sending before the 60s function limit.
  const levels = await part(() => runLevelBreaks(startedAt + 40_000));
  return { rules, sectors, levels };
}

/* ----------------------------- Daily jobs (hourly trigger) ----------------------------- */

async function morningBrief(): Promise<number> {
  const users = await loadUsers("morning");
  const date = todayIso();
  const todo = users.filter((u) => u.push.sent?.morning !== date);
  if (!todo.length) return 0;
  const pulse = await getMorningPulse();
  const lines = pulse.items.slice(0, 2).map((i) => i.headline_he);
  let sent = 0;
  for (const u of todo) {
    const ok = await sendPush(u.uid, u.push, {
      title: "תדריך הבוקר מוכן",
      body: lines.length ? lines.join(" · ") : "מה קרה בלילה בשוק ובקריפטו, בדקה אחת.",
      url: "/?pulse=1",
      tag: "morning",
    });
    if (ok) sent++;
    await markSent(u, "morning", date);
  }
  return sent;
}

async function earningsTomorrow(): Promise<number> {
  const users = await loadUsers("earnings");
  const date = todayIso();
  const tomorrow = new Date(Date.parse(`${date}T12:00:00Z`) + 86400_000).toISOString().slice(0, 10);
  let sent = 0;
  for (const u of users.filter((x) => x.push.sent?.earnings !== date)) {
    const due = (await getEarningsMany(earningsSymbolsOf(u.backup))).filter((e) => e.next_date === tomorrow && e.date_basis !== "projected");
    if (due.length) {
      const names = due.map((e) => e.name ?? e.ticker).join(", ");
      const when = due.length === 1 ? (due[0].time === "pre_market" ? " לפני פתיחת המסחר" : due[0].time === "after_hours" ? " אחרי סגירת המסחר" : "") : "";
      if (await sendPush(u.uid, u.push, { title: "דוח כספי מחר", body: `מחר${when}: ${names}. סביב דוח המחיר זז בדרך כלל בחדות.`, url: "/earnings", tag: "earnings" })) sent++;
    }
    await markSent(u, "earnings", date);
  }
  return sent;
}

async function journalDue(): Promise<number> {
  const users = await loadUsers("journal");
  const date = todayIso();
  const now = Date.now();
  let sent = 0;
  for (const u of users.filter((x) => x.push.sent?.journal !== date)) {
    // Only entries that became due in the last day, so each entry is reminded once.
    const due = arr<JournalLike>(u.backup?.keys[STORAGE_KEYS.journal]).filter(
      (e) => e.revisit_at !== null && e.revisited_at === null && e.revisit_at <= now && e.revisit_at > now - 86400_000,
    );
    if (due.length) {
      const first = due[0];
      const body = due.length === 1 ? `הגיע הזמן לבדוק שוב את ההחלטה על ${first.name}. האם הסיבה עדיין נכונה?` : `${due.length} החלטות ביומן מחכות לבדיקה חוזרת.`;
      if (await sendPush(u.uid, u.push, { title: "יומן החלטות", body, url: due.length === 1 ? assetUrl(first.ticker, first.asset_type) : "/review", tag: "journal" })) sent++;
    }
    await markSent(u, "journal", date);
  }
  return sent;
}

async function weeklyReview(): Promise<number> {
  const users = await loadUsers("weekly");
  const date = todayIso();
  let sent = 0;
  for (const u of users.filter((x) => x.push.sent?.weekly !== date)) {
    const assets = watchlistOf(u.backup).filter((e) => e.asset_type !== "sector").slice(0, 25);
    const changes: Array<{ name: string; ch: number }> = [];
    const results = await Promise.allSettled(assets.map((e) => buildAssetIntel(e.ticker, e.asset_type, { coingeckoId: e.coingecko_id, lite: true })));
    results.forEach((r, i) => {
      if (r.status !== "fulfilled") return;
      const closes = r.value.history["6M"].map((c) => c.close);
      const bars = assets[i].asset_type === "crypto" ? 7 : 5;
      if (closes.length > bars) changes.push({ name: assets[i].name, ch: ((closes[closes.length - 1] - closes[closes.length - 1 - bars]) / closes[closes.length - 1 - bars]) * 100 });
    });
    changes.sort((a, b) => b.ch - a.ch);
    const best = changes[0];
    const worst = changes[changes.length - 1];
    const up = changes.filter((c) => c.ch > 0).length;
    const body =
      best && worst && best !== worst
        ? `${up} מתוך ${changes.length} עלו השבוע. הכי טוב: ${best.name} ${formatPct(best.ch, 1)}. הכי חלש: ${worst.name} ${formatPct(worst.ch, 1)}.`
        : "הסקירה השבועית שלך מוכנה.";
    if (await sendPush(u.uid, u.push, { title: "הסקירה השבועית", body, url: "/review", tag: "weekly" })) sent++;
    await markSent(u, "weekly", date);
  }
  return sent;
}

/* ----------------------------- Evening summary (after the US close) ----------------------------- */

const nyDateIso = () => isoDate(zonedParts(new Date(), "America/New_York"));

/** Morning of an interest-rate or inflation day: a heads-up that big moves are likely. */
async function eventWarning(): Promise<number> {
  const up = upcomingEvent(new Date(), 0);
  if (!up || up.when !== "today") return 0;
  const date = up.event.date;
  const todo = (await loadUsers("events")).filter((u) => u.push.sent?.event !== date);
  let sent = 0;
  for (const u of todo) {
    const body = eventWarningBody(up.event.kind, israelTime(up.event));
    if (await sendPush(u.uid, u.push, { title: MACRO_TITLE_HE[up.event.kind] + " היום", body, url: "/", tag: "event" })) sent++;
    await markSent(u, "event", date);
  }
  return sent;
}

async function eveningSummary(): Promise<number> {
  const users = await loadUsers("evening");
  const date = nyDateIso();
  const todo = users.filter((u) => u.push.sent?.evening !== date);
  if (!todo.length) return 0;
  const ev = recentEvent();
  const event = ev ? { title: MACRO_TITLE_HE[ev.event.kind], when: ev.when } : null;
  let sent = 0;
  for (const u of todo) {
    const list = watchlistOf(u.backup);
    const coins = list.filter((e) => e.asset_type === "crypto");
    const stocks = new Map<string, string>(); // ticker → name
    for (const e of list) {
      if (e.asset_type === "equity") stocks.set(e.ticker, e.name);
      if (e.asset_type === "sector") SECTORS.find((s) => s.id === e.ticker)?.constituents.forEach((c) => stocks.has(c) || stocks.set(c, getAssetMeta(c)?.name_he ?? c));
    }
    const [eq, cr, earnings] = await Promise.all([
      getEquityQuotes([...stocks.keys(), "SPY"]),
      coins.length
        ? getCryptoSnapshot(
            coins.map((e) => {
              const m = resolveMeta(e.ticker, "crypto", e.coingecko_id);
              return { ticker: e.ticker, coingecko_id: m.coingecko_id, binance_symbol: m.binance_symbol };
            }),
          ).catch(() => ({ items: [] }))
        : Promise.resolve({ items: [] }),
      getEarningsMany([...stocks.keys()]).catch(() => []),
    ]);
    const q = new Map(eq.quotes.filter((x) => !x.is_stale && typeof x.change_24h_pct === "number").map((x) => [x.ticker, x.change_24h_pct as number]));
    const c = new Map(cr.items.filter((x) => typeof x.change_24h_pct === "number").map((x) => [x.ticker, x.change_24h_pct as number]));
    const spx = q.get("SPY") ?? null;
    const btc = c.get("BTC") ?? null;
    const yesterday = new Date(Date.parse(`${date}T12:00:00Z`) - 86400_000).toISOString().slice(0, 10);
    const movers: Array<{ name: string; change: number; reason: string | null }> = [];
    for (const [t, name] of stocks) {
      const ch = q.get(t);
      if (ch === undefined) continue;
      const sec = SECTORS.find((s) => s.constituents.includes(t));
      const others = sec ? sec.constituents.filter((x) => x !== t).map((x) => q.get(x)).filter((x): x is number => x !== undefined) : [];
      const er = earnings.find((e) => e.ticker === t);
      const ew = er?.applicable ? (er.next_date === date || er.last_report?.date === date ? "today" : er.last_report?.date === yesterday ? "yesterday" : null) : null;
      const ex = explainMove({
        type: "equity",
        change: ch,
        usualPct: null,
        ref: { label: "S&P 500", change: spx },
        beta: null,
        sector: sec && others.length >= 2 ? { name: sec.name_he, avg: others.reduce((a, b) => a + b, 0) / others.length } : null,
        earnings: ew,
        event,
      });
      movers.push({ name, change: ch, reason: ex && ex.reasons.some((r) => r.kind !== "size") ? ex.summary : null });
    }
    for (const e of coins) {
      const ch = c.get(e.ticker);
      if (ch === undefined) continue;
      const ex = explainMove({ type: "crypto", change: ch, usualPct: null, ref: e.ticker === "BTC" ? { label: "S&P 500", change: spx } : { label: "ביטקוין", change: btc }, beta: null, event });
      movers.push({ name: e.name, change: ch, reason: ex && ex.reasons.some((r) => r.kind !== "size") ? ex.summary : null });
    }
    const up = coins.filter((e) => (c.get(e.ticker) ?? 0) > 0).length;
    const body = eveningBody(movers, { up, total: coins.filter((e) => c.has(e.ticker)).length }, spx);
    if (await sendPush(u.uid, u.push, { title: "סיכום היום", body, url: "/", tag: "evening" })) sent++;
    await markSent(u, "evening", date);
  }
  return sent;
}

/**
 * Hourly trigger. Acts only inside Israel local-time windows, so one delayed or skipped scheduler run
 * does not lose the day; the per-user "sent today" guard prevents duplicates within a window.
 *  08:00–10:59 → morning brief, earnings-tomorrow and journal reminders; Friday 17:00–19:59 → weekly review.
 */
export const MORNING_HOURS = [8, 9, 10];
export const WEEKLY_HOURS = [17, 18, 19];

export async function runHourly(force?: "morning" | "earnings" | "journal" | "weekly" | "evening" | "event"): Promise<Record<string, number | string>> {
  if (!pushConfigured()) return { skipped: "push not configured" };
  const t = nowIsrael();
  const out: Record<string, number | string> = { local_hour: t.hour, weekday: t.weekday };
  const morning = MORNING_HOURS.includes(t.hour);
  if (force === "morning" || (!force && morning)) out.morning = await morningBrief();
  if (force === "earnings" || (!force && morning)) out.earnings = await earningsTomorrow();
  if (force === "journal" || (!force && morning)) out.journal = await journalDue();
  if (force === "event" || (!force && morning)) out.event = await eventWarning();
  if (force === "weekly" || (!force && t.weekday === 5 && WEEKLY_HOURS.includes(t.hour))) out.weekly = await weeklyReview();
  // First hourly run after the US close (16:00 New York = about 23:00 Israel), on trading days only.
  if (force === "evening" || (!force && usMarketSession() === "POST")) out.evening = await eveningSummary();
  return out;
}
