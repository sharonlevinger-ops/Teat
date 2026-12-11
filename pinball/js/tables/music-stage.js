// Table definition: Music Stage (artwork edition).
// Coordinates are pixels of the painted table at 704 x 1520 (assets/music-stage.jpg is the same
// picture at 2x), so every wall, flipper, record and ramp sits on the artwork.
// Same scale as Dragon & Castle: its physics, flipper and plunger values carry over.
import { drawMusicFx, drawRailShine } from './music-stage-fx.js';
import { rules, status, challenges } from './music-stage-rules.js';

// ---- ride routes, traced on the painted guitar, wah pedal and wires (image px) ----
// the big wire loop: from the guitar headstock up the right side, across the top to the hook over the records
const LOOP_UP = [[566, 560], [584, 552], [599, 535], [606, 510], [606, 475], [597, 442], [578, 412], [550, 394], [512, 384],
  [470, 381], [452, 390], [446, 410]];
// the guitar: up the neck from the mouth in the body to the headstock
const NECK = [[444, 806], [446, 778], [462, 735], [488, 676], [518, 615], [546, 576]];
// the wah pedal: up the pedal, round its top, onto the chrome rail down the left side to the left inlane
const PEDAL_UP = [[262, 596], [250, 566], [236, 534], [220, 512], [200, 502], [180, 507], [170, 524]];
const LEFT_RAIL = [[182, 508], [166, 528], [146, 556], [128, 592], [114, 636], [105, 688], [100, 745], [99, 800], [100, 855],
  [104, 900], [113, 934], [126, 960], [135, 984], [138, 1002]];   // same points as the art in over-rail.png

const HIDE_AMP = [515, 600, 600, 672];   // inside the amp behind the guitar (BACKSTAGE)
const AMP_IN = [560, 640];               // where a ball waits inside the amp

const deg = (d) => (d * Math.PI) / 180;

// Guide rail ending flush on top of a flipper pivot (no bump between rail and flipper).
function guideTo(top, pivot, r0, rRail = 4) {
  const dx = pivot[0] - top[0], dy = pivot[1] - top[1], L = Math.hypot(dx, dy);
  if (!L) return [...pivot];
  let nx = dy / L, ny = -dx / L;
  if (ny > 0) { nx = -nx; ny = -ny; }
  return [pivot[0] + nx * (r0 - rRail), pivot[1] + ny * (r0 - rRail)];
}

const FL = { r0: 11, r1: 7, length: 92 };
const pivotL = [227, 1212], pivotR = [466, 1212];
const lockLit = (g) => { const s = g.rules; return !!s && (s.lockLit || s.extraLit) && !s.mb && s.stage !== 'wizard'; };

const table = {
  id: 'music-stage',
  name: 'Music Stage',
  safeStorage: true, // corrupted saved values (high score, daily record) read as empty instead of breaking the game
  width: 704,
  height: 1520,
  viewport: { x: 0, y: 246, w: 704, h: 1140 },  // the painted backbox at the top is replaced by the real HUD
  balls: 3,
  maxMultiplier: 6,
  ballSaveSeconds: 15,
  tournament: { ballSave: 8 },
  drainY: 1330,

  physics: {
    gravity: 1300, ballRadius: 12, maxSpeed: 3400, rollingFriction: 0.05, wallFriction: 0.08,
    // the guitar and the wires roll for real: climbs cost speed, descents add it
    rampEnergy: { lift: 150000, friction: 70, min: 370, max: 1600 },
  },
  nudge: { side: 150, up: 180, tiltLimit: 3.2, decay: 0.55 },

  plunger: {
    rest: [667, 1272],
    zone: { x1: 645, x2: 690, y1: 1215, y2: 1292 },
    minSpeed: 700,
    maxSpeed: 1950,
    chargeTime: 0.9,
    pull: 0,
    // the plunge drops off the hook into the records: plunger strength picks the record (skill shot)
    marks: [
      { at: 0.72, label: 'J', lit: (g, s) => s.skillArmed && s.skillRec === 1 },
      { at: 0.92, label: 'P', lit: (g, s) => s.skillArmed && s.skillRec === 2 },
    ],
  },

  walls: [
    // ---- the records stage: wooden arc round the top and the right side ----
    { points: [[440, 402], [480, 398], [532, 406], [558, 428], [574, 466], [579, 508], [578, 540], [590, 610]], r: 4 },
    // a wooden wedge over the left of the stage: JAZZ sits against it, so no pocket can trap a ball
    // between the console, JAZZ and ROCK (or above JAZZ under the arc)
    { points: [[440, 402], [404, 412], [378, 428], [366, 452], [362, 480], [356, 503]], r: 4 },
    // mixing console bottom (ROCK sits against it)
    { points: [[356, 503], [283, 506]], r: 4 },
    // ---- wah pedal: its sides, the mouth's back wall, then down to the sax ----
    { points: [[283, 506], [286, 566]], r: 4 },
    { points: [[208, 506], [236, 598]], r: 4 },
    { points: [[240, 594], [248, 568], [278, 556], [286, 566]], r: 4, style: 'hidden' },
    // ---- the drum kit: the left wall of the stage (the sax is flat art: balls roll over it) ----
    { points: [[236, 598], [212, 636], [198, 676], [210, 708], [218, 752], [216, 806], [196, 828], [168, 842], [130, 842], [120, 862], [118, 900]], r: 4 },
    // ---- the amp and the guitar-pick plastic: the right wall of the stage ----
    { points: [[590, 610], [524, 618], [528, 662], [542, 690], [538, 726], [546, 772], [560, 800], [552, 830], [546, 936], [584, 946]], r: 4 },
    // ---- the guitar body is flat art (balls roll over it, under the raised neck); the ramp mouth is in its lower edge ----
    // ---- left side: outer wall, outlane, guitar-shaped guide onto the flipper, apron ----
    { points: [[46, 900], [46, 1168]], r: 4 },
    { points: [[46, 1168], [212, 1292]], r: 4 },
    // inlane guides: rounded at the bend like the painted guitar shape, so a ball rolls onto the flipper instead of bouncing over it
    { points: [[128, 954], [108, 990], [106, 1096], [107, 1108], [111, 1118], [118, 1126], [127, 1133], guideTo([127, 1133], pivotL, FL.r0)], r: 4 },
    { points: [[128, 954], [112, 938], [94, 952], [90, 1010], [86, 1100], [86, 1142], [206, 1226]], r: 4 }, // peaked top: no ledge
    { points: [[46, 900], [118, 900]], r: 3, style: 'hidden' },
    // ---- right side: guide onto the flipper (it closes against the wood: no right outlane) ----
    { points: [[584, 946], [580, 990], [580, 1096], [579, 1108], [575, 1118], [568, 1126], [559, 1133], guideTo([559, 1133], pivotR, FL.r0)], r: 4 },
    { points: [[584, 946], [606, 952], [606, 1132], [486, 1226]], r: 4 },
    // ---- plunger lane ----
    { points: [[642, 1296], [642, 540]], r: 4 },
    { points: [[692, 1296], [692, 470]], r: 4 },
    { points: [[642, 500], [692, 470]], r: 3, style: 'hidden' },
    { points: [[642, 1296], [692, 1296]], r: 2 },
    // right apron under the flipper
    { points: [[606, 1180], [482, 1292]], r: 4 },
  ],

  gates: [],
  posts: [],

  // the three records spin like pop bumpers
  bumpers: [
    { id: 'rock', x: 378, y: 530, r: 26, score: 100, kick: 760, flash: ['#ff9a3c', '#fff1d6'] },
    { id: 'jazz', x: 409, y: 454, r: 25, score: 100, kick: 760, flash: ['#3ff0ff', '#e8ffff'] },
    { id: 'pop', x: 500, y: 492, r: 26, score: 100, kick: 760, flash: ['#ff3fd0', '#ffe6fa'] },
  ],

  slingshots: [
    // cooldown: one score / sound per hit (the ball could touch the top corner twice within 8 ms)
    { id: 'slingL', points: [[166, 966], [226, 1124], [150, 1070]], kickEdge: 0, kick: 560, score: 10, cooldown: 0.05 },
    { id: 'slingR', points: [[530, 966], [543, 1070], [467, 1124]], kickEdge: 2, kick: 560, score: 10, cooldown: 0.05 },
  ],

  flippers: [
    { id: 'L', side: 'left', x: pivotL[0], y: pivotL[1], ...FL, rest: deg(28), up: deg(-30), upSpeed: 32, downSpeed: 18, restitution: 0.4, power: 0.77 },
    { id: 'R', side: 'right', x: pivotR[0], y: pivotR[1], ...FL, rest: deg(152), up: deg(210), upSpeed: 32, downSpeed: 18, restitution: 0.4, power: 0.77 },
  ],

  dropBanks: [],

  // the band: the bell of the sax and the bass drum
  standups: [
    { id: 'sax', a: [212, 730], b: [232, 770], score: 1000 },   // tilted up-right: a hit sends the ball back up, not straight down the middle
    { id: 'drums', a: [172, 842], b: [212, 810], score: 1000 },
  ],

  // left outlane only (the right guide closes against the wall)
  kickbacks: [
    { id: 'kickL', x1: 50, x2: 84, y1: 1030, y2: 1110, kick: [30, -1300], lamp: [66, 1064] },
  ],

  // KEYS: five rollovers across the painted keyboard; the round buttons under it light up
  lanes: [
    { id: 'K1', group: 'keys', x: 265, y: 888, r: 16, score: 300, color: '#ffd76a', glow: 26 },
    { id: 'K2', group: 'keys', x: 306, y: 888, r: 16, score: 300, color: '#ffd76a', glow: 26 },
    { id: 'K3', group: 'keys', x: 347, y: 888, r: 16, score: 300, color: '#ffd76a', glow: 26 },
    { id: 'K4', group: 'keys', x: 388, y: 888, r: 16, score: 300, color: '#ffd76a', glow: 26 },
    { id: 'K5', group: 'keys', x: 430, y: 888, r: 16, score: 300, color: '#ffd76a', glow: 26 },
  ],

  saucers: [],
  orbits: [],

  ramps: [
    {
      // left flipper: into the guitar body, up the neck, round the wire loop and off the hook into the records.
      // Lock lit: at the headstock it drops BACKSTAGE into the amp.
      id: 'guitar', name: 'GUITAR', minSpeed: 430, score: 5000, height: 0.9,
      entry: { x1: 412, x2: 482, y1: 774, y2: 828 }, entryCone: 35, // only shots up the neck go in, not balls crossing the mouth
      path: [...NECK, ...LOOP_UP], rise: 0.2, fall: 0.08,
      stops: [{ at: [566, 560], t: 0.01, event: 'backstage', when: lockLit }],
      exitVelocity: [-40, 160], exitCarry: 0.35, exitMax: 420,
    },
    {
      // right flipper: up the wah pedal, round its top and down the chrome rail on the left to the left inlane
      id: 'pedal', name: 'WAH-WAH', minSpeed: 600, score: 5000, height: 0.9,
      entry: { x1: 256, x2: 296, y1: 552, y2: 606 },
      path: [...PEDAL_UP.slice(0, 5), ...LEFT_RAIL], rise: 0.12, fall: 0.2,
      exitVelocity: [0, 160], exitCarry: 0.55, friction: 220, maxSpeed: 900,
    },
    {
      // ride-only: from the headstock down into the amp (lock, extra ball)
      id: 'backstage', name: 'BACKSTAGE', score: 0, silent: true, profile: 'down', startZ: 0.9, fall: 0.5, height: 0.9,
      path: [[566, 560], [578, 584], [574, 610], [562, 632], AMP_IN], hide: [HIDE_AMP], exitVelocity: [0, 0],
    },
    {
      // ride-only: the amp fires a ball back up onto the wire loop and off the hook into the records
      id: 'encore', name: '', score: 0, silent: true, profile: 'tunnel', height: 0.9,
      path: [AMP_IN, [576, 612], [590, 580], ...LOOP_UP.slice(2)], hide: [HIDE_AMP],
      exitVelocity: [-40, 160],
    },
    {
      // the plunge: up the lane, across onto the wire loop, round the top and off the hook into the records;
      // plunger strength picks where it drops (skill shot: the lit record)
      id: 'launch', name: '', minSpeed: 300, score: 0, silent: true,
      entry: { x1: 644, x2: 690, y1: 560, y2: 650 },
      path: [[667, 640], [667, 590], [662, 548], [648, 520], [628, 502], [610, 482], ...LOOP_UP.slice(5)],
      profile: 'tunnel', height: 0.9,
      exitAt: [448, 418],
      blend: 40,
      // plunger strength sets how the ball leaves the wire (skill shot: the lit record)
      exitVelocity: (g) => { const k = Math.max(0, Math.min(1, (g.lastLaunchPower - 0.6) / 0.4)); return k < 0.5 ? [-200, 120] : [180, 160]; },
    },
  ],

  // glow spots over the painted inserts
  lamps: [
    // the round buttons under the keyboard: one per KEY lit
    ...[265, 306, 347, 388, 430].map((x, i) => ({ x, y: 951, style: 'glow', color: '#ff5a3c', lit: (g) => !!g.lanes[i]?.lit })),
    // GUITAR insert (in front of the body): lock / jackpot / extra ball / RAIL COMBO window
    { x: 425, y: 806, style: 'glow', color: '#ffb347', blink: true, lit: (g, s) => lockLit(g) || s.mb || s.stage === 'wizard' || (s.lastId === 'pedal' && g.time - s.lastShot < 4) },
    // PEDAL inserts in the lane up to the wah pedal: combo / super jackpot
    { x: 322, y: 762, style: 'glow', color: '#ff4fd8', blink: true, lit: (g, s) => (s.mb && s.superLit) || (s.lastId === 'guitar' && g.time - s.lastShot < 4) },
    { x: 352, y: 788, style: 'glow', color: '#ff4fd8', blink: true, lit: (g, s) => s.mb || s.stage === 'wizard' },
  ],

  rules,
  status,
  challenges,

  theme: {
    background: '#0b0710',
    skin: {
      image: 'assets/music-stage.jpg',
      hide: ['walls', 'slings', 'bumpers', 'ramps', 'lanes', 'standups', 'saucerHole', 'plunger', 'labels', 'posts', 'drops'],
      anchors: { launch: [644, 1290, 692, 1384] },
      // raised art drawn over the free balls: the guitar neck (cut out of the artwork) and the chrome WAH-WAH rail on the left
      overlays: [
        { image: 'assets/music/over-neck.png', x: 414, y: 516, w: 176, h: 270, shadow: { dx: -11, dy: 18, blur: 9, alpha: 0.85 } },
        { image: 'assets/music/over-rail.png', x: 52, y: 486, w: 160, h: 538, shadow: { dx: -9, dy: 15, blur: 6, alpha: 0.85 } },
      ],
    },
    ball: { light: '#ffffff', mid: '#c9c2b8', dark: '#3a2e2a', tint: 'rgba(255,180,90,0.22)' },
    flipper: { body: '#f4efe6', rubber: '#d13a2a', trim: '#e8b04a' },
    bumper: { cap: '#e8b04a', ring: '#2a1408', glow: 'rgba(255,190,90,', base: '#1a1010' },
    sling: { plastic: '#d13a2a', rubber: '#f0f4ff', glow: 'rgba(255,160,80,', flash: ['#ffb347', '#fff1d6'] },
    rail: { dark: '#3a2a20', mid: '#b8a890', light: '#fff4e0' },
    lane: { on: '#ffd76a', off: '#3a2410' },
    drop: { face: '#3a1a10', edge: '#e8b04a', text: '#fff4e0' },
    standup: { face: '#e8b04a', edge: '#fff1d6' },
    saucer: { ring: '#e8b04a' },
    rampRails: { rail: '#e6dccb', shadow: 'rgba(0,0,0,0.38)', base: 'rgba(60,36,20,0.3)', tie: '#9a8a70' },
    rampFlash: ['#ffb347', '#ffd76a', '#fff1d6'],
    drawDynamic: drawMusicFx,
    // a light screen shake only on the hardest record / sling hits (about the top 10% measured in play)
    juice: { shake: 0.25, shakeAt: { bumper: 1400, sling: 900 } },
    drawAbove: drawRailShine,
    audio: 'band',
    quietStops: true,
    samples: {
      riff: 'assets/music/sfx/riff.mp3', crowd: 'assets/music/sfx/crowd.mp3', lock: 'assets/music/sfx/lock.mp3',
      wah: 'assets/music/sfx/wah.mp3', drumroll: 'assets/music/sfx/drumroll.mp3', cymbal: 'assets/music/sfx/cymbal.mp3',
    },
    sampleFallback: { riff: 'ramp', crowd: 'big', lock: 'saucer', wah: 'ramp', drumroll: 'launch', cymbal: 'drop' },
    voice: {
      dir: 'assets/music/voice',
      lines: ['Welcome to Music Stage', 'Ball saved', 'Game over', 'Shoot again!', 'Skill shot!', 'Soundcheck complete!',
        'Full band! Lock is lit', 'Backstage', 'Encore multiball!', 'Jackpot!', 'Super jackpot is lit', 'Super jackpot!',
        'Wah wah!', 'Guitar solo!', 'The crowd wants more!', 'Standing ovation!', 'World tour!', 'Extra ball is lit', 'Extra ball!',
        'Super combo!', 'Tilt!', 'Danger!', 'Second chance!', 'Gold record!', 'Voice on', 'Kickback relit', 'Full chord!'],
    },
    ui: {
      title: ['MUSIC', 'STAGE'], joiner: '', sub: 'PINBALL', welcome: 'Welcome to Music Stage', font: 'Righteous',
      coachAim: { he: 'כוונו לגיטרה (פליפר שמאלי) ולפדל (פליפר ימני). השורה למעלה אומרת מה המטרה הבאה', en: 'SHOOT THE GUITAR AND THE PEDAL' },
      help: `
        <div><b>פליפרים</b> נגיעה בחצי השמאלי או הימני של המסך (אפשר את שניהם יחד)</div>
        <div><b>שיגור</b> החזקה על <bdi>LAUNCH</bdi> ושחרור. הכדור עולה במסילה, מקיף את התקליטים ונופל מהוו. שיגור חלש פוגע ב-<bdi>JAZZ</bdi> וחזק ב-<bdi>POP</bdi>, והתקליט המהבהב הוא <bdi>Skill Shot</bdi></div>
        <div><b><bdi>Nudge</bdi></b> החלקה מהירה של אצבע כלפי מעלה. יותר מדי מוביל ל-<bdi>TILT</bdi></div>
        <div><b>הרמפות</b> <bdi><b>GUITAR</b></bdi> מהפליפר השמאלי: לתוך גוף הגיטרה, במעלה הצוואר, סביב המסילה ואל התקליטים. <bdi><b>WAH-WAH</b></bdi> מהפליפר הימני: במעלה הפדל ובמורד מסילת הכרום בצד שמאל אל המסלול השמאלי</div>
        <div><b>המסע</b>
          <ol class="steps">
            <li>🎚️ <bdi>Soundcheck</bdi>: זריקות לרמפות</li>
            <li>🎷 אספו את הלהקה: סקסופון, תופים, גיטרה וקלידים</li>
            <li>🔒 <bdi>GUITAR</bdi> נועל כדור במגבר (<bdi>BACKSTAGE</bdi>, פעמיים). השלישית מפעילה <bdi><b>Encore Multiball</b></bdi>: <bdi>Jackpot</bdi> בכל רמפה, <bdi>Super Jackpot</bdi> ב-<bdi><b>WAH-WAH</b></bdi></li>
            <li>📣 מלאו את מד הקהל (<bdi>CROWD HYPE</bdi>) עד <bdi>Standing Ovation</bdi></li>
            <li>🌍 אחרי שתי מחיאות כפיים: <bdi><b>World Tour</b></bdi></li>
          </ol>
        </div>
        <div><b><bdi>KEYS</bdi></b> חמשת הקלידים בפסנתר: כל קליד מנגן תו ומדליק כפתור. כל החמישה (<bdi>Full Chord</bdi>) מעלים את המכפיל, ובמולטיבול מדליקים <bdi>Add-a-Ball</bdi> ב-<bdi>GUITAR</bdi>. הפליפרים מזיזים את הקלידים הדולקים</div>
        <div><b>התקליטים</b> כל מכה מדליקה תקליט. שלושתם (<bdi>Gold Record</bdi>) מדליקים מחדש את ה-<bdi>Kickback</bdi>, ואם הוא כבר דולק מקבלים בונוס</div>
        <div><b><bdi>Tournament</bdi></b> <bdi>Ball save</bdi> של 8 שניות, ה-<bdi>Kickback</bdi> נדלק מחדש רק ב-<bdi>Full Chord</bdi>, וטבלת שיאים נפרדת</div>
        <div><b>קומבו</b> החלפת רמפות (<bdi>GUITAR</bdi> ↔ <bdi>WAH-WAH</bdi>) תוך 4 שניות, והפרס גדל בריבוע. <bdi><b>RAIL COMBO</b></bdi>: אחרי רכיבה על מסילת ה-<bdi>WAH-WAH</bdi> הכדור מגיע לפליפר השמאלי; קליעה ל-<bdi>GUITAR</bdi> תוך 4 שניות נותנת בונוס נוסף (נורת הגיטרה מהבהבת). <bdi><b>Extra Ball</b></bdi> נדלק ב-<bdi>GUITAR</bdi> אחרי <bdi>Standing Ovation</bdi> או 15 רמפות</div>`,
    },
  },
};

export default table;
