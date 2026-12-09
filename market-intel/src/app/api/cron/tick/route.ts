import { NextResponse, type NextRequest } from "next/server";
import { runAlerts, runHourly } from "@/lib/cronJobs";

export const maxDuration = 60;

/**
 * GET /api/cron/tick?job=alerts|hourly[&force=morning|earnings|journal|weekly]
 * Called by GitHub Actions (.github/workflows/market-intel-cron.yml) or Netlify Scheduled Functions with `Authorization: Bearer $CRON_SECRET`.
 * Without CRON_SECRET configured the endpoint is disabled.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const job = req.nextUrl.searchParams.get("job");
  const forceParam = req.nextUrl.searchParams.get("force");
  const force = forceParam === "morning" || forceParam === "earnings" || forceParam === "journal" || forceParam === "weekly" ? forceParam : undefined;
  try {
    if (job === "alerts") return NextResponse.json(await runAlerts());
    if (job === "hourly") return NextResponse.json(await runHourly(force));
    return NextResponse.json({ error: "unknown job" }, { status: 400 });
  } catch (err) {
    console.error(`[cron] ${job} failed: ${(err as Error).message}`);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
