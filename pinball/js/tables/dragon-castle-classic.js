// Table definition: Dragon & Castle.
// Pure data + rules + art hooks. The engine (js/engine) runs any table shaped like this.
import { arc, mirrorX } from '../engine/geometry.js';
import { drawPlayfieldArt, drawOverlayArt, drawDynamicArt } from './dragon-castle-art.js';

const W = 600, H = 1100;
const CX = 282.5;             // symmetry axis of the playfield (left wall 20, right inner wall 545)
const M = mirrorX(CX);
const deg = (d) => (d * Math.PI) / 180;

// Outer cabinet wall: left side, big top arc, right side down the plunger lane.
const outer = [[20, H], ...arc(300, 300, 280, Math.PI, 2 * Math.PI, 56), [580, 1060]];

const leftOrbitWall = [[70, 600], [70, 345], [86, 308]];
const leftDeflector = [[20, 610], [60, 725], [22, 745]];
const leftGuide = [[55, 800], [55, 910], [184.5, 971]];
const leftSling = [[100, 812], [150, 900], [100, 876]];

const table = {
  id: 'dragon-castle-classic',
  name: 'Dragon & Castle (Classic)',
  width: W,
  height: H,
  balls: 3,
  maxMultiplier: 6,
  ballSaveSeconds: 10,
  drainY: H + 30,

  physics: {
    gravity: 1550,
    ballRadius: 13,
    maxSpeed: 3800,
    rollingFriction: 0.05,
    wallFriction: 0.08,
  },

  nudge: { side: 170, up: 210, tiltLimit: 3.2, decay: 0.55 },

  plunger: {
    rest: [562, 1039],
    zone: { x1: 545, x2: 580, y1: 985, y2: 1060 },
    minSpeed: 900,
    maxSpeed: 2450,
    chargeTime: 0.9,
    pull: 30,
  },

  walls: [
    { points: outer, r: 4, e: 0.4, style: 'stone' },
    { points: [[545, 1060], [545, 290]], r: 3, style: 'rail' },        // plunger lane inner wall
    { points: [[545, 1052], [580, 1052]], r: 2, style: 'hidden' },     // plunger stop
    { points: leftOrbitWall, r: 4, style: 'rail' },
    { points: leftOrbitWall.map(M), r: 4, style: 'rail' },
    { points: leftDeflector, r: 4, e: 0.35, style: 'rail' },
    { points: leftDeflector.map(M), r: 4, e: 0.35, style: 'rail' },
    { points: leftGuide, r: 4, style: 'rail' },
    { points: leftGuide.map(M), r: 4, style: 'rail' },
    // top rollover lane posts
    ...[207.5, 257.5, 307.5, 357.5].map(x => ({ points: [[x, 105], [x, 150]], r: 4, e: 0.5, style: 'post' })),
    // ramp mouths
    { points: [[124, 632], [124, 588]], r: 4, style: 'rail' },
    { points: [[178, 632], [178, 588]], r: 4, style: 'rail' },
    { points: [[124, 632], [124, 588]].map(M), r: 4, style: 'rail' },
    { points: [[178, 632], [178, 588]].map(M), r: 4, style: 'rail' },
  ],

  // One-way gate at the top of the plunger lane: ball leaves, never falls back in.
  gates: [{ a: [545, 290], b: [577, 258], blockNormal: [-Math.SQRT1_2, -Math.SQRT1_2] }],

  posts: [],

  bumpers: [
    { id: 'b1', x: 150, y: 340, r: 24, score: 100, kick: 920 },
    { id: 'b2', x: 237, y: 305, r: 24, score: 100, kick: 920 },
    { id: 'b3', x: 197, y: 420, r: 24, score: 100, kick: 920 },
  ],

  slingshots: [
    { id: 'slingL', points: leftSling, kickEdge: 0, kick: 640, score: 10 },
    { id: 'slingR', points: leftSling.map(M).reverse(), kickEdge: 1, kick: 640, score: 10 },
  ],

  flippers: [
    { id: 'L', side: 'left', x: 180, y: 980, length: 88, r0: 14, r1: 7, rest: deg(30), up: deg(-28), upSpeed: 32, downSpeed: 18, restitution: 0.4, power: 0.93 },
    { id: 'R', side: 'right', x: 2 * CX - 180, y: 980, length: 88, r0: 14, r1: 7, rest: deg(150), up: deg(208), upSpeed: 32, downSpeed: 18, restitution: 0.4, power: 0.93 },
  ],

  dropBanks: [],

  standups: [
    { id: 'eyeL', a: [79, 455], b: [79, 500], score: 500 },
    { id: 'eyeR', a: [2 * CX - 79, 455], b: [2 * CX - 79, 500], score: 500 },
  ],

  lanes: [
    { id: 'F', group: 'top', x: 232.5, y: 132, r: 15, score: 300, label: 'F' },
    { id: 'I', group: 'top', x: 282.5, y: 132, r: 15, score: 300, label: 'I' },
    { id: 'R', group: 'top', x: 332.5, y: 132, r: 15, score: 300, label: 'R' },
  ],

  saucers: [{ id: 'castle', name: 'CASTLE', x: 425, y: 218, r: 15, score: 2500, hold: 1.1, eject: [-190, 320], maxSpeed: 1500 }],

  orbits: [
    { id: 'orbitL', name: 'LEFT ORBIT', x: 45, y: 470, r: 22, score: 1000 },
    { id: 'orbitR', name: 'RIGHT ORBIT', x: 520, y: 470, r: 22, score: 1000 },
    { id: 'bumpers', name: 'BUMPERS', x: 214, y: 545, r: 24, score: 750 },
  ],

  ramps: [
    {
      id: 'drawbridge', name: 'DRAWBRIDGE', minSpeed: 760, score: 5000,
      entry: { x1: 128, x2: 174, y1: 586, y2: 626 },
      path: [[151, 610], [140, 500], [116, 390], [108, 285], [140, 195], [215, 130], [320, 105], [420, 128],
        [478, 190], [508, 270], [520, 360], [520, 455]],
      exitVelocity: [0, 320], // drops into the right orbit lane, which feeds the right inlane
    },
    {
      id: 'treasury', name: 'TREASURY', minSpeed: 760, score: 5000,
      entry: { x1: 391, x2: 437, y1: 586, y2: 626 },
      path: [[414, 610], [428, 500], [446, 395], [440, 300], [396, 255], [320, 240], [245, 252], [180, 290],
        [125, 318], [78, 360], [50, 410], [45, 455]],
      exitVelocity: [0, 320], // drops into the left orbit lane, which feeds the left inlane
    },
  ],

  // Arrow inserts; `lit` decides when they glow (blink handled by renderer).
  lamps: [
    { x: 97, y: 628, angle: deg(-120), color: '#7fd4ff', lit: () => true },
    { x: 468, y: 628, angle: deg(-60), color: '#7fd4ff', lit: () => true },
    { x: 214, y: 590, angle: deg(-100), color: '#ff8a1e', lit: () => true, blink: true },
    { x: 425, y: 262, angle: deg(-90), color: '#ff5a2a', lit: (g, s) => s.treasureLit, blink: true },
  ],

  rules: {
    init: () => ({ fx: { dragon: -9, castle: -9, battle: -9 }, treasureLit: false, combo: null, comboUntil: 0, bumperHits: 0, skillLane: 1, skillUntil: 0 }),
    onEvent(g, type, d, s) {
      // visual reactions of the dragon / castle / battle zones
      if (type === 'bumper' || (type === 'orbit' && d.id === 'bumpers')) s.fx.dragon = g.time;
      if (type === 'saucer') s.fx.castle = g.time;
      if (type === 'ramp' || type === 'lanesComplete' || type === 'multiplier') s.fx.battle = g.time;
      switch (type) {
        case 'newBall':
          s.skillLane = Math.floor((g.rng ?? Math.random)() * 3);
          g.lanes.forEach((l, i) => (l.lit = false));
          break;
        case 'launch':
          s.skillUntil = g.time + 5;
          break;
        case 'flipper':
          g.rotateLanes('top', d.side === 'right' ? 1 : -1);
          break;
        case 'lane':
          if (g.time < s.skillUntil) {
            s.skillUntil = 0;
            const idx = g.lanes.findIndex(l => l.def.id === d.id);
            if (idx === s.skillLane) { g.award(20000, 'SKILL SHOT'); g.message('SKILL SHOT!', { big: true }); }
          }
          break;
        case 'lanesComplete':
          g.addMultiplier(1);
          g.award(2000);
          g.message(`FIRE! ${g.multiplier}X`, { big: true });
          break;
        case 'bankComplete':
          s.treasureLit = true;
          g.message('GATE BROKEN · TREASURE LIT', { big: true });
          break;
        case 'saucer':
          if (s.treasureLit) { s.treasureLit = false; g.award(15000); g.addMultiplier(1); g.message(`TREASURE! ${g.multiplier}X`, { big: true }); }
          else g.message('CASTLE');
          break;
        case 'ramp': {
          const other = d.id === 'drawbridge' ? 'treasury' : 'drawbridge';
          if (s.combo === d.id && g.time < s.comboUntil) {
            g.award(10000); s.treasureLit = true; g.message('DRAGON COMBO · TREASURE LIT', { big: true });
            s.combo = null;
          } else {
            g.message(d.name);
            s.combo = other; s.comboUntil = g.time + 7;
            g.after(7, () => { if (g.time >= s.comboUntil) s.combo = null; });
          }
          break;
        }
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
    background: '#0b0a10',
    ball: { light: '#ffffff', mid: '#b8c0cc', dark: '#3a3f48' },
    flipper: { body: '#f2ede4', rubber: '#c0262a', trim: '#d9a441' },
    bumper: { cap: '#ff8a1e', ring: '#5a1a08', glow: 'rgba(255,140,40,', base: '#2a2422' },
    sling: { plastic: '#7a1616', rubber: '#f4efe6', glow: 'rgba(255,200,120,' },
    rail: { dark: '#3a3d44', mid: '#9ba3ad', light: '#e9eef3' },
    lane: { on: '#ffb340', off: '#4a3420' },
    drop: { face: '#b42a1e', edge: '#e2b04a', text: '#fff1d0' },
    standup: { face: '#2f7fd0', edge: '#bfe6ff' },
    saucer: { ring: '#ffb34a' },
    rampRails: { rail: '#c9d1da', shadow: 'rgba(0,0,0,0.38)', base: 'rgba(40,46,56,0.32)', tie: '#7d858f' },
    drawPlayfield: drawPlayfieldArt,
    drawOverlay: drawOverlayArt,
    drawDynamic: drawDynamicArt,
  },
};

export default table;
