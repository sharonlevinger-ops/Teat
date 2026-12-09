import { NextResponse, type NextRequest } from "next/server";
import { allowShared } from "@/lib/rateLimit";
import { isValidToken, kv, userIdOf, userKeys } from "@/lib/kv";
import { sendPush, type PushRecord } from "@/lib/push";

/** POST /api/push/test → sends a test notification to this device (rate-limited). */
export async function POST(req: NextRequest) {
  const token = req.headers.get("x-sync-token");
  if (!isValidToken(token)) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  const uid = userIdOf(token);
  if (!(await allowShared(`push-test:${uid}`, 10_000))) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const rec = await kv().get<PushRecord>(userKeys.push(uid));
  if (!rec) return NextResponse.json({ error: "not_subscribed" }, { status: 404 });
  const ok = await sendPush(uid, rec, { title: "בדיקת התראות", body: "ההתראות עובדות. ככה ייראו התראות המחיר ותדריך הבוקר.", url: "/settings", tag: "test" });
  return NextResponse.json({ ok }, { status: ok ? 200 : 502 });
}
