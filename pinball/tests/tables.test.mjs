// Every table: long bot-played soak. The ball never leaves the cabinet, never ends up inside a
// solid structure, does not get trapped, and the main ramps / holes are reachable.
import test from 'node:test';
import assert from 'node:assert';
import * as L from '../js/layout.js';
const { Physics } = await import('../js/physics.js');

function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export function soak(id, seconds = 1500, seed = 11) {
  L.useTable(id);
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const solids = L.walls.filter((w) => w.closed && w.kind === 'rock').map((w) => w.points);
  const st = { escapes: 0, inside: 0, stuck: 0, rails: {}, holes: {}, drains: 0, bumper: 0, sec: 0, stuckAt: {} };
  const p = new Physics();
  p.handlers.onHit = (t) => { if (t === 'bumper') st.bumper++; };
  p.handlers.onSubstep = (b, px, py) => {
    for (const [name, r] of Object.entries(L.ramps)) {
      const e = r.entry, sp = Math.hypot(b.vx, b.vy), sd = r.side;
      const sideIn = sd && px < sd.x && b.x >= sd.x && b.y > sd.y0 && b.y < sd.y1 && b.vx > 0;
      if (sideIn || (py >= e.y && b.y < e.y && Math.abs(b.x - e.x) < e.w / 2 && b.vy < 0)) {
        if (sp >= r.minSpeed) p.enterRail(b, name, sp); else if ((r.as || name) !== 'orbit') { b.y = e.y + 1; b.vy = Math.abs(b.vy) * 0.35; }
      }
    }
    for (const h of L.holes) {
      if (Math.hypot(b.x - h.x, b.y - h.y) < h.r * 0.95 && Math.hypot(b.vx, b.vy) < 1700 && !(b.noCap > st.sec)) {
        st.holes[h.id] = (st.holes[h.id] || 0) + 1; b.noCap = st.sec + 0.6;
        const o = h.out || [h.x + Math.sign(h.kick.vx) * 4, h.y + Math.sign(h.kick.vy) * 4];
        b.x = o[0]; b.y = o[1]; b.vx = h.kick.vx; b.vy = h.kick.vy;
      }
    }
  };
  p.handlers.onRailExit = (b, n) => { n = L.ramps[n].as || n; st.rails[n] = (st.rails[n] || 0) + 1; };
  const launch = () => { const b = p.addBall(L.PLUNGER.x, L.PLUNGER.y); b.vy = -(1400 + rnd() * 2000); return b; };
  let b = launch(), still = 0;
  const dt = 1 / 60;
  for (let t = 0; t < seconds; t += dt) {
    for (const f of p.flippers) {
      const c = f.cfg;
      if (c.deck) continue; // upper-deck mini flippers share the buttons; the bot watches the main flippers like a player
      const near = p.balls.some((o) => o.mode === 'field' && Math.hypot(o.x - (c.x + Math.cos(c.rest) * c.len * 0.6), o.y - (c.y + Math.sin(c.rest) * c.len * 0.6)) < 55 + rnd() * 20 && (o.vy > 40 || Math.hypot(o.vx, o.vy) < 15));
      p.setFlipper(f.side, near || (f.pressed && rnd() < 0.8));
    }
    p.step(dt); st.sec += dt;
    if (b.mode === 'field') {
      if (b.x < L.FIELD.left - 3 || b.x > L.FIELD.laneOut + 3 || b.y < 20) st.escapes++;
      if (solids.some((q) => inPoly(b.x, b.y, q))) st.inside++;
      const inLane = b.x > L.FIELD.laneIn && b.y > 1150;
      const onFlip = b.y > L.flippers[0].y - 40 && Math.abs(b.x - L.CX) < 150;
      if (Math.hypot(b.vx, b.vy) < 12 && !inLane && !onFlip) {
        still += dt;
        if (still > 2.2) { st.stuck++; const k = Math.round(b.x / 20) * 20 + ',' + Math.round(b.y / 20) * 20; st.stuckAt[k] = (st.stuckAt[k] || 0) + 1; b.vy = -600; b.vx = (rnd() - 0.5) * 400; still = 0; }
      } else still = 0;
      if (onFlip && Math.hypot(b.vx, b.vy) < 15) { /* resting on a flipper: the bot flips */ }
      if (b.y > L.DRAIN_Y && b.x < L.FIELD.laneIn) { st.drains++; p.removeBall(b); b = launch(); }
      else if (inLane && Math.abs(b.vy) < 30) b.vy = -(1400 + rnd() * 2000);
    }
  }
  return st;
}

for (const id of ['ice', 'dragon', 'ocean', 'forest']) {
  test(`table ${id}: no escapes, nothing trapped, features reachable`, () => {
    const st = soak(id);
    console.log(id, JSON.stringify({ ...st, stuckAt: Object.entries(st.stuckAt).sort((a, b) => b[1] - a[1]).slice(0, 5) }));
    assert.equal(st.escapes, 0, 'ball left the cabinet');
    assert.ok(st.inside < 5, 'ball inside a solid structure: ' + st.inside);
    assert.ok(st.stuck < st.sec / 60, 'ball trapped too often: ' + st.stuck);
    for (const r of ['crystal', 'tower', 'orbit', 'launch']) assert.ok(st.rails[r] > 0, `ramp ${r} never reached`);
    assert.ok(st.bumper > 50, 'bumpers rarely hit');
    assert.ok(st.drains > 5, 'balls never drain');
  });
}

test('every table has a complete sound theme', async () => {
  const { THEMES } = await import('../js/audio.js');
  for (const t of L.TABLES) {
    const th = THEMES[t.id];
    assert.ok(th, 'theme for ' + t.id);
    for (const k of ['chords', 'bpm', 'pad', 'lead', 'arp', 'bass', 'drum', 'ambience', 'bumper', 'ramp']) assert.ok(th[k] !== undefined, `${t.id}.${k}`);
    assert.equal(th.arp.length, 8);
  }
});
