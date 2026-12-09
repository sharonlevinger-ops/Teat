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
  sent?: Partial<Record<"morning" | "weekly" | "earnings" | "journal", string>>;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Path to open when the notification is tapped. */
  url?: string;
  /** Same tag replaces an earlier notification instead of stacking. */
  tag?: string;
}

export const DEFAULT_PUSH_PREFS: PushPrefs = { morning: true, alerts: true, weekly: true, earnings: true, journal: true };

let configured: boolean | null = null;

export function pushConfigured(): boolean {
  if (configured !== null) return configured;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  setVapidDetails(process.env.VAPID_SUBJECT || "https://sharon-market-intel.netlify.app", pub, priv);
  return (configured = true);
}

export function vapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY ?? null;
}

export function isValidSubscription(s: unknown): s is PushSubscription {
  if (!s || typeof s !== "object") return false;
  const sub = s as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  return (
    typeof sub.endpoint === "string" &&
    /^https:\/\//.test(sub.endpoint) &&
    sub.endpoint.length < 1000 &&
    typeof sub.keys?.p256dh === "string" &&
    typeof sub.keys?.auth === "string"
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
