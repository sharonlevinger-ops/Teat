"use client";

import { useEffect, useState, type ReactNode } from "react";
import { BellRing, Smartphone } from "lucide-react";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { DEFAULT_PUSH_STATE, pushSupport, updatePushPrefs, type PushClientState } from "@/lib/pushClient";
import { ALERT_DELIVERY_EVENT, enablePhoneAlerts, type DeliveryNote } from "@/lib/alertSetup";

/**
 * One line in the alerts card that says where the alerts will arrive (phone even when closed, or only
 * while the app is open), with a one-tap fix, plus the result of the last save.
 */
export function AlertDeliveryStatus() {
  const [push] = useStoredState<PushClientState>(STORAGE_KEYS.pushPrefs, DEFAULT_PUSH_STATE);
  const [support, setSupport] = useState<ReturnType<typeof pushSupport>>("ok");
  const [note, setNote] = useState<DeliveryNote | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setSupport(pushSupport()), []);
  useEffect(() => {
    const on = (e: Event) => setNote((e as CustomEvent<DeliveryNote>).detail);
    window.addEventListener(ALERT_DELIVERY_EVENT, on);
    return () => window.removeEventListener(ALERT_DELIVERY_EVENT, on);
  }, []);

  const run = async (fn: () => Promise<DeliveryNote | void>) => {
    setBusy(true);
    const r = await fn();
    if (r) setNote(r);
    setBusy(false);
  };

  const btn = "min-h-9 shrink-0 rounded-lg bg-accent-strong px-3 text-xs font-medium text-white disabled:opacity-50";
  let line: ReactNode;
  if (push.subscribed && push.prefs.alerts) {
    line = (
      <p className="flex items-center gap-1.5 text-xs text-emerald-300">
        <BellRing className="size-3.5 shrink-0" /> התראות מחיר יגיעו לטלפון גם כשהאפליקציה סגורה · נבדקות כל 15 דקות
      </p>
    );
  } else if (push.subscribed) {
    line = (
      <div className="flex items-center gap-2">
        <p className="flex-1 text-xs text-amber-200">התראות מחיר לטלפון כבויות, אז ההתראות כאן יופיעו רק כשהאפליקציה פתוחה.</p>
        <button disabled={busy} className={btn} onClick={() => void run(async () => {
          const ok = await updatePushPrefs({ ...push.prefs, alerts: true });
          return ok ? { ok: true, message_he: "התראות מחיר לטלפון הופעלו ✓" } : { ok: false, message_he: "ההפעלה נכשלה. נסו שוב מההגדרות." };
        })}>
          הפעלה
        </button>
      </div>
    );
  } else if (support === "needs_install") {
    line = (
      <p className="text-xs leading-relaxed text-amber-200">
        באייפון, התראות לטלפון עובדות רק מהאפליקציה שבמסך הבית (בספארי: שיתוף ← הוספה למסך הבית). עד אז ההתראות יופיעו רק כשהאפליקציה פתוחה.
      </p>
    );
  } else if (support === "unsupported") {
    line = <p className="text-xs text-muted">המכשיר הזה לא תומך בהתראות לטלפון. ההתראות יופיעו רק כשהאפליקציה פתוחה.</p>;
  } else {
    line = (
      <div className="flex items-center gap-2">
        <p className={`flex flex-1 items-center gap-1.5 text-xs ${push.lost ? "text-rose-300" : "text-amber-200"}`}>
          <Smartphone className="size-3.5 shrink-0" />
          {push.lost ? "התראות הטלפון הפסיקו לעבוד (הטלפון ביטל את הרישום)." : "כרגע ההתראות מופיעות רק כשהאפליקציה פתוחה."}
        </p>
        <button disabled={busy} className={btn} onClick={() => void run(enablePhoneAlerts)}>
          {push.lost ? "הפעלה מחדש" : "התראות לטלפון"}
        </button>
      </div>
    );
  }

  return (
    <div className="mb-3 space-y-1.5 rounded-xl bg-card-2/60 px-3 py-2">
      {line}
      {note ? (
        <p role="status" className={`text-xs ${note.ok ? "text-muted" : "text-rose-300"}`}>
          {note.message_he}
        </p>
      ) : null}
    </div>
  );
}
