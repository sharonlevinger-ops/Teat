// Engine physics regression tests (audit fixes): ramp rollback, flipper power curve, ramp entry cone,
// plunger vs. right flipper in multiball, render interpolation.
import { Game } from '../js/engine/game.js';
const load = async (id) => (await import(`../js/tables/${id}.js`)).default;
const store = { get: () => 0, set() {} };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const mk = (T) => { const g = new Game(T, { rng: () => 0.5, storage: store }); g.start(1); return g; };
const step = (g, sec) => { for (let i = 0; i < sec * 240; i++) g.update(1 / 240); };
const music = await load('music-stage');

// 1) ramp shots: made / rolled back / off the lip, and the ride speed follows the shot
function shot(T, id, mul, vx = 0) {
  const r = T.ramps.find((x) => x.id === id), g = mk(T); g.balls = [];
  const e = r.entry, sp = (r.minSpeed ?? 800) * mul;
  const b = g.addBall((e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2 + 1, vx, -sp);
  let out = '?', v0 = 0;
  g.on((ty, d) => { if (d.id !== id) return; if (ty === 'ramp') out = 'made'; if (ty === 'rampFail') out = d.rolledBack ? 'back' : d.side ? 'side' : 'lip'; });
  for (let i = 0; i < 2400 && (out === '?' || (out === 'back' && b.mode === 'ramp')); i++) { g.update(1 / 240); if (b.mode === 'ramp' && !v0) v0 = b.ramp.v0; }
  return { out, v0, b };
}
for (const id of ['guitar', 'pedal']) {
  ok(shot(music, id, 1.05).out === 'made', `${id}: a shot just over minSpeed makes it`);
  const back = shot(music, id, 0.85);
  ok(back.out === 'back' && back.b.mode === 'free' && back.b.vy > 0, `${id}: a shot a little short climbs and rolls back down (free, heading down)`);
  ok(shot(music, id, 0.5).out === 'lip', `${id}: a far too slow shot bounces off the lip`);
}
ok(shot(music, 'guitar', 1.05).v0 < shot(music, 'guitar', 2).v0 - 200, 'guitar: ride speed follows the shot speed (not normalized)');

// 2) flipper power: the shot keeps getting stronger toward the middle of the blade (no flat plateau at the cap)
function flipCurve(T) {
  return [0.15, 0.3, 0.45, 0.6].map((u) => {
    let best = 0;
    for (const drop of [30, 40, 60]) {
      const g = mk(T); g.balls = []; const f = g.flippers.left;
      const cx = f.x + Math.cos(f.rest) * f.length * u, cy = f.y + Math.sin(f.rest) * f.length * u;
      const b = g.addBall(cx, cy - drop, 0, 0); let hit = false, m = 0;
      for (let i = 0; i < 240 && b.mode === 'free'; i++) { if (!hit && Math.hypot(b.x - cx, b.y - cy) < 26) { hit = true; g.setFlipper('left', true); } g.update(1 / 240); if (hit) m = Math.max(m, Math.hypot(b.vx, b.vy)); }
      best = Math.max(best, m);
    }
    return best;
  });
}
for (const id of ['music-stage', 'dragon-castle', 'neon-grid']) {
  const T = await load(id), c = flipCurve(T);
  ok(c.every((v, i) => i === 0 || v > c[i - 1] * 1.1), `${id}: flipper shot rises along the blade (${c.map(Math.round).join(' ')})`);
  ok(c[3] < T.physics.maxSpeed * 0.95, `${id}: the speed cap is only a safety net, not the shot strength`);
}

// 3) entry cone: GUITAR takes shots up the neck, not balls crossing its mouth sideways
ok(shot(music, 'guitar', 1.6, 0).out === 'made', 'guitar: a shot up the neck goes in');
ok(shot(music, 'guitar', 1.0, -900).out === 'side', 'guitar: a ball crossing the mouth sideways glances off the side');

// 4) plunger: the right flipper launches only when nothing else is in play
for (const id of ['music-stage', 'dragon-castle', 'neon-grid']) {
  const g = mk(await load(id));
  g.setFlipper('right', true); step(g, 0.5); g.setFlipper('right', false); step(g, 0.1);
  ok(g.balls[0].mode !== 'plunger', `${id}: alone on the plunger, the right flipper launches`);
  g.serveBall(0); const pb = g.plungerBall; step(g, 0.1);
  g.setFlipper('right', true); step(g, 0.5); g.setFlipper('right', false); step(g, 0.1);
  ok(pb.mode === 'plunger', `${id}: with another ball in play, the right flipper doesn't fire the plunger`);
  g.setPlunger(true); step(g, 0.4); g.setPlunger(false); step(g, 0.1);
  ok(pb.mode !== 'plunger', `${id}: the launch button still launches it`);
}
{ // a ball save while another ball is still up re-serves with auto-launch
  const g = mk(music); g.setPlunger(true); step(g, 0.5); g.setPlunger(false); step(g, 0.3);
  const b = g.balls[0]; b.mode = 'free'; b.x = 350; b.y = music.drainY + 5; b.vy = 100; g.ballSave = 5;
  step(g, 0.1); g.addBall(300, 700, 0, 0); step(g, 1.0);
  ok(g.plungerBall && g.plungerBall.auto > 0, 'ball save during play: the new ball auto-launches');
}

// 5) render interpolation: the drawn position sits between the last two ticks; jumps are not blended
{
  const g = mk(music); g.balls = []; const b = g.addBall(300, 500, 600, 0);
  g.update(1 / 240); g.update(0.5 / 240);
  const p = g.drawPos(b);
  ok(p.x > b.px && p.x < b.x, 'drawPos blends between the previous and current tick');
  b.x += 200; ok(g.drawPos(b) === b, 'a jump of more than 40 px is drawn where the ball is');
  const nb = g.addBall(100, 100, 0, 0); ok(g.drawPos(nb) === nb, 'a ball added this frame is drawn where it is');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
