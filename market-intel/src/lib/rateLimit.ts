import "server-only";
import { allowAction } from "./cache";
import { kv, sharedKvConfigured } from "./kv";

/**
 * Rate limit shared by all server instances.
 * The in-process check answers repeat calls on the same instance without a storage round trip;
 * the shared claim (Redis SET NX PX) makes the window hold across instances.
 * If shared storage fails, the in-process check alone decides, so a storage outage does not block the app.
 */
export async function allowShared(key: string, windowMs: number): Promise<boolean> {
  if (!allowAction(key, windowMs)) return false;
  if (!sharedKvConfigured()) return true;
  try {
    return await kv().claim(`ratelimit/${key}`, windowMs);
  } catch {
    return true;
  }
}
