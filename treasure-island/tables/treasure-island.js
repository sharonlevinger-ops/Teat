// ============================================================================
//  TREASURE ISLAND — pirate table
//  The playfield art IS the owner's reference picture, straightened to a
//  720 x 1220 rectangle (tools/art/make_art.py). Every collider below sits in
//  that image's coordinates, so the physics lines up with the picture.
// ============================================================================

import { glow } from '../engine/artkit.js';
import { FEEL } from '../engine/config.js';
import { store } from '../engine/store.js';

const W = 720, H = 1220;
const CX = 332;                              // centre between the flippers (compass rose)
const ASSET = (f) => new URL('./treasure-island/' + f, import.meta.url).href;
const fmt = (n) => n.toLocaleString('en-US');

// ---------------------------------------------------------------------------
//  Tunable numbers (values marked NS come from Neon Skyline)
// ---------------------------------------------------------------------------
const T = {
  maxMult: 5,                 // NS
  ramp: 100_000,              // NS
  lane: 50_000,               // NS (Underpass)
  comboWindow: 9,             // NS, seconds
  comboStep: 250_000,         // NS, x step
  comboRush: 5, comboRushPts: 1_000_000,   // NS
  jackpot: 1_500_000, jackpotMax: 4_000_000, jackpotStep: 500_000, jackpotAdd: 250_000,   // NS
  lockPts: 500_000, locks: 3, // NS
  railRest: 3,                // NS: both skull ramps rest after a ramp (single ball)
  skill: 500_000,             // NS
  ballSave: 20, mbSave: 15,   // NS, seconds
  // PLUNDER (new)
  loot: { pot: 5000, potTired: 1000, ramp: 100_000, lane: 50_000, target: 10_000, bank: 100_000, coin: 10_000, chest: 20_000 },
  lootMax: 1_000_000,
  tiers: [[500_000, 3], [250_000, 2], [0, 1]],   // hold size -> deposit multiplier
  // BURIED TREASURE (new)
  buryShare: 0.5, buryMax: 500_000, buryMin: 20_000,
  potKick: 950,               // speed a pot throws the ball at
  potSteer: 1,                // 0..1: how far a throw aimed between the flippers is turned toward the nearer one
  // treasure map (new)
  mapPots: 20, mapPts: 2_000_000,
  // TREASURE HUNT: the finished map opens it (docs/spec-treasure-island-mode.md)
  hunt: {
    secs: 45, digs: [1_000_000, 1_500_000, 2_000_000, 2_500_000], grand: 8_000_000,
    intro: 1.5, afterMb: 1, saveAfter: 5, warn: 10, summary: 2.5,   // seconds
    dark: 0.45, size: 60, blink: 2, blinkWarn: 4,                   // how dark the table gets, X size, blinks per second
  },
};

// ---------------------------------------------------------------------------
//  Geometry (table coordinates)
// ---------------------------------------------------------------------------
const LANE_X0 = 648, LANE_X1 = 684;
const FLIP_Y = 1034, FLIP_X = { L: 216.4, R: 446.9 }, FLIP_REST = 0.562;
// two pots of gold, one on each side of the boarding targets: the middle stays open for a straight shot at the ship
const POTS = { potL: [276, 516, 24], potR: [424, 512, 24] };
const POT_GLOW = { potL: [276, 492], potR: [424, 488] };   // the coins on top, for light effects
// five skull targets on the ship's side
const BOARD = { b1: [307, 443], b2: [335, 450], b3: [363, 457], b4: [391, 464], b5: [418, 471] };
const BOARD_ART = { b1: [307, 430], b2: [333, 437], b3: [361, 444], b4: [389, 451], b5: [419, 455] };
const BOARD_DIR = [0.97, 0.244];
const BOARD_BACK = [[294, 436], [432, 470], [440, 436], [298, 404]];
const XCARDS = [[301, 461], [330, 467], [358, 474], [386, 481]];
// gold coin targets on both side rails
const COINS = {
  cL1: [[127, 628], [121, 656]], cL2: [[119, 662], [110, 692]], cL3: [[107, 698], [97, 730]],
  cR1: [[566, 648], [572, 678]], cR2: [[573, 684], [580, 712]], cR3: [[581, 718], [588, 744]],
};
const COIN_ART = { cL1: [119, 642], cL2: [108, 678], cL3: [101, 708], cR1: [575, 656], cR2: [579, 694], cR3: [584, 730] };
const CHEST = [434, 748];
// the 8 lamps of the treasure map, clockwise from the left, and what lights each one
const MAP = [
  { id: 'skullL', x: 265, y: 832, name: 'LEFT SKULL', he: 'רמפת הגולגולת השמאלית' },
  { id: 'laneL', x: 296, y: 799, name: 'LEFT PASSAGE', he: 'המעבר השמאלי' },
  { id: 'boarding', x: 337, y: 788, name: 'BOARDING', he: 'כל 5 מטרות הספינה' },
  { id: 'laneR', x: 377, y: 799, name: 'RIGHT PASSAGE', he: 'המעבר הימני' },
  { id: 'skullR', x: 407, y: 832, name: 'RIGHT SKULL', he: 'רמפת הגולגולת הימנית' },
  { id: 'deposit', x: 395, y: 877, name: 'BIG DEPOSIT', he: 'הפקדה במכפיל x2 ומעלה' },
  { id: 'pots', x: 336, y: 928, name: 'POTS OF GOLD', he: T.mapPots + ' פגיעות בסירי הזהב' },
  { id: 'coins', x: 280, y: 877, name: 'GOLD COINS', he: 'כל 6 מטבעות הזהב בצדדים' },
];

// ---- ride routes, traced on the picture's ramps and wires ----
// LEFT SKULL: up the wooden ramp into the skull's mouth, out on the brass wires, down to the left inlane
const SKULL_L = [[178, 506], [160, 455], [144, 400], [130, 350], [122, 300], [121, 258], [128, 218], [138, 190],
  [160, 208], [184, 240], [190, 272], [172, 300], [136, 322], [96, 346], [62, 382], [44, 430], [40, 500], [40, 580], [42, 660], [56, 706],
  [84, 746], [104, 784], [112, 818], [113, 838]];
// RIGHT SKULL: up the wooden ramp, through the mouth, round the steel curve, brass wires to the right inlane
const SKULL_R = [[518, 562], [534, 515], [552, 465], [572, 410], [590, 350], [600, 300], [594, 256], [577, 220], [566, 188],
  [530, 172], [486, 176], [450, 196], [432, 232], [434, 276], [454, 312], [488, 340], [530, 362], [584, 396], [634, 436], [662, 480], [670, 540], [666, 610],
  [640, 660], [600, 704], [566, 752], [552, 796], [549, 838]];
// PASSAGES: the two water channels. The ball goes up one, vanishes behind the skulls and comes out of the other
const LANE_L = [[110, 520], [96, 470], [82, 420], [72, 370], [70, 320], [80, 280], [100, 250], [130, 150], [240, 70], [360, 60], [480, 70], [590, 120], [632, 232],
  [652, 290], [662, 345], [656, 400], [640, 450], [620, 500], [600, 540], [588, 572]];
const LANE_R = LANE_L.slice().reverse();
// LAUNCH: out of the shooter lane, up the right channel into the green cave
const LAUNCH = [[666, 760], [658, 700], [646, 640], [640, 580], [640, 520], [646, 460], [658, 400], [664, 345], [652, 290], [632, 232], [590, 120], [470, 100]];
const CAVE = { x: 468, y: 104 };
// the skill shot: the cave spits the ball out of one of three exits
const EXITS = {
  L: { x: 112, y: 536, vx: 70, vy: 330, mx: 118, my: 540 },
  M: { x: 463, y: 498, vx: -40, vy: 240, mx: 463, my: 498 },
  R: { x: 583, y: 592, vx: -170, vy: 330, mx: 585, my: 588 },
};
const EXIT_IDS = ['L', 'M', 'R'];
const JAW = { x: 134, y: 200 };              // the left skull's mouth
const JAW_I = 7;                              // its point on SKULL_L

// distance along a polyline up to point i, as a fraction of the whole
function frac(pts, i) {
  let a = 0, all = 0;
  for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); all += d; if (k <= i) a += d; }
  return a / all;
}

function build(b) {
  const N = { style: 'none', e: 0.3 };
  // ---- shooter lane ----
  b.wall([[LANE_X0, 1120], [LANE_X0, 690]], N);
  b.wall([[LANE_X1, 1120], [LANE_X1, 690]], N);
  b.wall([[LANE_X0, 690], [LANE_X1, 690]], N);
  b.wall([[LANE_X0, 1120], [LANE_X1, 1120]], N);

  // ---- side rails, outer walls and the brass apron ----
  b.wall([[84, 545], [116, 566], [130, 600], [128, 628]], N);
  b.wall([[97, 730], [92, 752], [70, 788], [42, 808], [42, 986], [215, 1108], [215, 1130]], N);
  b.wall([[612, 588], [602, 606], [574, 634], [566, 648]], N);
  b.wall([[588, 744], [596, 766], [606, 790], [621, 808], [621, 986], [448, 1108], [448, 1130]], N);
  for (const [id, [p, q]] of Object.entries(COINS)) b.target(id, p[0], p[1], q[0], q[1]);
  for (const [p, q] of [['cL1', 'cL2'], ['cL2', 'cL3'], ['cR1', 'cR2'], ['cR2', 'cR3']]) b.wall([COINS[p][1], COINS[q][0]], N);

  // ---- inlane / outlane separators, guides onto the flippers ----
  const s = Math.sin(FLIP_REST), c = Math.cos(FLIP_REST);
  b.wall([[84, 856], [84, 936], [FLIP_X.L + s * 13, FLIP_Y - c * 13]], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.wall([[573, 856], [575, 936], [FLIP_X.R - s * 13, FLIP_Y - c * 13]], { style: 'none', e: 0.2, f: 0.005, metal: true });
  b.post('postL', 84, 854, 5); b.post('postR', 573, 854, 5);

  const fl = { len: 101, r0: 13, r1: 8.5, rest: FLIP_REST, up: -0.46, upSpeed: 27, downSpeed: 19, e: 0.4, aim: [0.9, 1.95] };
  b.flipper('flipL', Object.assign({ x: FLIP_X.L, y: FLIP_Y, side: 'L' }, fl));
  b.flipper('flipR', Object.assign({ x: FLIP_X.R, y: FLIP_Y, side: 'R' }, fl));
  b.sling('slingL', [158, 818], [206, 938], [140, 916], 500);
  b.sling('slingR', [505, 818], [457, 938], [523, 916], 500);

  // ---- mouths ----
  // left passage | post | left skull ramp
  b.wall([[84, 545], [74, 502], [122, 486], [138, 500], [150, 512], [136, 470], [200, 450], [212, 490]], N);
  b.post(null, 141, 508, 6, { e: 0.35 }); b.post(null, 212, 490, 6, { e: 0.35 });
  // under the ship, left and right of the boarding targets
  b.wall([[212, 490], [222, 446], [294, 436]], { style: 'none', e: 0.35 });
  b.wall([[432, 470], [440, 462], [486, 474], [487, 542]], { style: 'none', e: 0.35 });
  // right skull ramp | post | right passage
  b.wall([[487, 542], [502, 502], [566, 526], [549, 570], [556, 571], [576, 530], [626, 552], [612, 588]], N);
  b.post(null, 487, 542, 6, { e: 0.35 }); b.post(null, 552, 573, 4, { e: 0.35 });

  // ---- targets and toys ----
  for (const [id, [x, y, r]] of Object.entries(POTS)) b.bumper(id, x, y, r, T.potKick);
  for (const [id, [x, y]] of Object.entries(BOARD)) b.drop(id, x - BOARD_DIR[0] * 12.5, y - BOARD_DIR[1] * 12.5, x + BOARD_DIR[0] * 12.5, y + BOARD_DIR[1] * 12.5);
  b.block('hull', BOARD_BACK, { e: 0.35 });
  b.rollover('chest', CHEST[0], CHEST[1], 22);

  // ---- rides ----
  const ramp = (id, o) => {
    const r = b.ramp(id, Object.assign({ entryCone: 0.42, exitSpeed: 300 }, o));
    if (o.tunnel) r.tunnel = o.tunnel.map((i) => frac(o.path, i) * r.path.length);   // the ball is out of sight between these two points
    return r;
  };
  const assist = { range: 200, cone: 0.3, rate: 2.3 }, lassist = { range: 170, cone: 0.26, rate: 2.0 };
  ramp('skullL', { lip: { x: 178, y: 506, axis: [-0.32, -0.95], width: 62 }, assist, path: SKULL_L, climb: 0.25, minSpeed: 900, speed: 2100 });
  ramp('skullR', { lip: { x: 518, y: 562, axis: [0.34, -0.94], width: 62 }, assist, path: SKULL_R, climb: 0.25, minSpeed: 900, speed: 2100 });
  ramp('laneL', { lip: { x: 110, y: 520, axis: [-0.36, -0.93], width: 50 }, assist: lassist, path: LANE_L, tunnel: [5, 13], climb: 0.3, height: 0.2, minSpeed: 820, speed: 2300, exitSpeed: 420 });
  // drops straight down, so the ball comes to the left flipper (any other way out falls between the flippers)
  ramp('laneR', { lip: { x: 584, y: 576, axis: [0.5, -0.866], width: 60 }, entryCone: 0.7, assist: { range: 240, cone: 0.3, rate: 3 }, path: LANE_R, tunnel: [6, 14], climb: 0.3, height: 0.2, minSpeed: 820, speed: 2300, exitSpeed: 250, exitDir: [0, 1] });
  ramp('launch', { entryCone: 0, lip: { x: 666, y: 760, axis: [0, -1], width: 36 }, path: LAUNCH, tunnel: [8, 99], climb: 0.5, height: 0.2, minSpeed: 700, speed: 2200, exitSpeed: 10, silent: true });

  // ---- lane roll-overs, cannons (kickbacks) and drains ----
  b.rollover('outL', 65, 852, 14); b.rollover('inL', 113, 890, 14);
  b.rollover('outR', 599, 852, 14); b.rollover('inR', 549, 890, 14);
  b.rollover('kickL', 65, 950, 17); b.rollover('kickR', 598, 950, 17);
  // an outlane ball rolls down the apron and drops out of play just before the flipper
  b.hole('drainL', { x0: 150, x1: 216, y0: 1040, y1: 1125, open: true });
  b.hole('drainR', { x0: 448, x1: 514, y0: 1040, y1: 1125, open: true });
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------
const BOARD_IDS = Object.keys(BOARD), COIN_IDS = Object.keys(COINS);
const GOLD = '#ffd23c', GREEN = '#7dffb0', BONE = '#fff1c8', RED = '#ff7a5a';
const freshStats = () => ({ ramps: 0, lanes: 0, coins: 0, boards: 0, pots: 0 });
const BURY_KEY = 'pb-buried-treasure-island';
function readBuried() {
  try {
    const o = JSON.parse(store.get(BURY_KEY) || 'null');
    return o && Number.isFinite(o.v) && o.v > 0 && MAP.some((m) => m.id === o.spot) ? { v: Math.min(T.buryMax, Math.round(o.v)), spot: o.spot } : null;
  } catch { return null; }
}

const rules = {
  ballSaveSecs: T.ballSave,
  tiltPerNudge: 34,                            // NS

  init(g) {
    g.vars = {
      cannonL: true, cannonR: true, lockLit: true, locks: 0, charge: 0,
      multiball: false, jackpot: T.jackpot, superLit: false,
      combo: { last: null, t: -99, n: 0 }, comboLit: null, rampCount: 0, railRest: -99,
      hold: 0, holdFull: false, sunk: 0, buried: readBuried(), dugBall: 0,
      map: {}, mapsDone: 0, potCount: 0, lanePair: {},
      skill: null, stats: freshStats(),
    };
  },

  ballStart(g) {
    const v = g.vars;
    g.mult = 1;
    v.stats = freshStats(); v.combo = { last: null, t: -99, n: 0 }; v.comboLit = null; v.rampCount = 0; v.railRest = -99;
    if (v.hunt && v.hunt.phase !== 'wait') v.hunt = null;
    v.map0 = { ...v.map };                     // a resumed ball starts again from this map
    v.cannonL = true; v.hold = 0; v.holdFull = false; v.sunk = 0; v.lanePair = {};
    v.skill = { cursor: EXIT_IDS[Math.floor(Math.random() * 3)], target: null, until: Infinity };
    if (g.ballNo === 1 && v.buried && !g.practice) {
      const m = MAP.find((q) => q.id === v.buried.spot);
      g.after(2, () => { if (v.buried) g.message(['TREASURE BURIED AT', m.name], 2.6, { prio: 2, color: GOLD }); });   // a resumed game may have dug it up already
    }
  },

  launch(g) {
    const v = g.vars;
    if (v.skill && !v.skill.target) {
      const others = EXIT_IDS.filter((id) => id !== v.skill.cursor);
      v.skill.target = others[Math.floor(Math.random() * others.length)];
      v.skill.until = g.time + 4;
      g.sfx.play('ready', 0.6);
      g.message(['SKILL SHOT', 'MOVE THE RED LIGHT'], 1.3, { prio: 3, color: GREEN });
    }
  },

  update(g, dt = 0) {
    const v = g.vars;
    if (v.hunt) huntUpdate(g, dt);
    // a cannon shot clears the rail and drops into the inlane next to it, which rolls it onto the flipper
    // (a hard shot across the table came back between the flippers)
    for (const b of g.balls) {
      const k = b.kickTurn; if (!k) continue;
      if (b.vy > 0 || b.ride) { b.kickTurn = null; continue; }
      if (b.y < k.y) {
        b.y = k.y; b.px = b.x; b.py = b.y; b.vx = k.dx * 130; b.vy = -160; b.kickTurn = null;
        g.sparks(b.x, b.y, GOLD, 14); g.sfx.play('save'); g.haptic('light');
      }
    }
    // the left skull bites: a ball riding through its mouth is held for a lock or a jackpot
    for (const b of g.balls) {
      const rd = b.ride;
      if (!rd || rd.back || rd.ramp.id !== 'skullL' || rd.bit || g.tilted) continue;
      if (rd.s >= frac(SKULL_L, JAW_I) * rd.ramp.path.length) { rd.bit = true; skullBite(g, b); }
    }
    const inL = !!g.input?.left, inR = !!g.input?.right;
    if (g.state === 'play' && !g.tilted && v.skill) { if (inL && !v.pressL) moveCursor(g, -1); if (inR && !v.pressR) moveCursor(g, 1); }
    v.pressL = inL; v.pressR = inR;
    if (v.comboLit && g.time - v.combo.t > T.comboWindow) v.comboLit = null;
    if (v.skill && g.time > v.skill.until) v.skill = null;
    const closed = railsResting(g);
    let reopened = false;
    for (const r of g.builder.ramps) {
      if (r.id !== 'skullL' && r.id !== 'skullR') continue;
      if (r.enabled === false && !closed) { r.flash = 1; reopened = true; }
      r.enabled = !closed;
    }
    if (reopened && FEEL.railOpen.on && g.state === 'play') g.sfx.play('railOpen', FEEL.railOpen.volume);
    if (v.dropReset && g.time > v.dropReset) {
      if (!g.balls.some((b) => b.x > 275 && b.x < 455 && b.y > 404 && b.y < 494)) { v.dropReset = null; resetBoard(g); }
    }
  },

  hit(g, el, ball) {
    const v = g.vars, S = v.stats;
    switch (el.kind) {
      case 'bumper': {
        v.popT = (v.popT || []).filter((t) => g.time - t < 3); v.popT.push(g.time);
        const n = v.popT.length, tired = n > 6;   // a long rattle between the pots pays less and is pushed down and out
        if (!g.tilted) {
          S.pots++; g.addScore(tired ? 500 : 3000); addLoot(g, tired ? T.loot.potTired : T.loot.pot);
          coins(g, ...POT_GLOW[el.id], 5);
          if (++v.potCount >= T.mapPots) { v.potCount = 0; lightMap(g, 'pots', ball); }
        }
        const sp = Math.hypot(ball.vx, ball.vy) || 1, bias = tired ? 0.85 : n > 3 ? 0.6 : 0.35, k = tired ? 0.6 : n > 3 ? 0.8 : 1;
        let dx = ball.vx / sp, dy = ball.vy / sp;
        if (dy < 0) dy *= 1 - bias;
        dy += bias;
        // a throw that would fall straight between the flippers is turned toward the nearer one
        if (T.potSteer && dy > 0) {
          const fall = 1050 - ball.y, x = ball.x + dx / dy * fall, off = x - CX;
          if (Math.abs(off) < 60) dx += ((off < 0 ? -60 : 60) - off) / fall * dy * T.potSteer;
        }
        const m = Math.hypot(dx, dy) || 1;
        ball.vx = dx / m * sp * k; ball.vy = dy / m * sp * k;
        break;
      }
      case 'sling': g.addScore(1010); break;
      case 'target': if (COINS[el.id] && !g.tilted) coinHit(g, el, ball); break;
      case 'drop': if (BOARD[el.id]) boardHit(g, el, ball); break;
      case 'block':
        // a ball through an open gun port knocks down the nearest target that still stands
        if (el.id === 'hull' && !g.tilted && ball.y > 444) {
          const up = BOARD_IDS.filter((id) => !g.el[id].down).sort((a, b) => Math.abs(BOARD[a][0] - ball.x) - Math.abs(BOARD[b][0] - ball.x))[0];
          if (up) { const d = g.el[up]; d.down = true; d.active = false; g.sfx.play('drop'); boardHit(g, d, ball); g.event('hit:' + up, d); }
          else g.addScore(1000);
        }
        break;
      default: break;
    }
  },

  rollover(g, s, b) {
    const v = g.vars;
    if (g.tilted) return;
    if (s.id === 'chest') {
      if (g.time - (v.chestT ?? -9) < 1.5) return;
      v.chestT = g.time; g.addScore(5000); addLoot(g, T.loot.chest); coins(g, CHEST[0], CHEST[1], 8); return;
    }
    if (s.id === 'inL' || s.id === 'inR') { g.addScore(5000); return; }
    if (s.id === 'outL' || s.id === 'outR') { if (b.vy > 0) g.addScore(25000); return; }
    if (b.vy <= 0) return;
    if (s.id === 'kickL' && v.cannonL) { v.cannonL = false; cannon(g, b, 'L'); }
    else if (s.id === 'kickR' && v.cannonR) { v.cannonR = false; cannon(g, b, 'R'); }
  },

  hole(g, hole, b) {
    if (hole.id === 'drainL' || hole.id === 'drainR') { g.drain(b); return true; }
    return false;
  },

  rampComplete(g, r, b) {
    const v = g.vars, hunting = huntLive(v);
    if (r.id === 'launch') {
      // the ball waits in the cave for a moment, then comes out of the marked exit
      const sk = v.skill, out = sk && sk.target ? sk.target : EXIT_IDS[Math.floor(Math.random() * 3)], E = EXITS[out];
      g.holdBall(b, { holdX: CAVE.x, holdY: CAVE.y, hidden: true }, 0.35, () => ({ x: E.x, y: E.y, vx: E.vx + (Math.random() - 0.5) * 60, vy: E.vy }), () => {
        g.sparks(E.x, E.y, GREEN, 14); g.sfx.play('rollover');
        if (sk && v.skill === sk) {
          v.skill = null;
          if (sk.cursor === sk.target && !g.tilted) {
            const pts = g.addScore(T.skill, { x: E.x, y: E.y });
            g.event('skillShot'); g.sfx.play('jackpot'); g.flash(GREEN, 0.3); g.lightshow('combo', 1.2); g.haptic('medium');
            g.message(['SKILL SHOT', fmt(pts)], 2, { prio: 6, blink: true, color: GREEN });
          } else g.message(['MISSED', 'SKILL SHOT'], 1.2, { prio: 2 });
        }
      });
      return;
    }
    if (g.tilted) return;
    v.skill = null; v.stats.ramps++; g.stat('ramps');
    const dug = hunting && huntDig(g, r);
    if (r.id === 'laneL' || r.id === 'laneR') {
      v.stats.lanes++; g.addScore(T.lane, b); addLoot(g, T.loot.lane); g.sfx.play('rampDone');
      if (!dug) g.message([r.id === 'laneL' ? 'LEFT PASSAGE' : 'RIGHT PASSAGE', fmt(T.lane * g.mult)], 1.3, { prio: 2 });
      lightMap(g, r.id, b);
      if (v.multiball) addJackpot(g, b);
      v.lanePair[r.id] = true;
      if (v.lanePair.laneL && v.lanePair.laneR) { v.lanePair = {}; raiseMult(g, 'SMUGGLER ROUTE'); }
      return;
    }
    // ---- the skull ramps ----
    v.rampCount++;
    const pts = g.addScore(T.ramp, b);
    g.sfx.play('rampDone'); lightMap(g, r.id, b);
    let quiet = false;
    if (r.id === 'skullL') addLoot(g, T.loot.ramp); else quiet = deposit(g, b);
    if (v.multiball) addJackpot(g, b);
    else if (r.id === 'skullR' && !v.lockLit) lightLock(g);
    // a treasure hunt that was on, or that this very shot has opened: no rest for the ramps and no Skull War
    const hunt = hunting || huntLive(v);
    if (!hunt && !v.multiball && g.balls.length <= 1 && !g.practice) {
      v.railRest = g.time + T.railRest;
      if (FEEL.railClose.on) g.sfx.play('railClose', FEEL.railClose.volume);
    }
    // SKULL WAR: alternate the two skulls within the combo window
    if (!hunt && v.combo.last && v.combo.last !== r.id && g.time - v.combo.t < T.comboWindow) {
      v.combo.n++;
      const step = v.combo.n + 1, c = g.addScore(T.comboStep * v.combo.n);
      g.stats.maxCombo = Math.max(g.stats.maxCombo || 0, step);
      g.event('combo'); g.sfx.play('combo'); g.flash(BONE, 0.25); g.lightshow('combo', 1.3); g.haptic('medium');
      g.popup(b.x, b.y - 40, 'SKULL WAR x' + step, { color: BONE, size: 24, life: 1.5 });
      if (step >= T.comboRush) {
        const rush = g.addScore(T.comboRushPts, b);
        g.event('fury'); g.sfx.play('jackpot'); g.flash(RED, 0.5); g.lightshow('broadside', 1.6); g.haptic('heavy');
        g.message(['SKULL FURY', fmt(c + rush)], 2.4, { blink: true, prio: 7, color: RED });
      } else g.message(['SKULL WAR x' + step, fmt(c)], 2, { prio: 5, color: BONE });
    } else {
      v.combo.n = 0;
      if (!quiet && !dug) g.message([r.id === 'skullL' ? 'LEFT SKULL' : 'RIGHT SKULL', fmt(pts)], 1.4, { prio: 2 });
    }
    if (!hunt) { v.combo.last = r.id; v.combo.t = g.time; v.comboLit = r.id === 'skullL' ? 'skullR' : 'skullL'; }
    if (v.rampCount % 6 === 0) raiseMult(g, 'SKULL MASTER');
  },

  restore(g) {
    const v = g.vars;
    v.multiball = false; v.jackpot = T.jackpot; v.superLit = false; v.comboLit = null;
    v.map ??= {}; v.lanePair = {}; v.popT = []; v.chestT = -9;
    if (v.dropReset) v.dropReset = 1.2;
    // a map finished during the interrupted ball goes back to what it was when that ball began (its points went back too)
    const undone = (v.mapBall || 0) > g.ballNo;
    if (undone) { v.map = { ...(v.map0 || {}) }; v.mapBall = 0; }
    v.hunt = !undone && v.hunt?.phase === 'wait' ? { ...v.hunt, at: 0 } : null;
    // a treasure dug up during the interrupted ball goes back into the ground (its points went back too)
    v.buried = (v.dugBall || 0) > g.ballNo ? readBuried() : v.dugBall ? null : v.buried;
    if ((v.dugBall || 0) > g.ballNo) v.dugBall = 0;
  },

  multiballEnd(g) {
    const v = g.vars;
    if (!v.multiball) return;
    v.multiball = false; v.jackpot = T.jackpot; v.superLit = false;
    g.message(['BROADSIDE MULTIBALL', 'OVER'], 1.8, { prio: 4 });
  },

  // the last ball is gone (not saved): whatever is still in the hold goes down with it
  ballOver(g, last) {
    const v = g.vars, lost = v.hold;
    v.hold = 0; v.holdFull = false; v.sunk = lost;
    if (last) v.hunt = null;
    if (g.practice) return;
    if (lost > 0) { g.event('lootLost'); g.popup(CX, 1000, 'LOOT LOST ' + fmt(lost), { color: RED, size: 24, life: 2 }); if (lost >= 100_000) g.sfx.say?.('loot-lost', FEEL.voice.volume); }
    if (!last) return;
    // game over: half of it is buried on the map for the next game
    let b = v.dugBall ? null : v.buried;
    const share = Math.min(T.buryMax, Math.round(lost * T.buryShare / 1000) * 1000);
    if (share >= T.buryMin && share >= (b ? b.v : 0)) b = { v: share, spot: MAP[Math.floor(Math.random() * MAP.length)].id };
    v.nextBuried = b;
    store.set(BURY_KEY, b ? JSON.stringify(b) : '');
  },

  bonus(g) {
    const s = g.vars.stats, sunk = g.vars.sunk;
    const items = [
      { label: 'Ramps & Passages', n: s.ramps, value: s.ramps * 25000 },
      { label: 'Gold Coins', n: s.coins, value: s.coins * 12000 },
      { label: 'Boarding', n: s.boards, value: s.boards * 10000 },
      { label: 'Pots of Gold', n: s.pots, value: s.pots * 1000 },
    ].filter((i) => i.value > 0);
    if (sunk > 0) items.push({ label: 'Loot sunk: ' + fmt(sunk), value: 0 });
    return items;
  },

  // game over: the buried treasure first, then the goals this game came closest to
  nearMiss(g) {
    const v = g.vars, s = g.stats, out = [];
    const L = (t) => '\u2068' + t + '\u2069';
    const lit = MAP.filter((m) => v.map[m.id]).length;
    if (!s.multiballs) out.push({ pct: v.locks / T.locks, text: `${T.locks - v.locks === 1 ? 'עוד נעילה אחת' : 'עוד ' + (T.locks - v.locks) + ' נעילות'} ל-${L('Broadside Multiball')} (${L(v.locks + '/' + T.locks)})` });
    if (lit) out.push({ pct: lit / 8, text: `${8 - lit === 1 ? 'עוד אור אחד' : 'עוד ' + (8 - lit) + ' אורות'} להשלמת מפת האוצר (${L(lit + '/8')})` });
    const mc = s.maxCombo || 0;
    if (mc >= 2 && mc < T.comboRush) out.push({ pct: mc / T.comboRush, text: `${T.comboRush - mc === 1 ? 'עוד רמפה אחת' : 'עוד ' + (T.comboRush - mc) + ' רמפות'} ל-${L('Skull Fury')} (${L('x' + mc)})` });
    const near = out.filter((o) => o.pct > 0 && o.pct < 1).sort((a, b) => b.pct - a.pct);
    const b = v.nextBuried;
    if (b) near.unshift({ pct: 1, text: `🏴‍☠️ אוצר של ${L(fmt(b.v))} קבור במפה! במשחק הבא: ${MAP.find((m) => m.id === b.spot).he}` });
    return near.slice(0, 2);
  },

  summary(g) {
    const s = g.stats;
    return [
      ['רמפות ומעברים', s.ramps || 0], ['הפקדות', s.deposits || 0], ['שלל שהופקד', fmt(s.banked || 0)],
      ['Multiball', s.multiballs || 0], ['ג׳קפוטים', s.jackpots || 0], ['קרב גולגולות', s.maxCombo ? 'x' + s.maxCombo : '-'],
      ['מכפיל מקסימלי', (s.maxMult || 1) + 'X'], ['מפות שהושלמו', s.maps || 0],
      ...(s.hunts ? [['אי המטמון', s.hunts], ['חפירות', s.digs || 0], ['אוצרות גדולים', s.grands || 0]] : []),
    ];
  },
};

function railsResting(g) {
  const v = g.vars;
  return !g.practice && g.time < (v.railRest ?? -99) && !v.multiball && !huntLive(v) && g.balls.length <= 1;
}
function moveCursor(g, dir) {
  const sk = g.vars.skill;
  sk.cursor = EXIT_IDS[(EXIT_IDS.indexOf(sk.cursor) + dir + 3) % 3];
  g.sfx.play('targetLit', 0.5);
}
function coins(g, x, y, n) { g.sparks(x, y, GOLD, n, 200); g.sparks(x, y, '#fff6c8', Math.ceil(n / 3), 160); }

// ---- PLUNDER: the hold and the deposit ----
export function lootMult(hold) { return T.tiers.find(([from]) => hold >= from)[1]; }
function addLoot(g, n) {
  const v = g.vars, was = v.hold, m0 = lootMult(was);
  v.hold = Math.min(T.lootMax, was + n);
  const m1 = lootMult(v.hold);
  if (m1 > m0) {
    g.sfx.play('ready'); g.lightshow('hold', 1);
    g.popup(MAP_C.x, MAP_C.y - 70, 'DEPOSIT x' + m1, { color: GOLD, size: 24, life: 1.6 });
    g.message(['LOOT ' + fmt(v.hold), 'BANK IT FOR x' + m1], 1.8, { prio: 3, color: GOLD });
  }
  if (v.hold >= T.lootMax && !v.holdFull) { v.holdFull = true; g.message(['THE HOLD IS FULL', 'BANK IT NOW'], 2.2, { prio: 5, blink: true, color: GOLD }); }
}
function deposit(g, b) {
  const v = g.vars, hold = v.hold; if (hold <= 0) return false;
  const m = lootMult(hold);
  v.hold = 0; v.holdFull = false;
  const pts = g.addScore(hold * m, b, true);
  g.stat('deposits'); g.stat('banked', pts); g.event('deposit');
  g.sfx.play(m > 1 ? 'jackpot' : 'ready'); g.haptic(m > 1 ? 'heavy' : 'medium'); g.lightshow('deposit', m > 1 ? 1.8 : 1);
  coins(g, 566, 190, 10 + 8 * m);
  if (m > 1) { g.flash(GOLD, 0.35); g.event('bigDeposit'); lightMap(g, 'deposit', b); }
  g.message(['LOOT BANKED' + (m > 1 ? ' x' + m : ''), fmt(pts)], 2, { prio: 4 + m / 2, color: GOLD });
  return true;
}

function raiseMult(g, why) {
  if (g.mult >= T.maxMult) { g.addScore(100000); return; }
  g.mult++;
  g.sfx.play('mult'); g.flash(GOLD, 0.3); g.lightshow('mult', 1.4);
  g.popup(CX, 970, 'MULTIPLIER ' + g.mult + 'X', { color: GOLD, size: 24, life: 1.5 });
  g.message([why, 'MULTIPLIER ' + g.mult + 'X'], 2, { prio: 4 });
}

// ---- cannons in the outlanes ----
function cannon(g, b, side) {
  const L = side === 'L';
  g.event('cannon');
  b.x = L ? 65 : 598; b.y = 940; b.vx = 0; b.vy = -2100;
  b.kickTurn = { y: 832, dx: L ? 1 : -1 };
  g.vars.cannonFlash = { side, t: g.time };
  g.sfx.play('kickback'); g.shake(8); g.flash('#ffb060', 0.2); g.hitStop(0.05); g.haptic('medium');
  g.sparks(L ? 24 : 640, 716, '#ffb060', 16, 300);
  g.message(['CANNON FIRE'], 1.5, { prio: 5, color: '#ffb060' });
}

// ---- boarding targets ----
function boardHit(g, el, b) {
  const v = g.vars, ds = BOARD_IDS.map((id) => g.el[id]), all = ds.every((d) => d.down);
  if (g.tilted) { if (!v.dropReset && all) v.dropReset = g.time + 1.2; return; }
  g.addScore(10000, b); v.stats.boards++; addLoot(g, T.loot.target);
  g.sparks(...BOARD_ART[el.id], '#ffb050', 10, 220); v.gun = { t: g.time, i: BOARD_IDS.indexOf(el.id) };
  if (!all) return;
  g.addScore(100000, b); addLoot(g, T.loot.bank); g.event('boarding');
  v.dropReset = g.time + 1.2;
  lightMap(g, 'boarding', b);
  if (v.multiball) { v.superLit = true; g.sfx.play('ready'); g.message(['SUPER JACKPOT', 'LEFT SKULL'], 2, { prio: 6, color: GREEN }); return; }
  if (!v.lockLit) lightLock(g); else g.message(['SHIP BOARDED', '+100,000'], 1.5, { prio: 3 });
}
function resetBoard(g) {
  for (const id of BOARD_IDS) { const d = g.el[id]; d.down = false; d.active = true; }
  g.sfx.play('railOpen', 0.6);
}
function lightLock(g) {
  g.vars.lockLit = true;
  if (huntLive(g.vars)) return;               // the lock waits quietly for the end of the hunt
  g.sfx.play('ready'); g.lightshow('skull', 1.2);
  g.popup(JAW.x + 40, JAW.y + 60, 'LOCK IS LIT!', { color: GREEN, size: 22, life: 1.5 });
  g.message(['THE SKULL IS HUNGRY', 'LOCK IS LIT'], 1.8, { prio: 4, color: GREEN });
}

// ---- gold coins on the side rails ----
function coinHit(g, el, b) {
  const v = g.vars;
  g.addScore(el.lit ? 5000 : 25000); v.stats.coins++; addLoot(g, T.loot.coin);
  if (el.lit) return;
  el.lit = true; g.sfx.play('targetLit');
  const cs = COIN_IDS.map((id) => g.el[id]);
  if (!cs.every((t) => t.lit)) return;
  cs.forEach((t) => (t.lit = false));
  g.addScore(200000, b); g.event('coins');
  const was = v.cannonL && v.cannonR;
  v.cannonL = true; v.cannonR = true;
  g.lightshow('coins', 1.6); g.sfx.play('ready');
  g.message(['ALL GOLD COINS', was ? '+200,000' : 'CANNONS LOADED'], 2, { prio: 4, color: GOLD });
  lightMap(g, 'coins', b);
  raiseMult(g, 'GOLD FEVER');
}

// ---- treasure map ----
const MAP_C = { x: 336, y: 858 };
function lightMap(g, id, b) {
  const v = g.vars, m = MAP.find((q) => q.id === id);
  if (v.hunt) return;   // the map rests until the hunt is over
  if (v.buried && v.buried.spot === id && !g.practice) {
    const pts = g.addScore(v.buried.v, m, true);
    v.buried = null; v.dugBall = g.ballNo;
    g.event('buried'); g.stat('dug'); g.sfx.play('jackpot'); g.flash(GOLD, 0.5); g.lightshow('hold', 2); g.haptic('heavy'); coins(g, m.x, m.y, 26);
    g.message(['BURIED TREASURE', fmt(pts)], 2.4, { blink: true, prio: 7, color: GOLD });
  }
  if (v.map[id]) return;
  v.map[id] = true; g.event('mapLight');
  const n = MAP.filter((q) => v.map[q.id]).length;
  g.popup(m.x, m.y - 26, m.name + ' ' + n + '/8', { color: '#ffe27a', size: 16, life: 1.3 });
  if (n < 8) return;
  v.map = {}; v.mapsDone++; g.stat('maps');
  const pts = g.addScore(T.mapPts, MAP_C, true);
  g.event('mapDone'); g.sfx.play('jackpot'); g.flash(GOLD, 0.6); g.shake(10); g.lightshow('hold', 3); g.haptic('heavy'); coins(g, MAP_C.x, MAP_C.y, 30);
  g.message(['X MARKS THE SPOT', fmt(pts)], T.hunt.intro, { blink: true, prio: 8, color: GOLD });
  if (g.practice) return;
  v.mapBall = g.ballNo;
  v.hunt = { phase: 'wait', at: 0, n: 0, won: 0, x: null, left: T.hunt.secs, age: 0 };
  if (v.multiball) g.message(['TREASURE HUNT', 'READY'], 1.8, { prio: 7, color: GOLD }); else huntOpen(g);
}

// ---- TREASURE HUNT ("X marks the spot"): 45 seconds, one X at a time, lost balls come back ----
// phases: wait (multiball is on, or the ball was lost) -> intro -> on -> end
const HUNT_SHOTS = ['skullL', 'skullR', 'laneL', 'laneR'];
const huntLive = (v) => !!v.hunt && (v.hunt.phase === 'intro' || v.hunt.phase === 'on');
const onTable = (b) => !b.held && !b.dead && (b.ride ? b.ride.ramp.id !== 'launch' : b.x < LANE_X0);
function huntOpen(g) {
  const v = g.vars, h = v.hunt;
  h.phase = 'intro'; h.age = 0;
  v.combo = { last: null, t: -99, n: 0 }; v.comboLit = null; v.railRest = -99;
  g.stat('hunts'); g.event('hunt');
}
function huntNextX(g) {
  const h = g.vars.hunt, last = h.n === T.hunt.digs.length;       // the last X is always the right skull, so the one before never is
  const free = HUNT_SHOTS.filter((id) => id !== h.x && !(id === 'skullR' && (h.n === 0 || h.n === T.hunt.digs.length - 1)));
  h.x = last ? 'skullR' : free[Math.floor(Math.random() * free.length)];
  if (last) { g.sfx.play('ready'); g.haptic('light'); }
}
function huntDig(g, r) {
  const v = g.vars, h = v.hunt;
  if (h.phase !== 'on' || r.id !== h.x) return false;
  const final = h.n === T.hunt.digs.length, at = INSERTS[r.id], pts = g.addScore(final ? T.hunt.grand : T.hunt.digs[h.n], at, true);
  h.n++; h.won += pts;
  g.stat('digs'); g.event('dig'); coins(g, at.x, at.y, 26);
  if (final) {
    g.stat('grands'); g.event('grandTreasure');
    g.sfx.play('jackpot'); g.flash(GOLD, 0.8); g.shake(16); g.lightshow('broadside', 3); g.haptic('heavy');
    for (let i = 0; i < 10; i++) g.after(i * 0.16, () => coins(g, 80 + Math.random() * 500, 200 + Math.random() * 600, 14));
    g.message(['GRAND TREASURE', fmt(pts)], 2.4, { blink: true, prio: 9, color: GOLD });
    huntEnd(g); return true;
  }
  g.sfx.play('dig', h.n); g.flash(GOLD, 0.3); g.haptic('medium');
  g.message(['DIG ' + h.n, fmt(pts)], 1.2, { prio: 7, color: GOLD });
  if (h.left <= 0) { huntEnd(g); return true; }
  huntNextX(g);
  if (h.n === T.hunt.digs.length) g.message(['FINAL TREASURE', 'RIGHT SKULL'], 1.2, { prio: 6, color: GOLD });
  return true;
}
function huntEnd(g) {
  const h = g.vars.hunt;
  h.phase = 'end'; h.age = 0; h.x = null;
  g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + T.hunt.saveAfter);
  g.sfx.play('huntEnd'); g.haptic('light');
  g.message(['TREASURE HUNT', fmt(h.won)], T.hunt.summary, { prio: 7, color: GOLD });
}
function huntUpdate(g, dt) {
  const v = g.vars, h = v.hunt, H = T.hunt, table = g.balls.some(onTable);
  if (h.phase === 'wait') {
    if (v.multiball) h.at = g.time + H.afterMb;
    else if (!g.tilted && table && g.time >= h.at) {
      huntOpen(g); g.message(['X MARKS THE SPOT'], H.intro, { blink: true, prio: 8, color: GOLD });
      g.sfx.play('jackpot'); g.flash(GOLD, 0.6); g.haptic('heavy');
    }
    return;
  }
  if (g.tilted) { v.hunt = null; return; }
  h.age += dt;
  if (h.phase === 'end') { if (h.age >= H.summary) v.hunt = null; return; }
  g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + 0.5);       // no ball is lost while the hunt is on
  if (h.phase === 'intro') {
    if (h.age < H.intro) return;
    h.phase = 'on'; huntNextX(g);
    g.message([H.secs + ' SECONDS'], 1.2, { prio: 7, color: RED });
    return;
  }
  if (table && h.left > 0) {
    const was = Math.ceil(h.left); h.left = Math.max(0, h.left - dt);
    if (Math.ceil(h.left) < was && was <= H.warn + 1 && h.left > 0) g.sfx.play('tick');
  }
  // time is up: a ball already riding to the X may still finish
  if (h.left <= 0 && !g.balls.some((b) => b.ride && !b.ride.back && b.ride.ramp.id === h.x)) huntEnd(g);
}

// ---- the left skull: locks, BROADSIDE MULTIBALL, jackpots ----
function chew(g, b, secs) {
  // the ball sits in the jaws, then carries on down the wires
  const r = b.ride.ramp, s = b.ride.s;
  b.ride = null;
  g.holdBall(b, { holdX: JAW.x, holdY: JAW.y }, secs, { vx: 0, vy: 0 }, (q) => { spit(g, q, r, s); });
}
function spit(g, b, r, s) {
  b.ride = { ramp: r, s: s + 4, v: 700, ox: 0, oy: 0, back: false, bit: true };
  b.x = JAW.x; b.y = JAW.y;
  g.sfx.play('launch'); g.sparks(JAW.x, JAW.y, GREEN, 12);
}
function skullBite(g, b) {
  const v = g.vars, at = { x: JAW.x + 50, y: JAW.y + 40 };
  if (g.practice || huntLive(v)) return;      // during a treasure hunt the ball just rides through
  if (v.multiball) {
    const sup = v.superLit, pts = g.addScore(sup ? v.jackpot * 2 : v.jackpot, at, true);
    v.superLit = false; v.jackpot = Math.min(T.jackpotMax, v.jackpot + T.jackpotStep);
    g.event('jackpot'); g.stat('jackpots'); g.sfx.play('jackpot'); g.shake(6); g.flash(sup ? GREEN : GOLD, 0.4); g.lightshow('broadside', 2); g.haptic('heavy');
    g.message([sup ? 'SUPER JACKPOT' : 'JACKPOT', fmt(pts)], 2.2, { blink: true, prio: 7, color: sup ? GREEN : GOLD });
    chew(g, b, 0.5);
    return;
  }
  if (!v.lockLit) {
    // NS: two visits also open the next lock
    if (++v.charge >= 2) { v.charge = 0; g.after(0.8, () => { if (!v.multiball && !v.lockLit) lightLock(g); }); }
    return;
  }
  v.charge = 0; v.locks++; v.lockLit = false;
  g.sfx.play('lock'); g.shake(6); g.hitStop(0.06); g.haptic('medium');
  g.addScore(T.lockPts, at); g.event('lock');
  if (v.locks >= T.locks) { v.locks = 0; startMultiball(g, b); return; }
  g.lightshow('skull', 1.4);
  g.message(['SWALLOWED', 'BALL ' + v.locks + ' LOCKED'], 1.8, { prio: 5, color: GREEN });
  chew(g, b, 1.2);
}
function startMultiball(g, b) {
  const v = g.vars, r = b.ride.ramp, s = b.ride.s;
  v.multiball = true; v.jackpot = T.jackpot; v.superLit = false; v.broadT = g.time;
  g.stat('multiballs'); g.event('multiball');
  g.sfx.play('multiball'); g.shake(16); g.flash('#ffb060', 0.8); g.hitStop(0.12); g.haptic('heavy');
  g.lightshow('broadside', 3.4);
  g.popup(CX, 440, 'BROADSIDE!', { color: '#ffb060', size: 34, life: 2.2 });
  g.message(['BROADSIDE', 'MULTIBALL'], 3, { blink: true, prio: 8, color: '#ffb060' });
  chew(g, b, 2.0);
  for (let i = 0; i < 2; i++) g.scheduleBall(2.7 + i * 0.8, () => {
    if (!v.multiball) return;
    spit(g, g.addBall(JAW.x, JAW.y, 0, 0), r, s); g.shake(5); g.haptic('light');
  });
  g.ballSaveUntil = g.time + T.mbSave;
}
function addJackpot(g, b) {
  const v = g.vars, was = v.jackpot;
  v.jackpot = Math.min(T.jackpotMax, was + T.jackpotAdd);
  g.popup(b.x, b.y - 30, v.jackpot > was ? 'JACKPOT +250K' : 'JACKPOT MAX', { color: GOLD, size: 18 });
}

// ---------------------------------------------------------------------------
//  Artwork: the picture + light / animation overlays
// ---------------------------------------------------------------------------
const INSERTS = {   // painted arrows: centre, glow colour, where their label goes
  laneL: { x: 133, y: 548, rgb: '90,255,150', lx: 152, ly: 592 },
  skullL: { x: 193, y: 535, rgb: '255,225,110', lx: 210, ly: 592 },
  skullR: { x: 503, y: 592, rgb: '255,120,80', lx: 484, ly: 642 },
  laneR: { x: 557, y: 620, rgb: '255,235,190', lx: 545, ly: 650 },
};
const EYES = { L: [[102, 134], [148, 118]], R: [[573, 98], [620, 114]] };
const LANTERNS = [[182, 88], [527, 88], [89, 640], [603, 640], [54, 1058], [603, 1060]];
const GEMS = [[293, 228, '90,255,150'], [106, 503, '90,255,150'], [585, 570, '90,255,150'], [599, 335, '160,255,140'], [644, 332, '255,80,60'], [80, 305, '120,230,255'], [440, 231, '255,80,60']];
const GUNS = [[256, 362], [281, 374], [306, 382], [331, 391], [358, 396], [402, 404], [427, 404], [452, 402]];
const CHESTS = [[284, 940], [414, 952], [434, 748], [505, 215], [530, 285]];
const LAMPS = [...MAP.map((m) => [m.x, m.y]), ...Object.values(INSERTS).map((i) => [i.x, i.y]), ...Object.values(POT_GLOW), ...Object.values(BOARD_ART), ...XCARDS,
  ...Object.values(COIN_ART), ...LANTERNS, ...GEMS, ...CHESTS, [152, 592], [207, 577], [220, 613], [484, 640], [470, 678],
  [152, 674], [148, 707], [138, 740], [534, 670], [540, 705], [548, 740], [65, 852], [118, 838], [549, 838], [599, 851], [333, 1032]];
const SHOW_COL = { broadside: '255,170,80', deposit: '255,215,90', hold: '255,215,90', combo: '255,240,200', mult: '255,215,90', skull: '90,255,150', coins: '255,215,90', bonus: '255,200,110' };

function showLevel(s, x, y, t) {
  const p = t - s.t0, fade = Math.min(1, (s.until - t) * 2);
  const wave = (cx, cy) => Math.max(0, 1 - Math.abs(Math.hypot(x - cx, y - cy) - (p * 900) % 900) / 90);
  let a = 0;
  switch (s.name) {
    case 'skull': a = wave(JAW.x, JAW.y); break;
    case 'deposit': a = wave(590, 150); break;
    case 'broadside': a = Math.sin(Math.hypot(x - 340, y - 430) / 45 - p * 12) > 0.4 ? 1 : 0.1; break;
    case 'hold': a = Math.sin(Math.atan2(y - MAP_C.y, x - MAP_C.x) * 2 + p * 10) > 0.2 ? 1 : 0.1; break;
    case 'combo': a = Math.sin(x / 50 + p * 16 * (Math.floor(p * 2) % 2 ? 1 : -1)) > 0.2 ? 1 : 0; break;
    case 'mult': case 'coins': a = Math.max(0, 1 - Math.abs(y - (1050 - p * 900)) / 110); break;
    default: a = Math.sin(p * 9 + x / 80 + y / 120) > 0.4 ? 0.8 : 0.15; break;
  }
  return a * fade;
}

function drawStatic(ctx, g) {
  ctx.fillStyle = '#080503'; ctx.fillRect(0, 0, W, H);
  if (g.assets.playfield) ctx.drawImage(g.assets.playfield, 0, 0, W, H);
}

let minLabel = 0;   // smallest text, in table units: about 11 px on the screen
function label(ctx, x, y, s, col, size = 16) {
  size = Math.max(size, minLabel);
  ctx.font = `bold ${size}px Impact, "Arial Black", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,8,0,0.9)'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function ring(ctx, x, y, r, rgb, a, w = 4) { ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, 7); ctx.stroke(); }

function drawDynamic(ctx, g, t) {
  const v = g.vars, el = g.el, play = g.state === 'play' || g.state === 'ballEnd', calm = g.reduceFx;
  const slow = 0.45 + 0.35 * Math.sin(t * 4), fast = calm ? 0.6 + 0.25 * Math.sin(t * 4) : Math.sin(t * 12) > -0.2 ? 1 : 0.25;
  minLabel = Math.min(25, 11 / (g.pxPerUnit || 1));
  const m = lootMult(v.hold);
  // treasure hunt: the table goes dark, the X's stay bright
  const h = v.hunt, hunt = huntLive(v);
  const dim = !h || h.phase === 'wait' ? 0 : h.phase === 'intro' ? Math.min(1, h.age / 0.4) : h.phase === 'on' ? 1 : Math.max(0, 1 - h.age / 0.5);
  if (dim > 0) { ctx.fillStyle = `rgba(6,3,10,${T.hunt.dark * dim})`; ctx.fillRect(0, 0, W, H); }
  // down boarding targets: a dark gun port with an ember lip covers the painted target
  for (const id of BOARD_IDS) {
    if (!el[id].down) continue;
    const [x, y] = BOARD_ART[id];
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.246);
    ctx.fillStyle = 'rgba(8,5,3,0.96)'; ctx.fillRect(-14, -14, 28, 27);
    ctx.fillStyle = 'rgba(255,140,60,0.9)'; ctx.fillRect(-12, 9, 24, 2); ctx.restore();
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // ---- the living picture: lanterns, gems, the green cave, the burning chest ----
  LANTERNS.forEach(([x, y], i) => glow(ctx, x, y, 34, '255,170,70', 0.16 + 0.07 * Math.sin(t * 7 + i * 2) + 0.05 * Math.sin(t * 17 + i)));
  GEMS.forEach(([x, y, rgb], i) => { const k = Math.sin(t * 1.3 + i * 1.7); if (k > 0.3) glow(ctx, x, y, 20, rgb, (k - 0.3) * 0.7); });
  glow(ctx, 467, 100, 80, '40,255,140', 0.12 + 0.08 * Math.sin(t * 1.5) + (g.balls.some((b) => b.held?.hole?.hidden) ? 0.5 : 0));
  glow(ctx, 446, 722, 34, '255,150,40', 0.25 + 0.1 * Math.sin(t * 11) + 0.08 * Math.sin(t * 23) + el.chest.flash * 0.6);
  // pots of gold
  for (const [id, [x, y]] of Object.entries(POT_GLOW)) {
    const f = el[id].flash;
    glow(ctx, x, y + 6, 62, '255,190,70', 0.1 + 0.05 * Math.sin(t * 2 + x) + f * 0.9);
    if (f > 0.05) ring(ctx, x, y, 40 + (1 - f) * 16, '255,220,110', f, 3);
  }
  // boarding targets, coins and slings
  BOARD_IDS.forEach((id, i) => { if (!el[id].down) glow(ctx, ...BOARD_ART[id], 20, '255,210,90', play ? 0.14 + 0.12 * Math.sin(t * 5 + i) : 0.08); });
  for (const id of COIN_IDS) { const s = el[id]; glow(ctx, ...COIN_ART[id], 24, '255,215,80', s.lit ? 0.75 + 0.15 * Math.sin(t * 7) : Math.max(s.flash * 0.9, 0.08)); }
  for (const id of ['slingL', 'slingR']) {
    const s = el[id]; if (s.flash <= 0.05) continue;
    ctx.strokeStyle = `rgba(255,220,150,${s.flash})`; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    glow(ctx, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 60, '255,170,80', s.flash * 0.6);
  }
  // guns on the ship: one shot per target, a rolling broadside in multiball
  const shot = v.gun && g.time - v.gun.t < 0.35 ? 1 - (g.time - v.gun.t) / 0.35 : 0;
  GUNS.forEach(([x, y], i) => {
    let a = shot && i === v.gun.i + 1 ? shot : 0;
    if (v.multiball && !calm) { const k = (t * 1.6 + i * 0.37) % 2; if (k < 0.18) a = Math.max(a, 1 - k / 0.18); }
    if (a > 0) { glow(ctx, x, y, 26, '255,170,70', a); glow(ctx, x, y + 6, 11, '255,250,220', a); }
  });
  // the skulls' eyes: left = lock / jackpot (green), right = deposit (gold), combo = bone white
  const eye = (side, rgb, a) => EYES[side].forEach(([x, y]) => { glow(ctx, x, y, 34, rgb, a); glow(ctx, x, y, 12, '255,255,235', a * 0.7); });
  const bite = g.balls.some((b) => b.held && !b.held.hole.hidden && b.held.x === JAW.x);
  if (hunt) { if (h.phase === 'on' && h.n === T.hunt.digs.length) eye('R', '255,205,70', fast); }
  else if (bite) eye('L', '90,255,150', 1);
  else if (v.multiball) eye('L', v.superLit ? '90,255,150' : '255,150,60', fast);
  else if (v.comboLit === 'skullL') eye('L', '255,240,200', fast);
  else if (v.lockLit) eye('L', '90,255,150', 0.35 + 0.25 * Math.sin(t * 5));
  if (hunt) { /* the eyes belong to the hunt */ } else if (v.comboLit === 'skullR') eye('R', '255,240,200', fast); else if (v.hold > 0) eye('R', '255,205,70', m > 1 ? 0.45 + 0.3 * Math.sin(t * (3 + m * 2)) : 0.25);
  // locks = lit X cards
  XCARDS.forEach(([x, y], i) => glow(ctx, x, y, 22, '90,255,150', v.multiball ? fast * 0.7 : i < v.locks ? 0.75 : i === v.locks && v.lockLit ? slow * 0.6 : 0));
  // treasure map lamps
  MAP.forEach((q) => {
    const bur = !hunt && v.buried && v.buried.spot === q.id;
    glow(ctx, q.x, q.y, 28, bur ? '255,235,120' : '255,215,100', bur ? 0.35 + 0.55 * Math.abs(Math.sin(t * 4)) : h?.phase === 'intro' ? fast : h?.phase === 'wait' ? slow : v.map[q.id] ? 0.85 : 0);
  });
  // cannons
  const cf = v.cannonFlash && g.time - v.cannonFlash.t < 0.5 ? 1 - (g.time - v.cannonFlash.t) / 0.5 : 0;
  for (const [side, x, y, lx, ly, on] of [['L', 24, 716, 65, 852, v.cannonL], ['R', 640, 716, 599, 851, v.cannonR]]) {
    if (cf && v.cannonFlash.side === side) { glow(ctx, x, y, 60, '255,170,70', cf); glow(ctx, x, y, 26, '255,250,220', cf); }
    if (!on && play) { const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(12,7,3,.68)'; ctx.beginPath(); ctx.arc(lx, ly, 13, 0, 7); ctx.fill(); ctx.globalCompositeOperation = op; }   // empty cannon: its painted lamp is out
    glow(ctx, lx, ly, 26, '255,200,90', on && play ? 0.5 + 0.25 * Math.sin(t * 5) : 0);
  }
  glow(ctx, 118, 838, 22, '255,230,170', el.inL.flash); glow(ctx, 549, 838, 22, '255,230,170', el.inR.flash);
  // shot inserts
  const lab = {};
  const ins = (id, a, text) => { const I = INSERTS[id]; glow(ctx, I.x, I.y, 42, I.rgb, a); if (text) lab[id] = text; };
  if (play && !hunt) {
    const rest = railsResting(g);
    const L = v.multiball ? (v.superLit ? 'SUPER' : 'JACKPOT') : v.comboLit === 'skullL' ? 'WAR x' + (v.combo.n + 2) : v.lockLit ? 'LOCK ' + (v.locks + 1) : '';
    const R = v.comboLit === 'skullR' ? 'WAR x' + (v.combo.n + 2) : v.hold > 0 ? (m > 1 ? 'BANK x' + m : 'BANK') : '';
    ins('skullL', rest ? 0.05 : L ? fast * 0.8 : 0.15, L);
    ins('skullR', rest ? 0.05 : v.comboLit === 'skullR' || m > 1 ? fast * 0.8 : 0.3 * slow, R);
    ins('laneL', v.lanePair.laneL ? 0.7 : slow * 0.4); ins('laneR', v.lanePair.laneR ? 0.7 : slow * 0.4);
  }
  for (const r of g.builder.ramps) {
    if (r.id === 'launch') continue;
    const s = r.sensor; if (r.flash > 0.02) glow(ctx, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 42, '255,225,150', r.flash * 0.8);
    if (r.enabled === false) {
      ctx.strokeStyle = `rgba(255,150,60,${0.5 * Math.min(1, (v.railRest - g.time) * 2)})`; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    }
  }
  const show = g.show || (g.state === 'ballEnd' ? { name: 'bonus', t0: 0, until: t + 9 } : null);
  if (show) {
    const rgb = SHOW_COL[show.name] || '255,215,120', k = calm ? 0.3 : 0.75;
    for (const [x, y] of LAMPS) { const a = showLevel(show, x, y, t); if (a > 0.05) glow(ctx, x, y, 34, rgb, a * k); }
  }
  ctx.restore();

  ctx.save();
  for (const [id, s] of Object.entries(lab)) label(ctx, INSERTS[id].lx, INSERTS[id].ly, s, id === 'skullR' ? '#ffe27a' : v.comboLit === id ? '#fff1c8' : '#a8ffc8', 17);
  // combo clock on the next skull's arrow
  if (play && v.comboLit) {
    const I = INSERTS[v.comboLit], left = 1 - (g.time - v.combo.t) / T.comboWindow;
    if (left > 0) { ring(ctx, I.x, I.y, 36, '0,0,0', 0.55, 8); ctx.strokeStyle = left < 0.3 && Math.sin(t * 16) > 0 ? '#fff' : '#ffcf4a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(I.x, I.y, 36, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); ctx.stroke(); }
  }
  // buried treasure: a red X on its lamp
  if (v.buried && !hunt) {
    const q = MAP.find((o) => o.id === v.buried.spot); ctx.lineCap = 'round';
    for (const [w, c] of [[9, 'rgba(20,4,0,0.85)'], [5, '#ff3b2a']]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(q.x - 10, q.y - 10); ctx.lineTo(q.x + 10, q.y + 10); ctx.moveTo(q.x + 10, q.y - 10); ctx.lineTo(q.x - 10, q.y + 10); ctx.stroke(); }
  }
  // treasure hunt: the X on its shot, the clock in the middle of the map
  if (hunt && play) {
    const warn = h.left <= T.hunt.warn, final = h.n === T.hunt.digs.length, r = g.builder.ramps.find((q) => q.id === h.x);
    if (r) {
      const { ax, ay, bx, by } = r.sensor, x = (ax + bx) / 2, y = (ay + by) / 2, q = T.hunt.size / 2;
      const k = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * (warn ? T.hunt.blinkWarn : T.hunt.blink)), a = calm ? 0.8 + 0.2 * k : 0.45 + 0.55 * k;
      ctx.globalCompositeOperation = 'lighter'; glow(ctx, x, y, 74, final ? '255,205,70' : '255,60,40', 0.35 + 0.45 * k); ctx.globalCompositeOperation = 'source-over';
      ctx.lineCap = 'round';
      for (const [w, c] of [[20, 'rgba(20,4,0,0.9)'], [13, final ? '#ffd23c' : '#ff3b2a'], [4, final ? '#fff6c8' : '#ffb0a0']]) {
        ctx.globalAlpha = a; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x - q, y - q); ctx.lineTo(x + q, y + q); ctx.moveTo(x + q, y - q); ctx.lineTo(x - q, y + q); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    label(ctx, MAP_C.x, MAP_C.y - 24, 'DIG ' + (h.n + 1) + '/' + (T.hunt.digs.length + 1), '#ffe9b0', 16);
    label(ctx, MAP_C.x, MAP_C.y + 8, String(Math.ceil(h.left)), warn ? (Math.sin(t * 12) > 0 && !calm ? '#fff' : '#ff5a3c') : '#ffd23c', 42);
  }
  // the hold: loot counter in the middle of the map
  if (play && !hunt) {
    v.holdShow = (v.holdShow || 0) + (v.hold - (v.holdShow || 0)) * 0.18; if (Math.abs(v.hold - v.holdShow) < 60) v.holdShow = v.hold;
    const { x, y } = MAP_C, full = v.hold >= T.lootMax;
    label(ctx, x, y - 27, 'LOOT', '#ffe9b0', 15);
    label(ctx, x, y, fmt(Math.round(v.holdShow / 100) * 100), full && Math.sin(t * 10) > 0 ? '#fff' : m === 3 ? '#ff9a4a' : m === 2 ? '#ffd23c' : '#fff1c8', 25);
    label(ctx, x, y + 41, 'DEPOSIT x' + m, m > 1 ? '#ffd23c' : '#d8c090', 15);
  }
  // skill shot: green marker = where the ball comes out, red light = the player's pick
  const sk = v.skill;
  if (sk && play) for (const id of EXIT_IDS) {
    const { mx, my } = EXITS[id], cur = sk.cursor === id, tar = sk.target === id;
    if (cur) { ring(ctx, mx, my, 25, '0,0,0', 0.6, 9); ring(ctx, mx, my, 25, tar ? '200,255,220' : '255,70,50', 1, 5); }
    if (tar) { ring(ctx, mx, my, 13 + 4 * Math.sin(t * 14), '0,0,0', 0.6, 8); ring(ctx, mx, my, 13 + 4 * Math.sin(t * 14), '90,255,150', 1, 5); }
  }
  const nC = COIN_IDS.filter((id) => el[id].lit).length;
  if (play && nC > 0) { label(ctx, 150, 772, nC + '/6', '#ffe27a', 15); label(ctx, 520, 772, nC + '/6', '#ffe27a', 15); }
  const saveLeft = g.ballSaveUntil - g.time;
  if (play && saveLeft > 0) label(ctx, CX, 1150 - 20, hunt ? 'BALL SAVE' : 'BALL SAVE ' + Math.ceil(saveLeft), '#a8ffc8', 17);
  // plunger: a brass rod at the bottom of the shooter lane
  const P = g.table.plunger, py = P.restY + g.plunger.pull * P.maxPull, cx = (LANE_X0 + LANE_X1) / 2;
  ctx.fillStyle = '#3a2a14'; ctx.fillRect(cx - 4, py + 6, 8, Math.max(0, 1096 - py));
  const pg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0); pg.addColorStop(0, '#5a3c14'); pg.addColorStop(0.45, '#ffe6a0'); pg.addColorStop(1, '#4a3010');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(LANE_X0 + 4, py, LANE_X1 - LANE_X0 - 8, 9, 3) : ctx.rect(LANE_X0 + 4, py, LANE_X1 - LANE_X0 - 8, 9); ctx.fill();
  if (g.state === 'play' && g.ballInLane() && g.plunger.pull < 0.02 && Math.sin(t * 5) > 0) label(ctx, cx, P.restY - 50, '▲', '#ffd23c', 18);
  ctx.restore();
}

// flippers: cut from the picture, turned around the physics pivot
const FLIP_ART = { flipL: { x0: 192, y0: 1009, px: 216.4, py: 1033.9 }, flipR: { x0: 352, y0: 1009, px: 446.9, py: 1033.9 } }, FLIP_ART_LEN = 83;
function drawFlippers(ctx, g) {
  for (const f of g.flippers) {
    const img = g.assets[f.id], art = FLIP_ART[f.id], k = f.len / FLIP_ART_LEN;
    ctx.save(); ctx.translate(f.x, f.y);
    if (img) {
      const [tx, ty] = f.tip();   // soft shadow, no canvas filter (slow on Safari)
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineCap = 'round'; ctx.lineWidth = f.r0 * 1.9;
      ctx.beginPath(); ctx.moveTo(3, 8); ctx.lineTo(tx - f.x + 3, ty - f.y + 8); ctx.stroke();
      ctx.rotate((f.angle - f.rest) * (f.side === 'L' ? 1 : -1)); ctx.scale(k, k);
      const w = img.width / 2, h = img.height / 2, ox = art.x0 - art.px, oy = art.y0 - art.py;
      ctx.drawImage(img, ox, oy, w, h);
      if (f.hitGlow > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f.hitGlow * (f.hitGlowK || 0.5); ctx.drawImage(img, ox, oy, w, h); }
    } else { ctx.rotate((f.angle) * (f.side === 'L' ? 1 : -1)); ctx.fillStyle = '#eee'; ctx.fillRect(0, -9, f.len * (f.side === 'L' ? 1 : -1), 18); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// CAPTAIN: recorded lines (tools/make_voice.py), picked by the message on the display
const VOICE_KEYS = ['welcome', 'game-over', 'ball-saved', 'danger', 'tilt', 'skill-shot', 'lock-lit', 'ball-locked', 'multiball', 'jackpot', 'super-lit', 'super-jackpot',
  'banked', 'banked-big', 'loot-lost', 'hold-full', 'combo-2', 'combo-3', 'combo-4', 'fury', 'buried', 'map-complete', 'boarding', 'cannon', 'multiplier', 'cannons-ready'];
const VOICE_BY_TITLE = {
  'BALL SAVED': 'ball-saved', DANGER: 'danger', TILT: 'tilt', 'THE SKULL IS HUNGRY': 'lock-lit', SWALLOWED: 'ball-locked', BROADSIDE: 'multiball', JACKPOT: 'jackpot',
  'LOOT BANKED': 'banked', 'LOOT BANKED x2': 'banked-big', 'LOOT BANKED x3': 'banked-big', 'THE HOLD IS FULL': 'hold-full', 'SKULL WAR x2': 'combo-2', 'SKULL WAR x3': 'combo-3', 'SKULL WAR x4': 'combo-4',
  'SKULL FURY': 'fury', 'BURIED TREASURE': 'buried', 'X MARKS THE SPOT': 'map-complete', 'SHIP BOARDED': 'boarding', 'CANNON FIRE': 'cannon',
};
function voiceFor(lines) {
  const [a = '', b = ''] = lines || [];
  if (b === 'OVER' || a === 'TOTAL BONUS' || (a === 'TILT' && b)) return null;
  if (a === 'SKILL SHOT') return b.startsWith('MOVE') ? null : 'skill-shot';
  if (a === 'SUPER JACKPOT') return b === 'LEFT SKULL' ? 'super-lit' : 'super-jackpot';
  if (b === 'CANNONS LOADED') return 'cannons-ready';
  if (b.startsWith('MULTIPLIER')) return 'multiplier';
  return VOICE_BY_TITLE[a] || null;
}

export default {
  id: 'treasure-island',
  name: 'Treasure Island',
  subtitle: 'Pirate Cove',
  brand: { line1: 'TREASURE', line2: 'ISLAND', tag: 'PIRATE COVE · PINBALL' },
  width: W, height: H,
  view: { y0: 0, y1: H },
  bounds: { x0: 26, x1: LANE_X1 + 4, y0: 0, y1: H },
  ballsPerGame: 3,
  drainY: 1112,
  physics: { gravity: 1750, ballRadius: 15, substepHz: 720, maxSpeed: 4600, drag: 0.05 },
  plunger: { x0: LANE_X0, x1: LANE_X1, restY: 1084, maxPull: 24, minSpeed: 1900, maxSpeed: 3500, autoFull: true },
  theme: { led: '#ffb43c', accent: '#ffd97a', bg: '#0a0603', ballTint: '#ffb066' },
  assets: { playfield: ASSET('playfield.jpg'), hud: ASSET('hud-frame.jpg'), flipL: ASSET('flipL.png'), flipR: ASSET('flipR.png') },
  voice: Object.fromEntries(VOICE_KEYS.map((k) => [k, ASSET('voice/' + k + '.mp3')])),
  voiceFor,
  hud: {
    multLabel: (m) => 'MULTIPLIER ' + m + 'X',
    multName: 'MULTIPLIER',
    // the display shows the hunt clock instead of the score
    idle: (g) => { const h = g.vars.hunt; return h?.phase === 'on' ? { text: `DIG ${h.n + 1}/${T.hunt.digs.length + 1}  ${Math.ceil(h.left)}`, color: h.left <= T.hunt.warn ? '#ff5a3c' : GOLD } : null; },
    ballText: (n) => 'BALL ' + n,
    drawFrame: (c, w, h, assets) => { if (assets.hud) c.drawImage(assets.hud, 0, 0, w, h); else { c.fillStyle = '#1c1008'; c.fillRect(0, 0, w, h); } },
    frame: { w: 704, h: 180, display: [36, 30, 668, 160] },
  },
  help: [
    'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
    'כפתור LAUNCH בפינה הימנית התחתונה: לחיצה אחת משגרת בעוצמה מלאה',
    'כל פגיעה אוספת שלל (LOOT). רמפת הגולגולת הימנית מפקידה אותו. כדור שאבד = השלל טבע',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
  ],
  rulesSheet: [
    ['שלל והפקדה (Loot)', 'סירי הזהב, המטרות, המעברים והרמפה השמאלית ממלאים את הקופה שבמרכז המפה. רמפת הגולגולת הימנית מפקידה אותה לניקוד. קופה של 250,000 ומעלה מופקדת כפול 2, ומ-500,000 כפול 3. התקרה היא 1,000,000. אם הכדור האחרון על השולחן אובד, כל מה שלא הופקד טובע. כדור שניצל ב-Ball Save לא מאבד שלל.'],
    ['האוצר הקבור', 'אם נגמר המשחק ויש שלל שלא הופקד, חצי ממנו (עד 500,000) נקבר מתחת לאחד מאורות המפה ומסומן ב-X אדום. במשחק הבא בצעו את המשימה של האור הזה וקבלו אותו.'],
    ['קרב גולגולות (Skull War)', 'רמפה שמאלית ואז ימנית לסירוגין, כל אחת בתוך 9 שניות מהקודמת. העיניים של הגולגולת הבאה מהבהבות, והטבעת על החץ מראה כמה זמן נשאר. x2 = 250,000, x3 = 500,000 וכן הלאה. מ-x5 = SKULL FURY: עוד 1,000,000 לכל רמפה. אחרי כל רמפה שתי הכניסות נחות 3 שניות.'],
    ['נעילות ו-Broadside Multiball', 'כשהעיניים של הגולגולת השמאלית ירוקות, היא בולעת כדור = נעילה (הראשונה כבר דולקת). כדי להדליק נעילה נוספת: הפילו את 5 מטרות הספינה או עלו ברמפה הימנית, או בקרו פעמיים בגולגולת השמאלית. 3 נעילות = מולטיבול של 3 כדורים. כרטיסי ה-X מתחת לספינה סופרים את הנעילות.'],
    ['Jackpot', 'במולטיבול כל כדור לגולגולת השמאלית = JACKPOT ‏(1,500,000+). כל רמפה או מעבר מוסיפים 250,000. הפלת 5 המטרות מדליקה SUPER JACKPOT (כפול).'],
    ['Skill Shot', 'בשיגור הכדור נעלם במערה הירוקה ויוצא מאחת משלוש יציאות. הסמן הירוק מראה מאיפה. הזיזו אליו את הטבעת האדומה עם הפליפרים לפני שהכדור יוצא = 500,000.'],
    ['מפת האוצר', '8 אורות, 8 משימות: ' + MAP.map((m) => m.he).join(' · ') + '. השלמת כולן = 2,000,000, ונפתח אי המטמון.'],
    ['אי המטמון (Treasure Hunt)', '45 שניות. X אדום נדלק על רמפה או מעבר: השלימו אותו כדי לחפור, וה-X קופץ למקום אחר. 4 חפירות = 1,000,000 עד 2,500,000. ה-X החמישי זהוב, בגולגולת הימנית: האוצר הגדול, 8,000,000. כדור שנופל חוזר בחינם והשעון מחכה לו. בזמן החיפוש אין נעילות ואין קרב גולגולות. אם המפה הושלמה במולטיבול, החיפוש מתחיל אחריו.'],
    ['המעברים (Passages)', 'תעלות המים בשני הצדדים. הכדור נכנס באחת, נעלם מאחורי הגולגולות ויוצא מהשנייה. 50,000. שני המעברים = ‎+1X.'],
    ['תותחים', 'כדור שנופל ב-outlane כשהנורית שלו דולקת נורה חזרה למשחק. השמאלי טעון בתחילת כל כדור. 6 מטבעות הזהב שבצדדים טוענים את שניהם ונותנים ‎+1X.'],
    ['Multiplier', 'עד 5X: מטבעות הזהב, שני המעברים, וכל 6 רמפות גולגולת. הוא מכפיל את הניקוד הרגיל ואת הבונוס, אבל לא הפקדות וג׳קפוטים.'],
    ['Ball Save', 'ב-20 השניות הראשונות של כל כדור (ו-15 בתחילת Multiball) כדור שנופל חוזר.'],
    ['Nudge / Tilt', 'החלקה כלפי מעלה מנערת את השולחן. מד ה-TILT מתמלא; במלא הפליפרים כבים, אין בונוס והשלל טובע.'],
  ],
  explainFor(e) {
    const id = e.id || '';
    if (COINS[id]) return { key: 'coin', title: 'מטבע זהב', text: 'כל 6 המטבעות: ‎+1X וטעינת שני התותחים' };
    if (BOARD[id]) return { key: 'board', title: 'מטרות הספינה', text: 'הפילו את כל 5 המטרות: נעילה נדלקת' };
    if (POTS[id]) return { key: 'pot', title: 'סיר זהב', text: 'כל פגיעה מוסיפה 5,000 לשלל' };
    const M = {
      skullL: ['הגולגולת השמאלית', 'מוסיפה 100,000 לשלל. עיניים ירוקות = היא בולעת ונועלת כדור'],
      skullR: ['הגולגולת הימנית', 'מפקידה את השלל! מ-250,000 כפול 2, מ-500,000 כפול 3'],
      laneL: ['מעבר', 'הכדור נעלם ויוצא בצד השני. שני המעברים = ‎+1X'],
      chest: ['תיבה בוערת', 'מוסיפה 20,000 לשלל'],
      kickL: ['תותח', 'כשהנורית דולקת, הכדור נורה חזרה למשחק'],
      slingL: ['סלינגשוט', 'הודף את הכדור'],
    };
    const k = { slingR: 'slingL', laneR: 'laneL', kickR: 'kickL' }[id] || id;
    return M[k] ? { key: k, title: M[k][0], text: M[k][1] } : null;
  },
  practice: {
    serve: { L: { x: 113, y: 866, vy: 60 }, R: { x: 549, y: 866, vy: 60 } },
    targets: [
      { id: 'skullL', name: 'Left Skull', flipper: 'R', event: 'ramp:skullL', hint: 'פליפר ימני' },
      { id: 'skullR', name: 'Right Skull', flipper: 'L', event: 'ramp:skullR', hint: 'פליפר שמאלי' },
      { id: 'laneL', name: 'Left Passage', flipper: 'R', event: 'ramp:laneL', hint: 'פליפר ימני' },
      { id: 'laneR', name: 'Right Passage', flipper: 'L', event: 'ramp:laneR', hint: 'פליפר שמאלי' },
    ],
  },
  missions: [
    { id: 'dep', text: 'להפקיד שלל', event: 'deposit' },
    { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
    { id: 'big', text: 'להפקיד במכפיל x2 ומעלה', event: 'bigDeposit' },
    { id: 'sl3', text: '{n} רמפות שמאליות בכדור אחד', event: 'ramp:skullL', count: 3, scope: 'ball' },
    { id: 'lock', text: 'לנעול כדור בגולגולת', event: 'lock' },
    { id: 'board', text: 'להפיל את כל 5 מטרות הספינה', event: 'boarding' },
    { id: 'combo', text: 'Skull War', event: 'combo' },
    { id: 'coins', text: 'לאסוף את כל 6 מטבעות הזהב', event: 'coins' },
    { id: 'cannon', text: 'להינצל בעזרת תותח', event: 'cannon' },
    { id: 'mb', text: 'להפעיל Broadside Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
    { id: 'buried', text: 'לחפור אוצר קבור', event: 'buried' },
    { id: 'map', text: 'להשלים את מפת האוצר', event: 'mapDone' },
    { id: 's5', text: '{s} נקודות במשחק', score: 5_000_000 },
    { id: 's20', text: '{s} נקודות במשחק', score: 20_000_000 },
  ],
  daily: [
    { id: 'dep', text: '{n} הפקדות במשחק אחד', event: 'deposit', count: 4 },
    { id: 'big', text: '{n} הפקדות x2 ומעלה במשחק אחד', event: 'bigDeposit', count: 2 },
    { id: 'sl', text: '{n} רמפות שמאליות במשחק אחד', event: 'ramp:skullL', count: 5 },
    { id: 'combo', text: '{n} Skull Wars במשחק אחד', event: 'combo', count: 2 },
    { id: 'mb', text: 'להפעיל Broadside Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
    { id: 'coins', text: 'לאסוף את כל 6 מטבעות הזהב', event: 'coins' },
    { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
    { id: 's3', text: '{s} נקודות במשחק אחד', score: 3_000_000 },
    { id: 's8', text: '{s} נקודות במשחק אחד', score: 8_000_000 },
  ],
  build,
  rules,
  art: { drawStatic, drawDynamic, drawFlippers },
};
