// Engine test suite: ball physics & anti-tunneling, flipper mechanics & input edge cases,
// table switching & clean reset, game state machine. Runs every table. No DOM needed:
// Input is driven through a minimal EventTarget stand-in for the stage element and window.
import { Game, frameDelta } from '../js/engine/game.js';
import { PhysicsWorld, Flipper } from '../js/engine/physics.js';
import { Input } from '../js/engine/input.js';

const IDS = ['dragon-castle', 'dragon-castle-classic', 'neon-grid', 'music-stage'];
const TABLES = {};
for (const id of IDS) TABLES[id] = (await import(`../js/tables/${id}.js`)).default;

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const memStore = () => { const m = new Map(); return { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, v) }; };
const seeded = (s = 7) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const mk = (id, opts = {}) => new Game(TABLES[id], { rng: seeded(), storage: memStore(), ...opts });
const step = (g, sec, dt = 1 / 120) => { for (let i = 0; i < Math.round(sec / dt); i++) g.update(dt); };
const finite = (b) => [b.x, b.y, b.vx, b.vy].every(Number.isFinite);
const launch = (g) => { g.setPlunger(true); step(g, 0.6); g.setPlunger(false); step(g, 0.2); };
const events = (g) => { const ev = []; g.on((t) => ev.push(t)); return ev; };

// =====================================================================================
// 1) Ball physics & anti-tunneling
// =====================================================================================
{
  const w = new PhysicsWorld({ gravity: 0, ballRadius: 10, maxSpeed: 2000, rollingFriction: 0 });
  // speed clamp holds even after a kicker forces a huge outgoing speed
  w.addSegment({ ax: 0, ay: 100, bx: 400, by: 100, e: 0.5, kick: 99999 });
  const b = { x: 200, y: 92, vx: 0, vy: 300 };
  w.stepBall(b, 1 / 720);
  ok(Math.hypot(b.vx, b.vy) <= 2000 + 1e-6, `speed is clamped to maxSpeed after a kick (${Math.round(Math.hypot(b.vx, b.vy))})`);
}
{
  // a ball at max speed never passes through a thin wall at the game's sub-step (1/240 / 3)
  const w = new PhysicsWorld({ gravity: 0, ballRadius: 9.5, maxSpeed: 3800, rollingFriction: 0 });
  w.addSegment({ ax: -500, ay: 0, bx: 500, by: 0, r: 3, e: 0.5 });
  let through = 0;
  for (let k = 0; k < 200; k++) {
    const ang = Math.PI / 2 + (k / 200 - 0.5) * 2.6;               // many incidence angles
    const b = { x: -Math.cos(ang) * 60, y: -60, vx: Math.cos(ang) * 3800, vy: Math.sin(ang) * 3800 };
    for (let i = 0; i < 400; i++) w.stepBall(b, 1 / 720);
    if (b.y > 0) through++;
  }
  ok(through === 0, `no tunneling through a 3 px wall at 3800 px/s over 200 angles (${through} through)`);
  // the per-step travel at the cap stays below the ball radius + wall radius (the anti-tunneling bound)
  for (const id of IDS) {
    const P = TABLES[id].physics, travel = P.maxSpeed / 720;
    ok(travel < P.ballRadius + 3, `${id}: max travel per sub-step ${travel.toFixed(2)} px < ball radius + wall (${P.ballRadius + 3})`);
  }
}
{
  // restitution sanity: rebound speed ≈ e × impact, never gains energy off a passive wall
  const w = new PhysicsWorld({ gravity: 0, ballRadius: 10, maxSpeed: 5000, rollingFriction: 0, wallFriction: 0 });
  w.addSegment({ ax: -500, ay: 0, bx: 500, by: 0, r: 3, e: 0.5 });
  const b = { x: 0, y: -40, vx: 0, vy: 1000 };
  for (let i = 0; i < 200 && b.vy > 0; i++) w.stepBall(b, 1 / 720);
  ok(Math.abs(-b.vy - 500) < 1, `restitution 0.5: 1000 px/s in → ${Math.round(-b.vy)} out`);
  const slow = { x: 0, y: -13.5, vx: 0, vy: 30 };                     // below restingThreshold: no bounce
  for (let i = 0; i < 20; i++) w.stepBall(slow, 1 / 720);
  ok(slow.vy >= 0 && slow.vy < 1, 'a contact slower than the resting threshold does not bounce');
  // rolling drag: speed only decays, monotonically
  const d = new PhysicsWorld({ gravity: 0, rollingFriction: 0.05 });
  const r = { x: 0, y: 0, vx: 1000, vy: 0 }; let prev = 1000, mono = true;
  for (let i = 0; i < 720; i++) { d.stepBall(r, 1 / 720); if (r.vx > prev) mono = false; prev = r.vx; }
  ok(mono && r.vx < 1000 && r.vx > 940, `rolling drag decays speed smoothly (1 s: 1000 → ${Math.round(r.vx)})`);
}
{
  // NaN / Infinity never spread
  const w = new PhysicsWorld({ gravity: 1300 });
  const b = { x: 50, y: 50, vx: 0, vy: 0 }; w.stepBall(b, 1 / 720);
  b.vx = NaN; b.vy = Infinity; w.stepBall(b, 1 / 720);
  ok(finite(b), 'NaN/Infinity velocity is reset to a finite state');
  b.x = NaN; w.stepBall(b, 1 / 720);
  ok(finite(b), 'NaN position falls back to the last good one');
  const z = { x: 1, y: 1, vx: 5, vy: 5 }; w.stepBall(z, 0); w.stepBall(z, -1); w.stepBall(z, NaN);
  ok(z.x === 1 && z.y === 1 && z.vx === 5, 'dt of 0 / negative / NaN is ignored by stepBall');
}
{
  // fixed timestep: the simulation is independent of how frames are sliced
  const run = (dt) => { const g = mk('music-stage'); g.start(1); launch(g); step(g, 3, dt); return g.balls.map((b) => [b.mode, Math.round(b.x), Math.round(b.y)]).join('|') + ' ' + g.time.toFixed(4); };
  const a = run(1 / 60), b2 = run(1 / 120), c = run(1 / 30);
  ok(a.split(' ')[0] === b2.split(' ')[0] && b2.split(' ')[0] === c.split(' ')[0], `same result at 30/60/120 fps frame slicing (${a})`);
}
{
  // frame-delta guard (the loop's dt): clamped to [0, 0.05], NaN-safe; Game.update ignores bad dt
  ok(frameDelta(1000, 984) === 0.016, 'frameDelta: 16 ms frame → 0.016 s');
  ok(frameDelta(1000, 0) === 0.05, 'frameDelta: a long stall (tab hidden) is clamped to 0.05 s');
  ok(frameDelta(990, 1000) === 0, 'frameDelta: a timestamp before the last one gives 0, not a negative step');
  ok(frameDelta(NaN, 0) === 0 && frameDelta(10, undefined) === 0, 'frameDelta: NaN/undefined timestamps give 0');
  const g = mk('neon-grid'); g.start(1); const t0 = g.time, a0 = g._acc;
  g.update(-0.5); g.update(NaN); g.update(Infinity);
  ok(g.time === t0 && g._acc === a0, 'Game.update ignores negative / NaN / Infinity frame times');
}
// soak: every table, flippers flailing, 60 s of play — nothing non-finite, nothing over the cap, nothing off the table
for (const id of IDS) {
  const g = mk(id); g.start(1); g.player.extraBalls = 50;
  let bad = 0, over = 0, out = 0; const T = TABLES[id], cap = T.physics.maxSpeed + 1;
  for (let i = 0; i < 60 * 120; i++) {
    if (g.plungerBall && i % 240 === 0) g.setPlunger(true);
    if (g.plungerBall && i % 240 === 60) g.setPlunger(false);
    g.setFlipper('left', i % 50 < 9); g.setFlipper('right', (i + 25) % 50 < 9);
    g.update(1 / 120);
    for (const b of g.balls) {
      if (!finite(b)) bad++;
      if (b.mode === 'free' && Math.hypot(b.vx, b.vy) > cap) over++;
      if (b.mode === 'free' && (b.x < -20 || b.x > T.width + 20 || b.y < -20)) out++;
    }
    if (g.state !== 'playing') { g.start(1); g.player.extraBalls = 50; }
  }
  ok(bad === 0 && over === 0 && out === 0, `${id}: 60 s soak — non-finite ${bad}, over cap ${over}, off table ${out}`);
}

// =====================================================================================
// 2) Flipper mechanics & input edge cases
// =====================================================================================
{
  const f = new Flipper({ id: 'L', side: 'left', x: 0, y: 0, length: 90, rest: 0.5, up: -0.5, upSpeed: 30, downSpeed: 18 });
  f.pressed = true; f.update(1 / 240);
  ok(f.angle < 0.5 && f.omega === -30, 'press: the flipper swings up at upSpeed');
  for (let i = 0; i < 100; i++) f.update(1 / 240);
  ok(f.angle === -0.5 && f.omega === 0, 'hold: it stays at the up stop, no residual angular speed');
  f.pressed = false; f.update(1 / 240);
  ok(f.omega === 18, 'release: it falls back at downSpeed');
  for (let i = 0; i < 100; i++) f.update(1 / 240);
  ok(f.angle === 0.5 && f.omega === 0, 'it settles exactly at rest');
  // snap (tap): a tap shorter than the full stroke still moves, then returns
  f.pressed = true; f.update(1 / 240); f.update(1 / 240); f.pressed = false;
  const mid = f.angle; for (let i = 0; i < 100; i++) f.update(1 / 240);
  ok(mid < 0.5 && f.angle === 0.5, 'a short tap flicks part way and returns to rest');
  // rapid toggle: never leaves [up, rest], never NaN
  let inRange = true;
  for (let i = 0; i < 2000; i++) { f.pressed = (i * 7919) % 3 === 0; f.update(1 / 240); if (!(f.angle >= -0.5 - 1e-9 && f.angle <= 0.5 + 1e-9)) inRange = false; }
  ok(inRange, 'rapid random toggling keeps the angle within [up, rest]');
  f.enabled = false; f.pressed = true; for (let i = 0; i < 100; i++) f.update(1 / 240);
  ok(f.angle === 0.5, 'a disabled flipper (tilt) stays down while pressed');
}
for (const id of ['dragon-castle', 'music-stage']) {
  const g = mk(id); g.start(1); launch(g); const ev = events(g);
  g.setFlipper('left', true); g.setFlipper('left', true); g.setFlipper('left', true);
  ok(ev.filter((t) => t === 'flipper').length === 1, `${id}: repeated press events fire one flip`);
  ok(g.flippers.left.pressed && !g.flippers.right.pressed, `${id}: left and right are independent`);
  g.setFlipper('right', true);
  ok(g.flippers.left.pressed && g.flippers.right.pressed, `${id}: both flippers can be held together`);
  g.paused = true; g.setFlipper('left', true);
  ok(!g.flippers.left.pressed, `${id}: input while paused releases the flipper`);
  g.paused = false; g.setFlipper('left', true); g.destroy();
  ok(!g.flippers.left.pressed && !g.flippers.right.pressed && g.state === 'destroyed', `${id}: destroy releases everything`);
  g.setFlipper('left', true);
  ok(!g.flippers.left.pressed, `${id}: a destroyed game ignores input`);
  const g2 = mk(id); g2.setFlipper('left', true);
  ok(!g2.flippers.left.pressed, `${id}: flippers are dead before the game starts (attract)`);
}

// ---- Input (touch / mouse / keyboard) with a stand-in DOM ----
class Target { constructor() { this.l = {}; } addEventListener(t, f) { (this.l[t] ||= new Set()).add(f); } removeEventListener(t, f) { this.l[t]?.delete(f); } fire(t, e = {}) { for (const f of this.l[t] || []) f({ type: t, preventDefault() {}, ...e }); } count() { return Object.values(this.l).reduce((n, s) => n + s.size, 0); } }
globalThis.window = new Target();
function rig() {
  const el = new Target(); el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 800 });
  const log = []; const state = { left: false, right: false, plunger: false };
  const inp = new Input(el, {
    flipper: (s, d) => { log.push(`${s}:${d ? 'down' : 'up'}`); state[s] = d; },
    plunger: (d) => { log.push(`plunger:${d ? 'down' : 'up'}`); state.plunger = d; },
    nudge: (x) => log.push(`nudge:${x}`), any() {},
  });
  return { el, inp, log, state };
}
const touch = (id, x, y) => ({ identifier: id, clientX: x, clientY: y });
{
  const { el, inp, log, state } = rig();
  el.fire('touchstart', { changedTouches: [touch(1, 50, 600)] });
  el.fire('touchstart', { changedTouches: [touch(2, 80, 650)] });          // second finger, same side
  ok(log.join() === 'left:down', 'two fingers on the left: one press');
  el.fire('touchend', { changedTouches: [touch(1, 50, 600)] });
  ok(state.left, 'lifting one of two fingers keeps the flipper up');
  el.fire('touchend', { changedTouches: [touch(2, 80, 650)] });
  ok(!state.left && log.join() === 'left:down,left:up', 'lifting the last finger releases');
  // a touch keeps its side even if the finger slides across the middle
  el.fire('touchstart', { changedTouches: [touch(3, 380, 600)] });
  el.fire('touchmove', { changedTouches: [touch(3, 20, 610)] });
  el.fire('touchend', { changedTouches: [touch(3, 20, 610)] });
  ok(log.slice(-2).join() === 'right:down,right:up', 'a finger sliding to the other half releases the side it pressed');
  // touchcancel (system gesture) releases
  el.fire('touchstart', { changedTouches: [touch(4, 50, 600), touch(5, 350, 600)] });
  el.fire('touchcancel', { changedTouches: [touch(4, 50, 600), touch(5, 350, 600)] });
  ok(!state.left && !state.right, 'touchcancel releases both sides');
  // an end for an unknown touch is ignored (no negative counts)
  el.fire('touchend', { changedTouches: [touch(99, 50, 600)] });
  el.fire('touchstart', { changedTouches: [touch(6, 50, 600)] });
  ok(state.left, 'a stray touchend never leaves a count below zero');
  el.fire('touchend', { changedTouches: [touch(6, 50, 600)] });
  // rapid taps: presses and releases stay paired
  log.length = 0;
  for (let i = 0; i < 50; i++) { el.fire('touchstart', { changedTouches: [touch(10 + i, 50, 600)] }); el.fire('touchend', { changedTouches: [touch(10 + i, 50, 600)] }); }
  ok(log.filter((s) => s === 'left:down').length === 50 && log.filter((s) => s === 'left:up').length === 50 && !state.left, '50 rapid taps: 50 presses, 50 releases, ends released');
  inp.destroy();
}
{
  const { inp, log, state } = rig();
  window.fire('keydown', { key: 'z' }); window.fire('keydown', { key: 'ArrowLeft' });
  ok(log.join() === 'left:down', 'two left keys held: one press');
  window.fire('keyup', { key: 'z' });
  ok(state.left, 'releasing one of two left keys keeps it up');
  window.fire('keydown', { key: 'ArrowLeft', repeat: true });
  ok(log.length === 1, 'auto-repeat keydown is ignored');
  window.fire('keyup', { key: 'ArrowLeft' });
  ok(!state.left, 'releasing the last left key releases');
  window.fire('keyup', { key: 'm' });
  ok(!log.includes('right:up'), 'a keyup with no keydown does nothing');
  // blur releases everything held (app switch / notification)
  window.fire('keydown', { key: 'z' }); window.fire('keydown', { key: 'm' }); window.fire('keydown', { key: ' ' });
  window.fire('blur');
  ok(!state.left && !state.right && !state.plunger, 'window blur releases both flippers and the plunger');
  window.fire('keyup', { key: 'z' });
  ok(!state.left && log.filter((s) => s === 'left:up').length === 2, 'the keyup after a blur does not double-release');
  // disabled (overlay open): presses ignored, but a key held from before still lets go
  window.fire('keydown', { key: 'm' }); inp.enabled = false;
  window.fire('keydown', { key: 'z' });
  ok(!state.left, 'presses are ignored while input is disabled');
  window.fire('keyup', { key: 'm' });
  ok(!state.right, 'a key held before input was disabled still releases');
  // Enter on a focused button activates the button, not the plunger
  inp.enabled = true; log.length = 0;
  window.fire('keydown', { key: 'Enter', target: { tagName: 'BUTTON' } });
  ok(!log.length, 'Enter on a focused button is left to the button');
  // swipe-up nudge
  const { el } = { el: inp.el };
  el.fire('touchstart', { changedTouches: [touch(1, 50, 700)] });
  el.fire('touchmove', { changedTouches: [touch(1, 52, 600)] });
  ok(log.includes('nudge:1'), 'a fast upward swipe on the left nudges right');
  el.fire('touchend', { changedTouches: [touch(1, 52, 600)] });
  const before = window.count(); inp.destroy();
  ok(window.count() < before && el.count() === 0, 'destroy removes every listener');
}
{
  // the real wiring: Input → Game, blur while flipping
  const g = mk('neon-grid'); g.start(1); launch(g);
  const el = new Target(); el.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 800 });
  const inp = new Input(el, { flipper: (s, d) => g.setFlipper(s, d), plunger: (d) => g.setPlunger(d), nudge: (x) => g.nudge(x) });
  el.fire('touchstart', { changedTouches: [touch(1, 50, 600), touch(2, 350, 600)] });
  ok(g.flippers.left.pressed && g.flippers.right.pressed, 'Input → Game: both flippers up');
  window.fire('blur');
  ok(!g.flippers.left.pressed && !g.flippers.right.pressed, 'Input → Game: blur drops both flippers');
  inp.releaseAll(); inp.destroy();
}

// =====================================================================================
// 3) Table switching & clean reset
// =====================================================================================
const snap = (T) => JSON.stringify(T, (k, v) => (typeof v === 'function' ? 'fn' : v));
for (const id of IDS) {
  const before = snap(TABLES[id]);
  const g = mk(id); g.start(1); g.player.extraBalls = 3;
  for (let i = 0; i < 40 * 120; i++) { if (g.plungerBall && i % 240 === 0) g.setPlunger(true); if (i % 240 === 60) g.setPlunger(false); g.setFlipper('left', i % 60 < 8); g.setFlipper('right', (i + 30) % 60 < 8); g.update(1 / 120); }
  g.destroy();
  ok(snap(TABLES[id]) === before, `${id}: playing a game never mutates the shared table definition`);
}
{
  // switch: play table A, destroy, open table B — nothing of A leaks; A's timers never fire
  const a = mk('dragon-castle'); a.start(1); launch(a); step(a, 2);
  a.award(12345); a.addMultiplier(3);
  let firedA = 0; a.after(0.5, () => firedA++);
  const listenersA = a.listeners.size;
  a.destroy();
  const b = mk('music-stage'); b.start(1);
  step(b, 1); a.update(1); step(b, 1);
  ok(firedA === 0, 'switching tables: the old game’s pending timers never fire');
  ok(a.listeners.size === 0 && listenersA >= 0, 'switching tables: the old game drops its listeners');
  ok(b.score === 0 && b.multiplier === 1 && b.ballNumber === 1 && b.balls.length === 1, 'the new table starts clean (score 0, 1X, ball 1, one ball)');
  ok(b.rules && b.rules !== a.rules && b.flippers.left !== a.flippers.left, 'the new table has its own rules state and flippers');
  ok(b.hsKey !== a.hsKey, 'each table keeps its own high-score key');
  const t0 = a.time; a.update(1);
  ok(a.time === t0, 'a destroyed game no longer simulates');
}
for (const id of IDS) {
  // restart mid-game: everything per-game resets, nothing from the old run fires
  const g = mk(id); g.start(1); launch(g); step(g, 1);
  g.award(50000); g.addMultiplier(2); g.player.extraBalls = 2; g.tilt = 2;
  g.addBall(200, 400, 0, 0); g.addBall(250, 400, 0, 0);               // a multiball in progress
  g.ballSave = 5;
  let stale = 0; g.after(0.3, () => stale++);
  const rulesBefore = g.rules;
  g.start(1);
  step(g, 1);
  ok(stale === 0, `${id}: restart cancels timers of the old run`);
  ok(g.score === 0 && g.multiplier === 1 && g.ballNumber === 1 && g.player.extraBalls === 0, `${id}: restart resets score, multiplier, ball, extra balls`);
  ok(g.balls.length === 1 && g.balls[0].mode === 'plunger', `${id}: restart clears the multiball, one ball on the plunger`);
  ok(g.tilt === 0 && !g.tilted && g.ballSave === 0, `${id}: restart clears tilt and ball save`);
  ok(g.rules !== rulesBefore && g.state === 'playing', `${id}: restart builds fresh rules state`);
  ok(g.dropBanks.every((bk) => bk.targets.every((t) => !t.down)) && g.lanes.every((l) => !l.lit), `${id}: restart raises drop targets and clears lanes`);
  ok(g.kickbacks.every((k) => k.lit), `${id}: restart re-lights the kickbacks`);
}
{
  // the high score survives a restart / new Game on the same storage, per table
  const st = memStore();
  const g = new Game(TABLES['neon-grid'], { rng: seeded(), storage: st }); g.start(1);
  g.award(777); g._gameOver();
  const g2 = new Game(TABLES['neon-grid'], { rng: seeded(), storage: st });
  ok(g2.highScore === g.highScore && g2.highScore > 0, 'the high score is kept for the next game of the same table');
  const g3 = new Game(TABLES['music-stage'], { rng: seeded(), storage: st });
  ok(g3.highScore === 0, '…and not shown on another table');
}

// =====================================================================================
// 4) Game state machine
// =====================================================================================
for (const id of IDS) {
  const g = mk(id), ev = events(g);
  ok(g.state === 'attract' && !g.player && g.score === 0, `${id}: Title/attract — no player, no score`);
  const t0 = g.time; step(g, 0.5);
  g.setPlunger(true); step(g, 0.5); g.setPlunger(false);
  ok(g.balls[0].mode === 'plunger' && g.score === 0, `${id}: attract — the plunger does nothing`);
  ok(t0 <= g.time, `${id}: attract — update is harmless`);

  g.start(1);
  ok(g.state === 'playing' && ev.includes('start') && ev.includes('newBall'), `${id}: start → playing, newBall`);
  ok(g.plungerBall && g.ballSaveArmed, `${id}: Launch — ball on the plunger, ball save armed`);
  launch(g);
  ok(!g.plungerBall && g.ball.mode !== 'plunger', `${id}: launch → ball in play`);
  ok(g.ballSave > 0, `${id}: the launch starts the ball save`);

  // Pause / Resume: time and ball freeze, then continue
  g.paused = true; const frozen = JSON.stringify(g.balls.map((b) => [b.x, b.y])), tp = g.time;
  step(g, 1);
  ok(g.time === tp && JSON.stringify(g.balls.map((b) => [b.x, b.y])) === frozen, `${id}: pause freezes time and balls`);
  g.paused = false; step(g, 0.1);
  ok(g.time > tp, `${id}: resume continues the simulation`);

  // Ball save: drain during the save → ballSaved, a new ball, same ball number
  const ballNo = g.ballNumber;
  const b = g.balls.find((x) => x.mode === 'free') || g.ball;
  b.mode = 'free'; b.x = TABLES[id].width / 2; b.y = TABLES[id].drainY + 5; b.vx = 0; b.vy = 200; g.ballSave = 5;
  step(g, 2);
  ok(ev.includes('ballSaved') && !ev.includes('drain') && g.ballNumber === ballNo && g.balls.length >= 1, `${id}: drain under ball save → saved, same ball`);

  // Multiball: an extra ball lost is not a drain; the last one is
  while (g.plungerBall) launch(g);
  g.ballSave = 0; step(g, 0.1);
  g.addBall(TABLES[id].width / 2, TABLES[id].drainY + 5, 0, 200);
  const n0 = ev.length; step(g, 0.5);
  const tail = ev.slice(n0);
  ok(tail.includes('ballLost') && !tail.includes('drain'), `${id}: multiball — losing one of two balls is not a drain`);

  // Ball drain without save → next ball
  const last = g.balls.find((x) => x.mode !== 'gone');
  last.mode = 'free'; last.ramp = null; last.x = TABLES[id].width / 2; last.y = TABLES[id].drainY + 5; last.vx = 0; last.vy = 200; g.ballSave = 0;
  const flipsBefore = g.flippers.left.pressed = true;
  step(g, 0.1);
  ok(ev.includes('drain') && g.ballOver, `${id}: drain without save → drain`);
  ok(!g.flippers.left.pressed && flipsBefore, `${id}: the drain drops held flippers`);
  step(g, 4);
  ok(g.ballNumber === ballNo + 1 && g.plungerBall && !g.ballOver, `${id}: next ball served (ball ${g.ballNumber})`);

  // Game over after the last ball; then restart
  g.player.ball = g.totalBalls;
  const lb = g.ball; lb.mode = 'free'; lb.x = TABLES[id].width / 2; lb.y = TABLES[id].drainY + 5; lb.vy = 200; g.ballSave = 0;
  let over = null; g.on((t, d) => { if (t === 'gameOver') over = d; });
  step(g, 6);
  ok(g.state === 'gameover' && over && typeof over.score === 'number', `${id}: last ball drained → gameover (score ${over?.score})`);
  const tGo = g.time; g.setFlipper('left', true); step(g, 0.5);
  ok(!g.flippers.left.pressed, `${id}: gameover — flippers dead`);
  ok(tGo <= g.time, `${id}: gameover — update still safe`);
  g.start(1);
  ok(g.state === 'playing' && g.score === 0 && g.ballNumber === 1 && g.plungerBall, `${id}: restart from gameover → playing, clean`);
}
{
  // Tilt is a state within a ball: flippers die, the ball drains, the next ball restores them
  const g = mk('dragon-castle'); g.start(1); launch(g);
  for (let i = 0; i < 6 && !g.tilted; i++) g.nudge(1);
  ok(g.tilted && !g.flippers.left.enabled, 'tilt: flippers disabled');
  const b = g.ball; b.mode = 'free'; b.x = 200; b.y = TABLES['dragon-castle'].drainY + 5; b.vy = 200; g.ballSave = 5;
  step(g, 5);
  ok(!g.tilted && g.flippers.left.enabled && g.ballNumber === 2, 'tilt: no ball save, next ball restores the flippers');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
