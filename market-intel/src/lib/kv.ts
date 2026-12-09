import "server-only";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getStore, type Store } from "@netlify/blobs";

/**
 * Tiny JSON key-value layer.
 * On Netlify: Netlify Blobs (store "market-intel", strong consistency).
 * Locally (no Blobs environment): JSON files under .data/kv, so dev and tests work without Netlify.
 */

export interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  list(prefix: string): Promise<string[]>;
}

const STORE_NAME = "market-intel";

function blobsKV(store: Store): KV {
  return {
    async get<T>(key: string) {
      return ((await store.get(key, { type: "json" })) as T | null) ?? null;
    },
    async set(key, value) {
      await store.setJSON(key, value);
    },
    async del(key) {
      await store.delete(key);
    },
    async list(prefix) {
      const { blobs } = await store.list({ prefix });
      return blobs.map((b) => b.key);
    },
  };
}

function fileKV(): KV {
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

let cachedKV: KV | null = null;

export function kv(): KV {
  if (cachedKV) return cachedKV;
  try {
    cachedKV = blobsKV(getStore({ name: STORE_NAME, consistency: "strong" }));
  } catch {
    // MissingBlobsEnvironmentError outside Netlify.
    cachedKV = fileKV();
  }
  return cachedKV;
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
  prefix: "users/",
};

/** Extracts unique user ids from `users/<uid>/...` keys. */
export function userIdsFromKeys(keys: string[]): string[] {
  return [...new Set(keys.map((k) => k.split("/")[1]).filter((x): x is string => !!x))];
}
