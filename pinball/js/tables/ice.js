// Ice Palace table. Roles: wolf den = lock hole, ice palace = gate + multiball,
// ice ramp = main ramp, left wire ramp, left orbit lane, ice cave = treasure.
import { makeTable } from './common.js';

export default function ice() {
  return makeTable({
    id: 'ice',
    field: { left: 52, laneIn: 664, laneOut: 708 },
    plunger: { laneTop: 405 },
    gates: [{ a: [52, 832], b: [70, 848], nx: 0, ny: -1 }],          // lane deflector (one-way): a falling ball leans toward the inlane, a kicked-back ball passes up
    walls: [
      [[52, 1050], [52, 340]],                                         // left wall (cliff covers above)
      [[228, 182], [300, 176], [380, 174], [455, 178], [466, 204]],    // top of the snowflake glade
      [[650, 425], [650, 1050]],                                       // right wall
    ],
    solids: [
      [[120, 712], [175, 684], [218, 700], [230, 740], [214, 790], [150, 796], [120, 806]],                // snow mound over the ice cave
      [[525, 830], [560, 795], [600, 805], [600, 875], [565, 892], [530, 868]],                                              // sled camp
      [[52, 90], [140, 92], [215, 150], [232, 210], [228, 300], [200, 345], [140, 352], [52, 350]],                                                   // wolf cliff
      [[466, 204], [500, 120], [560, 60], [650, 150], [650, 425], [600, 430], [568, 400], [548, 400], [548, 360], [512, 360], [512, 400], [470, 400], [440, 330], [452, 260]], // ice palace (gate pocket)
    ],
    posts: [{ x: 300, y: 770, r: 6 }, { x: 545, y: 790, r: 6 }],
    lower: {
      cx: 377, postY: 1196, drainY: 1232, outlaneY: 1045,
      flipper: { lx: 255, rx: 499, y: 1140, len: 103, rest: 32.5 },
      funnelL: [[52, 1050], [306, 1238]], funnelR: [[650, 1050], [448, 1238]],
      slingL: [[192, 905], [180, 1010], [247, 1043]], slingR: [[562, 905], [574, 1010], [507, 1043]],
      guideL: [[118, 880], [118, 1040], [250, 1117]], guideR: [[608, 880], [608, 1040], [504, 1117]],
    },
    bumpers: [[275, 258, 30, 0x9fd8ff], [385, 248, 30, 0xd8c8ff], [335, 350, 30, 0x7fffe0]],
    drops: { centers: [[294, 455], [320, 472], [346, 489]], dir: [0.84, 0.54] },
    shields: [[498, 918, 17], [460, 978, 17], [536, 992, 15]],
    standups: [[292, 742, 12], [375, 752, 12], [458, 742, 12]],   // frost crystals on the lake shore
    castleGate: { a: [512, 402], b: [548, 402], x: 530, y: 386 },
    holes: [
      { id: 'tower', x: 138, y: 368, r: 16, kick: { vx: 60, vy: 620 }, out: [146, 384], approach: { y: 425, x0: 125, x1: 270 } },
      { id: 'castle', x: 530, y: 378, r: 16, kick: { vx: -200, vy: 820 }, out: [530, 420] },
      { id: 'mystery', x: 455, y: 505, r: 17, kick: { vx: -300, vy: 600 } },
      { id: 'mine', x: 175, y: 835, r: 19, kick: { vx: 0, vy: 260 }, out: [150, 905], tunnel: true },
    ],
    rollovers: [{ id: 'M', x: 85, y: 995, r: 15 }, { id: 'A', x: 150, y: 985, r: 15 }, { id: 'G', x: 588, y: 985, r: 15 }, { id: 'E', x: 629, y: 998, r: 15 }],
    kickbacks: [{ side: 'L', x: 85, y: 1050 }, { side: 'R', x: 629, y: 1052 }],
    pool: { x: 375, y: 620, rx: 125, ry: 95, r: 90 },
    ramps: {
      crystal: { entry: { x: 520, y: 772, w: 92, diry: -1 }, minSpeed: 640, exit: { vx: -60, vy: 320 },
        pts: [[520, 772, 0], [565, 700, 25], [615, 600, 55], [640, 500, 80], [630, 452, 95], [590, 432, 105], [520, 430, 108], [470, 432, 95], [440, 438, 60], [425, 442, 20], [420, 444, 2]] },
      tower: { entry: { x: 264, y: 760, w: 74, diry: -1 }, minSpeed: 460, exit: { vx: 0, vy: 380 },
        pts: [[264, 760, 0], [230, 700, 25], [185, 600, 50], [152, 510, 70], [140, 440, 80], [120, 380, 88], [90, 360, 90], [70, 430, 84], [68, 560, 70], [68, 700, 52], [72, 800, 32], [98, 868, 14], [140, 912, 2]] },
      orbit: { entry: { x: 90, y: 445, w: 70, diry: -1 }, minSpeed: 520, exit: { vx: 0, vy: 400 },
        pts: [[90, 445, 0], [72, 330, 25], [82, 200, 40], [140, 100, 50], [300, 62, 55], [460, 62, 55], [600, 92, 50], [690, 180, 46], [688, 300, 42], [660, 450, 38], [642, 600, 30], [630, 750, 22], [615, 870, 10], [590, 930, 2]] },
      orbitR: { as: 'orbit', entry: { x: 608, y: 600, w: 70, diry: -1 }, minSpeed: 400, exit: { vx: 0, vy: 260 },   // right side up, over the top, down the left lane
        pts: [[608, 600, 0], [640, 480, 20], [688, 300, 35], [690, 180, 46], [600, 92, 50], [460, 62, 55], [300, 62, 55], [140, 100, 50], [84, 200, 40], [74, 330, 32], [68, 450, 26], [68, 580, 20], [68, 700, 16], [72, 800, 12], [98, 868, 6], [140, 912, 2]] },
      launch: { entry: { x: 686, y: 415, w: 34, diry: -1 }, minSpeed: 0, noScore: true, exit: { vx: -60, vy: 200 },
        pts: [[686, 415, 0], [686, 300, 25], [670, 180, 40], [600, 110, 48], [500, 110, 45], [430, 160, 30], [395, 200, 10], [380, 212, 2]] },
    },
    lamps: {
      dwarf: [[70, 742], [90, 736], [110, 732], [130, 730], [150, 732], [170, 736], [190, 742]],
      lowerRow: [[337, 1112], [357, 1112], [377, 1112], [397, 1112], [417, 1112]],
      arrows: { towerHole: [150, 410], towerRamp: [264, 728], orbit: [95, 485], castle: [530, 440], crystal: [548, 742] },
      kick: { L: [85, 1075], R: [629, 1077] },
      mage: { M: [85, 995], A: [150, 985], G: [588, 985], E: [629, 998] },
      towerLocks: [[150, 300], [175, 292], [200, 284]],
      towerRune: [128, 205], flame: [568, 62],
      castleGate: [[512, 352], [530, 344], [548, 352]],
      crystalGlow: [620, 560],
    },
    art: { playfield: 'assets/tables/ice/playfield.jpg', targets: null, drawHoles: ['castle', 'mystery'],
      flameColor: [0.2, 0.6, 1.0], flameHot: [0.85, 0.97, 1.0], poolColor: [0.45, 1.0, 0.8], lampDim: false, rails3d: true, iceSlide: true, poolLamps: true, scoreScale: 0.75, bumperValue: 1200, targetColor: 0x9fd8ff },
    text: {
      name: 'ארמון הקרח', emoji: '❄️', tag: 'מאורת הזאבים · ארמון הקרח · מערת הקרח',
      towerHole: 'מאורת הזאבים', lock: 'נעילת זאב', lockSub: 'הזאבים מתעוררים',
      mb1: 'מולטיבול הזאבים', mb1Sub: 'ג׳קפוט במאורה ובכל רמפה', mb1Jackpot: 'ג׳קפוט הזאבים!',
      gate: 'שער הארמון', gateOpen: 'שער הארמון נפתח!', gateOpenSub: 'הכניסו כדור לארמון',
      mb2: 'הזוהר הצפוני!', mb2Sub: 'רמפת הקרח = ג׳קפוט', saved: 'מלכת הקרח ניצלה!', savedAch: 'מלכת הקרח',
      crystal: 'רמפת הקרח', towerRamp: 'מסלול הצוק', orbit: 'הקפת השלג', mine: 'מערת הקרח',
      helpers: 'פתיתים', ready: '7 הפתיתים מוכנים', readySub: 'היכנסו למערת הקרח!', treasure: 'אוצר הקרח',
      drops: 'חומת הקרח נפלה!', bless: 'ברכת המגינים', bumpers: 'מכפיל פתיתים', bumpersSub: 'השלג מנצנץ!',
      final: 'סערת השלג', mystery: 'בור הקרח', streak: 'סופת קרח', poolJackpot: 'ג׳קפוט האגם הקפוא', standups: 'גבישי הכפור נשברו!',
    },
    practice: {
      crystal: { flipper: 'הפליפר השמאלי', feed: { x: 150, y: 905, vx: 0, vy: 260 } },
      towerRamp: { flipper: 'הפליפר הימני', feed: { x: 590, y: 930, vx: 0, vy: 260 } },
      orbit: { flipper: 'הפליפר הימני', feed: { x: 590, y: 930, vx: 0, vy: 260 } },
    },
    fx: { castle: [560, 280], gate: [530, 400] },
  });
}
