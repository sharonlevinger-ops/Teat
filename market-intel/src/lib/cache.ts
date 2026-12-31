import "server-only";
import { kv, sharedKvConfigured } from "./kv";

/**
 * Small in-process TTL cache with in-flight de-duplication and stale-on-error.
 * With `persist`, results are also kept in shared storage (Redis), so a fresh serverless
 * instance reuses them instead of rebuilding (fewer upstream calls, fewer 429s, faster opens).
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
  /** Also keep the value in shared storage (Redis) for other instances. */
  persist?: boolean;
  /**
   * Keep the last good value in shared storage for up to maxStaleMs, outside the refresh epoch,
   * and serve it (status "stale") when the loader fails and this instance has no copy of its own.
   * Survives new serverless instances and manual refresh.
   */
  keepLastGood?: boolean;
  /** A shorter life for this value (for example, a result built while a source was missing). */
  ttlOf?: (value: unknown) => number;
}

/* ----------------------------- Shared (L2) layer ----------------------------- */

const MAX_PERSIST_BYTES = 900_000;
const EPOCH_KEY = "cache-epoch";
const EPOCH_REFRESH_MS = 60_000;
let epochCache: { value: number; at: number } | null = null;

/** Manual refresh bumps the epoch, which retires every persisted entry at once. */
async function currentEpoch(): Promise<number> {
  if (epochCache && Date.now() - epochCache.at < EPOCH_REFRESH_MS) return epochCache.value;
  const v = (await kv().get<number>(EPOCH_KEY).catch(() => null)) ?? 0;
  epochCache = { value: typeof v === "number" ? v : 0, at: Date.now() };
  return epochCache.value;
}

const persistKey = (epoch: number, key: string) => `cache/${epoch}/${key}`;

async function readPersisted<T>(key: string, ttlMs: number): Promise<{ value: T; storedAt: number; ttl?: number } | null> {
  if (!sharedKvConfigured()) return null;
  try {
    const hit = await kv().get<{ value: T; storedAt: number; ttl?: number }>(persistKey(await currentEpoch(), key));
    if (!hit || typeof hit.storedAt !== "number" || hit.storedAt + Math.min(ttlMs, hit.ttl ?? ttlMs) <= Date.now()) return null;
    return hit;
  } catch {
    return null;
  }
}

async function writePersisted(key: string, value: unknown, storedAt: number, ttlMs: number): Promise<void> {
  if (!sharedKvConfigured()) return;
  try {
    const body = { value, storedAt, ttl: ttlMs };
    if (JSON.stringify(body).length > MAX_PERSIST_BYTES) return;
    await kv().set(persistKey(await currentEpoch(), key), body, ttlMs);
  } catch {
    /* the in-process copy still serves this instance */
  }
}

/* ----------------------------- Last good value ----------------------------- */

/** At most one write per key per instance in this window (keeps Redis command counts low). */
const LAST_GOOD_WRITE_MS = 30 * 60_000;
const lastGoodKey = (key: string) => `lastgood/${key}`;
const lgGlobals = globalThis as unknown as { __marketIntelLastGood?: Map<string, number> };
const lastGoodWrittenAt: Map<string, number> = (lgGlobals.__marketIntelLastGood ??= new Map());

async function writeLastGood(key: string, value: unknown, storedAt: number, maxStaleMs: number): Promise<void> {
  if (!sharedKvConfigured()) return;
  if (storedAt - (lastGoodWrittenAt.get(key) ?? 0) < LAST_GOOD_WRITE_MS) return;
  lastGoodWrittenAt.set(key, storedAt);
  try {
    const body = { value, storedAt };
    if (JSON.stringify(body).length > MAX_PERSIST_BYTES) return;
    await kv().set(lastGoodKey(key), body, maxStaleMs);
  } catch {
    lastGoodWrittenAt.delete(key);
  }
}

async function readLastGood<T>(key: string, maxStaleMs: number): Promise<{ value: T; storedAt: number } | null> {
  if (!sharedKvConfigured()) return null;
  try {
    const hit = await kv().get<{ value: T; storedAt: number }>(lastGoodKey(key));
    if (!hit || typeof hit.storedAt !== "number" || Date.now() - hit.storedAt > maxStaleMs) return null;
    return hit;
  } catch {
    return null;
  }
}

/** Retires all persisted entries (manual refresh). In-process entries are cleared by the caller with invalidatePrefix. */
export async function bumpCacheEpoch(): Promise<void> {
  if (!sharedKvConfigured()) return;
  try {
    const n = await kv().incr(EPOCH_KEY, 365 * 24 * 3600_000);
    epochCache = { value: n, at: Date.now() };
  } catch {
    /* other instances keep serving their copies until they expire */
  }
}

/** Removes one key here and in shared storage (e.g. a failed AI attempt that must not be reused). */
export async function invalidateKey(key: string): Promise<void> {
  store.delete(key);
  if (!sharedKvConfigured()) return;
  try {
    await kv().del(persistKey(await currentEpoch(), key));
  } catch {
    /* expires on its own */
  }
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

  if (opts.persist && !opts.force) {
    const shared = await readPersisted<T>(key, ttlMs);
    if (shared) {
      store.set(key, { value: shared.value, storedAt: shared.storedAt, expiresAt: shared.storedAt + Math.min(ttlMs, shared.ttl ?? ttlMs) });
      pruneIfLarge();
      return { value: shared.value, status: "cached", storedAt: shared.storedAt };
    }
  }

  let p = inflight.get(key) as Promise<T> | undefined;
  if (!p) {
    p = loader();
    inflight.set(key, p);
  }
  try {
    const value = await p;
    const storedAt = Date.now();
    const ttl = Math.min(ttlMs, opts.ttlOf?.(value) ?? ttlMs);
    store.set(key, { value, storedAt, expiresAt: storedAt + ttl });
    pruneIfLarge();
    if (opts.persist) await writePersisted(key, value, storedAt, ttl);
    if (opts.keepLastGood) await writeLastGood(key, value, storedAt, opts.maxStaleMs ?? 24 * 3600 * 1000);
    return { value, status: "live", storedAt };
  } catch (err) {
    const maxStale = opts.maxStaleMs ?? 24 * 3600 * 1000;
    if (hit && now - hit.storedAt <= maxStale) {
      return { value: hit.value as T, status: "stale", storedAt: hit.storedAt };
    }
    if (opts.keepLastGood) {
      const lg = await readLastGood<T>(key, maxStale);
      if (lg) {
        // Already expired here, so it is only reused by the stale path above, never served as fresh.
        store.set(key, { value: lg.value, storedAt: lg.storedAt, expiresAt: lg.storedAt + ttlMs });
        pruneIfLarge();
        return { value: lg.value, status: "stale", storedAt: lg.storedAt };
      }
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
