import { NextResponse, type NextRequest } from "next/server";
import { isValidToken, kv, userIdOf, userKeys } from "@/lib/kv";
import { isValidSubscription, sanitizePrefs, type PushRecord } from "@/lib/push";

/**
 * Push subscription for this device's sync token (header x-sync-token).
 *   POST   { subscription, prefs } → create / update
 *   GET    → { subscribed, alerts } (lets the device notice that the push service dropped it)
 *   DELETE → unsubscribe
 */
export async function GET(req: NextRequest) {
  const token = req.headers.get("x-sync-token");
  if (!isValidToken(token)) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  const rec = await kv().get<PushRecord>(userKeys.push(userIdOf(token)));
  return NextResponse.json({ subscribed: !!rec, alerts: !!rec?.prefs?.alerts }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const token = req.headers.get("x-sync-token");
  if (!isValidToken(token)) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { subscription?: unknown; prefs?: unknown } | null;
  if (!body || !isValidSubscription(body.subscription)) return NextResponse.json({ error: "invalid_subscription" }, { status: 400 });
  const uid = userIdOf(token);
  const prev = await kv().get<PushRecord>(userKeys.push(uid));
  const now = new Date().toISOString();
  const rec: PushRecord = {
    subscription: body.subscription,
    prefs: sanitizePrefs(body.prefs),
    created_at: prev?.created_at ?? now,
    updated_at: now,
    sent: prev?.sent ?? {},
  };
  await kv().set(userKeys.push(uid), rec);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const token = req.headers.get("x-sync-token");
  if (!isValidToken(token)) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  await kv().del(userKeys.push(userIdOf(token)));
  return NextResponse.json({ ok: true });
}
