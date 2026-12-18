import "server-only";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getStore, type Store } from "@netlify/blobs";

/**
 * Tiny JSON key-value layer.
 * With Upstash Redis env vars (Vercel → Storage → Upstash): Upstash REST API.
 * On Netlify: Netlify Blobs (store "market-intel", strong consistency).
 * Locally (no Blobs environment): JSON files under .data/kv, so dev and tests work without Netlify.
 */

export interface KV {
  get<T>(key: string): Promise<T | null>;
  /** ttlMs: the value expires after this long (native in Redis, emulated elsewhere). */
  set(key: string, value: unknown, ttlMs?: number): Promise<void>;
  del(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
  /** Increments a counter and returns the new value; the counter expires ttlMs after it is created. */
  incr(key: string, ttlMs: number): Promise<number>;
  /** Claims a key for ttlMs. True only for the first caller in that window (rate limiting). */
  claim(key: string, ttlMs: number): Promise<boolean>;
}

/** Basic store; TTL, counters and claims are layered on top by withTtl() for stores without them. */
interface BaseKV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
}

interface Expiring {
  __exp: number;
  v: unknown;
}
const isExpiring = (x: unknown): x is Expiring => !!x && typeof x === "object" && "__exp" in x && "v" in x;

/**
 * TTL emulation for Blobs / local files: values with a TTL are stored as { __exp, v }.
 * Counters and claims are read-then-write here (not atomic); only Redis gives atomic ones.
 */
function withTtl(base: BaseKV): KV {
  const get = async <T,>(key: string): Promise<T | null> => {
    const raw = await base.get<unknown>(key);
    if (isExpiring(raw)) return raw.__exp > Date.now() ? (raw.v as T) : null;
    return (raw as T | null) ?? null;
  };
  return {
    get,
    async set(key, value, ttlMs) {
      await base.set(key, ttlMs ? { __exp: Date.now() + ttlMs, v: value } : value);
    },
    del: base.del,
    list: base.list,
    async incr(key, ttlMs) {
      const raw = await base.get<unknown>(key);
      const live = isExpiring(raw) && raw.__exp > Date.now() ? raw : null;
      const next = (typeof live?.v === "number" ? live.v : 0) + 1;
      await base.set(key, { __exp: live?.__exp ?? Date.now() + ttlMs, v: next });
      return next;
    },
    async claim(key, ttlMs) {
      if ((await get(key)) !== null) return false;
      await base.set(key, { __exp: Date.now() + ttlMs, v: 1 });
      return true;
    },
  };
}

const STORE_NAME = "market-intel";
const KV_TIMEOUT_MS = 4000;
/** After a storage timeout, fail fast for this long instead of waiting again on every call. */
const KV_COOLDOWN_MS = 60_000;
let kvDownUntil = 0;

/** Rejects instead of hanging when a storage call does not answer in time, so no route waits on storage. */
async function withTimeout<T>(op: string, key: string, start: () => Promise<T>): Promise<T> {
  if (Date.now() < kvDownUntil) throw new Error("kv unavailable (cooling down after a timeout)");
  const work = start();
  work.catch(() => {}); // a late rejection after the timeout must not become an unhandled rejection
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      kvDownUntil = Date.now() + KV_COOLDOWN_MS;
      reject(new Error(`kv ${op} timed out after ${KV_TIMEOUT_MS}ms`));
    }, KV_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, timeout]);
  } catch (err) {
    console.error(`[kv] ${op} ${key} failed: ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function blobsKV(store: Store): BaseKV {
  return {
    async get<T>(key: string) {
      return ((await withTimeout("get", key, () => store.get(key, { type: "json" }))) as T | null) ?? null;
    },
    async set(key, value) {
      await withTimeout("set", key, () => store.setJSON(key, value));
    },
    async del(key) {
      await withTimeout("del", key, () => store.delete(key));
    },
    async list(prefix) {
      const { blobs } = await withTimeout("list", prefix, () => store.list({ prefix }));
      return blobs.map((b) => b.key);
    },
  };
}

function fileKV(): BaseKV {
  const root = path.join(process.cwd(), ".data", "kv");
  const fileOf = (key: string) => path.join(root, `${encodeURIComponent(key)}.json`);
  return {
    async get<T>(key: string) {
      try {
        return JSON.parse(await fs.readFile(fileOf(key), "utf8")) as T;
      } catch {
        return null;
      }
    },
    async set(key, value) {
      await fs.mkdir(root, { recursive: true });
      await fs.writeFile(fileOf(key), JSON.stringify(value));
    },
    async del(key) {
      await fs.rm(fileOf(key), { force: true });
    },
    async list(prefix) {
      try {
        const names = await fs.readdir(root);
        return names
          .filter((n) => n.endsWith(".json"))
          .map((n) => decodeURIComponent(n.slice(0, -5)))
          .filter((k) => k.startsWith(prefix));
      } catch {
        return [];
      }
    },
  };
}

/** Logs Blobs HTTP failures (path and status only; the token travels in a header and is never logged). */
const loggingFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (!res.ok && res.status !== 404) {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    console.error(`[kv] blobs HTTP ${res.status} ${init?.method ?? "GET"} ${url.host}${url.pathname}`);
  }
  return res;
};

/* ----------------------------- Upstash Redis (REST) ----------------------------- */

/** The Vercel integration sets KV_REST_API_*; a direct Upstash setup uses UPSTASH_REDIS_REST_*. */
function upstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url: url.replace(/\/+$/, ""), token } : null;
}

const REDIS_PREFIX = `${STORE_NAME}:`;

function upstashKV(cfg: { url: string; token: string }): KV {
  async function command<T>(args: Array<string | number>): Promise<T> {
    const res = await fetch(cfg.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as { result?: T; error?: string } | null;
    if (!res.ok || !body || body.error) throw new Error(`upstash HTTP ${res.status}${body?.error ? `: ${body.error}` : ""}`);
    return body.result as T;
  }
  return {
    async get<T>(key: string) {
      const raw = await withTimeout("get", key, () => command<string | null>(["GET", REDIS_PREFIX + key]));
      return raw === null ? null : (JSON.parse(raw) as T);
    },
    async set(key, value, ttlMs) {
      const args: Array<string | number> = ["SET", REDIS_PREFIX + key, JSON.stringify(value)];
      if (ttlMs) args.push("PX", Math.max(1, Math.round(ttlMs)));
      await withTimeout("set", key, () => command(args));
    },
    async incr(key, ttlMs) {
      return withTimeout("incr", key, async () => {
        const n = await command<number>(["INCR", REDIS_PREFIX + key]);
        // The first increment creates the counter: give it its lifetime.
        if (n === 1) await command(["PEXPIRE", REDIS_PREFIX + key, Math.max(1, Math.round(ttlMs))]);
        return n;
      });
    },
    async claim(key, ttlMs) {
      const r = await withTimeout("claim", key, () =>
        command<string | null>(["SET", REDIS_PREFIX + key, "1", "NX", "PX", Math.max(1, Math.round(ttlMs))]),
      );
      return r === "OK";
    },
    async del(key) {
      await withTimeout("del", key, () => command(["DEL", REDIS_PREFIX + key]));
    },
    async list(prefix) {
      return withTimeout("list", prefix, async () => {
        const keys: string[] = [];
        let cursor = "0";
        do {
          const [next, batch] = await command<[string, string[]]>(["SCAN", cursor, "MATCH", `${REDIS_PREFIX}${prefix}*`, "COUNT", 200]);
          keys.push(...batch.map((k) => k.slice(REDIS_PREFIX.length)));
          cursor = next;
        } while (cursor !== "0");
        return [...new Set(keys)];
      });
    },
  };
}

let useFileKV = false;

/**
 * A fresh Blobs client per call: on Netlify the Blobs credentials are provided per invocation,
 * so a client cached from an earlier invocation can carry an expired token.
 */
/** True when a shared store (Redis or Netlify Blobs) is configured, i.e. state is shared across server instances. */
export function sharedKvConfigured(): boolean {
  return !!upstashConfig() || !!(process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT);
}

export function kv(): KV {
  const upstash = upstashConfig();
  if (upstash) return upstashKV(upstash);
  if (useFileKV) return withTtl(fileKV());
  try {
    return withTtl(blobsKV(getStore({ name: STORE_NAME, consistency: "strong", fetch: loggingFetch })));
  } catch (err) {
    // MissingBlobsEnvironmentError outside Netlify.
    if (process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT) {
      console.error(`[kv] Netlify Blobs unavailable: ${err instanceof Error ? err.message : String(err)}`);
      return withTtl(fileKV());
    }
    useFileKV = true;
    return withTtl(fileKV());
  }
}

/* ----------------------------- Sync identity ----------------------------- */

/** A sync token is 32 random bytes (base64url, 43 chars) generated on the device. */
export function isValidToken(token: unknown): token is string {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

/** Server-side id derived from the token, so storage keys never reveal the token itself. */
export function userIdOf(token: string): string {
  return createHash("sha256").update(`mi-sync:${token}`).digest("hex").slice(0, 32);
}

export const userKeys = {
  backup: (uid: string) => `users/${uid}/backup`,
  push: (uid: string) => `users/${uid}/push`,
  alertState: (uid: string) => `users/${uid}/alert-state`,
  /** Alerts the server sent while the app was closed, so the device can show them in its history. */
  alertsSent: (uid: string) => `users/${uid}/alerts-sent`,
  /** Id of this user's read-only earnings calendar link (see calendarKey). */
  calendar: (uid: string) => `users/${uid}/calendar`,
  /** Sector-move and floor/ceiling alerts already sent today. */
  autoAlerts: (uid: string) => `users/${uid}/auto-alerts`,
  /** Floor/ceiling levels per watched asset, recomputed once per 08:00/17:00 slot. */
  levels: (uid: string) => `users/${uid}/levels`,
  prefix: "users/",
};

/** Calendar link id → user id. Kept outside users/ so the link reveals nothing else and can be revoked alone. */
export const calendarKey = (id: string) => `calendars/${id}`;

/** Extracts unique user ids from `users/<uid>/...` keys. */
export function userIdsFromKeys(keys: string[]): string[] {
  return [...new Set(keys.map((k) => k.split("/")[1]).filter((x): x is string => !!x))];
}
