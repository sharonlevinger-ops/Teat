"use client";

import { backupNow, ensureToken, getSyncState } from "./sync";
import { enablePush, getPushState, pushSupport } from "./pushClient";
import { mergeServerAlerts, requestNotificationPermission, type AlertEvent, type AlertKind } from "./thresholdAlerts";

/**
 * What happens right after a new alert rule is saved, so that it actually reaches the phone:
 *  - phone alerts already on  → upload the rules to the server now (not after the 8s auto-backup);
 *  - phone alerts off         → turn them on in the same tap (iOS asks for permission), then upload;
 *  - user turned them off on purpose, or the device cannot do push → local alerts only (app open).
 * Must be called from the tap handler: iOS shows the permission prompt only for a user gesture.
 */

export const ALERT_DELIVERY_EVENT = "mi-alert-delivery";

export interface DeliveryNote {
  ok: boolean;
  message_he: string;
}

export function announceDelivery(note: DeliveryNote): DeliveryNote {
  window.dispatchEvent(new CustomEvent<DeliveryNote>(ALERT_DELIVERY_EVENT, { detail: note }));
  return note;
}

async function uploadRules(okText: string): Promise<DeliveryNote> {
  const b = await backupNow();
  return b.ok ? { ok: true, message_he: okText } : { ok: false, message_he: `ההתראה נשמרה במכשיר, אבל לא בשרת: ${b.message_he}` };
}

export async function deliverNewRule(kind: AlertKind): Promise<DeliveryNote> {
  const st = getPushState();
  const support = pushSupport();
  // News alerts are checked on the device only (the server checks price rules), so push does not help them.
  if (kind === "news") {
    if (support !== "needs_install") await requestNotificationPermission();
    return announceDelivery({ ok: true, message_he: "ההתראה נשמרה. התראות חדשות מופיעות רק כשהאפליקציה פתוחה." });
  }
  if (st.subscribed) {
    return announceDelivery(
      await uploadRules(st.prefs.alerts ? "ההתראה נשמרה בשרת ✓ ותגיע לטלפון." : "ההתראה נשמרה. התראות מחיר לטלפון כבויות כרגע (למעלה אפשר להפעיל)."),
    );
  }
  if (support === "ok" && !st.opted_out) {
    const r = await enablePush();
    if (!r.ok) return announceDelivery({ ok: false, message_he: `ההתראה נשמרה, אבל תופיע רק כשהאפליקציה פתוחה. ${r.message_he}` });
    return announceDelivery(await uploadRules("התראות לטלפון הופעלו, וההתראה נשמרה בשרת ✓"));
  }
  if (support !== "needs_install") await requestNotificationPermission();
  return announceDelivery({ ok: true, message_he: "ההתראה נשמרה. היא תופיע רק כשהאפליקציה פתוחה." });
}

/** The "turn on phone alerts" button in the alerts card: enable push, then upload the rules. */
export async function enablePhoneAlerts(): Promise<DeliveryNote> {
  const r = await enablePush();
  if (!r.ok) return announceDelivery({ ok: false, message_he: r.message_he });
  return announceDelivery(await uploadRules("התראות לטלפון הופעלו, וההתראות שלך נשמרו בשרת ✓"));
}

/** Pulls the alerts the server pushed while the app was closed into the local history (on open / resume). */
export async function syncServerAlerts(): Promise<void> {
  if (!getPushState().subscribed && !getSyncState().token) return;
  try {
    const res = await fetch("/api/alerts/sent", { headers: { "x-sync-token": ensureToken() }, cache: "no-store" });
    if (!res.ok) return;
    const body = (await res.json()) as { events?: AlertEvent[] };
    if (Array.isArray(body.events)) mergeServerAlerts(body.events);
  } catch {
    /* offline: next time */
  }
}
