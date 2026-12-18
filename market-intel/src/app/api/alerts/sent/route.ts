import { NextResponse, type NextRequest } from "next/server";
import type { AlertEvent } from "@/lib/alertRules";
import { isValidToken, kv, userIdOf, userKeys } from "@/lib/kv";

/** GET → alerts the server pushed to this device's sync token (newest first), for the in-app history. */
export async function GET(req: NextRequest) {
  const token = req.headers.get("x-sync-token");
  if (!isValidToken(token)) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  const events = (await kv().get<AlertEvent[]>(userKeys.alertsSent(userIdOf(token)))) ?? [];
  return NextResponse.json({ events: Array.isArray(events) ? events : [] }, { headers: { "Cache-Control": "no-store" } });
}
