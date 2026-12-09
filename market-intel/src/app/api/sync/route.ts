import { NextResponse, type NextRequest } from "next/server";
import type { BackupPayload } from "@/types/assetIntel";
import { allowAction } from "@/lib/cache";
import { isValidToken, kv, userIdOf, userKeys } from "@/lib/kv";

/**
 * Backup / restore of the device's local data (Netlify Blobs).
 * The sync token travels only in the `x-sync-token` header, never in the URL.
 *   GET    → latest backup for this token (404 if none)
 *   POST   → { app_version, keys } replaces the backup
 *   DELETE → removes everything stored for this token (backup, push subscription, alert state)
 */

const MAX_BYTES = 512 * 1024;

function tokenFrom(req: NextRequest): string | null {
  const t = req.headers.get("x-sync-token");
  return isValidToken(t) ? t : null;
}

const unauthorized = () => NextResponse.json({ error: "invalid_token" }, { status: 401 });

export async function GET(req: NextRequest) {
  const token = tokenFrom(req);
  if (!token) return unauthorized();
  const backup = await kv().get<BackupPayload>(userKeys.backup(userIdOf(token)));
  if (!backup) return NextResponse.json({ error: "not_found" }, { status: 404 });
  return NextResponse.json(backup, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const token = tokenFrom(req);
  if (!token) return unauthorized();
  const uid = userIdOf(token);
  if (!allowAction(`sync:${uid}`, 3000)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const raw = await req.text();
  if (raw.length > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  let body: { app_version?: unknown; keys?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }
  if (!body.keys || typeof body.keys !== "object" || Array.isArray(body.keys)) {
    return NextResponse.json({ error: "missing_keys" }, { status: 400 });
  }
  const keys: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body.keys as Record<string, unknown>)) {
    if (/^mi\.[a-z0-9.]{1,60}$/.test(k)) keys[k] = v;
  }
  const payload: BackupPayload = {
    app_version: typeof body.app_version === "string" ? body.app_version.slice(0, 20) : "unknown",
    keys,
    saved_at: new Date().toISOString(),
  };
  await kv().set(userKeys.backup(uid), payload);
  return NextResponse.json({ ok: true, saved_at: payload.saved_at });
}

export async function DELETE(req: NextRequest) {
  const token = tokenFrom(req);
  if (!token) return unauthorized();
  const uid = userIdOf(token);
  const store = kv();
  await Promise.all([store.del(userKeys.backup(uid)), store.del(userKeys.push(uid)), store.del(userKeys.alertState(uid))]);
  return NextResponse.json({ ok: true });
}
