"use client";

import { useState } from "react";
import { Moon } from "lucide-react";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { DEFAULT_PREFS, DEFAULT_PUSH_STATE, type PushClientState } from "@/lib/pushClient";
import { endEveningTrial, type EveningTrial } from "@/lib/eveningTrial";

/** After the evening-summary trial week: asks whether to keep it. */
export function EveningTrialBanner() {
  const [trial] = useStoredState<EveningTrial>(STORAGE_KEYS.eveningTrial, {});
  const [push] = useStoredState<PushClientState>(STORAGE_KEYS.pushPrefs, DEFAULT_PUSH_STATE);
  const [busy, setBusy] = useState(false);
  const on = { ...DEFAULT_PREFS, ...push.prefs }.evening;
  if (!trial.until || trial.done || Date.now() < trial.until || !push.subscribed || !on) return null;
  const answer = async (keep: boolean) => {
    setBusy(true);
    await endEveningTrial(keep);
    setBusy(false);
  };
  return (
    <div className="mt-2 rounded-2xl border border-accent/40 bg-accent/10 p-3 text-sm">
      <div className="flex items-start gap-2">
        <Moon className="mt-0.5 size-4 shrink-0 text-accent" />
        <p className="flex-1">שבוע הניסיון של סיכום הערב נגמר. להמשיך לקבל אותו?</p>
      </div>
      <div className="mt-2 flex gap-2">
        <button disabled={busy} onClick={() => answer(true)} className="min-h-9 flex-1 rounded-lg bg-accent-strong px-3 text-xs font-medium text-white disabled:opacity-50">
          להשאיר
        </button>
        <button disabled={busy} onClick={() => answer(false)} className="min-h-9 flex-1 rounded-lg bg-card-2 px-3 text-xs font-medium disabled:opacity-50">
          לכבות
        </button>
      </div>
      <p className="mt-1.5 text-xs text-muted">אפשר לשנות בכל זמן בהגדרות › התראות לטלפון.</p>
    </div>
  );
}
