"use client";

import { STORAGE_KEYS, readStore, writeStore } from "./storage";
import { formatPct, formatPrice } from "./format";

/**
 * Local threshold alerts (stored only on this device).
 * Rules are edge-triggered: they fire once when the condition becomes true, and re-arm only
 * after it becomes false again, with a cooldown so a price hovering at a level does not spam.
 */

export type AlertKind = "price_above" | "price_below" | "move_pct" | "news";

export interface ThresholdRule {
  id: string;
  ticker: string;
  asset_name: string;
  kind: AlertKind;
  /** Price level for price_above/below, absolute % for move_pct, unused for news. */
  value: number | null;
  /** Optional label, e.g. "תקרה" / "רצפה" when created from a detected level. */
  label_he: string | null;
  enabled: boolean;
  armed: boolean;
  created_at: number;
  last_triggered_at: number | null;
  /** For news rules: ISO time of the newest headline already seen. */
  news_marker: string | null;
}

export interface AlertEvent {
  id: string;
  rule_id: string;
  ticker: string;
  message_he: string;
  triggered_at: number;
}

export const ALERT_KIND_LABEL_HE: Record<AlertKind, string> = {
  price_above: "המחיר עולה מעל",
  price_below: "המחיר יורד מתחת",
  move_pct: "תנועה יומית חדה של לפחות",
  news: "כותרת חדשה על הנכס",
};

const COOLDOWN_MS = 30 * 60_000;
const HISTORY_LIMIT = 50;
export const ALERT_EVENT_NAME = "mi-alert";

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function getRules(): ThresholdRule[] {
  return readStore<ThresholdRule[]>(STORAGE_KEYS.alertRules, []);
}

export function getHistory(): AlertEvent[] {
  return readStore<AlertEvent[]>(STORAGE_KEYS.alertHistory, []);
}

export function addRule(input: Pick<ThresholdRule, "ticker" | "asset_name" | "kind" | "value" | "label_he">): ThresholdRule {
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
  const lvl = formatPrice(r.value);
  return `${ALERT_KIND_LABEL_HE[r.kind]} ${lvl}${r.label_he ? ` (${r.label_he})` : ""}`;
}

function conditionMet(r: ThresholdRule, price: number | null, change: number | null): boolean {
  if (r.value === null) return false;
  if (r.kind === "price_above") return price !== null && price >= r.value;
  if (r.kind === "price_below") return price !== null && price <= r.value;
  if (r.kind === "move_pct") return change !== null && Math.abs(change) >= r.value;
  return false;
}

function messageFor(r: ThresholdRule, price: number | null, change: number | null): string {
  if (r.kind === "move_pct") return `${r.asset_name} זז ${formatPct(change)} ביממה האחרונה`;
  const dir = r.kind === "price_above" ? "עלה מעל" : "ירד מתחת";
  return `${r.asset_name} ${dir} ${r.label_he ? `ה${r.label_he} ` : ""}${formatPrice(r.value)}. המחיר עכשיו ${formatPrice(price)}`;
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
  if (events.length) pushEvents(events);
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
  if (events.length) pushEvents(events);
  return events;
}

function pushEvents(events: AlertEvent[]): void {
  writeStore(STORAGE_KEYS.alertHistory, [...events, ...getHistory()].slice(0, HISTORY_LIMIT));
  for (const e of events) {
    window.dispatchEvent(new CustomEvent<AlertEvent>(ALERT_EVENT_NAME, { detail: e }));
    void showSystemNotification(e);
  }
}

async function showSystemNotification(e: AlertEvent): Promise<void> {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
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
