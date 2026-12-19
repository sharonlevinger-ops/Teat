// localStorage wrapper that never throws (private mode, sandboxed frames...).
// Values are always stored as strings, like localStorage itself.

/** A storage-shaped object that only lives in memory (tests, or when localStorage is unavailable). */
export function memoryStorage() {
  const mem = new Map();
  return {
    get: (key) => (mem.has(key) ? mem.get(key) : null),
    set: (key, value) => { mem.set(key, String(value)); },
    remove: (key) => { mem.delete(key); },
    clear: (prefix = '') => { for (const k of [...mem.keys()]) if (k.startsWith(prefix)) mem.delete(k); },
  };
}

const fallback = memoryStorage();
const ls = () => { try { return globalThis.localStorage || null; } catch (e) { return null; } };

export const storage = {
  get(key) {
    try { const v = ls()?.getItem(key); if (v !== null && v !== undefined) return v; } catch (e) { /* ignore */ }
    return fallback.get(key);
  },
  set(key, value) {
    const v = String(value);
    fallback.set(key, v);
    try { ls()?.setItem(key, v); } catch (e) { /* ignore */ }
  },
  remove(key) {
    fallback.remove(key);
    try { ls()?.removeItem(key); } catch (e) { /* ignore */ }
  },
  /** Remove only this game's keys (default prefix "pinball."), never the whole origin. */
  clear(prefix = 'pinball.') {
    fallback.clear(prefix);
    try {
      const l = ls(); if (!l) return;
      const keys = []; for (let i = 0; i < l.length; i++) { const k = l.key(i); if (k && k.startsWith(prefix)) keys.push(k); }
      keys.forEach((k) => l.removeItem(k));
    } catch (e) { /* ignore */ }
  },
};
