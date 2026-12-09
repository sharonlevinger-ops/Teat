"use client";

import type { BackupPayload } from "@/types/assetIntel";
import { STORAGE_KEYS, SYNCED_KEYS, readStore, subscribeStore, writeStore } from "./storage";
import { APP_VERSION } from "./version";

/**
 * Device ↔ server backup. Local storage stays the source of truth; the server copy is a backup
 * (and the input for server-side push alerts). Identity = a random sync token kept on the device.
 */

export interface SyncState {
  token: string | null;
  enabled: boolean;
  last_backup_at: string | null;
  last_error: string | null;
}

export const DEFAULT_SYNC_STATE: SyncState = { token: null, enabled: false, last_backup_at: null, last_error: null };

export function getSyncState(): SyncState {
  return readStore<SyncState>(STORAGE_KEYS.sync, DEFAULT_SYNC_STATE);
}

function setSyncState(patch: Partial<SyncState>): SyncState {
  const next = { ...getSyncState(), ...patch };
  writeStore(STORAGE_KEYS.sync, next);
  return next;
}

function randomToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const isTokenFormat = (t: string): boolean => /^[A-Za-z0-9_-]{43}$/.test(t.trim());

/** Returns the device's sync token, creating one on first use. */
export function ensureToken(): string {
  const s = getSyncState();
  if (s.token) return s.token;
  return setSyncState({ token: randomToken() }).token!;
}

function collect(): Record<string, unknown> {
  const keys: Record<string, unknown> = {};
  for (const k of SYNCED_KEYS) {
    // Read localStorage directly: readStore() would cache a placeholder for keys never written.
    const raw = window.localStorage.getItem(k);
    if (raw === null) continue;
    try {
      keys[k] = JSON.parse(raw) as unknown;
    } catch {
      /* skip corrupted key */
    }
  }
  return keys;
}

export async function backupNow(): Promise<{ ok: boolean; message_he: string }> {
  const token = ensureToken();
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-sync-token": token },
      body: JSON.stringify({ app_version: APP_VERSION, keys: collect() }),
    });
    if (res.status === 429) return { ok: true, message_he: "הגיבוי כבר מתבצע." };
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { saved_at: string };
    setSyncState({ last_backup_at: body.saved_at, last_error: null });
    return { ok: true, message_he: "הנתונים גובו." };
  } catch (err) {
    setSyncState({ last_error: (err as Error).message });
    return { ok: false, message_he: "הגיבוי נכשל. ננסה שוב בשינוי הבא." };
  }
}

/** Replaces local data with the backup stored under `token`, and adopts that token on this device. */
export async function restoreFrom(token: string): Promise<{ ok: boolean; message_he: string }> {
  const t = token.trim();
  if (!isTokenFormat(t)) return { ok: false, message_he: "הקוד לא תקין. הוא צריך להיות באורך 43 תווים." };
  try {
    const res = await fetch("/api/sync", { headers: { "x-sync-token": t }, cache: "no-store" });
    if (res.status === 404) return { ok: false, message_he: "לא נמצא גיבוי עם הקוד הזה." };
    if (!res.ok) throw new Error(String(res.status));
    const backup = (await res.json()) as BackupPayload;
    for (const k of SYNCED_KEYS) if (k in backup.keys) writeStore(k, backup.keys[k]);
    setSyncState({ token: t, enabled: true, last_backup_at: backup.saved_at, last_error: null });
    return { ok: true, message_he: "הנתונים שוחזרו מהגיבוי." };
  } catch {
    return { ok: false, message_he: "השחזור נכשל. בדקו את החיבור לאינטרנט." };
  }
}

export async function deleteServerData(): Promise<boolean> {
  const { token } = getSyncState();
  if (!token) return true;
  try {
    const res = await fetch("/api/sync", { method: "DELETE", headers: { "x-sync-token": token } });
    if (!res.ok) return false;
    setSyncState({ enabled: false, last_backup_at: null });
    return true;
  } catch {
    return false;
  }
}

export function setBackupEnabled(enabled: boolean): void {
  if (enabled) ensureToken();
  setSyncState({ enabled });
  if (enabled) void backupNow();
}

/** Starts debounced automatic backup on every change to a synced key. Returns a stop function. */
export function startAutoBackup(delayMs = 8000): () => void {
  let timer: number | undefined;
  const schedule = () => {
    if (!getSyncState().enabled) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void backupNow(), delayMs);
  };
  const unsubs = SYNCED_KEYS.map((k) => subscribeStore(k, schedule));
  // Catch up once per launch (e.g. changes made while offline).
  if (getSyncState().enabled) schedule();
  return () => {
    window.clearTimeout(timer);
    unsubs.forEach((u) => u());
  };
}
