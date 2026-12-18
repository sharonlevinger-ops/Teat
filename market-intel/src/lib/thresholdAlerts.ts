"use client";

import { STORAGE_KEYS, readStore, writeStore } from "./storage";
import { formatPrice } from "./format";
import { ALERT_KIND_LABEL_HE, COOLDOWN_MS, conditionMet, messageFor, type AlertEvent, type ThresholdRule } from "./alertRules";

/**
 * Threshold alerts evaluated on the device while the app is open (rules are also backed up and
 * evaluated by the server for push notifications when push is enabled — see cronJobs.ts).
 * Rules are edge-triggered: they fire once when the condition becomes true, and re-arm only
 * after it becomes false again, with a cooldown so a price hovering at a level does not spam.
 */

export type { AlertEvent, AlertKind, ThresholdRule } from "./alertRules";
export { ALERT_KIND_LABEL_HE } from "./alertRules";

const HISTORY_LIMIT = 50;
export const ALERT_EVENT_NAME = "mi-alert";

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function getRules(): ThresholdRule[] {
  return readStore<ThresholdRule[]>(STORAGE_KEYS.alertRules, []);
}

export function getHistory(): AlertEvent[] {
  return readStore<AlertEvent[]>(STORAGE_KEYS.alertHistory, []);
}

/** The existing rule with the same asset, kind and value (prices within 0.1%), if any. */
export function findSameRule(input: Pick<ThresholdRule, "ticker" | "kind" | "value">): ThresholdRule | undefined {
  return getRules().find(
    (r) =>
      r.ticker === input.ticker &&
      r.kind === input.kind &&
      (r.value === null || input.value === null
        ? r.value === input.value
        : r.value === input.value || Math.abs(r.value - input.value) / Math.abs(input.value) < 0.001),
  );
}

/** Adds a rule; an identical one is not added twice (double taps, repeated form submits). */
export function addRule(input: Pick<ThresholdRule, "ticker" | "asset_name" | "kind" | "value" | "label_he"> & { vol_daily_pct?: number | null }): ThresholdRule {
  const same = findSameRule(input);
  if (same) return same;
  const rule: ThresholdRule = {
    ...input,
    id: uid(),
    enabled: true,
    armed: true,
    created_at: Date.now(),
    last_triggered_at: null,
    news_marker: null,
  };
  writeStore(STORAGE_KEYS.alertRules, [...getRules(), rule]);
  return rule;
}

/** Keeps move_vol rules of one asset in step with its current daily volatility. */
export function refreshVolatility(ticker: string, volDailyPct: number | null): void {
  if (!volDailyPct) return;
  const rules = getRules();
  const v = Number(volDailyPct.toFixed(3));
  if (!rules.some((r) => r.ticker === ticker && r.kind === "move_vol" && r.vol_daily_pct !== v)) return;
  writeStore(
    STORAGE_KEYS.alertRules,
    rules.map((r) => (r.ticker === ticker && r.kind === "move_vol" ? { ...r, vol_daily_pct: v } : r)),
  );
}

export function removeRule(id: string): void {
  writeStore(STORAGE_KEYS.alertRules, getRules().filter((r) => r.id !== id));
}

export function toggleRule(id: string): void {
  writeStore(
    STORAGE_KEYS.alertRules,
    getRules().map((r) => (r.id === id ? { ...r, enabled: !r.enabled, armed: true } : r)),
  );
}

export function clearHistory(ticker?: string): void {
  writeStore(STORAGE_KEYS.alertHistory, ticker ? getHistory().filter((e) => e.ticker !== ticker) : []);
}

export function describeRule(r: ThresholdRule): string {
  if (r.kind === "news") return ALERT_KIND_LABEL_HE.news;
  if (r.kind === "move_pct") return `${ALERT_KIND_LABEL_HE.move_pct} ${r.value ?? 0}%`;
  if (r.kind === "move_vol") {
    const pct = r.vol_daily_pct && r.value ? ` (כרגע \u2066±${(r.value * r.vol_daily_pct).toFixed(1)}%\u2069)` : "";
    return `${ALERT_KIND_LABEL_HE.move_vol} ${r.value ?? 0}${pct}`;
  }
  const lvl = formatPrice(r.value);
  return `${ALERT_KIND_LABEL_HE[r.kind]} ${lvl}${r.label_he ? ` (${r.label_he})` : ""}`;
}

/** Evaluates price-based rules for one ticker; persists rule state and history; dispatches notifications. */
export function evaluatePriceRules(ticker: string, price: number | null, change: number | null): AlertEvent[] {
  const rules = getRules();
  if (!rules.some((r) => r.ticker === ticker && r.enabled && r.kind !== "news")) return [];
  const now = Date.now();
  const events: AlertEvent[] = [];
  let changed = false;
  const next = rules.map((r) => {
    if (r.ticker !== ticker || !r.enabled || r.kind === "news") return r;
    const met = conditionMet(r, price, change);
    if (met && r.armed && (!r.last_triggered_at || now - r.last_triggered_at > COOLDOWN_MS)) {
      changed = true;
      events.push({ id: uid(), rule_id: r.id, ticker, message_he: messageFor(r, price, change), triggered_at: now });
      return { ...r, armed: false, last_triggered_at: now };
    }
    if (!met && !r.armed) {
      changed = true;
      return { ...r, armed: true };
    }
    return r;
  });
  if (changed) writeStore(STORAGE_KEYS.alertRules, next);
  if (events.length) pushEvents(events, "price");
  return events;
}

/** Evaluates news rules when fresh headlines arrive for a ticker. */
export function evaluateNewsRules(ticker: string, newestHeadline: { title: string; published_at: string | null } | null): AlertEvent[] {
  if (!newestHeadline?.published_at) return [];
  const rules = getRules();
  const events: AlertEvent[] = [];
  let changed = false;
  const next = rules.map((r) => {
    if (r.ticker !== ticker || !r.enabled || r.kind !== "news") return r;
    if (r.news_marker === null) {
      changed = true;
      return { ...r, news_marker: newestHeadline.published_at };
    }
    if (newestHeadline.published_at! > r.news_marker) {
      changed = true;
      events.push({
        id: uid(),
        rule_id: r.id,
        ticker,
        message_he: `כותרת חדשה על ${r.asset_name}: "${newestHeadline.title}"`,
        triggered_at: Date.now(),
      });
      return { ...r, news_marker: newestHeadline.published_at, last_triggered_at: Date.now() };
    }
    return r;
  });
  if (changed) writeStore(STORAGE_KEYS.alertRules, next);
  if (events.length) pushEvents(events, "news");
  return events;
}

function pushEvents(events: AlertEvent[], source: "price" | "news"): void {
  writeStore(STORAGE_KEYS.alertHistory, [...events, ...getHistory()].slice(0, HISTORY_LIMIT));
  for (const e of events) {
    window.dispatchEvent(new CustomEvent<AlertEvent>(ALERT_EVENT_NAME, { detail: e }));
    void showSystemNotification(e, source);
  }
}

async function showSystemNotification(e: AlertEvent, source: "price" | "news"): Promise<void> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  // With server push alerts on, the server already notifies (even when the app is closed): avoid a duplicate.
  const push = readStore<{ subscribed?: boolean; prefs?: { alerts?: boolean } } | null>(STORAGE_KEYS.pushPrefs, null);
  if (source === "price" && push?.subscribed && push.prefs?.alerts) return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification("התראת מחיר", { body: e.message_he, tag: e.rule_id, lang: "he", dir: "rtl", icon: "/icons/icon-192.png" });
    else new Notification("התראת מחיר", { body: e.message_he, lang: "he", dir: "rtl" });
  } catch {
    /* in-app toast still shows */
  }
}

/** Asks for notification permission (must be called from a user gesture; iOS requires the app on the Home Screen). */
export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  return Notification.requestPermission();
}

/** Device-only list of server alert ids already merged, so a cleared history does not refill. */
const SERVER_SEEN_KEY = "mi.alerts.server-seen.v1";
const SERVER_SEEN_LIMIT = 200;

/**
 * Adds alerts the server pushed while the app was closed to the local history. Skips ones already merged,
 * and ones the device itself recorded for the same rule within the cooldown (the app was open too).
 */
export function mergeServerAlerts(events: AlertEvent[]): number {
  const seen = readStore<string[]>(SERVER_SEEN_KEY, []);
  const history = getHistory();
  const fresh = events.filter(
    (e) =>
      e &&
      typeof e.id === "string" &&
      typeof e.triggered_at === "number" &&
      !seen.includes(e.id) &&
      !history.some((h) => h.id === e.id || (h.rule_id === e.rule_id && Math.abs(h.triggered_at - e.triggered_at) < COOLDOWN_MS)),
  );
  if (events.length) writeStore(SERVER_SEEN_KEY, [...new Set([...events.map((e) => e.id), ...seen])].slice(0, SERVER_SEEN_LIMIT));
  if (fresh.length === 0) return 0;
  const merged = [...fresh, ...history].sort((a, b) => b.triggered_at - a.triggered_at).slice(0, HISTORY_LIMIT);
  writeStore(STORAGE_KEYS.alertHistory, merged);
  return fresh.length;
}
