// Dragon Mountain v2: a new table drawn in code (tools/make_dragon_art.py paints the playfield from this
// geometry) with 3D toys (js/showcase.js): volcano, dragon on its lair, dragon-egg bumpers, knights' shields,
// forge, portcullis gate. Roles: volcano mouth = lock hole, dragon lair = gate + multiball,
// fire ramp = main ramp, lava ramp (left wireform), mountain orbit, forge = treasure + mission start.
import { makeTable } from './common.js';

export default function dragon() {
  return makeTable({
    id: 'dragon',
    field: { left: 55, laneIn: 664, laneOut: 705 },
    plunger: { laneTop: 300 },
    gates: [{ a: [55, 834], b: [72, 850], nx: 0, ny: -1 }],          // lane deflector (one-way): a falling ball leans toward the inlane
    walls: [
      [[55, 1050], [55, 420]],                                         // left wall
      [[288, 175], [330, 112], [430, 110], [482, 152]],                // top of the dragon nest (bumper glade)
      [[652, 480], [652, 1050]],                                       // right wall
      [[600, 600], [600, 700], [566, 790]],                            // orbit lane: inner wall with a slanted mouth toward the left flipper
    ],
    solids: [
      [[55, 60], [170, 60], [240, 120], [288, 175], [290, 300], [262, 380], [200, 420], [120, 430], [55, 430]],                     // volcano
      [[482, 152], [520, 92], [600, 92], [660, 110], [660, 480], [542, 480], [542, 446], [498, 446], [498, 470], [470, 330]],      // dragon lair (gate pocket)
      [[116, 700], [230, 650], [280, 700], [285, 760], [230, 760], [196, 750], [140, 750], [140, 790], [116, 800]],                // dwarven forge (mine notch)
    ],
    posts: [{ x: 325, y: 712, r: 6 }, { x: 455, y: 778, r: 6 }, { x: 600, y: 600, r: 6 }, { x: 566, y: 790, r: 6 }],
    lower: {
      cx: 372, postY: 1194, drainY: 1232, outlaneY: 1045,
      flipper: { lx: 251, rx: 493, y: 1137, len: 104, rest: 32 },
      funnelL: [[55, 1050], [305, 1238]], funnelR: [[652, 1050], [439, 1238]],
      slingL: [[178, 905], [172, 1015], [244, 1045]], slingR: [[566, 905], [572, 1015], [500, 1045]],
      guideL: [[100, 880], [100, 1040], [240, 1115]], guideR: [[612, 880], [612, 1040], [504, 1115]],
    },
    // three dragon eggs in the nest
    bumpers: [[330, 205, 26, 0xff9a30], [425, 205, 26, 0xffb040], [378, 285, 26, 0xff7a20]],
    drops: { centers: [[226, 462], [252, 479], [278, 496]], dir: [0.84, 0.54] },
    // the knights' shields: three stand-up targets on the right
    shields: [[505, 600, 14], [522, 648, 14], [539, 696, 14]],
    castleGate: { a: [498, 474], b: [542, 474], x: 520, y: 460 },
    holes: [
      { id: 'tower', x: 362, y: 438, r: 16, kick: { vx: 0, vy: 620 }, out: [362, 458] },
      { id: 'castle', x: 520, y: 460, r: 16, kick: { vx: -250, vy: 820 }, out: [520, 495] },
      { id: 'mystery', x: 300, y: 600, r: 17, kick: { vx: 160, vy: 520 } },                       // lava pit in the lake
      { id: 'mine', x: 168, y: 768, r: 18, kick: { vx: 0, vy: 260 }, out: [140, 905], tunnel: true },
    ],
    rollovers: [{ id: 'M', x: 78, y: 995, r: 15 }, { id: 'A', x: 138, y: 985, r: 15 }, { id: 'G', x: 590, y: 985, r: 15 }, { id: 'E', x: 632, y: 1040, r: 14 }],
    kickbacks: [{ side: 'L', x: 78, y: 1050 }, { side: 'R', x: 632, y: 1052 }],
    pool: { x: 385, y: 545, rx: 130, ry: 100, r: 95 },
    ramps: {
      crystal: { entry: { x: 452, y: 772, w: 84, diry: -1 }, minSpeed: 640, exit: { vx: -80, vy: 300 },
        pts: [[452, 772, 0], [505, 680, 28], [560, 590, 55], [615, 500, 80], [650, 420, 95], [660, 330, 105], [630, 270, 110], [570, 252, 105], [520, 272, 88], [482, 312, 58], [452, 342, 28], [432, 362, 2]] },
      tower: { entry: { x: 325, y: 700, w: 50, diry: -1 }, minSpeed: 520, exit: { vx: 30, vy: 280 },
        pts: [[325, 700, 0], [285, 630, 25], [230, 550, 50], [160, 470, 70], [105, 400, 82], [82, 330, 90], [112, 290, 92], [200, 288, 85], [300, 322, 65], [380, 352, 40], [410, 376, 12], [416, 392, 2]] },
      orbit: { entry: { x: 626, y: 600, w: 52, diry: -1 }, minSpeed: 520, exit: { vx: 0, vy: 400 },   // right lane up, over the top, down the left lane
        pts: [[626, 600, 0], [640, 500, 20], [655, 400, 30], [668, 320, 38], [690, 160, 48], [600, 72, 55], [450, 46, 58], [300, 46, 58], [150, 92, 55], [80, 250, 45], [65, 380, 35], [66, 520, 26], [70, 680, 20], [78, 820, 12], [110, 890, 4], [140, 905, 2]] },
      launch: { entry: { x: 684, y: 310, w: 34, diry: -1 }, minSpeed: 0, noScore: true, exit: { vx: 0, vy: 120 },
        pts: [[684, 310, 0], [684, 230, 20], [660, 150, 35], [560, 96, 45], [460, 104, 40], [410, 150, 25], [384, 205, 8], [378, 240, 2]] },
    },
    lamps: {
      dwarf: [[110, 632], [130, 626], [150, 623], [170, 622], [190, 623], [210, 626], [230, 630]],
      lowerRow: [[332, 1110], [352, 1110], [372, 1110], [392, 1110], [412, 1110]],
      arrows: { towerHole: [362, 505], towerRamp: [325, 668], orbit: [626, 640], castle: [520, 515], crystal: [458, 728], mine: [168, 832], mystery: [300, 642] },
      kick: { L: [78, 1075], R: [632, 1077] },
      mage: { M: [78, 995], A: [138, 985], G: [590, 985], E: [632, 1040] },
      towerLocks: [[200, 380], [225, 360], [250, 340]],
      towerRune: [262, 412], flame: [362, 470],
      castleGate: [[500, 438], [520, 432], [540, 438]],
      crystalGlow: [600, 560],
    },
    art: { playfield: 'assets/tables/dragon/playfield.jpg', targets: null, drawHoles: ['tower', 'castle', 'mystery', 'mine'],
      flameColor: [1.0, 0.35, 0.05], flameHot: [1.0, 0.9, 0.5], poolColor: [1.0, 0.75, 0.3], lampDim: false, rails3d: true, scoreScale: 0.3, bumperValue: 400, targetColor: 0xff8a3a,
      // showcase: volcanic world, 3D toys, insert lights, top display; the drawn-in-code board shows every ramp in 3D
      showcase: 'volcano', toys: true, bonusMax: 10, railColor: 0xd9772b, rails3dAll: true, rampColors: { crystal: 0xd8341c } },
    // missions: enter the dwarven forge to start the next one (see js/missions.js)
    missions: [
      { id: 'fire', name: 'מטח אש', text: '4 רמפות', event: 'ramp', goal: 4, time: 30, reward: 150000, icon: 'flame' },
      { id: 'camp', name: 'הגנת המחנה', text: '3 מגיני האבירים', event: 'shield', goal: 3, time: 25, reward: 120000, icon: 'shield' },
      { id: 'eggs', name: 'ביצי הדרקון', text: '15 פגיעות בביצים', event: 'bumper', goal: 15, time: 20, reward: 100000, icon: 'egg' },
      { id: 'wall', name: 'שבירת המחסום', text: '3 מטרות האבן', event: 'drop', goal: 3, time: 25, reward: 150000, icon: 'wall' },
      { id: 'climb', name: 'מסע בהר', text: '2 הקפות ההר', event: 'orbit', goal: 2, time: 30, reward: 150000, icon: 'mountain' },
      { id: 'heart', name: 'לב הלבה', text: '2 כניסות לפתח הר הגעש', event: 'hole:tower', goal: 2, time: 35, reward: 200000, icon: 'lava' },
    ],
    missionFinal: { name: 'זעם הדרקון', time: 30, reward: 1000000 },
    text: {
      name: 'הר הדרקון', emoji: '🐉', tag: 'הר הגעש · מאורת הדרקון · נפחיית הגמדים',
      towerHole: 'פתח הר הגעש', lock: 'נעילת לבה', lockSub: 'הר הגעש מתעורר',
      mb1: 'התפרצות הלבה', mb1Sub: 'ג׳קפוט בהר הגעש ובכל רמפה', mb1Jackpot: 'ג׳קפוט הלבה!',
      gate: 'מאורת הדרקון', gateOpen: 'מאורת הדרקון נפתחה!', gateOpenSub: 'הכניסו כדור למאורה',
      mb2: 'הדרקון התעורר!', mb2Sub: 'רמפת האש = ג׳קפוט', saved: 'הדרקון הובס!', savedAch: 'מנצח הדרקון',
      crystal: 'רמפת האש', towerRamp: 'רמפת הלבה', orbit: 'הקפת ההר', mine: 'הנפחייה',
      helpers: 'גבישים', ready: '7 הגבישים מוכנים', readySub: 'היכנסו לנפחייה!', treasure: 'אוצר הדרקון',
      drops: 'מחסום האבן נפל!', bless: 'ברכת האבירים', bumpers: 'מכפיל אש', bumpersSub: 'הביצים בוערות!',
      final: 'קרב הדרקון', mystery: 'בור הלבה', streak: 'נשימת הדרקון', poolJackpot: 'ג׳קפוט אגם הלבה', standups: 'המטרות הושלמו!',
    },
    practice: {
      crystal: { flipper: 'הפליפר השמאלי', feed: { x: 140, y: 905, vx: 0, vy: 260 } },
      towerRamp: { flipper: 'הפליפר הימני', feed: { x: 590, y: 930, vx: 0, vy: 260 } },
      orbit: { flipper: 'הפליפר השמאלי', feed: { x: 140, y: 905, vx: 0, vy: 260 } },
    },
    fx: { castle: [560, 250], gate: [520, 476] },
  });
}
