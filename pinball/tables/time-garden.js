// ============================================================================
//  TIME GARDEN — cosmic enchanted-garden table
//  The playfield art IS the reference image (tables/time-garden/*). Every
//  collider below sits in that image's pixel coordinates, so the physics lines
//  up with the picture. The engine knows nothing about this table.
// ============================================================================

import { glow, arrow, pill, centroid } from '../engine/artkit.js';
import { FEEL } from '../engine/config.js';

const W = 704, TOP = 262, BOTTOM = 1392;   // visible part of the image (below the painted HUD)
const CX = 348;                             // centre between the flippers
const ASSET = (f) => new URL('./time-garden/' + f, import.meta.url).href;
const fmt = (n) => n.toLocaleString('en-US');

// ---------------------------------------------------------------------------
//  Geometry (image pixel coordinates)
// ---------------------------------------------------------------------------
const LANE_X0 = 604, LANE_X1 = 640;
const arc = (cx, cy, r, a0, a1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
// regular polygon with a vertex near the top, slightly turned: no flat top or
// balanced tip a ball could rest on
const ngon = (x, y, r, n = 10) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2 - Math.PI / 2 + 0.2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });

const WATCH = { x: 352, y: 572, r: 56 };                 // the golden pocket watch
const SCOOP = { x0: 330, x1: 374, y0: 632, y1: 662 };    // its open lid = Time Lock scoop
const CRYSTAL = { x: 352, y: 326, r: 22 };               // crystal heart of the tree
const PLANETS = { earth: [235, 515, 32], saturn: [482, 512, 30] };
const SATURN_RING = { x: 482, y: 514, rx: 63, ry: 12 };   // the ring is solid too, so nothing passes through it
const MOONS = { moon1: [348, 843], moon2: [408, 852], moon3: [293, 885], moon4: [453, 906], moon5: [272, 950], moon6: [330, 997] };
const GUARDIANS = { gTL: [157, 366, 22], gTR: [553, 352, 22] };
// the left statue juts out of the rail: a sloped bump, so nothing can rest on it
const STATUE_L = [[79, 700], [113, 742], [119, 790], [84, 832]];
// the lower-right statue does the same on the right rail: it turns balls that
// roll down the wall back toward the inlane instead of straight into the outlane
const STATUE_R = [[LANE_X0, 805], [566, 832], [550, 870], [562, 912], [LANE_X0, 935]];
// flipper pivots. v1.5.7: 238/458 -> 250/446 (12 px closer each). The gap between the tips was almost
// 3 ball widths (a standard table has about 2) and nearly every lost ball went down the middle.
// Measured: casual player 25-28 -> 31 s per ball, aiming player 33 -> 45 s, no stuck balls.
// The inlane rails still end on top of each pivot (fTop). The art's pivots stay at 238/458 (FLIP_ART).
const FLIP_X = { L: 250, R: 446 };
const VORTEX = [[352, 1118, 2], [300, 1168, 3], [398, 1168, 4], [350, 1245, 5]];   // multiplier lamps (the spiral discs)
// the painted blue cosmic river (centre line, traced from the art): it lights up in the Time Storm
const RIVER = [[410, 725], [400, 760], [410, 800], [440, 850], [462, 900], [445, 950], [395, 1000], [335, 1050], [292, 1100], [265, 1150], [262, 1200], [285, 1250]];

// The two painted paths (traced from the art):
//  ORBIT – the silver DNA wire. Starts where the wire meets the floor on the
//          left, climbs the left rail, crosses over the tree, comes down the
//          right rail, runs back across the low bridge in front of the watch and
//          drops the ball down the left rail into the left inlane (by the moon).
//  PATH  – the mossy stone walkway that rings Earth, the watch and Saturn:
//          enter at its lower-right end, around behind the planets, out at the
//          lower-left end toward the left flipper.
const ORBIT = [[198, 780], [188, 730], [160, 680], [128, 630], [110, 580], [104, 520], [110, 465], [140, 425], [200, 400], [280, 390], [352, 388], [440, 392], [520, 410], [575, 450], [598, 510], [598, 560], [578, 605], [545, 652], [505, 688], [468, 710], [430, 732], [392, 750], [345, 760], [298, 754], [258, 736], [222, 712], [202, 735], [188, 790], [170, 860], [148, 920], [136, 962]];
const PATH = [[470, 640], [500, 580], [527, 520], [538, 465], [508, 432], [440, 420], [352, 424], [262, 426], [196, 442], [156, 482], [156, 542], [190, 600], [230, 650], [260, 690], [276, 724]];

function build(b) {
  // outer boundary: left rail, rounded top corners, shooter-lane outer wall
  b.wall([[60, 1335], [62, 1150], [66, 1000], [76, 800], [86, 600], [95, 450], [98, 362], ...arc(190, 362, 92, Math.PI, Math.PI * 1.5), [545, 270], ...arc(545, 363, 93, Math.PI * 1.5, Math.PI * 2), [LANE_X1, 1335]], { style: 'none', e: 0.32 });
  b.wall([[LANE_X0, 1335], [LANE_X0, 398]], { style: 'none', e: 0.3 });
  b.wall([[LANE_X0, 1335], [LANE_X1, 1335]], { style: 'none' });
  b.gate('laneGate', LANE_X0, 398, LANE_X1, 366, [-0.62, -0.785]);

  // inlane / outlane guides (mossy rails feeding the flippers)
  // The diagonal ends exactly on top of the flipper pivot (tangent, same slope as
  // the flipper at rest), so a ball leaves the inlane straight onto the flipper
  // with no step or notch to catch on.
  const fTop = (x, side) => { const n = side === 'L' ? [0.479, -0.878] : [-0.479, -0.878]; return [x + n[0] * 13, 1203 + n[1] * 13]; };
  b.wall([[107, 990], [107, 1122], fTop(FLIP_X.L, 'L')], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.wall([[569, 990], [569, 1122], fTop(FLIP_X.R, 'R')], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.post('postL', 107, 990, 5); b.post('postR', 569, 990, 5);

  // flippers (the art's ivory flippers with magenta trim)
  // len 70 (was 66, v1.5.1): the gap between the tips was over 3 ball widths (~2 on a standard table)
  // and most balls were lost down the middle (73 was measured too: ~73 s/ball and a Storm every game,
  // too easy); the sprite is scaled to match (FLIP_ART_LEN)
  const fl = { len: 70, r0: 12, r1: 8, rest: 0.5, up: -0.46, upSpeed: 33, downSpeed: 21, e: 0.4, aim: [0.95, 1.95] };
  b.flipper('flipL', Object.assign({ x: FLIP_X.L, y: 1203, side: 'L' }, fl));
  b.flipper('flipR', Object.assign({ x: FLIP_X.R, y: 1203, side: 'R' }, fl));

  // slingshots (the butterfly-wing triangles): first edge is the rubber kicker
  b.sling('slingL', [182, 990], [230, 1112], [172, 1088]);
  b.sling('slingR', [513, 990], [463, 1112], [522, 1088]);

  // the golden pocket watch + its open lid (scoop) with two short guides
  b.block('watch', ngon(WATCH.x, WATCH.y, WATCH.r, 20), { e: 0.45 });
  // the open lid: its two halves are solid, the middle is the scoop
  b.wall([[298, 647], [320, 632], [328, 666], [306, 662]], { closed: true, style: 'none', e: 0.35 });
  b.wall([[406, 647], [384, 632], [376, 666], [398, 662]], { closed: true, style: 'none', e: 0.35 });
  b.post(null, WATCH.x, 500, 11, { e: 0.4 });   // the watch's crown / bow
  b.hole('scoop', { x0: SCOOP.x0, x1: SCOOP.x1, y0: SCOOP.y0, y1: SCOOP.y1, open: true, holdX: WATCH.x, holdY: 646 });

  // pop bumpers: Earth, Saturn and the crystal heart of the tree
  for (const [id, [x, y, r]] of Object.entries(PLANETS)) b.bumper(id, x, y, r, 1000);
  const R = SATURN_RING, ring = Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2 - Math.PI / 2 + 0.1; return [R.x + Math.cos(a) * R.rx, R.y + Math.sin(a) * R.ry]; });
  b.block('saturnRing', ring, { e: 0.5 });
  b.bumper('crystal', CRYSTAL.x, CRYSTAL.y, CRYSTAL.r, 950);

  // garden guardians (statues): standup targets
  for (const [id, [x, y, r]] of Object.entries(GUARDIANS)) b.targetShape(id, ngon(x, y, r, 10));
  b.targetShape('gL', STATUE_L);
  b.targetShape('gR', STATUE_R);

  // moon-phase inserts: roll-overs on the constellation
  for (const [id, [x, y]] of Object.entries(MOONS)) b.rollover(id, x, y, 16);

  // Starlight Orbit (wire, left lip) and Garden Path (stone walkway, right lip)
  // entryCone 20°: left-flipper shots enter at 0-12° (a real shot); only glancing ~65° entries are refused
  b.ramp('orbit', { lip: { x: 204, y: 832, axis: [-0.36, -0.93], width: 70 }, entryCone: 0.35, assist: { range: 180, cone: 0.34, rate: 2.4 }, path: ORBIT, climb: 0.28, minSpeed: 650, speed: 1800, exitSpeed: 520 });
  // moderate mouth + aim assist: makeable on purpose, but it must not swallow every flipper shot (v1.4.4)
  // entryCone: the mouth faces the left flipper; a near-vertical ball from the right flipper (8-28° off the
  // axis) used to ride up as well, so most right-flipper shots ended on the path. Left-flipper shots are <= 11°.
  b.ramp('path', { lip: { x: 448, y: 702, axis: [0.4, -0.92], width: 80 }, entryCone: 0.25, assist: { range: 175, cone: 0.28, rate: 2.2 }, path: PATH, climb: 0.3, height: 0.35, minSpeed: 490, speed: 1300, exitSpeed: 480 });

  // lane roll-overs, the moon kickback (left) and the angel-wing save (right)
  b.rollover('outL', 86, 1050, 13);
  b.rollover('inL', 132, 1050, 13);
  b.rollover('inR', 546, 1050, 13);
  b.rollover('outR', 589, 1050, 13);
  b.rollover('kickL', 86, 1112, 14);
  b.rollover('kickR', 589, 1112, 14);
  // an outlane ball that was not kicked back disappears under the apron
  b.hole('drainL', { x0: 60, x1: 106, y0: 1172, y1: 1240, open: true });
  b.hole('drainR', { x0: 570, x1: LANE_X0, y0: 1172, y1: 1240, open: true });
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------
const MOON_IDS = Object.keys(MOONS), GUARD_IDS = [...Object.keys(GUARDIANS), 'gL', 'gR'];
const WATCH_PT = { x: WATCH.x, y: WATCH.y };
const MAX_MULT = 5;
const JACKPOT_MAX = 4_000_000;   // jackpot value stops growing here (COSMIC MULTIBALL), v1.4.9
// Time Storm: 6 balls hit everything, so it pays less per hit (v1.7.3): its own smaller jackpot, and every other
// award is worth a quarter instead of being multiplied (see scoreScale). A game with a Storm used to score ~20x one without.
const STORM_JP = { start: 750_000, shot: 100_000, ramp: 50_000, max: 1_500_000 }, STORM_SCALE = 0.25;
const LOCK_HITS = 2;            // hits on the watch that light TIME LOCK (v1.4.9: 3 -> 2, Cosmic Multiball was out of reach)
// RAIL REST (v1.5.2): after a ball finishes the Orbit or the Garden Path, both rail entrances close
// for RAIL_REST seconds (single-ball play only; multiball keeps them open). The orbit returns the ball
// to the left inlane and the path drops it onto a flipper, so the very next flip went straight back onto
// a rail: 1 in 3 rail shots came right after another rail and runs of 3-5 in a row were common.
// While resting, a ball that reaches an entrance passes under the rail into the garden.
const RAIL_REST = 3;              // v1.5.3: 4 -> 3 s (same effect on repeats, balls last a little longer)
const COMBO_WINDOW = 9;           // Starlight Combo: the other rail within 9 s (was 5 s; the rails rest 3 s in between)
const STORM_EVERY = 4;            // every 4th ball into the watch starts the Time Storm
const STORM_BALLS = 5;            // ...which throws in 5 extra balls
const STORM_GLOW = 5;             // seconds the watch lid glows red -> blue -> green
const STORM_RGB = ['255,60,70', '70,140,255', '60,255,120'];
// where Time Storm balls appear (open floor, away from every collider) and how they move off
const STORM_SPAWNS = [
  { x: 200, y: 455, vx: 140, vy: 60 }, { x: 505, y: 455, vx: -140, vy: 60 }, { x: 352, y: 425, vx: 0, vy: 40 },
  { x: 150, y: 640, vx: 90, vy: 40 }, { x: 560, y: 650, vx: -90, vy: 40 }, { x: 360, y: 790, vx: 60, vy: -380 },
  { watch: true },
];
// v1.5.8: combos no longer light the river (it distracted the player mid-play); the Time Storm still does
const RIVER_ON_COMBO = false;
// river light colours per combo
const RIVER_RGB = { starlight: '170,110,255', warp: '255,200,110', planet: '90,200,255', moon: '220,230,255', tour: '255,120,230', storm: '170,110,255' };

const rules = {
  ballSaveSecs: 15,                // v1.5.5: 10 -> 15 s (half the lost balls went in the first seconds)
  tiltPerNudge: 34,

  scoreScale: (g) => (g.vars.storm ? STORM_SCALE : g.mult),

  init(g) {
    g.vars = {
      kickL: true, kickR: true, watchHits: 0, lockLit: false, locks: 0,
      multiball: false, jackpot: 1_500_000, eclipse: false, eclipseLvl: 0, hands: 0, handsTo: 0,
      combo: { last: null, t: -99, n: 0 }, comboLit: null, rampCount: 0, railRest: -99,
      stormCount: 0, storm: false, stormT0: -99, river: null,
      cx: { scoopT: -99, tour: {} },   // new-combo trackers
      stats: { ramps: 0, moons: 0, guards: 0, watch: 0, pops: 0 },
    };
  },

  ballStart(g) {
    const v = g.vars;
    g.mult = 1;
    v.stats = { ramps: 0, moons: 0, guards: 0, watch: 0, pops: 0 };
    v.combo = { last: null, t: -99, n: 0 }; v.comboLit = null; v.rampCount = 0; v.railRest = -99;
    v.kickL = true;
  },

  update(g, dt) {
    const v = g.vars;
    for (const b of g.balls) {
      const k = b.kickTurn; if (!k) continue;
      if (b.vy > 0 || b.ride) { b.kickTurn = null; continue; }   // blocked: forget the turn
      if (b.y < k.y) { const l = Math.hypot(k.v[0], k.v[1]); b.y = k.y; b.px = b.x; b.py = b.y; b.vx = k.v[0] / l * k.sp; b.vy = k.v[1] / l * k.sp; b.kickTurn = null;
        // the moon / angel "pushes" the ball back into play: a small burst + chime where it turns
        g.sparks(b.x, b.y, k.color, 14); g.sparks(b.x, b.y, '#ffffff', 6); g.sfx.play('save'); g.haptic('light');
      }
    }
    if (v.comboLit && g.time - v.combo.t > COMBO_WINDOW) v.comboLit = null;
    // rail rest: entrances closed for a few seconds after a rail, never during multiball
    const closed = railsResting(g);
    let reopened = false;
    for (const r of g.builder.ramps) {
      if (r.enabled === false && !closed) { r.flash = 1; reopened = true; }   // reopened: the entrance blinks once
      r.enabled = !closed;
    }
    if (reopened && FEEL.railOpen.on && g.state === 'play') g.sfx.play('railOpen', FEEL.railOpen.volume);
    v.hands += (v.handsTo - v.hands) * Math.min(1, dt * 6);   // clock hands glide to the new hour
  },

  hit(g, el, ball, speed) {
    const v = g.vars, S = v.stats;
    switch (el.kind) {
      case 'bumper':
        S.pops++;
        if (el.id === 'earth' || el.id === 'saturn') planetHop(g, el.id, ball);
        if (el.id === 'crystal') {
          g.addScore(5130);
          if (v.eclipse) eclipseJackpot(g, ball);
        } else g.addScore(3000);
        break;
      case 'sling': g.addScore(1010); break;
      case 'target': guardianHit(g, el, ball); break;
      case 'block':
        if (el.id === 'saturnRing') {
          g.addScore(3000); S.pops++; g.el.saturn.flash = 1; g.sfx.play('bumper'); planetHop(g, 'saturn', ball);
          break;
        }
        if (el.id === 'watch') {
          g.addScore(5000); S.watch++;
          if (speed > 900) { g.shake(Math.min(6, speed / 300)); g.hitStop(0.03); g.haptic('light'); }
          if (v.multiball || v.lockLit) break;
          watchProgress(g);
        }
        break;
      default: break;
    }
  },

  rollover(g, s, b) {
    const v = g.vars;
    if (MOONS[s.id]) return moonHit(g, s, b);
    if (s.id === 'inL' || s.id === 'inR') { g.addScore(5000); return; }
    if (s.id === 'outL' || s.id === 'outR') { g.addScore(25000); return; }
    if (b.vy <= 0 || g.tilted) return;
    if (s.id === 'kickL' && v.kickL) { v.kickL = false; kick(g, b, 'MOON KICKBACK', '#c9d8ff', 86); }
    else if (s.id === 'kickR' && v.kickR) { v.kickR = false; kick(g, b, 'ANGEL SAVE', '#ffb7f0', 589); }
  },

  hole(g, hole, b) {
    const v = g.vars;
    if (hole.id === 'drainL' || hole.id === 'drainR') { g.drain(b); return true; }
    if (hole.id !== 'scoop') return false;
    g.sfx.play('lock'); g.shake(6); g.hitStop(0.06); g.haptic('medium');
    v.cx.scoopT = g.time; tourMark(g, 'watch', b);
    // every 4th ball into the watch (outside a multiball) starts the TIME STORM
    if (!v.multiball) {
      v.stormCount++;
      if (v.stormCount >= STORM_EVERY) { v.stormCount = 0; startStorm(g, b, hole); return true; }
      g.popup(WATCH.x + 70, 690, 'STORM ' + v.stormCount + '/' + STORM_EVERY, { color: 'rgb(' + STORM_RGB[(v.stormCount - 1) % 3] + ')', size: 15, life: 1.2 });
    }
    if (v.multiball) {
      // multiball jackpots are flat (not x the playfield multiplier): at 5X they made one Storm worth ~40 normal games (v1.4.9)
      const pts = g.addScore(v.jackpot, WATCH_PT, true); growJackpot(v, 500_000, STORM_JP.shot); g.event('jackpot');
      g.stat('jackpots');
      g.sfx.play('jackpot'); g.flash(v.storm ? '#b48cff' : '#ffd27a', 0.4); g.lightshow('jackpot', 2); g.haptic('heavy');
      g.message([v.storm ? 'STORM JACKPOT' : 'TIME JACKPOT', fmt(pts)], 2.2, { blink: true, prio: 7, color: v.storm ? '#c9a8ff' : '#ffd27a' });
      g.holdBall(b, hole, 0.7, ejectFromScoop);
      return true;
    }
    if (v.lockLit) {
      v.locks++; v.lockLit = false; v.watchHits = 0;
      g.addScore(500_000, WATCH_PT); g.event('lock');
      if (v.locks >= 3) { v.locks = 0; startMultiball(g, b, hole); return true; }
      g.lightshow('watch', 1.4);
      g.popup(WATCH.x, 700, 'BALL LOCKED ' + v.locks + '/3', { color: '#ffd27a', size: 20, life: 1.5 });
      g.message(['TIME LOCK', v.locks + ' / 3'], 1.8, { prio: 5 });
      g.holdBall(b, hole, 1.4, ejectFromScoop);
      return true;
    }
    // unlit: the watch swallows the ball, ticks and spits it out; it counts as a hit on the
    // watch toward TIME LOCK (v1.5.0: it used to say "N HITS TO LOCK" without any progress)
    g.addScore(25000, WATCH_PT);
    if (!watchProgress(g)) { const n = LOCK_HITS - v.watchHits; g.message(['POCKET WATCH', n + (n === 1 ? ' HIT' : ' HITS') + ' TO LOCK'], 1.4, { prio: 2 }); }
    g.holdBall(b, hole, 0.7, ejectFromScoop);
    return true;
  },

  rampComplete(g, r, b) {
    const v = g.vars;
    if (r.id === 'path') pathExit(b);
    v.stats.ramps++; g.stat('ramps'); v.rampCount++;
    const pts = g.addScore(r.id === 'orbit' ? 100000 : 75000, b);
    g.sfx.play('rampDone');
    // TIME WARP: out of the watch and straight up a ramp
    if (g.time - v.cx.scoopT < 6) { v.cx.scoopT = -99; comboAward(g, 'TIME WARP', 300_000, 'timeWarp', 'warp', b); }
    tourMark(g, r.id, b);
    if (v.multiball) { const up = growJackpot(v, 250_000, STORM_JP.ramp); g.popup(b.x, b.y - 30, up > 0 ? 'JACKPOT +' + Math.round(up / 1000) + 'K' : 'JACKPOT MAX', { color: '#ffd27a', size: 18 }); }
    if (!v.multiball && g.balls.length <= 1 && !g.practice) {
      v.railRest = g.time + RAIL_REST;
      if (FEEL.railClose.on) g.sfx.play('railClose', FEEL.railClose.volume);
    }
    // STARLIGHT COMBO: alternate Orbit <-> Garden Path within COMBO_WINDOW seconds
    if (v.combo.last && v.combo.last !== r.id && g.time - v.combo.t < COMBO_WINDOW) {
      v.combo.n++;
      const c = g.addScore(250000 * v.combo.n);
      g.stats.maxCombo = Math.max(g.stats.maxCombo || 0, v.combo.n + 1);
      g.event('combo'); g.sfx.play('combo'); g.flash('#9fe8ff', 0.25); g.lightshow('combo', 1.3); g.haptic('medium');
      if (RIVER_ON_COMBO) riverGlow(g, 'starlight', 3.5);
      g.popup(b.x, b.y - 40, 'STARLIGHT x' + (v.combo.n + 1), { color: '#9fe8ff', size: 26, life: 1.5 });
      g.message(['STARLIGHT COMBO x' + (v.combo.n + 1), fmt(c)], 2, { prio: 5, color: '#9fe8ff' });
    } else {
      v.combo.n = 0;
      g.message([r.id === 'orbit' ? 'STARLIGHT ORBIT' : 'GARDEN PATH', fmt(pts)], 1.4, { prio: 2 });
    }
    v.combo.last = r.id; v.combo.t = g.time;
    v.comboLit = r.id === 'orbit' ? 'path' : 'orbit';
    if (v.rampCount % 6 === 0) raiseMult(g, 'ORBIT MASTER');
  },

  // a resumed game starts its ball fresh: no multiball in progress
  restore(g) {
    const v = g.vars;
    v.multiball = false; v.storm = false; v.river = null; v.jackpot = 1_500_000; v.comboLit = null;
    v.stormCount ??= 0; v.cx = { scoopT: -99, tour: {} };
  },

  multiballEnd(g) {
    const v = g.vars;
    if (!v.multiball) return;
    const wasStorm = v.storm;
    v.multiball = false; v.storm = false; v.jackpot = 1_500_000;
    g.message([wasStorm ? 'TIME STORM' : 'COSMIC MULTIBALL', 'OVER'], 1.8, { prio: 4 });
    // after a Time Storm the next goal is shown at once: TIME LOCK is lit (v1.5.0)
    if (wasStorm && !v.lockLit) {
      v.lockLit = true; g.sfx.play('ready'); g.lightshow('watch', 1.2);
      g.popup(WATCH.x, 700, 'TIME LOCK LIT!', { color: '#ffd27a', size: 22, life: 1.5 });
      g.message(['TIME LOCK LIT', 'SHOOT THE WATCH'], 2, { prio: 4 });
    }
  },

  // end-of-ball "Bonus Garden" (the engine multiplies the sum by the multiplier)
  bonus(g) {
    const s = g.vars.stats;
    return [
      { label: 'Orbits', n: s.ramps, value: s.ramps * 25000 },
      { label: 'Moon Phases', n: s.moons, value: s.moons * 10000 },
      { label: 'Guardians', n: s.guards, value: s.guards * 15000 },
      { label: 'Watch Ticks', n: s.watch, value: s.watch * 5000 },
      { label: 'Planets', n: s.pops, value: s.pops * 1000 },
    ].filter((i) => i.value > 0);
  },

  summary(g) {
    const s = g.stats;
    return [
      ['מסילות', s.ramps || 0], ['ג׳קפוטים', s.jackpots || 0], ['Multiball', s.multiballs || 0],
      ['קומבו מקסימלי', s.maxCombo ? 'x' + s.maxCombo : '-'], ['מכפיל מקסימלי', (s.maxMult || 1) + 'X'],
      ['Time Storm', s.storms || 0], ['קומבו מיוחדים', s.combos || 0],
    ];
  },
};

// The watch kicks the ball out onto the middle of a flipper (alternating left / right), never into
// the gap between the flipper tips (x 296-400) where it used to drain straight down the middle.
// Measured landing points at the flippers: vx ±140..165 -> x 262-274 (left) / 430-444 (right).
// The stone path's exit alternates: once onto the middle of the left flipper, once
// onto the middle of the right one (both measured to land 10/10 on a raised flipper).
// A single fixed exit fed the same flipper every time and the next shot went straight
// back into the path.
let pathSide = 1;
function pathExit(b) {
  pathSide = -pathSide;
  const [dx, dy] = pathSide < 0 ? [-0.05, 1] : [0.8, 1], l = Math.hypot(dx, dy), sp = 480;
  b.vx = dx / l * sp + (Math.random() - 0.5) * 12; b.vy = dy / l * sp;
}
let ejectSide = 1;
function ejectFromScoop() {
  ejectSide = -ejectSide;
  return { x: WATCH.x + (Math.random() - 0.5) * 6, y: 676, vx: ejectSide * (140 + Math.random() * 25), vy: 400 + Math.random() * 20 };
}

function kick(g, b, name, color, x) {
  g.event('kickback');
  b.y = 1092; b.x = x; b.vx = 0; b.vy = -1750;
  // The statues sit right above both outlanes: a straight-up kick hit the left statue
  // and bounced into the centre drain. Once the ball clears the top of the lane it is
  // turned back into play (measured 12/12 caught): left -> upper playfield, right ->
  // across to the moons and back down to the right flipper.
  b.kickTurn = x < 300 ? { y: 955, v: [0.8, -1], sp: 1600, color } : { y: 972, v: [-1.04, -1], sp: 1600, color };
  g.sfx.play('kickback'); g.shake(8); g.flash(color, 0.2); g.hitStop(0.05); g.haptic('medium');
  g.popup(x + (x < 300 ? 40 : -40), 1060, name + '!', { color, size: 20 });
  g.message([name], 1.5, { prio: 5 });
}

// one hit on the pocket watch (its body, or a ball into the unlit lid) toward TIME LOCK;
// returns true when this hit lit the lock
function watchProgress(g) {
  const v = g.vars;
  v.watchHits++; v.handsTo += 1;
  if (v.watchHits < LOCK_HITS) { g.sfx.play('targetLit'); return false; }
  v.lockLit = true; g.sfx.play('ready'); g.lightshow('watch', 1.2);
  g.popup(WATCH.x, 700, 'TIME LOCK LIT!', { color: '#ffd27a', size: 22, life: 1.5 });
  g.message(['TIME LOCK', 'SHOOT THE WATCH'], 2, { prio: 4 });
  return true;
}

// the multiball jackpot grows with every shot and ramp, up to its cap; returns how much it grew
function growJackpot(v, normal, storm) {
  const was = v.jackpot;
  v.jackpot = Math.min(v.storm ? STORM_JP.max : JACKPOT_MAX, was + (v.storm ? storm : normal));
  return v.jackpot - was;
}

function raiseMult(g, why) {
  if (g.mult >= MAX_MULT) { g.addScore(100000); return; }
  // during a Time Storm the multiplier stays where it was when the storm began (v1.5.0):
  // with 6 balls it used to climb to 5X inside one storm
  if (g.vars.storm) { const p = g.addScore(100000); g.popup(CX, 1080, why + ' +' + fmt(p), { color: '#7ff2e0', size: 18, life: 1.2 }); return; }
  g.mult++;
  g.sfx.play('mult'); g.flash('#9fe8ff', 0.3); g.lightshow('mult', 1.4);
  g.popup(CX, 1080, 'MULTIPLIER ' + g.mult + 'X', { color: '#7ff2e0', size: 24, life: 1.5 });
  g.message([why, 'MULTIPLIER ' + g.mult + 'X'], 2, { prio: 4 });
}

function moonHit(g, s, b) {
  const v = g.vars;
  g.addScore(s.lit ? 2000 : 10000);
  // MOON RUN: the same ball rolls over 3 different moon phases within 2.5 s
  if (b) {
    const ms = (b.cxMoons || []).filter((m) => g.time - m.t < 2.5 && m.id !== s.id); ms.push({ id: s.id, t: g.time }); b.cxMoons = ms;
    if (ms.length >= 3) { b.cxMoons = []; comboAward(g, 'MOON RUN', 100_000, 'moonRun', 'moon', b); }
  }
  if (s.lit) return;
  s.lit = true; v.stats.moons++; g.sfx.play('targetLit');
  const moons = MOON_IDS.map((id) => g.el[id]);
  if (moons.every((m) => m.lit)) {
    const pts = g.addScore(250000, b); g.event('fullMoon');
    g.lightshow('moon', 1.8); g.sfx.play('combo');
    g.message(['FULL MOON', v.eclipse ? '+' + fmt(pts) : 'ECLIPSE JACKPOT LIT'], 2.2, { prio: 5, color: '#e8f0ff' });
    if (!v.eclipse) g.after(2.3, () => g.message(['ECLIPSE JACKPOT', 'HIT THE TREE CRYSTAL'], 2, { prio: 4 }));
    v.eclipse = true;
    g.after(0.8, () => moons.forEach((m) => (m.lit = false)));
    raiseMult(g, 'FULL MOON');
  }
}

function guardianHit(g, el, ball) {
  const v = g.vars;
  g.addScore(el.lit ? 5000 : 25000); v.stats.guards++;
  if (el.lit) return;
  el.lit = true; g.sfx.play('targetLit');
  const gs = GUARD_IDS.map((id) => g.el[id]);
  if (gs.every((t) => t.lit)) {
    gs.forEach((t) => (t.lit = false));
    const pts = g.addScore(200000, ball); g.event('garden');
    const was = v.kickL && v.kickR;
    v.kickL = true; v.kickR = true;
    g.lightshow('garden', 1.6); g.sfx.play('ready');
    g.message(['GARDEN AWAKENED', was ? '+' + fmt(pts) : 'KICKBACK + SAVE LIT'], 2, { prio: 4, color: '#b8ffb0' });
    raiseMult(g, 'GARDEN AWAKENED');
  }
}

function eclipseJackpot(g, ball) {
  const v = g.vars;
  v.eclipse = false; g.event('eclipse');
  if (!v.storm) v.eclipseLvl++;   // only grows outside the Storm (v1.7.3)
  const pts = g.addScore(1_000_000 + 250_000 * Math.max(0, v.eclipseLvl - 1), ball);
  g.stat('jackpots');
  g.sfx.play('jackpot'); g.flash('#e8f0ff', 0.5); g.shake(12); g.hitStop(0.1); g.haptic('heavy');
  g.lightshow('eclipse', 2.4); g.sparks(ball.x, ball.y, '#bfe8ff', 30, 420);
  g.message(['ECLIPSE JACKPOT', fmt(pts)], 2.6, { blink: true, prio: 6, color: '#e8f0ff' });
}

// ---- special combos (they no longer light the river, v1.5.8) ---------------------------------------------------
function riverGlow(g, kind, secs) { g.vars.river = { rgb: RIVER_RGB[kind] || RIVER_RGB.starlight, t0: g.time, until: g.time + secs }; }
function comboAward(g, name, points, event, kind, b) {
  const pts = g.addScore(points, b);
  g.stat('combos'); g.event(event);
  g.sfx.play('combo'); g.haptic('medium'); if (RIVER_ON_COMBO) riverGlow(g, kind, 3);
  if (b) g.popup(b.x, b.y - 40, name + '!', { color: 'rgb(' + RIVER_RGB[kind] + ')', size: 20, life: 1.4 });
  g.message([name, fmt(pts)], 1.8, { prio: 5, color: 'rgb(' + RIVER_RGB[kind] + ')' });
}
// PLANET HOP: the SAME ball hits Earth then Saturn (or back) within 2.5 s
// (tracked on the ball, so balls of a multiball never combine into a fake hop)
function planetHop(g, id, b) {
  if (!b) return;
  if (b.cxPlanet && b.cxPlanet !== id && g.time - b.cxPlanetT < 2.5) { b.cxPlanet = null; comboAward(g, 'PLANET HOP', 50_000, 'planetHop', 'planet', b); return; }
  b.cxPlanet = id; b.cxPlanetT = g.time;
}
// GRAND TOUR: Starlight Orbit + Garden Path + the watch, all within 12 s
function tourMark(g, id, b) {
  const tr = g.vars.cx.tour; tr[id] = g.time;
  if (['orbit', 'path', 'watch'].every((k) => g.time - (tr[k] ?? -99) < 12)) {
    g.vars.cx.tour = {};
    comboAward(g, 'GRAND TOUR', 1_000_000, 'grandTour', 'tour', b);
    g.lightshow('combo', 1.6); g.flash('#ff8ae6', 0.3);
  }
}

// ---- TIME STORM: 5 extra balls from all over the garden --------------------------------
function startStorm(g, b, hole) {
  const v = g.vars;
  v.multiball = true; v.storm = true; v.stormT0 = g.time; v.jackpot = STORM_JP.start;
  g.stat('storms'); g.event('storm');
  g.sfx.play('multiball'); g.shake(18); g.flash('#ff4050', 0.6); g.hitStop(0.12); g.haptic('heavy');
  g.lightshow('storm', STORM_GLOW); riverGlow(g, 'storm', STORM_GLOW);
  g.popup(WATCH.x, 700, 'TIME STORM!', { color: '#ff7a8a', size: 26, life: 2.2 });
  g.message(['TIME STORM', STORM_BALLS + ' BALLS!'], 3, { blink: true, prio: 8, color: '#ff7a8a' });
  g.holdBall(b, hole, 1.0, ejectFromScoop);
  // the 5 balls appear one by one at random places while the lid glows
  const spots = STORM_SPAWNS.slice().sort(() => Math.random() - 0.5).slice(0, STORM_BALLS);
  spots.forEach((sp, i) => {
    g.scheduleBall(0.5 + i * 0.85, () => {
      if (!v.storm) return;
      const e = sp.watch ? ejectFromScoop() : { x: sp.x + (Math.random() - 0.5) * 16, y: sp.y, vx: sp.vx + (Math.random() - 0.5) * 60, vy: sp.vy };
      g.addBall(e.x, e.y, e.vx, e.vy);
      const rgb = STORM_RGB[Math.min(2, Math.floor((g.time - v.stormT0) / (STORM_GLOW / 3)))];
      g.sparks(e.x, e.y, 'rgb(' + rgb + ')', 18, 260); g.sfx.play('launch'); g.shake(4); g.haptic('light');
    });
  });
  g.ballSaveUntil = g.time + 20;
}

function startMultiball(g, b, hole) {
  const v = g.vars;
  v.multiball = true; v.jackpot = 1_500_000;
  g.stat('multiballs'); g.event('multiball');
  g.sfx.play('multiball'); g.shake(16); g.flash('#ffd27a', 0.8); g.hitStop(0.12); g.haptic('heavy');
  g.lightshow('multiball', 3.4);
  g.popup(WATCH.x, 700, 'COSMIC MULTIBALL!', { color: '#ffd27a', size: 24, life: 2.2 });
  g.message(['COSMIC', 'MULTIBALL'], 3, { blink: true, prio: 8, color: '#ffd27a' });
  g.holdBall(b, hole, 2.0, ejectFromScoop);
  for (let i = 0; i < 2; i++) {
    g.scheduleBall(2.6 + i * 0.8, () => {
      if (!v.multiball) return;
      const e = ejectFromScoop(); g.addBall(e.x, e.y, e.vx, e.vy); g.sfx.play('launch'); g.shake(5); g.haptic('light');
    });
  }
  g.ballSaveUntil = g.time + 15;
}

// ---------------------------------------------------------------------------
//  Artwork: the image + light/animation overlays
// ---------------------------------------------------------------------------
const ARROWS = {
  orbit: { x: 252, y: 905, to: [205, 835] },
  center: { x: 352, y: 760, to: [352, 680] },
  path: { x: 415, y: 790, to: [446, 705] },
};
for (const a of Object.values(ARROWS)) a.ang = Math.atan2(a.to[1] - a.y, a.to[0] - a.x);

const LAMPS = [
  ...Object.values(MOONS), ...Object.values(GUARDIANS).map(([x, y]) => [x, y]), [112, 768], [570, 870], ...VORTEX.map(([x, y]) => [x, y]),
  ...Object.values(PLANETS).map(([x, y]) => [x, y]), [CRYSTAL.x, CRYSTAL.y], [WATCH.x, WATCH.y],
  [86, 1050], [132, 1050], [546, 1050], [589, 1050], [204, 832], [446, 700], ...Object.values(ARROWS).map((a) => [a.x, a.y]),
  [175, 553], [588, 428], [352, 420], [260, 640], [450, 640],
];
const SHOW_COL = { storm: '255,90,110', eclipse: '200,230,255', multiball: '255,210,120', jackpot: '255,200,90', combo: '140,230,255', mult: '110,245,225', watch: '255,200,110', moon: '220,230,255', garden: '170,255,160', bonus: '180,220,255' };

function showLevel(s, x, y, t) {
  const p = t - s.t0, left = s.until - t, fade = Math.min(1, left * 2);
  let a = 0;
  switch (s.name) {
    case 'eclipse': case 'jackpot': case 'watch': { // ring wave from the watch
      const d = Math.hypot(x - WATCH.x, y - WATCH.y), w = (p * 900) % 750;
      a = Math.max(0, 1 - Math.abs(d - w) / 90); break;
    }
    case 'multiball': a = Math.sin(y / 60 - p * 14) > 0.3 ? 1 : 0.1; break;
    case 'storm': a = Math.sin(Math.hypot(x - WATCH.x, y - 648) / 45 - p * 12) > 0.4 ? 1 : 0.1; break;
    case 'combo': a = Math.sin(x / 50 + p * 16 * (Math.floor(p * 2) % 2 ? 1 : -1)) > 0.2 ? 1 : 0; break;
    case 'mult': case 'garden': a = Math.max(0, 1 - Math.abs(y - (1250 - p * 900)) / 110); break;
    case 'moon': a = Math.max(0, Math.sin(Math.atan2(y - 920, x - 352) * 2 + p * 10)); break;
    case 'bonus': a = Math.sin(p * 9 + x / 80 + y / 120) > 0.4 ? 0.8 : 0.15; break;
    default: a = Math.floor(p * 10) % 2 ? 0.9 : 0.1; break;
  }
  return a * fade;
}

function drawStatic(ctx, g) {
  ctx.fillStyle = '#05060d'; ctx.fillRect(0, TOP, W, BOTTOM - TOP);
  const pf = g.assets.playfield;
  if (pf) ctx.drawImage(pf, 0, TOP, W, BOTTOM - TOP);
  // shooter lane cut into the right rail
  const lg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0);
  lg.addColorStop(0, 'rgba(0,0,0,0.75)'); lg.addColorStop(0.5, 'rgba(20,18,40,0.5)'); lg.addColorStop(1, 'rgba(0,0,0,0.75)');
  ctx.fillStyle = lg; ctx.fillRect(LANE_X0, 380, LANE_X1 - LANE_X0, 955);
  ctx.strokeStyle = 'rgba(200,210,255,0.35)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(LANE_X0, 398); ctx.lineTo(LANE_X0, 1335); ctx.moveTo(LANE_X1, 370); ctx.lineTo(LANE_X1, 1335); ctx.stroke();
  ctx.save(); ctx.translate((LANE_X0 + LANE_X1) / 2, 1000); ctx.rotate(-Math.PI / 2);
  ctx.font = 'bold 18px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(140,230,255,0.55)'; ctx.fillText('LAUNCH ▶', 0, 0); ctx.restore();
}

function railsResting(g) {
  const v = g.vars;
  return !g.practice && g.time < (v.railRest ?? -99) && !v.multiball && g.balls.length <= 1;
}

function hints(g, t) {
  const v = g.vars, out = {};
  const slow = 0.45 + 0.35 * Math.sin(t * 4), fast = Math.sin(t * 12) > -0.2 ? 1 : 0.25;
  if (v.multiball) out.center = ['255,210,110', fast, 'JACKPOT'];
  else if (v.lockLit) out.center = ['255,210,110', fast, 'LOCK ' + (v.locks + 1)];
  else out.center = ['255,210,110', slow * 0.6, (LOCK_HITS - v.watchHits) + ' TO LOCK'];
  for (const id of ['orbit', 'path']) {
    const rgb = id === 'path' ? '170,255,160' : '140,230,255';
    if (railsResting(g)) out[id] = [rgb, v.comboLit === id ? 0.3 : 0.04, v.comboLit === id ? 'COMBO' : ''];   // closed: arrow dark (combo waits)
    else out[id] = v.comboLit === id ? [rgb, fast, 'COMBO'] : [rgb, 0.14 + 0.08 * Math.sin(t * 2 + (id === 'path' ? 2 : 0)), ''];
  }
  return out;
}

function drawDynamic(ctx, g, t) {
  const v = g.vars, el = g.el, play = g.state === 'play' || g.state === 'ballEnd';
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  // the tree's crystal heart breathes; turns bright white when the Eclipse Jackpot is lit
  const cr = el.crystal;
  glow(ctx, CRYSTAL.x, CRYSTAL.y - 10, 56, v.eclipse ? '220,240,255' : '90,230,255', (v.eclipse ? 0.55 + 0.35 * Math.sin(t * 9) : 0.22 + 0.1 * Math.sin(t * 1.7)) + cr.flash * 0.8);
  glow(ctx, 352, 300, 80, '90,220,255', 0.12 + 0.06 * Math.sin(t * 0.9));

  // pocket watch: golden aura, brighter when the lock is lit / multiball
  const wa = v.multiball ? 0.55 + 0.35 * Math.sin(t * 10) : v.lockLit ? 0.45 + 0.3 * Math.sin(t * 6) : 0.12 + 0.05 * Math.sin(t * 2);
  glow(ctx, WATCH.x, WATCH.y, 95, '255,200,110', wa + el.watch.flash * 0.7);
  if (el.watch.flash > 0.05) { ctx.strokeStyle = `rgba(255,220,150,${el.watch.flash})`; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(WATCH.x, WATCH.y, WATCH.r + 4 + (1 - el.watch.flash) * 16, 0, 7); ctx.stroke(); }
  glow(ctx, WATCH.x, 648, 40, '255,220,140', v.lockLit || v.multiball ? 0.6 + 0.3 * Math.sin(t * 8) : 0.08);
  // lock lamps on the lid
  for (let i = 0; i < 3; i++) {
    const on = v.locks > i || (v.multiball && Math.sin(t * 10 + i) > 0);
    const next = !v.multiball && i === v.locks && v.lockLit;
    glow(ctx, 330 + i * 22, 690, on ? 13 : 8, '255,200,90', on ? 0.9 : next ? (Math.sin(t * 10) > 0 ? 0.8 : 0.1) : 0.2);
  }

  // TIME STORM: the watch lid glows red, then blue, then green (5 s split in three)
  const sp = t - v.stormT0;
  if (v.storm && sp >= 0 && sp < STORM_GLOW) {
    const rgb = STORM_RGB[Math.min(2, Math.floor(sp / (STORM_GLOW / 3)))], pulse = 0.8 + 0.2 * Math.sin(t * 14);
    glow(ctx, WATCH.x, 650, 78, rgb, pulse);
    glow(ctx, WATCH.x, 650, 50, rgb, 1); glow(ctx, WATCH.x, 650, 34, rgb, 1);   // strong core: pure colour over the gold lid
    glow(ctx, WATCH.x, WATCH.y, 120, rgb, 0.35 * pulse);
  }
  // storm progress: 4 small lamps under the lid, one per ball into the watch
  for (let i = 0; i < STORM_EVERY; i++) {
    const on = v.storm ? Math.sin(t * 9 + i) > 0 : i < v.stormCount;
    const next = !v.storm && !v.multiball && i === v.stormCount;
    glow(ctx, WATCH.x - (STORM_EVERY - 1) * 10 + i * 20, 712, on ? 10 : 7, STORM_RGB[i % 3], on ? 0.9 : next ? 0.25 + 0.25 * Math.sin(t * 6) : 0.1);
  }
  // the blue cosmic river lights up while a combo is running: light flows downstream
  if (v.river && t < v.river.until) {
    const R2 = v.river, fade = Math.min(1, (R2.until - t) * 1.5, (t - R2.t0) * 4);
    let dist = 0;
    for (let i = 0; i < RIVER.length - 1; i++) {
      const [x0, y0] = RIVER[i], [x1, y1] = RIVER[i + 1], len = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(len / 16);
      for (let k = 0; k < n; k++) {
        const f = k / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f, d = dist + len * f;
        const wave = 0.5 + 0.5 * Math.sin(d / 38 - (t - R2.t0) * 9);
        glow(ctx, x, y, 44, R2.rgb, fade * (0.22 + 0.5 * wave));
      }
      dist += len;
    }
  }

  // planets
  for (const id of Object.keys(PLANETS)) {
    const b = el[id];
    glow(ctx, b.x, b.y, b.r * 2.5, id === 'earth' ? '90,180,255' : '255,210,150', b.flash * 1.0 + 0.08);
    if (b.flash > 0.05) { ctx.strokeStyle = `rgba(200,240,255,${b.flash})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 5 + (1 - b.flash) * 14, 0, 7); ctx.stroke(); }
  }
  // slings (wings)
  for (const id of ['slingL', 'slingR']) {
    const s = el[id];
    if (s.flash > 0.05) {
      ctx.strokeStyle = `rgba(255,180,250,${s.flash})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
      glow(ctx, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 60, '255,150,240', s.flash * 0.6);
    }
  }
  // guardians: lit = solid, unlit = slow "shoot me" pulse
  for (const id of GUARD_IDS) {
    const s = el[id], [x, y] = centroid(s.pts);
    glow(ctx, x, y, 34, '255,120,230', s.lit ? 0.75 + 0.2 * Math.sin(t * 7) : Math.max(s.flash * 0.9, play ? 0.14 + 0.12 * Math.sin(t * 3 + x) : 0));
  }
  // moon phases
  for (const id of MOON_IDS) {
    const s = el[id];
    glow(ctx, s.x, s.y, 30, '230,240,255', s.lit ? 0.7 + 0.15 * Math.sin(t * 5 + s.x) : Math.max(s.flash, 0.06));
  }
  if (v.eclipse) for (const id of MOON_IDS) { const s = el[id]; glow(ctx, s.x, s.y, 18, '200,230,255', 0.3 + 0.3 * Math.sin(t * 8 + s.y)); }
  // ramp entrances (combo shot flashes)
  for (const r of g.builder.ramps) {
    const s = r.sensor, mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
    const on = v.comboLit === r.id && Math.sin(t * 10) > -0.2;
    glow(ctx, mx, my, 40, r.id === 'path' ? '170,255,160' : '140,230,255', on && r.enabled !== false ? 0.85 : r.flash * 0.8);
    if (r.enabled === false) {   // resting rail: a dim amber bar across the entrance
      const k = Math.min(1, (v.railRest - g.time) * 2);
      ctx.strokeStyle = `rgba(255,170,90,${0.45 * k})`; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    }
  }
  // multiplier vortex discs: reached = solid, next one pulses
  for (const [x, y, m] of VORTEX) {
    let a = g.mult >= m ? 0.8 + 0.15 * Math.sin(t * 3 + m) : 0.05;
    if (play && g.mult + 1 === m) a = 0.12 + 0.12 * Math.sin(t * 4);
    glow(ctx, x, y, 34, '110,245,225', a);
  }
  // kickback / save crescent moons
  glow(ctx, 100, 1000, 12, '255,120,60', v.kickL ? 0.8 : 0.1);
  glow(ctx, 575, 1005, 12, '255,120,60', v.kickR ? 0.8 : 0.1);
  for (const id of ['outL', 'inL', 'inR', 'outR']) glow(ctx, el[id].x, el[id].y, 20, '255,230,170', el[id].flash);

  // light show overlay
  const show = g.show || (g.state === 'ballEnd' ? { name: 'bonus', t0: 0, until: t + 9 } : null);
  if (show) {
    const rgb = show.name === 'storm' ? STORM_RGB[Math.min(2, Math.floor((t - show.t0) / (STORM_GLOW / 3)))] : SHOW_COL[show.name] || '180,220,255';
    for (const [x, y] of LAMPS) { const a = showLevel(show, x, y, t); if (a > 0.05) glow(ctx, x, y, 34, rgb, a * 0.75); }
  }
  ctx.restore();

  // clock hands on the watch face: each watch hit advances one hour
  const hA = v.hands / 12 * Math.PI * 2 - Math.PI / 2, mA = v.hands * Math.PI * 2 - Math.PI / 2 + t * 0.2;
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(40,24,10,0.9)'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(WATCH.x, WATCH.y + 8); ctx.lineTo(WATCH.x + Math.cos(hA) * 24, WATCH.y + 8 + Math.sin(hA) * 24); ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(WATCH.x, WATCH.y + 8); ctx.lineTo(WATCH.x + Math.cos(mA) * 36, WATCH.y + 8 + Math.sin(mA) * 36); ctx.stroke();
  ctx.fillStyle = '#c89a4a'; ctx.beginPath(); ctx.arc(WATCH.x, WATCH.y + 8, 4, 0, 7); ctx.fill();
  ctx.restore();

  if (play) {
    const h = hints(g, t);
    for (const [id, [rgb, a, label]] of Object.entries(h)) { const A2 = ARROWS[id]; arrow(ctx, A2.x, A2.y, A2.ang, 20, rgb, a, label); }
  }
  pill(ctx, 86, 1160, 16, 70, 'KICKBACK', '190,215,255', v.kickL && play, t);
  const saveLeft = g.ballSaveUntil - g.time;
  const rOn = (v.kickR || saveLeft > 0) && play;
  pill(ctx, 589, 1160, 16, 70, saveLeft > 0 ? 'SAVE ' + Math.ceil(saveLeft) : 'ANGEL', '255,160,240', rOn, t);

  // plunger
  const P = g.table.plunger, py = P.restY + g.plunger.pull * P.maxPull;
  ctx.save(); ctx.strokeStyle = '#b8bfd0'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i <= 18; i++) { const y = py + 6 + (1330 - py - 6) * i / 18; ctx.lineTo(i % 2 ? LANE_X1 - 6 : LANE_X0 + 6, y); }
  ctx.stroke();
  const pg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0); pg.addColorStop(0, '#5a4a7a'); pg.addColorStop(0.5, '#d8c8ff'); pg.addColorStop(1, '#4a3a6a');
  ctx.fillStyle = pg; ctx.fillRect(LANE_X0 + 3, py, LANE_X1 - LANE_X0 - 6, 9);
  if (g.state === 'play' && g.ballInLane() && g.plunger.pull < 0.02 && Math.sin(t * 5) > 0) {
    ctx.fillStyle = 'rgba(140,230,255,0.9)'; ctx.font = 'bold 13px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('▲', (LANE_X0 + LANE_X1) / 2, P.restY - 40);
  }
  ctx.restore();

  // drifting fireflies / stardust over the garden
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) {
    const ph = (t * 0.05 + i * 0.137) % 1;
    const x = 110 + ((i * 97) % 480) + Math.sin(t * 0.8 + i) * 14, y = 1180 - ph * 880;
    const a = Math.sin(ph * Math.PI) * (0.35 + 0.25 * Math.sin(t * 3 + i * 2));
    ctx.fillStyle = `rgba(${i % 3 ? '170,255,200' : '255,200,250'},${a})`;
    ctx.beginPath(); ctx.arc(x, y, 1.8, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// flippers: sprites cut from the art, rotated around the pivot
const FLIP_ART = { flipL: { x0: 214, y0: 1179, px: 238 }, flipR: { x0: 373, y0: 1179, px: 458 } };   // px: the pivot in the art
const FLIP_ART_LEN = 66;   // flipper length painted in the art; the sprite is scaled to the physics length
function drawFlippers(ctx, g) {
  for (const f of g.flippers) {
    const img = g.assets[f.id], art = FLIP_ART[f.id];
    const rot = (f.angle - f.rest) * (f.side === 'L' ? 1 : -1);
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(rot);
    if (img) {
      const k = f.len / FLIP_ART_LEN; ctx.scale(k, k);   // grow around the pivot
      ctx.globalAlpha = 0.45;
      ctx.drawImage(img, art.x0 - art.px + 2, art.y0 - f.y + 5);   // the sprite follows the physics pivot
      ctx.globalAlpha = 1;
      ctx.drawImage(img, art.x0 - art.px, art.y0 - f.y);
      if (f.hitGlow > 0) {   // FEEL.flipperHit.glow: the flipper lights up when it bats the ball
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f.hitGlow * (f.hitGlowK || 0.5);
        ctx.drawImage(img, art.x0 - art.px, art.y0 - f.y);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    } else { ctx.fillStyle = '#eee'; ctx.fillRect(0, -6, f.len * (f.side === 'L' ? 1 : -1), 12); }
    ctx.restore();
  }
}

function drawHudFrame(c, w, h, assets) {
  if (assets.hud) c.drawImage(assets.hud, 0, 0, w, h);
  else { c.fillStyle = '#0c0a1c'; c.fillRect(0, 0, w, h); }
}

// ---------------------------------------------------------------------------
// ANNOUNCER (v1.6.0): recorded lines (tables/time-garden/voice/<key>.mp3) for the big moments.
// voiceFor(message lines) picks the line; ordinary ramp shots and "... OVER" messages stay silent.
const VOICE_KEYS = ['welcome', 'game-over', 'ball-saved', 'danger', 'tilt', 'time-jackpot', 'storm-jackpot', 'time-lock', 'lock-lit',
  'starlight-combo', 'multiball', 'time-storm', 'full-moon', 'eclipse-lit', 'eclipse-jackpot', 'garden-awakened', 'kickback',
  'angel-save', 'time-warp', 'moon-run', 'planet-hop', 'grand-tour'];
const VOICE_BY_TITLE = {
  'BALL SAVED': 'ball-saved', DANGER: 'danger', TILT: 'tilt', 'TIME JACKPOT': 'time-jackpot', 'STORM JACKPOT': 'storm-jackpot',
  'TIME LOCK LIT': 'lock-lit', COSMIC: 'multiball', 'TIME STORM': 'time-storm', 'FULL MOON': 'full-moon',
  'GARDEN AWAKENED': 'garden-awakened', 'MOON KICKBACK': 'kickback', 'ANGEL SAVE': 'angel-save',
  'TIME WARP': 'time-warp', 'MOON RUN': 'moon-run', 'PLANET HOP': 'planet-hop', 'GRAND TOUR': 'grand-tour',
};
function voiceFor(lines) {
  const [a = '', b = ''] = lines || [];
  if (b === 'OVER') return null;
  if (a === 'TIME LOCK') return b === 'SHOOT THE WATCH' ? 'lock-lit' : 'time-lock';
  if (a === 'ECLIPSE JACKPOT') return b === 'HIT THE TREE CRYSTAL' ? 'eclipse-lit' : 'eclipse-jackpot';
  if (a.startsWith('STARLIGHT COMBO')) return 'starlight-combo';
  return VOICE_BY_TITLE[a] || null;
}

export default {
  id: 'time-garden',
  name: 'Time Garden',
  subtitle: 'Cosmic Enchanted Garden',
  brand: { line1: 'TIME', line2: 'GARDEN', tag: 'COSMIC ENCHANTED GARDEN · PINBALL' },
  width: W, height: BOTTOM,
  view: { y0: TOP, y1: BOTTOM },
  bounds: { x0: 54, x1: LANE_X1 + 4, y0: TOP - 4, y1: 1420 },
  ballsPerGame: 3,
  drainY: 1350,
  physics: { gravity: 1600, ballRadius: 14, substepHz: 720, maxSpeed: 4000, drag: 0.05 },
  plunger: { x0: LANE_X0, x1: LANE_X1, restY: 1290, maxPull: 36, minSpeed: 700, maxSpeed: 3000 },
  theme: { led: '#7ff2e0', accent: '#ff8ae6', bg: '#05060d', ballTint: '#7fc8ff' },
  assets: {
    playfield: ASSET('playfield.jpg'), hud: ASSET('hud-frame.jpg'),
    flipL: ASSET('flipL.png'), flipR: ASSET('flipR.png'),
  },
  voice: Object.fromEntries(VOICE_KEYS.map((k) => [k, ASSET('voice/' + k + '.mp3')])),
  voiceFor,
  hud: {
    multLabel: (m) => 'MULTIPLIER ' + m + 'X',
    multName: 'GARDEN MULTIPLIER',
    ballText: (n) => 'BALL ' + n,
    drawFrame: drawHudFrame,
    // the frame image is 704x180; its LED window sits at this rectangle
    frame: { w: 704, h: 180, display: [40, 36, 660, 160] },
  },
  help: [
    'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
    'כפתור LAUNCH בפינה הימנית התחתונה: החזיקו לטעינה ושחררו לשיגור',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
    'החצים המוארים על השולחן מראים לאן לכוון עכשיו',
  ],
  rulesSheet: [
    ['Time Lock / Cosmic Multiball', '2 פגיעות בשעון הכיס (גם כדור שנכנס למכסה כשהנעילה כבויה) מדליקות TIME LOCK. אחרי Time Storm הנעילה נדלקת מיד. ירייה לתוך המכסה הפתוח של השעון נועלת כדור (500,000). הנעילה השלישית מפעילה COSMIC MULTIBALL עם 3 כדורים.'],
    ['Time Jackpot', 'בזמן Multiball כל כדור לשעון = TIME JACKPOT ‏(1,500,000+). כל מסילה במולטיבול מוסיפה 250,000 לג׳קפוט.'],
    ['Starlight Orbit / Garden Path', 'מסילת התיל הכסופה (כניסה משמאל, בתחתית המסילה): הכדור עולה בצד שמאל, עובר מעל העץ, יורד בצד ימין, חוצה את הגשר מול השעון ונוחת ב-inlane השמאלי. שביל האבן (כניסה מימין): מקיף את כדור הארץ, השעון ושבתאי ויוצא לכיוון הפליפר השמאלי.'],
    ['Time Storm', 'כל כדור שנכנס לשעון מדליק נורה אחת מתוך 4 מתחת למכסה. בכדור הרביעי מתחילה סערה: המכסה זוהר 5 שניות באדום, בכחול ובירוק, ו-5 כדורים נכנסים למשחק ממקומות אקראיים. המולטיבול נמשך עד שנשאר כדור אחד. כל כדור לשעון בזמן הסערה = STORM JACKPOT ‏(750,000+). בזמן הסערה כל שאר הניקוד שווה רבע ולא מוכפל.'],
    ['Starlight Combo', 'Orbit ← → Garden Path ברצף בתוך 9 שניות. החץ של המסלול הבא מהבהב COMBO. אחרי כל מסילה שתי הכניסות נחות 3 שניות (פס כתום על הכניסה), כך שהכדור לא חוזר מיד למסילה. במולטיבול הן תמיד פתוחות.'],
    ['קומבו מיוחדים', 'TIME WARP: יציאה מהשעון וישר למסילה בתוך 6 שניות (300,000). PLANET HOP: כדור הארץ ושבתאי בתוך 2.5 שניות (50,000). MOON RUN: שלושה ירחים שונים בתוך 2.5 שניות (100,000). GRAND TOUR: Orbit, Garden Path והשעון בתוך 12 שניות (1,000,000).'],
    ['Full Moon / Eclipse Jackpot', 'גלגלו מעל 6 מופעי הירח בקונסטלציה. ירח מלא = +1X למכפיל ומדליק ECLIPSE JACKPOT ‏(1,000,000+) בגביש שבראש עץ החיים.'],
    ['Garden Guardians', 'פגעו ב-4 הפסלים (שומרי הגן). כולם = GARDEN AWAKENED: ‏+1X למכפיל ומדליק מחדש Kickback ו-Angel Save.'],
    ['Multiplier', 'המכפיל עולה עד 5X (בזמן Time Storm הוא לא עולה): ירח מלא, שומרי הגן וכל 6 מסילות. עיגולי המערבולת בין הפליפרים מראים אותו. בונוס הגן בסוף הכדור מוכפל בו. ג׳קפוטים של מולטיבול (Time / Storm Jackpot) לא מוכפלים.'],
    ['Kickback / Angel Save', 'הירח השמאלי מחזיר כדור מה-outlane השמאלי כשנורית KICKBACK דולקת. ANGEL SAVE מחזיר כדור מה-outlane הימני כשהוא דולק (אחרי GARDEN AWAKENED).'],
    ['Ball Save', 'ב-15 השניות הראשונות של כל כדור (ו-15 בתחילת Multiball) כדור שנופל חוזר. הנורית SAVE מימין מראה את הזמן.'],
    ['Nudge / Tilt', 'החלקה כלפי מעלה מנערת את השולחן. מד ה-TILT בתצוגה מתמלא; בכתום מגיעה אזהרה, במלא – TILT: הפליפרים כבים ואין בונוס.'],
  ],
  // first time the player touches an element: what is it for? (key groups similar parts)
  explainFor(el) {
    const id = el.id || '';
    if (id.startsWith('moon')) return { key: 'moon', title: 'מופע ירח', text: 'גלגלו מעל כל 6 המופעים: ירח מלא = +1X למכפיל ו-Eclipse Jackpot בגביש' };
    if (/^g(TL|TR|L|R)$/.test(id)) return { key: 'guardian', title: 'שומר הגן', text: 'פגעו בכל 4 הפסלים: +1X, ומדליק מחדש Kickback ו-Angel Save' };
    if (id === 'earth' || id === 'saturn' || id === 'saturnRing') return { key: 'planet', title: 'כוכב לכת', text: 'באמפר: נקודות בכל פגיעה, נספר בבונוס הגן' };
    const M = {
      crystal: ['גביש עץ החיים', 'באמפר. אחרי ירח מלא – פגיעה כאן = ECLIPSE JACKPOT'],
      watch: ['שעון הכיס', '2 פגיעות מדליקות TIME LOCK במכסה הפתוח'],
      scoop: ['מכסה השעון', 'כשה-LOCK דולק: נעילת כדור. נעילה שלישית = Cosmic Multiball'],
      orbit: ['Starlight Orbit', 'מסילת התיל: 100,000. אחריה Garden Path תוך 9 שניות = קומבו'],
      path: ['Garden Path', 'שביל האבן: 75,000. אחריו Orbit תוך 9 שניות = קומבו'],
      kickL: ['Kickback', 'כשנורית KICKBACK דולקת, הכדור חוזר מה-outlane השמאלי'],
      kickR: ['Angel Save', 'כשנורית ANGEL דולקת, הכדור חוזר מה-outlane הימני'],
      slingL: ['כנף פרפר', 'סלינגשוט: הודף את הכדור'], slingR: ['כנף פרפר', 'סלינגשוט: הודף את הכדור'],
    };
    const k = id === 'slingR' ? 'slingL' : id;
    return M[k] ? { key: k, title: M[k][0], text: M[k][1] } : null;
  },
  practice: {
    serve: { L: { x: 135, y: 1000, vy: 60 }, R: { x: 546, y: 1000, vy: 60 } },
    targets: [
      { id: 'path', name: 'Garden Path', flipper: 'L', event: 'ramp:path', hint: 'פליפר שמאלי' },
      { id: 'orbit', name: 'Starlight Orbit', flipper: 'R', event: 'ramp:orbit', hint: 'פליפר ימני' },
      { id: 'scoopL', name: 'Pocket Watch', flipper: 'L', event: 'hole:scoop', hint: 'פליפר שמאלי' },
      { id: 'scoopR', name: 'Pocket Watch', flipper: 'R', event: 'hole:scoop', hint: 'פליפר ימני' },
      { id: 'crystal', name: 'Tree Crystal', flipper: 'R', event: 'hit:crystal', hint: 'פליפר ימני' },
    ],
  },
  missions: [
    { id: 'orbit3', text: '{n} Starlight Orbits בכדור אחד', event: 'ramp:orbit', count: 3, scope: 'ball' },
    { id: 'path2', text: '{n} Garden Paths בכדור אחד', event: 'ramp:path', count: 2, scope: 'ball' },
    { id: 'combo', text: 'Starlight Combo', event: 'combo' },
    { id: 'lock', text: 'לנעול כדור בשעון', event: 'lock' },
    { id: 'mb', text: 'להפעיל Cosmic Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Time Jackpot', event: 'jackpot' },
    { id: 'moon', text: 'ירח מלא', event: 'fullMoon' },
    { id: 'garden', text: 'Garden Awakened', event: 'garden' },
    { id: 'eclipse', text: 'Eclipse Jackpot', event: 'eclipse' },
    { id: 'kick', text: 'להינצל ב-Kickback או Angel Save', event: 'kickback' },
    { id: 'storm', text: 'להפעיל Time Storm', event: 'storm' },
    { id: 'tour', text: 'Grand Tour', event: 'grandTour' },
    { id: 's5', text: '{s} נקודות במשחק', score: 5_000_000 },
    { id: 's20', text: '{s} נקודות במשחק', score: 20_000_000 },
  ],
  // daily challenge pool: one is picked per date (the same for every player)
  daily: [
    { id: 'orbit', text: '{n} Starlight Orbits במשחק אחד', event: 'ramp:orbit', count: 5 },
    { id: 'path', text: '{n} Garden Paths במשחק אחד', event: 'ramp:path', count: 4 },
    { id: 'combo', text: '{n} Starlight Combos במשחק אחד', event: 'combo', count: 2 },
    { id: 'mb', text: 'להפעיל Cosmic Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Time Jackpot', event: 'jackpot' },
    { id: 'moon', text: 'ירח מלא', event: 'fullMoon' },
    { id: 'garden', text: 'Garden Awakened', event: 'garden' },
    { id: 'kick', text: 'להינצל ב-Kickback או Angel Save', event: 'kickback' },
    { id: 'storm', text: 'להפעיל Time Storm', event: 'storm' },
    { id: 'warp', text: '{n} Time Warps במשחק אחד', event: 'timeWarp', count: 2 },
    { id: 's3', text: '{s} נקודות במשחק אחד', score: 3_000_000 },
    { id: 's8', text: '{s} נקודות במשחק אחד', score: 8_000_000 },
  ],
  build,
  rules,
  art: { drawStatic, drawDynamic, drawFlippers },
};
