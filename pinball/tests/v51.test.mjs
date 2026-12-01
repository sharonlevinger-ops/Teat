// v5.1: nudge & tilt, fixed physics step, seeded gameplay randomness, layout-derived thresholds, flipper hit sound.
import test from 'node:test';
import assert from 'node:assert';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: () => null, length: 0 };
const L = await import('../js/layout.js');
const { Physics } = await import('../js/physics.js');
const { Game, TILT_NUDGES } = await import('../js/game.js');
const S = await import('../js/store.js');
const { rng, seedRng, hash } = await import('../js/rng.js');

const sounds = [];
const msgs = [];
const mk = (id = 'forest', rule = null) => {
  L.useTable(id);
  const p = new Physics();
  const world = { lamps: new Map(), fx() {}, setMood() {}, shake: 0 };
  const g = new Game(p, world, { play: (n) => sounds.push(n), setRoll() {}, intensity: 0 }, { message: (t) => msgs.push(t), popup() {}, toast() {}, bonus() {}, gameOver() {} }, { ...S.DEFAULT_SETTINGS });
  g.startGame({ players: [{ id: 'a', name: 'a' }], rule });
  return { p, g };
};
const putInPlay = (p, x = 300, y = 600) => { const b = p.balls[0]; b.mode = 'field'; b.launched = true; b.x = x; b.y = y; b.vx = 0; b.vy = 0; return b; };
const run = (p, g, sec, dt = 1 / 120) => { for (let t = 0; t < sec; t += dt) { p.step(dt); g.update(dt); } };

test('a nudge shoves the ball sideways and up; the side decides the direction', () => {
  const { p, g } = mk();
  const b = putInPlay(p);
  assert.ok(g.nudge('L'));
  assert.ok(b.vx > 0 && b.vy < 0, 'left swipe pushes right and up');
  g.time += 1;
  b.vx = b.vy = 0;
  assert.ok(g.nudge('R'));
  assert.ok(b.vx < 0, 'right swipe pushes left');
});

test('one swipe = one nudge (cooldown)', () => {
  const { p, g } = mk();
  putInPlay(p);
  assert.ok(g.nudge('L'));
  assert.equal(g.nudge('L'), false);
});

test('a ball waiting in the plunger lane is not nudged', () => {
  const { p, g } = mk();
  const b = p.balls[0];
  const vx = b.vx;
  g.nudge('L');
  assert.equal(b.vx, vx);
});

test('warning on the second nudge, tilt on the third: dead flippers, no score, no save, no bonus', () => {
  const { p, g } = mk();
  putInPlay(p);
  msgs.length = 0;
  for (let i = 0; i < TILT_NUDGES - 1; i++) { g.nudge('L'); g.time += 0.5; }
  assert.ok(msgs.some((m) => m.includes('זהירות')), 'warning shown');
  assert.equal(g.tilt, false);
  g.nudge('R');
  assert.equal(g.tilt, true, 'tilted');
  assert.equal(p.tilted, true);
  p.setFlipper('L', true);
  assert.ok(p.flippers.every((f) => !f.pressed), 'flippers do not respond');
  const s0 = g.score;
  assert.equal(g.addScore(10000), 0, 'nothing scores');
  assert.equal(g.score, s0);
  g.ballSave = 10;
  const b = p.balls[0];
  b.x = L.CX; b.y = L.DRAIN_Y + 4;
  g.update(0.01);
  assert.equal(p.balls.length, 0, 'ball save does not rescue a tilted ball');
  assert.equal(g.score, s0, 'no end-of-ball bonus');
  run(p, g, 3);
  assert.equal(g.tilt, false, 'next ball starts clean');
  assert.equal(p.tilted, false);
  assert.equal(g.ballNum, 2);
});

test('nudges spread over more than the window never tilt', () => {
  const { p, g } = mk();
  putInPlay(p);
  for (let i = 0; i < 6; i++) { g.nudge('L'); g.time += 3; }
  assert.equal(g.tilt, false);
});

test('a tilted ball does not light kickbacks or score holes', () => {
  const { p, g } = mk();
  putInPlay(p);
  g.doTilt();
  const k = L.kickbacks[0];
  const b = p.balls[0];
  b.vy = 300;
  g.kickback(k, b);
  assert.ok(b.vy > 0, 'kickback did not fire');
  assert.equal(g.live, false);
});

test('physics substep size does not depend on the frame step', () => {
  // the same 1/60 s of simulation, as one step or as four fixed 1/240 steps, lands the ball in nearly the same place
  const a = mk(), c = mk();
  const ba = putInPlay(a.p, 380, 640), bc = putInPlay(c.p, 380, 640); // open playfield, nothing to hit
  ba.vx = bc.vx = 300; ba.vy = bc.vy = -400;
  for (let i = 0; i < 12; i++) { a.p.step(1 / 60); for (let k = 0; k < 4; k++) c.p.step(1 / 240); }
  assert.ok(Math.hypot(ba.x - bc.x, ba.y - bc.y) < 0.5, `positions match (${ba.x.toFixed(1)},${ba.y.toFixed(1)}) vs (${bc.x.toFixed(1)},${bc.y.toFixed(1)})`);
});

test('gameplay randomness is seeded: same seed, same sequence', () => {
  seedRng(42); const a = [rng(), rng(), rng()];
  seedRng(42); const b = [rng(), rng(), rng()];
  assert.deepEqual(a, b);
  assert.ok(a.every((v) => v >= 0 && v < 1));
});

test('weekly challenge: the same week and table give the same skill-shot bumper', () => {
  const rule = { week: '2026-W49', name: 't' };
  const pick = () => { const { p, g } = mk('forest', rule); const b = putInPlay(p, 300, 1000); g.onLaunched(b); return g.skillBumper; };
  assert.equal(pick(), pick());
  assert.equal(typeof hash('x'), 'number');
});

for (const id of ['forest', 'ice', 'dragon', 'ocean']) {
  test(`${id}: "resting on the flippers" follows this table's flippers`, () => {
    const { g } = mk(id);
    const [fl, fr] = L.flippers;
    assert.ok(g.onFlippers({ x: (fl.x + fr.x) / 2, y: fl.y }));
    assert.ok(!g.onFlippers({ x: (fl.x + fr.x) / 2, y: fl.y - 200 }));
    assert.ok(g.ballInLane(), 'new ball waits in the plunger lane');
  });
}

test('a hard hit on a flipper makes a sound', () => {
  const { p, g } = mk();
  sounds.length = 0;
  g.onHit('flipper', p.balls[0], p.flippers[0], 600);
  assert.ok(sounds.includes('flipHit'));
});
