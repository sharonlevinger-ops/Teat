// ============================================================================
//  SKULL APOCALYPSE — Post-Apocalyptic Wasteland table
//  Pure table definition: geometry + rules + artwork. The engine in ../engine
//  knows nothing about skulls, lava or radiation.
// ============================================================================
import { arcPoints } from '../engine/physics.js';

const W = 600, H = 1200, CX = 281;          // CX = centre of the flipper area
const mirror = (x) => 2 * CX - x;

// ---------------------------------------------------------------------------
//  Geometry
// ---------------------------------------------------------------------------
const LANE_X0 = 540, LANE_X1 = 578;
const SKULL = [
  [251, 292], [232, 290], [214, 262], [205, 220], [209, 175], [225, 140], [249, 117], [281, 108],
  [313, 117], [337, 140], [353, 175], [357, 220], [348, 262], [330, 290], [311, 292],
];
const CHAMBER = { x0: 251, x1: 311, y0: 292, y1: 336 };
const LAVA = [[281, 338], [296, 400], [268, 470], [300, 545], [262, 625], [298, 700], [270, 790], [300, 870], [276, 950], [292, 1040], [281, 1120], [284, 1210]];

const INDUSTRIAL_PATH = [[116, 515], [114, 420], [108, 300], [100, 205], [84, 152], [56, 146], [40, 188], [37, 320], [38, 560], [52, 760], [81, 862]];
const HIGHWAY_PATH = INDUSTRIAL_PATH.map(([x, y]) => [mirror(x), y]);

const BUILDINGS = {
  bldL1: [[58, 515], [92, 515], [92, 598], [58, 598]],
  bldL2: [[140, 515], [168, 515], [168, 590], [140, 590]],
  bldR1: [[mirror(92), 515], [mirror(58), 515], [mirror(58), 598], [mirror(92), 598]],
  bldR2: [[mirror(168), 515], [mirror(140), 515], [mirror(140), 590], [mirror(168), 590]],
};

function build(b) {
  // outer playfield: arch + side walls
  const arch = arcPoints(300, 300, 278, Math.PI, Math.PI * 2, 44);
  b.wall([[22, 1240], ...arch, [578, 1215]], { style: 'outer', e: 0.32 });
  // shooter lane
  b.wall([[LANE_X0, 1215], [LANE_X0, 342]], { style: 'rail', e: 0.3 });
  b.wall([[LANE_X0, 1215], [LANE_X1, 1215]], { style: 'none' });
  b.gate('laneGate', LANE_X0, 342, LANE_X1, 312, [-0.62, -0.785]);

  // inlane / outlane guides
  b.wall([[62, 830], [62, 985], [160, 1041]], { style: 'rail', e: 0.25 });
  b.wall([[mirror(62), 830], [mirror(62), 985], [mirror(160), 1041]], { style: 'rail', e: 0.25 });
  b.post('postL', 62, 830, 5); b.post('postR', mirror(62), 830, 5);

  // flippers
  const fl = { len: 88, r0: 12.5, r1: 6.5, rest: 0.52, up: -0.48, upSpeed: 33, downSpeed: 21, e: 0.4 };
  b.flipper('flipL', Object.assign({ x: 171, y: 1062, side: 'L' }, fl));
  b.flipper('flipR', Object.assign({ x: mirror(171), y: 1062, side: 'R' }, fl));

  // slingshots (scrap-steel)
  b.sling('slingL', [100, 875], [148, 1003], [100, 975]);
  b.sling('slingR', [mirror(100), 875], [mirror(148), 1003], [mirror(100), 975]);

  // cyborg skull boss + mouth chamber
  b.block('skull', SKULL, { e: 0.45 });
  b.wall([[CHAMBER.x0, 292], [CHAMBER.x0, 334]], { style: 'none', e: 0.2 });
  b.wall([[CHAMBER.x1, 292], [CHAMBER.x1, 334]], { style: 'none', e: 0.2 });
  b.hole('mouth', { x0: CHAMBER.x0 + 2, x1: CHAMBER.x1 - 2, y0: 294, y1: 332, open: false, holdX: CX, holdY: 312 });
  // WARNING drop targets guard the mouth
  b.drop('drop1', 252, 338, 270, 338);
  b.drop('drop2', 272, 338, 290, 338);
  b.drop('drop3', 292, 338, 310, 338);

  // gear spinners beside the skull
  b.spinner('gearL', 118, 205, 30);
  b.spinner('gearR', 444, 205, 30);

  // radiation barrel pop bumpers
  b.bumper('barrel1', 176, 405, 22);
  b.bumper('barrel2', 386, 405, 22);
  b.bumper('barrel3', 94, 318, 21);

  // biohazard standup targets
  b.target('bio1', 70, 700, 95, 657);
  b.target('bio2', mirror(70), 700, mirror(95), 657);
  b.target('bio3', 190, 345, 222, 372);

  // ruined buildings (scoring walls, also funnel the ramps)
  for (const [id, pts] of Object.entries(BUILDINGS)) b.block(id, pts);

  // wire ramps
  b.ramp('industrial', { mouth: [92, 515, 140, 515], path: INDUSTRIAL_PATH, minSpeed: 620, speed: 1400, exitSpeed: 480, style: 'pipe' });
  b.ramp('highway', { mouth: [mirror(140), 515, mirror(92), 515], path: HIGHWAY_PATH, minSpeed: 620, speed: 1750, exitSpeed: 760, style: 'road' });

  // orbit deflectors: balls rolling down the side walls are kicked back into play
  b.wall([[22, 392], [58, 440]], { style: 'rail', e: 0.55, kind: 'wall' });
  b.wall([[LANE_X0, 392], [LANE_X0 - 34, 440]], { style: 'rail', e: 0.55, kind: 'wall' });

  // statues (angel figures) as wall bumps
  b.wall([[22, 640], [36, 670], [22, 702]], { style: 'none', e: 0.5 });
  b.wall([[LANE_X0, 650], [LANE_X0 - 14, 680], [LANE_X0, 712]], { style: 'none', e: 0.5 });

  // rollovers
  b.rollover('outL', 42, 905, 13);
  b.rollover('inL', 81, 905, 13);
  b.rollover('inR', mirror(81), 905, 13);
  b.rollover('outR', mirror(42), 905, 13);
  b.rollover('kickback', 42, 1010, 14);
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------
const SURVIVAL = [{ t: 0, m: 1 }, { t: 20, m: 2 }, { t: 45, m: 3 }, { t: 80, m: 5 }];
const fmt = (n) => n.toLocaleString('en-US');

const rules = {
  ballSaveSecs: 10,
  tiltPerNudge: 34,

  init(g) {
    g.vars = {
      kickback: true, locks: 0, meltdownReady: false, multiball: false, mbName: '',
      jackpot: 2_000_000, nuclearLevel: 0, eye: 0, mouthGlow: 0, survivalT: 0, survivalIdx: 0,
      combo: { last: null, t: -99, n: 0 }, comboLit: null,
      stats: { ramps: 0, bio: 0, drops: 0, blds: 0, spins: 0 },
      dropResetPending: false,
    };
  },

  ballStart(g) {
    const v = g.vars;
    v.survivalT = 0; v.survivalIdx = 0; g.mult = 1;
    v.stats = { ramps: 0, bio: 0, drops: 0, blds: 0, spins: 0 };
    v.combo = { last: null, t: -99, n: 0 }; v.comboLit = null;
  },

  update(g, dt) {
    const v = g.vars;
    v.eye = Math.max(0, v.eye - dt * 1.6);
    // SURVIVAL MODE: keeping a ball alive climbs the multiplier
    const live = g.balls.some((b) => b.x < LANE_X0 && !b.dead);
    if (live && !g.tilted) {
      v.survivalT += dt;
      const next = SURVIVAL[v.survivalIdx + 1];
      if (next && v.survivalT >= next.t) {
        v.survivalIdx++; g.mult = next.m;
        g.sfx.play('mult'); g.flash('#38f8e0', 0.3);
        g.message(['SURVIVAL', 'MULTIPLIER ' + next.m + 'X'], 2, { prio: 4 });
      }
    }
    if (v.comboLit && g.time - v.combo.t > 5) v.comboLit = null;
    // mouth open = all WARNING drops down
    const drops = ['drop1', 'drop2', 'drop3'].map((id) => g.el[id]);
    g.el.mouth.open = drops.every((d) => d.down);
    if (v.dropResetPending) tryResetDrops(g);
  },

  hit(g, el, ball, speed) {
    const v = g.vars, S = v.stats;
    switch (el.kind) {
      case 'bumper': g.addScore(5130); break;
      case 'sling': g.addScore(1010); break;
      case 'drop': {
        g.addScore(15000); S.drops++;
        const all = ['drop1', 'drop2', 'drop3'].every((id) => g.el[id].down);
        if (all) {
          g.addScore(50000); v.eye = 1; g.sfx.play('skull'); g.shake(6);
          g.message(['SKULL MOUTH', v.meltdownReady ? 'OPEN - MELTDOWN!' : 'OPEN - LOCK ' + (v.locks + 1)], 2, { prio: 4 });
        }
        break;
      }
      case 'target': {
        g.addScore(25000); S.bio++;
        if (!el.lit) {
          el.lit = true;
          const bios = ['bio1', 'bio2', 'bio3'].map((id) => g.el[id]);
          if (bios.every((t) => t.lit)) {
            v.nuclearLevel++;
            const pts = g.addScore(1_000_000 + 250_000 * (v.nuclearLevel - 1));
            g.sfx.play('jackpot'); g.flash('#b6ff3a', 0.5); g.shake(10);
            g.sparks(ball.x, ball.y, '#d6ff4a', 30, 420);
            g.message(['NUCLEAR JACKPOT', fmt(pts)], 2.6, { blink: true, prio: 6, color: '#d6ff4a' });
            bios.forEach((t) => (t.lit = false));
            if (!v.multiball && !v.meltdownReady) {
              v.meltdownReady = true;
              g.after(2.7, () => g.message(['MELTDOWN READY', 'SHOOT THE SKULL'], 2.2, { prio: 4 }));
            }
          }
        }
        break;
      }
      case 'block':
        if (el.id === 'skull') { g.addScore(2500); v.eye = Math.max(v.eye, 0.7); break; }
        g.addScore(7500); S.blds++;
        if (!el.lit) {
          el.lit = true;
          const blds = Object.keys(BUILDINGS).map((id) => g.el[id]);
          if (blds.every((x) => x.lit)) {
            blds.forEach((x) => (x.lit = false));
            g.addScore(250000);
            const was = v.kickback; v.kickback = true;
            g.message(['CITY SCAVENGED', was ? '+250,000' : 'KICKBACK LIT'], 2, { prio: 4 });
            g.sfx.play('mult');
          }
        }
        break;
      default: break;
    }
  },

  spinnerTick(g, s) { g.addScore(2500); g.vars.stats.spins++; },

  rollover(g, s, b) {
    const v = g.vars;
    if (s.id === 'inL' || s.id === 'inR') g.addScore(5000);
    else if (s.id === 'outL' || s.id === 'outR') g.addScore(25000);
    else if (s.id === 'kickback' && v.kickback && !g.tilted && b.vy > 0) {
      v.kickback = false;
      b.y = 990; b.vx = 0; b.vy = -1750;
      g.sfx.play('kickback'); g.shake(8); g.flash('#ff7a1a', 0.2);
      g.message(['STATUE', 'KICKBACK!'], 1.5, { prio: 5 });
    }
  },

  rampComplete(g, r, b) {
    const v = g.vars;
    v.stats.ramps++;
    const base = r.id === 'highway' ? 100000 : 75000;
    let pts = g.addScore(base);
    // SCAVENGER COMBO: alternate Highway <-> Industrial within 5 seconds
    if (v.combo.last && v.combo.last !== r.id && g.time - v.combo.t < 5) {
      v.combo.n++;
      const c = g.addScore(250000 * v.combo.n);
      g.sfx.play('jackpot'); g.flash('#ffb020', 0.25);
      g.message(['SCAVENGER COMBO x' + (v.combo.n + 1), fmt(c)], 2, { prio: 5, color: '#ffc240' });
    } else {
      v.combo.n = 0;
      g.message([r.id === 'highway' ? 'HIGHWAY OVERPASS' : 'INDUSTRIAL RAMP', fmt(pts)], 1.4, { prio: 2 });
    }
    v.combo.last = r.id; v.combo.t = g.time;
    v.comboLit = r.id === 'highway' ? 'industrial' : 'highway';
    g.el[v.comboLit].lit = true; r.lit = false;
  },

  hole(g, hole, b) {
    if (hole.id !== 'mouth') return false;
    const v = g.vars;
    v.eye = 1; g.sfx.play('skull'); g.shake(10);
    if (v.multiball) {
      const pts = g.addScore(v.jackpot); v.jackpot += 500000;
      g.sfx.play('jackpot'); g.flash('#ff2a2a', 0.4);
      g.message(['SKULL JACKPOT', fmt(pts)], 2.2, { blink: true, prio: 7, color: '#ff5050' });
      g.holdBall(b, hole, 0.7, ejectFromMouth);
      return true;
    }
    if (v.meltdownReady) {
      v.meltdownReady = false;
      startMultiball(g, b, hole, 'NUCLEAR MELTDOWN');
      return true;
    }
    v.locks++;
    g.addScore(500000);
    if (v.locks >= 3) {
      v.locks = 0;
      startMultiball(g, b, hole, 'DOOMSDAY');
      return true;
    }
    g.sfx.play('lock');
    g.message(['SKULL LOCK', v.locks + ' / 3'], 1.8, { prio: 5 });
    g.holdBall(b, hole, 1.4, ejectFromMouth, () => { v.dropResetPending = true; });
    return true;
  },

  multiballEnd(g) {
    const v = g.vars;
    if (!v.multiball) return;
    v.multiball = false; v.jackpot = 2_000_000;
    v.dropResetPending = true;
    g.message([v.mbName, 'MULTIBALL OVER'], 1.8, { prio: 4 });
  },

  bonus(g) {
    const s = g.vars.stats, m = g.mult;
    const items = [
      { label: 'RAMPS x' + s.ramps, value: s.ramps * 25000 },
      { label: 'RADIATION x' + s.bio, value: s.bio * 10000 },
      { label: 'RUINS x' + s.blds, value: s.blds * 7500 + s.drops * 5000 },
      { label: 'GEARS x' + s.spins, value: s.spins * 300 },
    ].filter((i) => i.value > 0);
    if (m > 1 && items.length) items.push({ label: 'SURVIVAL BONUS ' + m + 'X', value: items.reduce((a, i) => a + i.value, 0) * (m - 1) });
    return items;
  },
};

function ejectFromMouth() { return { x: CX + (Math.random() - 0.5) * 10, y: 322, vx: (Math.random() - 0.5) * 380, vy: 430 }; }

function tryResetDrops(g) {
  const v = g.vars;
  if (v.multiball) { v.dropResetPending = false; return; }
  const busy = g.balls.some((b) => b.x > CHAMBER.x0 - 14 && b.x < CHAMBER.x1 + 14 && b.y > 280 && b.y < 360);
  if (busy) return;
  v.dropResetPending = false;
  ['drop1', 'drop2', 'drop3'].forEach((id) => { const d = g.el[id]; d.down = false; d.active = true; });
}

function startMultiball(g, b, hole, name) {
  const v = g.vars;
  v.multiball = true; v.mbName = name; v.jackpot = 2_000_000;
  g.sfx.play('multiball'); g.shake(16); g.flash(name === 'DOOMSDAY' ? '#ff2a2a' : '#b6ff3a', 0.8);
  g.message([name, 'MULTIBALL'], 3, { blink: true, prio: 8, color: name === 'DOOMSDAY' ? '#ff5050' : '#d6ff4a' });
  g.holdBall(b, hole, 2.0, ejectFromMouth);
  for (let i = 0; i < 2; i++) {
    g.after(2.6 + i * 0.8, () => {
      if (!v.multiball || g.state !== 'play') return;
      const e = ejectFromMouth(); g.addBall(e.x, e.y, e.vx, e.vy); g.sfx.play('launch'); g.shake(5);
    });
  }
  g.ballSaveUntil = g.time + 15;
}

// ---------------------------------------------------------------------------
//  Artwork
// ---------------------------------------------------------------------------
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function pathPoly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); }
function smoothPath(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; ctx.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); }
  const l = pts[pts.length - 1]; ctx.lineTo(l[0], l[1]);
}
function offsetPath(pts, d) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
    let tx = c[0] - a[0], ty = c[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    return [p[0] - ty * d, p[1] + tx * d];
  });
}
function rivet(ctx, x, y, r = 2.2) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 0.2, x, y, r);
  g.addColorStop(0, '#f4f1ea'); g.addColorStop(0.5, '#8d8a84'); g.addColorStop(1, '#2b2926');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
}
function trefoil(ctx, x, y, r, color, bg) {
  ctx.save(); ctx.translate(x, y);
  if (bg) { ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(0, 0, r * 1.15, 0, 7); ctx.fill(); }
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const a0 = -Math.PI / 2 + i * (Math.PI * 2 / 3) - 0.52, a1 = a0 + 1.04;
    ctx.beginPath(); ctx.arc(0, 0, r, a0, a1); ctx.arc(0, 0, r * 0.3, a1, a0, true); ctx.closePath(); ctx.fill();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, 7); ctx.fill();
  ctx.restore();
}
function warnTriangle(ctx, x, y, s, fill, lit) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.92, s * 0.65); ctx.lineTo(-s * 0.92, s * 0.65); ctx.closePath();
  if (lit) { ctx.shadowColor = fill; ctx.shadowBlur = 12; }
  ctx.fillStyle = fill; ctx.fill(); ctx.shadowBlur = 0;
  ctx.lineWidth = s * 0.14; ctx.strokeStyle = '#2a1d08'; ctx.stroke();
  ctx.fillStyle = '#1b1406'; ctx.fillRect(-s * 0.07, -s * 0.45, s * 0.14, s * 0.62); ctx.beginPath(); ctx.arc(0, s * 0.37, s * 0.09, 0, 7); ctx.fill();
  ctx.restore();
}
function insert(ctx, x, y, r, color, on, label) {
  ctx.save();
  if (on) { ctx.shadowColor = color; ctx.shadowBlur = r * 1.8; }
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
  g.addColorStop(0, on ? '#ffffff' : 'rgba(255,255,255,0.25)'); g.addColorStop(0.35, on ? color : shade(color, 0.32)); g.addColorStop(1, on ? shade(color, 0.6) : shade(color, 0.16));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.shadowBlur = 0; ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.stroke();
  if (label) { ctx.fillStyle = on ? '#08201e' : 'rgba(220,255,250,0.55)'; ctx.font = `bold ${r * 0.8}px Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, x, y + 0.5); }
  ctx.restore();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16); const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  return `rgb(${Math.round(r * k)},${Math.round(gg * k)},${Math.round(b * k)})`;
}
function arrowInsert(ctx, x, y, s, color, on) {
  ctx.save(); ctx.translate(x, y);
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.75, s * 0.1); ctx.lineTo(s * 0.28, s * 0.1); ctx.lineTo(s * 0.28, s); ctx.lineTo(-s * 0.28, s); ctx.lineTo(-s * 0.28, s * 0.1); ctx.lineTo(-s * 0.75, s * 0.1); ctx.closePath();
  if (on) { ctx.shadowColor = color; ctx.shadowBlur = 16; }
  ctx.fillStyle = on ? color : shade(color, 0.28); ctx.fill(); ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}

// --- static layer -----------------------------------------------------------
function drawStatic(ctx, g) {
  const R = rng(1337);
  // cabinet wood
  const wood = ctx.createLinearGradient(0, 0, W, 0);
  wood.addColorStop(0, '#3a2212'); wood.addColorStop(0.03, '#6b4222'); wood.addColorStop(0.06, '#2e1a0d');
  wood.addColorStop(0.94, '#2e1a0d'); wood.addColorStop(0.97, '#6b4222'); wood.addColorStop(1, '#3a2212');
  ctx.fillStyle = wood; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
  for (let i = 0; i < 70; i++) { const x = R() * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 6, 300, x - 6, 800, x + 3, H); ctx.stroke(); }

  // playfield clip
  ctx.save();
  ctx.beginPath(); ctx.moveTo(22, H); ctx.lineTo(22, 300); ctx.arc(300, 300, 278, Math.PI, 0); ctx.lineTo(578, H); ctx.closePath(); ctx.clip();

  // cracked wasteland ground
  const bg = ctx.createRadialGradient(CX, 640, 60, CX, 600, 720);
  bg.addColorStop(0, '#8a5528'); bg.addColorStop(0.45, '#5d3a1c'); bg.addColorStop(1, '#22150b');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 1800; i++) {
    const x = R() * W, y = R() * H, r = 1 + R() * 7;
    ctx.fillStyle = R() < 0.5 ? `rgba(20,10,4,${0.05 + R() * 0.12})` : `rgba(210,150,90,${0.03 + R() * 0.07})`;
    ctx.beginPath(); ctx.ellipse(x, y, r, r * (0.5 + R()), R() * 3, 0, 7); ctx.fill();
  }
  // crack network (dried earth plates)
  for (let i = 0; i < 95; i++) {
    let x = R() * W, y = 60 + R() * (H - 80), a = R() * Math.PI * 2;
    const n = 5 + (R() * 9) | 0, pts = [[x, y]];
    for (let k = 0; k < n; k++) { a += (R() - 0.5) * 1.3; const l = 10 + R() * 26; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push([x, y]); }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    pathPoly(ctx, pts); ctx.strokeStyle = 'rgba(255,190,120,0.10)'; ctx.lineWidth = 3.4; ctx.stroke();
    pathPoly(ctx, pts); ctx.strokeStyle = `rgba(18,8,3,${0.55 + R() * 0.35})`; ctx.lineWidth = 0.8 + R() * 1.8; ctx.stroke();
  }

  // lava canyon (static glow; animated flow drawn per frame)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  smoothPath(ctx, LAVA); ctx.strokeStyle = '#140804'; ctx.lineWidth = 34; ctx.stroke();
  ctx.save(); ctx.shadowColor = '#ff4a00'; ctx.shadowBlur = 26;
  smoothPath(ctx, LAVA); ctx.strokeStyle = '#c83a06'; ctx.lineWidth = 16; ctx.stroke(); ctx.restore();
  smoothPath(ctx, LAVA); ctx.strokeStyle = '#ff8a1c'; ctx.lineWidth = 8; ctx.stroke();
  // side branches
  const branches = [[[296, 400], [340, 430], [372, 470]], [[262, 625], [220, 650], [190, 700]], [[298, 700], [345, 730], [380, 790]], [[270, 790], [225, 820], [205, 860]], [[300, 870], [340, 900]]];
  for (const br of branches) {
    smoothPath(ctx, br); ctx.strokeStyle = '#140804'; ctx.lineWidth = 12; ctx.stroke();
    smoothPath(ctx, br); ctx.strokeStyle = '#e0560c'; ctx.lineWidth = 4; ctx.stroke();
  }
  // ash vignette
  const vg = ctx.createRadialGradient(CX, 650, 200, CX, 650, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  // ruined city skyline around the skull
  drawRuins(ctx, R);
  // drain crater
  const cr = ctx.createRadialGradient(CX, 1160, 8, CX, 1160, 95);
  cr.addColorStop(0, '#000'); cr.addColorStop(0.45, '#120a06'); cr.addColorStop(0.8, 'rgba(60,30,12,0.6)'); cr.addColorStop(1, 'rgba(60,30,12,0)');
  ctx.fillStyle = cr; ctx.beginPath(); ctx.ellipse(CX, 1160, 100, 80, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(10,5,2,0.8)'; ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; ctx.beginPath(); ctx.moveTo(CX + Math.cos(a) * 40, 1160 + Math.sin(a) * 32); ctx.lineTo(CX + Math.cos(a) * (85 + R() * 30), 1160 + Math.sin(a) * (70 + R() * 20)); ctx.stroke(); }

  // apron swirls (psychedelic ornament like the cabinet art)
  drawSwirls(ctx, 22, 1062, 150, 160, R);
  drawSwirls(ctx, 412, 1062, 128, 160, R);

  // shooter lane floor
  ctx.fillStyle = '#1b1512'; ctx.fillRect(LANE_X0, 330, LANE_X1 - LANE_X0, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  for (let y = 360; y < H; y += 22) { ctx.beginPath(); ctx.moveTo(LANE_X0, y); ctx.lineTo(LANE_X1, y); ctx.stroke(); }
  ctx.save(); ctx.translate(559, 900); ctx.rotate(-Math.PI / 2);
  ctx.font = 'bold 20px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,120,30,0.55)'; ctx.fillText('LAUNCH ▶', 0, 0); ctx.restore();

  // static inserts (unlit). Lit state drawn in dynamic layer.
  ctx.font = 'bold 9px Arial, sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,220,160,0.55)';
  ctx.fillText('INDUSTRIAL', 116, 672); ctx.fillText('HIGHWAY', mirror(116), 672);
  ctx.save(); ctx.translate(30, 930); ctx.rotate(-Math.PI / 2); ctx.fillText('KICKBACK', 0, 0); ctx.restore();
  ctx.fillText('SURVIVAL', CX, 985);
  ctx.fillText('SHOOT AGAIN', CX, 1083);

  // statues
  drawStatue(ctx, 40, 672, 1);
  drawStatue(ctx, 520, 690, -1);

  // slings (static plates)
  for (const id of ['slingL', 'slingR']) drawSlingPlate(ctx, g.el[id]);

  // skull boss
  drawSkull(ctx, R);

  // walls / rails
  for (const w of g.builder.walls) drawRail(ctx, w);
  ctx.restore();

  // cabinet inner edge shadow
  ctx.save();
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath(); ctx.moveTo(22, H); ctx.lineTo(22, 300); ctx.arc(300, 300, 278, Math.PI, 0); ctx.lineTo(578, H); ctx.stroke();
  ctx.restore();
}

function drawRail(ctx, w) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const outer = w.style === 'outer';
  pathPoly(ctx, w.pts); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = outer ? 9 : 8; ctx.stroke();
  pathPoly(ctx, w.pts); ctx.strokeStyle = outer ? '#6b5a4c' : '#7f8288'; ctx.lineWidth = outer ? 5 : 5; ctx.stroke();
  pathPoly(ctx, w.pts); ctx.strokeStyle = outer ? 'rgba(255,200,150,0.35)' : 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}

function drawBuilding(ctx, x, y, w, h, R, opts = {}) {
  // isometric-ish ruined tower: front face + side face + broken top
  const side = opts.side ?? 8;
  ctx.fillStyle = opts.dark || '#3a3634';
  ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w + side, y - side * 0.7); ctx.lineTo(x + w + side, y + h - side * 0.7); ctx.lineTo(x + w, y + h); ctx.fill();
  const fg = ctx.createLinearGradient(x, y, x + w, y + h);
  fg.addColorStop(0, opts.light || '#8c8680'); fg.addColorStop(1, opts.mid || '#4f4a46');
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(x, y + h);
  const steps = 4; ctx.lineTo(x, y + R() * 6);
  for (let i = 1; i <= steps; i++) ctx.lineTo(x + (w * i) / steps, y + R() * 10 - (i % 2) * 3);
  ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.stroke();
  // windows
  for (let wy = y + 10; wy < y + h - 6; wy += 8) for (let wx = x + 3; wx < x + w - 4; wx += 6) {
    const r = R();
    ctx.fillStyle = r < 0.08 ? 'rgba(255,150,40,0.85)' : r < 0.6 ? 'rgba(15,12,10,0.85)' : 'rgba(60,55,50,0.7)';
    ctx.fillRect(wx, wy, 3, 4);
  }
}

function drawRuins(ctx, R) {
  // background towers beside the skull (decor, ball rolls "over" the printed art)
  drawBuilding(ctx, 160, 258, 26, 70, R); drawBuilding(ctx, 186, 286, 18, 42, R);
  drawBuilding(ctx, 362, 262, 22, 72, R); drawBuilding(ctx, 384, 290, 26, 44, R);
  drawBuilding(ctx, 470, 250, 20, 50, R); drawBuilding(ctx, 64, 236, 18, 40, R);
  drawBuilding(ctx, 360, 520, 22, 40, R, { light: '#6d655e' }); drawBuilding(ctx, 186, 528, 20, 34, R, { light: '#6d655e' });
  // scrap: wrecked cars
  const car = (x, y, a) => { ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#4a3a2e'; ctx.fillRect(-12, -6, 24, 12); ctx.fillStyle = '#2a201a'; ctx.fillRect(-6, -5, 11, 10); ctx.fillStyle = '#7a3a1a'; ctx.fillRect(-12, -6, 4, 12); ctx.restore(); };
  car(214, 760, 0.6); car(370, 820, -0.4); car(160, 470, 1.2); car(420, 950, 0.2); car(244, 600, -1.1);
}

function drawSwirls(ctx, x, y, w, h, R) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const cols = ['#8a3cff', '#2ad1c6', '#ff6a2a', '#d4ff3a', '#ff3aa8', '#3a7bff'];
  ctx.fillStyle = '#1c1020'; ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 26; i++) {
    const cx = x + R() * w, cy = y + R() * h, r0 = 6 + R() * 26, c = cols[(R() * cols.length) | 0];
    ctx.strokeStyle = c; ctx.globalAlpha = 0.55; ctx.lineWidth = 2 + R() * 3;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.2) { const r = r0 * (1 - a / (Math.PI * 5.5)); const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; a === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.restore();
}

function drawStatue(ctx, x, y, dir) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  const stone = ctx.createLinearGradient(-20, -50, 20, 50); stone.addColorStop(0, '#b9b8ae'); stone.addColorStop(1, '#4e504c');
  // wings
  ctx.fillStyle = '#6f716b';
  ctx.beginPath(); ctx.moveTo(-4, -28); ctx.quadraticCurveTo(-30, -60, -26, -10); ctx.quadraticCurveTo(-22, 10, -8, 8); ctx.closePath(); ctx.fill();
  // robe
  ctx.fillStyle = stone;
  ctx.beginPath(); ctx.moveTo(-6, -26); ctx.quadraticCurveTo(10, -30, 12, -10); ctx.lineTo(16, 42); ctx.quadraticCurveTo(0, 48, -14, 42); ctx.lineTo(-10, -8); ctx.closePath(); ctx.fill();
  // head
  ctx.beginPath(); ctx.arc(2, -34, 8, 0, 7); ctx.fill();
  // cracks + moss
  ctx.strokeStyle = 'rgba(20,20,18,0.7)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(4, -20); ctx.lineTo(-2, 0); ctx.lineTo(6, 14); ctx.lineTo(0, 34); ctx.stroke();
  ctx.fillStyle = 'rgba(90,130,60,0.5)'; ctx.beginPath(); ctx.ellipse(-6, 36, 10, 4, 0, 0, 7); ctx.fill();
  ctx.restore();
}

function drawSlingPlate(ctx, s) {
  const [a, b, c] = s.tri;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath();
  const gr = ctx.createLinearGradient(a[0], a[1], b[0], b[1]);
  gr.addColorStop(0, '#7a4a2a'); gr.addColorStop(0.5, '#5a3520'); gr.addColorStop(1, '#3b2416');
  ctx.fillStyle = gr; ctx.fill();
  ctx.clip();
  // hazard stripes
  ctx.strokeStyle = 'rgba(240,190,40,0.55)'; ctx.lineWidth = 5;
  for (let k = -200; k < 200; k += 14) { ctx.beginPath(); ctx.moveTo(a[0] + k, a[1] - 40); ctx.lineTo(a[0] + k + 80, a[1] + 140); ctx.stroke(); }
  // rust blotches
  ctx.fillStyle = 'rgba(150,60,20,0.45)';
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(c[0] + (b[0] - c[0]) * Math.random(), a[1] + (c[1] - a[1]) * Math.random(), 4 + Math.random() * 6, 0, 7); ctx.fill(); }
  ctx.restore();
  ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath(); ctx.stroke();
  rivet(ctx, (a[0] + c[0]) / 2 + (s.tri[1][0] > a[0] ? 6 : -6), (a[1] + c[1]) / 2);
  rivet(ctx, (b[0] + c[0]) / 2, (b[1] + c[1]) / 2 - 6);
}

function drawSkull(ctx, R) {
  ctx.save();
  // pipes / antennas from the helmet toward the corners
  ctx.lineCap = 'round';
  for (const [x0, y0, x1, y1] of [[220, 150, 150, 120], [342, 150, 412, 120], [214, 190, 160, 168], [348, 190, 402, 168]]) {
    ctx.strokeStyle = '#1d1b1a'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = '#7d7871'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, y0 - 2); ctx.lineTo(x1, y1 - 2); ctx.stroke();
  }
  // dark backing shadow
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.beginPath(); ctx.ellipse(CX + 6, 206, 84, 98, 0, 0, 7); ctx.fill();
  // cranium
  pathPoly(ctx, SKULL); ctx.closePath();
  const bone = ctx.createRadialGradient(CX - 25, 150, 10, CX, 200, 110);
  bone.addColorStop(0, '#e6e1d6'); bone.addColorStop(0.45, '#a6a097'); bone.addColorStop(0.85, '#5c5853'); bone.addColorStop(1, '#2b2927');
  ctx.fillStyle = bone; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = '#171514'; ctx.stroke();
  // cyborg metal helmet plate (top half)
  ctx.save(); pathPoly(ctx, SKULL); ctx.closePath(); ctx.clip();
  const metal = ctx.createLinearGradient(0, 100, 0, 175);
  metal.addColorStop(0, '#d8dde2'); metal.addColorStop(0.5, '#6f767d'); metal.addColorStop(1, '#3b4045');
  ctx.fillStyle = metal; ctx.beginPath(); ctx.moveTo(200, 100); ctx.lineTo(362, 100); ctx.lineTo(362, 168); ctx.quadraticCurveTo(CX, 150, 200, 168); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1a1c1e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(200, 168); ctx.quadraticCurveTo(CX, 150, 362, 168); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(CX, 105); ctx.lineTo(CX, 158); ctx.stroke();
  for (let x = 214; x <= 350; x += 17) rivet(ctx, x, 162 - Math.abs(x - CX) * 0.08, 2.3);
  for (let y = 116; y < 156; y += 12) { rivet(ctx, CX - 6, y, 1.8); rivet(ctx, CX + 6, y, 1.8); }
  // cracks
  ctx.strokeStyle = 'rgba(10,8,6,0.8)'; ctx.lineWidth = 1.3;
  for (const c of [[[300, 112], [306, 130], [298, 146], [310, 168], [302, 186]], [[232, 210], [244, 228], [236, 246]], [[330, 220], [340, 236], [334, 258]], [[250, 128], [258, 146], [252, 160]]]) { pathPoly(ctx, c); ctx.stroke(); }
  ctx.restore();
  // eye sockets (dark), glow drawn dynamically
  ctx.fillStyle = '#0b0606';
  ctx.beginPath(); ctx.ellipse(CX - 27, 200, 22, 18, 0.12, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(CX + 27, 200, 22, 18, -0.12, 0, 7); ctx.fill();
  // bionic ring around right eye
  ctx.strokeStyle = '#8e969d'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(CX + 27, 200, 25, 21, -0.12, 0, 7); ctx.stroke();
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; rivet(ctx, CX + 27 + Math.cos(a) * 25, 200 + Math.sin(a) * 21, 1.6); }
  // nose cavity
  ctx.fillStyle = '#0d0808';
  ctx.beginPath(); ctx.moveTo(CX, 222); ctx.lineTo(CX + 11, 246); ctx.quadraticCurveTo(CX, 252, CX - 11, 246); ctx.closePath(); ctx.fill();
  // cheek / jaw shadows
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(CX - 48, 244, 12, 18, 0.3, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(CX + 48, 244, 12, 18, -0.3, 0, 7); ctx.fill();
  // teeth (upper row above the mouth chamber)
  for (let i = 0; i < 8; i++) {
    const x = 241 + i * 10;
    const tg = ctx.createLinearGradient(x, 258, x, 290); tg.addColorStop(0, '#f1ebdc'); tg.addColorStop(1, '#8b8373');
    ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(x, 262); ctx.lineTo(x + 9, 262); ctx.lineTo(x + 8, 289); ctx.quadraticCurveTo(x + 4.5, 293, x + 1, 289); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2a2622'; ctx.lineWidth = 1; ctx.stroke();
  }
  // mouth chamber (dark pit)
  const pit = ctx.createLinearGradient(0, 292, 0, 336); pit.addColorStop(0, '#000'); pit.addColorStop(1, '#2a0e06');
  ctx.fillStyle = pit; ctx.fillRect(CHAMBER.x0, 292, CHAMBER.x1 - CHAMBER.x0, 44);
  // jaw side plates
  ctx.fillStyle = '#4a4744';
  ctx.fillRect(CHAMBER.x0 - 6, 292, 6, 44); ctx.fillRect(CHAMBER.x1, 292, 6, 44);
  rivet(ctx, CHAMBER.x0 - 3, 300); rivet(ctx, CHAMBER.x0 - 3, 326); rivet(ctx, CHAMBER.x1 + 3, 300); rivet(ctx, CHAMBER.x1 + 3, 326);
  ctx.restore();
}

// gear sprite cache (drawn once, rotated per frame)
let gearSprite = null;
function getGear(r) {
  if (gearSprite && gearSprite.r === r) return gearSprite.cv;
  const k = 4, size = Math.ceil((r + 8) * 2 * k), cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d'); c.scale(k, k); const m = r + 8;
  c.translate(m, m);
  const teeth = 12;
  c.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2, a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2, rr = i % 2 ? r : r + 7;
    c.arc(0, 0, rr, a0, a1);
  }
  c.closePath();
  const g = c.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r + 7);
  g.addColorStop(0, '#c88a52'); g.addColorStop(0.6, '#7a4a28'); g.addColorStop(1, '#3a2210');
  c.fillStyle = g; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#1a0e06'; c.stroke();
  c.fillStyle = '#2a1a10'; c.beginPath(); c.arc(0, 0, r * 0.62, 0, 7); c.fill();
  for (let i = 0; i < 5; i++) { // spokes
    const a = i / 5 * Math.PI * 2; c.fillStyle = '#8c5a34';
    c.save(); c.rotate(a); c.fillRect(-3, 0, 6, r * 0.62); c.restore();
  }
  const hub = c.createRadialGradient(-2, -2, 1, 0, 0, r * 0.28); hub.addColorStop(0, '#e0e0e0'); hub.addColorStop(1, '#555');
  c.fillStyle = hub; c.beginPath(); c.arc(0, 0, r * 0.28, 0, 7); c.fill();
  gearSprite = { r, cv };
  return cv;
}

// --- dynamic layer ------------------------------------------------------------
function drawDynamic(ctx, g, t) {
  const v = g.vars, el = g.el;

  // flowing lava
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  smoothPath(ctx, LAVA);
  ctx.setLineDash([18, 34]); ctx.lineDashOffset = -t * 60;
  ctx.strokeStyle = `rgba(255,${170 + Math.sin(t * 3) * 40 | 0},60,0.55)`; ctx.lineWidth = 6; ctx.stroke();
  smoothPath(ctx, LAVA); ctx.setLineDash([6, 50]); ctx.lineDashOffset = -t * 95;
  ctx.strokeStyle = 'rgba(255,240,170,0.7)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.18 + 0.1 * Math.sin(t * 2.1);
  smoothPath(ctx, LAVA); ctx.strokeStyle = '#ff5a10'; ctx.lineWidth = 30; ctx.stroke();
  ctx.restore();

  // skull eyes
  const pulse = Math.max(0.45, 0.55 + 0.25 * Math.sin(t * 4) + v.eye * 0.8 + (v.multiball ? 0.4 * Math.sin(t * 14) : 0));
  for (const ex of [CX - 27, CX + 27]) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const eg = ctx.createRadialGradient(ex, 200, 1, ex, 200, 30 + v.eye * 14);
    eg.addColorStop(0, `rgba(255,230,220,${Math.min(1, pulse)})`); eg.addColorStop(0.25, `rgba(255,30,20,${Math.min(1, pulse)})`); eg.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.arc(ex, 200, 30 + v.eye * 14, 0, 7); ctx.fill();
    ctx.restore();
  }
  // mouth glow when open / meltdown ready
  if (el.mouth.open || v.meltdownReady) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const col = v.meltdownReady || v.multiball ? '120,255,60' : '255,110,20';
    const a = 0.35 + 0.3 * Math.sin(t * 6);
    const mg = ctx.createRadialGradient(CX, 316, 2, CX, 316, 46);
    mg.addColorStop(0, `rgba(${col},${a + 0.3})`); mg.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = mg; ctx.fillRect(CX - 50, 280, 100, 80); ctx.restore();
  }

  // lock lights + meltdown insert
  for (let i = 0; i < 3; i++) insert(ctx, CX - 20 + i * 20, 372, 6.5, '#ff3a2a', v.locks > i || (v.multiball && Math.sin(t * 10 + i) > 0));
  insert(ctx, CX, 394, 8, '#9dff3a', v.meltdownReady && Math.sin(t * 8) > -0.3, '☢');

  // WARNING drop targets
  ['drop1', 'drop2', 'drop3'].forEach((id) => {
    const d = el[id], mx = (d.ax + d.bx) / 2;
    if (d.down) {
      ctx.fillStyle = '#0a0705'; ctx.fillRect(d.ax, d.ay - 2, d.bx - d.ax, 4);
      warnTriangle(ctx, mx, 352, 7, '#ffcf2a', true);
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(d.ax + 2, d.ay + 2, d.bx - d.ax, 9);
      const yg = ctx.createLinearGradient(0, d.ay - 6, 0, d.ay + 6); yg.addColorStop(0, '#ffe36a'); yg.addColorStop(1, '#b88a0a');
      ctx.fillStyle = yg; ctx.fillRect(d.ax, d.ay - 5, d.bx - d.ax, 10);
      ctx.save(); ctx.beginPath(); ctx.rect(d.ax, d.ay - 5, d.bx - d.ax, 10); ctx.clip();
      ctx.strokeStyle = '#1b1406'; ctx.lineWidth = 3;
      for (let x = d.ax - 10; x < d.bx + 10; x += 7) { ctx.beginPath(); ctx.moveTo(x, d.ay + 6); ctx.lineTo(x + 8, d.ay - 6); ctx.stroke(); }
      ctx.restore();
      warnTriangle(ctx, mx, 352, 7, '#6a5410', false);
    }
  });

  // gears
  for (const id of ['gearL', 'gearR']) {
    const s = el[id], spr = getGear(s.r), size = (s.r + 8) * 2;
    ctx.save(); ctx.translate(s.x + 4, s.y + 5); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(0, 0, s.r + 6, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.drawImage(spr, -size / 2, -size / 2, size, size); ctx.restore();
    if (Math.abs(s.spin) > 6) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,160,60,${Math.min(0.6, Math.abs(s.spin) / 40)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 9, 0, 7); ctx.stroke(); ctx.restore(); }
  }

  // radiation barrel bumpers
  for (const id of ['barrel1', 'barrel2', 'barrel3']) {
    const b = el[id], f = b.flash, r = b.r * (1 + f * 0.08);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(b.x + 4, b.y + 6, r + 2, 0, 7); ctx.fill();
    const bg = ctx.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, 2, b.x, b.y, r + 3);
    bg.addColorStop(0, '#f6e05a'); bg.addColorStop(0.7, '#b38f12'); bg.addColorStop(1, '#3a2c06');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(b.x, b.y, r + 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2a2006'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.8, 0, 7); ctx.stroke();
    ctx.save();
    if (f > 0.05) { ctx.shadowColor = '#d8ff4a'; ctx.shadowBlur = 30 * f; }
    const lg = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, r * 0.75);
    lg.addColorStop(0, f > 0.05 ? '#ffffff' : '#d4ff6a'); lg.addColorStop(1, f > 0.05 ? '#9dff2a' : '#4c8a10');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.7, 0, 7); ctx.fill(); ctx.restore();
    trefoil(ctx, b.x, b.y, r * 0.5, '#151a06');
    if (f > 0.05) { ctx.strokeStyle = `rgba(216,255,74,${f})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, r + 6 + (1 - f) * 12, 0, 7); ctx.stroke(); }
  }

  // biohazard targets
  for (const id of ['bio1', 'bio2', 'bio3']) {
    const s = el[id], mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2, a = Math.atan2(s.by - s.ay, s.bx - s.ax), len = Math.hypot(s.bx - s.ax, s.by - s.ay);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(a);
    const on = s.lit || s.flash > 0.1;
    if (on) { ctx.shadowColor = '#c6ff3a'; ctx.shadowBlur = 18; }
    ctx.fillStyle = on ? '#d8ff4a' : '#5a6a14'; ctx.fillRect(-len / 2, -5, len, 10);
    ctx.shadowBlur = 0; ctx.strokeStyle = '#141806'; ctx.lineWidth = 1.5; ctx.strokeRect(-len / 2, -5, len, 10);
    ctx.restore();
    // trefoil insert behind the target (on the playfield, toward the shooter)
    const nx = -(s.by - s.ay) / len, ny = (s.bx - s.ax) / len;
    const ix = mx + nx * 22 * (id === 'bio3' ? -1 : 1), iy = my + ny * 22 * (id === 'bio3' ? -1 : 1);
    trefoil(ctx, ix, iy, 9, s.lit ? '#1a2004' : 'rgba(20,24,6,0.8)', s.lit ? '#d8ff4a' : '#4d5a14');
  }

  // ruined buildings (collidable) — drawn here so they can flash
  ['bldL1', 'bldL2', 'bldR1', 'bldR2'].forEach((id, i) => {
    const pts = BUILDINGS[id], b = el[id];
    const x = pts[0][0], y = pts[0][1], w = pts[1][0] - pts[0][0], h = pts[2][1] - pts[0][1];
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x + 5, y + 6, w, h);
    const fg = ctx.createLinearGradient(x, y, x + w, y);
    fg.addColorStop(0, '#9a928a'); fg.addColorStop(1, '#4b4540');
    ctx.fillStyle = fg; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#2e2a27'; ctx.fillRect(x, y, w, 5);
    for (let wy = y + 9; wy < y + h - 5; wy += 9) for (let wx = x + 4; wx < x + w - 4; wx += 7) {
      const lit = b.lit || b.flash > 0.1; const k = ((wx * 7 + wy * 13 + i) % 5);
      ctx.fillStyle = lit && k < 3 ? '#ffb43a' : k === 0 ? '#ff7a20' : '#141110';
      ctx.fillRect(wx, wy, 3.5, 5);
    }
    ctx.strokeStyle = '#151210'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
    if (b.flash > 0) { ctx.fillStyle = `rgba(255,190,80,${b.flash * 0.5})`; ctx.fillRect(x, y, w, h); }
  });

  // ramp arrows (lit = combo shot)
  arrowInsert(ctx, 116, 640, 13, '#ff9a2a', v.comboLit === 'industrial' ? Math.sin(t * 10) > -0.2 : false);
  arrowInsert(ctx, mirror(116), 640, 13, '#38f8e0', v.comboLit === 'highway' ? Math.sin(t * 10) > -0.2 : false);

  // survival multiplier inserts (the three teal discs above the drain)
  [2, 3, 5].forEach((m, i) => insert(ctx, CX - 28 + i * 28, 1006, 11, '#2ad1c6', g.mult >= m, m + 'X'));
  insert(ctx, CX, 1060, 9, '#ff6a2a', g.time < g.ballSaveUntil && Math.sin(t * 9) > -0.4, '↺');
  // kickback
  insert(ctx, 42, 965, 8, '#ff7a1a', v.kickback, 'K');
  // rollovers
  for (const id of ['outL', 'inL', 'inR', 'outR']) {
    const s = el[id];
    ctx.save(); if (s.flash > 0.05) { ctx.shadowColor = '#fff2b0'; ctx.shadowBlur = 12; }
    ctx.fillStyle = s.flash > 0.05 ? '#fff2b0' : '#5a4a2a';
    ctx.beginPath(); ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x + 5, s.y + 4); ctx.lineTo(s.x - 5, s.y + 4); ctx.closePath(); ctx.fill(); ctx.restore();
  }

  // slingshot rubbers
  for (const id of ['slingL', 'slingR']) {
    const s = el[id];
    ctx.save(); ctx.lineCap = 'round';
    if (s.flash > 0.05) { ctx.shadowColor = '#ff9a3a'; ctx.shadowBlur = 20 * s.flash; }
    ctx.strokeStyle = s.flash > 0.05 ? '#ffd9a8' : '#e8e2d6'; ctx.lineWidth = 5;
    const bulge = s.flash * 5, nx = (s.by - s.ay), ny = -(s.bx - s.ax), l = Math.hypot(nx, ny), sgn = id === 'slingL' ? 1 : -1;
    const mx = (s.ax + s.bx) / 2 + (nx / l) * bulge * sgn * -1, my = (s.ay + s.by) / 2 + (ny / l) * bulge * sgn * -1;
    ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.quadraticCurveTo(mx, my, s.bx, s.by); ctx.stroke();
    ctx.restore();
  }

  // kickback statue eyes
  if (v.kickback) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,140,40,${0.5 + 0.4 * Math.sin(t * 5)})`; ctx.beginPath(); ctx.arc(42, 638, 3, 0, 7); ctx.fill(); ctx.restore(); }

  // plunger spring
  const P = g.table.plunger, py = P.restY + g.plunger.pull * P.maxPull;
  ctx.save();
  ctx.strokeStyle = '#a7a39b'; ctx.lineWidth = 2;
  ctx.beginPath();
  const coils = 9, top = py + 6, bot = 1212;
  for (let i = 0; i <= coils * 2; i++) { const y = top + (bot - top) * i / (coils * 2); ctx.lineTo(i % 2 ? LANE_X1 - 6 : LANE_X0 + 6, y); }
  ctx.stroke();
  const pg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0); pg.addColorStop(0, '#5a3a22'); pg.addColorStop(0.5, '#c07a3a'); pg.addColorStop(1, '#4a2a16');
  ctx.fillStyle = pg; ctx.fillRect(LANE_X0 + 3, py, LANE_X1 - LANE_X0 - 6, 8);
  rivet(ctx, (LANE_X0 + LANE_X1) / 2, py + 4, 2.5);
  if (g.plunger.pull > 0.02) { ctx.fillStyle = `rgba(255,${200 - g.plunger.pull * 150 | 0},40,0.9)`; ctx.fillRect(LANE_X1 + 4 - 4, py - 60 * g.plunger.pull, 3, 60 * g.plunger.pull); }
  ctx.restore();

  // drain smoke
  ctx.save();
  for (let i = 0; i < 7; i++) {
    const ph = (t * 0.25 + i / 7) % 1, x = CX + Math.sin(i * 2.3 + t * 0.7) * 18, y = 1170 - ph * 140, r = 12 + ph * 28;
    ctx.fillStyle = `rgba(150,140,130,${0.18 * (1 - ph)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawFlippers(ctx, g) {
  for (const f of g.flippers) {
    const [tx, ty] = f.tip(), a = Math.atan2(ty - f.y, tx - f.x);
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(a);
    const L = f.len, r0 = f.r0, r1 = f.r1;
    const shape = () => { ctx.beginPath(); ctx.arc(0, 0, r0, Math.PI / 2, Math.PI * 1.5); ctx.lineTo(L, -r1); ctx.arc(L, 0, r1, -Math.PI / 2, Math.PI / 2); ctx.closePath(); };
    ctx.save(); ctx.translate(3, 5); shape(); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill(); ctx.restore();
    shape();
    const gr = ctx.createLinearGradient(0, -r0, 0, r0);
    gr.addColorStop(0, '#f2efe8'); gr.addColorStop(0.5, '#cfc8bc'); gr.addColorStop(1, '#8e867a');
    ctx.fillStyle = gr; ctx.fill();
    // scrap metal core plate with rust
    ctx.save(); shape(); ctx.clip();
    ctx.fillStyle = '#6a3e22'; ctx.beginPath(); ctx.moveTo(4, -r0 * 0.55); ctx.lineTo(L - 4, -r1 * 0.45); ctx.lineTo(L - 4, r1 * 0.45); ctx.lineTo(4, r0 * 0.55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(200,110,40,0.55)'; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(10 + i * 15, (i % 2 ? 2 : -2), 3 + (i % 3), 0, 7); ctx.fill(); }
    ctx.restore();
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#3a342c'; shape(); ctx.stroke();
    rivet(ctx, 0, 0, 5); rivet(ctx, L * 0.55, 0, 2);
    ctx.restore();
  }
}

// --- overlay: wire ramps above the balls ---------------------------------------
function drawOverlay(ctx, g, t) {
  for (const r of g.builder.ramps) {
    const pts = r.path.pts;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (r.style === 'road') {
      // highway overpass: asphalt deck with guard rails
      pathPoly(ctx, offsetPath(pts, 0).map(([x, y]) => [x + 6, y + 8])); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 30; ctx.stroke();
      pathPoly(ctx, pts); ctx.strokeStyle = 'rgba(52,50,50,0.72)'; ctx.lineWidth = 28; ctx.stroke();
      pathPoly(ctx, pts); ctx.setLineDash([10, 12]); ctx.lineDashOffset = 0; ctx.strokeStyle = 'rgba(255,200,40,0.75)'; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
      for (const d of [-14, 14]) { pathPoly(ctx, offsetPath(pts, d)); ctx.strokeStyle = '#c9ccd0'; ctx.lineWidth = 2.4; ctx.stroke(); }
      // rusted guard posts
      for (let i = 0; i < pts.length; i += 8) for (const d of [-14, 14]) { const p = offsetPath(pts, d)[i]; ctx.fillStyle = '#8a4a20'; ctx.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3); }
    } else {
      // industrial pipe rails
      for (const d of [-11, 11]) { pathPoly(ctx, offsetPath(pts, d).map(([x, y]) => [x + 5, y + 7])); ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 4; ctx.stroke(); }
      for (const d of [-11, 11]) {
        const op = offsetPath(pts, d);
        pathPoly(ctx, op); ctx.strokeStyle = '#5a3a24'; ctx.lineWidth = 4.5; ctx.stroke();
        pathPoly(ctx, op); ctx.strokeStyle = '#d08a4a'; ctx.lineWidth = 2; ctx.stroke();
        pathPoly(ctx, op); ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = 0.7; ctx.stroke();
      }
      // clamps
      const a = offsetPath(pts, -13), b = offsetPath(pts, 13);
      ctx.strokeStyle = '#8f9296'; ctx.lineWidth = 2.2;
      for (let i = 4; i < pts.length; i += 9) { ctx.beginPath(); ctx.moveTo(a[i][0], a[i][1]); ctx.lineTo(b[i][0], b[i][1]); ctx.stroke(); }
    }
    // entrance flap
    const s = r.sensor;
    ctx.strokeStyle = r.flash > 0.05 ? '#fff' : '#9a9da2'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    ctx.restore();
  }
  // shooter lane gate
  const gt = g.el.laneGate; ctx.strokeStyle = '#b9bcc0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(gt.ax, gt.ay); ctx.lineTo(gt.bx, gt.by); ctx.stroke();
}

// ---------------------------------------------------------------------------
//  HUD frame (rusted metal, skulls, bionic eyes, barbed wire)
// ---------------------------------------------------------------------------
function drawSkullIcon(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const g = c.createRadialGradient(-3, -4, 1, 0, 0, 12); g.addColorStop(0, '#f3eee2'); g.addColorStop(1, '#7c766b');
  c.fillStyle = g; c.beginPath(); c.arc(0, -2, 10, Math.PI * 0.85, Math.PI * 2.15); c.lineTo(6, 8); c.lineTo(-6, 8); c.closePath(); c.fill();
  c.fillStyle = '#120a0a'; c.beginPath(); c.ellipse(-4, -1, 3, 3.4, 0, 0, 7); c.ellipse(4, -1, 3, 3.4, 0, 0, 7); c.fill();
  c.beginPath(); c.moveTo(0, 2); c.lineTo(1.6, 5); c.lineTo(-1.6, 5); c.fill();
  c.fillStyle = 'rgba(255,40,30,0.9)'; c.beginPath(); c.arc(-4, -1, 1.2, 0, 7); c.arc(4, -1, 1.2, 0, 7); c.fill();
  c.strokeStyle = '#2a241e'; c.lineWidth = 0.8; for (let i = -4; i <= 4; i += 2) { c.beginPath(); c.moveTo(i, 6); c.lineTo(i, 9); c.stroke(); }
  c.restore();
}
function drawBionicEye(c, x, y, r) {
  c.save();
  const ring = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r * 1.3); ring.addColorStop(0, '#d0d4d8'); ring.addColorStop(1, '#3a3e42');
  c.fillStyle = ring; c.beginPath(); c.arc(x, y, r * 1.3, 0, 7); c.fill();
  const iris = c.createRadialGradient(x, y, 1, x, y, r); iris.addColorStop(0, '#fff0e0'); iris.addColorStop(0.25, '#ff3a2a'); iris.addColorStop(0.7, '#8a0a10'); iris.addColorStop(1, '#2a0408');
  c.fillStyle = iris; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, r * 0.3, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(x - r * 0.35, y - r * 0.35, r * 0.18, 0, 7); c.fill();
  c.restore();
}
function drawHudFrame(c, w, h) {
  const R = rng(99);
  // rusted plate
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#5a3a28'); g.addColorStop(0.5, '#3a2418'); g.addColorStop(1, '#22140c');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) { c.fillStyle = R() < 0.5 ? `rgba(180,80,30,${R() * 0.25})` : `rgba(0,0,0,${R() * 0.25})`; c.beginPath(); c.arc(R() * w, R() * h, 1 + R() * 6, 0, 7); c.fill(); }
  // psychedelic jewel trim
  const cols = ['#8a3cff', '#2ad1c6', '#ff6a2a', '#d4ff3a', '#ff3aa8', '#3a7bff'];
  for (let x = 14; x < w - 8; x += 22) {
    for (const y of [7, h - 7]) {
      const col = cols[(R() * cols.length) | 0];
      const jg = c.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 5); jg.addColorStop(0, '#fff'); jg.addColorStop(0.4, col); jg.addColorStop(1, shade(col, 0.3));
      c.fillStyle = jg; c.beginPath(); c.arc(x, y, 4.2, 0, 7); c.fill();
    }
  }
  // cracks
  c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 1;
  for (let i = 0; i < 9; i++) { let x = R() * w, y = R() * h; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (R() - 0.5) * 30; y += (R() - 0.5) * 20; c.lineTo(x, y); } c.stroke(); }
  // barbed wire along top
  c.strokeStyle = '#9b9fa3'; c.lineWidth = 1.3;
  for (const off of [0, 1.8]) { c.beginPath(); for (let x = 0; x <= w; x += 4) c.lineTo(x, 15 + Math.sin(x / 7 + off) * 1.6); c.stroke(); }
  for (let x = 10; x < w; x += 26) { c.beginPath(); c.moveTo(x - 3, 11); c.lineTo(x + 3, 19); c.moveTo(x + 3, 11); c.lineTo(x - 3, 19); c.stroke(); }
  // skulls (corners + centre) and bionic eyes
  drawSkullIcon(c, 16, 22, 1.25); drawSkullIcon(c, w - 16, 22, 1.25); drawSkullIcon(c, w / 2, 12, 0.9);
  drawBionicEye(c, 13, h - 16, 6.5); drawBionicEye(c, w - 13, h - 16, 6.5);
  // edge rivets
  for (let y = 36; y < h - 30; y += 18) { rivet(c, 5, y, 2); rivet(c, w - 5, y, 2); }
}

// ---------------------------------------------------------------------------
export default {
  id: 'apocalypse-wasteland',
  name: 'Skull Apocalypse',
  subtitle: 'Post-Apocalyptic Wasteland',
  width: W, height: H,
  ballsPerGame: 3,
  drainY: 1228,
  physics: { gravity: 1550, ballRadius: 12, substepHz: 720, maxSpeed: 4200, drag: 0.05 },
  plunger: { x0: LANE_X0, x1: LANE_X1, restY: 1150, maxPull: 45, minSpeed: 700, maxSpeed: 2950 },
  theme: { led: '#5ff6e8', accent: '#ff5a1c', bg: '#0b0706' },
  hud: {
    multLabel: (m) => 'SURVIVAL MULTIPLIER: ' + m + 'X',
    ballText: (n) => 'BALL ' + n,
    drawFrame: drawHudFrame,
  },
  help: [
    'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
    'כדור במסילה: החזיקו בצד ימין למתיחת הקפיץ ושחררו לשיגור',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
    'הפילו את 3 מטרות WARNING כדי לפתוח את פה הגולגולת (Skull Lock)',
    '3 מטרות קרינה = NUCLEAR JACKPOT ומכין את Meltdown Multiball',
    'Highway ↔ Industrial ברצף = Scavenger Combo',
    'שמירה על הכדור בחיים מעלה את ה-Survival Multiplier: ‎2X → 3X → 5X',
    'כל 4 הבניינים ההרוסים מדליקים מחדש את ה-Kickback של הפסל',
  ],
  build,
  rules,
  art: { drawStatic, drawDynamic, drawFlippers, drawOverlay },
};
