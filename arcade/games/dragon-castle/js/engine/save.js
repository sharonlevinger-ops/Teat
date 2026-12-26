// A game in progress as plain data, so it can be continued after leaving the page.
// Continuing starts at the plunger: positions and running timers are not saved. A ball can be continued
// once (it counts from its launch); leaving again on the same ball (or on a tilted / drained one) moves on to the next ball.
import { storage } from './storage.js';

const key = (table) => `pinball.save.${table.id}`;

export function writeSave(game) { storage.set(key(game.table), JSON.stringify(snapshot(game))); }
export function clearSave(table) { storage.set(key(table), ''); }

const num = (v) => typeof v === 'number' && Number.isFinite(v);
/** The saved game, or null (none, or damaged data). */
export function readSave(table) {
  try {
    const s = JSON.parse(storage.get(key(table)) || 'null');
    const ok = s && s.v === 1 && s.table === table.id && num(s.time) && Array.isArray(s.players) && s.players.length >= 1 && s.players.length <= 4
      && s.players[s.current] && s.players.every((p) => p && num(p.score) && num(p.ball) && p.ball >= 1 && num(p.extraBalls) && p.rules && typeof p.rules === 'object');
    return ok ? s : null;
  } catch (e) { return null; }
}

export function snapshot(g) {
  return {
    v: 1, table: g.table.id, mode: g.mode, current: g.current, time: g.time, mult: g.multiplier,
    used: g.ballOver || g.tilted || (g.resumedSerial === g.ballSerial && g.launchedSerial === g.ballSerial), // this ball can't be played again
    kicks: g.kickbacks.map((k) => k.lit), drops: g.dropBanks.map((b) => b.targets.map((t) => t.down)),
    players: g.players.map(({ score, ball, extraBalls, kicks, rules }) => ({ score, ball, extraBalls, kicks, rules })),
  };
}

/** Where a saved game goes on: the same ball, or the next one if it was used. null = no balls left. */
export function resumePoint(save, totalBalls) {
  const s = JSON.parse(JSON.stringify(save));
  if (!s.used) return s;
  s.used = false; s.mult = 1; s.kicks = null;
  const p = s.players[s.current];
  if (p.extraBalls > 0) { p.extraBalls--; return s; }
  p.ball++;
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (s.current + k) % n;
    if (s.players[i].ball <= totalBalls) { s.current = i; return s; }
  }
  return null;
}

/** Saved rules values over a fresh set, keeping only values of the expected type. */
export function mergeRules(fresh, saved) {
  for (const [k, v] of Object.entries(saved || {})) {
    const f = fresh[k];
    if (f && typeof f === 'object') { if (v && typeof v === 'object') mergeRules(f, v); }
    else if (v !== null && typeof v !== 'object' && (f === undefined || f === null || typeof f === typeof v)) fresh[k] = v;
  }
  return fresh;
}
