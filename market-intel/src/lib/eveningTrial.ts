"use client";

import { STORAGE_KEYS, readStore, writeStore } from "./storage";
import { DEFAULT_PREFS, getPushState, updatePushPrefs } from "./pushClient";

/**
 * Evening-summary trial: once, on a device with phone alerts on, the evening summary is turned on for a week.
 * When the week ends the home screen asks whether to keep it. Nothing is turned off without asking.
 */
export interface EveningTrial {
  started_at?: number;
  until?: number;
  /** The question was answered, or the trial was not needed (already on, or turned off by hand). */
  done?: boolean;
}

export const TRIAL_MS = 7 * 86400_000;

export async function startEveningTrial(): Promise<void> {
  const state = getPushState();
  if (!state.subscribed) return;
  const trial = readStore<EveningTrial>(STORAGE_KEYS.eveningTrial, {});
  if (trial.until || trial.done) return;
  const prefs = { ...DEFAULT_PREFS, ...state.prefs };
  if (prefs.evening) {
    writeStore<EveningTrial>(STORAGE_KEYS.eveningTrial, { done: true });
    return;
  }
  if (await updatePushPrefs({ ...prefs, evening: true })) {
    const now = Date.now();
    writeStore<EveningTrial>(STORAGE_KEYS.eveningTrial, { started_at: now, until: now + TRIAL_MS });
  }
}

export async function endEveningTrial(keep: boolean): Promise<void> {
  if (!keep) await updatePushPrefs({ ...DEFAULT_PREFS, ...getPushState().prefs, evening: false });
  writeStore<EveningTrial>(STORAGE_KEYS.eveningTrial, { ...readStore<EveningTrial>(STORAGE_KEYS.eveningTrial, {}), done: true });
}
