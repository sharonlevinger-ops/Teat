// localStorage wrapper that never throws (private mode, sandboxed frames...).
const mem = new Map();
export const storage = {
  get(key) {
    try { const v = localStorage.getItem(key); if (v !== null) return v; } catch (e) { /* ignore */ }
    return mem.has(key) ? mem.get(key) : null;
  },
  set(key, value) {
    mem.set(key, value);
    try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
  },
};
