import type { Config, Context } from "@netlify/functions";

/** Every 5 minutes: evaluate price alerts server-side and send push notifications. */
export default async (_req: Request, context: Context) => {
  const res = await fetch(`${context.site.url}/api/cron/tick?job=alerts`, {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ""}` },
  });
  console.log(`[cron-alerts] ${res.status} ${await res.text()}`);
};

export const config: Config = { schedule: "*/5 * * * *" };
