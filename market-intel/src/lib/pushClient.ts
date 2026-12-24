"use client";

import type { PushPrefs } from "@/types/assetIntel";
import { STORAGE_KEYS, readStore, writeStore } from "./storage";
import { ensureToken, setBackupEnabled } from "./sync";

/**
 * Web Push on this device. Server-side alerts read the rules from the backup, so turning push on
 * also turns backup on. On iPhone, push works only when the app was added to the Home Screen (iOS 16.4+).
 */

export interface PushClientState {
  subscribed: boolean;
  prefs: PushPrefs;
  /** The server no longer has this device's subscription (the push service dropped it). */
  lost?: boolean;
  /** The user turned push off on purpose: never turn it back on automatically. */
  opted_out?: boolean;
}

export const DEFAULT_PREFS: PushPrefs = { morning: true, alerts: true, weekly: true, earnings: true, journal: true, sectors: true, levels: true, evening: false, events: true };
export const DEFAULT_PUSH_STATE: PushClientState = { subscribed: false, prefs: DEFAULT_PREFS };

export const PREF_LABEL_HE: Record<keyof PushPrefs, string> = {
  morning: "תדריך הבוקר (08:00)",
  alerts: "התראות מחיר (גם כשהאפליקציה סגורה)",
  earnings: "דוח כספי מחר",
  journal: "תזכורות מיומן ההחלטות",
  weekly: "סקירה שבועית (שישי 17:00)",
  sectors: "תחום שלם זז 3% ומעלה ביום",
  levels: "נכס מהרשימה פרץ תקרה או שבר רצפה",
  evening: "סיכום ערב אחרי סגירת הבורסה (בערך 23:00)",
  events: "אזהרה בבוקר של יום החלטת ריבית או נתוני אינפלציה בארה\"ב",
};

export function getPushState(): PushClientState {
  const st = readStore<PushClientState>(STORAGE_KEYS.pushPrefs, DEFAULT_PUSH_STATE);
  // Settings saved by older versions lack newer switches: those start with their default.
  return Object.keys(DEFAULT_PREFS).every((k) => k in st.prefs) ? st : { ...st, prefs: { ...DEFAULT_PREFS, ...st.prefs } };
}

export function pushSupport(): "ok" | "needs_install" | "unsupported" {
  if (typeof window === "undefined") return "unsupported";
  const hasApis = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  if (ios && !standalone) return "needs_install";
  return hasApis ? "ok" : "unsupported";
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function saveSubscription(sub: PushSubscription, prefs: PushPrefs): Promise<void> {
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-sync-token": ensureToken() },
    body: JSON.stringify({ subscription: sub.toJSON(), prefs }),
  });
  if (!res.ok) throw new Error(`subscribe ${res.status}`);
}

/** Must be called from a user gesture (button tap). */
export async function enablePush(prefs: PushPrefs = getPushState().prefs): Promise<{ ok: boolean; message_he: string }> {
  const support = pushSupport();
  if (support === "needs_install") return { ok: false, message_he: "באייפון, התראות עובדות רק אחרי הוספת האפליקציה למסך הבית: כפתור השיתוף ← הוספה למסך הבית, ואז פותחים משם." };
  if (support === "unsupported") return { ok: false, message_he: "הדפדפן הזה לא תומך בהתראות פוש." };
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return { ok: false, message_he: "ההרשאה להתראות לא ניתנה. אפשר לשנות את זה בהגדרות הטלפון." };
  try {
    const cfg = (await (await fetch("/api/push/config")).json()) as { enabled: boolean; public_key: string | null };
    if (!cfg.enabled || !cfg.public_key) return { ok: false, message_he: "ההתראות עוד לא הוגדרו בשרת." };
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(cfg.public_key) }));
    setBackupEnabled(true);
    await saveSubscription(sub, prefs);
    writeStore<PushClientState>(STORAGE_KEYS.pushPrefs, { subscribed: true, prefs });
    return { ok: true, message_he: "ההתראות הופעלו." };
  } catch (err) {
    return { ok: false, message_he: `ההפעלה נכשלה (${(err as Error).message}). נסו שוב.` };
  }
}

export async function updatePushPrefs(prefs: PushPrefs): Promise<boolean> {
  writeStore<PushClientState>(STORAGE_KEYS.pushPrefs, { ...getPushState(), prefs });
  if (!getPushState().subscribed) return true;
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return false;
    await saveSubscription(sub, prefs);
    return true;
  } catch {
    return false;
  }
}

export async function disablePush(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker.ready;
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    await fetch("/api/push/subscribe", { method: "DELETE", headers: { "x-sync-token": ensureToken() } });
  } catch {
    /* local state is cleared anyway */
  }
  writeStore<PushClientState>(STORAGE_KEYS.pushPrefs, { ...getPushState(), subscribed: false, lost: false, opted_out: true });
}

/**
 * Checks once per app open that the server still has this device's subscription.
 * The server deletes it when the push service reports it gone (404/410); without this check the
 * device would keep showing "on" and also mute its own local alerts, so nothing would arrive.
 */
export async function verifyPushSubscription(): Promise<void> {
  const state = getPushState();
  if (!state.subscribed) return;
  try {
    const res = await fetch("/api/push/subscribe", { headers: { "x-sync-token": ensureToken() }, cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { subscribed?: boolean };
    if (body.subscribed === false) writeStore<PushClientState>(STORAGE_KEYS.pushPrefs, { ...getPushState(), subscribed: false, lost: true });
  } catch {
    /* offline: check again next time */
  }
}

export async function sendTestPush(): Promise<{ ok: boolean; message_he: string }> {
  try {
    const res = await fetch("/api/push/test", { method: "POST", headers: { "x-sync-token": ensureToken() } });
    if (res.status === 429) return { ok: false, message_he: "רגע, כבר נשלחה בדיקה." };
    if (res.status === 404) return { ok: false, message_he: "המכשיר לא רשום להתראות. הפעילו מחדש." };
    return res.ok ? { ok: true, message_he: "נשלחה התראת בדיקה." } : { ok: false, message_he: "השליחה נכשלה." };
  } catch {
    return { ok: false, message_he: "אין חיבור לאינטרנט." };
  }
}
