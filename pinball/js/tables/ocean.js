// Underwater Kingdom table. Roles: ship hole = lock, giant clam (pearl) = gate + multiball,
// glass ramp = main ramp, ship ramp, orbit around the jellyfish pen, treasure hole.
import { makeTable } from './common.js';

export default function ocean() {
  return makeTable({
    id: 'ocean',
    field: { left: 75, laneIn: 655, laneOut: 695 },
    plunger: { laneTop: 430 },
    walls: [
      [[75, 1000], [75, 420]],                                                   // left wall
      [[225, 80], [515, 80]],                                                     // top of the pen strip
      [[272, 165], [268, 330], [345, 410]],                                     // jellyfish pen, left side
      [[425, 410], [472, 330], [470, 170]],                                     // jellyfish pen, right side (gap at the bottom)
      [[642, 430], [642, 1000]],                                                  // right wall
    ],
    solids: [
      [[114, 676], [150, 658], [200, 680], [232, 720], [228, 750], [195, 740], [150, 742], [114, 762]],          // rock arch of the treasure cave
      [[75, 80], [225, 80], [230, 300], [215, 380], [175, 420], [75, 420]],                    // shipwreck
      [[515, 80], [650, 80], [650, 430], [590, 432], [530, 400], [515, 330]],                  // octopus reef
      [[300, 610], [330, 568], [380, 555], [430, 568], [462, 610], [430, 628], [405, 628], [405, 650], [355, 650], [355, 628], [330, 628]], // clam shell (pearl pocket)
    ],
    posts: [{ x: 190, y: 600, r: 6 }, { x: 600, y: 790, r: 6 }],
    lower: {
      cx: 375, postY: 1122, drainY: 1150, outlaneY: 965,
      flipper: { lx: 263, rx: 487, y: 1067, len: 90, rest: 31 },
      funnelL: [[75, 1000], [318, 1152]], funnelR: [[642, 1000], [428, 1152]],
      slingL: [[212, 878], [205, 960], [268, 988]], slingR: [[534, 878], [541, 960], [478, 988]],
      guideL: [[112, 870], [112, 960], [253, 1050]], guideR: [[600, 870], [600, 960], [497, 1050]],
    },
    bumpers: [[385, 190, 27, 0x8fd8ff], [312, 256, 27, 0xc89aff], [457, 256, 27, 0xff9ae0], [385, 330, 27, 0xb0a0ff]],
    drops: { centers: [[300, 452], [322, 466], [344, 480]], dir: [0.85, 0.52] },
    shields: [[568, 880, 16, true], [570, 912, 16, true], [572, 944, 16, true]], // seahorse rollovers in the right inlane
    standups: [[318, 792, 12], [385, 808, 12], [452, 792, 12]],   // pearls in the open water between the clam and the flippers
    castleGate: { a: [355, 652], b: [405, 652], x: 380, y: 640 },
    holes: [
      { id: 'tower', x: 270, y: 532, r: 17, kick: { vx: 120, vy: 600 }, out: [276, 545] },
      { id: 'castle', x: 380, y: 638, r: 16, kick: { vx: 0, vy: 700 }, out: [380, 672] },
      { id: 'mystery', x: 193, y: 672, r: 17, kick: { vx: 250, vy: 500 } },
      { id: 'mystery2', x: 583, y: 668, r: 17, kick: { vx: -250, vy: 500 } },
      { id: 'mine', x: 266, y: 825, r: 17, kick: { vx: 0, vy: 260 }, out: [150, 880], tunnel: true },
    ],
    rollovers: [{ id: 'M', x: 93, y: 915, r: 15 }, { id: 'A', x: 160, y: 900, r: 15 }, { id: 'G', x: 572, y: 975, r: 14 }, { id: 'E', x: 621, y: 915, r: 15 }],
    kickbacks: [{ side: 'L', x: 93, y: 970 }, { side: 'R', x: 621, y: 972 }],
    pool: { x: 385, y: 700, rx: 110, ry: 40, r: 60 },
    ramps: {
      crystal: { entry: { x: 572, y: 778, w: 56, diry: -1 }, minSpeed: 640, exit: { vx: -80, vy: 260 },
        pts: [[572, 778, 0], [600, 700, 25], [638, 600, 50], [628, 520, 70], [585, 470, 85], [545, 440, 95], [520, 400, 100], [528, 352, 96], [505, 330, 70], [495, 380, 35], [495, 425, 10], [495, 440, 2]] },
      tower: { entry: { x: 212, y: 590, w: 80, diry: -1 }, minSpeed: 460, exit: { vx: 0, vy: 380 },
        pts: [[212, 590, 0], [175, 520, 25], [135, 450, 45], [120, 390, 55], [140, 340, 62], [180, 320, 64], [150, 300, 62], [105, 330, 58], [90, 420, 50], [88, 560, 40], [90, 700, 28], [110, 820, 14], [150, 875, 2]] },
      orbit: { entry: { x: 240, y: 425, w: 64, diry: -1 }, minSpeed: 420, exit: { vx: 0, vy: 380 },
        pts: [[247, 425, 0], [247, 300, 18], [250, 160, 30], [300, 102, 38], [440, 102, 38], [492, 160, 30], [492, 300, 18], [492, 430, 2]] },
      orbitR: { as: "orbit", entry: { x: 494, y: 430, w: 44, diry: -1 }, minSpeed: 420, exit: { vx: 0, vy: 380 },   // same orbit, entered from the right lane
        pts: [[494, 430, 0], [492, 300, 18], [492, 160, 30], [440, 102, 38], [300, 102, 38], [250, 160, 30], [247, 300, 18], [245, 432, 2]] },
      launch: { entry: { x: 675, y: 440, w: 34, diry: -1 }, minSpeed: 0, noScore: true, exit: { vx: 0, vy: 150 },
        pts: [[675, 440, 0], [675, 350, 20], [650, 200, 40], [580, 102, 50], [470, 84, 45], [410, 108, 25], [388, 132, 6], [385, 150, 2]] },
    },
    lamps: {
      dwarf: [[115, 705], [130, 698], [145, 692], [160, 688], [175, 692], [190, 698], [205, 705]],
      lowerRow: [[335, 1062], [355, 1062], [375, 1062], [395, 1062], [415, 1062]],
      arrows: { towerHole: [270, 565], towerRamp: [212, 625], orbit: [247, 460], castle: [380, 690], crystal: [575, 742] },
      kick: { L: [93, 995], R: [621, 997] },
      mage: { M: [93, 915], A: [160, 900], G: [572, 975], E: [621, 915] },
      towerLocks: [[150, 250], [175, 240], [200, 230]],
      towerRune: [120, 160], flame: [385, 70],
      castleGate: [[355, 625], [380, 618], [405, 625]],
      crystalGlow: [600, 560],
    },
    art: { playfield: 'assets/tables/ocean/playfield.jpg', targets: null, drawHoles: ['castle'],
      flameColor: [0.2, 0.7, 1.0], flameHot: [0.9, 1.0, 1.0], poolColor: [0.4, 0.85, 1.0], lampDim: false, rails3d: true, poolLamps: true, standupColor: [0xfff3e0, 0xffc890], scoreScale: 0.32, bumperValue: 700, gateHits: 4, targetColor: 0x7fe6ff },
    text: {
      name: 'הממלכה התת-ימית', emoji: '🌊', tag: 'הספינה הטבועה · הצדפה והפנינה · מערת האוצר',
      towerHole: 'פתח הספינה', lock: 'נעילת הספינה', lockSub: 'הספינה הטבועה מתעוררת',
      mb1: 'מולטיבול השודדים', mb1Sub: 'ג׳קפוט בספינה ובכל רמפה', mb1Jackpot: 'ג׳קפוט השודדים!',
      gate: 'הצדפה', gateOpen: 'הצדפה נפתחה!', gateOpenSub: 'הכניסו כדור לפנינה',
      mb2: 'מסע הפנינה!', mb2Sub: 'רמפת הזכוכית = ג׳קפוט', saved: 'פנינת המלכה!', savedAch: 'פנינת המלכה',
      crystal: 'רמפת הזכוכית', towerRamp: 'רמפת הספינה', orbit: 'הקפת המדוזות', mine: 'מערת האוצר',
      helpers: 'צדפים', ready: '7 הצדפים מוכנים', readySub: 'היכנסו למערת האוצר!', treasure: 'תיבת האוצר',
      drops: 'שונית האלמוגים נפתחה!', bless: 'ברכת סוסוני הים', bumpers: 'מכפיל מדוזות', bumpersSub: 'המדוזות זוהרות!',
      final: 'זעם התמנון', mystery: 'מערבולת המסתורין', streak: 'גל הזכוכית', poolJackpot: 'ג׳קפוט הפנינה', standups: 'הפנינים נאספו!',
    },
    practice: {
      crystal: { flipper: 'הפליפר השמאלי', feed: { x: 150, y: 878, vx: 0, vy: 260 } },
      towerRamp: { flipper: 'הפליפר הימני', feed: { x: 580, y: 880, vx: 0, vy: 260 } },
      orbit: { flipper: 'הפליפר הימני', feed: { x: 580, y: 880, vx: 0, vy: 260 } },
    },
    fx: { castle: [380, 600], gate: [380, 655], octopus: [590, 230, 515, 430] },
    trapZone: { x0: 272, y0: 165, x1: 472, y1: 405, after: 4, out: [385, 420] },   // jellyfish pen
    current: { x: 375, y: 830, rx: 95, ry: 55, force: 420 },                            // sea current above the flippers
  });
}
