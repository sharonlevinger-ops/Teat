// Outlane save (kickback), every table: the first ball into an outlane is lifted up the lane, hops into the
// inlane and rolls to that side's flipper, where it can be caught. Once per side per ball; the second one drains.
import test from 'node:test';
import assert from 'node:assert';
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const L = await import('../js/layout.js');
const { Physics } = await import('../js/physics.js');
const { Game } = await import('../js/game.js');
const world = { lamps: new Map(), fx() {}, setMood() {} };
const sound = { play() {}, setRoll() {}, intensity: 0 };
const ui = { message() {}, popup() {}, toast() {}, bonus() {}, gameOver() {} };

const mk = (id) => { L.useTable(id); const p = new Physics(); const g = new Game(p, world, sound, ui); g.startGame(); g.ballSave = 0; return { p, g }; };

// drop a ball into the outlane above the kickback; optionally hold that side's flipper once the ball is back
function dropInto(p, g, k, hold) {
  const b = p.balls[0];
  b.mode = 'field'; b.x = k.x; b.y = k.trig - 50; b.vx = 0; b.vy = 250; b.launched = true; b.outlane = false;
  let t = 0, rode = false, landed = false, backDown = false;
  while (t < 4) {
    if (hold && landed) p.setFlipper(k.side, true);
    p.step(1 / 120); g.update(1 / 120); t += 1 / 120;
    if (!p.balls[0] || p.balls[0] !== b) return { drained: true, rode, landed, backDown };
    if (b.mode === 'rail' && b.railName === 'kick' + k.side) rode = true;
    if (rode && b.mode === 'field' && !landed) landed = Math.abs(b.x - k.inlane[0]) < 30;
    if (rode && b.mode === 'field' && L.inOutlane(b)) backDown = true;
  }
  return { drained: false, rode, landed, backDown };
}

for (const id of ['forest', 'ice', 'dragon', 'ocean']) {
  for (const side of ['L', 'R']) {
    test(`${id} ${side}: outlane save lands the ball in the inlane and on the flipper, once per ball`, (t) => {
      const { p, g } = mk(id);
      const k = L.kickbacks.find((q) => q.side === side);
      if (!k) { t.skip('no save on this side (the outlane is closed)'); return; }
      const first = dropInto(p, g, k, true);
      assert.ok(first.rode, 'kicked up the outlane');
      assert.ok(first.landed, 'landed in the inlane');
      assert.equal(first.backDown, false, 'never falls back into the outlane');
      assert.equal(first.drained, false, 'held on the flipper');
      assert.equal(g.kick[side], false, 'this side\'s save is used up');
      const other = L.kickbacks.find((q) => q.side !== side);
      if (other) assert.equal(g.kick[other.side], true, 'the other side still has its own save');
      p.setFlipper(side, false);
      const ballBefore = g.ballNum;
      const second = dropInto(p, g, k, false);
      assert.equal(second.drained, true, 'second outlane ball drains');
      assert.equal(g.ballNum, ballBefore);
    });
  }
}

test('each side has its own save: left then right both save the ball in the same ball', () => {
  for (const id of ['forest', 'ice', 'ocean']) {
    const { p, g } = mk(id);
    const [kl, kr] = ['L', 'R'].map((sd) => L.kickbacks.find((q) => q.side === sd));
    assert.equal(dropInto(p, g, kl, true).drained, false, `${id}: left saved`);
    p.setFlipper('L', false);
    assert.equal(dropInto(p, g, kr, true).drained, false, `${id}: right saved too`);
    p.setFlipper('R', false);
    assert.equal(dropInto(p, g, kl, false).drained, true, `${id}: second left drains`);
  }
});

test('the outlane save is once per ball: drop targets no longer re-arm it', () => {
  const { p, g } = mk('forest');
  g.kick.L = g.kick.R = false;                       // save already used
  for (const d of L.dropTargets) g.onHit('drop', p.balls[0], d, 500);
  assert.equal(g.kick.L || g.kick.R, false, 'still used up');
  assert.equal(g.mysteryLit, true, 'the drops still light the mystery hole');
});

test('M-A-G-E with the save still lit trades it for a double bonus step', () => {
  const { p, g } = mk('forest');
  const b = p.balls[0];
  for (const r of L.rollovers) g.rollover(r, b);
  assert.equal(g.bonusX, 3, 'x1 + 2');
  assert.equal(g.kick.L || g.kick.R, false, 'save traded away');
  for (const r of L.rollovers) g.rollover(r, b);
  assert.equal(g.bonusX, 4, 'without a save: + 1');
});

test('dragon v2: both outlanes are open again, each with its own save', () => {
  L.useTable('dragon');
  assert.deepEqual(L.kickbacks.map((k) => k.side).sort(), ['L', 'R']);
  const e = L.rollovers.find((r) => r.id === 'E');
  assert.ok(L.inOutlane(e) || e.x > 612, 'E sits in the right outlane');
});

test('no centre post on any table; the flipper tips are about two balls apart', () => {
  for (const id of ['forest', 'ice', 'dragon', 'ocean']) {
    L.useTable(id);
    assert.equal(L.CENTER_POST, null);
    const p = new Physics();
    assert.ok(!p.circles.some((c) => Math.abs(c.x - L.CX) < 2 && c.y > L.flippers[0].y + 20), `${id}: no post between the flippers`);
    const [a, b] = L.flippers;
    const tip = (f) => [f.x + Math.cos(f.rest) * f.len, f.y + Math.sin(f.rest) * f.len];
    const [ta, tb] = [tip(a), tip(b)];
    const gap = Math.hypot(ta[0] - tb[0], ta[1] - tb[1]) - a.r1 - b.r1;
    assert.ok(gap > 1.6 * 2 * L.BALL_R && gap < 2.2 * 2 * L.BALL_R, `${id}: gap ${gap.toFixed(1)}px`);
  }
});
