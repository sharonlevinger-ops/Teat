// v5.4: castle multiball jackpot charge, shields' save once per ball, standups light the mystery once per ball,
// dragon shields reachable, ocean pearls, pool progress lamps.
import test from 'node:test';
import assert from 'node:assert';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: () => null, length: 0 };
const L = await import('../js/layout.js');
const { Physics } = await import('../js/physics.js');
const { Game } = await import('../js/game.js');
const S = await import('../js/store.js');
const lamps = new Map();
const mk = (id = 'forest') => {
  L.useTable(id); lamps.clear();
  const p = new Physics();
  const world = { lamps, fx() {}, setMood() {}, shake: 0 };
  const g = new Game(p, world, { play() {}, setRoll() {}, intensity: 0 }, { message() {}, popup() {}, toast() {}, bonus() {}, gameOver() {}, flashFrame() {} }, { ...S.DEFAULT_SETTINGS });
  g.startGame({ players: [{ id: 'a', name: 'a' }] });
  const b = p.balls[0]; b.mode = 'field'; b.launched = true; b.x = 380; b.y = 640;
  return { p, g, b };
};

test('castle multiball: two ramps light the jackpot, the main ramp collects it; 3 jackpots save the princess', () => {
  const { g, b } = mk();
  g.multiball = 'castle'; g.castleMode = true; g.jackpots = 0; g.mbCharge = 0; g.jpLit = false;
  const crystal = 'crystal', tower = 'tower';
  g.onRailExit(b, crystal);
  assert.equal(g.jackpots, 0, 'not lit yet: charges');
  g.onRailExit(b, tower);
  assert.equal(g.jpLit, true, 'lit after 2 shots');
  g.onRailExit(b, tower);
  assert.equal(g.jackpots, 0, 'only the main ramp collects');
  g.onRailExit(b, crystal);
  assert.equal(g.jackpots, 1); assert.equal(g.jpLit, false);
  for (let i = 0; i < 2; i++) { g.onRailExit(b, tower); g.onRailExit(b, tower); g.onRailExit(b, crystal); }
  assert.equal(g.jackpots, 3); assert.equal(g.princessSaved, true);
});

test('the shields\' 15 s save comes once per ball', () => {
  const { g, b } = mk();
  g.ballSave = 0;
  for (const t of L.shieldTargets) g.onHit('shield', b, t, 300);
  assert.equal(g.ballSave, 15);
  g.ballSave = 0;
  for (const t of L.shieldTargets) g.onHit('shield', b, t, 300);
  assert.equal(g.ballSave, 0, 'second set: points only');
  g.newBall();
  for (const t of L.shieldTargets) g.onHit('shield', b, t, 300);
  assert.equal(g.ballSave, 15, 'next ball: available again');
});

test('ocean pearls: three stand-ups mid-table; the first set lights the mystery hole', () => {
  const { g, b } = mk('ocean');
  assert.equal(L.standups.length, 3);
  for (const t of L.standups) assert.ok(t.y > 700 && t.y < 900, 'between the clam and the flippers');
  for (const t of L.standups) g.standupHit(t, b);
  assert.equal(g.mysteryLit, true);
  g.mysteryLit = false;
  for (const t of L.standups) g.standupHit(t, b);
  assert.equal(g.mysteryLit, false, 'once per ball');
});

test('dragon shields are in the open field, not the closed right outlane', () => {
  mk('dragon');
  for (const s of L.shieldTargets) { assert.ok(s.x < 600, `x ${s.x}`); assert.ok(!L.inOutlane(s)); }
});

test('pool lamps count the passes toward the pool jackpot', () => {
  const { g } = mk('ice');
  const states = [];
  for (let i = 0; i < 3; i++) lamps.set('pool_' + i, { set: (v) => { states[i] = v; } });
  g.poolCount = 2; g.poolLit = false; g.updateLamps();
  assert.deepEqual(states, [1, 1, 0]);
  g.poolLit = true; g.updateLamps();
  assert.deepEqual(states, [3, 3, 3]);
});
