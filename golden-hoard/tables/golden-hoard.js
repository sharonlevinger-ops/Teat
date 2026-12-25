// ============================================================================
//  GOLDEN HOARD — dragon table
//  The playfield art IS the owner's reference picture, straightened to a
//  720 x 1220 rectangle (tools/art/make_art.py). Every collider below sits in
//  that image's coordinates, so the physics lines up with the picture.
//  Rules: docs/spec-golden-hoard.md
// ============================================================================

import { glow } from '../engine/artkit.js';
import { fx, MOTION } from './golden-hoard-feel.js';

const W = 720, H = 1220;
const CX = 338.5;                            // centre between the flippers
const ASSET = (f) => new URL('./golden-hoard/' + f, import.meta.url).href;
const fmt = (n) => n.toLocaleString('en-US');

// ---------------------------------------------------------------------------
//  Tunable numbers: every value a balance change may touch is here
// ---------------------------------------------------------------------------
export const T = {
  maxMult: 5,
  pts: { bumper: 3000, bumperTired: 500, sling: 1010, drop: 10_000, egg: 100_000, side: 5000, sideNew: 25_000, sides: 200_000, inlane: 5000, outlane: 25_000,
    orbit: 75_000, tower: 100_000, lava: 100_000, cave: 100_000, castle: 50_000, pit: 50_000 },
  skill: 500_000, skillHold: 1.1,            // skillHold: how long the ball stays behind the dragon while the ring can still be moved (s)
  ballSave: 15, mbSave: 15,                  // seconds
  // THE HOARD: grows with every hit, is stolen in the cave
  hoard: { base: 250_000, max: 2_000_000, bumper: 5000, bumperTired: 1000, drop: 10_000, side: 10_000, shield: 20_000, shot: 25_000 },
  // DRAGON BATTLE: the third visit to the cave wakes the dragon
  wake: 3,
  battle: { secs: 40, strikes: [500_000, 750_000, 1_000_000], lit: 2, slay: 3_000_000, slayMin: 15, save: 10, intro: 2, growl: 0.55, warn: 10, summary: 2 },
  // CASTLE: locks and SIEGE MULTIBALL
  locks: 3, lockPts: 250_000, charge: 1,     // charge: visits to a closed castle that light the next lock
  jackpot: 1_000_000, jackpotStep: 250_000, jackpotAdd: 100_000, jackpotMax: 3_000_000, superAfter: 3, superMult: 2,
  // FIREBALL combo
  comboWindow: 9, comboStep: 250_000, comboMax: 1_000_000, comboRush: 5, comboRushPts: 500_000,   // comboMax: the most one step pays
  // THE WHEEL OF RUNES: two rounds of the six shots; all twelve runes open THE GOLDEN HOARD
  runePts: 3_000_000,
  wiz: { secs: 45, shot: 1_000_000, grand: 10_000_000, intro: 1.8, afterMb: 1, saveAfter: 5, warn: 10, summary: 2.5, dark: 0.35 },
  pit: { hoard: 250_000, points: 500_000, save: 10 },
  hold: { cave: 0.9, castle: 0.8, pit: 1.2, lock: 1.2, quick: 0.35 },   // seconds a ball stays inside
  bumperKick: 900, bumperSteer: 1,           // 0..1: how far a throw aimed between the flippers is turned toward the nearer one
  slingKick: 480,
};

// ---------------------------------------------------------------------------
//  Geometry (table coordinates)
// ---------------------------------------------------------------------------
const LANE_X0 = 655, LANE_X1 = 697;
const FLIP_Y = 1039, FLIP_X = { L: 221, R: 456 }, FLIP_REST = 0.53;
const BOWLS = { bowlL: [329, 405, 28], bowlR: [500, 418, 28], bowlF: [333, 505, 28] };
const FIRE = { bowlL: [329, 370], bowlR: [506, 383], bowlF: [336, 468] };          // the flames on top, for light effects
const EGG = { d1: [[147, 592], [176, 584]], d2: [[180, 583], [208, 573]], d3: [[212, 572], [241, 562]] };
const EGG_ART = { d1: [[142, 566], [170, 552], [176, 582], [148, 596]], d2: [[176, 552], [203, 541], [209, 571], [182, 581]], d3: [[208, 541], [234, 531], [241, 559], [213, 569]] };
const EGG_LAMP = { d1: [178, 618], d2: [210, 607], d3: [245, 595] };
const SIDES = { sL1: [[78, 760], [50, 782]], sL2: [[47, 785], [29, 808]], sR1: [[600, 756], [626, 780]], sR2: [[629, 784], [650, 808]] };
const SIDE_ART = { sL1: [62, 770], sL2: [37, 797], sR1: [613, 768], sR2: [636, 795] };
const LOCK_LAMP = [[355, 620], [395, 628], [432, 633]];
const WAKE_LAMP = [[361.5, 552], [403.5, 562], [446.5, 556]];
const MULT_LAMP = [[340, 903], [371, 894], [398, 880], [416, 862]];
const SHIELD_LAMP = [[293, 1019], [340, 1031], [386, 1019]], SHIELD_NAMES = ['QUEST', 'MAGIC', 'FIRE'];
const WHEEL = { x: 343, y: 848 };
const RUNES = [[338, 752], [396, 764], [438, 799], [459, 848], [438, 895], [398, 933], [340, 946], [283, 933], [241, 897], [227, 848], [242, 799], [284, 764]];
const EYES = [[391, 178], [421, 180]], MOUTH = [404, 203];

// the six shots, left to right. rune = its first lamp on the wheel (clockwise from the top); the second one follows it
const SHOTS = {
  pit: { rune: 8, name: 'DUNGEON PIT', he: 'בור הצינוק', x: 141, y: 722, rgb: '255,90,40', lx: 158, ly: 790 },
  orbit: { rune: 10, name: 'ORBIT', he: 'המסלול ההיקפי', x: 110, y: 598, rgb: '255,235,190', lx: 116, ly: 640 },
  tower: { rune: 0, name: 'TOWER', he: 'רמפת המגדל', x: 250, y: 485, rgb: '255,225,150', lx: 262, ly: 520 },
  cave: { rune: 2, name: 'DRAGON CAVE', he: 'מערת הדרקון', x: 418, y: 402, rgb: '255,110,60', lx: 418, ly: 440 },
  lava: { rune: 4, name: 'LAVA', he: 'רמפת הלבה', x: 517, y: 588, rgb: '255,150,60', lx: 500, ly: 612 },
  castle: { rune: 6, name: 'CASTLE', he: 'טירת המצור', x: 540, y: 715, rgb: '150,205,255', lx: 548, ly: 772 },
};
const SHOT_IDS = Object.keys(SHOTS);
const COMBO_SHOTS = ['orbit', 'tower', 'cave', 'lava'];
const STRIKE_SHOTS = ['pit', 'orbit', 'tower', 'lava', 'castle'];

// ---- ride routes, traced on the picture's ramps and wires ----
// ORBIT: round the back of the tower and the dragon, out through the castle's gate toward the left flipper
const ORBIT = [[196, 650], [150, 620], [110, 592], [80, 545], [66, 480], [52, 400], [45, 320], [40, 250], [60, 150], [160, 165], [250, 168], [330, 165], [420, 160], [560, 110], [650, 180], [690, 260],
  [690, 340], [670, 430], [650, 500], [620, 580], [578, 660], [545, 705], [520, 728]];
// TOWER: up the ramp into the gate, round the tower on the steel spiral, down the brass wire to the left inlane
const TOWER = [[237, 457], [212, 405], [180, 340], [152, 285], [135, 252], [110, 235], [60, 190], [40, 230], [70, 285], [150, 298], [230, 262], [262, 205], [240, 160], [250, 215], [292, 262], [262, 312], [180, 335], [110, 362], [40, 410],
  [27, 470], [27, 600], [33, 700], [68, 750], [100, 790], [110, 838]];
// LAVA: up the glowing ramp, behind the dragon, brass wire to the right inlane
const LAVA = [[529, 547], [560, 480], [595, 405], [622, 330], [630, 260], [605, 190], [560, 150], [505, 130], [530, 250], [548, 300], [600, 335], [660, 375], [697, 430], [700, 520], [698, 620], [690, 690], [640, 730], [590, 765],
  [570, 800], [566, 838]];
const LAUNCH = [[676, 780], [685, 700], [690, 600], [688, 480], [685, 400], [692, 320], [690, 260], [650, 180], [560, 110], [470, 120]];
const DEN = { x: 470, y: 130 };               // behind the dragon: where a launched ball waits
// where a held ball sits and how it is thrown back out
const HOLES = {
  cave: { x: 416, y: 292, out: () => ({ x: 420, y: 388, vx: 5 + Math.random() * 30, vy: 330 }) },                 // to the right flipper
  castle: { x: 575, y: 648, out: () => ({ x: 512, y: 736, vx: -505 - Math.random() * 40, vy: 150 }) },            // to the left flipper
  pit: { x: 138, y: 715, out: () => ({ x: 170, y: 776, vx: 480 + Math.random() * 40, vy: 85 }) },                 // to the right flipper
};
const EXITS = {   // skill shot: the launched ball comes out of one of these
  L: { x: 246, y: 478, vx: 20, vy: 300, mx: 246, my: 480 },
  M: { x: 420, y: 388, vx: 15, vy: 300, mx: 419, my: 398 },
  R: { x: 512, y: 736, vx: -510, vy: 150, mx: 527, my: 724 },
};
const EXIT_IDS = ['L', 'M', 'R'];

// distance along a polyline up to point i, as a fraction of the whole
function frac(pts, i) {
  let a = 0, all = 0;
  for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); all += d; if (k <= i) a += d; }
  return a / all;
}

function build(b) {
  const N = { style: 'none', e: 0.3 };
  // ---- shooter lane ----
  b.wall([[LANE_X0, 1125], [LANE_X0, 712]], N); b.wall([[LANE_X1, 1125], [LANE_X1, 712]], N);
  b.wall([[LANE_X0, 712], [LANE_X1, 712]], N); b.wall([[LANE_X0, 1125], [LANE_X1, 1125]], N);

  // ---- side walls and the iron apron ----
  b.wall([[29, 808], [32, 830], [32, 990], [215, 1105], [215, 1135]], N);
  b.wall([[650, 808], [648, 830], [648, 990], [462, 1105], [462, 1135]], N);
  for (const [id, [p, q]] of Object.entries(SIDES)) b.target(id, p[0], p[1], q[0], q[1]);
  b.wall([SIDES.sL1[1], SIDES.sL2[0]], N); b.wall([SIDES.sR1[1], SIDES.sR2[0]], N);

  // ---- inlane / outlane separators, guides onto the flippers ----
  const s = Math.sin(FLIP_REST), c = Math.cos(FLIP_REST), G = { style: 'none', e: 0.2, f: 0.005, metal: true };
  // the cut corner keeps two balls from propping each other up between the wall and the slingshot
  b.wall([[76, 846], [76, 918], [96, 954], [FLIP_X.L + s * 13, FLIP_Y - c * 13]], G);
  b.wall([[606, 840], [603, 918], [583, 954], [FLIP_X.R - s * 13, FLIP_Y - c * 13]], G);
  b.post('postL', 76, 844, 5); b.post('postR', 606, 838, 5);

  const fl = { len: 101, r0: 13, r1: 8.5, rest: FLIP_REST, up: -0.46, upSpeed: 27, downSpeed: 19, e: 0.4, aim: [0.62, 1.7] };
  b.flipper('flipL', Object.assign({ x: FLIP_X.L, y: FLIP_Y, side: 'L' }, fl));
  b.flipper('flipR', Object.assign({ x: FLIP_X.R, y: FLIP_Y, side: 'R' }, fl));
  b.sling('slingL', [152, 826], [205, 948], [132, 928], T.slingKick);
  b.sling('slingR', [529, 826], [473, 948], [548, 928], T.slingKick);

  // ---- walls between the shots, left to right ----
  b.wall([[148, 772], [112, 766], [78, 760]], N);                                                   // foot of the pit
  b.wall([[196, 732], [205, 702], [183, 668]], N);                                       // the pit's boulder
  b.wall([[183, 668], [175, 665], [150, 640], [138, 606], [147, 592]], N);                             // back of the orbit's mouth
  b.wall([[143, 588], [143, 560], [237, 530]], N);                                                     // behind the egg's targets
  b.wall([[241, 562], [240, 525], [224, 495], [210.5, 471]], N);                                       // rock under the cage
  b.wall([[263.5, 443], [258, 395], [252, 345], [300, 325], [368, 335], [390, 365]], N);               // over the left bowl
  b.wall([[449, 368], [476, 340], [545, 335], [560, 370], [548, 410], [520, 465], [500, 505], [505.8, 535.3]], N);   // over the right bowl
  b.wall([[552, 559], [546, 600], [530, 660], [495.6, 708.6]], N);                                       // castle wall
  b.wall([[540.4, 751.4], [572, 765], [600, 756]], N);                                                   // under the drawbridge
  for (const [x, y] of [[148, 772], [196, 732], [204, 702], [241, 562], [210.5, 471], [263.5, 443], [390, 365], [449, 368], [505.8, 535.3], [552, 559], [495.6, 708.6], [540.4, 751.4]]) b.post(null, x, y, 5, { e: 0.35 });

  // ---- toys ----
  for (const [id, [x, y, r]] of Object.entries(BOWLS)) b.bumper(id, x, y, r, T.bumperKick);
  for (const [id, [p, q]] of Object.entries(EGG)) b.drop(id, p[0], p[1], q[0], q[1]);

  // ---- rides ----
  const ramp = (id, o) => {
    const r = b.ramp(id, Object.assign({ entryCone: 0.5, exitSpeed: 300 }, o));
    // a ball that crosses the lip too steeply or too slowly to ride meets a wall just behind it and rolls back out
    if (o.entryCone !== 0 && id !== 'orbit') { const q = r.sensor, d = r.dir, k = 32; b.wall([[q.ax, q.ay], [q.ax + d[0] * k, q.ay + d[1] * k], [q.bx + d[0] * k, q.by + d[1] * k], [q.bx, q.by]], N); }
    if (o.tunnel) r.tunnel = o.tunnel.map((i) => frac(o.path, i) * r.path.length);   // the ball is out of sight between these two points
    return r;
  };
  const assist = { range: 200, cone: 0.28, rate: 2.3 };
  ramp('orbit', { lip: { x: 196, y: 650, axis: [-0.574, -0.819], width: 52 }, assist: { range: 170, cone: 0.24, rate: 2 }, path: ORBIT, tunnel: [8, 21], climb: 0.3, height: 0.15, minSpeed: 780, speed: 2500, exitSpeed: 530, exitDir: [-0.96, 0.28] });
  ramp('tower', { lip: { x: 237, y: 457, axis: [-0.458, -0.889], width: 60 }, assist, path: TOWER, tunnel: [4, 6], climb: 0.2, minSpeed: 850, speed: 2100 });
  ramp('lava', { lip: { x: 529, y: 547, axis: [0.45, -0.893], width: 52 }, assist, path: LAVA, tunnel: [5, 9], climb: 0.25, minSpeed: 850, speed: 2100 });
  // the three holes: short rides into the dark
  const hole = (id, lip, path) => ramp(id, { lip, entryCone: 1.2, assist: { range: 170, cone: 0.24, rate: 2 }, path, tunnel: [1, 99], climb: 0.9, height: 0, minSpeed: 330, speed: 1200, exitSpeed: 10 });
  hole('cave', { x: 420, y: 368, axis: [0, -1], width: 58 }, [[420, 368], [417, 325], [416, 292]]);
  hole('castle', { x: 518, y: 730, axis: [0.69, -0.724], width: 62 }, [[518, 730], [550, 690], [575, 648]]);
  hole('pit', { x: 172, y: 752, axis: [-0.64, -0.768], width: 62 }, [[172, 752], [152, 733], [138, 715]]);
  ramp('launch', { entryCone: 0, lip: { x: 676, y: 780, axis: [0, -1], width: 40 }, path: LAUNCH, tunnel: [7, 99], climb: 0.5, height: 0.2, minSpeed: 700, speed: 2200, exitSpeed: 10, silent: true });

  // ---- lanes, kickbacks and drains ----
  b.rollover('outL', 54, 862, 14); b.rollover('inL', 108, 890, 14);
  b.rollover('outR', 624, 862, 14); b.rollover('inR', 570, 890, 14);
  b.rollover('kickL', 54, 950, 17); b.rollover('kickR', 624, 950, 17);
  // an outlane ball rolls down the apron and drops out of play just before the flipper
  b.hole('drainL', { x0: 150, x1: 216, y0: 1045, y1: 1130, open: true });
  b.hole('drainR', { x0: 461, x1: 527, y0: 1045, y1: 1130, open: true });
}

// ---------------------------------------------------------------------------
//  Rules
// ---------------------------------------------------------------------------
const EGG_IDS = Object.keys(EGG), SIDE_IDS = Object.keys(SIDES);
const GOLD = '#ffd23c', FLAME = '#ff8a3c', ICE = '#a8d8ff', BONE = '#fff1c8', RED = '#ff5a3c', RUNE = '#c9a8ff', GREEN = '#a8ffc8';
const freshStats = () => ({ shots: 0, steals: 0, eggs: 0, bowls: 0 });
const clampN = (x, lo, hi, d) => (Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d);
const wizLive = (v) => !!v.wiz && (v.wiz.phase === 'intro' || v.wiz.phase === 'on');
const onTable = (b) => !b.held && !b.dead && (b.ride ? b.ride.ramp.id !== 'launch' : b.x < LANE_X0);
const runeCount = (v) => { let n = 0; for (let i = 0; i < 12; i++) if (v.runes[i]) n++; return n; };

const rules = {
  ballSaveSecs: T.ballSave,
  tiltPerNudge: 34,

  init(g) {
    g.vars = {
      hoard: T.hoard.base, hoardFull: false, wake: 0, battle: null,
      lockLit: true, locks: 0, charge: 0, multiball: false, jackpot: T.jackpot, jacks: 0, superLit: false,
      combo: { last: null, t: -99, n: 0 }, runes: {}, wheels: 0, wiz: null,
      shields: [false, false, false], kickL: true, kickR: true,
      skill: null, pitLast: null, stats: freshStats(),
    };
  },

  ballStart(g) {
    const v = g.vars;
    v.stats = freshStats(); v.combo = { last: null, t: -99, n: 0 };
    v.battle = null; v.multiball = false; v.superLit = false; v.jacks = 0; v.jackpot = T.jackpot;
    if (v.wiz && v.wiz.phase !== 'wait') v.wiz = null;
    v.kickL = v.kickR = true;
    v.skill = { cursor: EXIT_IDS[Math.floor(Math.random() * 3)], target: null, until: Infinity };
  },

  launch(g) {
    const v = g.vars;
    if (!v.skill || v.skill.target) return;
    const others = EXIT_IDS.filter((id) => id !== v.skill.cursor);
    v.skill.target = others[Math.floor(Math.random() * others.length)]; v.skill.until = g.time + 4;
    g.sfx.play('ready', 0.6);
    g.message(['SKILL SHOT', 'MOVE THE RED RING'], 1.3, { prio: 3, color: GREEN });
  },

  update(g, dt = 0) {
    const v = g.vars;
    if (v.wiz) wizUpdate(g, dt);
    if (v.battle) battleUpdate(g, dt);
    // a kickback shot clears the rail and drops into the inlane next to it, which rolls it onto the flipper
    for (const b of g.balls) {
      const k = b.kickTurn; if (!k) continue;
      if (b.vy > 0 || b.ride) { b.kickTurn = null; continue; }
      if (b.y < k.y) {
        b.y = k.y; b.px = b.x; b.py = b.y; b.vx = k.dx * 125; b.vy = -170; b.kickTurn = null;
        fx(g, 'kickSave', b);
      }
    }
    // flippers move the skill shot ring, then the lit shields
    const inL = !!g.input?.left, inR = !!g.input?.right, dir = (inR && !v.pressR ? 1 : 0) - (inL && !v.pressL ? 1 : 0);
    if (dir && g.state === 'play' && !g.tilted) {
      if (v.skill) { v.skill.cursor = EXIT_IDS[(EXIT_IDS.indexOf(v.skill.cursor) + dir + 3) % 3]; g.sfx.play('targetLit', 0.5); }
      else { const s = v.shields; v.shields = dir > 0 ? [s[2], s[0], s[1]] : [s[1], s[2], s[0]]; }
    }
    v.pressL = inL; v.pressR = inR;
    if (v.skill && g.time > v.skill.until) v.skill = null;
    if (v.eggReset && g.time > v.eggReset && !g.balls.some((b) => b.x > 125 && b.x < 262 && b.y > 520 && b.y < 612)) {
      v.eggReset = null;
      for (const id of EGG_IDS) { g.el[id].down = false; g.el[id].active = true; }
      g.sfx.play('railOpen', 0.6);
    }
  },

  hit(g, el, ball) {
    const v = g.vars;
    switch (el.kind) {
      case 'bumper': {
        v.popT = (v.popT || []).filter((t) => g.time - t < 3); v.popT.push(g.time);
        const n = v.popT.length, tired = n > 7;   // a long rattle between the bowls pays less and is pushed down and out
        if (!g.tilted) {
          v.stats.bowls++; g.addScore(tired ? T.pts.bumperTired : T.pts.bumper); addHoard(g, tired ? T.hoard.bumperTired : T.hoard.bumper);
          fx(g, 'bowl', { x: FIRE[el.id][0], y: FIRE[el.id][1] });
        }
        const sp = Math.hypot(ball.vx, ball.vy) || 1, bias = tired ? 0.85 : n > 4 ? 0.6 : 0.3, k = tired ? 0.6 : n > 4 ? 0.8 : 1;
        let dx = ball.vx / sp, dy = ball.vy / sp;
        if (dy < 0) dy *= 1 - bias;
        dy += bias;
        // a throw that would fall straight between the flippers is turned toward the nearer one
        if (T.bumperSteer && dy > 0) {
          const fall = 1050 - ball.y, x = ball.x + dx / dy * fall, off = x - CX;
          if (Math.abs(off) < 60) dx += ((off < 0 ? -60 : 60) - off) / fall * dy * T.bumperSteer;
        }
        const m = Math.hypot(dx, dy) || 1;
        ball.vx = dx / m * sp * k; ball.vy = dy / m * sp * k;
        break;
      }
      case 'sling': g.addScore(T.pts.sling); break;
      case 'target': if (SIDES[el.id] && !g.tilted) sideHit(g, el, ball); break;
      case 'drop': if (EGG[el.id]) eggHit(g, ball); break;
      default: break;
    }
  },

  rollover(g, s, b) {
    const v = g.vars;
    if (g.tilted) return;
    const lane = { outL: 0, inL: 1, inR: 1, outR: 2 }[s.id];
    if (lane !== undefined) {
      if (b.vy <= 0) return;
      g.addScore(s.id[0] === 'i' ? T.pts.inlane : T.pts.outlane);
      return shield(g, lane);
    }
    if (b.vy <= 0) return;
    if (s.id === 'kickL' && v.kickL) { v.kickL = false; kickback(g, b, 'L'); }
    else if (s.id === 'kickR' && v.kickR) { v.kickR = false; kickback(g, b, 'R'); }
  },

  hole(g, hole, b) {
    if (hole.id === 'drainL' || hole.id === 'drainR') { g.drain(b); return true; }
    return false;
  },

  rampComplete(g, r, b) {
    const v = g.vars;
    if (r.id === 'launch') return outOfDen(g, b);
    if (g.tilted) { if (HOLES[r.id]) throwBack(g, b, r.id, T.hold.quick); return; }
    v.skill = null;
    shotMade(g, r.id, b);
  },

  restore(g) {
    const v = g.vars;
    v.multiball = false; v.battle = null; v.jackpot = T.jackpot; v.superLit = false; v.jacks = 0; v.popT = [];
    v.hoard = clampN(v.hoard, T.hoard.base, T.hoard.max, T.hoard.base); v.hoardFull = v.hoard >= T.hoard.max;
    v.locks = Math.floor(clampN(v.locks, 0, T.locks - 1, 0)); v.wake = Math.floor(clampN(v.wake, 0, T.wake - 1, 0));
    v.shields = [0, 1, 2].map((i) => !!v.shields?.[i]);
    v.wiz = v.wiz?.phase === 'wait' ? newWiz() : null;
    if (!v.wiz && runeCount(v) >= 12) v.runes = {};
    if (v.eggReset) v.eggReset = 1.2;
  },

  multiballEnd(g) {
    const v = g.vars;
    if (!v.multiball) return;
    v.multiball = false; v.jackpot = T.jackpot; v.superLit = false; v.jacks = 0;
    g.message(['SIEGE MULTIBALL', 'OVER'], 1.8, { prio: 4 });
  },

  ballOver(g, last) {
    const v = g.vars;
    v.battle = null;
    if (last || v.wiz?.phase !== 'wait') v.wiz = null;
  },

  bonus(g) {
    const s = g.vars.stats, n = runeCount(g.vars);
    return [
      { label: 'Shots', n: s.shots, value: s.shots * 25000 },
      { label: 'Hoard stolen', n: s.steals, value: s.steals * 100000 },
      { label: 'Runes', n, value: n * 20000 },
      { label: "Dragon's Eggs", n: s.eggs, value: s.eggs * 50000 },
      { label: 'Fire bowls', n: s.bowls, value: s.bowls * 1000 },
    ].filter((i) => i.value > 0);
  },

  // game over: the goals this game came closest to
  nearMiss(g) {
    const v = g.vars, s = g.stats, out = [], n = runeCount(v), mc = s.maxCombo || 0;
    const L = (t) => '\u2068' + t + '\u2069', more = (k, one, many) => (k === 1 ? one : 'עוד ' + k + ' ' + many);
    if (n) out.push({ pct: n / 12, text: `${more(12 - n, 'עוד רונה אחת', 'רונות')} ל-${L('THE GOLDEN HOARD')} (${L(n + '/12')})` });
    if (!s.multiballs) out.push({ pct: v.locks / T.locks, text: `${more(T.locks - v.locks, 'עוד נעילה אחת', 'נעילות')} ל-${L('Siege Multiball')} (${L(v.locks + '/' + T.locks)})` });
    if (!s.battles) out.push({ pct: v.wake / T.wake, text: `${more(T.wake - v.wake, 'עוד כניסה אחת', 'כניסות')} למערה והדרקון מתעורר (${L(v.wake + '/' + T.wake)})` });
    if (mc >= 2 && mc < T.comboRush) out.push({ pct: mc / T.comboRush, text: `${more(T.comboRush - mc, 'עוד מטרה אחת', 'מטרות')} ל-${L('FIRESTORM')} (${L('x' + mc)})` });
    return out.filter((o) => o.pct > 0 && o.pct < 1).sort((a, b) => b.pct - a.pct).slice(0, 2);
  },

  summary(g) {
    const s = g.stats;
    return [
      ['רמפות, מסלול ומאורות', s.shots || 0], ['שוד המטמון', s.steals || 0], ['קרבות דרקון', (s.slays || 0) + ' / ' + (s.battles || 0)],
      ['Multiball', s.multiballs || 0], ['ג׳קפוטים', s.jackpots || 0], ['קומבו', s.maxCombo ? 'x' + s.maxCombo : '-'],
      ['מכפיל מקסימלי', (s.maxMult || 1) + 'X'], ['רונות', s.runes || 0],
      ...(s.wizards ? [['THE GOLDEN HOARD', s.wizards], ['Grand', s.grands || 0]] : []),
    ];
  },
};

const CAVE_AT = { x: 416, y: 340 }, MOUTH_AT = { x: 404, y: 203 };

// the launched ball waits behind the dragon for a moment, then comes out of the marked exit
function outOfDen(g, b) {
  const v = g.vars, sk = v.skill, out = sk && sk.target ? sk.target : EXIT_IDS[Math.floor(Math.random() * 3)], E = EXITS[out];
  g.holdBall(b, { holdX: DEN.x, holdY: DEN.y, hidden: true }, sk ? T.skillHold : 0.35, () => ({ x: E.x, y: E.y, vx: E.vx + (Math.random() - 0.5) * 40, vy: E.vy }), () => {
    fx(g, 'exit', E);
    if (!sk || v.skill !== sk) return;
    v.skill = null;
    if (sk.cursor === sk.target && !g.tilted) {
      const pts = g.addScore(T.skill, { x: E.x, y: E.y });
      g.event('skillShot'); fx(g, 'skill');
      g.message(['SKILL SHOT', fmt(pts)], 2, { prio: 6, blink: true, color: GREEN });
    } else g.message(['MISSED', 'SKILL SHOT'], 1.2, { prio: 2 });
  });
}
// keep the ball inside a hole, then throw it to a flipper
function throwBack(g, b, id, secs, then) {
  const h = HOLES[id];
  g.holdBall(b, { holdX: h.x, holdY: h.y, hidden: true }, secs, h.out, (q) => {
    fx(g, id === 'cave' ? 'caveEject' : 'eject', q); then?.(q);
  });
}

// ---- every completed shot comes through here ----
function shotMade(g, id, b) {
  const v = g.vars, S = SHOTS[id], isHole = !!HOLES[id];
  fx(g, 'shot');
  if (g.practice) { g.addScore(T.pts[id], b); if (isHole) throwBack(g, b, id, T.hold.quick); return; }
  v.stats.shots++; g.stat('shots');
  const pts = g.addScore(T.pts[id], b);
  let hold = T.hold[id] || 0, said = false;
  if (wizLive(v)) { wizShot(g, id); hold = T.hold.quick; said = true; }
  else if (v.battle) { said = battleShot(g, id); hold = Math.min(hold, 0.6); }
  else if (v.multiball) { siegeShot(g, id, b); hold = 0.5; said = true; }
  else {
    if (id !== 'cave') addHoard(g, T.hoard.shot);
    if (id === 'cave') { hold = caveVisit(g); said = true; }
    else if (id === 'castle') { const r = castleVisit(g, b); if (r === 'siege') return; hold = r.hold; said = r.said; }
    else if (id === 'pit') { mystery(g); said = true; }
    else if (id === 'tower' && !v.lockLit) { lightLock(g, 'TOWER SIGNAL'); said = true; }
  }
  if (!wizLive(v)) { said = fireball(g, id, b, hold) || said; if (!v.battle && !v.multiball) lightRune(g, id); }
  if (!said) g.message([S.name, fmt(pts)], 1.3, { prio: 2 });
  if (isHole) throwBack(g, b, id, hold);
}

// ---- THE HOARD and the sleeping dragon ----
function addHoard(g, n) {
  const v = g.vars; if (g.tilted || g.practice) return;
  if (n >= MOTION.hoardPop.from && v.hoard < T.hoard.max) v.popHoardT = g.time;
  v.hoard = Math.min(T.hoard.max, v.hoard + n);
  if (v.hoard >= T.hoard.max && !v.hoardFull) { v.hoardFull = true; g.message(['THE HOARD IS FULL', 'STEAL IT NOW'], 2.2, { prio: 5, blink: true, color: GOLD }); }
}
function takeHoard(g) { const v = g.vars, h = v.hoard; v.hoard = T.hoard.base; v.hoardFull = false; return h; }
function caveVisit(g) {
  const v = g.vars;
  if (++v.wake >= T.wake) return battleStart(g);
  const pts = g.addScore(takeHoard(g), { x: 420, y: 400 }, true);
  v.stats.steals++; g.stat('steals'); g.event('steal');
  v.stealT = g.time; fx(g, 'steal', CAVE_AT);
  g.message(['HOARD STOLEN', fmt(pts)], 2, { prio: 5, color: GOLD });
  g.after(2, () => { if (v.wake === T.wake - 1 && !v.battle && g.state === 'play') g.message(['THE DRAGON STIRS', 'ONE MORE WAKES IT'], 1.6, { prio: 2, color: FLAME }); });
  return T.hold.cave;
}

// ---- DRAGON BATTLE: three strikes, then the cave ----
function battleStart(g) {
  const v = g.vars, B = T.battle;
  v.wake = 0; v.battle = { hits: 0, left: B.secs, age: 0, won: 0, lit: [], end: 0 };
  battleLight(g, null);
  g.stat('battles'); g.event('battle');
  // a growl from the dark first, then the roar
  fx(g, 'rumble', null);
  g.after(B.growl, () => {
    if (!v.battle || g.tilted) return;
    fx(g, 'wake'); g.message(['THE DRAGON WAKES', 'STRIKE THE LIT SHOTS'], B.intro, { blink: true, prio: 8, color: FLAME });
  });
  g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + B.intro + B.save);
  return B.intro;
}
function battleLight(g, not) {
  const q = g.vars.battle, pool = STRIKE_SHOTS.filter((id) => id !== not);
  q.lit = [];
  while (q.lit.length < T.battle.lit) q.lit.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  // one shot for each flipper, so there is always something to aim at
  const left = (id) => id === 'lava' || id === 'castle';
  if (q.lit.every(left) || !q.lit.some(left)) q.lit[1] = left(q.lit[0]) ? pool.find((id) => !left(id)) : pool.find(left) || q.lit[1];
}
function battleShot(g, id) {
  const v = g.vars, q = v.battle, B = T.battle, at = SHOTS[id];
  if (q.end || !q.lit.includes(id)) return false;
  if (id === 'cave') {
    const h = takeHoard(g), pts = g.addScore(B.slay + h, { x: 420, y: 400 }, true);
    q.won += pts; q.end = g.time; q.slain = true; q.lit = []; v.stats.steals++;
    g.stat('slays'); g.event('slay');
    v.stealT = v.hurtT = g.time; fx(g, 'slay', MOUTH_AT);
    g.message(['DRAGON SLAIN', fmt(pts)], 2.8, { blink: true, prio: 9, color: GOLD });
    return true;
  }
  const pts = g.addScore(B.strikes[q.hits], at, true); q.won += pts; q.hits++;
  g.event('strike'); v.hurtT = g.time; fx(g, 'strike', MOUTH_AT, q.hits);
  if (q.hits >= B.strikes.length) {
    q.lit = ['cave']; q.left = Math.max(q.left, B.slayMin);
    fx(g, 'slayLit'); g.message(['SLAY THE DRAGON', 'SHOOT THE CAVE'], 2, { blink: true, prio: 7, color: GOLD });
  } else { battleLight(g, id); g.message(['STRIKE ' + q.hits, fmt(pts)], 1.5, { prio: 7, color: FLAME }); }
  return true;
}
function battleUpdate(g, dt) {
  const v = g.vars, q = v.battle, B = T.battle;
  if (g.tilted) { v.battle = null; return; }
  q.age += dt;
  if (q.end) { if (g.time - q.end > B.summary) v.battle = null; return; }
  if (g.balls.some(onTable) && q.left > 0) {
    const was = Math.ceil(q.left); q.left = Math.max(0, q.left - dt);
    if (Math.ceil(q.left) < was && was <= B.warn + 1 && q.left > 0) fx(g, 'tick');
  }
  // time is up: a ball already riding to a lit shot may still finish
  if (q.left <= 0 && !g.balls.some((b) => b.ride && !b.ride.back && q.lit.includes(b.ride.ramp.id))) {
    q.end = g.time; q.lit = [];
    fx(g, 'timeUp'); g.message(['THE DRAGON SLEEPS', q.won ? fmt(q.won) : 'NO TREASURE'], 2, { prio: 6, color: FLAME });
  }
}

// ---- DRAGON'S EGG, the castle's locks and SIEGE MULTIBALL ----
function eggHit(g, b) {
  const v = g.vars, all = EGG_IDS.every((id) => g.el[id].down);
  if (all && !v.eggReset) v.eggReset = g.time + 1.2;
  if (g.tilted) return;
  g.addScore(T.pts.drop, b); addHoard(g, T.hoard.drop);
  if (!all) return;
  v.stats.eggs++; g.addScore(T.pts.egg, b); g.event('egg'); g.stat('eggs');
  fx(g, 'egg', { x: 154, y: 470 });
  if (v.multiball) { addJackpot(g, b); return; }
  if (!v.lockLit) lightLock(g, "DRAGON'S EGG");
  else { addHoard(g, T.pit.hoard); g.message(["DRAGON'S EGG", 'HOARD +' + fmt(T.pit.hoard)], 1.6, { prio: 3, color: GOLD }); }
}
function lightLock(g, why) {
  const v = g.vars; v.lockLit = true; v.charge = 0;
  if (v.battle || wizLive(v)) return;          // the lock waits quietly for the end of the fight
  fx(g, 'lockLit');
  g.message([why, 'LOCK IS LIT'], 1.8, { prio: 4, color: ICE });
}
function castleVisit(g, b) {
  const v = g.vars, at = { x: 545, y: 690 };
  if (!v.lockLit) {
    if (++v.charge >= T.charge) g.after(T.hold.castle, () => { if (!v.multiball && !v.lockLit) lightLock(g, 'THE GATE OPENS'); });
    return { hold: T.hold.castle, said: false };
  }
  v.charge = 0; v.locks++; v.lockLit = false;
  fx(g, 'lock');
  g.addScore(T.lockPts, at); g.event('lock');
  if (v.locks >= T.locks) { v.locks = 0; siegeStart(g, b); return 'siege'; }
  g.message(['BALL ' + v.locks + ' LOCKED', T.locks - v.locks + ' TO SIEGE'], 1.8, { prio: 5, color: ICE });
  return { hold: T.hold.lock, said: true };
}
function siegeStart(g, b) {
  const v = g.vars;
  v.multiball = true; v.jackpot = T.jackpot; v.jacks = 0; v.superLit = false; v.combo = { last: null, t: -99, n: 0 };
  lightRune(g, 'castle');
  g.stat('multiballs'); g.event('multiball');
  fx(g, 'siege');
  g.message(['SIEGE', 'MULTIBALL'], 2.6, { blink: true, prio: 8, color: FLAME });
  throwBack(g, b, 'castle', 1.8);
  for (let i = 0; i < 2; i++) g.scheduleBall(2.6 + i * 0.9, () => {
    if (!v.multiball) return;
    const o = HOLES[i ? 'pit' : 'cave'].out(); g.addBall(o.x, o.y, o.vx, o.vy);
    fx(g, 'siegeBall', o);
  });
  g.ballSaveUntil = g.time + T.mbSave;
}
function siegeShot(g, id, b) {
  const v = g.vars, at = SHOTS[id];
  if (id === 'cave' && v.superLit) {
    const pts = g.addScore(v.jackpot * T.superMult, { x: 420, y: 400 }, true);
    v.superLit = false; v.jacks = 0; g.event('superJackpot'); g.event('jackpot'); g.stat('jackpots');
    v.hurtT = g.time; fx(g, 'superJackpot', CAVE_AT);
    g.message(['SUPER JACKPOT', fmt(pts)], 2.4, { blink: true, prio: 8, color: GOLD });
  } else if (id === 'tower' || id === 'lava') {
    const pts = g.addScore(v.jackpot, at, true); v.jackpot = Math.min(T.jackpotMax, v.jackpot + T.jackpotStep);
    v.jacks++; g.event('jackpot'); g.stat('jackpots');
    fx(g, 'jackpot', at);
    g.message(['JACKPOT', fmt(pts)], 2, { blink: true, prio: 7, color: GOLD });
    if (v.jacks >= T.superAfter && !v.superLit) { v.superLit = true; fx(g, 'slayLit'); g.message(['SUPER JACKPOT', 'DRAGON CAVE'], 2, { prio: 6, color: GOLD }); }
  } else addJackpot(g, b);
}
function addJackpot(g, b) {
  const v = g.vars, was = v.jackpot; v.jackpot = Math.min(T.jackpotMax, was + T.jackpotAdd);
  g.popup(b.x, b.y - 30, v.jackpot > was ? 'JACKPOT +' + T.jackpotAdd / 1000 + 'K' : 'JACKPOT MAX', { color: GOLD, size: 18 });
}

// ---- DUNGEON PIT: a mystery award that is always worth something right now ----
function mystery(g) {
  const v = g.vars, L = ['hoard', 'points', 'save'];
  if (!v.lockLit) L.push('lock', 'lock');
  if (g.mult < T.maxMult) L.push('mult');
  if (!v.kickL || !v.kickR) L.push('kick', 'kick');
  if (!v.wiz && runeCount(v) < 11) L.push('rune');
  const pool = L.filter((k) => k !== v.pitLast), k = pool[Math.floor(Math.random() * pool.length)], say = (t, c = GOLD) => g.message(['DUNGEON PIT', t], 1.8, { prio: 5, color: c });
  v.pitLast = k; g.event('mystery'); fx(g, 'mystery');
  if (k === 'hoard') { addHoard(g, T.pit.hoard); say('HOARD +' + fmt(T.pit.hoard)); }
  else if (k === 'points') say(fmt(g.addScore(T.pit.points, SHOTS.pit, true)));
  else if (k === 'save') { g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time) + T.pit.save; say('BALL SAVE ' + T.pit.save + ' SECONDS', GREEN); }
  else if (k === 'lock') { say('LOCK IS LIT', ICE); v.lockLit = true; v.charge = 0; }
  else if (k === 'mult') { say('MULTIPLIER ' + (g.mult + 1) + 'X'); raiseMult(g, null); }
  else if (k === 'kick') { v.kickL = v.kickR = true; say('KICKBACKS READY', FLAME); }
  else { const i = [0, 2, 4, 6, 8, 10, 1, 3, 5, 7, 9, 11].find((n) => !v.runes[n]); litRune(g, i); say('A FREE RUNE', RUNE); }
}

// ---- FIREBALL combo: a different shot within the window ----
function fireball(g, id, b, hold) {
  const v = g.vars, c = v.combo;
  if (!COMBO_SHOTS.includes(id)) return false;
  const go = c.last && c.last !== id && g.time - c.t < T.comboWindow;
  c.n = go ? c.n + 1 : 0; c.last = id; c.t = g.time + (HOLES[id] ? hold : 0);   // the clock waits while the ball is inside the cave
  if (!go) return false;
  const step = c.n + 1; let pts = g.addScore(Math.min(T.comboMax, T.comboStep * c.n), { x: b.x, y: b.y + 30 }, true);
  g.stats.maxCombo = Math.max(g.stats.maxCombo || 0, step);
  g.event('combo'); fx(g, step >= T.comboRush ? 'firestorm' : 'combo');
  g.popup(b.x, b.y - 40, 'FIREBALL x' + step, { color: FLAME, size: 24, life: 1.5 });
  if (step >= T.comboRush) {
    pts += g.addScore(T.comboRushPts, b, true); g.event('firestorm'); 
    g.message(['FIRESTORM', fmt(pts)], 2.2, { blink: true, prio: 7, color: FLAME });
  } else g.message(['FIREBALL x' + step, fmt(pts)], 1.8, { prio: 5, color: FLAME });
  return true;
}

// ---- shields, kickbacks, side targets, multiplier ----
function shield(g, i) {
  const v = g.vars;
  if (v.shields[i]) return;
  v.shields[i] = true; fx(g, 'shieldLit'); addHoard(g, T.hoard.shield);
  if (!v.shields.every(Boolean)) return;
  v.shields = [false, false, false]; v.shieldT = g.time; g.event('shields');
  const was = v.kickL && v.kickR; v.kickL = v.kickR = true;
  raiseMult(g, was ? 'QUEST MAGIC FIRE' : 'KICKBACKS READY');
}
function sideHit(g, el, b) {
  const v = g.vars; if (g.practice) return;
  g.addScore(el.lit ? T.pts.side : T.pts.sideNew, b); addHoard(g, T.hoard.side);
  if (el.lit) return;
  el.lit = true; fx(g, 'shieldLit');
  if (!SIDE_IDS.every((id) => g.el[id].lit)) return;
  SIDE_IDS.forEach((id) => (g.el[id].lit = false));
  v.kickL = v.kickR = true; g.addScore(T.pts.sides, b); g.event('sides'); fx(g, 'sides');
  if (!v.multiball && !v.battle && !wizLive(v) && !v.lockLit) lightLock(g, 'KICKBACKS READY');
  else g.message(['KICKBACKS READY', '+' + fmt(T.pts.sides * g.mult)], 1.8, { prio: 4, color: FLAME });
}
function raiseMult(g, why) {
  if (g.mult >= T.maxMult) { const p = g.addScore(100000); if (why) g.message([why, fmt(p)], 1.8, { prio: 4 }); return; }
  g.mult++;
  fx(g, 'mult');
  if (why) g.message([why, 'MULTIPLIER ' + g.mult + 'X'], 2, { prio: 4, color: GOLD });
}
function kickback(g, b, side) {
  const L = side === 'L';
  g.event('kickback');
  b.x = L ? 54 : 624; b.y = 940; b.vx = 0; b.vy = -2100; b.kickTurn = { y: 824, dx: L ? 1 : -1 };
  g.vars.kickFlash = { side, t: g.time };
  fx(g, 'kick');
  g.message(['DRAGON FIRE', 'BALL SAVED'], 1.5, { prio: 5, color: FLAME });
}

// ---- THE WHEEL OF RUNES ----
function litRune(g, i) {
  const v = g.vars; v.runes[i] = true; v.runeT = g.time; v.runeI = i;
  g.stat('runes'); g.event('rune'); fx(g, 'rune', { x: RUNES[i][0], y: RUNES[i][1] });
  g.popup(RUNES[i][0], RUNES[i][1] - 24, 'RUNE ' + runeCount(v) + '/12', { color: RUNE, size: 16, life: 1.3 });
  if (runeCount(v) < 12) return;
  v.wheels++;
  const pts = g.addScore(T.runePts, WHEEL, true);
  g.event('runesDone'); fx(g, 'runes');
  g.message(['THE RUNES AWAKEN', fmt(pts)], T.wiz.intro, { blink: true, prio: 8, color: RUNE });
  v.wiz = newWiz();
}
// the rune a shot would light now (-1 = none)
function runeOf(v, id) {
  const a = SHOTS[id].rune;
  return !v.runes[a] ? a : !v.runes[a + 1] && SHOT_IDS.every((k) => v.runes[SHOTS[k].rune]) ? a + 1 : -1;   // the second round opens when every shot has its first rune
}
function lightRune(g, id) {
  const v = g.vars, i = v.wiz ? -1 : runeOf(v, id);   // the wheel rests until the golden hoard is over
  if (i >= 0) litRune(g, i);
}

// ---- THE GOLDEN HOARD: 45 seconds, six lit shots, lost balls come back ----
// phases: wait (a multiball or a battle is on, or the ball was lost) -> intro -> on -> end
const newWiz = () => ({ phase: 'wait', at: 0, left: T.wiz.secs, age: 0, won: 0, got: {} });
function wizShot(g, id) {
  const v = g.vars, z = v.wiz, at = SHOTS[id];
  if (z.phase !== 'on' || z.got[id]) return;
  z.got[id] = true;
  const n = Object.keys(z.got).length, grand = n === SHOT_IDS.length, pts = g.addScore(T.wiz.shot + (grand ? T.wiz.grand : 0), at, true);
  z.won += pts; g.event('wizShot');
  if (grand) {
    g.stat('grands'); g.event('grand');
    fx(g, 'grand', at);
    g.message(['THE GOLDEN HOARD', fmt(pts)], 3, { blink: true, prio: 9, color: GOLD });
    wizEnd(g, true); return;
  }
  fx(g, 'treasure', at, n);
  g.message(['TREASURE ' + n + '/6', fmt(pts)], 1.2, { prio: 7, color: GOLD });
  if (z.left <= 0) wizEnd(g);
}
function wizEnd(g, quiet) {
  const z = g.vars.wiz; z.phase = 'end'; z.age = 0;
  g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + T.wiz.saveAfter);
  if (!quiet) fx(g, 'timeUp');
  g.message(['THE GOLDEN HOARD', 'TOTAL ' + fmt(z.won)], T.wiz.summary, { prio: 7, color: GOLD });
}
function wizUpdate(g, dt) {
  const v = g.vars, z = v.wiz, Z = T.wiz, table = g.balls.some(onTable);
  if (z.phase === 'wait') {
    if (v.multiball || v.battle) z.at = g.time + Z.afterMb;
    else if (!g.tilted && table && g.time >= z.at) {
      z.phase = 'intro'; z.age = 0; v.runes = {}; v.combo = { last: null, t: -99, n: 0 };
      g.stat('wizards'); g.event('goldenHoard'); fx(g, 'hoardOpen');
      g.message(['THE GOLDEN HOARD', 'ALL SHOTS ARE LIT'], Z.intro, { blink: true, prio: 8, color: GOLD });
    }
    return;
  }
  if (g.tilted) { v.wiz = null; return; }
  z.age += dt;
  if (z.phase === 'end') { if (z.age >= Z.summary) v.wiz = null; return; }
  g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + 0.5);       // no ball is lost while the mode is on
  if (z.phase === 'intro') { if (z.age >= Z.intro) { z.phase = 'on'; g.message([Z.secs + ' SECONDS'], 1.2, { prio: 7, color: RED }); } return; }
  if (table && z.left > 0) {
    const was = Math.ceil(z.left); z.left = Math.max(0, z.left - dt);
    if (Math.ceil(z.left) < was && was <= Z.warn + 1 && z.left > 0) fx(g, 'tick');
  }
  if (z.left <= 0 && !g.balls.some((b) => b.ride && !b.ride.back && SHOTS[b.ride.ramp.id] && !z.got[b.ride.ramp.id])) wizEnd(g);
}

// ---------------------------------------------------------------------------
//  Artwork: the picture + light / animation overlays
// ---------------------------------------------------------------------------
const FLAMES = [...Object.values(FIRE), [155, 895], [521, 895], [36, 615], [181, 62]];
const LAMPS = [...RUNES, ...Object.values(SHOTS).map((s) => [s.x, s.y]), ...Object.values(FIRE), ...WAKE_LAMP, ...LOCK_LAMP, ...Object.values(EGG_LAMP), ...MULT_LAMP, ...SHIELD_LAMP, ...Object.values(SIDE_ART),
  [155, 895], [521, 895], [52, 855], [108, 838], [566, 838], [624, 855], [256, 716], [285, 571], [471, 672], [237, 641], [675, 145], [65, 480], [654, 470], MOUTH, [340, 1092], [620, 60], [575, 60]];
const SHOW_COL = { dragon: '255,130,50', hoard: '255,215,90', siege: '150,205,255', combo: '255,170,80', mult: '255,215,90', runes: '190,150,255', bonus: '255,200,110' };

function showLevel(s, x, y, t) {
  const p = t - s.t0, fade = Math.min(1, (s.until - t) * 2);
  const wave = (cx, cy, v = 900) => Math.max(0, 1 - Math.abs(Math.hypot(x - cx, y - cy) - (p * v) % v) / 90);
  let a = 0;
  switch (s.name) {
    case 'dragon': a = wave(...MOUTH, 1000); break;
    case 'hoard': a = wave(WHEEL.x, WHEEL.y); break;
    case 'siege': a = wave(590, 650); break;
    case 'runes': a = Math.sin(Math.atan2(y - WHEEL.y, x - WHEEL.x) * 2 + p * 10) > 0.2 ? 1 : 0.1; break;
    case 'combo': a = Math.sin(x / 50 + p * 16 * (Math.floor(p * 2) % 2 ? 1 : -1)) > 0.2 ? 1 : 0; break;
    case 'mult': a = Math.max(0, 1 - Math.abs(y - (1050 - p * 900)) / 110); break;
    default: a = Math.sin(p * 9 + x / 80 + y / 120) > 0.4 ? 0.8 : 0.15; break;
  }
  return a * fade;
}

function drawStatic(ctx, g) {
  ctx.fillStyle = '#080503'; ctx.fillRect(0, 0, W, H);
  if (g.assets.playfield) ctx.drawImage(g.assets.playfield, 0, 0, W, H);
}

let minLabel = 0;   // smallest text, in table units: about 11 px on the screen
let rising = [];    // the popups of this frame: a label behind one steps back, so only one text is read at a time
function label(ctx, x, y, s, col, size = 16) {
  size = Math.max(size, minLabel);
  const hw = String(s).length * size * 0.31, back = rising.some((p) => p.age < p.life * 0.75 && Math.abs(p.x - x) < p.hw + hw && Math.abs(p.y - p.age * 55 - y) < (p.size + size) * 0.45);
  ctx.globalAlpha = back ? 0.2 : 1;
  ctx.font = `bold ${size}px Impact, "Arial Black", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,8,0,0.9)'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
  ctx.globalAlpha = 1;
}
function ring(ctx, x, y, r, rgb, a, w = 4) { ctx.strokeStyle = `rgba(${rgb},${a})`; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, 7); ctx.stroke(); }
// the picture's own lit lamp, put back over the dimmed one (cells: 12 runes, then 3 shields)
function lamp(ctx, g, i, x, y, a) {
  const img = g.assets.lamps; if (!img || a <= 0.02) return;
  const c = img.height; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(img, i * c, 0, c, c, x - 30, y - 30, 60, 60); ctx.globalAlpha = 1;
}

function drawDynamic(ctx, g, t) {
  const v = g.vars, el = g.el, play = g.state === 'play' || g.state === 'ballEnd', calm = g.reduceFx;
  const slow = 0.45 + 0.35 * Math.sin(t * 4), fast = calm ? 0.6 + 0.25 * Math.sin(t * 4) : Math.sin(t * 12) > -0.2 ? 1 : 0.25;
  rising = g.popups;
  minLabel = Math.min(25, 11 / (g.pxPerUnit || 1));
  const z = v.wiz, wiz = wizLive(v), q = v.battle, fight = !!q && !q.end;
  // the golden hoard and the battle darken the table; the lit shots stay bright
  const dim = (z && z.phase !== 'wait' ? (z.phase === 'end' ? Math.max(0, 1 - z.age / 0.5) : z.phase === 'intro' ? Math.min(1, z.age / 0.4) : 1) * T.wiz.dark : 0) || (q ? (q.end ? 0 : Math.min(1, q.age)) * 0.22 : 0);
  if (dim > 0) { ctx.fillStyle = `rgba(8,3,6,${dim})`; ctx.fillRect(0, 0, W, H); }
  // fallen egg targets: a dark slot with an ember lip
  for (const id of EGG_IDS) {
    if (!el[id].down) continue;
    const P = EGG_ART[id];
    ctx.fillStyle = 'rgba(8,5,3,0.94)'; ctx.beginPath(); ctx.moveTo(...P[0]); ctx.lineTo(...P[1]); ctx.lineTo(...P[2]); ctx.lineTo(...P[3]); ctx.fill();
    ctx.strokeStyle = 'rgba(255,140,60,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(...P[3]); ctx.lineTo(...P[2]); ctx.stroke();
  }
  // earned runes and shields
  if (play) {
    const ph = z?.phase;
    for (let i = 0; i < 12; i++) {
      const new_ = v.runeI === i && g.time - v.runeT < 1.2;
      lamp(ctx, g, i, ...RUNES[i], ph === 'on' ? 0 : ph === 'intro' || ph === 'end' ? fast : new_ ? fast : v.runes[i] ? 1 : 0);
    }
    const all = g.time - (v.shieldT ?? -9) < 1.2;
    for (let i = 0; i < 3; i++) lamp(ctx, g, 12 + i, ...SHIELD_LAMP[i], all ? fast : v.shields[i] ? 1 : 0);
  }
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  // ---- the living picture: fires, pit coals, the dragon's breath, the beacon ----
  FLAMES.forEach(([x, y], i) => glow(ctx, x, y, i < 3 ? 46 : 32, '255,150,50', 0.16 + 0.08 * Math.sin(t * 9 + i * 2) + 0.06 * Math.sin(t * 21 + i)));
  glow(ctx, 141, 722, 46, '255,70,30', 0.2 + 0.1 * Math.sin(t * 2.2) + (g.balls.some((b) => b.held?.x === HOLES.pit.x) ? 0.5 : 0));
  glow(ctx, 425, 300, 46, '255,70,30', 0.18 + 0.1 * Math.sin(t * 1.7) + (g.balls.some((b) => b.held?.x === HOLES.cave.x) ? 0.5 : 0));
  glow(ctx, 591, 652, 26, '255,90,40', 0.2 + 0.1 * Math.sin(t * 2.6) + (g.balls.some((b) => b.held?.x === HOLES.castle.x) ? 0.6 : 0));
  const awake = fight || wiz ? 1 : v.multiball ? 0.6 : v.wake / T.wake * 0.7, breath = 0.5 + 0.5 * Math.sin(t * (1.2 + awake * 2));
  if (play) {
    for (const [x, y] of EYES) glow(ctx, x, y, 14, '255,210,60', awake * (0.6 + 0.4 * breath));
    glow(ctx, ...MOUTH, 30, '255,120,40', 0.12 + awake * 0.6 * breath);
    if (fight || wiz) for (let i = 0; i < (calm ? 3 : 8); i++) {   // a short tongue of fire from the mouth
      const p = (t * 1.6 + i / 8) % 1, k = Math.max(0, Math.sin(t * 1.4));
      glow(ctx, MOUTH[0] - 6 - p * 26, MOUTH[1] + p * 64, 10 + p * 26, p < 0.35 ? '255,230,140' : '255,110,30', k * (1 - p) * 0.75);
    }
  }
  const DH = MOTION.dragonHurt, hurt = DH.on ? Math.max(0, 1 - Math.abs(g.time - (v.hurtT ?? -9)) / DH.secs) : 0;
  if (hurt > 0) { for (const [x, y] of EYES) glow(ctx, x, y, 26, '255,60,30', hurt); glow(ctx, ...MOUTH, 50 + 50 * (1 - hurt), '255,170,70', hurt); }
  glow(ctx, 675, 145, 44, '255,170,40', v.multiball || fight || wiz ? 0.35 + 0.35 * Math.sin(t * 8) : 0.08);
  for (const [id, [x, y]] of Object.entries(FIRE)) { const f = el[id].flash; if (f > 0.03) { glow(ctx, x, y + 14, 74, '255,180,70', f); ring(ctx, BOWLS[id][0], BOWLS[id][1], 38 + (1 - f) * 18, '255,190,90', f, 3); } }
  for (const id of ['slingL', 'slingR']) {
    const s = el[id]; if (s.flash <= 0.05) continue;
    ctx.strokeStyle = `rgba(255,200,120,${s.flash})`; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
    glow(ctx, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 60, '255,150,60', s.flash * 0.6);
  }
  if (play) {
    for (const id of SIDE_IDS) { const s = el[id]; glow(ctx, ...SIDE_ART[id], 24, '255,190,80', s.lit ? 0.7 + 0.15 * Math.sin(t * 7) : Math.max(s.flash * 0.9, 0.06)); }
    for (const id of EGG_IDS) if (el[id].down) glow(ctx, ...EGG_LAMP[id], 24, '255,190,90', 0.8);
    glow(ctx, 154, 478, 44, '255,120,50', 0.1 + 0.06 * Math.sin(t * 2.4) + EGG_IDS.filter((id) => el[id].down).length * 0.13);
    LOCK_LAMP.forEach(([x, y], i) => glow(ctx, x, y, 28, '150,205,255', v.multiball ? fast * 0.6 : i < v.locks ? 0.85 : i === v.locks && v.lockLit ? slow * 0.6 : 0));
    glow(ctx, 237, 641, 34, '255,225,140', v.lockLit && !v.multiball && !fight && !wiz ? slow * 0.9 : 0);
    WAKE_LAMP.forEach(([x, y], i) => glow(ctx, x, y, 26, '255,120,50', fight ? fast * 0.8 : i < v.wake ? 0.85 : 0));
    MULT_LAMP.forEach(([x, y], i) => glow(ctx, x, y, 20, '255,215,90', i < g.mult - 1 ? 0.9 : 0));
    // kickbacks: loaded = the lane's shield glows
    const kf = v.kickFlash && g.time - v.kickFlash.t < 0.5 ? 1 - (g.time - v.kickFlash.t) / 0.5 : 0;
    for (const [side, x, y, on] of [['L', 52, 855, v.kickL], ['R', 624, 855, v.kickR]]) {
      if (kf && v.kickFlash.side === side) { glow(ctx, x, y + 60, 60, '255,150,60', kf); glow(ctx, x, y, 40, '255,240,200', kf); }
      if (!on) { ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = 'rgba(10,6,4,.72)'; ctx.beginPath(); ctx.ellipse(x, y + 2, 17, 20, 0, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'lighter'; }   // used: its painted lamp is out
      else glow(ctx, x, y, 30, '255,190,80', 0.35 + 0.2 * Math.sin(t * 5));
    }
    glow(ctx, 108, 838, 26, '255,230,170', el.inL.flash); glow(ctx, 566, 838, 26, '255,230,170', el.inR.flash);
  }
  // ---- what every shot is worth right now ----
  const lab = {}, comboOn = !wiz && v.combo.last && g.time - v.combo.t < T.comboWindow && g.time >= v.combo.t - 2.5;
  if (play) for (const id of SHOT_IDS) {
    const S = SHOTS[id]; let a = 0.12, text = '', col = BONE;
    if (wiz) { const lit = z.phase === 'on' && !z.got[id]; a = lit ? fast : 0; if (lit) { text = '1M'; col = GOLD; } }
    else if (q) { const lit = q.lit.includes(id); a = lit ? fast : 0; if (lit) { text = id === 'cave' ? 'SLAY' : 'STRIKE'; col = id === 'cave' ? GOLD : FLAME; } }
    else if (v.multiball) { const j = id === 'tower' || id === 'lava', s = id === 'cave' && v.superLit; a = j || s ? fast * 0.9 : 0.15; if (j || s) { text = s ? 'SUPER' : 'JACKPOT'; col = GOLD; } }
    else {
      const next = comboOn && COMBO_SHOTS.includes(id) && id !== v.combo.last;
      if (id === 'cave') { a = 0.25 + slow * 0.4; text = v.wake === T.wake - 1 ? 'WAKE IT' : 'STEAL'; col = v.wake === T.wake - 1 ? FLAME : GOLD; }
      if (id === 'castle' && v.lockLit) { a = slow; text = 'LOCK ' + (v.locks + 1); col = ICE; }
      if (id === 'pit') { a = 0.25; }
      if (next) { a = fast * 0.8; if (id !== 'cave') { text = 'x' + (v.combo.n + 2); col = FLAME; } }
    }
    if (!z && !q && !v.multiball && runeOf(v, id) >= 0) glow(ctx, S.x, S.y, 40, '170,110,255', 0.25 + 0.3 * Math.max(0, Math.sin(t * 2.5 + S.rune)));
    glow(ctx, S.x, S.y, 44, S.rgb, a); if (text) lab[id] = [text, col];
  }
  if (play && comboOn && !q && !v.multiball) for (const [x, y] of [[256, 716], [285, 571], [471, 672]]) glow(ctx, x, y, 28, '255,140,50', fast * 0.7);
  for (const r of g.builder.ramps) {
    if (r.id === 'launch' || r.flash <= 0.02) continue;
    const s = r.sensor; glow(ctx, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 42, '255,225,150', r.flash * 0.8);
  }
  const show = g.show || (g.state === 'ballEnd' ? { name: 'bonus', t0: 0, until: t + 9 } : null);
  if (show) {
    const rgb = SHOW_COL[show.name] || '255,215,120', k = calm ? 0.3 : 0.75;
    for (const [x, y] of LAMPS) { const a = showLevel(show, x, y, t); if (a > 0.05) glow(ctx, x, y, 34, rgb, a * k); }
  }
  ctx.restore();

  ctx.save();
  for (const id in lab) label(ctx, SHOTS[id].lx, SHOTS[id].ly, lab[id][0], lab[id][1], 17);
  // the middle of the wheel: the hoard, or the clock of a mode
  if (play && !g.tilted) {
    const { x, y } = WHEEL, clock = wiz ? z.left : fight ? q.left : null;
    if (clock !== null) {
      const warn = clock <= 10;
      label(ctx, x, y - 30, wiz ? 'TREASURE ' + Object.keys(z.got).length + '/6' : q.hits >= 3 ? 'SLAY!' : 'STRIKE ' + (q.hits + 1) + '/3', '#ffe9b0', 16);
      label(ctx, x, y + 4, String(Math.ceil(clock)), warn ? (Math.sin(t * 12) > 0 && !calm ? '#fff' : RED) : GOLD, 42);
    } else if (v.multiball) { label(ctx, x, y - 22, 'JACKPOT', '#ffe9b0', 15); label(ctx, x, y + 4, fmt(v.jackpot), GOLD, 24); }
    else {
      v.hoardShow = (v.hoardShow ?? v.hoard) + (v.hoard - (v.hoardShow ?? v.hoard)) * 0.18; if (Math.abs(v.hoard - v.hoardShow) < 60) v.hoardShow = v.hoard;
      label(ctx, x, y - 22, 'HOARD', '#ffe9b0', 15);
      const HP = MOTION.hoardPop, hp = HP.on && !calm ? Math.max(0, 1 - Math.abs(g.time - (v.popHoardT ?? -9)) / HP.secs) : 0;
      label(ctx, x, y + 4, fmt(Math.round(v.hoardShow / 100) * 100), v.hoardFull && Math.sin(t * 10) > 0 ? '#fff' : v.hoard >= 1_000_000 ? '#ff9a4a' : v.hoard >= 500_000 ? GOLD : BONE, 24 * (1 + HP.size * hp));
    }
  }
  // combo clock round the fireball
  if (play && comboOn && !q) {
    const left = Math.min(1, 1 - (g.time - v.combo.t) / T.comboWindow);
    if (left > 0) { ring(ctx, 256, 716, 24, '0,0,0', 0.55, 8); ctx.strokeStyle = left < 0.3 && Math.sin(t * 16) > 0 ? '#fff' : '#ffb04a'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(256, 716, 24, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); ctx.stroke(); }
  }
  // stolen coins on their way from the wheel to the cave
  const CF = MOTION.coinFlight, ct = g.time - (v.stealT ?? -9);
  if (CF.on && play && ct >= 0 && ct < CF.secs * 1.5) for (let i = 0; i < (calm ? 5 : CF.coins); i++) {
    const p = ct / CF.secs - i / CF.coins * 0.5; if (p <= 0 || p >= 1) continue;
    const e = p * p * (3 - 2 * p), x = WHEEL.x + (416 - WHEEL.x) * e + Math.sin(p * Math.PI) * ((i % 5) - 2) * 22, y = WHEEL.y + (350 - WHEEL.y) * e, w = Math.abs(Math.cos(t * 9 + i));
    ctx.fillStyle = '#7a4a10'; ctx.beginPath(); ctx.ellipse(x, y + 1.5, 7 * w + 2, 8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = i % 3 ? '#ffcf4a' : '#fff0b0'; ctx.beginPath(); ctx.ellipse(x, y, 6 * w + 1.5, 7, 0, 0, 7); ctx.fill();
  }
  // skill shot: green marker = where the ball comes out, red ring = the player's pick
  const sk = v.skill;
  if (sk && play) for (const id of EXIT_IDS) {
    const { mx, my } = EXITS[id], cur = sk.cursor === id, tar = sk.target === id;
    if (cur) { ring(ctx, mx, my, 25, '0,0,0', 0.6, 9); ring(ctx, mx, my, 25, tar ? '200,255,220' : '255,70,50', 1, 5); }
    if (tar) { const r = 13 + 4 * Math.sin(t * 14); ring(ctx, mx, my, r, '0,0,0', 0.6, 8); ring(ctx, mx, my, r, '90,255,150', 1, 5); }
  }
  const saveLeft = g.ballSaveUntil - g.time;
  if (play && saveLeft > 0) label(ctx, CX, 1136, wiz ? 'BALL SAVE' : 'BALL SAVE ' + Math.ceil(saveLeft), GREEN, 17);
  // plunger: an iron rod at the bottom of the shooter lane
  const P = g.table.plunger, py = P.restY + g.plunger.pull * P.maxPull, cx = (LANE_X0 + LANE_X1) / 2;
  ctx.fillStyle = '#26221e'; ctx.fillRect(cx - 4, py + 6, 8, Math.max(0, 1104 - py));
  const pg = ctx.createLinearGradient(LANE_X0, 0, LANE_X1, 0); pg.addColorStop(0, '#5a3c14'); pg.addColorStop(0.45, '#ffe6a0'); pg.addColorStop(1, '#4a3010');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(LANE_X0 + 6, py, LANE_X1 - LANE_X0 - 12, 9, 3) : ctx.rect(LANE_X0 + 6, py, LANE_X1 - LANE_X0 - 12, 9); ctx.fill();
  if (g.state === 'play' && g.ballInLane() && g.plunger.pull < 0.02 && Math.sin(t * 5) > 0) label(ctx, cx, P.restY - 50, '▲', GOLD, 18);
  ctx.restore();
}

// flippers: cut from the picture, turned around the physics pivot
const FLIP_ART = { flipL: { x0: 197, y0: 1015, px: 221, py: 1039 }, flipR: { x0: 362, y0: 1015, px: 456, py: 1039 } }, FLIP_ART_LEN = 81, FLIP_PX = 3;
function drawFlippers(ctx, g) {
  for (const f of g.flippers) {
    const img = g.assets[f.id], art = FLIP_ART[f.id], k = f.len / FLIP_ART_LEN;
    ctx.save(); ctx.translate(f.x, f.y);
    if (img) {
      const [tx, ty] = f.tip();   // soft shadow, no canvas filter (slow on Safari)
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineCap = 'round'; ctx.lineWidth = f.r0 * 1.9;
      ctx.beginPath(); ctx.moveTo(3, 8); ctx.lineTo(tx - f.x + 3, ty - f.y + 8); ctx.stroke();
      ctx.rotate((f.angle - f.rest) * (f.side === 'L' ? 1 : -1)); ctx.scale(k, k);
      const w = img.width / FLIP_PX, h = img.height / FLIP_PX, ox = art.x0 - art.px, oy = art.y0 - art.py;
      ctx.drawImage(img, ox, oy, w, h);
      if (f.hitGlow > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f.hitGlow * (f.hitGlowK || 0.5); ctx.drawImage(img, ox, oy, w, h); }
    } else { ctx.rotate((f.angle) * (f.side === 'L' ? 1 : -1)); ctx.fillStyle = '#eee'; ctx.fillRect(0, -9, f.len * (f.side === 'L' ? 1 : -1), 18); }
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// HERALD: recorded lines (tools/make_voice.py), picked by the message on the display
const VOICE_KEYS = ['welcome', 'game-over', 'ball-saved', 'danger', 'tilt', 'skill-shot', 'lock-lit', 'ball-locked', 'multiball', 'jackpot', 'super-lit', 'super-jackpot', 'stolen', 'hoard-full', 'stirs', 'wakes',
  'strike', 'slay-lit', 'slain', 'sleeps', 'combo-2', 'combo-3', 'combo-4', 'firestorm', 'runes', 'golden-hoard', 'grand', 'pit', 'kickback', 'multiplier'];
const VOICE_BY_TITLE = {
  'BALL SAVED': 'ball-saved', DANGER: 'danger', TILT: 'tilt', 'BALL 1 LOCKED': 'ball-locked', 'BALL 2 LOCKED': 'ball-locked', SIEGE: 'multiball', JACKPOT: 'jackpot', 'HOARD STOLEN': 'stolen', 'THE HOARD IS FULL': 'hoard-full',
  'THE DRAGON STIRS': 'stirs', 'THE DRAGON WAKES': 'wakes', 'STRIKE 1': 'strike', 'STRIKE 2': 'strike', 'SLAY THE DRAGON': 'slay-lit', 'DRAGON SLAIN': 'slain', 'THE DRAGON SLEEPS': 'sleeps',
  'FIREBALL x2': 'combo-2', 'FIREBALL x3': 'combo-3', 'FIREBALL x4': 'combo-4', FIRESTORM: 'firestorm', 'THE RUNES AWAKEN': 'runes', 'DUNGEON PIT': 'pit', 'DRAGON FIRE': 'kickback',
};
function voiceFor(lines) {
  const [a = '', b = ''] = lines || [];
  if (b === 'OVER' || a === 'TOTAL BONUS' || (a === 'TILT' && b)) return null;
  if (a === 'SKILL SHOT') return b.startsWith('MOVE') ? null : 'skill-shot';
  if (a === 'SUPER JACKPOT') return b === 'DRAGON CAVE' ? 'super-lit' : 'super-jackpot';
  if (a === 'THE GOLDEN HOARD') return b.startsWith('ALL') ? 'golden-hoard' : b.startsWith('TOTAL') ? null : 'grand';
  if (a === 'DUNGEON PIT') return 'pit';
  if (b === 'LOCK IS LIT') return 'lock-lit';
  if (b.startsWith('MULTIPLIER')) return 'multiplier';
  return VOICE_BY_TITLE[a] || null;
}

export default {
  id: 'golden-hoard',
  name: 'Golden Hoard',
  subtitle: "The Dragon's Castle",
  brand: { line1: 'GOLDEN', line2: 'HOARD', tag: "DRAGON'S CASTLE · PINBALL" },
  width: W, height: H,
  view: { y0: 0, y1: H },
  bounds: { x0: 14, x1: LANE_X1 + 4, y0: 0, y1: H },
  ballsPerGame: 3,
  drainY: 1118,
  physics: { gravity: 1750, ballRadius: 15, substepHz: 720, maxSpeed: 4600, drag: 0.05 },
  plunger: { x0: LANE_X0, x1: LANE_X1, restY: 1088, maxPull: 24, minSpeed: 1900, maxSpeed: 3500, autoFull: true },
  theme: { led: '#ffb43c', accent: '#ffcf7a', bg: '#0a0504', ballTint: '#ffb066' },
  assets: { playfield: ASSET('playfield.jpg'), hud: ASSET('hud-frame.jpg'), flipL: ASSET('flipL.png'), flipR: ASSET('flipR.png'), lamps: ASSET('lamps.png') },
  voice: Object.fromEntries(VOICE_KEYS.map((k) => [k, ASSET('voice/' + k + '.mp3')])),
  voiceFor,
  hud: {
    multLabel: (m) => 'MULTIPLIER ' + m + 'X',
    multName: 'MULTIPLIER',
    // the display shows the clock of a mode instead of the score
    idle: (g) => {
      const z = g.vars.wiz, q = g.vars.battle;
      if (z?.phase === 'on') return { text: `HOARD ${Object.keys(z.got).length}/6  ${Math.ceil(z.left)}`, color: z.left <= T.wiz.warn ? RED : GOLD };
      if (q && !q.end) return { text: `${q.hits >= 3 ? 'SLAY' : 'BATTLE'}  ${Math.ceil(q.left)}`, color: q.left <= T.battle.warn ? RED : FLAME };
      return null;
    },
    ballText: (n) => 'BALL ' + n,
    drawFrame: (c, w, h, assets) => { if (assets.hud) c.drawImage(assets.hud, 0, 0, w, h); else { c.fillStyle = '#1c1008'; c.fillRect(0, 0, w, h); } },
    frame: { w: 704, h: 180, display: [36, 30, 668, 160] },
  },
  help: [
    'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
    'כפתור LAUNCH בפינה הימנית התחתונה: לחיצה אחת משגרת בעוצמה מלאה',
    'כל פגיעה מגדילה את המטמון (HOARD). כניסה למערת הדרקון גונבת אותו, אבל בפעם השלישית הדרקון מתעורר',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
  ],
  rulesSheet: [
    ['המטמון (Hoard)', 'המספר שבמרכז הגלגל. הוא מתחיל ב-250,000 וגדל בכל פגיעה, עד 2,000,000. כניסה למערת הדרקון (באמצע, למעלה) גונבת אותו לניקוד והוא מתחיל מחדש. הוא נשמר בין כדורים.'],
    ['קרב הדרקון (Dragon Battle)', 'שתי הכניסות הראשונות למערה גונבות את המטמון. השלישית מעירה את הדרקון: 40 שניות, פגעו 3 פעמים במטרות שמסומנות STRIKE ‏(500,000 / 750,000 / 1,000,000), ואז היכנסו למערה: SLAY = ‏3,000,000 ועוד כל המטמון.'],
    ['נעילות ו-Siege Multiball', 'כשעל הטירה כתוב LOCK, כדור שנכנס אליה ננעל (הנעילה הראשונה כבר דולקת). כדי להדליק נעילה נוספת: הפילו את 3 המגנים שמתחת לביצת הדרקון, עלו ברמפת המגדל, היכנסו לטירה הסגורה, פגעו בכל 4 מטרות הצד או קבלו אותה בבור הצינוק. 3 נעילות = מולטיבול של 3 כדורים.'],
    ['Jackpot', 'במולטיבול, רמפת המגדל ורמפת הלבה = JACKPOT, מ-1,000,000 ועולה בכל פעם. אחרי 3 ג׳קפוטים נדלק SUPER JACKPOT במערה (כפול 2).'],
    ['קומבו כדור האש (Fireball)', 'המגדל, הלבה, המערה והמסלול ההיקפי: כל מטרה אחרת בתוך 9 שניות מהקודמת מוסיפה 250,000, ואז 500,000 וכן הלאה. הכי הרבה 1,000,000 לצעד. מ-x5 ‏= FIRESTORM, עוד 500,000 בכל פעם.'],
    ['גלגל הרונות', '12 רונות בשני סיבובים. בכל סיבוב פוגעים פעם אחת בכל אחת מ-6 המטרות: ' + SHOT_IDS.map((id) => SHOTS[id].he).join(' · ') + '. החץ של מטרה שמחכה לה רונה מהבהב בסגול. כל 12 = ‏3,000,000 ונפתח THE GOLDEN HOARD.'],
    ['THE GOLDEN HOARD', T.wiz.secs + ' שניות, וכל 6 המטרות דולקות: 1,000,000 לכל אחת. מי שמשלים את כולן מקבל עוד 10,000,000. כדור שנופל חוזר בחינם והשעון מחכה לו.'],
    ['בור הצינוק (Dungeon Pit)', 'פרס הפתעה: הגדלת המטמון, נעילה, ‎+1X, הגנה על הכדור, 500,000, רונה או טעינת ה-Kickbacks.'],
    ['QUEST · MAGIC · FIRE', 'המסלולים בתחתית מדליקים את שלושת המגנים. לחיצה על פליפר מזיזה את האורות. שלושתם = ‎+1X וטעינת שני ה-Kickbacks.'],
    ['Kickback', 'כדור שנופל במסלול החיצוני נורה חזרה למשחק, פעם אחת בכל צד. שניהם טעונים בתחילת כל כדור. 4 המטרות שבצדדים או שלושת המגנים טוענים אותם שוב.'],
    ['Skill Shot', 'בשיגור הכדור נעלם מאחורי הדרקון ויוצא מאחת משלוש יציאות. הסמן הירוק מראה מאיפה. הזיזו אליו את הטבעת האדומה עם הפליפרים לפני שהכדור יוצא = 500,000.'],
    ['Multiplier', 'עד 5X. הוא מכפיל את הניקוד הרגיל ואת הבונוס, אבל לא את המטמון, הקרב, הקומבו והג׳קפוטים. מתאפס בכל כדור.'],
    ['Ball Save', `ב-${T.ballSave} השניות הראשונות של כל כדור (ו-${T.mbSave} בתחילת Multiball) כדור שנופל חוזר.`],
    ['Nudge / Tilt', 'החלקה כלפי מעלה מנערת את השולחן. מד ה-TILT מתמלא; במלא הפליפרים כבים ואין בונוס.'],
  ],
  explainFor(e) {
    const id = e.id || '';
    if (EGG[id]) return { key: 'egg', title: 'ביצת הדרקון', text: 'הפילו את 3 המגנים: נעילה נדלקת בטירה' };
    if (SIDES[id]) return { key: 'side', title: 'מטרות צד', text: 'כל הארבע: טעינת שני ה-Kickbacks' };
    if (BOWLS[id]) return { key: 'bowl', title: 'קערת אש', text: 'כל פגיעה מוסיפה 5,000 למטמון' };
    if (SHOTS[id]) return { key: id, title: SHOTS[id].he, text: { cave: 'גונבת את המטמון. בפעם השלישית הדרקון מתעורר', castle: 'כשדולק LOCK הכדור ננעל. 3 = מולטיבול', pit: 'פרס הפתעה' }[id] || 'חלק מקומבו כדור האש ומגלגל הרונות' };
    if (id.startsWith('kick')) return { key: 'kick', title: 'Kickback', text: 'כשהמגן דולק, הכדור נורה חזרה למשחק' };
    if (id.startsWith('sling')) return { key: 'sling', title: 'סלינגשוט', text: 'הודף את הכדור' };
    return null;
  },
  practice: {
    serve: { L: { x: 108, y: 866, vy: 60 }, R: { x: 570, y: 866, vy: 60 } },
    targets: [
      { id: 'tower', name: 'Tower Ramp', flipper: 'R', event: 'ramp:tower', hint: 'פליפר ימני' },
      { id: 'lava', name: 'Lava Ramp', flipper: 'L', event: 'ramp:lava', hint: 'פליפר שמאלי' },
      { id: 'cave', name: 'Dragon Cave', flipper: 'L', event: 'ramp:cave', hint: 'פליפר שמאלי' },
      { id: 'castle', name: 'Castle', flipper: 'L', event: 'ramp:castle', hint: 'פליפר שמאלי' },
      { id: 'orbit', name: 'Orbit', flipper: 'R', event: 'ramp:orbit', hint: 'פליפר ימני' },
      { id: 'pit', name: 'Dungeon Pit', flipper: 'R', event: 'ramp:pit', hint: 'פליפר ימני' },
    ],
  },
  missions: [
    { id: 'steal', text: 'לגנוב את המטמון', event: 'steal' },
    { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
    { id: 'lock', text: 'לנעול כדור בטירה', event: 'lock' },
    { id: 'egg', text: 'להפיל את 3 המגנים של ביצת הדרקון', event: 'egg' },
    { id: 'combo', text: 'קומבו כדור האש', event: 'combo' },
    { id: 'tw3', text: '{n} רמפות מגדל בכדור אחד', event: 'ramp:tower', count: 3, scope: 'ball' },
    { id: 'pit', text: 'לקבל פרס בבור הצינוק', event: 'mystery' },
    { id: 'shields', text: 'להדליק QUEST · MAGIC · FIRE', event: 'shields' },
    { id: 'wake', text: 'להעיר את הדרקון', event: 'battle' },
    { id: 'mb', text: 'להפעיל Siege Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
    { id: 'slay', text: 'לנצח את הדרקון', event: 'slay' },
    { id: 'runes', text: 'להשלים את גלגל הרונות', event: 'runesDone' },
    { id: 'grand', text: 'לזכות ב-THE GOLDEN HOARD המלא', event: 'grand' },
    { id: 's5', text: '{s} נקודות במשחק', score: 5_000_000 },
    { id: 's20', text: '{s} נקודות במשחק', score: 20_000_000 },
  ],
  daily: [
    { id: 'steal', text: '{n} גניבות של המטמון במשחק אחד', event: 'steal', count: 2 },
    { id: 'tower', text: '{n} רמפות מגדל במשחק אחד', event: 'ramp:tower', count: 4 },
    { id: 'lava', text: '{n} רמפות לבה במשחק אחד', event: 'ramp:lava', count: 4 },
    { id: 'combo', text: '{n} קומבואים במשחק אחד', event: 'combo', count: 2 },
    { id: 'wake', text: 'להעיר את הדרקון', event: 'battle' },
    { id: 'mb', text: 'להפעיל Siege Multiball', event: 'multiball' },
    { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
    { id: 'egg', text: '{n} ביצי דרקון במשחק אחד', event: 'egg', count: 2 },
    { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
    { id: 's3', text: '{s} נקודות במשחק אחד', score: 3_000_000 },
    { id: 's8', text: '{s} נקודות במשחק אחד', score: 8_000_000 },
  ],
  // 2 = the fast score with drums
  musicLevel: (g) => (MOTION.battleMusic.on && (wizLive(g.vars) || (g.vars.battle && !g.vars.battle.end)) ? 2 : 0),
  build,
  rules,
  art: { drawStatic, drawDynamic, drawFlippers },
};
