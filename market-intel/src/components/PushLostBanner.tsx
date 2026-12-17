"use client";

import { useState } from "react";
import { BellOff } from "lucide-react";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { DEFAULT_PUSH_STATE, type PushClientState } from "@/lib/pushClient";
import { enablePhoneAlerts } from "@/lib/alertSetup";

/** Shown when the server no longer has this device's push subscription (found on app open). */
export function PushLostBanner() {
  const [push] = useStoredState<PushClientState>(STORAGE_KEYS.pushPrefs, DEFAULT_PUSH_STATE);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!push.lost || push.subscribed) return null;
  return (
    <div role="alert" className="mt-2 rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3 text-sm">
      <div className="flex items-center gap-2">
        <BellOff className="size-4 shrink-0 text-rose-300" />
        <p className="flex-1">התראות הטלפון הפסיקו לעבוד, אז שום התראה לא תגיע כשהאפליקציה סגורה.</p>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await enablePhoneAlerts();
            setMsg(r.ok ? null : r.message_he);
            setBusy(false);
          }}
          className="min-h-9 shrink-0 rounded-lg bg-accent-strong px-3 text-xs font-medium text-white disabled:opacity-50"
        >
          הפעלה מחדש
        </button>
      </div>
      {msg ? <p className="mt-1 text-xs text-rose-300">{msg}</p> : null}
    </div>
  );
}
