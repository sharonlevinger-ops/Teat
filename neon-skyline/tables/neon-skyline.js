// ============================================================================
//  NEON SKYLINE — cyberpunk city-at-night table
//  The playfield art IS the owner's reference photo (tables/neon-skyline/*),
//  straightened to a 720 x 1300 rectangle. Every collider below sits in that
//  image's pixel coordinates, so the physics lines up with the picture.
//  The shooter lane is drawn over the cabinet's right side wall (x 678-716).
// ============================================================================

import { glow, arrow, pill, centroid } from '../engine/artkit.js';
import { FEEL } from '../engine/config.js';

const W = 720, H = 1300;
const CX = 360;                              // centre between the flippers
const ASSET = (f) => new URL('./neon-skyline/' + f, import.meta.url).href;
const fmt = (n) => n.toLocaleString('en-US');

// ---------------------------------------------------------------------------
//  Geometry (image pixel coordinates)
// ---------------------------------------------------------------------------
const LANE_X0 = 678, LANE_X1 = 716;          // shooter lane, over the right side wall
const FLIP_Y = 1181;
const FLIP_X = { L: 230, R: 490 };           // the round ends of the red flippers in the photo
const FLIP_REST = 0.58;                      // the photo's flippers rest at ~33°

const BUMPERS = { cyan: [285, 375, 30], violet: [405, 355, 30], magenta: [356, 462, 30] };   // moved down from the photo; r30 leaves 50+ px gaps so the ball leaves the bumper nest
const BUMPER_RGB = { cyan: '90,240,255', violet: '190,120,255', magenta: '255,80,200' };
// top lanes N-E-O between the four glowing tube guides
const LANE_GUIDES = [287, 343, 399, 455];
const TOP_LANES = { N: [315, 248], E: [371, 248], O: [427, 248] };
// HACK: four yellow drop targets on the slanted console under the magenta bumper
const DROP_DIR = [0.934, 0.358];
const DROPS = { H: [318, 572], A: [345, 582], C: [372, 593], K: [399, 603] };
const DROP_BACK = [[307, 557], [440, 606], [440, 515], [316, 537]]; // behind the drops; top slopes left so no ball rests against the lane wall
// the hover car toy in the middle of the playfield
const CAR = [[356, 645], [387, 635], [398, 687], [366, 697]];
// NEON SIGNS: three red standups on each side rail
const SIGNS = {
  sL1: [[130, 690], [123, 716]], sL2: [[121, 722], [113, 747]], sL3: [[111, 753], [104, 778]],
  sR1: [[562, 686], [574, 711]], sR2: [[577, 717], [589, 741]], sR3: [[592, 747], [604, 768]],
};
// DATA VAULT: the dark scoop under the clear ramp, at the top of the right lane
const VAULT = { x0: 490, x1: 545, y0: 447, y1: 504, holdX: 517, holdY: 474 };
// REACTOR: the round insert wheel in the centre (16 segments around a hub)
const WHEEL = { x: 347, y: 848 };
const WHEEL_SEG = Array.from({ length: 16 }, (_, i) => {
  const a = -Math.PI / 2 + i * Math.PI / 8, r = i % 2 ? 70 : 76;
  return [WHEEL.x + Math.cos(a) * r, WHEEL.y + Math.sin(a) * r];
});
// REACTOR SPIN: the wheel's hub is a rollover. A ramp lights it; rolling over it spins the wheel for a prize.
// prizes sit on the 8 coloured inserts, clockwise from the top (same order as WHEEL_SEG[i*2])
const SPIN_PRIZES = ['500K', 'LOCK', 'KICKBACK', '+1X', '1M', 'DISTRICT', 'BARRIER', '250K'];
const SPIN_SECS = 1.4, SPIN_SHOW = 1.6;
// the 8 coloured wheel inserts = the 8 districts of the city (clockwise from the top)
const DISTRICTS = ['skyway', 'hyperloop', 'orbit', 'neo', 'hack', 'car', 'signs', 'vault'];
const DISTRICT_NAME = { skyway: 'SKYWAY', hyperloop: 'HYPERLOOP', orbit: 'UNDERPASS', neo: 'N-E-O', hack: 'HACK', car: 'HOVERCAR', signs: 'NEON SIGNS', vault: 'DATA VAULT' };
const DISTRICT_HE = { skyway: 'רמפת Skyway', hyperloop: 'רמפת Hyperloop', orbit: 'Underpass', neo: 'מסלולי N-E-O', hack: 'מטרות HACK', car: 'המכונית המעופפת', signs: 'שלטי הניאון', vault: 'נעילה ב-Data Vault' };

// ---- ride routes, traced on the photo's ramps and wires ----
// SKYWAY: the pink ramp. Up the pink track, round its loop at the top left, into the
// clear funnel and down the gold wires on the left side to the left inlane.
const SKYWAY = [[205, 545], [185, 505], [162, 460], [140, 410], [122, 355], [108, 295], [100, 235], [102, 175], [125, 118],
  [172, 88], [228, 86], [270, 116], [282, 162], [264, 205], [238, 240], [212, 285], [180, 315], [140, 340], [100, 368],
  [68, 405], [46, 455], [36, 525], [36, 615], [42, 710], [55, 795], [72, 860], [92, 905], [110, 938], [116, 952]];
// HYPERLOOP: the clear ramp. Up its track, round the loop at the top right and down the
// gold wires on the right side to the right inlane.
const HYPERLOOP = [[556, 545], [566, 485], [575, 425], [586, 365], [604, 305], [628, 245], [638, 192], [622, 150], [588, 134],
  [552, 148], [534, 188], [538, 238], [552, 290], [566, 338], [592, 385], [628, 428], [656, 480], [668, 550], [668, 640],
  [662, 720], [646, 790], [624, 850], [605, 905], [592, 940], [589, 952]];
// UNDERPASS (left orbit): up the far left under the ramps, across the back of the city
// and down into the N-E-O lanes above the pop bumpers.
const UNDERPASS = [[138, 548], [110, 490], [82, 430], [64, 360], [58, 280], [66, 210], [90, 150], [130, 100], [185, 66],
  [250, 46], [330, 36], [400, 38], [446, 56], [466, 90], [462, 128], [454, 164]];
// LAUNCH: the shooter lane feeds a wire across the top right into the N-E-O lanes
const LAUNCH = [[697, 140], [692, 96], [670, 62], [630, 42], [570, 36], [512, 42], [476, 66], [460, 100], [455, 135], [453, 166]];

function build(b) {
  // ---- shooter lane ----
  b.wall([[LANE_X0, 1290], [LANE_X0, 118]], { style: 'none', e: 0.3 });
  b.wall([[LANE_X1, 1290], [LANE_X1, 118]], { style: 'none', e: 0.3 });
  b.wall([[LANE_X0, 112], [LANE_X1, 112]], { style: 'none', e: 0.2 });
  b.wall([[LANE_X0, 1290], [LANE_X1, 1290]], { style: 'none' });

  // ---- lower playfield: outer walls, outlanes, inlanes ----
  // left: side rail with the NEON SIGNS, then down into the outlane
  b.wall([[121, 601], [126, 640], [130, 688]], { style: 'none', e: 0.3 });
  b.wall([[104, 780], [62, 838], [32, 894], [32, 1142], [88, 1142]], { style: 'none', e: 0.3 });
  // right: the mirror, ending on the shooter lane wall
  b.wall([[579, 608], [566, 650], [562, 684]], { style: 'none', e: 0.3 });
  b.wall([[604, 770], [648, 822], [LANE_X0, 856]], { style: 'none', e: 0.3 });
  b.wall([[620, 1142], [LANE_X0, 1142]], { style: 'none' });
  for (const [id, [a, c]] of Object.entries(SIGNS)) b.target(id, a[0], a[1], c[0], c[1]);
  // gaps between the sign standups are closed by the rail behind them
  b.wall([[123, 716], [121, 722]], { style: 'none' }); b.wall([[113, 747], [111, 753]], { style: 'none' });
  b.wall([[574, 711], [577, 717]], { style: 'none' }); b.wall([[589, 741], [592, 747]], { style: 'none' });
  b.wall([[130, 688], [130, 690]], { style: 'none' }); b.wall([[104, 778], [104, 780]], { style: 'none' });
  b.wall([[562, 684], [562, 686]], { style: 'none' }); b.wall([[604, 768], [604, 770]], { style: 'none' });

  // inlane / outlane separators and the guides onto the flippers. The diagonal ends exactly
  // on top of the flipper pivot (tangent, same slope as the flipper at rest).
  const fTop = (side) => { const s = Math.sin(FLIP_REST), c = Math.cos(FLIP_REST); return side === 'L' ? [FLIP_X.L + s * 14, FLIP_Y - c * 14] : [FLIP_X.R - s * 14, FLIP_Y - c * 14]; };
  b.wall([[88, 962], [88, 1072], fTop('L')], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.wall([[617, 962], [617, 1072], fTop('R')], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.post('postL', 88, 962, 5); b.post('postR', 617, 962, 5);

  // flippers (the photo's red flippers)
  const fl = { len: 116, r0: 14, r1: 9, rest: FLIP_REST, up: -0.46, upSpeed: 27, downSpeed: 19, e: 0.4, aim: [0.95, 1.95] };
  b.flipper('flipL', Object.assign({ x: FLIP_X.L, y: FLIP_Y, side: 'L' }, fl));
  b.flipper('flipR', Object.assign({ x: FLIP_X.R, y: FLIP_Y, side: 'R' }, fl));

  // slingshots (the neon-outlined triangles): first edge is the rubber kicker
  b.sling('slingL', [150, 914], [212, 1067], [140, 1042], 720);
  b.sling('slingR', [556, 914], [508, 1067], [562, 1042], 720);

  // ---- ramp and orbit mouths (left side) ----
  // UNDERPASS mouth | post | SKYWAY mouth, each with a back wall ~40 px behind its lip
  b.wall([[121, 601], [113, 560], [167, 548], [175, 589], [188, 592], [175, 552], [235, 532], [248, 572]], { style: 'none', e: 0.3 });
  b.post(null, 182, 594, 6, { e: 0.35 });
  b.post(null, 248, 572, 6, { e: 0.35 });
  // left lane up into the pop bumpers (along the pink ramp's right edge)
  b.wall([[235, 532], [238, 500], [242, 440], [238, 380], [245, 310], [262, 250], [280, 205], [270, 140]], { style: 'none', e: 0.35 });
  // the back of the city: top rail above the N-E-O lanes
  b.wall([[270, 140], [488, 140], [462, 205]], { style: 'none', e: 0.3 });
  // top lane guides (the glowing tubes)
  for (const x of LANE_GUIDES) b.wall([[x, 205], [x, x === 399 ? 266 : 272]], { style: 'none', r: 6, e: 0.35 });
  // right side of the bumper area, down to the right lane
  b.wall([[462, 205], [470, 290], [462, 340], [440, 372], [440, 445]], { style: 'none', e: 0.35 });
  // right lane: its top is the back of the DATA VAULT (the dark box under the clear ramp, top right of the lane)
  b.wall([[440, 445], [438, 520], [440, 598]], { style: 'none', e: 0.3 });
  b.wall([[440, 445], [548, 445], [548, 505], [527, 552]], { style: 'none', e: 0.25 });
  b.hole('vault', { x0: VAULT.x0, x1: VAULT.x1, y0: VAULT.y0, y1: VAULT.y1, open: true, holdX: VAULT.holdX, holdY: VAULT.holdY });
  // HYPERLOOP mouth with its back wall
  b.wall([[517, 592], [527, 552], [590, 568], [579, 608]], { style: 'none', e: 0.3 });
  b.post(null, 517, 592, 6, { e: 0.35 });
  b.post(null, 579, 608, 6, { e: 0.35 });

  // ---- targets and toys ----
  for (const [id, [x, y, r]] of Object.entries(BUMPERS)) b.bumper(id, x, y, r, 1250);
  for (const [id, [x, y]] of Object.entries(DROPS)) {
    const h = 12, [dx, dy] = DROP_DIR;
    b.drop(id, x - dx * h, y - dy * h, x + dx * h, y + dy * h);
  }
  b.block('hackConsole', DROP_BACK, { e: 0.35 });
  // the hover car is a pass-through: the ball rolls under it (counted as a hit) instead of bouncing off it
  b.rollover('hovercar', ...centroid(CAR), 24);
  b.rollover('hub', WHEEL.x, WHEEL.y, 20);
  for (const [id, [x, y]] of Object.entries(TOP_LANES)) b.rollover(id, x, y, 14);

  // ---- rides ----
  // entryCone: shots must come at the mouth roughly along its axis; aim assist bends near-misses in
  b.ramp('skyway', { lip: { x: 218, y: 582, axis: [-0.32, -0.95], width: 62 }, entryCone: 0.42, assist: { range: 200, cone: 0.3, rate: 2.3 }, path: SKYWAY, climb: 0.3, minSpeed: 900, speed: 2100, exitSpeed: 520 });
  b.ramp('hyperloop', { lip: { x: 548, y: 600, axis: [0.25, -0.97], width: 62 }, entryCone: 0.42, assist: { range: 200, cone: 0.3, rate: 2.3 }, path: HYPERLOOP, climb: 0.3, minSpeed: 900, speed: 2100, exitSpeed: 520 });
  b.ramp('underpass', { lip: { x: 148, y: 595, axis: [-0.2, -0.98], width: 54 }, entryCone: 0.4, assist: { range: 170, cone: 0.26, rate: 2.0 }, path: UNDERPASS, climb: 0.35, height: 0.3, minSpeed: 820, speed: 1900, exitSpeed: 260 });
  b.ramp('launch', { lip: { x: 697, y: 250, axis: [0, -1], width: 36 }, path: LAUNCH, climb: 0.5, height: 0.35, minSpeed: 700, speed: 2200, exitSpeed: 260, silent: true });

  // ---- lane roll-overs, kickback (left) and REBOOT save (right) ----
  b.rollover('outL', 58, 1005, 14);
  b.rollover('inL', 116, 1005, 14);
  b.rollover('inR', 590, 1005, 14);
  b.rollover('outR', 648, 1005, 14);
  b.rollover('kickL', 58, 1068, 15);
  b.rollover('kickR', 648, 1068, 15);
  // an outlane ball that was not kicked back disappears under the apron
  // NEON BARRIER: a neon post between the flippers, only there while lit; one save, then it sinks
  b._reg('barrier', 'barrier', b.world.addCircle({ x: BARRIER.x, y: BARRIER.y, r: BARRIER.r, e: 0.5, kick: 1300, kind: 'barrier', active: false }));
  b.hole('drainL', { x0: 32, x1: 88, y0: 1100, y1: 1142, open: true });
  b.hole('drainR', { x0: 620, x1: LANE_X0, y0: 1100, y1: 1142, open: true });
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------
const SIGN_IDS = Object.keys(SIGNS), DROP_IDS = Object.keys(DROPS), LANE_IDS = Object.keys(TOP_LANES);
const VAULT_PT = { x: VAULT.holdX - 30, y: VAULT.holdY + 60 };
const MAX_MULT = 5;
const JACKPOT_BASE = 1_500_000, JACKPOT_MAX = 4_000_000;
const RAIL_REST = 3;            // after a ramp, both ramp mouths rest 3 s (single ball): no endless ramp loops
const COMBO_WINDOW = 9;         // NEON COMBO: the other ramp within 9 s
const CAR_HITS = 3;             // hover car hits that start the CHASE
const CHASE_STEP_SECS = 10;     // CHASE: seconds to hit the car's next shot (shown on the wheel's 8 tan segments)
const CHASE_SHOTS = ['skyway', 'underpass', 'hyperloop'];
const COMBO_RUSH = 5;           // NEON RUSH at combo x5
const TAKEOVER_SECS = 45;       // SKYLINE TAKEOVER (wizard mode) length
const BARRIER = { x: 360, y: 1252, r: 11 };   // NEON BARRIER post between the flippers
const OVERDRIVE_BALLS = 4;

const rules = {
  ballSaveSecs: 20,
  tiltPerNudge: 34,

  init(g) {
    g.vars = {
      kickL: true, kickR: true, lockLit: true, locks: 0, hacks: 0,
      multiball: false, overdrive: false, jackpot: JACKPOT_BASE, superLit: false,
      combo: { last: null, t: -99, n: 0 }, comboLit: null, rampCount: 0, railRest: -99,
      districts: {}, carHits: 0, chase: null, skill: null, launchPower: 0,
      barrier: false, got: { blackout: false, overdrive: false }, takeover: null, takeoverDone: false, chaseBest: 0,
      cx: { vaultT: -99, tour: {} }, reactorLit: false, spin: null,
      stats: { ramps: 0, lanes: 0, signs: 0, drops: 0, pops: 0, cars: 0 },
    };
  },

  ballStart(g) {
    const v = g.vars;
    g.mult = 1;
    v.stats = { ramps: 0, lanes: 0, signs: 0, drops: 0, pops: 0, cars: 0 };
    v.combo = { last: null, t: -99, n: 0 }; v.comboLit = null; v.rampCount = 0; v.railRest = -99;
    v.kickL = true; v.chase = null; v.carHits = 0; v.takeover = null;
    // SKILL SHOT (reaction): a pink cursor sits on one N-E-O lane. At launch a cyan marker shows the lane
    // the ball will land in (always another lane); move the cursor onto it with the flippers before it lands.
    v.skill = { cursor: LANE_IDS[Math.floor(Math.random() * 3)], target: null, until: Infinity };
  },

  launch(g, power) {
    const v = g.vars; v.launchPower = power;
    if (v.skill && !v.skill.target) {
      const others = LANE_IDS.filter((id) => id !== v.skill.cursor);
      v.skill.target = others[Math.floor(Math.random() * others.length)];
      v.skill.until = g.time + 3;
      g.sfx.play('ready', 0.6);
      g.message(['SKILL SHOT LANE ' + v.skill.target, 'MOVE THE PINK LIGHT'], 1.3, { prio: 3, color: '#7ff2ff' });
    }
  },

  update(g, dt) {
    const v = g.vars;
    // REACTOR SPIN: tick while the pointer runs round the wheel
    if (v.spin && !v.spin.done) {
      const k = spinStep(v.spin, g.time);
      if (k !== v.spin.last) { v.spin.last = k; g.sfx.play('spin', 0.7); }
    }
    if (v.spin && g.time > v.spin.t0 + SPIN_SECS + SPIN_SHOW) v.spin = null;
    // a pending big mode starts once a ball is in open play (not in the shooter lane, not held)
    if ((v.odPending || v.takeoverPending) && g.state === 'play' && !g.tilted && !v.multiball && !v.takeover && g.time > (v.modeAt || 0)) {
      const lane = g.table.plunger.x0, live = g.balls.some((b) => b.free && !b.held && !b.ride && b.x < lane);
      if (live) { if (v.odPending) startOverdrive(g, g.balls[0]); else if (!g.practice) startTakeover(g); }
    }
    // a ball balanced on top of a lane guide tube slides off it (toward the nearer lane centre)
    for (const b of g.balls) {
      if (!b.free || b.y > 195 || b.y < 170 || Math.abs(b.vx) > 40 || Math.abs(b.vy) > 40) continue;
      const gx = LANE_GUIDES.find((x) => Math.abs(b.x - x) < 8);
      if (gx !== undefined) b.vx += (b.x >= gx ? 1 : -1) * 900 * dt;
    }
    for (const b of g.balls) {
      const k = b.kickTurn; if (!k) continue;
      if (b.vy > 0 || b.ride) { b.kickTurn = null; continue; }
      if (b.y < k.y) {
        const l = Math.hypot(k.v[0], k.v[1]); b.y = k.y; b.px = b.x; b.py = b.y; b.vx = k.v[0] / l * k.sp; b.vy = k.v[1] / l * k.sp; b.kickTurn = null;
        g.sparks(b.x, b.y, k.color, 14); g.sparks(b.x, b.y, '#ffffff', 6); g.sfx.play('save'); g.haptic('light');
      }
    }
    // lane change: each flipper press shifts the lit N-E-O lanes (left / right)
    const inL = !!g.input?.left, inR = !!g.input?.right;
    if (g.state === 'play' && !g.tilted) {
      // during a skill shot the flippers move the skill cursor; otherwise they rotate the lit lanes
      const mv = v.skill ? (d) => moveSkillCursor(g, d) : (d) => rotateLanes(g, d);
      if (inL && !v.pressL) mv(-1); if (inR && !v.pressR) mv(1);
    }
    v.pressL = inL; v.pressR = inR;
    if (v.comboLit && g.time - v.combo.t > COMBO_WINDOW) v.comboLit = null;
    if (v.skill && g.time > v.skill.until) v.skill = null;
    // ramp rest: both ramp mouths closed for a few seconds after a ramp, never in multiball
    const closed = railsResting(g);
    let reopened = false;
    for (const r of g.builder.ramps) {
      if (r.id === 'launch' || r.id === 'underpass') continue;
      if (r.enabled === false && !closed) { r.flash = 1; reopened = true; }
      r.enabled = !closed;
    }
    if (reopened && FEEL.railOpen.on && g.state === 'play') g.sfx.play('railOpen', FEEL.railOpen.volume);
    // CHASE hurry-up: the value drains away; the HYPERLOOP or SKYWAY collects it
    if (v.chase && g.state === 'play' && g.time > v.chase.until) {
      v.chase = null; g.event('chaseLost'); g.sfx.play('tiltWarn', 0.5);
      g.message(['CAR ESCAPED', 'BANK LOST'], 1.8, { prio: 4, color: '#ffb36a' });
    }
    const bar = g.el.barrier; if (bar) bar.active = !!v.barrier && g.state === 'play' && !g.tilted;
    if (v.takeover && g.state === 'play' && g.time > v.takeover.until) endTakeover(g);
    // drop targets come back up once the bank has been down for a moment and no ball sits in front of it
    if (v.dropReset && g.time > v.dropReset) {
      const near = g.balls.some((b) => b.x > 290 && b.x < 450 && b.y > 520 && b.y < 640);
      if (!near) { v.dropReset = null; resetDrops(g); }
    }
  },

  hit(g, el, ball, speed) {
    const v = g.vars, S = v.stats;
    switch (el.kind) {
      case 'bumper': {
        // anti-trap: the kick is steered downward (out of the nest), more so the longer the ball
        // rattles up here; rapid repeat pops past the 6th score less
        v.popT = (v.popT || []).filter((t) => g.time - t < 3); v.popT.push(g.time);
        const n = v.popT.length;
        if (!g.tilted) { S.pops++; g.addScore(n > 6 ? 500 : 3000); }
        const sp = Math.hypot(ball.vx, ball.vy) || 1;
        // (the magenta one sits right above the HACK console: its kick stays as it is)
        if (el.id !== 'magenta') {
        const bias = n > 6 ? 0.85 : n > 3 ? 0.6 : 0.35;
        let dx = ball.vx / sp, dy = ball.vy / sp;
        if (dy < 0) dy *= 1 - bias;
        dy += bias; const m = Math.hypot(dx, dy) || 1;
        const k = n > 6 ? 0.6 : n > 3 ? 0.8 : 1;
        ball.vx = dx / m * sp * k; ball.vy = dy / m * sp * k;
        }
        if (!g.tilted) reactorChain(g, el.id, ball);
        break;
      }
      case 'barrier':
        if (!v.barrier) break;
        v.barrier = false; el.active = false;
        ball.vy = -Math.max(1500, Math.abs(ball.vy)); ball.vx = (Math.random() - 0.5) * 300;
        g.event('barrier'); g.sfx.play('save'); g.shake(8); g.flash('#5ff6ff', 0.35); g.haptic('heavy');
        g.sparks(BARRIER.x, BARRIER.y - 10, '#5ff6ff', 22, 320); g.sparks(BARRIER.x, BARRIER.y - 10, '#ffffff', 8);
        g.popup(BARRIER.x - 50, BARRIER.y - 70, 'BARRIER!', { color: '#5ff6ff', size: 24 });
        g.message(['BARRIER'], 1.4, { prio: 6, color: '#5ff6ff' });
        break;
      case 'sling': g.addScore(1010); break;
      case 'target':
        if (SIGNS[el.id] && !g.tilted) signHit(g, el, ball);
        break;
      case 'drop':
        if (DROPS[el.id]) dropHit(g, el, ball);
        break;
      case 'block':
        if (el.id === 'hackConsole') { g.addScore(1000); steerOffConsole(ball); }
        break;
      default: break;
    }
  },

  rollover(g, s, b) {
    const v = g.vars;
    if (g.tilted) return;
    if (TOP_LANES[s.id]) return laneHit(g, s, b);
    if (s.id === 'hovercar') return carHit(g, b);
    if (s.id === 'hub') return hubRoll(g, b);
    if (s.id === 'inL' || s.id === 'inR') { g.addScore(5000); return; }
    if (s.id === 'outL' || s.id === 'outR') { g.addScore(25000); return; }
    if (b.vy <= 0 || g.tilted) return;
    if (s.id === 'kickL' && v.kickL) { v.kickL = false; kick(g, b, 'KICKBACK', '#7ff2ff', 58); }
    else if (s.id === 'kickR' && v.kickR) { v.kickR = false; kick(g, b, 'REBOOT', '#ff8ae6', 648); }
  },

  hole(g, hole, b) {
    const v = g.vars;
    if (hole.id === 'drainL' || hole.id === 'drainR') { g.drain(b); return true; }
    if (hole.id !== 'vault') return false;
    if (g.tilted) { g.holdBall(b, hole, 0.7, ejectFromVault); return true; }   // TILT: the vault just throws the ball back
    g.sfx.play('lock'); g.shake(6); g.hitStop(0.06); g.haptic('medium');
    v.cx.vaultT = g.time; tourMark(g, 'vault', b);
    if (v.chase && v.chase.bank > 0) cashOutChase(g, b);
    if (v.takeover) { takeoverShot(g, 'vault', b); g.holdBall(b, hole, 0.6, ejectFromVault); return true; }
    if (v.multiball) {
      // multiball: the vault pays the jackpot (flat: not x the playfield multiplier)
      const sup = v.superLit;
      const pts = g.addScore(sup ? v.jackpot * 2 : v.jackpot, VAULT_PT, true);
      if (sup) v.superLit = false;
      v.jackpot = Math.min(JACKPOT_MAX, v.jackpot + 500_000); g.event('jackpot'); g.stat('jackpots');
      g.sfx.play('jackpot'); g.flash(sup ? '#ff5adc' : '#7ff2ff', 0.4); g.lightshow('jackpot', 2); g.haptic('heavy');
      g.message([sup ? 'SUPER JACKPOT' : (v.overdrive ? 'OVERDRIVE JACKPOT' : 'JACKPOT'), fmt(pts)], 2.2, { blink: true, prio: 7, color: sup ? '#ff8ae6' : '#7ff2ff' });
      g.holdBall(b, hole, 0.7, ejectFromVault);
      return true;
    }
    if (v.lockLit) {
      v.locks++; v.lockLit = false;
      g.addScore(500_000, VAULT_PT); g.event('lock'); lightDistrict(g, 'vault', b);
      if (v.locks >= 3) { v.locks = 0; startMultiball(g, b, hole); return true; }
      g.lightshow('vault', 1.4);
      g.popup(VAULT_PT.x - 60, VAULT_PT.y + 20, 'BALL LOCKED ' + v.locks + '/3', { color: '#7ff2ff', size: 20, life: 1.5 });
      g.message(['DATA VAULT', 'BALL ' + v.locks + ' LOCKED'], 1.8, { prio: 5 });
      g.holdBall(b, hole, 1.4, ejectFromVault);
      return true;
    }
    g.addScore(25000, VAULT_PT);
    v.vaultCharge = (v.vaultCharge || 0) + 1;
    if (v.vaultCharge >= 2) {
      v.vaultCharge = 0; v.lockLit = true; g.sfx.play('ready'); g.lightshow('vault', 1.2);
      g.message(['ACCESS GRANTED', 'LOCK IS LIT'], 1.8, { prio: 4, color: '#7ff2ff' });
    } else g.message(['DATA VAULT', 'HACK OR HIT AGAIN'], 1.5, { prio: 2 });
    g.holdBall(b, hole, 0.7, ejectFromVault);
    return true;
  },

  rampComplete(g, r, b) {
    const v = g.vars;
    if (r.id === 'launch' || r.id === 'underpass') {
      // dropped across the N-E-O lanes: a stronger launch carries the ball further left
      if (r.id === 'launch' && v.skill && v.skill.target) {
        // the skill-shot launch lands exactly in the marked lane (exit speeds measured on this wire)
        b.vx = -(SKILL_EXIT_VX[v.skill.target] + (Math.random() - 0.5) * 20); b.vy = 140;
      } else {
        const p = r.id === 'launch' ? 0.5 + Math.random() * 1.3 : 0.5 + Math.random() * 0.4;
        b.vx = -(120 + p * 380 + Math.random() * 40); b.vy = 140;
      }
      if (r.id === 'launch' || g.tilted) return;
      v.stats.ramps++; g.stat('ramps');
      g.addScore(50000, b); g.sfx.play('rampDone');
      g.message(['UNDERPASS', '50,000'], 1.3, { prio: 2 });
      lightDistrict(g, 'orbit', b); tourMark(g, 'underpass', b);
      if (v.multiball) addJackpot(g, b);
      if (v.chase) chaseShot(g, 'underpass', b);
      if (v.takeover) takeoverShot(g, 'underpass', b);
      return;
    }
    if (v.skill) v.skill = null;
    if (g.tilted) return;
    v.stats.ramps++; g.stat('ramps'); v.rampCount++;
    if (!v.reactorLit && !v.spin && !v.multiball) {
      v.reactorLit = true;
      g.popup(WHEEL.x, WHEEL.y - 112, 'REACTOR READY', { color: '#ff9cf0', size: 16, life: 1.4 });
    }
    const pts = g.addScore(r.id === 'skyway' ? 100000 : 100000, b);
    g.sfx.play('rampDone');
    lightDistrict(g, r.id, b);
    tourMark(g, r.id, b);
    // VAULT RUSH: out of the vault and straight up a ramp
    if (g.time - v.cx.vaultT < 6) { v.cx.vaultT = -99; comboAward(g, 'VAULT RUSH', 300_000, 'vaultRush', '120,240,255', b); }
    if (v.chase) chaseShot(g, r.id, b);
    if (v.takeover) takeoverShot(g, r.id, b);
    if (v.multiball) addJackpot(g, b);
    else if (r.id === 'hyperloop' && !v.lockLit) {
      v.lockLit = true; g.sfx.play('ready'); g.lightshow('vault', 1.2);
      g.popup(VAULT_PT.x - 40, VAULT_PT.y + 10, 'LOCK IS LIT!', { color: '#7ff2ff', size: 22, life: 1.5 });
    }
    if (!v.multiball && g.balls.length <= 1 && !g.practice) {
      v.railRest = g.time + RAIL_REST;
      if (FEEL.railClose.on) g.sfx.play('railClose', FEEL.railClose.volume);
    }
    // NEON COMBO: alternate SKYWAY <-> HYPERLOOP within COMBO_WINDOW seconds
    if (v.combo.last && v.combo.last !== r.id && g.time - v.combo.t < COMBO_WINDOW) {
      // combo LADDER: each step is worth more; x5 and up = NEON RUSH (+1,000,000 each)
      v.combo.n++;
      const step = v.combo.n + 1;
      const c = g.addScore(250000 * v.combo.n);
      g.stats.maxCombo = Math.max(g.stats.maxCombo || 0, step);
      g.event('combo'); g.sfx.play('combo'); g.flash('#ff8ae6', 0.25); g.lightshow('combo', 1.3); g.haptic('medium');
      g.popup(b.x, b.y - 40, 'NEON x' + step, { color: '#ff8ae6', size: 26, life: 1.5 });
      if (step >= COMBO_RUSH) {
        const rush = g.addScore(1_000_000, b);
        g.event('neonRush'); g.sfx.play('jackpot'); g.flash('#ff5adc', 0.5); g.lightshow('overdrive', 1.6); g.haptic('heavy');
        g.message(['NEON RUSH', fmt(c + rush)], 2.4, { blink: true, prio: 7, color: '#ff8ae6' });
      } else g.message(['NEON COMBO x' + step, fmt(c)], 2, { prio: 5, color: '#ff8ae6' });
    } else {
      v.combo.n = 0;
      g.message([r.id === 'skyway' ? 'SKYWAY' : 'HYPERLOOP', fmt(pts)], 1.4, { prio: 2 });
    }
    v.combo.last = r.id; v.combo.t = g.time;
    v.comboLit = r.id === 'skyway' ? 'hyperloop' : 'skyway';
    if (v.rampCount % 6 === 0) raiseMult(g, 'HIGHWAY STAR');
  },

  restore(g) {
    const v = g.vars;
    v.multiball = false; v.overdrive = false; v.jackpot = JACKPOT_BASE; v.superLit = false; v.comboLit = null; v.chase = null;
    v.districts ??= {}; v.cx = { vaultT: -99, tour: {} }; v.takeover = null; v.got ??= { blackout: false, overdrive: false };
    // saved timestamps belong to the old game clock (the resumed game starts again at 0)
    if (v.spin) { if (!v.spin.done) v.reactorLit = true; v.spin = null; }   // an unfinished spin is lit again, not lost
    if (v.dropReset) v.dropReset = 1.2;                                        // a downed HACK bank comes back up as usual
    if (v.modeAt) v.modeAt = 1.5;                                              // a pending OVERDRIVE / TAKEOVER waits as usual
  },

  multiballEnd(g) {
    const v = g.vars;
    if (!v.multiball) return;
    const wasOD = v.overdrive;
    v.multiball = false; v.overdrive = false; v.jackpot = JACKPOT_BASE; v.superLit = false;
    g.message([wasOD ? 'OVERDRIVE' : 'BLACKOUT MULTIBALL', 'OVER'], 1.8, { prio: 4 });
    if (wasOD) { v.districts = {}; g.message(['CITY GRID', 'RESET'], 1.6, { prio: 3 }); }
    // both big modes done this game -> SKYLINE TAKEOVER (wizard mode) with the remaining ball
    // the 8th district was lit during BLACKOUT: OVERDRIVE starts as soon as the multiball is over
    if (!wasOD && DISTRICTS.every((d) => v.districts[d])) { v.odPending = true; v.modeAt = g.time + 1.8; }
    // both big modes done this game -> SKYLINE TAKEOVER (wizard mode). Marked done only once it
    // really starts: if no ball is left now, it starts with the next ball.
    else if (v.got.blackout && v.got.overdrive && !v.takeoverDone && !g.practice) { v.takeoverPending = true; v.modeAt = g.time + 1.6; }
  },

  // end-of-ball "Night Shift" bonus (the engine multiplies the sum by the multiplier)
  bonus(g) {
    const s = g.vars.stats;
    return [
      { label: 'Ramps', n: s.ramps, value: s.ramps * 25000 },
      { label: 'N-E-O Lanes', n: s.lanes, value: s.lanes * 8000 },
      { label: 'Neon Signs', n: s.signs, value: s.signs * 12000 },
      { label: 'Hack Targets', n: s.drops, value: s.drops * 10000 },
      { label: 'Hover Car', n: s.cars, value: s.cars * 5000 },
      { label: 'Reactors', n: s.pops, value: s.pops * 1000 },
    ].filter((i) => i.value > 0);
  },

  // game over: the goals this game came closest to (pct 0..1), for the "so close" card
  nearMiss(g) {
    const v = g.vars, s = g.stats, out = [];
    const L = (t) => '\u2068' + t + '\u2069';   // keeps English names and counts in order inside the Hebrew line
    const lit = DISTRICTS.filter((d) => v.districts[d]).length;
    if (!v.got.blackout) out.push({ pct: v.locks / 3, text: `${3 - v.locks === 1 ? 'עוד נעילה אחת' : 'עוד ' + (3 - v.locks) + ' נעילות'} ל-${L('Blackout Multiball')} (${L(v.locks + '/3')})` });
    if (!v.got.overdrive && lit) out.push({ pct: lit / 8, text: `${8 - lit === 1 ? 'עוד אזור אחד' : 'עוד ' + (8 - lit) + ' אזורים'} ל-${L('Megacity Overdrive')} (${L(lit + '/8')})` });
    if (v.chaseBest && v.chaseBest < 3 && !s.carCaught) out.push({ pct: v.chaseBest / 3, text: `המכונית ברחה: ${3 - v.chaseBest === 1 ? 'עוד יריה אחת' : 'עוד ' + (3 - v.chaseBest) + ' יריות'} ל-${L('Car Caught')} (${L(v.chaseBest + '/3')})` });
    else if (!s.chases && v.carHits) out.push({ pct: v.carHits / CAR_HITS, text: `${CAR_HITS - v.carHits === 1 ? 'עוד פגיעה אחת' : 'עוד ' + (CAR_HITS - v.carHits) + ' פגיעות'} במכונית ל-${L('Chase')}` });
    const mc = s.maxCombo || 0;
    if (mc >= 2 && mc < COMBO_RUSH) out.push({ pct: mc / COMBO_RUSH, text: `${COMBO_RUSH - mc === 1 ? 'עוד רמפה אחת' : 'עוד ' + (COMBO_RUSH - mc) + ' רמפות'} בקומבו ל-${L('Neon Rush')} (${L('x' + mc)})` });
    if (v.got.blackout !== v.got.overdrive) out.push({ pct: 0.5, text: `עוד ${L(v.got.blackout ? 'Overdrive' : 'Blackout')} ל-${L('Skyline Takeover')}` });
    return out.filter((o) => o.pct > 0 && o.pct < 1).sort((a, b) => b.pct - a.pct).slice(0, 2);
  },

  summary(g) {
    const s = g.stats;
    return [
      ['רמפות', s.ramps || 0], ['ג׳קפוטים', s.jackpots || 0], ['Multiball', s.multiballs || 0],
      ['קומבו מקסימלי', s.maxCombo ? 'x' + s.maxCombo : '-'], ['מכפיל מקסימלי', (s.maxMult || 1) + 'X'],
      ['Overdrive', s.overdrives || 0], ['רדיפות', s.chases || 0], ['מכוניות שנתפסו', s.carCaught || 0], ['Takeover', s.takeovers || 0],
    ];
  },
};

// the vault spits the ball back down the right lane, alternating a little left / right
let ejectSide = 1;
function ejectFromVault() {
  ejectSide = -ejectSide;
  return { x: 506 + (Math.random() - 0.5) * 6, y: 512, vx: -150 + ejectSide * 40, vy: 430 + Math.random() * 30 };
}

function railsResting(g) {
  const v = g.vars;
  return !g.practice && !v.chase && !v.takeover && g.time < (v.railRest ?? -99) && !v.multiball && g.balls.length <= 1;
}

function kick(g, b, name, color, x) {
  g.event('kickback');
  b.y = 1058; b.x = x; b.vx = 0; b.vy = -2100;
  // straight up the outlane, then turned back into play once it clears the side rail
  b.kickTurn = x < 300 ? { y: 900, v: [0.75, -1], sp: 1800, color } : { y: 900, v: [-0.75, -1], sp: 1800, color };
  g.sfx.play('kickback'); g.shake(8); g.flash(color, 0.2); g.hitStop(0.05); g.haptic('medium');
  g.popup(x + (x < 300 ? 50 : -50), 1040, name + '!', { color, size: 20 });
  g.message([name], 1.5, { prio: 5 });
}

function raiseMult(g, why) {
  if (g.mult >= MAX_MULT) { g.addScore(100000); return; }
  if (g.vars.overdrive) { g.addScore(100000); return; }
  g.mult++;
  g.sfx.play('mult'); g.flash('#9fe8ff', 0.3); g.lightshow('mult', 1.4);
  g.popup(CX, 1080, 'MULTIPLIER ' + g.mult + 'X', { color: '#7ff2ff', size: 24, life: 1.5 });
  g.message([why, 'MULTIPLIER ' + g.mult + 'X'], 2, { prio: 4 });
}

// ---- N-E-O lanes (top) ----
function laneHit(g, s, b) {
  const v = g.vars;
  g.addScore(s.lit ? 3000 : 10000); v.stats.lanes++;
  if (v.skill && v.skill.target && b && b.y < 300) {
    const hitLane = s.id === v.skill.target && v.skill.cursor === v.skill.target;
    v.skill = null;
    if (!hitLane) g.message(['MISSED', 'SKILL SHOT'], 1.2, { prio: 2 });
    if (hitLane) {
      const pts = g.addScore(500_000, s);
      g.event('skillShot'); g.sfx.play('jackpot'); g.flash('#7ff2ff', 0.3); g.lightshow('combo', 1.2); g.haptic('medium');
      g.message(['SKILL SHOT', fmt(pts)], 2, { prio: 6, blink: true, color: '#7ff2ff' });
    }
  }
  if (s.lit) return;
  s.lit = true; g.sfx.play('targetLit');
  const ls = LANE_IDS.map((id) => g.el[id]);
  if (ls.every((l) => l.lit)) {
    g.addScore(150000, b); g.event('neo');
    g.lightshow('lanes', 1.4); g.sfx.play('ready');
    g.after(0.6, () => ls.forEach((l) => (l.lit = false)));
    lightDistrict(g, 'neo', b);
    raiseMult(g, 'N-E-O COMPLETE');
  }
}
// skill shot: the pink cursor steps one lane per flipper press (wraps around N-E-O)
const SKILL_EXIT_VX = { O: 300, E: 750, N: 600 };
function moveSkillCursor(g, dir) {
  const sk = g.vars.skill, i = LANE_IDS.indexOf(sk.cursor);
  sk.cursor = LANE_IDS[(i + dir + 3) % 3]; sk.moved = g.time;
  g.sfx.play('targetLit', 0.5);
}
// flippers can't reach the top lanes; the lit lanes rotate with the flippers instead
function rotateLanes(g, dir) {
  const ls = LANE_IDS.map((id) => g.el[id]); if (!ls[0]) return;
  const lit = ls.map((l) => l.lit);
  for (let i = 0; i < 3; i++) ls[i].lit = lit[(i - dir + 3) % 3];
}

// ---- HACK drop targets ----
function dropHit(g, el, b) {
  const v = g.vars;
  // TILT: no award, but a bank knocked down still comes back up
  if (g.tilted) { if (!v.dropReset && DROP_IDS.every((id) => g.el[id].down)) v.dropReset = g.time + 1.2; return; }
  g.addScore(10000, b); v.stats.drops++;
  const [dx0, dy0] = DROPS[el.id]; g.sparks(dx0 + 3, dy0 - 12, '#ffb050', 10, 220);
  const ds = DROP_IDS.map((id) => g.el[id]);
  if (!ds.every((d) => d.down)) return;
  v.hacks++;
  g.addScore(100000, b); g.event('hack');
  v.dropReset = g.time + 1.2;
  lightDistrict(g, 'hack', b);
  if (v.multiball) { v.superLit = true; g.sfx.play('ready'); g.message(['SUPER JACKPOT', 'LIT AT THE VAULT'], 2, { prio: 6, color: '#ff8ae6' }); return; }
  if (!v.lockLit) {
    v.lockLit = true; g.sfx.play('ready'); g.lightshow('vault', 1.2);
    g.popup(VAULT_PT.x - 40, VAULT_PT.y + 10, 'LOCK IS LIT!', { color: '#7ff2ff', size: 22, life: 1.5 });
    g.message(['CONSOLE HACKED', 'LOCK IS LIT'], 2, { prio: 4, color: '#7ff2ff' });
  } else g.message(['CONSOLE HACKED', '+100,000'], 1.5, { prio: 3 });
}
function resetDrops(g) {
  for (const id of DROP_IDS) { const d = g.el[id]; d.down = false; d.active = true; }
  g.sfx.play('railOpen', 0.6);
}

// ---- NEON SIGNS (side standups) ----
function signHit(g, el, b) {
  const v = g.vars;
  g.addScore(el.lit ? 5000 : 25000); v.stats.signs++;
  if (el.lit) return;
  el.lit = true; g.sfx.play('targetLit');
  const ss = SIGN_IDS.map((id) => g.el[id]);
  if (ss.every((t) => t.lit)) {
    ss.forEach((t) => (t.lit = false));
    g.addScore(200000, b); g.event('signs');
    const was = v.kickL && v.kickR;
    v.kickL = true; v.kickR = true;
    g.lightshow('signs', 1.6); g.sfx.play('ready');
    g.message(['NEON SIGNS ON', was ? '+200,000' : 'KICKBACK + REBOOT LIT'], 2, { prio: 4, color: '#ff8ae6' });
    lightBarrier(g);
    lightDistrict(g, 'signs', b);
    raiseMult(g, 'CITY LIGHTS');
  }
}

// ---- HOVER CAR -> CHASE hurry-up ----
function carHit(g, b) {
  const v = g.vars;
  g.addScore(15000, b); v.stats.cars++; g.haptic('light');
  if (v.takeover) { takeoverShot(g, 'car', b); return; }
  if (v.chase) return;
  v.carHits++;
  if (v.carHits < CAR_HITS) { g.message(['HOVER CAR', (CAR_HITS - v.carHits) + ' TO CHASE'], 1.2, { prio: 2 }); return; }
  v.carHits = 0;
  // CHASE (follow the car): the car runs through 3 shots in a random order; each one hit in time
  // adds to the BANK. All 3 = CAR CAUGHT (bank x2). The vault cashes the bank out early. Too slow = escaped, bank lost.
  const seq = CHASE_SHOTS.slice().sort(() => Math.random() - 0.5);
  v.chase = { seq, step: 0, bank: 0, base: 500_000 + 125_000 * (g.stats.chases || 0), until: g.time + CHASE_STEP_SECS, t0: g.time };
  g.stat('chases'); g.event('chase');
  g.sfx.play('multiball'); g.flash('#ffb36a', 0.3); g.lightshow('chase', 1.6); g.haptic('medium');
  g.message(['CHASE!', 'FOLLOW THE CAR'], 2.2, { blink: true, prio: 6, color: '#ffb36a' });
  lightDistrict(g, 'car', b);
}
function chaseShot(g, id, b) {
  const v = g.vars, c = v.chase;
  if (!c || c.seq[c.step] !== id) return;
  const add = c.base * (c.step + 1);
  c.bank += add; c.step++; v.chaseBest = Math.max(v.chaseBest, c.step);
  g.popup(b.x, b.y - 40, 'BANK +' + fmt(add), { color: '#ffb36a', size: 20, life: 1.4 });
  if (c.step >= c.seq.length) {
    v.chase = null;
    const pts = g.addScore(c.bank * 2, b, true);
    g.event('chaseWon'); g.event('carCaught'); g.stat('carCaught'); g.sfx.play('jackpot'); g.flash('#ffb36a', 0.5); g.lightshow('jackpot', 2); g.haptic('heavy');
    g.message(['CAR CAUGHT', fmt(pts)], 2.4, { blink: true, prio: 7, color: '#ffb36a' });
    lightBarrier(g);
    return;
  }
  c.until = g.time + CHASE_STEP_SECS;
  g.sfx.play('rampDone'); g.haptic('light');
  g.message(['CHASE ' + c.step + '/3', 'BANK ' + fmt(c.bank)], 1.8, { prio: 5, color: '#ffb36a' });
}
function cashOutChase(g, b) {
  const v = g.vars, c = v.chase;
  v.chase = null;
  const pts = g.addScore(c.bank, b, true);
  g.event('chaseWon'); g.sfx.play('jackpot'); g.flash('#ffb36a', 0.3); g.haptic('medium');
  g.message(['CASH OUT', fmt(pts)], 2, { prio: 6, color: '#ffb36a' });
}
// ---- NEON BARRIER (centre save post) ----
function lightBarrier(g) {
  const v = g.vars;
  if (v.barrier) { g.addScore(100_000); return; }
  v.barrier = true; g.event('barrierLit'); g.sfx.play('ready');
  g.popup(BARRIER.x - 70, BARRIER.y - 120, 'BARRIER LIT', { color: '#5ff6ff', size: 20, life: 1.6 });
  g.after(2.2, () => g.message(['NEON BARRIER', 'IS LIT'], 1.6, { prio: 4, color: '#5ff6ff' }));
}
// ---- SKYLINE TAKEOVER (wizard mode): every shot lit, each worth 1M more than the last ----
const TAKEOVER_IDS = ['skyway', 'hyperloop', 'underpass', 'vault', 'car'];
function startTakeover(g) {
  const v = g.vars;
  v.takeoverDone = true; v.takeoverPending = false;
  v.takeover = { until: g.time + TAKEOVER_SECS, n: 0, total: 0 };
  v.chase = null; v.railRest = -99;
  g.stat('takeovers'); g.event('takeover');
  g.sfx.play('multiball'); g.shake(16); g.flash('#ffffff', 0.7); g.hitStop(0.12); g.haptic('heavy');
  g.lightshow('overdrive', 4);
  g.popup(WHEEL.x - 90, WHEEL.y - 40, 'SKYLINE TAKEOVER!', { color: '#ffffff', size: 24, life: 2.4 });
  g.message(['SKYLINE', 'TAKEOVER'], 3, { blink: true, prio: 8, color: '#ffffff' });
  g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + 10);
}
function takeoverShot(g, id, b) {
  const t = g.vars.takeover; if (!t) return;
  t.n++;
  const pts = g.addScore(1_000_000 * t.n, b, true);   // flat, like the jackpots
  t.total += pts;
  g.sfx.play('jackpot'); g.flash('#ffffff', 0.25); g.haptic('medium');
  g.popup(b.x, b.y - 40, 'TAKEOVER ' + fmt(pts), { color: '#ffffff', size: 20, life: 1.4 });
  g.message(['TAKEOVER x' + t.n, fmt(pts)], 1.6, { prio: 6, color: '#ffffff' });
}
function endTakeover(g) {
  const t = g.vars.takeover; g.vars.takeover = null;
  g.event('takeoverDone'); g.sfx.play('ready'); g.lightshow('jackpot', 2);
  g.message(['TAKEOVER COMPLETE', fmt(t.total)], 3, { prio: 8, color: '#ffffff' });
}

// ---- REACTOR bumpers: a ball that hits all three within 3 s = CHAIN REACTION ----
function reactorChain(g, id, b) {
  if (!b) return;
  const hs = (b.cxPops || []).filter((h) => g.time - h.t < 3 && h.id !== id); hs.push({ id, t: g.time }); b.cxPops = hs;
  if (hs.length >= 3) { b.cxPops = []; comboAward(g, 'CHAIN REACTION', 75_000, 'chain', '255,90,220', b); }
}

// ---- HACK console: a ball bouncing off its front heads back toward the flippers, not the right outlane ----
function steerOffConsole(b) {
  const front = b.y > 557 + (b.x - 307) * 0.368 - 6; // below the slanted front face
  if (!front || b.vy <= 0 || b.vx <= 0) return;
  const sp = Math.hypot(b.vx, b.vy), tx = 350 - b.x, ty = 1150 - b.y, tl = Math.hypot(tx, ty);
  const nx = 0.55 * b.vx / sp + 0.45 * tx / tl, ny = 0.55 * b.vy / sp + 0.45 * ty / tl, nl = Math.hypot(nx, ny);
  b.vx = nx / nl * sp; b.vy = ny / nl * sp;
}

// ---- REACTOR SPIN: the hub of the wheel ----
function spinStep(sp, now) {
  const p = Math.min(1, (now - sp.t0) / SPIN_SECS), e = 1 - (1 - p) ** 3; // ease out: fast, then slows down
  return Math.round(e * sp.steps);
}
function hubRoll(g, b) {
  const v = g.vars;
  g.addScore(1000);
  if (!v.reactorLit || v.spin || v.chase || v.takeover || v.multiball || g.tilted) return;
  v.reactorLit = false;
  const idx = Math.floor(Math.random() * 8);
  v.spin = { t0: g.time, idx, steps: 16 + idx, last: 0, done: false };
  g.event('reactorSpin'); g.stat('spins');
  g.flash('#ff8ae6', 0.2); g.haptic('medium');
  g.message(['REACTOR SPIN'], SPIN_SECS, { prio: 4, color: '#ff8ae6' });
  g.after(SPIN_SECS, () => spinAward(g));
}
function spinAward(g) {
  const v = g.vars, sp = v.spin;
  if (!sp || g.state === 'over') return;
  if (g.tilted) { v.spin = null; return; }   // TILT forfeits the prize
  sp.done = true; sp.t0 = g.time - SPIN_SECS; // keep the winner shown for SPIN_SHOW
  const at = { x: WHEEL.x, y: WHEEL.y - 40 };
  let txt = SPIN_PRIZES[sp.idx];
  switch (txt) {
    case '500K': g.addScore(500_000, at); break;
    case '1M': g.addScore(1_000_000, at); break;
    case '250K': g.addScore(250_000, at); break;
    case 'LOCK':
      if (!v.multiball && !v.lockLit) { v.lockLit = true; g.lightshow('vault', 1.2); txt = 'LOCK IS LIT'; }
      else { g.addScore(750_000, at); txt = '750K'; }
      break;
    case 'KICKBACK':
      if (v.kickL && v.kickR) { g.addScore(300_000, at); txt = '300K'; }
      else { v.kickL = true; v.kickR = true; txt = 'KICKBACK + REBOOT'; }
      break;
    case '+1X': raiseMult(g, 'REACTOR'); txt = 'MULTIPLIER'; break;
    case 'DISTRICT': {
      const left = DISTRICTS.filter((d) => !v.districts[d]);
      if (left.length && !v.overdrive) { const d = left[Math.floor(Math.random() * left.length)]; lightDistrict(g, d, at); txt = DISTRICT_NAME[d]; }
      else { g.addScore(500_000, at); txt = '500K'; }
      break;
    }
    case 'BARRIER': lightBarrier(g); txt = 'BARRIER'; break;
  }
  sp.text = txt;
  g.sfx.play('ready'); g.lightshow('overdrive', 0.8);
  g.message(['REACTOR', txt], 1.8, { prio: 5, color: '#7ff2ff' });
}

// ---- CITY GRID: the 8 districts on the reactor wheel; all 8 = OVERDRIVE ----
function lightDistrict(g, id, b) {
  const v = g.vars;
  if (v.overdrive || v.districts[id]) return;
  v.districts[id] = g.time;
  const n = DISTRICTS.filter((d) => v.districts[d]).length;
  g.popup(WHEEL.x, WHEEL.y - 110, DISTRICT_NAME[id] + ' ' + n + '/8', { color: '#ffe27a', size: 16, life: 1.3 });
  if (n >= 8) { if (!v.multiball) startOverdrive(g, b); else v.odPending = true; }
}
function addJackpot(g, b) {
  const v = g.vars, was = v.jackpot;
  v.jackpot = Math.min(JACKPOT_MAX, v.jackpot + 250_000);
  g.popup(b.x, b.y - 30, v.jackpot > was ? 'JACKPOT +250K' : 'JACKPOT MAX', { color: '#7ff2ff', size: 18 });
}

function comboAward(g, name, points, event, rgb, b) {
  const pts = g.addScore(points, b);
  g.stat('combos'); g.event(event);
  g.sfx.play('combo'); g.haptic('medium');
  if (b) g.popup(b.x, b.y - 40, name + '!', { color: 'rgb(' + rgb + ')', size: 20, life: 1.4 });
  g.message([name, fmt(pts)], 1.8, { prio: 5, color: 'rgb(' + rgb + ')' });
}
// NIGHT RIDE: SKYWAY + HYPERLOOP + the DATA VAULT, all within 12 s
function tourMark(g, id, b) {
  const tr = g.vars.cx.tour; tr[id] = g.time;
  if (['skyway', 'hyperloop', 'vault'].every((k) => g.time - (tr[k] ?? -99) < 12)) {
    g.vars.cx.tour = {};
    comboAward(g, 'NIGHT RIDE', 1_000_000, 'nightRide', '255,140,230', b);
    g.lightshow('combo', 1.6); g.flash('#ff8ae6', 0.3);
  }
}

// ---- BLACKOUT MULTIBALL (3 locks) and OVERDRIVE (all 8 districts) ----
function startMultiball(g, b, hole) {
  const v = g.vars;
  v.multiball = true; v.jackpot = JACKPOT_BASE; v.superLit = false; v.got.blackout = true;
  g.stat('multiballs'); g.event('multiball');
  g.sfx.play('multiball'); g.shake(16); g.flash('#7ff2ff', 0.8); g.hitStop(0.12); g.haptic('heavy');
  g.lightshow('blackout', 3.4);
  g.popup(VAULT_PT.x - 60, VAULT_PT.y + 30, 'BLACKOUT MULTIBALL!', { color: '#7ff2ff', size: 22, life: 2.2 });
  g.message(['BLACKOUT', 'MULTIBALL'], 3, { blink: true, prio: 8, color: '#7ff2ff' });
  g.holdBall(b, hole, 2.0, ejectFromVault);
  for (let i = 0; i < 2; i++) {
    g.scheduleBall(2.6 + i * 0.8, () => {
      if (!v.multiball) return;
      const e = ejectFromVault(); g.addBall(e.x, e.y, e.vx, e.vy); g.sfx.play('launch'); g.shake(5); g.haptic('light');
    });
  }
  g.ballSaveUntil = g.time + 15;
}
// where OVERDRIVE balls appear (open floor, away from every collider)
const OD_SPAWNS = [{ x: 300, y: 790, vx: -80, vy: -300 }, { x: 420, y: 780, vx: 80, vy: -300 }, { x: 250, y: 680, vx: 60, vy: 40 }, { x: 470, y: 690, vx: -60, vy: 40 }];
function startOverdrive(g, b) {
  const v = g.vars;
  v.odPending = false;
  v.multiball = true; v.overdrive = true; v.jackpot = 2_000_000; v.superLit = true; v.got.overdrive = true;
  v.chase = null; v.lockLit = false;
  g.stat('overdrives'); g.event('overdrive');
  g.sfx.play('multiball'); g.shake(18); g.flash('#ff5adc', 0.7); g.hitStop(0.12); g.haptic('heavy');
  g.lightshow('overdrive', 5);
  g.popup(WHEEL.x, WHEEL.y - 40, 'OVERDRIVE!', { color: '#ff8ae6', size: 28, life: 2.2 });
  g.message(['MEGACITY', 'OVERDRIVE'], 3, { blink: true, prio: 8, color: '#ff8ae6' });
  const spots = OD_SPAWNS.slice(0, OVERDRIVE_BALLS - 1);
  spots.forEach((sp, i) => {
    g.scheduleBall(0.6 + i * 0.8, () => {
      if (!v.overdrive) return;
      g.addBall(sp.x + (Math.random() - 0.5) * 16, sp.y, sp.vx + (Math.random() - 0.5) * 60, sp.vy);
      g.sparks(sp.x, sp.y, '#ff8ae6', 18, 260); g.sfx.play('launch'); g.shake(4); g.haptic('light');
    });
  });
  g.ballSaveUntil = g.time + 20;
}

// ---------------------------------------------------------------------------
//  Artwork: the photo + light/animation overlays
// ---------------------------------------------------------------------------
// shot arrows painted on the photo (the insert triangles in front of each shot)
const ARROWS = {
  underpass: { x: 140, y: 640, to: [138, 590] },
  skyway: { x: 240, y: 645, to: [222, 590] },
  vault: { x: 470, y: 645, to: [500, 575] },
  hyperloop: { x: 505, y: 690, to: [545, 640] },
  car: { x: 330, y: 760, to: [365, 700] },
};
for (const a of Object.values(ARROWS)) a.ang = Math.atan2(a.to[1] - a.y, a.to[0] - a.x);

// insert lamps on the photo, used by the light shows
const LAMPS = [
  ...WHEEL_SEG, [WHEEL.x, WHEEL.y],
  [150, 412], [162, 457], [185, 520], [102, 506], [118, 560], [245, 485], [264, 530], [242, 642], [268, 690],
  [320, 603], [358, 617], [463, 553], [452, 640], [480, 683], [500, 520], [548, 522], [568, 563], [590, 465], [610, 520],
  [315, 205], [371, 205], [427, 205], [460, 407], [445, 436], [265, 296],
  [58, 948], [116, 930], [580, 930], [640, 948], [58, 1028], [116, 1018], [590, 1018], [648, 1028],
  [168, 728], [170, 760], [160, 790], [548, 744], [560, 772], [205, 1000], [515, 1000],
  ...Object.values(BUMPERS).map(([x, y]) => [x, y]), ...Object.values(DROPS),
];
const SHOW_COL = { blackout: '120,240,255', overdrive: '255,90,220', jackpot: '120,240,255', combo: '255,140,230', mult: '120,240,255', vault: '120,240,255', lanes: '255,230,120', signs: '255,80,120', chase: '255,170,90', bonus: '180,140,255' };

function showLevel(s, x, y, t) {
  const p = t - s.t0, left = s.until - t, fade = Math.min(1, left * 2);
  let a = 0;
  switch (s.name) {
    case 'jackpot': case 'vault': { // ring wave from the vault
      const d = Math.hypot(x - VAULT.holdX, y - VAULT.holdY), w = (p * 900) % 900;
      a = Math.max(0, 1 - Math.abs(d - w) / 90); break;
    }
    case 'overdrive': case 'blackout': { // ring wave out of the reactor wheel
      const d = Math.hypot(x - WHEEL.x, y - WHEEL.y);
      a = Math.sin(d / 45 - p * 12) > 0.4 ? 1 : 0.1; break;
    }
    case 'combo': a = Math.sin(x / 50 + p * 16 * (Math.floor(p * 2) % 2 ? 1 : -1)) > 0.2 ? 1 : 0; break;
    case 'mult': case 'signs': case 'lanes': a = Math.max(0, 1 - Math.abs(y - (1150 - p * 900)) / 110); break;
    case 'chase': a = Math.max(0, Math.sin(Math.atan2(y - WHEEL.y, x - WHEEL.x) * 2 + p * 10)); break;
    case 'bonus': a = Math.sin(p * 9 + x / 80 + y / 120) > 0.4 ? 0.8 : 0.15; break;
    default: a = Math.floor(p * 10) % 2 ? 0.9 : 0.1; break;
  }
  return a * fade;
}

function drawStatic(ctx, g) {
  ctx.fillStyle = '#05040c'; ctx.fillRect(0, 0, W, H);
  const pf = g.assets.playfield;
  if (pf) ctx.drawImage(pf, 0, 0, W, H);
  // shooter lane cut into the right side wall
  const lg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0);
  lg.addColorStop(0, 'rgba(0,0,0,0.85)'); lg.addColorStop(0.5, 'rgba(26,14,44,0.6)'); lg.addColorStop(1, 'rgba(0,0,0,0.85)');
  ctx.fillStyle = lg; ctx.fillRect(LANE_X0, 112, LANE_X1 - LANE_X0, 1180);
  ctx.strokeStyle = 'rgba(255,120,230,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(LANE_X0, 112); ctx.lineTo(LANE_X0, 1290); ctx.moveTo(LANE_X1, 112); ctx.lineTo(LANE_X1, 1290); ctx.stroke();
  ctx.save(); ctx.translate((LANE_X0 + LANE_X1) / 2, 960); ctx.rotate(-Math.PI / 2);
  ctx.font = 'bold 18px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,140,230,0.6)'; ctx.fillText('LAUNCH ▶', 0, 0); ctx.restore();
  // the launch wire across the top right (two chrome wires)
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [off, col, w] of [[0, 'rgba(0,0,0,0.5)', 7], [-5, 'rgba(210,220,240,0.75)', 2.2], [5, 'rgba(210,220,240,0.75)', 2.2]]) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
    LAUNCH.forEach(([x, y], i) => { const o = i === 0 ? off : off * 0.9; i ? ctx.lineTo(x + o * 0.7, y + o * 0.7) : ctx.moveTo(x + o, y); });
    ctx.stroke();
  }
  ctx.restore();
}

function hints(g, t) {
  const v = g.vars, out = {};
  const slow = 0.45 + 0.35 * Math.sin(t * 4), fast = g.reduceFx ? 0.7 + 0.3 * Math.sin(t * 4) : Math.sin(t * 12) > -0.2 ? 1 : 0.25;
  if (v.multiball) out.vault = ['120,240,255', fast, v.superLit ? 'SUPER' : 'JACKPOT'];
  else if (v.lockLit) out.vault = ['120,240,255', fast, 'LOCK ' + (v.locks + 1)];
  else out.vault = ['120,240,255', 0.1, ''];
  if (v.takeover) {
    for (const id of TAKEOVER_IDS) out[id] = ['255,255,255', fast, 'x' + (v.takeover.n + 1)];
    return out;
  }
  if (v.chase) {
    const c = v.chase, cur = c.seq[c.step];
    for (const id of ['skyway', 'hyperloop']) out[id] = id === cur ? ['255,170,90', fast, 'CHASE ' + (c.step + 1) + '/3'] : ['255,170,90', 0.06, ''];
    if (c.bank > 0 && !v.multiball) out.vault = ['255,170,90', slow, 'CASH OUT'];
  } else {
    for (const id of ['skyway', 'hyperloop']) {
      const rgb = id === 'skyway' ? '255,110,220' : '160,230,255';
      if (railsResting(g)) out[id] = [rgb, v.comboLit === id ? 0.3 : 0.04, v.comboLit === id ? 'COMBO' : ''];
      else out[id] = v.comboLit === id ? [rgb, fast, 'COMBO x' + (v.combo.n + 2)] : [rgb, 0.14 + 0.08 * Math.sin(t * 2 + (id === 'skyway' ? 2 : 0)), ''];
    }
  }
  out.underpass = v.chase && v.chase.seq[v.chase.step] === 'underpass' ? ['255,170,90', fast, 'CHASE ' + (v.chase.step + 1) + '/3'] : ['255,230,120', v.districts.orbit ? 0.1 : slow * 0.4, ''];
  out.car = ['255,170,90', v.chase ? 0.1 : (v.carHits ? slow : slow * 0.4), v.chase || v.spin ? '' : (CAR_HITS - v.carHits) + ' TO CHASE'];
  return out;
}

function drawDynamic(ctx, g, t) {
  const v = g.vars, el = g.el, play = g.state === 'play' || g.state === 'ballEnd';
  ctx.save(); ctx.globalCompositeOperation = 'lighter';

  // pop bumpers: reactor cores breathe, flash on a hit
  for (const [id, [x, y, r]] of Object.entries(BUMPERS)) {
    const bp = el[id], rgb = BUMPER_RGB[id];
    glow(ctx, x, y, 86, rgb, 0.12 + 0.06 * Math.sin(t * 2 + x) + bp.flash * 1.0);
    if (bp.flash > 0.05) { ctx.strokeStyle = `rgba(${rgb},${bp.flash})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 41 + (1 - bp.flash) * 14, 0, 7); ctx.stroke(); }
  }
  // N-E-O lanes: lit = solid. Skill shot: cyan marker = landing lane, pink cursor = player's light
  const sk = v.skill;
  for (const id of LANE_IDS) {
    const s = el[id], [x] = TOP_LANES[id];
    const isT = sk && sk.target === id, isC = sk && sk.cursor === id;
    if (isC) {
      // the player's light: a bright pink frame around the whole lane
      const m = isT, col = m ? '210,255,255' : '255,90,220';
      glow(ctx, x, 236, 64, col, m ? 0.8 + 0.2 * Math.sin(t * 20) : sk.target ? 0.75 : 0.45 + 0.3 * Math.sin(t * 5));
      ctx.save(); ctx.strokeStyle = `rgba(${col},${sk.target ? 1 : 0.7})`; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.roundRect(x - 25, 196, 50, 88, 14); ctx.stroke(); ctx.restore();
    }
    if (isT) {
      // landing marker: a cyan arrow bobbing above the lane, pointing down into it
      const bob = 5 * Math.sin(t * 12);
      arrow(ctx, x, 158 + bob, Math.PI / 2, 28, isC ? '210,255,255' : '120,240,255', 1);
      if (!isC) { ring(ctx, x, 240, 22 + 4 * Math.sin(t * 16), '120,240,255', 1); ring(ctx, x, 240, 12, '120,240,255', 0.7); }
    }
    if (!isT && !isC) glow(ctx, x, 205, 26, '255,220,120', s.lit ? 0.8 : Math.max(s.flash, 0.06));
    glow(ctx, x, 255, 22, '255,220,120', s.flash * 0.7);
  }
  // HACK drop targets: standing ones pulse, a full bank lights the console
  DROP_IDS.forEach((id, i) => {
    const d = el[id], [x, y] = DROPS[id];
    if (!d.down) glow(ctx, x + 6, y - 14, 22, '255,220,80', play ? 0.18 + 0.15 * Math.sin(t * 5 + i) : 0.1);
    else { // dropped: the target sinks into the console – a dark slot with an ember lip
      ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.translate(x + 3, y - 14); ctx.rotate(Math.atan2(DROP_DIR[1], DROP_DIR[0]));
      const gd = ctx.createLinearGradient(0, -24, 0, 12); gd.addColorStop(0, 'rgba(30,24,40,0.96)'); gd.addColorStop(1, 'rgba(4,3,10,0.98)');
      ctx.fillStyle = gd; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-15, -24, 30, 36, 4) : ctx.rect(-15, -24, 30, 36); ctx.fill();
      ctx.fillStyle = '#000'; ctx.fillRect(-12, 4, 24, 5);
      ctx.shadowColor = 'rgba(255,140,60,1)'; ctx.shadowBlur = 8; ctx.fillStyle = 'rgba(255,150,70,0.95)'; ctx.fillRect(-12, 9, 24, 2);
      ctx.restore();
    }
  });
  // DATA VAULT: cyan glow when the lock is lit / multiball; lock lamps beside it
  const va = v.multiball ? 0.55 + 0.35 * Math.sin(t * 10) : v.lockLit ? 0.45 + 0.3 * Math.sin(t * 6) : 0.08;
  glow(ctx, VAULT.holdX, VAULT.holdY, 52, v.superLit ? '255,90,220' : '120,240,255', va);
  for (let i = 0; i < 3; i++) {
    const on = v.locks > i || (v.multiball && Math.sin(t * 10 + i) > 0);
    const next = !v.multiball && i === v.locks && v.lockLit;
    glow(ctx, 508 + i * 16, 516, on ? 11 : 7, '120,240,255', on ? 0.9 : next ? (Math.sin(t * 10) > 0 ? 0.8 : 0.1) : 0.15);
  }
  // hover car: headlights; a chase makes it flash orange
  const [cx0, cy0] = centroid(CAR), cf = el.hovercar.flash;
  glow(ctx, cx0, cy0, 46, '255,170,90', v.chase ? 0.4 + 0.4 * Math.sin(t * 12) : cf * 0.8 + 0.05);
  // NEON SIGNS: lit = solid red-pink, unlit = slow pulse
  for (const id of SIGN_IDS) {
    const s = el[id], [[ax, ay], [bx, by]] = SIGNS[id], x = (ax + bx) / 2, y = (ay + by) / 2;
    glow(ctx, x, y, 26, '255,70,110', s.lit ? 0.8 + 0.15 * Math.sin(t * 7) : Math.max(s.flash * 0.9, play ? 0.12 + 0.1 * Math.sin(t * 3 + y) : 0));
  }
  // slingshots
  for (const id of ['slingL', 'slingR']) {
    const s = el[id];
    if (s.flash > 0.05) {
      ctx.strokeStyle = `rgba(255,150,240,${s.flash})`; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
      glow(ctx, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 60, '255,120,230', s.flash * 0.6);
    }
  }
  // ramp mouths: combo flashes; resting ramps show an amber bar
  for (const r of g.builder.ramps) {
    if (r.id === 'launch') continue;
    const s = r.sensor, mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2;
    const on = v.comboLit === r.id && Math.sin(t * 10) > -0.2;
    glow(ctx, mx, my, 40, r.id === 'skyway' ? '255,110,220' : r.id === 'hyperloop' ? '160,230,255' : '255,230,120', on && r.enabled !== false ? 0.85 : r.flash * 0.8);
    if (r.enabled === false) {
      const k = Math.min(1, (v.railRest - g.time) * 2);
      ctx.strokeStyle = `rgba(255,170,90,${0.45 * k})`; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    }
  }
  // REACTOR WHEEL: the 8 coloured segments = districts lit; the 8 tan ones = chase timer / multiplier
  const odRun = v.overdrive || !!v.takeover;
  DISTRICTS.forEach((d, i) => {
    const [x, y] = WHEEL_SEG[i * 2], lit = !!v.districts[d];
    const a = odRun ? (g.reduceFx ? 0.65 + 0.2 * Math.sin(t * 3 + i) : Math.sin(t * 10 + i * 0.8) > 0 ? 0.95 : 0.25) : lit ? 0.75 + 0.15 * Math.sin(t * 3 + i) : (play ? 0.05 : 0.03);
    glow(ctx, x, y, 26, odRun ? '255,90,220' : '120,240,255', a);
  });
  const sp = v.spin, spinAt = sp ? (sp.done ? sp.idx : spinStep(sp, g.time) % 8) : -1;
  if (sp) { const [x, y] = WHEEL_SEG[spinAt * 2]; glow(ctx, x, y, 38, '120,240,255', sp.done ? 0.75 + 0.25 * Math.sin(t * 16) : 1); }
  const hubReady = v.reactorLit && !v.chase && !v.takeover && !v.multiball && play;
  if (hubReady) glow(ctx, WHEEL.x, WHEEL.y, 40, '255,110,235', 0.55 + 0.3 * Math.sin(t * 6));
  for (let i = 0; i < 8; i++) {
    const [x, y] = WHEEL_SEG[i * 2 + 1];
    let a = 0;
    if (v.takeover) { const left = (v.takeover.until - g.time) / TAKEOVER_SECS; a = i < Math.ceil(left * 8) ? 0.9 : 0.05; }
    else if (v.chase) { const left = (v.chase.until - g.time) / CHASE_STEP_SECS; a = i < Math.ceil(left * 8) ? 0.8 : 0.05; }
    else a = g.mult - 1 > i ? 0.7 : 0.04;
    glow(ctx, x, y, 20, v.takeover ? '255,255,255' : v.chase ? '255,170,90' : '255,220,120', a);
  }
  const nLit = DISTRICTS.filter((d) => v.districts[d]).length;
  glow(ctx, WHEEL.x, WHEEL.y, 44, odRun ? '255,90,220' : '200,120,255', odRun ? 0.7 + 0.3 * Math.sin(t * 12) : 0.15 + nLit * 0.06 + 0.08 * Math.sin(t * 2));
  // kickback / reboot lights by the outlanes
  glow(ctx, 58, 948, 16, '120,240,255', v.kickL ? 0.85 : 0.08);
  glow(ctx, 648, 948, 16, '255,120,230', v.kickR ? 0.85 : 0.08);
  for (const id of ['outL', 'inL', 'inR', 'outR']) glow(ctx, el[id].x, el[id].y, 22, '255,230,170', el[id].flash);

  // light show overlay
  const show = g.show || (g.state === 'ballEnd' ? { name: 'bonus', t0: 0, until: t + 9 } : null);
  if (show) {
    const rgb = SHOW_COL[show.name] || '180,220,255';
    const k = g.reduceFx ? 0.3 : 0.75;   // reduced effects: the show stays, at a third of the light
    for (const [x, y] of LAMPS) { const a = showLevel(show, x, y, t); if (a > 0.05) glow(ctx, x, y, 34, rgb, a * k); }
  }
  ctx.restore();

  // NEON SIGNS progress badges by each bank (only while part-way)
  const nSigns = SIGN_IDS.filter((id) => el[id].lit).length;
  if (play && nSigns > 0 && nSigns < 6) { badge(ctx, 150, 800, nSigns + '/6'); badge(ctx, 560, 795, nSigns + '/6'); }
  // REACTOR SPIN: ring + SPIN in the hub when ready; prize labels while it spins
  if (hubReady) {
    ctx.save(); ctx.strokeStyle = `rgba(255,150,240,${0.55 + 0.35 * Math.sin(t * 6)})`; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(WHEEL.x, WHEEL.y, 92, 0, Math.PI * 2); ctx.stroke();
    ctx.font = '800 15px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(40,0,40,0.9)'; ctx.fillStyle = '#fff';
    ctx.strokeText('SPIN', WHEEL.x, WHEEL.y + 1); ctx.fillText('SPIN', WHEEL.x, WHEEL.y + 1);
    ctx.restore();
  }
  if (sp) {
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 4, x = WHEEL.x + Math.cos(a) * 66, y = WHEEL.y + Math.sin(a) * 66, win = i === spinAt;
      ctx.fillStyle = win ? 'rgba(10,30,40,0.92)' : 'rgba(10,6,20,0.78)';
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - 34, y - 11, 68, 20, 10) : ctx.rect(x - 34, y - 11, 68, 20); ctx.fill();
      ctx.font = (win ? '800 ' : '600 ') + '12px sans-serif'; ctx.fillStyle = win ? '#bff8ff' : '#e8d8ff'; ctx.fillText(SPIN_PRIZES[i], x, y + 1);
    }
    const a = -Math.PI / 2 + spinAt * Math.PI / 4;
    ctx.strokeStyle = '#7ff2ff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(WHEEL.x, WHEEL.y); ctx.lineTo(WHEEL.x + Math.cos(a) * 40, WHEEL.y + Math.sin(a) * 40); ctx.stroke();
    ctx.fillStyle = '#7ff2ff'; ctx.beginPath(); ctx.arc(WHEEL.x, WHEEL.y, 10, 0, Math.PI * 2); ctx.fill();
    if (sp.done && sp.text) {
      const s2 = 'REACTOR: ' + sp.text; ctx.font = '800 17px sans-serif'; const w = ctx.measureText(s2).width + 30;
      ctx.fillStyle = 'rgba(10,20,30,0.9)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(WHEEL.x - w / 2, WHEEL.y - 140, w, 32, 16) : ctx.rect(WHEEL.x - w / 2, WHEEL.y - 140, w, 32); ctx.fill();
      ctx.fillStyle = '#7ff2ff'; ctx.fillText(s2, WHEEL.x, WHEEL.y - 123);
    }
    ctx.restore();
  }
  // chase value floating over the wheel
  if ((v.chase || v.takeover) && play) {
    ctx.save(); ctx.font = 'bold 20px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.fillStyle = v.takeover ? '#ffffff' : '#ffb36a';
    const s = v.takeover ? 'TAKEOVER ' + Math.ceil(v.takeover.until - g.time) : 'BANK ' + fmt(v.chase.bank);
    ctx.strokeText(s, WHEEL.x, WHEEL.y + 2); ctx.fillText(s, WHEEL.x, WHEEL.y + 2);
    ctx.restore();
  }
  // NEON BARRIER post between the flippers (while lit)
  if (v.barrier) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    glow(ctx, BARRIER.x, BARRIER.y, 42, '95,246,255', 0.6 + 0.3 * Math.sin(t * 8));
    ctx.restore();
    ctx.save(); ctx.fillStyle = '#e8ffff'; ctx.strokeStyle = '#5ff6ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(BARRIER.x, BARRIER.y, BARRIER.r, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  // combo ladder timer: a ring on the next ramp's arrow that empties over the combo window
  if (play && v.comboLit && !v.chase && !v.takeover) {
    const A2 = ARROWS[v.comboLit], left = 1 - (g.time - v.combo.t) / COMBO_WINDOW;
    if (A2 && left > 0) {
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(A2.x, A2.y, 34, 0, 7); ctx.stroke();
      ctx.strokeStyle = left < 0.3 && Math.sin(t * 16) > 0 ? '#ffffff' : '#ff6ae0'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(A2.x, A2.y, 34, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  if (play) {
    const h = hints(g, t);
    for (const [id, [rgb, a, label]] of Object.entries(h)) { const A2 = ARROWS[id]; arrow(ctx, A2.x, A2.y, A2.ang, 18, rgb, a, label); }
  }
  pill(ctx, 58, 1170, 16, 70, 'KICKBACK', '120,240,255', v.kickL && play, t);
  const saveLeft = g.ballSaveUntil - g.time;
  const rOn = (v.kickR || saveLeft > 0) && play;
  pill(ctx, 648, 1170, 16, 70, saveLeft > 0 ? 'SAVE ' + Math.ceil(saveLeft) : 'REBOOT', '255,120,230', rOn, t);

  // plunger
  const P = g.table.plunger, py = P.restY + g.plunger.pull * P.maxPull;
  ctx.save(); ctx.strokeStyle = '#c8bfe0'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i <= 18; i++) { const y = py + 6 + (1288 - py - 6) * i / 18; ctx.lineTo(i % 2 ? LANE_X1 - 6 : LANE_X0 + 6, y); }
  ctx.stroke();
  const pg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0); pg.addColorStop(0, '#6a2a6a'); pg.addColorStop(0.5, '#ffc8f4'); pg.addColorStop(1, '#4a1a5a');
  ctx.fillStyle = pg; ctx.fillRect(LANE_X0 + 3, py, LANE_X1 - LANE_X0 - 6, 9);
  if (g.state === 'play' && g.ballInLane() && g.plunger.pull < 0.02 && Math.sin(t * 5) > 0) {
    ctx.fillStyle = 'rgba(255,140,230,0.9)'; ctx.font = 'bold 13px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('▲', (LANE_X0 + LANE_X1) / 2, P.restY - 44);
  }
  ctx.restore();

  // neon rain: thin streaks drifting down over the city
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 16; i++) {
    const ph = (t * 0.22 + i * 0.137) % 1;
    const x = 60 + ((i * 97) % 600), y = 80 + ph * 1050;
    const a = Math.sin(ph * Math.PI) * 0.22;
    ctx.strokeStyle = `rgba(${i % 3 ? '140,220,255' : '255,140,230'},${a})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 14); ctx.stroke();
  }
  ctx.restore();
}

// flippers: the photo's red flippers (2x sprites) rotated around the physics pivot
const FLIP_ART = { flipL: { x0: 210, y0: 1160, px: 230, py: 1181 }, flipR: { x0: 390, y0: 1160, px: 490, py: 1181 } };
const FLIP_ART_LEN = 100;
function badge(ctx, x, y, s) {
  ctx.save(); ctx.fillStyle = 'rgba(20,6,20,0.85)'; ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x - 26, y - 15, 52, 26, 13) : ctx.rect(x - 26, y - 15, 52, 26); ctx.fill();
  ctx.strokeStyle = 'rgba(255,90,140,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffd0e0'; ctx.font = '700 16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
  ctx.restore();
}
function ring(ctx, x, y, r, rgb, a) {
  ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, 7); ctx.stroke();
}
// the shadow under a flipper: its picture in black, made once (a canvas filter in every frame is slow, and Safari ignores it)
const shadows = new WeakMap();
function silhouette(img) {
  let c = shadows.get(img);
  if (!c) {
    c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    shadows.set(img, c);
  }
  return c;
}
function drawFlippers(ctx, g) {
  for (const f of g.flippers) {
    const img = g.assets[f.id], art = FLIP_ART[f.id];
    const rot = (f.angle - f.rest) * (f.side === 'L' ? 1 : -1);
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(rot);
    if (img) {
      const k = f.len / FLIP_ART_LEN; ctx.scale(k, k);
      const w = img.width / 2, h = img.height / 2, ox = art.x0 - art.px, oy = art.y0 - art.py;
      ctx.globalAlpha = 0.45; ctx.drawImage(silhouette(img), ox + 3, oy + 6, w, h); ctx.globalAlpha = 1;
      ctx.drawImage(img, ox, oy, w, h);
      if (f.hitGlow > 0) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f.hitGlow * (f.hitGlowK || 0.5);
        ctx.drawImage(img, ox, oy, w, h);
        ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      }
    } else { ctx.fillStyle = '#e33'; ctx.fillRect(0, -7, f.len * (f.side === 'L' ? 1 : -1), 14); }
    ctx.restore();
  }
}

function drawHudFrame(c, w, h, assets) {
  if (assets.hud) c.drawImage(assets.hud, 0, 0, w, h);
  else { c.fillStyle = '#0c0a1c'; c.fillRect(0, 0, w, h); }
}

// ---------------------------------------------------------------------------
// ANNOUNCER: a female "city computer" voice (tables/neon-skyline/voice/<key>.mp3, Piper TTS)
// voiceFor(message lines) picks the line; ordinary ramp shots and "... OVER" messages stay silent.
const VOICE_KEYS = ['welcome', 'game-over', 'ball-saved', 'danger', 'tilt', 'skill-shot', 'lock-lit', 'ball-locked', 'multiball',
  'jackpot', 'super-lit', 'super-jackpot', 'overdrive', 'overdrive-jackpot', 'neon-combo', 'chase', 'hacked',
  'barrier-lit', 'barrier', 'combo-2', 'combo-3', 'combo-4', 'neon-rush', 'cash-out', 'car-caught', 'escaped', 'takeover', 'takeover-complete',
  'neon-signs', 'kickback', 'reboot', 'multiplier', 'vault-rush', 'chain-reaction', 'night-ride'];
const VOICE_BY_TITLE = {
  'BALL SAVED': 'ball-saved', DANGER: 'danger', TILT: 'tilt', 'SKILL SHOT': 'skill-shot', 'ACCESS GRANTED': 'lock-lit',
  BLACKOUT: 'multiball', JACKPOT: 'jackpot', 'SUPER JACKPOT': 'super-jackpot', MEGACITY: 'overdrive',
  'OVERDRIVE JACKPOT': 'overdrive-jackpot', 'CHASE!': 'chase', 'CASH OUT': 'cash-out', 'CAR CAUGHT': 'car-caught',
  'CAR ESCAPED': 'escaped', 'NEON BARRIER': 'barrier-lit', BARRIER: 'barrier', 'NEON RUSH': 'neon-rush', 'TAKEOVER COMPLETE': 'takeover-complete', 'NEON SIGNS ON': 'neon-signs',
  KICKBACK: 'kickback', REBOOT: 'reboot', 'VAULT RUSH': 'vault-rush', 'CHAIN REACTION': 'chain-reaction', 'NIGHT RIDE': 'night-ride',
};
function voiceFor(lines) {
  const [a = '', b = ''] = lines || [];
  if (b === 'OVER' || a === 'TOTAL BONUS') return null;
  if (a === 'TILT' && b === 'NO BONUS') return null;
  if (a === 'SUPER JACKPOT' && b === 'LIT AT THE VAULT') return 'super-lit';
  if (a === 'CONSOLE HACKED') return b === 'LOCK IS LIT' ? 'lock-lit' : 'hacked';
  if (a === 'DATA VAULT' && b.endsWith('LOCKED')) return 'ball-locked';
  if (a === 'SKYLINE' && b === 'TAKEOVER') return 'takeover';
  if (a.startsWith('NEON COMBO x')) { const n = +a.slice(12); return n >= 2 && n <= 4 ? 'combo-' + n : 'neon-combo'; }
  if (b.startsWith('MULTIPLIER')) return 'multiplier';
  return VOICE_BY_TITLE[a] || null;
}

export default {
  id: 'neon-skyline',
  name: 'Neon Skyline',
  subtitle: 'Cyberpunk City Night',
  brand: { line1: 'NEON', line2: 'SKYLINE', tag: 'CYBERPUNK CITY NIGHT · PINBALL' },
  width: W, height: H,
  view: { y0: 0, y1: H },
  bounds: { x0: 24, x1: LANE_X1 + 4, y0: 0, y1: H },
  ballsPerGame: 3,
  drainY: 1272,
  physics: { gravity: 1750, ballRadius: 16, substepHz: 720, maxSpeed: 4600, drag: 0.05 },
  plunger: { x0: LANE_X0, x1: LANE_X1, restY: 1252, maxPull: 34, minSpeed: 1900, maxSpeed: 3500, autoFull: true },
  theme: { led: '#ff6ae0', accent: '#5ff6ff', bg: '#05040c', ballTint: '#ffb0f0' },
  assets: {
    playfield: ASSET('playfield.jpg'), hud: ASSET('hud-frame.jpg'),
    flipL: ASSET('flipL.png'), flipR: ASSET('flipR.png'),
  },
  voice: Object.fromEntries(VOICE_KEYS.map((k) => [k, ASSET('voice/' + k + '.mp3')])),
  voiceFor,
  hud: {
    multLabel: (m) => 'MULTIPLIER ' + m + 'X',
    multName: 'CITY MULTIPLIER',
    ballText: (n) => 'BALL ' + n,
    drawFrame: drawHudFrame,
    frame: { w: 704, h: 180, display: [36, 30, 668, 160] },
  },
  help: [
    'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
    'כפתור LAUNCH בפינה הימנית התחתונה: לחיצה אחת משגרת בעוצמה מלאה',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
    'החצים המוארים על השולחן מראים לאן לכוון עכשיו',
  ],
  rulesSheet: [
    ['Skill Shot', 'בתחילת כל כדור אור ורוד דולק על אחד ממסלולי N-E-O בראש השולחן. ברגע השיגור מופיע סמן טורקיז על המסלול שהכדור ינחת בו. יש בערך שנייה: הזיזו את האור הוורוד אל הסמן עם הפליפרים (שמאלי = שמאלה, ימני = ימינה, והאור עובר מצד לצד). אם הם על אותו מסלול כשהכדור נוחת = SKILL SHOT ‏(500,000).'],
    ['HACK / Data Vault / Blackout Multiball', 'הפילו את 4 המטרות הצהובות (HACK) מתחת לבאמפר הוורוד: זה פותח נעילה ב-DATA VAULT, הכיס החשוך בראש המסלול הימני (הנעילה הראשונה כבר דולקת; גם רמפת Hyperloop או שתי פגיעות בכיס מדליקות אותה). כדור לכיס כשהנעילה דולקת = נעילה (500,000). הנעילה השלישית מפעילה BLACKOUT MULTIBALL עם 3 כדורים.'],
    ['Jackpot', 'בזמן Multiball כל כדור ל-Data Vault = JACKPOT ‏(1,500,000+). כל רמפה במולטיבול מוסיפה 250,000. HACK במולטיבול מדליק SUPER JACKPOT (כפול) בכיס.'],
    ['Skyway / Hyperloop', 'הרמפה הוורודה (Skyway, משמאל) והרמפה השקופה (Hyperloop, מימין). כל אחת מסתובבת למעלה ומחזירה את הכדור במסילת תיל ל-inlane באותו צד. 100,000 לרמפה.'],
    ['Neon Combo', 'Skyway ← → Hyperloop ברצף, כל אחת בתוך 9 שניות מהקודמת. על החץ של הרמפה הבאה יש טבעת ורודה שמתרוקנת: זה הזמן שנשאר. כל מדרגה שווה יותר (x2 = 250,000, x3 = 500,000...), והקריינית סופרת. מ-x5 ומעלה = NEON RUSH: עוד 1,000,000 על כל רמפה. אחרי כל רמפה שתי הכניסות נחות 3 שניות (פס כתום), במולטיבול ובמרדף הן תמיד פתוחות.'],
    ['Underpass', 'המעבר משמאל לרמפה הוורודה: הכדור עולה בצד שמאל, עובר מאחורי העיר ונופל על מסלולי N-E-O ומשם לבאמפרים.'],
    ['Hover Car / Chase', '3 פגיעות במכונית המעופפת שבמרכז מתחילות CHASE: המכונית בורחת דרך 3 יריות בסדר אקראי (Skyway, Underpass, Hyperloop). רק היריה הבאה דולקת בכתום (CHASE 1/3). יש 10 שניות לכל יריה (הקטעים החומים בגלגל). כל פגיעה מוסיפה לקופה (BANK): 500,000, אחר כך 1,000,000 ו-1,500,000. שלוש מתוך שלוש = CAR CAUGHT: הקופה כפול 2. אפשר לעצור מוקדם: כדור ל-Data Vault = CASH OUT של הקופה. אם הזמן נגמר, המכונית בורחת והקופה הולכת לאיבוד.'],
    ['Neon Barrier', 'כל 6 שלטי הניאון או CAR CAUGHT מדליקים NEON BARRIER: עמוד ניאון טורקיז בין הפליפרים. כדור שנופל באמצע נתקל בו וקופץ חזרה למשחק. הצלה אחת, ואז העמוד יורד עד שמדליקים אותו שוב.'],
    ['N-E-O / Neon Signs', 'שלושת המסלולים העליונים (N-E-O) = ‏+1X למכפיל. ששת השלטים האדומים בצדדים = ‏+1X ומדליקים מחדש Kickback ו-Reboot.'],
    ['City Grid / Overdrive', 'בגלגל במרכז 8 קטעים צבעוניים, אחד לכל אזור בעיר: Skyway, Hyperloop, Underpass, N-E-O, HACK, Hover Car (Chase), Neon Signs ונעילה ב-Vault. כשכל ה-8 דולקים מתחיל MEGACITY OVERDRIVE: 4 כדורים, ג׳קפוט מ-2,000,000 ו-Super Jackpot דולק.'],
    ['Skyline Takeover', 'שלב הסיום: מי שמשיג במשחק אחד גם BLACKOUT MULTIBALL וגם MEGACITY OVERDRIVE מקבל, כשהמולטיבול השני נגמר, 45 שניות של SKYLINE TAKEOVER. כל היריות דולקות בלבן (Skyway, Hyperloop, Underpass, Data Vault והמכונית), וכל יריה שווה מיליון יותר מהקודמת: 1M, 2M, 3M... (בלי המכפיל). הזמן מופיע על הגלגל.'],
    ['קומבו מיוחדים', 'VAULT RUSH: יציאה מה-Vault וישר לרמפה בתוך 6 שניות (300,000). CHAIN REACTION: אותו כדור פוגע בשלושת הבאמפרים בתוך 3 שניות (75,000). NIGHT RIDE: Skyway, Hyperloop וה-Vault בתוך 12 שניות (1,000,000).'],
    ['Multiplier', 'המכפיל עולה עד 5X: N-E-O, Neon Signs וכל 6 רמפות. הקטעים החומים בגלגל מראים אותו. בונוס Night Shift בסוף הכדור מוכפל בו; ג׳קפוטים לא מוכפלים.'],
    ['Reactor Spin', 'כל רמפה (Skyway / Hyperloop) מדליקה את מרכז הגלגל. כדור שעובר עליו מסובב את הגלגל: 250K, 500K, 1M, נעילה, Kickback, מכפיל, אזור בעיר או Barrier.'],
    ['Kickback / Reboot', 'Kickback מחזיר כדור מה-outlane השמאלי כשהנורית דולקת (בתחילת כל כדור). REBOOT מחזיר כדור מה-outlane הימני אחרי NEON SIGNS.'],
    ['Ball Save', 'ב-20 השניות הראשונות של כל כדור (ו-15 בתחילת Multiball) כדור שנופל חוזר. הנורית SAVE מימין מראה את הזמן.'],
    ['Nudge / Tilt', 'החלקה כלפי מעלה מנערת את השולחן. מד ה-TILT בתצוגה מתמלא; במלא – TILT: הפליפרים כבים ואין בונוס.'],
  ],
  explainFor(el) {
    const id = el.id || '';
    if (SIGNS[id]) return { key: 'sign', title: 'שלט ניאון', text: 'פגעו בכל 6 השלטים: +1X, ומדליק מחדש Kickback ו-Reboot' };
    if (DROPS[id]) return { key: 'hack', title: 'HACK', text: 'הפילו את 4 המטרות: נעילה נפתחת ב-Data Vault' };
    if (TOP_LANES[id]) return { key: 'neo', title: 'N-E-O', text: 'כל 3 המסלולים = +1X למכפיל' };
    if (BUMPERS[id]) return { key: 'reactor', title: 'כור', text: 'באמפר: שלושתם ברצף = Chain Reaction' };
    const M = {
      vault: ['Data Vault', 'כשהנעילה דולקת: נעילת כדור. נעילה שלישית = Blackout Multiball'],
      hovercar: ['המכונית המעופפת', 'הכדור עובר מתחתיה. 3 מעברים = CHASE: עקבו אחרי המכונית דרך 3 יריות'],
      hub: ['Reactor Spin', 'רמפה מדליקה את מרכז הגלגל. כדור שעובר עליו מסובב את הגלגל לפרס'],
      skyway: ['Skyway', 'הרמפה הוורודה: 100,000. אחריה Hyperloop תוך 9 שניות = קומבו'],
      hyperloop: ['Hyperloop', 'הרמפה השקופה: 100,000 ומדליקה נעילה. אחריה Skyway תוך 9 שניות = קומבו'],
      underpass: ['Underpass', 'מעבר מאחורי העיר אל מסלולי N-E-O'],
      kickL: ['Kickback', 'כשהנורית דולקת, הכדור חוזר מה-outlane השמאלי'],
      kickR: ['Reboot', 'כשהנורית דולקת, הכדור חוזר מה-outlane הימני'],
      slingL: ['סלינגשוט', 'הודף את הכדור'], slingR: ['סלינגשוט', 'הודף את הכדור'],
    };
    const k = id === 'slingR' ? 'slingL' : id;
    return M[k] ? { key: k, title: M[k][0], text: M[k][1] } : null;
  },
  practice: {
    serve: { L: { x: 116, y: 960, vy: 60 }, R: { x: 590, y: 960, vy: 60 } },
    targets: [
      { id: 'skyway', name: 'Skyway', flipper: 'R', event: 'ramp:skyway', hint: 'פליפר ימני' },
      { id: 'hyperloop', name: 'Hyperloop', flipper: 'L', event: 'ramp:hyperloop', hint: 'פליפר שמאלי' },
      { id: 'vault', name: 'Data Vault', flipper: 'L', event: 'hole:vault', hint: 'פליפר שמאלי' },
      { id: 'underpass', name: 'Underpass', flipper: 'R', event: 'ramp:underpass', hint: 'פליפר ימני' },
      { id: 'car', name: 'Hover Car', flipper: 'L', event: 'roll:hovercar', hint: 'פליפר שמאלי' },
    ],
  },
  missions: [
    { id: 'sky3', text: '{n} Skyway בכדור אחד', event: 'ramp:skyway', count: 3, scope: 'ball' },
    { id: 'hyp2', text: '{n} Hyperloop בכדור אחד', event: 'ramp:hyperloop', count: 2, scope: 'ball' },
    { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
    { id: 'combo', text: 'Neon Combo', event: 'combo' },
    { id: 'hack', text: 'להפיל את כל מטרות HACK', event: 'hack' },
    { id: 'lock', text: 'לנעול כדור ב-Data Vault', event: 'lock' },
    { id: 'mb', text: 'להפעיל Blackout Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
    { id: 'chase', text: 'לנצח ב-Chase', event: 'chaseWon' },
    { id: 'signs', text: 'להדליק את כל שלטי הניאון', event: 'signs' },
    { id: 'kick', text: 'להינצל ב-Kickback או Reboot', event: 'kickback' },
    { id: 'chain', text: 'Chain Reaction', event: 'chain' },
    { id: 'od', text: 'להפעיל Megacity Overdrive', event: 'overdrive' },
    { id: 's5', text: '{s} נקודות במשחק', score: 5_000_000 },
    { id: 's20', text: '{s} נקודות במשחק', score: 20_000_000 },
  ],
  daily: [
    { id: 'sky', text: '{n} Skyway במשחק אחד', event: 'ramp:skyway', count: 5 },
    { id: 'hyp', text: '{n} Hyperloop במשחק אחד', event: 'ramp:hyperloop', count: 4 },
    { id: 'combo', text: '{n} Neon Combos במשחק אחד', event: 'combo', count: 2 },
    { id: 'mb', text: 'להפעיל Blackout Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
    { id: 'hack', text: '{n} פעמים HACK במשחק אחד', event: 'hack', count: 2 },
    { id: 'chase', text: 'לנצח ב-Chase', event: 'chaseWon' },
    { id: 'signs', text: 'להדליק את כל שלטי הניאון', event: 'signs' },
    { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
    { id: 'rush', text: '{n} Vault Rush במשחק אחד', event: 'vaultRush', count: 2 },
    { id: 's3', text: '{s} נקודות במשחק אחד', score: 3_000_000 },
    { id: 's8', text: '{s} נקודות במשחק אחד', score: 8_000_000 },
  ],
  build,
  rules,
  art: { drawStatic, drawDynamic, drawFlippers },
};
