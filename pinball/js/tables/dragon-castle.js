// Table definition: Dragon & Castle (artwork edition).
// Coordinates are pixels of assets/dragon-castle.jpg (704 x 1520), so every
// wall, flipper, bumper and ramp sits exactly on the painted artwork.
import { drawDynamicArt } from './dragon-castle-fx.js';

// outer loop: up the DRAWBRIDGE ramp, over the dragon, past the castle, down the TREASURY ramp
const LOOP = [[114, 880], [112, 780], [110, 690], [118, 612], [150, 560], [205, 520], [262, 496], [330, 484],
  [400, 484], [465, 492], [530, 522], [578, 568], [598, 620], [586, 700], [570, 780], [562, 880]];

const deg = (d) => (d * Math.PI) / 180;

// Guide rail ending flush on top of a flipper pivot (no bump between rail and flipper).
function guideTo(top, pivot, r0, rRail = 4) {
  const dx = pivot[0] - top[0], dy = pivot[1] - top[1], L = Math.hypot(dx, dy);
  let nx = dy / L, ny = -dx / L;          // normal pointing "up" the playfield
  if (ny > 0) { nx = -nx; ny = -ny; }
  return [pivot[0] + nx * (r0 - rRail), pivot[1] + ny * (r0 - rRail)];
}

const FL = { r0: 10, r1: 6, length: 84 };
const pivotL = [240, 1316], pivotR = [448, 1316];

const table = {
  id: 'dragon-castle',
  name: 'Dragon & Castle',
  width: 704,
  height: 1520,
  viewport: { x: 0, y: 252, w: 704, h: 1268 },  // the painted HUD at the top is replaced by the real one
  balls: 3,
  maxMultiplier: 6,
  ballSaveSeconds: 15,
  drainY: 1450,

  physics: { gravity: 1300, ballRadius: 11, maxSpeed: 2800, rollingFriction: 0.05, wallFriction: 0.08 },
  nudge: { side: 150, up: 180, tiltLimit: 3.2, decay: 0.55 },

  plunger: {
    rest: [642, 1408],
    zone: { x1: 620, x2: 668, y1: 1350, y2: 1425 },
    minSpeed: 700,
    maxSpeed: 1950,
    chargeTime: 0.9,
    pull: 0,
  },

  walls: [
    // Left side: outlane wall, torch alcove, up to the DRAWBRIDGE mouth
    { points: [[56, 1262], [56, 1130], [64, 1000], [86, 905], [86, 840]], r: 4 },
    // Left apron (under the flipper, feeds the outlane to the drain)
    { points: [[56, 1262], [243, 1396]], r: 4 },
    // Left inlane post + guide down onto the flipper
    { points: [[93, 1128], [92, 1195], guideTo([92, 1195], pivotL, FL.r0)], r: 4 },
    // Ramp mouths: DRAWBRIDGE | BUMPERS | arrow lane into the bumper pit
    { points: [[86, 840], [202, 840]], r: 4 },
    { points: [[143, 840], [143, 868]], r: 4 },
    { points: [[202, 840], [202, 872]], r: 4 },
    // Arrow lane right wall + bumper pit left wall and back arch
    { points: [[250, 905], [250, 760]], r: 4 },
    { points: [[202, 840], [202, 640], [214, 610], [250, 594], [320, 588], [392, 594], [440, 614], [452, 640]], r: 4 },
    // Castle lane (stone path up to the gate well)
    { points: [[452, 640], [452, 872]], r: 4 },
    { points: [[452, 640], [462, 604], [495, 588], [528, 604], [530, 640], [530, 872]], r: 4 },
    // TREASURY mouth
    { points: [[530, 840], [608, 840]], r: 4 },
    // Right side = plunger lane inner wall
    { points: [[620, 1424], [606, 905], [603, 640]], r: 4 },
    // Plunger lane outer wall + cap
    { points: [[665, 1424], [644, 560], [600, 548]], r: 4 },
    { points: [[620, 1424], [665, 1424]], r: 2 },
    // Right apron
    { points: [[614, 1255], [440, 1396]], r: 4 },
    // Right inlane post + guide
    { points: [[556, 1128], [556, 1212], guideTo([556, 1212], pivotR, FL.r0)], r: 4 },
    // Top-lane posts inside the bumper pit
    { points: [[293, 640], [293, 664]], r: 4, e: 0.5 },
    { points: [[333, 642], [333, 666]], r: 4, e: 0.5 },
  ],

  gates: [],
  posts: [],

  bumpers: [
    { id: 'b1', x: 262, y: 676, r: 20, score: 100, kick: 800 },
    { id: 'b2', x: 302, y: 734, r: 20, score: 100, kick: 800 },
    { id: 'b3', x: 362, y: 680, r: 20, score: 100, kick: 800 },
    // wall torches (fire bowls) act as lighter kickers
    { id: 'torchL', x: 66, y: 968, r: 16, score: 50, kick: 520, torch: true },
    { id: 'torchR', x: 589, y: 967, r: 16, score: 50, kick: 520, torch: true },
  ],

  slingshots: [
    { id: 'slingL', points: [[181, 1120], [230, 1240], [170, 1214]], kickEdge: 0, kick: 560, score: 10 },
    { id: 'slingR', points: [[505, 1120], [508, 1210], [457, 1243]], kickEdge: 2, kick: 560, score: 10 },
  ],

  flippers: [
    { id: 'L', side: 'left', x: pivotL[0], y: pivotL[1], ...FL, rest: deg(28), up: deg(-30), upSpeed: 32, downSpeed: 18, restitution: 0.4 },
    { id: 'R', side: 'right', x: pivotR[0], y: pivotR[1], ...FL, rest: deg(152), up: deg(210), upSpeed: 32, downSpeed: 18, restitution: 0.4 },
  ],

  dropBanks: [],

  // The three castle gates are only artwork (no collision).
  standups: [],

  // Outlane kickbacks: one rescue per side, re-armed at the start of every ball.
  kickbacks: [
    { id: 'kickL', x1: 56, x2: 92, y1: 1150, y2: 1240, kick: [40, -1350], lamp: [74, 1128] },
    { id: 'kickR', x1: 558, x2: 614, y1: 1150, y2: 1240, kick: [-40, -1350], lamp: [572, 1128] },
  ],

  lanes: [
    { id: 'F', group: 'top', x: 273, y: 648, r: 12, score: 300, label: 'F' },
    { id: 'I', group: 'top', x: 313, y: 650, r: 12, score: 300, label: 'I' },
    { id: 'R', group: 'top', x: 350, y: 652, r: 12, score: 300, label: 'R' },
  ],

  saucers: [],

  orbits: [
    { id: 'bumpers', name: 'BUMPERS', x: 226, y: 800, r: 20, score: 750 },
  ],

  ramps: [
    // Dragon Loop: a hard shot into either outer ramp rides the whole way round,
    // over the dragon's head and past the castle, and comes out of the other ramp's mouth.
    {
      id: 'loop-l', name: 'DRAGON LOOP', minSpeed: 2450, score: 12000, fallthrough: true,
      entry: { x1: 88, x2: 145, y1: 846, y2: 930 },
      path: LOOP,
      exitAt: [560, 936], exitVelocity: [-30, 240],
    },
    {
      id: 'loop-r', name: 'DRAGON LOOP', minSpeed: 2450, score: 12000, fallthrough: true,
      entry: { x1: 532, x2: 604, y1: 846, y2: 930 },
      path: [...LOOP].reverse(),
      exitAt: [116, 936], exitVelocity: [30, 240],
    },
    {
      id: 'drawbridge', name: 'DRAWBRIDGE', minSpeed: 500, score: 5000,
      entry: { x1: 88, x2: 145, y1: 846, y2: 930 },
      // up the left ramp, across under the dragon, down the right wireform to the right inlane
      path: [[114, 880], [112, 780], [108, 690], [114, 615], [140, 572], [190, 552], [260, 548], [330, 556],
        [415, 578], [445, 640], [458, 720], [470, 800], [505, 900], [530, 990], [540, 1060], [534, 1130]],
      exitVelocity: [0, 160],
    },
    {
      id: 'bumpers-ramp', name: 'BUMPERS', minSpeed: 480, score: 1500,
      entry: { x1: 145, x2: 200, y1: 846, y2: 930 },
      path: [[172, 880], [174, 790], [184, 700], [200, 640], [228, 604], [272, 594], [318, 600]],
      exitVelocity: [-20, 90],
    },
    {
      id: 'treasury', name: 'TREASURY', minSpeed: 500, score: 5000,
      entry: { x1: 532, x2: 604, y1: 846, y2: 930 },
      // up the right ramp into the castle gate, back down the left wireform to the left inlane
      path: [[560, 880], [570, 780], [586, 700], [598, 620], [592, 568], [560, 548], [515, 530], [493, 512],
        [462, 540], [420, 566], [360, 598], [318, 650], [290, 740], [262, 840], [240, 920], [205, 995], [160, 1060], [134, 1130]],
      exitVelocity: [0, 160],
    },
    {
      // up the stone path, across the drawbridge plank and into the castle gate; then back out
      id: 'castle', name: 'CASTLE', minSpeed: 220, score: 2500, hold: 1.1,
      entry: { x1: 458, x2: 526, y1: 600, y2: 664 },
      path: [[495, 640], [494, 604], [488, 572], [478, 548], [484, 524], [493, 506]],
      exitVelocity: [0, 380],
    },
    {
      // the plunger lane hands the ball over the castle into the top lanes
      id: 'launch', name: '', minSpeed: 300, score: 0, silent: true,
      entry: { x1: 600, x2: 668, y1: 560, y2: 660 },
      path: [[628, 640], [622, 590], [596, 560], [545, 548], [470, 556], [410, 576], [356, 600]],
      // the plunger strength aims the skill shot: softer drops into R, medium I, harder F
      exitAt: (g) => {
        const k = Math.max(0, Math.min(1, (g.lastLaunchPower - 0.6) / 0.4));
        return [376 - 126 * k + (Math.random() - 0.5) * 8, 606];
      },
      exitVelocity: [0, 120],
    },
  ],

  // Glow spots over the painted arrow inserts.
  lamps: [
    // skill-shot target: the blinking lane to aim the plunge at
    ...[273, 313, 350].map((x, i) => ({ x, y: 648 + i, style: 'glow', color: '#7fd4ff', blink: true,
      lit: (g, s) => s.skillArmed && s.skillLane === i && (g.ball.mode === 'plunger' || g.time < s.skillUntil || g.ball.mode === 'ramp') })),
    { x: 114, y: 905, style: 'glow', color: '#ffb340', lit: (g, s) => s.combo === 'drawbridge' || !s.combo, blink: true },
    { x: 172, y: 912, style: 'glow', color: '#ff8a1e', lit: () => true, blink: true },
    { x: 228, y: 818, style: 'glow', color: '#ffd76a', lit: () => true },
    { x: 491, y: 880, style: 'glow', color: '#ff5a2a', lit: (g, s) => s.treasureLit, blink: true },
    { x: 560, y: 905, style: 'glow', color: '#ffb340', lit: (g, s) => s.combo === 'treasury' || !s.combo, blink: true },
  ],

  rules: {
    init: () => ({ fx: { dragon: -9, castle: -9, battle: -9 }, treasureLit: false, combo: null, comboUntil: 0, bumperHits: 0, skillLane: 1, skillUntil: 0 }),
    onEvent(g, type, d, s) {
      if (type === 'bumper' || (type === 'ramp' && d.id === 'drawbridge')) s.fx.dragon = g.time;
      if (type === 'ramp' && (d.id === 'castle' || d.id === 'treasury')) s.fx.castle = g.time;
      if (type === 'lanesComplete' || type === 'multiplier' || type === 'kickback') s.fx.battle = g.time;
      switch (type) {
        case 'newBall':
          s.skillLane = Math.floor(Math.random() * 3);
          s.skillArmed = true;
          g.lanes.forEach((l) => (l.lit = false));
          break;
        case 'ramp':
          if (d.id === 'launch') { s.skillUntil = g.time + 1.6; break; }
          if (d.id === 'bumpers-ramp') { g.message('BUMPERS'); break; }
          if (d.id === 'castle') { this.onEvent(g, 'castle-ramp', d, s); break; }
          if (d.id === 'loop-l' || d.id === 'loop-r') {
            s.fx.dragon = g.time; s.fx.castle = g.time; s.loops = (s.loops || 0) + 1;
            if (s.loops % 3 === 0) { g.addMultiplier(1); g.message(`DRAGON LOOP! ${g.multiplier}X`, { big: true }); }
            else g.message('DRAGON LOOP!', { big: true });
            break;
          }
          {
            const other = d.id === 'drawbridge' ? 'treasury' : 'drawbridge';
            if (s.combo === d.id && g.time < s.comboUntil) {
              g.award(10000); s.treasureLit = true; s.combo = null;
              g.message('DRAGON COMBO · TREASURE LIT', { big: true });
            } else {
              g.message(d.name);
              s.combo = other; s.comboUntil = g.time + 7;
              g.after(7, () => { if (g.time >= s.comboUntil) s.combo = null; });
            }
          }
          break;
        case 'flipper':
          g.rotateLanes('top', d.side === 'right' ? 1 : -1);
          break;
        case 'lane':
          if (g.time < s.skillUntil && s.skillArmed) {
            s.skillUntil = 0; s.skillArmed = false; // only the first lane after the plunge counts
            const idx = g.lanes.findIndex((l) => l.def.id === d.id);
            if (idx === s.skillLane) { g.award(20000, 'SKILL SHOT'); g.message('SKILL SHOT!', { big: true }); }
          }
          break;
        case 'lanesComplete':
          g.addMultiplier(1); g.award(2000);
          g.message(`FIRE! ${g.multiplier}X`, { big: true });
          break;
        case 'standup':
          if (g.standups.every((t) => t.hitThisRound)) break;
          g.standups.find((t) => t.def.id === d.id).hitThisRound = true;
          if (g.standups.every((t) => t.hitThisRound)) {
            g.standups.forEach((t) => (t.hitThisRound = false));
            g.addMultiplier(1); g.award(5000);
            g.message(`GATES BROKEN! ${g.multiplier}X`, { big: true });
          }
          break;
        case 'kickback':
          g.message('SECOND CHANCE!', { big: true });
          break;
        case 'castle-ramp':
          if (s.treasureLit) { s.treasureLit = false; g.award(15000); g.addMultiplier(1); g.message(`TREASURE! ${g.multiplier}X`, { big: true }); }
          else g.message('CASTLE');
          break;
        case 'bumper':
          s.bumperHits++;
          if (s.bumperHits % 25 === 0) { g.award(5000); g.message('DRAGON FIRE!', { big: true }); }
          break;
        case 'orbit':
          g.message(d.name);
          break;
      }
    },
  },

  theme: {
    background: '#07070c',
    skin: {
      image: 'assets/dragon-castle.jpg',
      // everything below is painted in the artwork; the engine only adds light effects
      hide: ['walls', 'slings', 'bumpers', 'ramps', 'lanes', 'standups', 'saucerHole', 'plunger', 'labels'],
      // painted buttons the real HTML buttons are placed on (image px)
      anchors: { pause: [73, 405, 34], camera: [630, 405, 34], launch: [636, 1428, 692, 1516] },
    },
    ball: { light: '#ffffff', mid: '#b8c0cc', dark: '#3a3f48' },
    flipper: { body: '#ece4d4', rubber: '#a8221e', trim: '#c9a040' },
    bumper: { cap: '#ff8a1e', ring: '#5a1a08', glow: 'rgba(255,140,40,', base: '#2a2422' },
    sling: { plastic: '#7a1616', rubber: '#f4efe6', glow: 'rgba(255,200,120,' },
    rail: { dark: '#3a3d44', mid: '#9ba3ad', light: '#e9eef3' },
    lane: { on: '#ffb340', off: '#4a3420' },
    drop: { face: '#b42a1e', edge: '#e2b04a', text: '#fff1d0' },
    standup: { face: '#2f7fd0', edge: '#ffd27a' },
    saucer: { ring: '#ffb34a' },
    rampRails: { rail: '#c9d1da', shadow: 'rgba(0,0,0,0.38)', base: 'rgba(40,46,56,0.32)', tie: '#7d858f' },
    drawDynamic: drawDynamicArt,
  },
};

export default table;
