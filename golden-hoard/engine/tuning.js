// Live "feel" tuning. Every value is a multiplier on the table's own numbers
// (1 = as designed), stored per table, applied to the running physics.
import { store } from './store.js';

export const TUNE_PARAMS = [
  { k: 'gravity', label: 'כוח משיכה (מהירות המשחק)', min: 0.7, max: 1.3, step: 0.05 },
  { k: 'flipPower', label: 'עוצמת פליפר', min: 0.7, max: 1.4, step: 0.05 },
  { k: 'flipBounce', label: 'קפיציות פליפר', min: 0.5, max: 1.5, step: 0.05 },
  { k: 'kick', label: 'עוצמת באמפרים וסלינגים', min: 0.6, max: 1.4, step: 0.05 },
  { k: 'assist', label: 'עזרת כיוון למסילות', min: 0, max: 2, step: 0.1 },
  { k: 'rampSpeed', label: 'מהירות נדרשת לעלייה במסילה', min: 0.6, max: 1.4, step: 0.05 },
  { k: 'nudge', label: 'עוצמת Nudge', min: 0.5, max: 1.6, step: 0.1 },
];
export const TUNE_DEFAULTS = Object.fromEntries(TUNE_PARAMS.map((p) => [p.k, 1]));

const key = (id) => 'pb-tune-' + id;
export function loadTune(tableId) {
  try { return { ...TUNE_DEFAULTS, ...JSON.parse(store.get(key(tableId)) || '{}') }; } catch { return { ...TUNE_DEFAULTS }; }
}
export function saveTune(tableId, tune) { store.set(key(tableId), JSON.stringify(tune)); }

// remember an object's designed value the first time we touch it
const base = (o, prop) => { o._base ||= {}; if (!(prop in o._base)) o._base[prop] = o[prop]; return o._base[prop]; };

export const isTuned = (tune) => TUNE_PARAMS.some((p) => Math.abs((tune[p.k] ?? 1) - 1) > 1e-6);

// Apply to a built game (call after every Game.build and on each change).
export function applyTune(game, tune) {
  const w = game.world;
  if (isTuned(tune)) game.tuned = true;   // stays for the whole game: its score is not a record
  w.gravity = base(w, 'gravity') * tune.gravity;
  for (const f of game.flippers) {
    f.upSpeed = base(f, 'upSpeed') * tune.flipPower;
    f.e = Math.min(0.9, base(f, 'e') * tune.flipBounce);
  }
  for (const o of [...w.circles, ...w.segments]) if (o.kick) o.kick = base(o, 'kick') * tune.kick;
  for (const r of game.builder.ramps) {
    if (r.assist) {
      const a = base(r, 'assist');
      r.assist = tune.assist > 0 ? { range: a.range * Math.min(1.5, tune.assist), cone: a.cone * Math.min(1.5, tune.assist), rate: a.rate * tune.assist } : null;
      r._base.assist = a;
    }
    r.minSpeed = base(r, 'minSpeed') * tune.rampSpeed;
    r.decel = (r.minSpeed * r.minSpeed) / (2 * r.climbLen);
  }
  game.nudgeScale = tune.nudge;
}
