import type { Config, Context } from "@netlify/functions";

/**
 * Every hour: the route acts only at the right Israel local time (morning brief / earnings /
 * journal at 08:xx, weekly review on Friday 17:xx). Hourly + local-time check handles summer/winter time.
 */
export default async (_req: Request, context: Context) => {
  const res = await fetch(`${context.site.url}/api/cron/tick?job=hourly`, {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
  });
  console.log(`[cron-hourly] ${res.status} ${await res.text()}`);
};

export const config: Config = { schedule: "0 * * * *" };
