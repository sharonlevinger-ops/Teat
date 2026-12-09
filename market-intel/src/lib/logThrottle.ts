/**
 * Logs a recurring, expected upstream failure (e.g. Yahoo 429, CoinGecko 429) at most once per window
 * per key and instance, so real errors stay visible in the logs.
 */
const lastLogged = new Map<string, number>();

export function logThrottled(key: string, message: string, windowMs = 10 * 60_000): void {
  const now = Date.now();
  const last = lastLogged.get(key) ?? 0;
  if (now - last < windowMs) return;
  lastLogged.set(key, now);
  if (lastLogged.size > 500) lastLogged.clear();
  console.error(message);
}
