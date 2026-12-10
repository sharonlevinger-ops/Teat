import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_WATCHLIST } from "@/lib/assets";
import { buildAssetIntel } from "@/lib/buildIntel";
import { bumpCacheEpoch, invalidatePrefix } from "@/lib/cache";
import { allowShared } from "@/lib/rateLimit";
import { getMorningPulse } from "@/lib/pulse";
import { REFRESH_HOURS, REFRESH_TZ, currentSlotId } from "@/lib/schedule";
import { zonedParts } from "@/lib/timeZones";

export const maxDuration = 300;

/**
 * Scheduled refresh (Vercel Cron at 08:00 / 17:00 Asia/Jerusalem, see vercel.json) and manual
 * "רענן נתונים עכשיו". GET requires `Authorization: Bearer $CRON_SECRET` when CRON_SECRET is set.
 * POST is the manual button: rate-limited to once per 2 minutes, no secret needed.
 */
async function refreshAll(): Promise<{ ok: number; failed: string[] }> {
  await bumpCacheEpoch();
  invalidatePrefix("yt:all");
  invalidatePrefix("news2:");
  invalidatePrefix("ytbrief:");
  invalidatePrefix("intel:");
  invalidatePrefix("pulse3:");
  const failed: string[] = [];
  let ok = 0;
  // Sequential in small batches to stay polite with free upstreams.
  const queue = [...DEFAULT_WATCHLIST];
  while (queue.length) {
    const batch = queue.splice(0, 4);
    const results = await Promise.allSettled(batch.map((e) => buildAssetIntel(e.ticker, e.asset_type)));
    results.forEach((r, i) => (r.status === "fulfilled" ? ok++ : failed.push(batch[i].ticker)));
  }
  await getMorningPulse(true).catch(() => failed.push("morning-pulse"));
  return { ok, failed };
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  // Two UTC cron entries per slot cover Israel's summer/winter time; run only at 08:xx / 17:xx local.
  const hour = zonedParts(new Date(), REFRESH_TZ).hour;
  if (!(REFRESH_HOURS as readonly number[]).includes(hour) && req.nextUrl.searchParams.get("now") !== "1") {
    return NextResponse.json({ skipped: true, local_hour: hour });
  }
  const result = await refreshAll();
  return NextResponse.json({ slot: currentSlotId(), ...result });
}

export async function POST() {
  if (!(await allowShared("manual-refresh", 120_000))) {
    return NextResponse.json({ error: "rate_limited", message_he: "רוענן ממש עכשיו. אפשר לרענן שוב בעוד כמה דקות." }, { status: 429 });
  }
  await bumpCacheEpoch();
  invalidatePrefix("news2:");
  invalidatePrefix("ytbrief:");
  invalidatePrefix("intel:");
  invalidatePrefix("pulse3:");
  invalidatePrefix("yt:all");
  return NextResponse.json({ ok: true, refreshed_at: new Date().toISOString() });
}
