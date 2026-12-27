// Table definition: Dragon & Castle (artwork edition).
// Coordinates are pixels of assets/dragon-castle.jpg (704 x 1520), so every
// wall, flipper, bumper and ramp sits exactly on the painted artwork.
import { drawDynamicArt } from './dragon-castle-fx.js';
import { rules, status, challenges } from './dragon-castle-rules.js';

// ---- Ramp routes, traced on the painted rails (image px) ----
// left outer channel (DRAWBRIDGE), up and round behind the dragon's head to the castle
const LEFT_UP = [[113, 880], [110, 800], [111, 730], [118, 680], [130, 640], [147, 600], [170, 562], [196, 540], [222, 524],
  [265, 505], [310, 492], [355, 484], [400, 480], [440, 478], [480, 482]];
// right outer channel (TREASURY), from its mouth up to the right castle tower
const RIGHT_UP = [[566, 880], [572, 820], [577, 760], [584, 700], [590, 640], [590, 600], [584, 565], [570, 540], [556, 528]];
// behind the castle wall, between the gate and the right tower
const CASTLE_TOP = [[545, 512], [520, 495]];
// out of the gate and down the drawbridge plank
const PLANK = [[490, 494], [479, 510], [469, 527], [460, 543]];
// wireforms from the foot of the plank to the inlanes
const WIRE_L = [[448, 556], [436, 562], [429, 571], [434, 583], [444, 593], [447, 606], [448, 620], [441, 638], [437, 660], [417, 675], [403, 699], [386, 718], [368, 735], [348, 747], [330, 760], [317, 778], [308, 794], [292, 808], [293, 831], [287, 852], [286, 874], [272, 893], [266, 915], [262, 940], [244, 970], [224, 992], [204, 1014], [185, 1037], [170, 1059], [155, 1078], [150, 1101], [138, 1122]];
const WIRE_R = [[462, 553], [472, 556], [483, 560], [491, 566], [502, 577], [509, 588], [516, 600], [513, 615], [495, 616], [484, 631], [472, 647], [465, 667], [460, 690], [455, 714], [454, 740], [458, 769], [465, 799], [470, 834], [477, 867], [487, 893], [504, 912], [517, 933], [533, 952], [537, 977], [541, 1000], [539, 1020], [530, 1040], [536, 1066], [529, 1090], [529, 1108], [533, 1126]];
const LOOP = [...LEFT_UP, [515, 492], [545, 512], ...RIGHT_UP.slice().reverse()];
// where the painted art covers a ball riding behind it
const HIDE_DRAGON = [213, 455, 306, 545];   // behind the dragon's head
const HIDE_CASTLE = [398, 420, 560, 490];   // behind the castle, above the gate
const HIDE_TOWER = [505, 420, 562, 535];    // right tower and the wall beside the gate

const deg = (d) => (d * Math.PI) / 180;

// The castle drawbridge (rules state): raised while the siege needs it lowered by a DRAWBRIDGE shot.
// It swings open for a moment to let a ball out of the gate (launch, TREASURY).
const bridgeRaised = (g) => { const s = g.rules; return !!s?.bridgeUp && s.stage === 'siege' && !s.mb; };
const bridgeShut = (g) => bridgeRaised(g) && !(g.time < (g.rules.bridgeOpenUntil ?? 0));

// Guide rail ending flush on top of a flipper pivot (no bump between rail and flipper).
function guideTo(top, pivot, r0, rRail = 4) {
  const dx = pivot[0] - top[0], dy = pivot[1] - top[1], L = Math.hypot(dx, dy);
  if (!L) return [...pivot];               // degenerate: top on the pivot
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
  tournament: { ballSave: 8 },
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
    // power marks on the launch meter: where the launch drops into each top lane (see launch exitAt);
    // the skill-shot lane's mark lights up
    marks: [
      { at: 0.68, label: 'R', lit: (g, s) => s.skillArmed && s.skillLane === 2 },
      { at: 0.80, label: 'I', lit: (g, s) => s.skillArmed && s.skillLane === 1 },
      { at: 0.93, label: 'F', lit: (g, s) => s.skillArmed && s.skillLane === 0 },
    ],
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

  // Outlane kickbacks: one rescue per side, re-armed at the start of every ball
  // (tournament: re-armed only by completing the top lanes).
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
    // behind the dragon's head and the castle, and comes out of the other ramp's mouth.
    {
      id: 'loop-l', name: 'DRAGON LOOP', minSpeed: 2450, score: 12000, fallthrough: true,
      entry: { x1: 88, x2: 145, y1: 846, y2: 930 },
      path: LOOP, hide: [HIDE_DRAGON, HIDE_CASTLE, HIDE_TOWER], rise: 0.25, fall: 0.25,
      exitAt: [560, 936], blend: 70, exitVelocity: [-30, 240],
    },
    {
      id: 'loop-r', name: 'DRAGON LOOP', minSpeed: 2450, score: 12000, fallthrough: true,
      entry: { x1: 532, x2: 604, y1: 846, y2: 930 },
      path: [...LOOP].reverse(), hide: [HIDE_DRAGON, HIDE_CASTLE, HIDE_TOWER], rise: 0.25, fall: 0.25,
      exitAt: [116, 936], blend: 70, exitVelocity: [30, 240],
    },
    {
      // up the left channel, behind the dragon and the castle, out of the gate, down the plank
      // and the right wireform to the right inlane
      id: 'drawbridge', name: 'DRAWBRIDGE', minSpeed: 500, score: 5000,
      entry: { x1: 88, x2: 145, y1: 846, y2: 930 },
      path: [...LEFT_UP, [488, 486], ...PLANK, ...WIRE_R], hide: [HIDE_DRAGON, HIDE_CASTLE], rise: 0.2, fall: 0.12,
      // raised bridge: the ball waits inside the gate while the bridge comes down, then rolls out over it
      stops: [{ at: [455, 479], t: 1.0, event: 'lowerBridge', when: bridgeShut }],
      exitVelocity: [0, 160],
    },
    {
      id: 'bumpers-ramp', name: 'BUMPERS', minSpeed: 480, score: 1500,
      entry: { x1: 145, x2: 200, y1: 846, y2: 930 },
      path: [[172, 880], [184, 800], [192, 720], [203, 660], [220, 612], [237, 594], [260, 585], [295, 582], [326, 586], [332, 607]],
      rise: 0.45, fall: 0.15,
      exitVelocity: [-20, 90],
    },
    {
      // up the right channel, behind the castle, out of the gate, down the plank
      // and the left wireform to the left inlane
      id: 'treasury', name: 'TREASURY', minSpeed: 500, score: 5000,
      entry: { x1: 532, x2: 604, y1: 846, y2: 930 },
      path: [...RIGHT_UP, ...CASTLE_TOP, [497, 484], ...PLANK, ...WIRE_L], hide: [HIDE_CASTLE, HIDE_TOWER],
      stops: [{ at: [520, 495], t: 0.55, event: 'castleGate', when: bridgeShut }],
      rise: 0.2, fall: 0.12,
      exitVelocity: [0, 160],
    },
    {
      // up the stone path, round the walkway, up the drawbridge plank and into the castle gate; then back out.
      // The shot is taken at the foot of the path, like the other ramps (it used to need a clean run to the top);
      // a ball too slow for it just rolls on up the path and back.
      id: 'castle', name: 'CASTLE', minSpeed: 600, fallthrough: true, score: 2500, hold: 1.1, topSpeed: 0.3, maxEntrySpeed: 950,
      entry: { x1: 424, x2: 531, y1: 846, y2: 930 },
      path: [[486, 884], [492, 830], [500, 770], [508, 710], [513, 660], [518, 630], [522, 606], [523, 582], [506, 566], [482, 557], [466, 548], [468, 532], [478, 512], [490, 494]],
      exitVelocity: [0, 380],
      // bridge up: the ball runs round the walkway, knocks on the raised bridge and rolls back
      stops: [{ at: [468, 546], t: 0.12, event: 'bridgeBump', when: bridgeRaised, reverse: true }],
    },
    {
      // ride-only (no entry): a locked ball rolls from the gate down the plank, round the walkway
      // and drops into the well in the middle of the spiral (the dungeon)
      id: 'well', name: 'DUNGEON', score: 0, silent: true, profile: 'sink', startZ: 0.55, sinkZ: 1.8,
      path: [[490, 494], [478, 512], [468, 532], [466, 548], [482, 557], [506, 566], [522, 582], [523, 602], [513, 620], [500, 628], [494, 630]],
      exitVelocity: [0, 0],
    },
    {
      // up the plunger tube into the right tower, a moment inside the castle (the gate blazes),
      // out of the gate, down the drawbridge plank and along the wire into the top lanes
      id: 'launch', name: '', minSpeed: 300, score: 0, silent: true,
      entry: { x1: 600, x2: 668, y1: 560, y2: 660 },
      path: [[638, 660], [636, 620], [633, 585], [630, 560], [624, 538], [606, 516], [580, 500], [552, 488],
        [526, 480], [508, 478], [497, 484], ...PLANK, [449, 554], [436, 563], [420, 570], [403, 577], [387, 585], [372, 594], [360, 602]],
      hide: [[499, 430, 650, 552]],   // inside the tower and behind the wall, up to the gate
      stops: [{ at: [526, 480], t: 0.45, event: 'castleGate' }], // waits inside, behind the gate
      profile: 'tunnel',
      // the plunger strength aims the skill shot: softer drops into R, medium I, harder F
      exitAt: (g) => {
        const k = Math.max(0, Math.min(1, (g.lastLaunchPower - 0.6) / 0.4));
        return [Math.max(264, Math.min(364, 376 - 126 * k + ((g.rng ?? Math.random)() - 0.5) * 8)), 612];
      },
      blend: 90, // glide the last 90 px from the wire to the chosen lane (no jump)
      exitVelocity: [0, 120],
    },
  ],

  // Glow spots over the painted arrow inserts.
  lamps: [
    // skill-shot target: the blinking lane to aim the plunge at
    ...[273, 313, 350].map((x, i) => ({ x, y: 648 + i, style: 'glow', color: '#7fd4ff', blink: true,
      lit: (g, s) => s.skillArmed && s.skillLane === i && (!!g.plungerBall || g.time < s.skillUntil || g.ball?.mode === 'ramp') })),
    { x: 114, y: 905, style: 'glow', color: '#ffb340', lit: (g, s) => s.side === 'drawbridge' || !s.side || bridgeRaised(g), blink: true },
    { x: 172, y: 912, style: 'glow', color: '#ff8a1e', lit: () => true, blink: true },
    { x: 228, y: 818, style: 'glow', color: '#ffd76a', lit: () => true },
    { x: 491, y: 880, style: 'glow', color: '#ff5a2a', lit: (g, s) => s.treasureLit, blink: true },
    { x: 560, y: 905, style: 'glow', color: '#ffb340', lit: (g, s) => s.side === 'treasury' || !s.side || bridgeRaised(g), blink: true },
    // castle gate: lock (blue), jackpot (red) or extra ball (green)
    { x: 492, y: 646, style: 'glow', color: '#5ab0ff', blink: true, lit: (g, s) => s.stage === 'siege' && !s.mb && !s.extraLit },
    { x: 492, y: 640, style: 'glow', color: '#ff3020', blink: true, lit: (g, s) => s.mb },
    { x: 492, y: 652, style: 'glow', color: '#4dff7a', blink: true, lit: (g, s) => s.extraLit || s.addLit },
    // super jackpot at both Dragon Loop mouths
    { x: 116, y: 870, style: 'glow', color: '#c070ff', blink: true, lit: (g, s) => s.superLit },
    { x: 562, y: 870, style: 'glow', color: '#c070ff', blink: true, lit: (g, s) => s.superLit },
  ],

  rules,
  status,
  challenges,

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
    // recorded effects for the big moments (assets/sfx/synth.py makes them)
    samples: { roar: 'assets/sfx/roar.mp3', chain: 'assets/sfx/chain.mp3', thud: 'assets/sfx/thud.mp3', rumble: 'assets/sfx/rumble.mp3', coins: 'assets/sfx/coins.mp3' },
    // recorded announcer lines (assets/voice/<slug>.mp3)
    voice: {
      dir: 'assets/voice',
      lines: ['Ball saved', 'Game over', 'Shoot again!', "Wizard mode! The dragon's hoard!", 'Dragon loop!', 'Extra ball is lit',
        'Extra ball!', 'Jackpot!', 'Multiball!', 'Skill shot!', 'Super jackpot is lit', 'Super jackpot!', 'The dragon awakes!',
        'The dragon is slain!', 'The gates are broken. Lower the drawbridge!',
        'The drawbridge is down. Lock is lit!', 'The bridge is up!', 'Ball 1 locked', 'Ball 2 locked', 'Super combo!',
        'Tilt!', 'Danger!', 'Second chance!', 'Treasure!', 'Dragon combo!', 'Welcome to Dragon and Castle!', 'Voice on'],
    },
  },
};

export default table;
