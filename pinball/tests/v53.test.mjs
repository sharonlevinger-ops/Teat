// v5.3: review fixes — end-of-ball timer after quitting, timed skill shot, charged wizard jackpot,
// side-to-side combo, outlane flag reset, saved ball waits for a free lane, wander nudge, lost-ball beat,
// per-table challenge texts, bumper chain, second HUD line.
import test from 'node:test';
import assert from 'node:assert';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: () => null, length: 0 };
const L = await import('../js/layout.js');
const { Physics } = await import('../js/physics.js');
const { Game } = await import('../js/game.js');
const S = await import('../js/store.js');

const msgs = [], fxs = [], sounds = [];
const mk = (id = 'forest') => {
  L.useTable(id);
  const p = new Physics();
  const world = { lamps: new Map(), fx: (n, d) => fxs.push([n, d]), setMood() {}, shake: 0 };
  const g = new Game(p, world, { play: (n, v) => sounds.push([n, v]), setRoll() {}, intensity: 0 }, { message: (t) => msgs.push(t), popup() {}, toast() {}, bonus() {}, gameOver() {}, flashFrame() {} }, { ...S.DEFAULT_SETTINGS });
  g.startGame({ players: [{ id: 'a', name: 'a' }] });
  return { p, g };
};
const field = (p, x = 380, y = 640) => { const b = p.balls[0]; b.mode = 'field'; b.launched = true; b.x = x; b.y = y; b.vx = 0; b.vy = 0; return b; };

test('quitting during the end-of-ball pause does not start another ball', () => {
  const { p, g } = mk();
  const b = field(p); g.ballSave = 0;
  b.x = L.CX; b.y = L.DRAIN_Y + 4;
  g.update(0.01);
  assert.equal(p.balls.length, 0);
  g.gameOver();
  for (let i = 0; i < 40; i++) g.update(0.1);
  assert.equal(p.balls.length, 0, 'no ball added after game over');
  assert.equal(g.state, 'over');
});

test('skill shot: the lit bumper steps round while the ball waits; the plunger release locks it', () => {
  const { p, g } = mk();
  const seen = new Set();
  for (let i = 0; i < 30; i++) { g.update(0.1); seen.add(g.skillCycleI); }
  assert.ok(seen.size >= L.bumpers.length, 'every bumper got its turn');
  const lit = g.skillCycleI;
  g.plungerLaunch(0.7);
  assert.equal(g.skillLock, lit);
  p.balls[0].launched = true; g.onLaunched();
  assert.equal(g.skillBumper, lit, 'the bumper lit at release is the target');
});

test('wizard multiball: two shots light the jackpot, the third collects it', () => {
  const { p, g } = mk();
  g.multiball = 'wizard'; g.mbCharge = 0; g.jpLit = false;
  const s0 = g.score;
  g.wizardShot(300, 600);
  assert.equal(g.jpLit, false);
  g.wizardShot(300, 600);
  assert.equal(g.jpLit, true, 'lit after 2');
  const s1 = g.score;
  g.wizardShot(300, 600);
  assert.equal(g.jpLit, false);
  assert.ok(g.score - s1 >= 100000 * (L.ART.scoreScale || 1), 'jackpot collected');
  assert.ok(s1 - s0 < 100000, 'charging shots are not jackpots');
});

test('side-to-side combo: a ramp from each side within 3 s', () => {
  const { p, g } = mk();
  const b = field(p);
  const left = Object.keys(L.ramps).find((k) => !L.ramps[k].noScore && !L.ramps[k].hidden && L.ramps[k].entry.x < L.CX);
  const right = Object.keys(L.ramps).find((k) => !L.ramps[k].noScore && !L.ramps[k].hidden && L.ramps[k].entry.x >= L.CX);
  msgs.length = 0;
  g.onRailExit(b, left); g.time += 1.5; g.onRailExit(b, right);
  assert.ok(msgs.includes('קומבו צד לצד!'));
  msgs.length = 0;
  g.time += 5; g.onRailExit(b, left); g.time += 4; g.onRailExit(b, right);
  assert.ok(!msgs.includes('קומבו צד לצד!'), 'too slow: no combo');
});

test('a ball knocked back up out of the outlane is seen by the flippers again', () => {
  const { p } = mk();
  const b = field(p, 70, 1060);
  b.vy = 50;
  p.step(1 / 240);
  assert.equal(b.outlane, true);
  b.y = L.OUTLANE_Y - 40; b.vy = -400;
  p.step(1 / 240);
  assert.equal(b.outlane, false);
});

test('a saved ball waits for the plunger lane to be free', () => {
  const { p, g } = mk();
  const lane = p.addBall(L.PLUNGER.x, L.PLUNGER.y); lane.launched = true; // another ball still on the plunger
  const b = field(p); g.multiball = 'wizard'; g.ballSave = 5;
  b.x = L.CX; b.y = L.DRAIN_Y + 4;
  g.update(0.01);
  assert.equal(p.balls.length, 1, 'not spawned on top of the waiting ball');
  assert.equal(g.pendingBalls, 1);
  p.removeBall(lane);
  for (let i = 0; i < 10; i++) g.update(0.1);
  assert.equal(p.balls.length, 1, 'spawned once the lane was free');
  assert.equal(g.pendingBalls, 0);
});

test('a ball rocking in one small spot for 6 s gets a nudge', () => {
  const { p, g } = mk();
  const b = field(p, 380, 640);
  let kicked = false;
  for (let t = 0; t < 7 && !kicked; t += 0.1) { b.x = 380 + Math.sin(t * 9) * 15; b.vx = 200; b.vy = 0; g.update(0.1); kicked = b.vy < -300; }
  assert.ok(kicked, 'kicked up');
});

test('the last ball past the flippers with no save: slow-motion beat', () => {
  const { p, g } = mk();
  const b = field(p, L.CX, L.flippers[0].y + 70); b.vy = 300; g.ballSave = 0;
  fxs.length = 0;
  g.update(0.01);
  assert.ok(fxs.some(([n]) => n === 'lost'));
});

test('daily challenge texts use the active table\'s names', () => {
  L.useTable('ice');
  const c = S.CHALLENGES.find((x) => x.id === 'crystal3');
  assert.match(c.text, new RegExp(L.TEXT.crystal));
  L.useTable('forest');
  assert.match(c.text, /קריסטל/);
});

test('a run of bumper hits climbs the scale', () => {
  const { p, g } = mk();
  const b = field(p);
  sounds.length = 0;
  for (let i = 0; i < 4; i++) { g.onHit('bumper', b, L.bumpers[0], 300); g.time += 0.3; }
  const v = sounds.filter(([n]) => n === 'bumper').map(([, x]) => x);
  assert.deepEqual(v, [0, 1, 2, 3]);
  g.time += 2; g.onHit('bumper', b, L.bumpers[0], 300);
  assert.equal(sounds.at(-1)[1], 0, 'resets after a pause');
});

test('second HUD line shows the rising jackpot and the ramp count', () => {
  const { g } = mk();
  g.streak = 3;
  assert.match(g.goalSub(), /💰/);
  assert.match(g.goalSub(), /3\/5/);
});
