import { NextResponse, type NextRequest } from "next/server";
import type { BackupPayload } from "@/types/assetIntel";
import { allowShared } from "@/lib/rateLimit";
import { calendarKey, isValidToken, kv, userIdOf, userKeys } from "@/lib/kv";
import { SYNCED_KEYS } from "@/lib/storageKeys";

/**
 * Backup / restore of the device's local data (shared storage: Upstash Redis or Netlify Blobs).
 * The sync token travels only in the `x-sync-token` header, never in the URL.
 *   GET    → latest backup for this token (404 if none)
 *   POST   → { app_version, keys, base_saved_at, force } replaces the backup. If the stored backup is newer
 *            than the one this device last saw (another device saved meanwhile), answers 409 unless force.
 *   DELETE → removes everything stored for this token (backup, push subscription, alert state, calendar link)
 */

const MAX_BYTES = 512 * 1024;

function tokenFrom(req: NextRequest): string | null {
  const t = req.headers.get("x-sync-token");
  return isValidToken(t) ? t : null;
}

const storageDown = () =>
  NextResponse.json(
    {
      error: "storage_unavailable",
      message_he: "שרת הגיבוי לא זמין כרגע. ננסה שוב בהמשך.",
    },
    { status: 503 },
  );

const unauthorized = () => NextResponse.json({ error: "invalid_token" }, { status: 401 });

export async function GET(req: NextRequest) {
  const token = tokenFrom(req);
  if (!token) return unauthorized();
  let backup: BackupPayload | null;
  try {
    backup = await kv().get<BackupPayload>(userKeys.backup(userIdOf(token)));
  } catch {
    return storageDown();
  }
  if (!backup) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(backup, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: NextRequest) {
  const token = tokenFrom(req);
  if (!token) return unauthorized();
  const uid = userIdOf(token);
  if (!(await allowShared(`sync:${uid}`, 3000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let body: {
    app_version?: unknown;
    keys?: unknown;
    base_saved_at?: unknown;
    force?: unknown;
  };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  if (!body.keys || typeof body.keys !== "object" || Array.isArray(body.keys)) {
    return NextResponse.json({ error: "missing_keys" }, { status: 400 });
  }
  const keys: Record<string, unknown> = {};
  // Only the keys the app backs up are stored; anything else a client sends is dropped.
  for (const [k, v] of Object.entries(body.keys as Record<string, unknown>)) {
    if (SYNCED_KEYS.includes(k)) keys[k] = v;
  }
  const store = kv();
  try {
    if (body.force !== true) {
      const current = await store.get<BackupPayload>(userKeys.backup(uid));
      const base = typeof body.base_saved_at === "string" ? body.base_saved_at : null;
      if (current && current.saved_at !== base) {
        return NextResponse.json({ error: "conflict", server_saved_at: current.saved_at }, { status: 409 });
      }
    }
    const payload: BackupPayload = {
      app_version: typeof body.app_version === "string" ? body.app_version.slice(0, 20) : "unknown",
      keys,
      saved_at: new Date().toISOString(),
    };
    await store.set(userKeys.backup(uid), payload);
    return NextResponse.json({ ok: true, saved_at: payload.saved_at });
  } catch {
    return storageDown();
  }
}

export async function DELETE(req: NextRequest) {
  const token = tokenFrom(req);
  if (!token) return unauthorized();
  const uid = userIdOf(token);
  const store = kv();
  try {
    const calId = await store.get<string>(userKeys.calendar(uid));
    await Promise.all([
      store.del(userKeys.backup(uid)),
      store.del(userKeys.push(uid)),
      store.del(userKeys.alertState(uid)),
      store.del(userKeys.alertsSent(uid)),
      store.del(userKeys.autoAlerts(uid)),
      store.del(userKeys.levels(uid)),
      store.del(userKeys.calendar(uid)),
      ...(typeof calId === "string" ? [store.del(calendarKey(calId))] : []),
    ]);
  } catch {
    return storageDown();
  }
  return NextResponse.json({ ok: true });
}
