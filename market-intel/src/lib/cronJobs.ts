import "server-only";
import type { BackupPayload, PushPrefs, WatchlistEntry } from "@/types/assetIntel";
import { COOLDOWN_MS, conditionMet, exitRulesFromJournal, messageFor, type AlertEvent, type JournalExitLike, type ThresholdRule } from "./alertRules";

/** Alerts sent by the server, kept for the device's history (it merges them when the app opens). */
const SENT_LOG_LIMIT = 50;
const SENT_LOG_TTL_MS = 30 * 24 * 3600_000;
import { SECTORS, getAssetMeta, resolveMeta } from "./assets";
import { buildAssetIntel } from "./buildIntel";
import { getEarningsMany } from "./earnings";
import { formatPct } from "./format";
import { kv, userIdsFromKeys, userKeys } from "./kv";
import { getCryptoSnapshot, getEquityQuotes } from "./marketData";
import { getMorningPulse } from "./pulse";
import { pushConfigured, sendPush, type PushMessage, type PushRecord } from "./push";
import { REFRESH_TZ } from "./schedule";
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
          if (!push || !push.prefs[pref]) return null;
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
    const symbols = new Set<string>();
    for (const e of watchlistOf(u.backup)) {
      if (e.asset_type === "equity") symbols.add(e.ticker);
      if (e.asset_type === "sector") SECTORS.find((s) => s.id === e.ticker)?.constituents.forEach((c) => symbols.add(c));
    }
    for (const [k, p] of Object.entries(positionsOf(u.backup))) if (k.startsWith("equity:") && (p.units ?? 0) > 0) symbols.add(k.slice(7));
    const due = (await getEarningsMany([...symbols])).filter((e) => e.next_date === tomorrow && e.date_basis !== "projected");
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

/**
 * Hourly trigger. Acts only inside Israel local-time windows, so one delayed or skipped scheduler run
 * does not lose the day; the per-user "sent today" guard prevents duplicates within a window.
 *  08:00–10:59 → morning brief, earnings-tomorrow and journal reminders; Friday 17:00–19:59 → weekly review.
 */
export const MORNING_HOURS = [8, 9, 10];
export const WEEKLY_HOURS = [17, 18, 19];

export async function runHourly(force?: "morning" | "earnings" | "journal" | "weekly"): Promise<Record<string, number | string>> {
  if (!pushConfigured()) return { skipped: "push not configured" };
  const t = nowIsrael();
  const out: Record<string, number | string> = { local_hour: t.hour, weekday: t.weekday };
  const morning = MORNING_HOURS.includes(t.hour);
  if (force === "morning" || (!force && morning)) out.morning = await morningBrief();
  if (force === "earnings" || (!force && morning)) out.earnings = await earningsTomorrow();
  if (force === "journal" || (!force && morning)) out.journal = await journalDue();
  if (force === "weekly" || (!force && t.weekday === 5 && WEEKLY_HOURS.includes(t.hour))) out.weekly = await weeklyReview();
  return out;
}
