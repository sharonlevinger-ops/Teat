// ============================================================================
//  SKULL APOCALYPSE — Post-Apocalyptic Wasteland table
//  The playfield art IS the reference image (tables/apocalypse/*). Every
//  collider below is placed in that image's pixel coordinates, so the physics
//  lines up with the picture. The engine knows nothing about this table.
// ============================================================================

import { glow, arrow, pill, poly, centroid } from '../engine/artkit.js';

const W = 704, TOP = 228, BOTTOM = 1505;   // visible part of the image
const CX = 345;                             // centre between the flippers
const ASSET = (f) => new URL('./apocalypse/' + f, import.meta.url).href;

// ---------------------------------------------------------------------------
//  Geometry (image pixel coordinates)
// ---------------------------------------------------------------------------
const LANE_X0 = 608, LANE_X1 = 645;
const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

const SKULL = [[258, 440], [256, 330], [268, 268], [300, 234], [350, 226], [400, 234], [432, 268], [444, 330], [440, 440], [415, 470], [378, 488], [322, 488], [288, 470]];
const MOUTH = { x0: 324, x1: 376, y0: 487, y1: 514 };
const DROPS = {
  drop1: [[351, 566], [375, 611], [327, 611]],   // small WARNING triangle
  drop2: [[392, 551], [411, 588], [373, 588]],   // dark WARNING triangle
  drop3: [[351, 619], [379, 669], [323, 669]],   // big WARNING triangle
};
const BIO = {
  // tops are slightly peaked so a ball can never rest on them like a shelf
  bio1: [[228, 770], [245, 763], [262, 770], [264, 810], [228, 810]],   // left radiation box
  bio2: [[429, 789], [445, 782], [460, 789], [460, 829], [429, 829]],   // right radiation shield
  bio3: [[337, 676], [351, 669], [365, 676], [365, 711], [337, 711]],   // green barrel
};
const BUILDINGS = {
  bldL: [[222, 470], [262, 456], [300, 520], [302, 580], [255, 586], [222, 560]],
  bldR: [[436, 420], [475, 428], [495, 470], [490, 550], [442, 563], [410, 558], [412, 470]],
  bldMR: [[532, 712], [590, 702], [604, 742], [600, 775], [536, 775]],
};
const LEFT_RAMP = [[249, 691], [230, 660], [205, 590], [185, 530], [176, 487], [152, 452], [116, 470], [100, 530], [105, 620], [135, 700], [160, 780], [156, 860], [140, 945]];
const RIGHT_RAMP = [[468, 646], [488, 606], [520, 530], [536, 476], [565, 450], [595, 480], [590, 560], [545, 640], [507, 730], [510, 820], [545, 880], [552, 945]];
const LAVA_BOX = [113, 251];   // where tables/apocalypse/lava.png sits on the art

function build(b) {
  // outer boundary: left wall, rounded top corners, shooter lane outer wall
  b.wall([[70, 1330], [70, 860], [72, 600], [98, 470], [98, 320], ...arc(185, 320, 87, Math.PI, Math.PI * 1.5), [560, 233], ...arc(560, 318, 85, Math.PI * 1.5, Math.PI * 2), [LANE_X1, 1335]], { style: 'none', e: 0.32 });
  b.wall([[LANE_X0, 1335], [LANE_X0, 350]], { style: 'none', e: 0.3 });
  b.wall([[LANE_X0, 1335], [LANE_X1, 1335]], { style: 'none' });
  b.gate('laneGate', LANE_X0, 352, LANE_X1, 322, [-0.62, -0.785]);

  // statues (bumps on the side walls)
  b.wall([[73, 655], [112, 690], [120, 735], [92, 790], [71, 800]], { style: 'none', e: 0.5 });
  b.wall([[LANE_X0, 645], [588, 690], [LANE_X0, 735]], { style: 'none', e: 0.5 });

  // inlane / outlane guides (follow the flipper's top edge)
  // The diagonal ends exactly on top of the flipper pivot (tangent, same slope as
  // the flipper at rest), so the ball rolls off the inlane onto the flipper with no step.
  const fTop = (x, side) => { const n = side === 'L' ? [0.497, -0.868] : [-0.497, -0.868]; return [x + n[0] * 13, 1200 + n[1] * 13]; };
  b.wall([[110, 960], [110, 1114], fTop(238, 'L')], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.wall([[574, 960], [574, 1114], fTop(452, 'R')], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.post('postL', 110, 960, 5); b.post('postR', 574, 960, 5);

  // flippers (the art's white scrap flippers)
  const fl = { len: 75, r0: 13, r1: 8, rest: 0.52, up: -0.46, upSpeed: 33, downSpeed: 21, e: 0.4, aim: [0.95, 1.95] }; // aim: [early/cross, late/same-side] shot angles
  b.flipper('flipL', Object.assign({ x: 238, y: 1200, side: 'L' }, fl));
  b.flipper('flipR', Object.assign({ x: 452, y: 1200, side: 'R' }, fl));

  // slingshots: first edge is the rubber kicker
  b.sling('slingL', [178, 985], [238, 1123], [168, 1095]);
  b.sling('slingR', [516, 985], [456, 1123], [528, 1097]);

  // cyborg skull boss + mouth scoop
  b.block('skull', SKULL, { e: 0.45 });
  b.hole('mouth', { x0: MOUTH.x0, x1: MOUTH.x1, y0: MOUTH.y0, y1: MOUTH.y1, open: false, holdX: CX + 5, holdY: 445 });

  // WARNING drop targets (the yellow triangles) guard the way to the mouth
  for (const [id, pts] of Object.entries(DROPS)) b.dropShape(id, pts);

  // gear spinners
  b.spinner('gearL', 172, 357, 40);
  b.spinner('gearR', 527, 352, 40);

  // radiation pop bumpers
  b.bumper('barrel1', 303, 630, 21);   // orange radiation sign
  b.bumper('barrel2', 403, 630, 20);   // yellow barrel
  b.bumper('barrel3', 427, 584, 16);   // small radiation sign

  // biohazard standup targets
  // bio1/bio2 are standups; bio3 sits in the centre lane in front of the WARNING
  // drops, so it is a roll-over target: a solid one there sealed the lane and
  // made the drops and the skull mouth unreachable.
  for (const [id, pts] of Object.entries(BIO)) {
    if (id === 'bio3') { const r = b.rollover(id, 351, 692, 16); r.pts = pts; r.lit = false; }
    else b.targetShape(id, pts);
  }

  // ruined buildings
  for (const [id, pts] of Object.entries(BUILDINGS)) b.block(id, pts);

  // ramps: road (left, Industrial) and highway (right)
  // entrances sit on the painted ramp lips, square to the direction each ramp
  // climbs, 72 wide (2.6 balls). The metal rail on the open side runs almost
  // parallel to the shot from the opposite flipper (15° flare) so near misses
  // glance in instead of bouncing off, plus a
  // gentle aim assist for shots that are already almost on target
  b.ramp('industrial', { lip: { x: 249, y: 691, axis: [-0.61, -0.79], width: 72 }, funnel: { plus: [299, 703] }, assist: { range: 170, cone: 0.32, rate: 2.2 }, path: LEFT_RAMP, minSpeed: 700, speed: 1500, exitSpeed: 480 });
  b.wall([[221, 713], [245, 763]], { style: 'none', e: 0.3, metal: true });   // left rail down to the radiation box's peak (no V-pocket)
  b.ramp('highway', { lip: { x: 468, y: 646, axis: [0.47, -0.88], width: 72 }, funnel: { plus: [497, 703] }, assist: { range: 170, cone: 0.32, rate: 2.2 }, path: RIGHT_RAMP, minSpeed: 700, speed: 1800, exitSpeed: 760 });

  // rollovers (the orange slots) + statue kickback
  b.rollover('outL', 90, 1040, 13);
  b.rollover('inL', 140, 1040, 13);
  b.rollover('inR', 552, 1040, 13);
  b.rollover('outR', 591, 1040, 13);
  b.rollover('kickback', 90, 1150, 14);
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------
const SURVIVAL = [{ t: 0, m: 1 }, { t: 20, m: 2 }, { t: 45, m: 3 }, { t: 80, m: 5 }];
const fmt = (n) => n.toLocaleString('en-US');
const DROP_IDS = Object.keys(DROPS), BIO_IDS = Object.keys(BIO), BLD_IDS = Object.keys(BUILDINGS);
const SKULL_PT = { x: CX + 5, y: 420 };

const rules = {
  ballSaveSecs: 10,
  tiltPerNudge: 34,

  init(g) {
    g.vars = {
      kickback: true, locks: 0, meltdownReady: false, multiball: false, mbName: '',
      jackpot: 2_000_000, nuclearLevel: 0, eye: 0, survivalT: 0, survivalIdx: 0,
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
        g.sfx.play('mult'); g.flash('#38f8e0', 0.3); g.lightshow('survival', 1.4);
        g.popup(352, 1040, 'SURVIVAL ' + next.m + 'X', { color: '#7ff2e0', size: 24, life: 1.5 });
        g.message(['SURVIVAL', 'MULTIPLIER ' + next.m + 'X'], 2, { prio: 4 });
        if (next.m >= 5) g.event('survival5');
      }
    }
    if (v.comboLit && g.time - v.combo.t > 5) v.comboLit = null;
    g.el.mouth.open = DROP_IDS.every((id) => g.el[id].down);
    if (v.dropResetPending) tryResetDrops(g);
  },

  hit(g, el, ball, speed) {
    const v = g.vars, S = v.stats;
    switch (el.kind) {
      case 'bumper': g.addScore(5130); break;
      case 'sling': g.addScore(1010); break;
      case 'drop': {
        g.addScore(15000); S.drops++; g.event('drop');
        if (DROP_IDS.every((id) => g.el[id].down)) {
          g.event('dropsDown');
          if (g.practice) g.after(1.2, () => { v.dropResetPending = true; });   // practice: the targets come back up
          g.addScore(50000, SKULL_PT); v.eye = 1; g.sfx.play('skull'); g.shake(6); g.hitStop(0.05);
          g.lightshow('skull', 1.2);
          g.popup(SKULL_PT.x, 540, v.meltdownReady ? 'MELTDOWN READY!' : 'MOUTH OPEN!', { color: '#ff7a3a', size: 22, life: 1.4 });
          g.message(['SKULL MOUTH', v.meltdownReady ? 'OPEN - MELTDOWN!' : 'OPEN - LOCK ' + (v.locks + 1)], 2, { prio: 4 });
        }
        break;
      }
      case 'target': bioHit(g, el, ball); break;
      case 'block':
        if (el.id === 'skull') {
          g.addScore(2500); v.eye = Math.max(v.eye, 0.7);
          if (speed > 900) { g.shake(Math.min(7, speed / 260)); g.hitStop(0.03); g.sfx.play('skull'); g.haptic('light'); }
          break;
        }
        g.addScore(7500); S.blds++;
        if (!el.lit) {
          el.lit = true;
          const blds = BLD_IDS.map((id) => g.el[id]);
          if (blds.every((x) => x.lit)) {
            blds.forEach((x) => (x.lit = false));
            g.addScore(250000, ball);
            const was = v.kickback; v.kickback = true;
            g.message(['CITY SCAVENGED', was ? '+250,000' : 'KICKBACK LIT'], 2, { prio: 4 });
            if (!was) { g.popup(110, 1020, 'KICKBACK READY!', { color: '#ffb347', size: 18, life: 1.8 }); g.sfx.play('ready'); }
            else g.sfx.play('mult');
            g.lightshow('city', 1.2); g.event('city');
          }
        }
        break;
      default: break;
    }
  },

  spinnerTick(g) { g.addScore(2500, null); g.vars.stats.spins++; },

  rollover(g, s, b) {
    const v = g.vars;
    if (s.id === 'bio3') bioHit(g, s, b);
    else if (s.id === 'inL' || s.id === 'inR') g.addScore(5000);
    else if (s.id === 'outL' || s.id === 'outR') g.addScore(25000);
    else if (s.id === 'kickback' && v.kickback && !g.tilted && b.vy > 0) {
      v.kickback = false;
      b.y = 1128; b.vx = 0; b.vy = -1750;
      g.sfx.play('kickback'); g.shake(8); g.flash('#ff7a1a', 0.2); g.hitStop(0.05); g.haptic('medium');
      g.popup(110, 1060, 'KICKBACK!', { color: '#ff9a3a', size: 22 });
      g.message(['STATUE', 'KICKBACK!'], 1.5, { prio: 5 });
      g.event('kickback');
    }
  },

  rampComplete(g, r, b) {
    const v = g.vars;
    v.stats.ramps++; g.stat('ramps');
    const pts = g.addScore(r.id === 'highway' ? 100000 : 75000, b);
    g.sfx.play('rampDone');
    // SCAVENGER COMBO: alternate Highway <-> Industrial within 5 seconds
    if (v.combo.last && v.combo.last !== r.id && g.time - v.combo.t < 5) {
      v.combo.n++;
      const c = g.addScore(250000 * v.combo.n);
      g.stats.maxCombo = Math.max(g.stats.maxCombo || 0, v.combo.n + 1);
      g.sfx.play('combo'); g.flash('#ffb020', 0.25); g.lightshow('combo', 1.3); g.haptic('medium');
      g.popup(b.x, b.y - 40, 'COMBO x' + (v.combo.n + 1), { color: '#ffc240', size: 26, life: 1.5 });
      g.message(['SCAVENGER COMBO x' + (v.combo.n + 1), fmt(c)], 2, { prio: 5, color: '#ffc240' });
      g.event('combo');
    } else {
      v.combo.n = 0;
      g.message([r.id === 'highway' ? 'HIGHWAY OVERPASS' : 'INDUSTRIAL RAMP', fmt(pts)], 1.4, { prio: 2 });
    }
    v.combo.last = r.id; v.combo.t = g.time;
    v.comboLit = r.id === 'highway' ? 'industrial' : 'highway';
  },

  hole(g, hole, b) {
    if (hole.id !== 'mouth') return false;
    const v = g.vars;
    v.eye = 1; g.sfx.play('skull'); g.shake(10); g.hitStop(0.08); g.haptic('medium');
    if (v.multiball) {
      const pts = g.addScore(v.jackpot, SKULL_PT); v.jackpot += 500000;
      g.stat('jackpots');
      g.sfx.play('jackpot'); g.flash('#ff2a2a', 0.4); g.lightshow('jackpot', 2); g.haptic('heavy');
      g.message(['SKULL JACKPOT', fmt(pts)], 2.2, { blink: true, prio: 7, color: '#ff5050' });
      g.event('jackpot');
      g.holdBall(b, hole, 0.7, ejectFromMouth);
      return true;
    }
    if (v.meltdownReady) { v.meltdownReady = false; startMultiball(g, b, hole, 'NUCLEAR MELTDOWN'); return true; }
    v.locks++;
    g.addScore(500000, SKULL_PT);
    if (v.locks >= 3) { g.event('lock'); v.locks = 0; startMultiball(g, b, hole, 'DOOMSDAY'); return true; }
    g.sfx.play('lock'); g.lightshow('skull', 1.4);
    g.popup(SKULL_PT.x, 545, 'BALL LOCKED ' + v.locks + '/3', { color: '#ff5a4a', size: 20, life: 1.5 });
    g.message(['SKULL LOCK', v.locks + ' / 3'], 1.8, { prio: 5 });
    g.event('lock');
    g.holdBall(b, hole, 1.4, ejectFromMouth, () => { v.dropResetPending = true; });
    return true;
  },

  restore(g) { const v = g.vars; v.multiball = false; v.jackpot = 2_000_000; v.comboLit = null; v.combo = { last: null, t: -99, n: 0 }; v.dropResetPending = true; },

  multiballEnd(g) {
    const v = g.vars;
    if (!v.multiball) return;
    v.multiball = false; v.jackpot = 2_000_000; v.dropResetPending = true;
    g.message([v.mbName, 'MULTIBALL OVER'], 1.8, { prio: 4 });
  },

  // end-of-ball bonus (the engine multiplies the sum by the current multiplier)
  bonus(g) {
    const s = g.vars.stats;
    return [
      { label: 'Ramps', n: s.ramps, value: s.ramps * 25000 },
      { label: 'Radiation', n: s.bio, value: s.bio * 10000 },
      { label: 'Warning Drops', n: s.drops, value: s.drops * 5000 },
      { label: 'Ruins', n: s.blds, value: s.blds * 7500 },
      { label: 'Gear Spins', n: s.spins, value: s.spins * 300 },
    ].filter((i) => i.value > 0);
  },

  // whole-game stats for the game-over screen
  summary(g) {
    const s = g.stats;
    return [
      ['רמפות', s.ramps || 0], ['ג׳קפוטים', s.jackpots || 0], ['Multiball', s.multiballs || 0],
      ['קומבו מקסימלי', s.maxCombo ? 'x' + s.maxCombo : '-'], ['מכפיל מקסימלי', (s.maxMult || 1) + 'X'],
    ];
  },
};

function ejectFromMouth() { return { x: CX + 5 + (Math.random() - 0.5) * 10, y: 503, vx: (Math.random() - 0.5) * 360, vy: 430 }; }

function bioHit(g, el, ball) {
  const v = g.vars, S = v.stats;
  g.addScore(25000); S.bio++; g.event('bio');
  if (!el.lit) {
    el.lit = true; g.sfx.play('targetLit');
    const bios = BIO_IDS.map((id) => g.el[id]);
    if (bios.every((t) => t.lit)) {
      v.nuclearLevel++;
      const pts = g.addScore(1_000_000 + 250_000 * (v.nuclearLevel - 1), ball);
      g.stat('jackpots');
      g.sfx.play('jackpot'); g.flash('#b6ff3a', 0.5); g.shake(12); g.hitStop(0.1); g.haptic('heavy');
      g.lightshow('nuclear', 2.4);
      g.sparks(ball.x, ball.y, '#d6ff4a', 30, 420);
      g.message(['NUCLEAR JACKPOT', fmt(pts)], 2.6, { blink: true, prio: 6, color: '#d6ff4a' });
      g.event('nuclear');
      bios.forEach((t) => (t.lit = false));
      if (!v.multiball && !v.meltdownReady) {
        v.meltdownReady = true;
        g.after(2.7, () => g.message(['MELTDOWN READY', 'SHOOT THE SKULL'], 2.2, { prio: 4 }));
      }
    }
  }
}

function tryResetDrops(g) {
  const v = g.vars;
  if (v.multiball) { v.dropResetPending = false; return; }
  if (g.balls.some((b) => b.x > 300 && b.x < 420 && b.y > 470 && b.y < 690)) return; // wait until the lane is clear
  v.dropResetPending = false;
  DROP_IDS.forEach((id) => { const d = g.el[id]; d.down = false; d.segs.forEach((s) => (s.active = true)); });
}

function startMultiball(g, b, hole, name) {
  const v = g.vars;
  v.multiball = true; v.mbName = name; v.jackpot = 2_000_000;
  g.stat('multiballs');
  g.sfx.play('multiball'); g.shake(16); g.flash(name === 'DOOMSDAY' ? '#ff2a2a' : '#b6ff3a', 0.8); g.hitStop(0.12); g.haptic('heavy');
  g.lightshow('multiball', 3.4);
  g.popup(SKULL_PT.x, 560, name + ' MULTIBALL!', { color: name === 'DOOMSDAY' ? '#ff5050' : '#d6ff4a', size: 24, life: 2.2 });
  g.message([name, 'MULTIBALL'], 3, { blink: true, prio: 8, color: name === 'DOOMSDAY' ? '#ff5050' : '#d6ff4a' });
  g.event('multiball');
  g.holdBall(b, hole, 2.0, ejectFromMouth);
  for (let i = 0; i < 2; i++) {
    g.scheduleBall(2.6 + i * 0.8, () => {
      if (!v.multiball) return;
      const e = ejectFromMouth(); g.addBall(e.x, e.y, e.vx, e.vy); g.sfx.play('launch'); g.shake(5); g.haptic('light');
    });
  }
  g.ballSaveUntil = g.time + 15;
}

// ---------------------------------------------------------------------------
//  Artwork: the image + light/animation overlays
// ---------------------------------------------------------------------------
// guidance arrows painted on the open field, each aimed at its shot
const ARROWS = {
  industrial: { x: 270, y: 875, to: [252, 705] },
  center: { x: 352, y: 845, to: [351, 712] },
  highway: { x: 436, y: 875, to: [465, 650] },
};
for (const a of Object.values(ARROWS)) a.ang = Math.atan2(a.to[1] - a.y, a.to[0] - a.x);
const SURV_DISCS = [[309, 1091, 2], [352, 1081, 3], [396, 1093, 5]];

// every lamp position on the table (used by light shows)
const LAMPS = [
  ...Object.values(BIO).map(centroid), ...Object.values(DROPS).map(centroid),
  ...SURV_DISCS.map(([x, y]) => [x, y]), [280, 1147], [423, 1150], [90, 1040], [140, 1040], [552, 1040], [591, 1040],
  [252, 705], [465, 650], [310, 343], [393, 343], [328, 525], [350, 525], [372, 525],
  ...Object.values(ARROWS).map((a) => [a.x, a.y]), [303, 630], [403, 630], [427, 584], [172, 357], [527, 352],
];
const SHOW_COL = { nuclear: '190,255,60', multiball: '255,50,40', jackpot: '255,60,40', combo: '255,190,60', survival: '60,240,220', skull: '255,90,40', city: '255,170,60', bonus: '255,200,90' };

// light-show intensity for a lamp at (x,y)
function showLevel(s, x, y, t) {
  const p = t - s.t0, left = s.until - t, fade = Math.min(1, left * 2);
  let a = 0;
  switch (s.name) {
    case 'nuclear': case 'jackpot': { // ring wave expanding from the skull
      const d = Math.hypot(x - SKULL_PT.x, y - SKULL_PT.y), w = (p * 900) % 700;
      a = Math.max(0, 1 - Math.abs(d - w) / 90); break;
    }
    case 'multiball': a = Math.sin(y / 60 - p * 14) > 0.3 ? 1 : 0.1; break;           // chase down the table
    case 'combo': a = Math.sin(x / 50 + p * 16 * (Math.floor(p * 2) % 2 ? 1 : -1)) > 0.2 ? 1 : 0; break; // side sweeps
    case 'survival': a = Math.max(0, 1 - Math.abs(y - (1150 - p * 900)) / 110); break; // rising wave
    case 'bonus': a = Math.sin(p * 9 + x / 80 + y / 120) > 0.4 ? 0.8 : 0.15; break;
    default: a = Math.floor(p * 10) % 2 ? 0.9 : 0.1; break;                            // strobe
  }
  return a * fade;
}

function drawStatic(ctx, g) {
  ctx.fillStyle = '#0b0706'; ctx.fillRect(0, TOP, W, BOTTOM - TOP);
  const pf = g.assets.playfield;
  if (pf) ctx.drawImage(pf, 0, TOP, W, BOTTOM - TOP);
  // shooter lane cut into the right rail
  const lg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0);
  lg.addColorStop(0, 'rgba(0,0,0,0.75)'); lg.addColorStop(0.5, 'rgba(30,22,18,0.55)'); lg.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = lg; ctx.fillRect(LANE_X0, 330, LANE_X1 - LANE_X0, 1005);
  ctx.strokeStyle = 'rgba(200,190,170,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(LANE_X0, 350); ctx.lineTo(LANE_X0, 1335); ctx.moveTo(LANE_X1, 330); ctx.lineTo(LANE_X1, 1335); ctx.stroke();
  ctx.save(); ctx.translate((LANE_X0 + LANE_X1) / 2, 1000); ctx.rotate(-Math.PI / 2);
  ctx.font = 'bold 18px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,120,30,0.6)'; ctx.fillText('LAUNCH ▶', 0, 0); ctx.restore();
}

// what the player should shoot next: { id: [rgb, intensity, label] }
function hints(g, t) {
  const v = g.vars, el = g.el, out = {};
  const slow = 0.45 + 0.35 * Math.sin(t * 4), fast = Math.sin(t * 12) > -0.2 ? 1 : 0.25;
  if (v.multiball) out.center = ['255,60,40', fast, 'JACKPOT'];
  else if (el.mouth.open) out.center = v.meltdownReady ? ['140,255,60', fast, 'MELTDOWN'] : ['255,120,30', fast, 'LOCK ' + (v.locks + 1)];
  else out.center = ['255,210,40', slow, v.meltdownReady ? 'OPEN SKULL' : 'WARNING'];
  for (const id of ['industrial', 'highway']) {
    const rgb = id === 'highway' ? '60,250,230' : '255,150,40';
    out[id] = v.comboLit === id ? [rgb, fast, 'COMBO'] : [rgb, 0.12 + 0.08 * Math.sin(t * 2 + (id === 'highway' ? 2 : 0)), ''];
  }
  return out;
}

function drawDynamic(ctx, g, t) {
  const v = g.vars, el = g.el, A = g.assets, play = g.state === 'play' || g.state === 'ballEnd';
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  // the painted lava glows and breathes (mask cut from the art's lava pixels)
  if (A.lava) {
    ctx.globalAlpha = 0.32 + 0.22 * Math.sin(t * 2.2) + 0.1 * Math.sin(t * 5.3) + (v.multiball ? 0.2 : 0);
    ctx.drawImage(A.lava, LAVA_BOX[0], LAVA_BOX[1]);
    ctx.globalAlpha = 1;
  }

  // skull eyes
  const pulse = Math.max(0.35, 0.45 + 0.2 * Math.sin(t * 4) + v.eye * 0.9 + (v.multiball ? 0.35 * Math.sin(t * 14) : 0));
  for (const ex of [310, 393]) glow(ctx, ex, 343, 26 + v.eye * 18, '255,30,20', pulse * 0.8);
  // mouth: orange when open, toxic green when meltdown is ready / multiball
  if (el.mouth.open || v.meltdownReady || v.multiball) {
    const col = v.meltdownReady || v.multiball ? '120,255,60' : '255,120,20';
    glow(ctx, 350, 440, 60, col, 0.35 + 0.25 * Math.sin(t * 6));
  }
  // lock lights under the jaw: lit = locked, next one blinks
  for (let i = 0; i < 3; i++) {
    const on = v.locks > i || (v.multiball && Math.sin(t * 10 + i) > 0);
    const next = !v.multiball && i === v.locks && el.mouth.open;
    glow(ctx, 328 + i * 22, 525, on ? 14 : 8, '255,40,30', on ? 0.9 : next ? (Math.sin(t * 10) > 0 ? 0.8 : 0.1) : 0.2);
  }
  // drop targets glow while standing
  for (const id of DROP_IDS) {
    const d = el[id], [x, y] = centroid(d.pts);
    if (!d.down) glow(ctx, x, y, 26, '255,210,40', 0.18 + 0.12 * Math.sin(t * 3 + x));
  }
  ctx.restore();
  // ...and sink into a dark slot when knocked down
  for (const id of DROP_IDS) {
    const d = el[id];
    if (!d.down) continue;
    ctx.save(); poly(ctx, d.pts); ctx.fillStyle = 'rgba(12,8,4,0.72)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,40,0.6)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  // biohazard targets: lit = solid, unlit = slow "shoot me" blink
  for (const id of BIO_IDS) {
    const s = el[id], [x, y] = centroid(s.pts);
    glow(ctx, x, y, 34, '190,255,60', s.lit ? 0.75 + 0.2 * Math.sin(t * 7) : Math.max(s.flash * 0.9, play ? 0.12 + 0.12 * Math.sin(t * 3 + x) : 0));
  }
  // bumpers
  for (const id of ['barrel1', 'barrel2', 'barrel3']) {
    const b = el[id];
    glow(ctx, b.x, b.y, b.r * 2.4, '216,255,74', b.flash * 1.1 + 0.08);
    if (b.flash > 0.05) { ctx.strokeStyle = `rgba(230,255,120,${b.flash})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 5 + (1 - b.flash) * 14, 0, 7); ctx.stroke(); }
  }
  // slings
  for (const id of ['slingL', 'slingR']) {
    const s = el[id];
    if (s.flash > 0.05) {
      ctx.strokeStyle = `rgba(255,190,90,${s.flash})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    }
  }
  // buildings light their windows
  for (const id of BLD_IDS) {
    const b = el[id], [x, y] = centroid(BUILDINGS[id]);
    glow(ctx, x, y, 46, '255,170,60', (b.lit ? 0.3 : 0) + b.flash * 0.6);
  }
  // ramp entrances (combo shot flashes)
  for (const r of g.builder.ramps) {
    const s = r.sensor, mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
    const on = v.comboLit === r.id && Math.sin(t * 10) > -0.2;
    glow(ctx, mx, my, 38, r.id === 'highway' ? '60,250,230' : '255,150,40', on ? 0.85 : r.flash * 0.8);
  }
  // survival multiplier discs: reached = solid, next one blinks faster as it gets close
  const nextLvl = SURVIVAL[v.survivalIdx + 1];
  const prog = nextLvl ? (v.survivalT - SURVIVAL[v.survivalIdx].t) / (nextLvl.t - SURVIVAL[v.survivalIdx].t) : 0;
  for (const [x, y, m] of SURV_DISCS) {
    let a = g.mult >= m ? 0.85 : 0.05;
    if (play && nextLvl && nextLvl.m === m) a = Math.sin(t * (3 + prog * 14)) > 0 ? 0.25 + prog * 0.5 : 0.08;
    glow(ctx, x, y, 30, '60,240,220', a);
  }
  glow(ctx, 280, 1147, 30, '255,110,40', g.time < g.ballSaveUntil && Math.sin(t * 9) > -0.4 ? 0.8 : 0);
  glow(ctx, 423, 1150, 30, '255,150,40', v.kickback ? 0.55 + 0.2 * Math.sin(t * 4) : 0);
  if (v.kickback) glow(ctx, 100, 688, 10, '255,140,40', 0.6 + 0.3 * Math.sin(t * 5)); // statue eyes
  for (const id of ['outL', 'inL', 'inR', 'outR']) glow(ctx, el[id].x, el[id].y, 20, '255,230,150', el[id].flash);

  // light show overlay (jackpots, multiball, combos, bonus count)
  const show = g.show || (g.state === 'ballEnd' ? { name: 'bonus', t0: 0, until: t + 9 } : null);
  if (show) {
    const rgb = SHOW_COL[show.name] || '255,200,90';
    for (const [x, y] of LAMPS) { const a = showLevel(show, x, y, t); if (a > 0.05) glow(ctx, x, y, 34, rgb, a * 0.75); }
  }
  ctx.restore();

  // guidance arrows + outlane status pills
  if (play) {
    const h = hints(g, t);
    for (const [id, [rgb, a, label]] of Object.entries(h)) { const A2 = ARROWS[id]; arrow(ctx, A2.x, A2.y, A2.ang, 24, rgb, a, label); }
  }
  pill(ctx, 90, 1097, 17, 74, 'KICKBACK', '255,150,40', v.kickback && play, t);
  const saveLeft = g.ballSaveUntil - g.time;
  pill(ctx, 591, 1097, 17, 74, saveLeft > 0 ? 'SAVE ' + Math.ceil(saveLeft) : 'SAVE', '60,240,220', saveLeft > 0 && play, t);

  // rotating gears (cut from the art)
  for (const id of ['gearL', 'gearR']) {
    const s = el[id], img = A[id]; if (!img) continue;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle); ctx.drawImage(img, -img.width / 2, -img.height / 2); ctx.restore();
    if (Math.abs(s.spin) > 6) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,160,60,${Math.min(0.6, Math.abs(s.spin) / 40)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 8, 0, 7); ctx.stroke(); ctx.restore(); }
  }

  // plunger
  const P = g.table.plunger, py = P.restY + g.plunger.pull * P.maxPull;
  ctx.save(); ctx.strokeStyle = '#a7a39b'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i <= 18; i++) { const y = py + 6 + (1330 - py - 6) * i / 18; ctx.lineTo(i % 2 ? LANE_X1 - 6 : LANE_X0 + 6, y); }
  ctx.stroke();
  const pg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0); pg.addColorStop(0, '#5a3a22'); pg.addColorStop(0.5, '#c07a3a'); pg.addColorStop(1, '#4a2a16');
  ctx.fillStyle = pg; ctx.fillRect(LANE_X0 + 3, py, LANE_X1 - LANE_X0 - 6, 9);
  if (g.plunger.pull > 0.02) { ctx.fillStyle = `rgba(255,${200 - g.plunger.pull * 150 | 0},40,0.9)`; ctx.fillRect(LANE_X0 - 6, py - 70 * g.plunger.pull, 3, 70 * g.plunger.pull); }
  // "hold to launch" hint while a ball waits
  if (g.state === 'play' && g.ballInLane() && g.plunger.pull < 0.02 && Math.sin(t * 5) > 0) {
    ctx.fillStyle = 'rgba(255,170,60,0.9)'; ctx.font = 'bold 13px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('▲', (LANE_X0 + LANE_X1) / 2, P.restY - 40);
  }
  ctx.restore();

  // drain smoke (drifts over the painted smoke)
  for (let i = 0; i < 6; i++) {
    const ph = (t * 0.22 + i / 6) % 1, x = CX + 5 + Math.sin(i * 2.3 + t * 0.7) * 16, y = 1240 - ph * 150, r = 12 + ph * 26;
    ctx.fillStyle = `rgba(170,160,150,${0.14 * (1 - ph)})`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
}

// flippers: sprites cut from the art, rotated around the pivot
const FLIP_ART = { flipL: { x0: 220, y0: 1182 }, flipR: { x0: 376, y0: 1182 } };
function drawFlippers(ctx, g) {
  for (const f of g.flippers) {
    const img = g.assets[f.id], art = FLIP_ART[f.id];
    const rot = (f.angle - f.rest) * (f.side === 'L' ? 1 : -1);
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(rot);
    if (img) {
      // cheap drop shadow: the sprite drawn dark and offset (no shadowBlur)
      ctx.globalAlpha = 0.45;
      ctx.drawImage(img, art.x0 - f.x + 2, art.y0 - f.y + 5);
      ctx.globalAlpha = 1;
      ctx.drawImage(img, art.x0 - f.x, art.y0 - f.y);
    } else { ctx.fillStyle = '#eee'; ctx.fillRect(0, -6, f.len * (f.side === 'L' ? 1 : -1), 12); }
    ctx.restore();
  }
}

function drawHudFrame(c, w, h, assets) {
  if (assets.hud) c.drawImage(assets.hud, 0, 0, w, h);
  else { c.fillStyle = '#2a1a12'; c.fillRect(0, 0, w, h); }
}

// ---------------------------------------------------------------------------
export default {
  id: 'apocalypse-wasteland',
  name: 'Skull Apocalypse',
  subtitle: 'Post-Apocalyptic Wasteland',
  width: W, height: BOTTOM,
  view: { y0: TOP, y1: BOTTOM },
  bounds: { x0: 62, x1: LANE_X1 + 4, y0: TOP - 4, y1: 1420 },
  ballsPerGame: 3,
  drainY: 1350,
  physics: { gravity: 1600, ballRadius: 14, substepHz: 720, maxSpeed: 4000, drag: 0.05 },
  plunger: { x0: LANE_X0, x1: LANE_X1, restY: 1292, maxPull: 36, minSpeed: 700, maxSpeed: 3000 },
  theme: { led: '#7ff2e0', accent: '#ff5a1c', bg: '#0b0706' },
  assets: {
    playfield: ASSET('playfield.jpg'), hud: ASSET('hud-frame.jpg'),
    flipL: ASSET('flipL.png'), flipR: ASSET('flipR.png'), gearL: ASSET('gearL.png'), gearR: ASSET('gearR.png'), lava: ASSET('lava.png'),
  },
  hud: {
    multLabel: (m) => 'Survival Multiplier: ' + m + 'X',
    ballText: (n) => 'BALL ' + n,
    drawFrame: drawHudFrame,
    // the frame image is 704x190; its LED window sits at this rectangle
    frame: { w: 704, h: 190, display: [52, 30, 652, 158] },
  },
  help: [
    'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
    'כדור במסילה: החזיקו בצד ימין למתיחת הקפיץ ושחררו לשיגור',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
    'החצים המוארים על השולחן מראים לאן לכוון עכשיו',
  ],
  // full rule sheet (pause menu → table rules)
  rulesSheet: [
    ['Skull Lock / Doomsday Multiball', 'הפילו את 3 משולשי ה-WARNING כדי לפתוח את פה הגולגולת. כל כדור בפה = LOCK (500,000). שלישי מפעיל DOOMSDAY MULTIBALL עם 3 כדורים.'],
    ['Nuclear Jackpot / Meltdown', 'פגעו ב-3 מטרות הקרינה (הן מהבהבות עד שנדלקות) ל-NUCLEAR JACKPOT ‏(1,000,000+). אחריו הפה מוכן ל-NUCLEAR MELTDOWN MULTIBALL.'],
    ['Skull Jackpot', 'בזמן Multiball כל כדור לפה הגולגולת = SKULL JACKPOT שעולה ב-500,000 בכל פעם.'],
    ['Scavenger Combo', 'כביש מהיר (ימין) ← → רמפה תעשייתית (שמאל) בתוך 5 שניות. החץ של הרמפה הבאה מהבהב COMBO.'],
    ['Survival Multiplier', 'כל זמן שהכדור בחיים המכפיל עולה: 2X אחרי 20 שניות, 3X אחרי 45, 5X אחרי 80. העיגולים הטורקיז מראים את ההתקדמות. הבונוס בסוף הכדור מוכפל בו.'],
    ['Kickback', 'הפסל השמאלי מחזיר כדור מה-outlane כשהנורית KICKBACK דולקת. פגיעה בכל הבניינים ההרוסים מדליקה אותו מחדש.'],
    ['Ball Save', 'ב-10 השניות הראשונות של כל כדור (ו-15 בתחילת Multiball) כדור שנופל חוזר. הנורית SAVE מימין מראה את הזמן.'],
    ['Nudge / Tilt', 'החלקה כלפי מעלה מנערת את השולחן. מד ה-TILT בתצוגה מתמלא; בכתום מגיעה אזהרה, במלא – TILT: הפליפרים כבים ואין בונוס.'],
  ],
  // first time the player touches an element: what is it for? (key groups similar parts)
  explainFor(el) {
    const id = el.id || '';
    if (id.startsWith('drop')) return { key: 'drop', title: 'משולש WARNING', text: 'הפילו את 3 המשולשים כדי לפתוח את פה הגולגולת' };
    if (id.startsWith('bio')) return { key: 'bio', title: 'מטרת קרינה', text: '3 מטרות קרינה = NUCLEAR JACKPOT ומכין Meltdown Multiball' };
    if (id.startsWith('bld')) return { key: 'bld', title: 'בניין הרוס', text: 'פגעו בכל הבניינים: +250,000 ומדליק מחדש את ה-Kickback' };
    if (id.startsWith('barrel')) return { key: 'barrel', title: 'חבית', text: 'באמפר: נקודות בכל פגיעה' };
    if (id.startsWith('gear')) return { key: 'gear', title: 'גלגל שיניים', text: 'מסתובב מפגיעה וצובר נקודות לבונוס' };
    const M = {
      skull: ['הגולגולת', 'הפה נפתח אחרי 3 משולשי WARNING. בזמן Multiball – SKULL JACKPOT'],
      mouth: ['פה הגולגולת', 'נעילת כדור. נעילה שלישית = DOOMSDAY MULTIBALL'],
      highway: ['Highway Overpass', 'הכביש המהיר: 100,000. אחריו הרמפה התעשייתית תוך 5 שניות = קומבו'],
      industrial: ['Industrial Ramp', 'הרמפה התעשייתית: 75,000. אחריה הכביש המהיר תוך 5 שניות = קומבו'],
      kickback: ['Kickback', 'כשנורית KICKBACK דולקת, הפסל מחזיר את הכדור מה-outlane השמאלי'],
      slingL: ['סלינגשוט', 'הודף את הכדור'],
    };
    const k = id === 'slingR' ? 'slingL' : id;
    return M[k] ? { key: k, title: M[k][0], text: M[k][1] } : null;
  },
  practice: {
    serve: { L: { x: 140, y: 990, vy: 60 }, R: { x: 552, y: 990, vy: 60 } },
    targets: [
      { id: 'highway', name: 'Highway Overpass', flipper: 'L', event: 'ramp:highway', hint: 'פליפר שמאלי' },
      { id: 'industrial', name: 'Industrial Ramp', flipper: 'R', event: 'ramp:industrial', hint: 'פליפר ימני' },
      { id: 'drop', name: 'WARNING Drops', flipper: 'L', event: 'drop', hint: 'פליפר שמאלי' },
      { id: 'bio', name: 'Radiation Targets', flipper: 'R', event: 'bio', hint: 'פליפר ימני' },
    ],
  },
  missions: [
    { id: 'hw3', text: '{n} Highway Overpass בכדור אחד', event: 'ramp:highway', count: 3, scope: 'ball' },
    { id: 'ind2', text: '{n} Industrial Ramps בכדור אחד', event: 'ramp:industrial', count: 2, scope: 'ball' },
    { id: 'combo', text: 'Scavenger Combo', event: 'combo' },
    { id: 'drops', text: 'להפיל את 3 משולשי WARNING', event: 'dropsDown' },
    { id: 'lock', text: 'לנעול כדור בגולגולת', event: 'lock' },
    { id: 'mb', text: 'להפעיל Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Skull Jackpot', event: 'jackpot' },
    { id: 'nuclear', text: 'Nuclear Jackpot', event: 'nuclear' },
    { id: 'city', text: 'City Scavenged', event: 'city' },
    { id: 'surv', text: 'להגיע ל-Survival 5X', event: 'survival5' },
    { id: 'kick', text: 'להינצל ב-Kickback', event: 'kickback' },
    { id: 's5', text: '{s} נקודות במשחק', score: 5_000_000 },
  ],
  daily: [
    { id: 'hw', text: '{n} Highway Overpass במשחק אחד', event: 'ramp:highway', count: 5 },
    { id: 'ind', text: '{n} Industrial Ramps במשחק אחד', event: 'ramp:industrial', count: 4 },
    { id: 'combo', text: '{n} Scavenger Combos במשחק אחד', event: 'combo', count: 2 },
    { id: 'mb', text: 'להפעיל Multiball', event: 'multiball' },
    { id: 'nuclear', text: 'Nuclear Jackpot', event: 'nuclear' },
    { id: 'city', text: 'City Scavenged', event: 'city' },
    { id: 'surv', text: 'להגיע ל-Survival 5X', event: 'survival5' },
    { id: 's3', text: '{s} נקודות במשחק אחד', score: 3_000_000 },
  ],
  build,
  rules,
  art: { drawStatic, drawDynamic, drawFlippers },
};
