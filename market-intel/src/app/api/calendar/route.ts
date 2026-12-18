import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { calendarKey, isValidToken, kv, userIdOf, userKeys } from "@/lib/kv";

/**
 * POST   (x-sync-token) → { id } of this user's earnings calendar link, created on first use.
 * DELETE (x-sync-token) → revokes the link; the next POST creates a new one.
 * The calendar lists the stocks in the backup, so backup must be on.
 */

function uidFrom(req: NextRequest): string | null {
  const t = req.headers.get("x-sync-token");
  return isValidToken(t) ? userIdOf(t) : null;
}

export async function POST(req: NextRequest) {
  const uid = uidFrom(req);
  if (!uid) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  const store = kv();
  try {
    if (!(await store.get(userKeys.backup(uid)))) return NextResponse.json({ error: "no_backup" }, { status: 409 });
    const existing = await store.get<string>(userKeys.calendar(uid));
    if (typeof existing === "string" && (await store.get(calendarKey(existing))) === uid) return NextResponse.json({ id: existing });
    const id = randomBytes(20).toString("hex");
    await store.set(calendarKey(id), uid);
    await store.set(userKeys.calendar(uid), id);
    return NextResponse.json({ id });
  } catch {
    return NextResponse.json({ error: "storage_unavailable" }, { status: 503 });
  }
}

export async function DELETE(req: NextRequest) {
  const uid = uidFrom(req);
  if (!uid) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  const store = kv();
  try {
    const id = await store.get<string>(userKeys.calendar(uid));
    if (typeof id === "string") await store.del(calendarKey(id));
    await store.del(userKeys.calendar(uid));
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "storage_unavailable" }, { status: 503 });
  }
}
