// Neon Grid rules smoke tests: quest flow, CORE locks, multiball, wire diverters, AI boss.
import { Game } from '../js/engine/game.js';
const table = (await import('../js/tables/neon-grid.js')).default;
let seed = 5; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // repeatable runs
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const step = (g, sec) => { for (let i = 0; i < sec * 120; i++) g.update(1 / 120); };
function fresh() { // no flippers in these tests: plenty of extra balls keep the game going
  const g = new Game(table); g.start(1); g.player.extraBalls = 30; g.balls[0].mode = 'free'; g.balls[0].x = 280; g.balls[0].y = 700; g.balls[0].vx = g.balls[0].vy = 0; return g;
}
// the ball to shoot: a free one, else the one waiting at the plunger (waits for the next ball if needed)
function ballFor(g) {
  for (let i = 0; i < 2000; i++) {
    const b = g.balls.find((x) => x.mode === 'free') || g.balls.find((x) => x.mode === 'plunger');
    if (b) { if (b.mode === 'plunger') { b.mode = 'free'; b.x = 280; b.y = 700; b.vx = b.vy = 0; } return b; }
    g.update(1 / 120);
  }
  throw new Error('no ball ' + JSON.stringify(g.balls.map((x) => [x.mode, x.x | 0, x.y | 0, x.hold?.t])) + g.state + g.ballOver);
}
const shoot = (g, id) => g.rideRamp(ballFor(g), id, { speed: 900 });
const ride = (g, id, sec = 4) => { shoot(g, id); step(g, sec); };
// rides take as long as the speed says (ramps roll for real): wait until a ball is on the given ride
const until = (g, id, max = 4) => { for (let i = 0; i < max * 120 && !g.balls.some((x) => x.mode === 'ramp' && x.ramp.r.def.id === id); i++) g.update(1 / 120); };

let g = fresh(), s = g.rules;
ride(g, 'loop-r'); ride(g, 'loop-r'); ride(g, 'loop-r');
ok(s.stage === 'firewall', 'three ramps hack the grid -> firewall');
for (const t of g.dropBanks[0].targets) g._onHit('drop', t.seg, 999);
ok(s.stage === 'lock' && s.lockLit, 'firewall down -> lock lit');
ride(g, 'loop-l', 5);
ok(s.locks === 1, 'UPLINK diverts into the CORE and locks');
ok(g.balls.some((b) => b.mode !== 'gone'), 'a new ball is served after the lock');
step(g, 3); ride(g, 'loop-l', 5); ok(s.locks === 2, 'second lock');
step(g, 3); shoot(g, 'loop-l');
{ let most = 0; for (let i = 0; i < 9 * 120; i++) { g.update(1 / 120); most = Math.max(most, g.balls.filter((b) => b.mode !== 'gone' && b.mode !== 'plunger').length); }
  ok(s.stats.mbs >= 1 || most >= 3, 'third UPLINK starts Overdrive multiball with 3 balls'); ok(most >= 3, '...3 balls in play at once'); }

g = fresh(); s = g.rules;
ride(g, 'loop-l', 1.55); shoot(g, 'loop-r'); step(g, 1.5);
const b = g.balls.find((x) => x.mode === 'ramp');
ok(b && b.ramp.r.def.id === 'wire-l', 'UPLINK then DOWNLINK switches onto the wire');
step(g, 5); ok(s.packetLit && s.stats.wires === 1, 'data stream lights the packet');
g._onHit('standup', { owner: g.standups[0] }, 999); ok(!s.packetLit && g.multiplier >= 2, 'mainframe collects the packet (+1X)');

g = fresh(); s = g.rules; s.mb = true; s.superLit = true; s.stage = 'lock';
shoot(g, 'loop-r'); until(g, 'wire-x');
ok(g.balls.some((x) => x.mode === 'ramp' && x.ramp.r.def.id === 'wire-x'), 'super jackpot lit: DOWNLINK rides the HYPERWIRE');
const before = g.score; step(g, 6); ok(g.score - before >= 75000 && !s.superLit, 'HYPERWIRE scores the super jackpot');

g = fresh(); s = g.rules; s.stage = 'boss'; s.bossHP = 10;
ride(g, 'loop-r'); ok(s.stage === 'hack' && s.level === 2 && s.extraLit, 'AI crashed: next level, extra ball lit');
s.stage = 'boss'; s.bossHP = 5; s.extraLit = false; ride(g, 'loop-l', 2.2); ok(s.stage === 'victory', 'second crash: Overload incoming');
const keep = g.balls.find((x) => x.mode !== 'gone'); keep.mode = 'held'; keep.hold = { t: 99 };
step(g, 4); ok(s.stage === 'wizard', 'Overload starts');

g = fresh(); s = g.rules; s.stage = 'lock'; s.lockLit = true; g.tilted = true;
ride(g, 'loop-l', 6); ok(s.locks === 0, 'tilted: nothing locks');

// ---- QA regressions ----
g = fresh(); s = g.rules; g.tilted = true;
ride(g, 'loop-r', 1.6); ok(s.hacks === 0 && s.stats.ramps === 0, 'tilted: a ramp ride advances nothing');

g = fresh(); s = g.rules;
{ const t = g.dropBanks[0].targets[1]; g.dropBanks[0].targets.forEach((x) => g._onHit('drop', x.seg, 999));
  const b = g.balls[0]; b.mode = 'held'; b.hold = { t: 99 }; b.x = (t.def.a[0] + t.def.b[0]) / 2; b.y = (t.def.a[1] + t.def.b[1]) / 2;
  s.hacks = 2; g.emit('ramp', { id: 'loop-r', name: 'DOWNLINK', ball: g.addBall(280, 600) });
  ok(s.stage === 'firewall' && !t.seg.active, 'firewall stage: a target with a ball on it stays down');
  b.x = 280; b.y = 700; step(g, 1.5); ok(t.seg.active, '...and comes up once the ball has gone'); }

g = fresh(); s = g.rules; s.mb = true; s.superLit = true; s.jackpot = 30000;
{ const extra = g.addBall(280, 700); shoot(g, 'loop-r'); extra.mode = 'held'; extra.hold = { t: 99 }; until(g, 'wire-x'); extra.mode = 'free'; extra.hold = null; extra.y = 2000; step(g, 6);
  ok(s.stats.jackpots >= 1 && s.stage === 'boss', 'super jackpot paid even if the multiball ends during the HYPERWIRE ride'); }
// PULSE: a ball rolling down over the three left arrows lights them and relights the used kickback
g = fresh(); s = g.rules;
{ const kL = g.kickbacks.find((k) => k.def.id === 'kickL'); kL.lit = false;
  const b = ballFor(g); b.x = 163; b.y = 572; b.vx = -95; b.vy = 230;
  let lit = 0; for (let i = 0; i < 60; i++) { g.update(1 / 120); lit = Math.max(lit, g.lanes.filter((l) => l.def.group === 'pulse' && l.lit).length); }
  ok(lit === 3 && kL.lit, 'PULSE: rolling over all three arrows relights the left kickback');
  ok(!s.skillArmed || g.lanes.filter((l) => l.def.group === 'top').every((l) => !l.lit), 'PULSE rollovers do not touch N-E-O');
  const sc = g.score; for (const l of g.lanes.filter((l) => l.def.group === 'pulse')) g._laneRollover(l);
  ok(g.score - sc >= 5000, 'PULSE with both kickbacks lit pays the SURGE bonus'); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
