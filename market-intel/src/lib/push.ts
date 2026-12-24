import "server-only";
import { sendNotification, setVapidDetails, type PushSubscription } from "web-push";
import type { PushPrefs } from "@/types/assetIntel";
import { kv, userKeys } from "./kv";

/**
 * Web Push (VAPID). Keys live only in server env vars:
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (https: URL or mailto:).
 * The public key is not secret and is served to the client by /api/push/config.
 */

export interface PushRecord {
  subscription: PushSubscription;
  prefs: PushPrefs;
  created_at: string;
  updated_at: string;
  /** Last date (Israel, YYYY-MM-DD) each daily job was sent, to avoid duplicates on retries. */
  sent?: Partial<Record<"morning" | "weekly" | "earnings" | "journal" | "evening" | "event", string>>;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Path to open when the notification is tapped. */
  url?: string;
  /** Same tag replaces an earlier notification instead of stacking. */
  tag?: string;
}

export const DEFAULT_PUSH_PREFS: PushPrefs = { morning: true, alerts: true, weekly: true, earnings: true, journal: true, sectors: true, levels: true, evening: false, events: true };

let configured: boolean | null = null;

export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:market-intel@example.invalid", pub, priv);
  return (configured = true);
}

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY ?? null;
}

/**
 * Push endpoints must belong to a known browser push service, so the server never sends requests
 * to arbitrary hosts chosen by a client (SSRF). Apple (iPhone), Google (Chrome/Android), Mozilla, Microsoft.
 */
const PUSH_HOST_SUFFIXES = ["push.apple.com", "fcm.googleapis.com", "android.googleapis.com", "push.services.mozilla.com", "notify.windows.com"];

export function isPushServiceEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    if (u.protocol !== "https:" || u.port !== "" || u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return PUSH_HOST_SUFFIXES.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

export function isValidSubscription(s: unknown): s is PushSubscription {
  if (!s || typeof s !== "object") return false;
  const sub = s as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  const p256dh = sub.keys?.p256dh;
  const auth = sub.keys?.auth;
  return (
    typeof sub.endpoint === "string" &&
    sub.endpoint.length < 1000 &&
    isPushServiceEndpoint(sub.endpoint) &&
    typeof p256dh === "string" &&
    p256dh.length > 0 &&
    p256dh.length < 200 &&
    typeof auth === "string" &&
    auth.length > 0 &&
    auth.length < 100
  );
}

export function sanitizePrefs(p: unknown): PushPrefs {
  const src = (p && typeof p === "object" ? p : {}) as Partial<Record<keyof PushPrefs, unknown>>;
  const out = { ...DEFAULT_PUSH_PREFS };
  for (const k of Object.keys(out) as Array<keyof PushPrefs>) if (typeof src[k] === "boolean") out[k] = src[k] as boolean;
  return out;
}

/** Sends one notification. Removes the subscription when the push service says it is gone (404/410). */
export async function sendPush(uid: string, rec: PushRecord, msg: PushMessage): Promise<boolean> {
  if (!pushConfigured()) return false;
  // Subscriptions stored before the endpoint allowlist existed are checked again here.
  if (!isPushServiceEndpoint(rec.subscription.endpoint)) {
    await kv().del(userKeys.push(uid)).catch(() => {});
    return false;
  }
  try {
    await sendNotification(rec.subscription, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal" });
    return true;
  } catch (err) {
    const status = (err as { statusCode?: number }).statusCode;
    console.error(`[push] send failed (${status ?? "?"}): ${(err as Error).message}`);
    if (status === 404 || status === 410) await kv().del(userKeys.push(uid));
    return false;
  }
}
