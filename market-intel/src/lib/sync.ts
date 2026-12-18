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
  /** Set when another device saved a newer backup under the same code; automatic backup pauses until resolved. */
  conflict_at?: string | null;
}

export const DEFAULT_SYNC_STATE: SyncState = { token: null, enabled: false, last_backup_at: null, last_error: null, conflict_at: null };

/* ----------------------------- Restore validation ----------------------------- */

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const hasTicker = (v: unknown) => isPlainObject(v) && typeof v.ticker === "string" && v.ticker.length > 0 && v.ticker.length <= 20;

/**
 * Shape check per backed-up key. Values of the wrong type are skipped (the device keeps its own),
 * and list entries without a ticker are dropped, so a damaged or foreign backup cannot break screens.
 */
const VALIDATORS: Record<string, (v: unknown) => unknown | undefined> = {
  [STORAGE_KEYS.watchlist]: (v) => (Array.isArray(v) ? v.filter(hasTicker) : undefined),
  [STORAGE_KEYS.alertRules]: (v) => (Array.isArray(v) ? v.filter(hasTicker) : undefined),
  [STORAGE_KEYS.journal]: (v) => (Array.isArray(v) ? v.filter(hasTicker) : undefined),
  [STORAGE_KEYS.alertHistory]: (v) => (Array.isArray(v) ? v.filter(isPlainObject) : undefined),
  [STORAGE_KEYS.notes]: (v) => (isPlainObject(v) ? v : undefined),
  [STORAGE_KEYS.portfolio]: (v) => (isPlainObject(v) ? v : undefined),
  [STORAGE_KEYS.taxYear]: (v) => (isPlainObject(v) ? v : undefined),
  [STORAGE_KEYS.tracking]: (v) =>
    isPlainObject(v)
      ? Object.fromEntries(
          Object.entries(v).filter(([, b]) => isPlainObject(b) && typeof b.at === "number" && typeof b.price === "number" && b.price > 0),
        )
      : undefined,
};

export function sanitizeBackupKeys(keys: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!isPlainObject(keys)) return out;
  for (const k of SYNCED_KEYS) {
    if (!(k in keys)) continue;
    const clean = (VALIDATORS[k] ?? ((x: unknown) => x))(keys[k]);
    if (clean !== undefined) out[k] = clean;
  }
  return out;
}

/* ----------------------------- Undo of the last restore ----------------------------- */

const UNDO_KEY = "mi.restore.undo.v1";
const UNDO_MAX_AGE_MS = 7 * 86400_000;

interface UndoSnapshot {
  at: string;
  keys: Record<string, unknown>;
}

export function restoreUndoAvailable(): string | null {
  try {
    const raw = window.localStorage.getItem(UNDO_KEY);
    if (!raw) return null;
    const snap = JSON.parse(raw) as UndoSnapshot;
    return Date.now() - Date.parse(snap.at) < UNDO_MAX_AGE_MS ? snap.at : null;
  } catch {
    return null;
  }
}

/** Puts back the device data from right before the last restore. */
export function undoLastRestore(): { ok: boolean; message_he: string } {
  try {
    const raw = window.localStorage.getItem(UNDO_KEY);
    if (!raw) return { ok: false, message_he: "אין שחזור לבטל." };
    const snap = JSON.parse(raw) as UndoSnapshot;
    for (const k of SYNCED_KEYS) {
      if (k in snap.keys) writeStore(k, snap.keys[k]);
      else window.localStorage.removeItem(k);
    }
    window.localStorage.removeItem(UNDO_KEY);
    return { ok: true, message_he: "השחזור בוטל. הנתונים חזרו למצב שלפניו. כדי לראות אותם בכל המסכים, כדאי לסגור ולפתוח את האפליקציה." };
  } catch {
    return { ok: false, message_he: "הביטול נכשל." };
  }
}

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

export async function backupNow(force = false): Promise<{ ok: boolean; message_he: string }> {
  const token = ensureToken();
  const state = getSyncState();
  if (state.conflict_at && !force) {
    return { ok: false, message_he: "יש גיבוי חדש יותר ממכשיר אחר. בוחרים למטה איזה עותק לשמור." };
  }
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-sync-token": token },
      body: JSON.stringify({ app_version: APP_VERSION, keys: collect(), base_saved_at: state.last_backup_at, force }),
    });
    if (res.status === 429) return { ok: true, message_he: "הגיבוי כבר מתבצע." };
    if (res.status === 409) {
      const body = (await res.json().catch(() => ({}))) as { server_saved_at?: string };
      setSyncState({ conflict_at: body.server_saved_at ?? new Date().toISOString(), last_error: null });
      return { ok: false, message_he: "נמצא גיבוי חדש יותר ממכשיר אחר. בוחרים למטה איזה עותק לשמור." };
    }
    if (!res.ok) throw new Error(String(res.status));
    const body = (await res.json()) as { saved_at: string };
    setSyncState({ last_backup_at: body.saved_at, last_error: null, conflict_at: null });
    return { ok: true, message_he: "הנתונים גובו." };
  } catch (err) {
    setSyncState({ last_error: (err as Error).message });
    return { ok: false, message_he: "הגיבוי נכשל. ננסה שוב בשינוי הבא." };
  }
}

/**
 * Replaces local data with the backup stored under `token`, and adopts that token on this device.
 * The backup is shape-checked first, and the current device data is kept for "undo" for 7 days.
 */
export async function restoreFrom(token: string): Promise<{ ok: boolean; message_he: string }> {
  const t = token.trim();
  if (!isTokenFormat(t)) return { ok: false, message_he: "הקוד לא תקין. הוא צריך להיות באורך 43 תווים." };
  try {
    const res = await fetch("/api/sync", { headers: { "x-sync-token": t }, cache: "no-store" });
    if (res.status === 404) return { ok: false, message_he: "לא נמצא גיבוי עם הקוד הזה." };
    if (!res.ok) throw new Error(String(res.status));
    const backup = (await res.json()) as BackupPayload;
    const clean = sanitizeBackupKeys(backup.keys);
    if (Object.keys(clean).length === 0) return { ok: false, message_he: "הגיבוי ריק או פגום, ולכן לא שוחזר דבר." };
    const snapshot: UndoSnapshot = { at: new Date().toISOString(), keys: collect() };
    window.localStorage.setItem(UNDO_KEY, JSON.stringify(snapshot));
    for (const [k, v] of Object.entries(clean)) writeStore(k, v);
    setSyncState({ token: t, enabled: true, last_backup_at: backup.saved_at, last_error: null, conflict_at: null });
    return { ok: true, message_he: "הנתונים שוחזרו מהגיבוי. אפשר לבטל את השחזור בשבוע הקרוב." };
  } catch {
    return { ok: false, message_he: "השחזור נכשל. בדקו את החיבור לאינטרנט." };
  }
}

/** Conflict: keep this device's data and overwrite the newer server copy. */
export async function resolveConflictKeepLocal(): Promise<{ ok: boolean; message_he: string }> {
  const r = await backupNow(true);
  return r.ok ? { ok: true, message_he: "הגיבוי עודכן לפי הנתונים במכשיר הזה." } : r;
}

/** Conflict: take the newer server copy (from the other device) onto this device. */
export async function resolveConflictUseServer(): Promise<{ ok: boolean; message_he: string }> {
  const { token } = getSyncState();
  if (!token) return { ok: false, message_he: "אין קוד גיבוי במכשיר." };
  return restoreFrom(token);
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
    const st = getSyncState();
    if (!st.enabled || st.conflict_at) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => void backupNow(), delayMs);
  };
  const unsubs = SYNCED_KEYS.map((k) => subscribeStore(k, schedule));
  // Catch up once per launch (e.g. changes made while offline).
  schedule();
  return () => {
    window.clearTimeout(timer);
    unsubs.forEach((u) => u());
  };
}
