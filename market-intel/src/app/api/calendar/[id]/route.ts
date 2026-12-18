import { NextResponse, type NextRequest } from "next/server";
import type { BackupPayload } from "@/types/assetIntel";
import { earningsSymbolsOf } from "@/lib/cronJobs";
import { getEarningsMany } from "@/lib/earnings";
import { earningsIcs } from "@/lib/ics";
import { calendarKey, kv, userKeys } from "@/lib/kv";

export const maxDuration = 60;

/**
 * GET /api/calendar/<id>.ics → read-only earnings calendar for the iPhone Calendar app (subscribed calendar).
 * The id is a random value created in Settings, separate from the sync code: it can only read report dates
 * of the user's stocks, and it can be replaced (revoked) at any time.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id.replace(/\.ics$/, "");
  if (!/^[a-f0-9]{40}$/.test(id)) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const store = kv();
  const uid = await store.get<string>(calendarKey(id)).catch(() => null);
  if (typeof uid !== "string") return NextResponse.json({ error: "not_found" }, { status: 404 });
  const backup = await store.get<BackupPayload>(userKeys.backup(uid)).catch(() => null);
  const items = await getEarningsMany(earningsSymbolsOf(backup).slice(0, 60));
  return new NextResponse(earningsIcs(items), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="earnings.ics"',
      "Cache-Control": "private, max-age=3600",
    },
  });
}
