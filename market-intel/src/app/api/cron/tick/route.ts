import { NextResponse, type NextRequest } from "next/server";
import { ensureWeeklyCoins } from "@/lib/coinRankLoad";
import { runAlertsJob, runHourly } from "@/lib/cronJobs";

export const maxDuration = 60;

/**
 * GET /api/cron/tick?job=alerts|hourly[&force=morning|earnings|journal|weekly|evening]
 * Called by cron-job.org (alerts every 15 minutes, hourly every hour), or manually from GitHub Actions
 * (.github/workflows/market-intel-cron.yml), with `Authorization: Bearer $CRON_SECRET`.
 * Without CRON_SECRET configured the endpoint is disabled.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const job = req.nextUrl.searchParams.get("job");
  const forceParam = req.nextUrl.searchParams.get("force");
  const force = forceParam === "morning" || forceParam === "earnings" || forceParam === "journal" || forceParam === "weekly" || forceParam === "evening" || forceParam === "event" ? forceParam : undefined;
  try {
    if (job === "alerts") return NextResponse.json(await runAlertsJob());
    if (job === "hourly") {
      const out = await runHourly(force);
      const coins = force ? undefined : await ensureWeeklyCoins().catch((err: Error) => `failed: ${err.message}`);
      return NextResponse.json(coins ? { ...out, coins } : out);
    }
    return NextResponse.json({ error: "unknown job" }, { status: 400 });
  } catch (err) {
    console.error(`[cron] ${job} failed: ${(err as Error).message}`);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
