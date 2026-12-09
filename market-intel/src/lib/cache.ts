import "server-only";

/**
 * Small in-process TTL cache with in-flight de-duplication and stale-on-error.
 * Each serverless instance keeps its own copy, which is enough to protect free-tier
 * upstream rate limits from repeated iPhone opens.
 */

interface Entry {
  value: unknown;
  storedAt: number;
  expiresAt: number;
}

interface CacheGlobals {
  __marketIntelCache?: Map<string, Entry>;
  __marketIntelInflight?: Map<string, Promise<unknown>>;
}

const g = globalThis as unknown as CacheGlobals;
const store: Map<string, Entry> = (g.__marketIntelCache ??= new Map());
const inflight: Map<string, Promise<unknown>> = (g.__marketIntelInflight ??= new Map());

export interface CachedResult<T> {
  value: T;
  /** live = just fetched; cached = served fresh from cache; stale = upstream failed, served old copy. */
  status: "live" | "cached" | "stale";
  storedAt: number;
}

export interface CachedOptions {
  /** Ignore a fresh cached value and reload. */
  force?: boolean;
  /** How long an expired value may still be served when the loader fails. */
  maxStaleMs?: number;
}

export async function cached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  opts: CachedOptions = {},
): Promise<CachedResult<T>> {
  const now = Date.now();
  const hit = store.get(key);
  if (!opts.force && hit && hit.expiresAt > now) {
    return { value: hit.value as T, status: "cached", storedAt: hit.storedAt };
  }

  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = loader();
    inflight.set(key, p);
  }
  try {
    const value = await p;
    store.set(key, { value, storedAt: Date.now(), expiresAt: Date.now() + ttlMs });
    pruneIfLarge();
    return { value, status: "live", storedAt: Date.now() };
  } catch (err) {
    const maxStale = opts.maxStaleMs ?? 24 * 3600 * 1000;
    if (hit && now - hit.storedAt <= maxStale) {
      return { value: hit.value as T, status: "stale", storedAt: hit.storedAt };
    }
    throw err;
  } finally {
    inflight.delete(key);
  }
}

export function peekCache<T>(key: string): { value: T; storedAt: number } | null {
  const hit = store.get(key);
  return hit ? { value: hit.value as T, storedAt: hit.storedAt } : null;
}

export function invalidatePrefix(prefix: string): number {
  let n = 0;
  for (const k of store.keys()) {
    if (k.startsWith(prefix)) {
      store.delete(k);
      n++;
    }
  }
  return n;
}

function pruneIfLarge(): void {
  if (store.size <= 500) return;
  const entries = [...store.entries()].sort((a, b) => a[1].storedAt - b[1].storedAt);
  for (const [k] of entries.slice(0, store.size - 400)) store.delete(k);
}

/** Simple fixed-window rate limiter for manual refresh endpoints. */
export function allowAction(key: string, windowMs: number): boolean {
  const k = `ratelimit:${key}`;
  const hit = store.get(k);
  const now = Date.now();
  if (hit && hit.expiresAt > now) return false;
  store.set(k, { value: true, storedAt: now, expiresAt: now + windowMs });
  return true;
}
