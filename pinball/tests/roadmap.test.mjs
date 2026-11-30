// Roadmap mechanics: gate lane & escalation, lock-hole approach, skill-shot bumper, pool jackpot,
// progressive jackpot, main-ramp streak, ocean pen nudge, per-table score scale.
import test from 'node:test';
import assert from 'node:assert';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: () => null, length: 0 };
const L = await import('../js/layout.js');
const { Physics } = await import('../js/physics.js');
const { Game } = await import('../js/game.js');
const S = await import('../js/store.js');
const msgs = [];
const mk = (id) => { L.useTable(id); const p = new Physics(); const g = new Game(p, { lamps: new Map(), fx() {}, setMood() {} }, { play() {}, setRoll() {}, intensity: 0 }, { message: (t) => msgs.push(t), popup() {}, toast() {}, bonus() {}, gameOver() {} }, { ...S.DEFAULT_SETTINGS }); g.startGame({ players: [{ id: 'a', name: 'a' }] }); return { p, g }; };
const shootUp = (p, g, x, y) => { const b = p.balls[0]; b.mode = 'field'; b.launched = true; b.noCap = 0; b.x = x; b.y = y; b.vx = 0; b.vy = -900; for (let k = 0; k < 40; k++) { p.step(1 / 120); g.update(1 / 120); } };

for (const id of ['forest', 'ice', 'dragon', 'ocean']) {
  test(`${id}: a shot up the gate lane counts as a hit, and an open gate catches the ball`, () => {
    const { p, g } = mk(id);
    const gx = L.castleGate.x, gy = L.castleGate.a[1] + 26;
    for (let i = 0; i < 3; i++) { g.gateHitT = -9; shootUp(p, g, gx, gy + 20); }
    if (id === 'ocean') { for (let i = 0; i < 2; i++) { g.gateHitT = -9; shootUp(p, g, gx, gy + 20); } }
    assert.ok(g.gateOpens >= 1, 'gate opened');
    if (!g.castleMode) shootUp(p, g, gx, gy + 20);
    assert.ok(g.castleMode || g.multiball, 'ball caught: castle multiball');
    assert.equal(g.gateNeed(), (L.ART.gateHits || 3) + 2, 'next opening needs two more hits');
  });
}

test('ice: the wolf den is reachable through its approach lane', () => {
  const { p, g } = mk('ice');
  shootUp(p, g, 200, 445);
  assert.equal(g.towerLocks, 1);
});

test('skill shot pays only on the blinking bumper', () => {
  const { p, g } = mk('forest');
  g.onLaunched();
  const wrong = L.bumpers.find((b, i) => i !== g.skillBumper);
  const s0 = g.score; g.onHit('bumper', p.balls[0], wrong, 300);
  assert.ok(g.score - s0 < 50000 && g.skillWindow === 0, 'wrong bumper ends the skill window');
  g.onLaunched();
  const s1 = g.score; g.onHit('bumper', p.balls[0], L.bumpers[g.skillBumper], 300);
  assert.ok(g.score - s1 >= 50000, 'right bumper pays');
});

test('pool: every third pass lights a pool jackpot', () => {
  const { p, g } = mk('forest');
  const b = p.balls[0];
  for (let i = 0; i < 3; i++) g.poolHit(b);
  assert.equal(g.poolLit, true);
  const s = g.score; g.poolHit(b); assert.ok(g.score - s >= 15000); assert.equal(g.poolLit, false);
});

test('side ramp collects the progressive jackpot; five main ramps start the streak mode', () => {
  const { p, g } = mk('dragon');
  g.progJ = 80000; const s = g.score; g.onRailExit(p.balls[0], 'tower');
  assert.ok(g.score - s >= 80000 * L.ART.scoreScale); assert.equal(g.progJ, 25000);
  for (let i = 0; i < 5; i++) g.onRailExit(p.balls[0], 'crystal');
  assert.ok(g.streakT > 0, 'dragon breath active');
  assert.match(g.nextGoal(), /נשימת הדרקון/);
});

test('ocean: a ball loitering in the jellyfish pen is nudged out', () => {
  const { p, g } = mk('ocean');
  const b = p.balls[0]; b.mode = 'field'; b.launched = true; b.x = 300; b.y = 200; b.vx = 0; b.vy = 0;
  let pushed = false;
  for (let k = 0; k < 60 * 6; k++) { b.x = Math.max(b.x, 300); g.update(1 / 60); if (b.vy > 400) { pushed = true; break; } }
  assert.ok(pushed);
});
