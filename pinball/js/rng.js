// Gameplay random source. Seeded per game, so the weekly challenge (same seed for everyone that week)
// and the tests run the same way every time. Visual effects keep using Math.random.
// tests pin the seed with PINBALL_SEED; the browser seeds from the clock
const ENV_SEED = typeof process !== 'undefined' && process.env && process.env.PINBALL_SEED;
export const defaultSeed = () => (ENV_SEED ? hash('env:' + ENV_SEED) : (Date.now() ^ 0x9e3779b9) >>> 0);
let s = 0;

export function seedRng(seed) {
  s = (typeof seed === 'number' ? seed : hash(String(seed))) >>> 0;
  if (!s) s = 0x6d2b79f5;
}

export function rng() {
  // mulberry32
  s = (s + 0x6d2b79f5) >>> 0;
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

seedRng(defaultSeed());
