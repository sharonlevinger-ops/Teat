// Ramp QA: entry continuity, ride smoothness, hidden sections, exit landing, outcome after exit.
import { Game } from '../js/engine/game.js';
import { samplePath } from '../js/engine/geometry.js';
const table = (await import(`../js/tables/${process.argv[2] || 'dragon-castle'}.js`)).default;
let rngS = 11; Math.random = () => ((rngS = (rngS * 16807) % 2147483647) / 2147483647);
const R = {};
const rec = (id) => (R[id] ||= { entries: 0, entryGap: [], entryAngle: [], kinkMax: 0, kinkAt: null, rideT: [], hiddenSegs: 0, popMax: 0,
  exitGap: [], exitWall: 0, outcomes: {}, drainFast: 0, reenter: 0, speedJump: 0 });

// 1) static path checks: kinks (direction change per 10 px) and hidden-section count
const g0 = new Game(table);
for (const r of g0.ramps) {
  const s = rec(r.def.id), L = r.path.length;
  let prev = null, hid = false;
  for (let d = 0; d <= L; d += 5) {
    const a = samplePath(r.path, d), b = samplePath(r.path, Math.min(L, d + 10));
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    if (prev !== null && d < L - 10) {
      let da = Math.abs(ang - prev); if (da > Math.PI) da = 2 * Math.PI - da;
      const deg = da * 180 / Math.PI;
      if (deg > s.kinkMax) { s.kinkMax = +deg.toFixed(1); s.kinkAt = [Math.round(a.x), Math.round(a.y)]; }
    }
    prev = ang;
    const h = !!r.def.hide && r.def.hide.some(([x1, y1, x2, y2]) => a.x > x1 && a.x < x2 && a.y > y1 && a.y < y2);
    if (h && !hid) s.hiddenSegs++;
    hid = h;
  }
  s.length = Math.round(L);
}

// 2) dynamic: flipper sweeps + random play; follow every ramp ride
const ride = new Map();
function watch(g) {
  g.on((t, d) => {
    if (t === 'rampEnter') {
      const b = g.balls.find(x => x.mode === 'ramp' && x.ramp?.r.def.id === d.id && !ride.has(x));
      if (!b) return;
      const s = rec(d.id); s.entries++;
      const st = b.ramp, p0 = samplePath(st.r.path, st.s), p1 = samplePath(st.r.path, st.s + 12);
      const va = Math.atan2(b.pre.vy, b.pre.vx), pa = Math.atan2(p1.y - p0.y, p1.x - p0.x);
      let da = Math.abs(va - pa); if (da > Math.PI) da = 2 * Math.PI - da; s.entryAngle.push(da * 180 / Math.PI);
      ride.set(b, { id: d.id, t0: g.time, last: [b.x, b.y], lastV: 0, hidden: false, hidAt: null, pre: b.pre, first: true });
    }
  });
}
function step(g) {
  for (const b of g.balls) {
    if (b.mode === 'free') b.pre = { x: b.x, y: b.y, vx: b.vx, vy: b.vy };
    const w = ride.get(b);
    if (!w) continue;
    const s = rec(w.id);
    if (b.mode === 'ramp' || b.mode === 'held') {
      if (w.first) { w.first = false; s.entryGap.push(Math.hypot(b.x - w.pre.x, b.y - w.pre.y)); } // visible jump on the first frame
      if (b.hidden && !w.hidden) w.hidAt = [b.x, b.y];
      if (!b.hidden && w.hidden) s.popMax = Math.max(s.popMax, Math.round(Math.hypot(b.x - w.hidAt[0], b.y - w.hidAt[1])));
      w.hidden = b.hidden;
      if (w.lastV && b.rampSpeed && Math.abs(b.rampSpeed - w.lastV) > 120) s.speedJump++;
      w.lastV = b.rampSpeed; w.last = [b.x, b.y];
      continue;
    }
    if (b.mode === 'free' && !w.exited) {
      w.exited = g.time; s.rideT.push(g.time - w.t0);
      s.exitGap.push(Math.hypot(b.x - w.last[0], b.y - w.last[1]));
      // overlapping a wall right after exit?
      const R0 = g.ballRadius;
      for (const sg of g.world.segments) {
        if (!sg.active) continue;
        const dx = sg.bx - sg.ax, dy = sg.by - sg.ay, L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((b.x - sg.ax) * dx + (b.y - sg.ay) * dy) / L2));
        if (Math.hypot(b.x - sg.ax - t * dx, b.y - sg.ay - t * dy) < R0 + sg.r - 2) { s.exitWall++; break; }
      }
    }
    if (w.exited) {
      const dt = g.time - w.exited;
      let out = null;
      if (b.mode === 'gone' || b.y > table.drainY) { out = 'drain'; if (dt < 1.5) s.drainFast++; }
      else if (b.mode === 'ramp') { out = 'ramp:' + b.ramp.r.def.id; if (dt < 0.4) s.reenter++; }
      else if (b.y > 1180 && Object.values(g.flippers).some(f => Math.hypot(b.x - f.x, b.y - f.y) < 100)) out = 'flippers';
      else if (dt > 2.5) out = b.y < 700 ? 'upper' : 'playfield';
      if (out) { s.outcomes[out] = (s.outcomes[out] || 0) + 1; ride.delete(b); }
    }
  }
}
const run = (g, sec, ai) => { for (let i = 0; i < sec * 240; i++) { if (ai) ai(); g._tick(1 / 240); step(g); if (g.state !== 'playing') break; } };

// flipper sweep (every timing, both flippers)
for (const side of ['left', 'right']) for (let x = 0; x < 30; x++) for (let delay = 0; delay < 12; delay++) {
  const g = new Game(table); g.start(1); g.ballSave = 0; watch(g);
  const px = side === 'left' ? 255 + x * 1.5 : 433 - x * 1.5;
  Object.assign(g.ball, { mode: 'free', x: px, y: 1260, vx: 0, vy: 50 });
  run(g, delay / 60); g.setFlipper(side, true); run(g, 0.3); g.setFlipper(side, false); run(g, 5);
}
// plunger: every power
for (let p = 0.1; p <= 1.0001; p += 0.05) for (let k = 0; k < 4; k++) {
  const g = new Game(table); g.start(1); watch(g); g.plungerCharge = p; g.plungerHeld = true; g.setPlunger(false); run(g, 4);
}
// AI games
for (let n = 0; n < 30; n++) {
  const g = new Game(table); g.start(1); watch(g);
  const ai = () => {
    if (g.plungerBall && !g.plungerBall.auto && !g.plungerHeld) { g.plungerCharge = 0.4 + Math.random() * 0.6; g.plungerHeld = true; g.setPlunger(false); }
    for (const side of ['left', 'right']) {
      const f = g.flippers[side], mx = (f.x + f.tipX) / 2, my = (f.y + f.tipY) / 2;
      g.setFlipper(side, g.balls.some(b => b.mode === 'free' && Math.hypot(b.x - mx, b.y - my) < 55 && b.vy > -50) && Math.random() > 0.03);
    }
  };
  run(g, 400, ai);
}

const avg = (a) => (a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : null);
const mx = (a) => (a.length ? +Math.max(...a).toFixed(1) : null);
const out = {};
for (const [id, s] of Object.entries(R)) out[id] = {
  len: s.length, entries: s.entries, entryGapAvg: avg(s.entryGap), entryGapMax: mx(s.entryGap), entryAngleAvg: avg(s.entryAngle), entryAngleMax: mx(s.entryAngle),
  kinkMaxDeg: s.kinkMax, kinkAt: s.kinkAt, rideAvgS: avg(s.rideT), hiddenSegs: s.hiddenSegs, popMaxPx: s.popMax,
  exitGapMax: mx(s.exitGap), exitInWall: s.exitWall, drainWithin1_5s: s.drainFast, reenterQuick: s.reenter, speedJumps: s.speedJump, outcomes: s.outcomes,
};
console.log(JSON.stringify(out, null, 1));
