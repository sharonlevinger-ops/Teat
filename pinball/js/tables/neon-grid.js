// Table definition: Neon Grid (artwork edition).
// Coordinates are pixels of the painted table at 572 x 1024 (assets/neon-grid.jpg is the same
// picture at 2x), so every wall, flipper, bumper and ramp sits on the artwork.
import { drawNeonFx } from './neon-grid-fx.js';
import { rules, status, challenges } from './neon-grid-rules.js';

// ---- ride routes, traced on the painted chrome and wires (image px) ----
// the horseshoe: up the left leg, across the top (inner lane), down the right leg to its lip
const LOOP = [[172, 482], [158, 458], [146, 430], [138, 400], [136, 370], [140, 340], [152, 312], [172, 288], [200, 268],
  [235, 255], [270, 249], [305, 247], [345, 250], [385, 259], [418, 275], [438, 300], [446, 332], [444, 370], [436, 410],
  [426, 450], [415, 488], [405, 522]];
// right outer lane: from the top of the horseshoe down into the CORE (the machine at the top of the plunger lane)
const OUTER_DOWN = [[418, 275], [440, 273], [462, 283], [478, 305], [487, 345], [490, 400], [491, 450], [492, 485], [493, 506]];
// the wire curl at the top of the horseshoe, then the wireform round the left side
const CURL = [[305, 247], [299, 232], [293, 217], [281, 208], [263, 212], [246, 223], [215, 235], [186, 253], [156, 276],
  [124, 304], [101, 339], [88, 380], [74, 418]];
const WIRE_LEFT = [[66, 448], [62, 490], [62, 540], [62, 590], [70, 630], [88, 668], [94, 704], [99, 735], [101, 754], [101, 770]];
// the long diagonal wire across the playfield to the right inlane (HYPERWIRE)
const WIRE_DIAG = [[81, 437], [98, 459], [150, 477], [202, 499], [249, 525], [296, 547], [347, 580], [398, 607], [438, 622],
  [453, 642], [454, 680], [448, 714], [447, 744], [442, 758], [440, 770]];
// out of the bottom of the CORE and down the S-shaped wires to the right inlane
const S_WIRE = [[493, 520], [493, 556], [484, 574], [476, 598], [465, 625], [451, 649], [452, 680], [447, 705], [448, 730], [443, 752], [440, 770]];

const HIDE_CORE = [468, 468, 530, 596];   // inside the CORE machine
// raised art the horseshoe passes beneath (drawn over the ball by the skin overlays)
const UNDER_LOOP = [[128, 436, 210, 532], [340, 228, 406, 300]];

const deg = (d) => (d * Math.PI) / 180;

// Guide rail ending flush on top of a flipper pivot (no bump between rail and flipper).
function guideTo(top, pivot, r0, rRail = 4) {
  const dx = pivot[0] - top[0], dy = pivot[1] - top[1], L = Math.hypot(dx, dy);
  if (!L) return [...pivot];
  let nx = dy / L, ny = -dx / L;
  if (ny > 0) { nx = -nx; ny = -ny; }
  return [pivot[0] + nx * (r0 - rRail), pivot[1] + ny * (r0 - rRail)];
}

const FL = { r0: 10.5, r1: 7, length: 63 };
const pivotL = [181, 903], pivotR = [361, 903];
const lockLit = (g) => { const s = g.rules; return !!s && (s.lockLit || s.extraLit) && !s.mb && s.stage !== 'wizard'; };
// the wire opens for a DOWNLINK made within 7 s of an UPLINK (or, in multiball, for the super jackpot)
const wireOpen = (g) => { const s = g.rules; return !!s && ((s.side === 'loop-r' && g.time < s.sideUntil && !s.mb && s.stage !== 'wizard') || (s.mb && s.superLit)); };

const table = {
  id: 'neon-grid',
  name: 'Neon Grid',
  width: 572,
  height: 1024,
  viewport: { x: 24, y: 150, w: 524, h: 866 },  // the painted score display at the top is replaced by the real HUD
  balls: 3,
  maxMultiplier: 6,
  ballSaveSeconds: 15,
  tournament: { ballSave: 8 },
  drainY: 1004,

  // a smaller table than Dragon & Castle (same feel): lengths and speeds scaled by ~0.78
  physics: {
    gravity: 1040, ballRadius: 9.5, maxSpeed: 2800, rollingFriction: 0.05, wallFriction: 0.08,
    // ramps and wires roll for real: speed carries over between rails, climbs cost speed, descents add it
    rampEnergy: { lift: 120000, friction: 70, min: 300, max: 1300 },
  },
  nudge: { side: 120, up: 145, tiltLimit: 3.2, decay: 0.55 },

  plunger: {
    rest: [515, 926],
    zone: { x1: 500, x2: 532, y1: 880, y2: 945 },
    minSpeed: 760,
    maxSpeed: 1450,
    chargeTime: 0.9,
    pull: 10,
    marks: [
      { at: 0.68, label: 'O', lit: (g, s) => s.skillArmed && s.skillLane === 2 },
      { at: 0.80, label: 'E', lit: (g, s) => s.skillArmed && s.skillLane === 1 },
      { at: 0.93, label: 'N', lit: (g, s) => s.skillArmed && s.skillLane === 0 },
    ],
  },

  walls: [
    // left: boundary rail from the left ramp lip down to the outer wall, outlane, apron
    { points: [[150, 498], [138, 530], [120, 580], [103, 626], [92, 664], [80, 694], [55, 720], [52, 790], [51, 864]], r: 4 },
    { points: [[51, 864], [206, 984]], r: 4 },
    // left inlane/outlane separator and the guide onto the flipper; underside of the guide band
    // inlane guides: rounded at the corner like the bent chrome rail, so a ball dropping off a wire rolls on round
    { points: [guideTo([105, 851.5], pivotL, FL.r0), [105, 851.5], [97, 847], [91, 840], [87, 830], [86, 815], [86, 758]], r: 4 },
    { points: [[85, 838], [80, 848], [166, 910]], r: 4 },
    // left ramp mouth: back wall
    { points: [[147, 448], [150, 498]], r: 4 },
    { points: [[147, 448], [192, 433]], r: 4 },
    // left leg of the horseshoe (inner edge), round to the top lanes
    { points: [[196, 458], [188, 435], [177, 410], [165, 385], [164, 350], [170, 325], [182, 306], [200, 292], [221, 285]], r: 4 },
    // top lanes: frame and posts
    { points: [[221, 285], [311, 285]], r: 4 },
    { points: [[221, 285], [221, 342]], r: 3.5 },
    { points: [[249, 317], [249, 342]], r: 3.5, e: 0.5 }, // a ball always fits above the posts (no wedging under the frame)
    { points: [[280, 317], [280, 342]], r: 3.5, e: 0.5 },
    { points: [[311, 285], [311, 342]], r: 3.5 },
    // mainframe tower base (the MAINFRAME target is its front face) down to the right ramp lip
    { points: [[311, 342], [313, 372], [319, 394], [328, 409], [352, 412], [366, 426]], r: 4 },
    { points: [[402, 437], [405, 438], [392, 470], [374, 505]], r: 4 },
    // right ramp mouth: back wall and right rail
    { points: [[392, 470], [447, 488]], r: 4 },
    { points: [[430, 538], [447, 488]], r: 4 },
    // right: boundary rail from the lip down to the plunger lane wall
    { points: [[430, 538], [436, 600], [450, 648], [468, 690], [497, 714]], r: 4 },
    // plunger lane: inner wall (outlane side), outer wall, cap at the CORE
    { points: [[498, 952], [498, 600]], r: 4 },
    { points: [[533, 952], [533, 598]], r: 4 },
    { points: [[498, 598], [533, 598]], r: 3, style: 'hidden' },
    { points: [[498, 952], [533, 952]], r: 2 },
    // right apron, separator and guide, guide underside
    { points: [[498, 872], [344, 982]], r: 4 },
    { points: [guideTo([438, 851.5], pivotR, FL.r0), [438, 851.5], [446, 847], [452, 840], [456, 830], [457, 815], [457, 758]], r: 4 },
    { points: [[458, 838], [463, 848], [377, 910]], r: 4 },
  ],

  gates: [],
  // ramp-entrance posts
  posts: [
    { x: 200, y: 468, r: 5 },
    { x: 373, y: 512, r: 5 },
  ],

  bumpers: [
    { id: 'cyan', x: 250, y: 390, r: 21, score: 100, kick: 640, flash: ['#3ff0ff', '#e8ffff'] },
    { id: 'pink', x: 314, y: 440, r: 21, score: 100, kick: 640, flash: ['#ff3fd0', '#ffe6fa'] },
  ],

  slingshots: [
    { id: 'slingL', points: [[128, 736], [174, 836], [122, 826]], kickEdge: 0, kick: 450, score: 10 },
    { id: 'slingR', points: [[412, 736], [421, 824], [368, 836]], kickEdge: 2, kick: 450, score: 10 },
  ],

  flippers: [
    { id: 'L', side: 'left', x: pivotL[0], y: pivotL[1], ...FL, rest: deg(33), up: deg(-28), upSpeed: 32, downSpeed: 18, restitution: 0.4, power: 0.9 },
    { id: 'R', side: 'right', x: pivotR[0], y: pivotR[1], ...FL, rest: deg(147), up: deg(208), upSpeed: 32, downSpeed: 18, restitution: 0.4, power: 0.9 },
  ],

  // FIREWALL: the three drop targets along the console under the pink bumper
  dropBanks: [
    {
      id: 'firewall', name: 'FIREWALL', score: 500, bankScore: 5000,
      targets: [
        { label: 'F1', a: [262, 506], b: [287, 515] },
        { label: 'F2', a: [292, 517], b: [317, 526] },
        { label: 'F3', a: [322, 528], b: [347, 537] },
      ],
    },
  ],

  // MAINFRAME: the front of the wireframe cube at the foot of the tower
  standups: [
    { id: 'mainframe', a: [368, 428], b: [401, 437], score: 1000 },
  ],

  kickbacks: [
    { id: 'kickL', x1: 54, x2: 84, y1: 772, y2: 846, kick: [25, -1050], lamp: [68, 791] },
    { id: 'kickR', x1: 460, x2: 496, y1: 772, y2: 846, kick: [-25, -1050], lamp: [473, 800] },
  ],

  lanes: [
    { id: 'N', group: 'top', x: 234, y: 324, r: 10, score: 300, label: 'N' },
    { id: 'E', group: 'top', x: 265, y: 324, r: 10, score: 300, label: 'E' },
    { id: 'O', group: 'top', x: 296, y: 324, r: 10, score: 300, label: 'O' },
    // PULSE: the three painted arrows on the left (rollovers): all three relight a kickback
    { id: 'P1', group: 'pulse', x: 156, y: 593, r: 12, score: 500, color: '#7ff8ff', glow: 24 },
    { id: 'P2', group: 'pulse', x: 145, y: 618, r: 12, score: 500, color: '#7ff8ff', glow: 24 },
    { id: 'P3', group: 'pulse', x: 134, y: 646, r: 12, score: 500, color: '#7ff8ff', glow: 24 },
  ],

  saucers: [],
  orbits: [],

  ramps: [
    {
      // left lip: up the horseshoe, across the top and down the right leg to the right lip.
      // CORE lock lit: at the top right it switches to the outer lane and drops into the CORE.
      id: 'loop-l', name: 'UPLINK', minSpeed: 430, score: 5000, height: 0.9,
      entry: { x1: 150, x2: 198, y1: 452, y2: 498 },
      path: LOOP, rise: 0.16, fall: 0.14, under: UNDER_LOOP,
      stops: [{ at: [418, 275], t: 0.01, event: 'coreDivert', when: lockLit }],
      exitVelocity: [-130, 210], exitCarry: 0.55, exitMax: 560,
    },
    {
      // right lip: the same horseshoe the other way round. HYPERWIRE lit: at the top it switches
      // onto the wire curl and rides the wireform (left inlane, or the long diagonal for a super jackpot).
      id: 'loop-r', name: 'DOWNLINK', minSpeed: 430, score: 5000, height: 0.9,
      entry: { x1: 376, x2: 430, y1: 495, y2: 540 },
      path: [...LOOP].reverse(), rise: 0.16, fall: 0.14, under: UNDER_LOOP,
      stops: [{ at: [305, 247], t: 0.01, event: 'wireDivert', when: wireOpen }],
      exitVelocity: [-60, 180], exitCarry: 0.5, exitMax: 480,
    },
    {
      // ride-only: from the horseshoe down the outer lane into the CORE (lock, or extra ball)
      id: 'core', name: 'CORE', score: 0, silent: true, profile: 'down', startZ: 1, fall: 0.45, height: 0.9,
      path: OUTER_DOWN, hide: [HIDE_CORE], exitVelocity: [0, 0],
    },
    {
      // ride-only: the CORE lets a ball out of its bottom, down the S-wire to the right inlane
      id: 'release', name: '', score: 0, silent: true, profile: 'down', startZ: 0.55, fall: 0.2,
      path: S_WIRE, hide: [HIDE_CORE], exitVelocity: [-10, 150], exitCarry: 0.85, friction: 200, maxSpeed: 950,
    },
    {
      // ride-only: wire curl -> left wireform -> left inlane
      id: 'wire-l', name: 'DATA STREAM', score: 2500, silent: false, profile: 'down', startZ: 1, fall: 0.12, height: 0.9,
      path: [...CURL, ...WIRE_LEFT], exitVelocity: [0, 150], exitCarry: 0.85, friction: 220, maxSpeed: 1000,
    },
    {
      // ride-only: wire curl -> HYPERWIRE (the diagonal across the playfield) -> right inlane
      id: 'wire-x', name: 'HYPERWIRE', score: 5000, silent: false, profile: 'down', startZ: 1, fall: 0.1, height: 0.9,
      path: [...CURL, ...WIRE_DIAG], exitVelocity: [0, 150], exitCarry: 0.85, friction: 220, maxSpeed: 1000,
    },
    {
      // the plunge: up the glass tube into the CORE (it boots up), up the outer lane, across the top
      // and down into the top lanes; plunger strength picks the lane (skill shot)
      id: 'launch', name: '', minSpeed: 300, score: 0, silent: true,
      entry: { x1: 500, x2: 532, y1: 600, y2: 664 },
      path: [[515, 650], [515, 615], [510, 588], [501, 566], [494, 540], [492, 505], [491, 460], [491, 410], [489, 360], [484, 315],
        [472, 280], [452, 258], [420, 242], [380, 234], [340, 232], [305, 236], [282, 247], [268, 262]],
      hide: [HIDE_CORE], under: [[340, 224, 406, 300]],
      stops: [{ at: [494, 540], t: 0.35, event: 'coreBoot' }], kickOut: 1150, // the CORE fires it on up the lane
      profile: 'tunnel', height: 0.9,
      exitAt: (g) => {
        const k = Math.max(0, Math.min(1, (g.lastLaunchPower - 0.6) / 0.4));
        return [Math.max(232, Math.min(298, 306 - 80 * k + ((g.rng ?? Math.random)() - 0.5) * 6)), 300];
      },
      blend: 60,
      exitVelocity: [0, 110],
    },
  ],

  // glow spots over the painted neon inserts
  lamps: [
    // skill shot: the lane to plunge into blinks
    ...[234, 265, 296].map((x, i) => ({ x, y: 300, style: 'glow', color: '#7ff6ff', blink: true,
      lit: (g, s) => s.skillArmed && s.skillLane === i && (!!g.plungerBall || g.time < s.skillUntil || g.ball?.mode === 'ramp') })),
    // left lip arrows (UPLINK): lock lit / jackpot / the combo shot
    { x: 186, y: 526, style: 'glow', color: '#ff4fd8', blink: true, lit: (g, s) => s.side === 'loop-l' || lockLit(g) || s.mb },
    { x: 199, y: 556, style: 'glow', color: '#5ff3ff', blink: true, lit: (g, s) => lockLit(g) },
    { x: 212, y: 587, style: 'glow', color: '#5ff3ff', blink: true, lit: (g, s) => s.mb },
    // right lip arrow (DOWNLINK)
    { x: 385, y: 556, style: 'glow', color: '#ff4fd8', blink: true, lit: (g, s) => s.side === 'loop-r' || wireOpen(g) || s.mb },
    { x: 372, y: 586, style: 'glow', color: '#5ff3ff', blink: true, lit: (g, s) => wireOpen(g) },
    // mainframe target: packet / boss
    { x: 384, y: 452, style: 'glow', color: '#4dffa0', blink: true, lit: (g, s) => s.packetLit || s.stage === 'boss' },
    // the three arrows under the console: the firewall still standing
    { x: 335, y: 551, style: 'glow', color: '#5ff3ff', lit: (g, s) => s.stage === 'firewall', blink: true },
    // lower inserts: kickback-style ambience
    { x: 418, y: 652, style: 'glow', color: '#5ff3ff', lit: (g, s) => s.stage === 'hack' },
  ],

  rules,
  status,
  challenges,

  theme: {
    background: '#05060f',
    skin: {
      image: 'assets/neon-grid.jpg',
      hide: ['walls', 'slings', 'bumpers', 'ramps', 'lanes', 'standups', 'saucerHole', 'plunger', 'labels', 'posts', 'drops'],
      anchors: { launch: [499, 890, 534, 975] },
      // cut-outs of raised art: the diagonal wireform over the playfield, the tower roof over the horseshoe
      overlays: [
        { image: 'assets/neon/over-wires.png', x: 78, y: 436, w: 368, h: 204 },
        { image: 'assets/neon/over-tower.png', x: 342, y: 232, w: 62, h: 82 },
      ],
    },
    ball: { light: '#ffffff', mid: '#b9c4d6', dark: '#2a2f45', tint: 'rgba(255,80,220,0.28)' },
    flipper: { body: '#e8ecf6', rubber: '#ff2fb4', trim: '#5ff3ff' },
    bumper: { cap: '#5ff3ff', ring: '#1a1050', glow: 'rgba(120,240,255,', base: '#121428' },
    sling: { plastic: '#ff2fb4', rubber: '#f0f4ff', glow: 'rgba(255,90,220,', flash: ['#ff4fd8', '#ffe6fa'] },
    rail: { dark: '#2a3048', mid: '#9aa6c4', light: '#eaf2ff' },
    lane: { on: '#ff4fd8', off: '#2a1a40' },
    drop: { face: '#1a2a5a', edge: '#5ff3ff', text: '#e8fbff' },
    standup: { face: '#2aff9a', edge: '#5ff3ff' },
    saucer: { ring: '#5ff3ff' },
    rampRails: { rail: '#c9d1ea', shadow: 'rgba(0,0,0,0.38)', base: 'rgba(30,36,66,0.32)', tie: '#7d85a8' },
    rampFlash: ['#ff4fd8', '#ff8ae6', '#ffd0f6'],
    drawDynamic: drawNeonFx,
    audio: 'cyber',
    quietStops: true, // the rules play their own sounds at the CORE and the diverters
    samples: {
      boot: 'assets/neon/sfx/boot.mp3', zap: 'assets/neon/sfx/zap.mp3', lock: 'assets/neon/sfx/lock.mp3',
      release: 'assets/neon/sfx/release.mp3', glitch: 'assets/neon/sfx/glitch.mp3', crash: 'assets/neon/sfx/crash.mp3',
      wire: 'assets/neon/sfx/wire.mp3',
    },
    // synth stand-ins while a sample is still loading
    sampleFallback: { boot: 'launch', zap: 'ramp', lock: 'saucer', release: 'launch', glitch: 'drop', crash: 'drain', wire: 'clack' },
    voice: {
      dir: 'assets/neon/voice',
      lines: ['Welcome to Neon Grid', 'Ball saved', 'Game over', 'Shoot again!', 'Skill shot!', 'Grid hacked. Firewall online!',
        'Firewall down. Lock is lit!', 'Core locked', 'Overdrive multiball!', 'Jackpot!', 'Super jackpot is lit', 'Super jackpot!',
        'Hyperwire!', 'Data stream!', 'Warning. The AI is awake!', 'System crashed!', 'Overload!', 'Extra ball is lit', 'Extra ball!',
        'Super combo!', 'Tilt!', 'Danger!', 'Second chance!', 'Packet captured!', 'Voice on', 'Kickback relit'],
    },
    // what the start menu, help and announcer say for this table
    ui: {
      title: ['NEON', 'GRID'], joiner: '', sub: 'PINBALL', welcome: 'Welcome to Neon Grid', font: 'Orbitron',
      coachAim: { he: 'כוונו לשתי הרמפות (השמאלית והימנית). השורה למעלה אומרת מה המטרה הבאה', en: 'SHOOT THE GLOWING RAMPS' },
      help: `
        <div><b>פליפרים</b> נגיעה בחצי השמאלי או הימני של המסך (אפשר את שניהם יחד)</div>
        <div><b>שיגור</b> החזקה על <bdi>LAUNCH</bdi> (או על הצד הימני) ושחרור. הכדור עולה בצינור, עובר ב-<bdi>CORE</bdi> וחוצה את החלק העליון. כוח השיגור בוחר נתיב, והנתיב המהבהב הוא <bdi>Skill Shot</bdi></div>
        <div><b><bdi>Nudge</bdi></b> החלקה מהירה של אצבע כלפי מעלה. יותר מדי מוביל ל-<bdi>TILT</bdi></div>
        <div><b>הרמפות</b> הפרסה הכרומית: <bdi><b>UPLINK</b></bdi> מהפתח השמאלי ו-<bdi><b>DOWNLINK</b></bdi> מהפתח הימני. החליפו צד תוך 7 שניות כדי לפתוח את המסילה (<bdi><b>DATA STREAM</b></bdi>)</div>
        <div><b>המסע</b>
          <ol class="steps">
            <li>💻 פרצו את הרשת (זריקות לרמפות)</li>
            <li>🧱 הפילו את 3 מטרות ה-<bdi>FIREWALL</bdi></li>
            <li>🔒 <bdi>UPLINK</bdi> נועל כדור ב-<bdi>CORE</bdi> (פעמיים). השלישית מפעילה <bdi><b>Overdrive Multiball</b></bdi>: <bdi>Jackpot</bdi> בכל רמפה, <bdi>Super Jackpot</bdi> דרך ה-<bdi><b>HYPERWIRE</b></bdi> האלכסוני</li>
            <li>🤖 הפילו את ה-<bdi>AI</bdi> (מכות ב-<bdi>MAINFRAME</bdi>, ברמפות ובמטרות)</li>
            <li>⚡ מה-<bdi>AI</bdi> השני: <bdi><b>Overload</b></bdi></li>
          </ol>
        </div>
        <div><b><bdi>N-E-O</bdi></b> שלושת הנתיבים למעלה: מכפיל, ובמולטיבול מדליקים <bdi>Add-a-Ball</bdi> ב-<bdi>UPLINK</bdi>. הפליפרים מזיזים את הנתיב הדולק</div>
        <div><b><bdi>PULSE</bdi></b> שלושת החצים הכחולים משמאל: הכדור שעובר עליהם מדליק אותם. כל השלושה מדליקים מחדש <bdi>Kickback</bdi> (השמאלי קודם), ואם שניהם כבר דולקים מקבלים בונוס <bdi>SURGE</bdi></div>
        <div><b><bdi>Tournament</bdi></b> <bdi>Ball save</bdi> של 8 שניות, ה-<bdi>Kickbacks</bdi> נדלקים מחדש רק בהשלמת <bdi>N-E-O</bdi>, וטבלת שיאים נפרדת</div>
        <div><b>קומבו</b> זריקות רצופות תוך 4 שניות, והפרס גדל בריבוע. <bdi><b>Extra Ball</b></bdi> נדלק ב-<bdi>UPLINK</bdi> אחרי הפלת ה-<bdi>AI</bdi> או 15 רמפות</div>`,
    },
  },
};

export default table;
