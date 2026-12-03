// v6.0: Dragon Mountain showcase — missions, upper deck mini flippers, bonus ladder to x10.
import test from 'node:test';
import assert from 'node:assert';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; }, key: () => null, length: 0 };
const L = await import('../js/layout.js');
const { Physics } = await import('../js/physics.js');
const { Game } = await import('../js/game.js');
const S = await import('../js/store.js');
const msgs = [];
const mk = (id = 'dragon') => {
  L.useTable(id);
  const p = new Physics();
  const g = new Game(p, { lamps: new Map(), fx() {}, setMood() {}, shake: 0 }, { play() {}, setRoll() {}, intensity: 0 }, { message: (t) => msgs.push(t), popup() {}, toast() {}, bonus() {}, gameOver() {}, flashFrame() {} }, { ...S.DEFAULT_SETTINGS });
  g.startGame({ players: [{ id: 'a', name: 'a' }] });
  const b = p.balls[0]; b.mode = 'field'; b.launched = true; b.x = 380; b.y = 640;
  return { p, g, b };
};
const forge = () => L.holes.find((h) => h.id === 'mine');

test('dragon: entering the forge starts the first mission; its goal completes it', () => {
  const { g, b } = mk();
  assert.equal(L.MISSIONS.length, 6);
  g.capture(b, forge());
  assert.equal(g.mission.id, 'fire');
  const bx = g.bonusX;
  for (let i = 0; i < 4; i++) g.onRailExit(b, 'tower');
  assert.equal(g.mission, null, 'done');
  assert.deepEqual(g.missionsDone, ['fire']);
  assert.equal(g.bonusX, bx + 1, 'bonus step');
});

test('a mission fails when its timer runs out, and can be started again', () => {
  const { g, b } = mk();
  g.capture(b, forge());
  for (let i = 0; i < 40; i++) g.update(1);
  assert.equal(g.mission, null);
  assert.ok(msgs.includes('המשימה נכשלה'));
  assert.deepEqual(g.missionsDone, []);
  g.holds = []; b.mode = 'field';
  g.capture(b, forge());
  assert.equal(g.mission.id, 'fire', 'the same mission again');
});

test('each mission listens to its own event', () => {
  const { g, b } = mk();
  g.missionsDone = ['fire'];
  g.capture(b, forge());
  assert.equal(g.mission.id, 'camp');
  g.onRailExit(b, 'tower');
  assert.equal(g.mission.count, 0, 'a ramp does not count for the shields mission');
  for (const t of L.shieldTargets) g.onHit('shield', b, t, 300);
  assert.deepEqual(g.missionsDone, ['fire', 'camp']);
});

test('all six missions: the final mission mode (double scoring, big award), then a new round', () => {
  const { g, b } = mk();
  g.missionsDone = ['fire', 'camp', 'eggs', 'wall', 'climb'];
  g.capture(b, forge());
  assert.equal(g.mission.id, 'heart');
  const s0 = g.score;
  g.holds = []; b.mode = 'field';
  for (let i = 0; i < 2; i++) { g.capture(b, L.holes.find((h) => h.id === 'tower')); g.holds = []; b.mode = 'field'; }
  assert.ok(g.streakT >= 30, 'double scoring');
  assert.ok(g.score - s0 >= 1000000 * L.ART.scoreScale, 'final award');
  assert.deepEqual(g.missionsDone, [], 'a new round can begin');
});

test('a running mission is lost when the ball drains', () => {
  const { g, b } = mk();
  g.capture(b, forge()); g.holds = []; b.mode = 'field';
  g.ballSave = 0; b.x = L.CX; b.y = L.DRAIN_Y + 4; g.kick.L = g.kick.R = false;
  g.update(0.01);
  assert.equal(g.mission, null);
});

test('dragon bonus multiplier goes to x10; other tables stay at x5', () => {
  const d = mk('dragon').g; d.bonusX = 9; d.missionsDone = []; d.bonusX = Math.min(d.bonusMax, d.bonusX + 3);
  assert.equal(d.bonusMax, 10); assert.equal(d.bonusX, 10);
  assert.equal(mk('ice').g.bonusMax, 5);
});

test('dragon upper deck: two mini flippers on the same buttons, the ball can leave between them', () => {
  mk('dragon');
  const deck = L.flippers.filter((f) => f.deck);
  assert.deepEqual(deck.map((f) => f.side).sort(), ['L', 'R']);
  const [a, b] = deck;
  const tip = (f) => [f.x + Math.cos(f.rest) * f.len, f.y + Math.sin(f.rest) * f.len];
  const gap = Math.hypot(tip(a)[0] - tip(b)[0], tip(a)[1] - tip(b)[1]) - a.r1 - b.r1;
  assert.ok(gap > 2 * L.BALL_R, `gap ${gap.toFixed(1)}`);
  const p = new Physics(); p.setFlipper('L', true);
  assert.ok(p.flippers.filter((f) => f.side === 'L').every((f) => f.pressed), 'the left button moves both left flippers');
});

test('only the dragon is a showcase table with missions', () => {
  for (const id of ['forest', 'ice', 'ocean']) { L.useTable(id); assert.ok(!L.ART.showcase); assert.equal(L.MISSIONS, null); }
  L.useTable('dragon'); assert.equal(L.ART.showcase, 'volcano');
});
