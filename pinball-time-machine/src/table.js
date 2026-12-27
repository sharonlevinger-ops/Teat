// Time Machine – table definition for the shared pinball engine.
// This file is one expression: a factory that returns the table object.
(() => {
  // ───────────────────────── 1. Tunables (everything a designer may want to change) ─────────────────────────
  const CFG = {
    ballSave: 15, mbSave: 8, maxMult: 5,
    // Bumper zone: the area the player marked. A ball may play here, but never for long.
    zone: {
      x0: 296, x1: 526, y0: 200, y1: 512, // includes the T-I-ME lanes above the bumpers
      free: 1.6,        // seconds of full-power bumpers
      hard: 3.0,        // after this the "time slip" carries the ball out
      cool: 1.5,        // how fast the timer drains once the ball is outside
      push: [.28, .62], // downward bias of a bumper kick: fresh / after `free`
      damp: [1, .62],   // kick strength: fresh / after `free`
      inward: .55,      // hits on top of the left/right bumper lean into the gap between them, not back up the lane
      slipSpeed: 560, slipMax: .9,
      exits: [
        { x: 324, y: 502, vx: -75, vy: 230 },
        { x: 482, y: 512, vx: -25, vy: 230 },
      ],
    },
    pts: { bumper: 3e3, sling: 1010, target: 15e3, lever: 15e3, lane: 5e3, top: 10e3, outlane: 25e3, ship: 25e3,
      horn: 5e4, boiler: 5e4, portal: 1e5, loop: 75e3, tower: 1e5, orbit: 75e3 },
    skill: 5e5, skillHold: 1.1,
    clock: { start: 2, secs: 30, factor: 2, tower: 2, extend: 5 },
    locks: 3, lockPts: 25e4,
    freeLocks: 2, // until the first multiball the lock stays lit for this many balls
    jackpot: { base: 1e6, step: 25e4, add: 1e5, max: 3e6, superAfter: 3, superMult: 2 },
    combo: { window: 8, step: 25e4, max: 1e6, rush: 5, rushPts: 5e5 },
    raid: { need: 15, award: 1e6, save: 8 },
    eras: {
      jurassic: { secs: 40, need: 14, each: 75e3, step: 1e4, bonus: 15e5, lane: 3 },
      egypt: { secs: 45, need: 3, each: 5e5, step: 25e4, bonus: 1e6 },
      west: { secs: 45, need: 4, each: 3e5, step: 5e4, bonus: 15e5 },
      london: { secs: 40, need: 3, each: 4e5, step: 1e5, bonus: 15e5 },
      future: { secs: 45, need: 5, each: 25e4, step: 5e4, bonus: 15e5 },
      end: { secs: 14, need: 5, each: 65e4, step: 0, bonus: 325e4, warn: 5 },
      intro: 2, save: 4, warn: 10, summary: 2,
    },
    wiz: { secs: 45, shot: 1e6, perEra: 25e4, grand: 1e7, intro: 1.8, saveAfter: 5, warn: 10, summary: 2.5 },
    mystery: { points: 5e5, save: 6 },
    hold: { horn: 1.1, lock: 1.2, quick: .35, travel: 1.7, lane: .3 },
    kick: { bumper: 880, sling: 480 },
    // moving gears and hands: radians per second. `kick` is the extra spin after the clock moves an hour
    motion: { on: true, idle: .3, era: .8, warp: -3.4, kick: 5, settle: 2.2 },
  };

  // ───────────────────────── 2. Static data ─────────────────────────
  const W = 720, H = 1220, MID = 337;
  const LANE = { x0: 648, x1: 692 };
  const C = { gold: '#ffd06a', amber: '#ffb04a', brass: '#f3d9a0', teal: '#7fe6d2', blue: '#9fd0ff', violet: '#c9a8ff',
    red: '#ff6a4a', green: '#a8f59a', sand: '#ffd68a', cyan: '#6af0ff', bone: '#f8ecd2' };
  const fmt = n => n.toLocaleString('en-US');
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const count = o => Object.keys(o).filter(k => o[k]).length;
  const asset = f => globalThis.__PB_ASSETS?.['time-machine/' + f] || './time-machine/' + f;
  const LAMPS = /*@LAMPS@*/{ tile: 64, cols: 10, lamps: [] }/*@END@*/;
  const LAMP = Object.fromEntries(LAMPS.lamps.map(([n, x, y], i) => [n, { i, x, y }]));

  const BUMP = { bumpL: [347, 352, 33], bumpR: [480, 352, 33], bumpF: [406, 446, 32] };
  const DOME = { bumpL: [347, 316, '255,190,90'], bumpR: [480, 322, '110,220,255'], bumpF: [407, 408, '255,190,90'] };
  const SHIP = [[338, 516], [358, 504], [385, 510], [430, 530], [466, 572], [462, 580], [425, 580], [375, 562], [348, 538]];
  const SHIPC = { x: 402, y: 545 };
  const CLOCK = { x: 337, y: 849 };
  const VORTEX = { x: 170, y: 262 };
  const LX = [336, 392, 448];

  // The six main shots. x/y: where the insert light sits, lx/ly: where its label goes.
  const SHOT = {
    horn: { name: 'PHONOGRAPH', he: 'שופר הפטיפון', x: 166, y: 612, lx: 226, ly: 640, rgb: '130,240,215', lamps: ['lockLit'] },
    boiler: { name: 'STEAM BOILER', he: 'מסלול דוד הקיטור', x: 160, y: 470, lx: 150, ly: 520, rgb: '255,170,90', lamps: ['boiler1', 'boiler2'] },
    portal: { name: 'TIME PORTAL', he: 'פורטל הזמן', x: 226, y: 466, lx: 236, ly: 512, rgb: '190,160,255', lamps: ['portal1', 'portal2'] },
    loop: { name: 'TIME LOOP', he: 'לולאת הזמן', x: 280, y: 416, lx: 288, ly: 436, rgb: '255,215,130', lamps: ['loop1'] },
    tower: { name: 'CLOCK TOWER', he: 'רמפת מגדל השעון', x: 526, y: 500, lx: 497, ly: 562, rgb: '160,215,255', lamps: ['tower1', 'tower2'] },
    orbit: { name: 'ORBIT', he: 'המסלול הימני', x: 594, y: 502, lx: 586, ly: 548, rgb: '255,190,110', lamps: ['orbit1', 'orbit2', 'orbit3'] },
  };
  const SHOTS = Object.keys(SHOT);
  const COMBO = ['boiler', 'portal', 'loop', 'tower', 'orbit'];
  const ERAS = ['jurassic', 'egypt', 'west', 'london', 'future'];
  const BOTTLES = ['gear', 'steam', 'coil', 'leverA', 'leverB', 'leverC'];
  const ERA = {
    jurassic: { title: 'JURASSIC ERA', goal: 'BUMPER STAMPEDE', rgb: '120,235,110', color: C.green, tint: '10,38,8', he: 'היורה' },
    egypt: { title: 'ANCIENT EGYPT', goal: 'CHASE THE SCARAB', rgb: '255,205,90', color: C.sand, tint: '46,26,0', he: 'מצרים העתיקה' },
    west: { title: 'WILD WEST', goal: 'SHOOT THE BOTTLES', rgb: '255,150,80', color: '#ffb27a', tint: '58,18,0', he: 'המערב הפרוע' },
    london: { title: 'LONDON 1885', goal: 'CATCH THE EXPRESS', rgb: '150,190,255', color: C.blue, tint: '8,16,44', he: 'לונדון 1885' },
    future: { title: 'YEAR 2085', goal: 'HIT THE AIRSHIP', rgb: '90,240,255', color: C.cyan, tint: '26,4,48', he: 'שנת 2085' },
    end: { title: 'END OF TIME', goal: 'HITS RESET THE CLOCK', rgb: '215,130,255', color: C.violet, tint: '4,0,12', he: 'קץ הזמן' },
  };

  // ───────────────────────── 3. Effects ─────────────────────────
  const FX = {
    bump: { sparks: [C.gold, 7, 240] },
    eject: { sound: [['steam', 1], ['launch', .8]], haptic: 'light', sparks: [C.bone, 12, 260] },
    shot: { sound: [['rampDone', .8]] },
    travel: { sound: [['warp', 1.1]], flash: [C.violet, .35], shake: 5, haptic: 'medium', show: ['portal', 1.6], sparks: [C.violet, 22, 320] },
    slip: { sound: [['steam', 1.1]], sparks: [C.bone, 14, 260] },
    tick: { sound: [['tick', 2.2]], haptic: 'light' },
    lane: { sound: [['targetLit', .8]] },
    letter: { sound: [['clang', .9]], haptic: 'light', sparks: [C.gold, 10, 220] },
    lockLit: { sound: [['ready', .9]], show: ['horn', 1] },
    portalLit: { sound: [['gears', 1], ['ready', .7, .35]], show: ['portal', 1.2] },
    sides: { sound: [['ready', .9]], haptic: 'light', show: ['sweep', 1.2] },
    mult: { sound: [['mult', 1]], flash: [C.gold, .22], show: ['sweep', 1.4] },
    mystery: { sound: [['gears', 1], ['mystery', 1, .25]], haptic: 'light', show: ['horn', 1.2] },
    combo: { sound: [['combo', 1.2]], flash: [C.violet, .2], haptic: 'medium', show: ['chase', 1.2] },
    frenzy: { sound: [['gears', 1.2], ['jackpot', .8, .2]], shake: 8, flash: [C.violet, .35], stop: 50, haptic: 'heavy', show: ['chase', 1.8] },
    skill: { sound: [['jackpot', .9]], flash: [C.teal, .3], haptic: 'medium', show: ['chase', 1.2] },
    kick: { sound: [['kickback', 1], ['steam', 1, .05]], shake: 7, flash: [C.teal, .2], stop: 45, haptic: 'medium' },
    lock: { sound: [['lock', 1], ['bell', .7, .2]], shake: 6, stop: 60, haptic: 'medium', show: ['horn', 1.3] },
    hour: { sound: [['clang', .7], ['tick', 1.6, .12]] },
    warp: { sound: [['bell', 1.3], ['bell', 1.2, .7], ['warp', 1.1, 1.2]], shake: 10, flash: [C.blue, .6], stop: 90, haptic: 'heavy', show: ['clock', 3] },
    raid: { sound: [['strike', 1.2], ['jackpot', .9, .2]], shake: 9, flash: [C.amber, .5], stop: 80, haptic: 'heavy', show: ['ship', 2.4], rain: 5 },
    ship: { sound: [['clang', 1]], shake: 3, haptic: 'light', sparks: [C.gold, 12, 260] },
    end: { sound: [['bell', 1.2], ['warp', 1.2, .4], ['gears', 1.1, 1]], shake: 12, flash: [C.violet, .6], stop: 110, haptic: 'heavy', show: ['clock', 2.6], rain: 5 },
    hit: { sound: [['strike', 1.3]], shake: 5, flash: [C.amber, .25], stop: 40, haptic: 'medium', sparks: [C.gold, 22, 300] },
    bottle: { sound: [['gunshot', 1.2], ['glass', 1.1, .07]], shake: 5, flash: [C.amber, .25], stop: 40, haptic: 'medium', sparks: ['#b9f0c8', 26, 320] },
    cleared: { sound: [['jackpot', 1], ['bell', 1, .5]], shake: 12, flash: [C.gold, .6], stop: 110, haptic: 'heavy', show: ['clock', 2.8], rain: 7 },
    timeUp: { sound: [['timeUp', 1]], haptic: 'light' },
    multiball: { sound: [['warp', 1.1], ['multiball', 1.5, .3], ['bell', 1, 1]], shake: 15, flash: [C.teal, .6], stop: 120, haptic: 'heavy', show: ['horn', 3.2] },
    jackpot: { sound: [['jackpot', 1]], shake: 6, flash: [C.gold, .35], stop: 50, haptic: 'heavy', show: ['chase', 1.8], sparks: [C.gold, 24, 300] },
    superLit: { sound: [['ready', 1, .35]], show: ['ship', 1.2] },
    superJackpot: { sound: [['strike', 1.2], ['jackpot', 1, .25]], shake: 12, flash: [C.gold, .6], stop: 90, haptic: 'heavy', show: ['ship', 2.4], rain: 5 },
    paradox: { sound: [['warp', 1.3], ['bell', 1.1, .6]], shake: 10, flash: [C.violet, .6], haptic: 'heavy', show: ['clock', 2], rain: 5 },
    grand: { sound: [['warp', 1.2], ['jackpot', 1, .4], ['bell', 1, .9], ['jackpot', .8, 1.3]], shake: 18, flash: [C.gold, .8], stop: 150, haptic: 'heavy', show: ['clock', 3.4], rain: 14 },
  };
  const FLASH_GAP = .35;

  function fx(g, id, at, pitch = 1) {
    const f = FX[id];
    if (!f) return;
    for (const [snd, vol = 1, wait = 0] of f.sound || []) wait ? g.after(wait, () => g.sfx.play(snd, pitch, vol)) : g.sfx.play(snd, pitch, vol);
    if (f.shake) g.shake(f.shake);
    if (f.flash && Math.abs(g.time - (g.vars.flashAt ?? -9)) >= FLASH_GAP) {
      g.vars.flashAt = g.time;
      g.flash(f.flash[0], f.flash[1] * (g.reduceFx ? .4 : 1));
    }
    if (f.stop && !g.reduceFx) g.hitStop(f.stop / 1e3);
    if (f.haptic) g.haptic(f.haptic);
    if (f.show) g.lightshow(...f.show);
    const n = v => Math.round(v * (g.reduceFx ? .5 : 1));
    if (at && f.sparks) g.sparks(at.x, at.y, f.sparks[0], n(f.sparks[1]), f.sparks[2]);
    for (let k = 0; k < n(f.rain || 0); k++) g.after(k * .15, () => g.sparks(80 + Math.random() * 500, 200 + Math.random() * 600, k % 2 ? C.gold : C.teal, 14, 220));
  }

  // ───────────────────────── 4. Geometry ─────────────────────────
  const FLIP = { y: 1067, L: 224, R: 450, rest: .6 };
  const mirror = pts => pts.map(([x, y]) => [675 - x, y]);
  const P_ORBIT = [[594, 500], [615, 440], [632, 370], [640, 300], [625, 230], [570, 175], [490, 148], [400, 138], [320, 160], [272, 220], [258, 290], [265, 350], [282, 412]];
  const P_PORTAL = [[224, 462], [205, 395], [185, 325], [168, 262], [200, 180], [250, 90], [281, 60], [283, 130], [285, 200], [278, 262], [235, 303], [165, 338], [105, 372], [72, 420], [58, 500], [53, 600], [68, 690], [100, 745], [116, 790], [118, 848]];
  const P_TOWER = [[527, 498], [558, 430], [588, 365], [605, 310], [640, 248], [684, 190], [660, 125], [590, 100], [510, 115], [464, 165], [490, 225], [575, 262], [645, 240], [682, 300], [668, 400], [664, 500], [668, 600], [655, 650], [610, 695], [572, 735], [556, 790], [556, 848]];
  const P_BOILER = [[160, 466], [125, 400], [95, 330], [72, 260], [75, 190], [110, 120], [180, 100], [240, 110], [300, 150], [340, 165], [392, 190]];
  const P_LAUNCH = [[670, 830], [671, 700], [668, 560], [660, 430], [655, 330], [640, 240], [590, 180], [510, 150], [430, 138], [392, 150]];
  const HORN = { x: 135, y: 555 };

  /** share of a path's length that lies before point `idx` */
  function part(path, idx) {
    let upTo = 0, all = 0;
    for (let k = 1; k < path.length; k++) {
      const d = Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
      all += d;
      if (k <= idx) upTo += d;
    }
    return upTo / all;
  }

  function build(b) {
    const plain = { style: 'none', e: .3 };
    const rail = { style: 'none', e: .2, f: .005, metal: true };
    const wall = (pts, o = plain) => b.wall(pts, o);
    const { x0, x1 } = LANE;
    // shooter lane
    wall([[x0, 1140], [x0, 790]]); wall([[x1, 1140], [x1, 790]]); wall([[x0, 790], [x1, 790]]); wall([[x0, 1140], [x1, 1140]]);
    // cabinet sides
    wall([[98, 738], [52, 800], [45, 815], [45, 1015], [110, 1060], [232, 1158], [232, 1205]]);
    wall([[594, 740], [625, 800], [629, 815], [629, 1015], [565, 1060], [443, 1158], [443, 1205]]);
    // lane guides
    const sx = Math.sin(FLIP.rest) * 14, cy = Math.cos(FLIP.rest) * 14;
    const gL = [[90, 848], [97, 955], [110, 985], [212, 1048]], under = [[86, 850], [86, 940], [88, 985], [100, 1010], [205, 1085]];
    wall([...gL, [FLIP.L + sx, FLIP.y - cy]], rail); wall([...mirror(gL), [FLIP.R - sx, FLIP.y - cy]], rail);
    wall(under); wall(mirror(under));
    b.post('postL', 88, 848, 5); b.post('postR', 587, 848, 5);
    // flippers + slings
    const flip = { len: 94, r0: 14, r1: 9, rest: FLIP.rest, up: -.46, upSpeed: 27, downSpeed: 19, e: .4, aim: [.62, 1.7] };
    b.flipper('flipL', { x: FLIP.L, y: FLIP.y, side: 'L', ...flip });
    b.flipper('flipR', { x: FLIP.R, y: FLIP.y, side: 'R', ...flip });
    const sA = [160, 824], sB = [212, 966], sC = [140, 926];
    b.sling('slingL', sA, sB, sC, CFG.kick.sling);
    b.sling('slingR', ...mirror([sA, sB, sC]), CFG.kick.sling);
    const sW = [sB, [200, 978], sC, [140, 832], [148, 816], sA];
    wall(sW); wall(mirror(sW));

    // left side: levers → horn → boiler lane → portal → loop
    b.target('leverA', 98, 738, 110, 700); b.target('leverB', 110, 700, 122, 662); b.target('leverC', 122, 662, 134, 624);
    wall([[134, 624], [143.4, 634.2]]);
    wall([[186.6, 601.8], [148, 540], [136.6, 474.7]]);
    wall([[183.4, 457.3], [198.2, 470.1]]);
    wall([[249.8, 453.9], [257.2, 414.8]]);
    // bumper zone + top lanes (one closed bowl, two exits at the bottom)
    wall([[302.8, 409.2], [300, 330], [296, 290], [300, 225], [300, 190], [492, 190], [492, 225], [500, 285], [522, 318], [527, 352], [510, 430], [499, 476], [501.6, 486.2]]);
    for (const x of [364, 420]) {
      wall([[x - 5, 226], [x - 5, 268]]); wall([[x + 5, 226], [x + 5, 268]]);
      b.post(null, x, 226, 6, { e: .3 }); b.post(null, x, 268, 6, { e: .3 });
    }
    for (const x of [305, 480]) wall([[x, 200], [x, 262], [x < 400 ? 297 : 497, 282]]);
    for (const id in BUMP) b.bumper(id, ...BUMP[id], CFG.kick.bumper);
    b.targetShape('ship', SHIP);
    // right side: tower ramp → orbit → GEAR / STEAM / COIL
    wall([[552.4, 509.8], [572, 488]]);
    wall([[616, 512], [600, 560], [562, 612], [560, 618]]);
    b.target('gear', 560, 618, 571, 658); b.target('steam', 571, 658, 583, 700); b.target('coil', 583, 700, 594, 740);

    for (const [x, y] of [[143.4, 634.2], [186.6, 601.8], [136.6, 474.7], [183.4, 457.3], [198.2, 470.1], [249.8, 453.9], [257.2, 414.8], [302.8, 409.2],
      [501.6, 486.2], [552.4, 509.8], [572, 488], [616, 512]]) b.post(null, x, y, 5, { e: .35 });

    const shot = (id, o) => {
      const r = b.ramp(id, { entryCone: .5, exitSpeed: 300, ...o });
      if (o.entryCone !== 0) {
        const { ax, ay, bx, by } = r.sensor, [dx, dy] = r.dir, d = 32;
        wall([[ax, ay], [ax + dx * d, ay + dy * d], [bx + dx * d, by + dy * d], [bx, by]]);
      }
      if (o.tunnel) r.tunnel = o.tunnel.map(k => part(o.path, k) * r.path.length);
      return r;
    };
    const aim = { range: 200, cone: .28, rate: 2.3 }, soft = { range: 170, cone: .22, rate: 2 };
    shot('portal', { lip: { x: 224, y: 462, axis: [-.3, -.954], width: 54 }, assist: aim, path: P_PORTAL, tunnel: [3, 6], climb: .15, minSpeed: 800, speed: 1900 });
    shot('tower', { lip: { x: 527, y: 498, axis: [.42, -.907], width: 56 }, assist: aim, path: P_TOWER, tunnel: [6.2, 8], climb: .2, minSpeed: 820, speed: 2100 });
    shot('loop', { lip: { x: 280, y: 412, axis: [-.12, -.993], width: 46 }, assist: soft, path: [...P_ORBIT].reverse(), tunnel: [2, 99], climb: .5, height: 0, minSpeed: 620, speed: 1900, exitSpeed: 400, exitDir: [-.66, .75] });
    shot('orbit', { lip: { x: 594, y: 500, axis: [.48, -.877], width: 50 }, assist: soft, path: P_ORBIT, tunnel: [2, 99], climb: .5, height: 0, minSpeed: 620, speed: 1900, exitSpeed: 300, exitDir: [-.05, 1] });
    shot('boiler', { lip: { x: 160, y: 466, axis: [-.35, -.937], width: 50 }, entryCone: .7, assist: soft, path: P_BOILER, tunnel: [2, 99], climb: .5, height: 0, minSpeed: 560, speed: 1700, exitSpeed: 10 });
    shot('horn', { lip: { x: 165, y: 618, axis: [-.6, -.8], width: 54 }, entryCone: 1.2, assist: { range: 170, cone: .24, rate: 2 },
      path: [[165, 618], [148, 585], [HORN.x, HORN.y]], tunnel: [1, 99], climb: .9, height: 0, minSpeed: 330, speed: 1200, exitSpeed: 10 });
    shot('launch', { entryCone: 0, lip: { x: 670, y: 830, axis: [0, -1], width: 40 }, path: P_LAUNCH, tunnel: [6, 99], climb: .5, height: .2, minSpeed: 700, speed: 2200, exitSpeed: 10, silent: true });

    b.rollover('outL', 68, 872, 14); b.rollover('inL', 117, 885, 14); b.rollover('inR', 558, 885, 14); b.rollover('outR', 607, 872, 14);
    LX.forEach((x, k) => b.rollover('top' + k, x, 250, 14));
    b.rollover('kickL', 65, 985, 17); b.rollover('kickR', 610, 985, 17);
    b.hole('drainL', { x0: 150, x1: 222, y0: 1095, y1: 1200, open: true });
    b.hole('drainR', { x0: 453, x1: 525, y0: 1095, y1: 1200, open: true });
  }

  // ───────────────────────── 5. Rules ─────────────────────────
  const newStats = () => ({ shots: 0, bumps: 0, eras: 0, ship: 0, hours: 0 });
  const newCombo = () => ({ last: null, t: -99, n: 0 });
  const newWiz = () => ({ phase: 'wait', at: 0, left: CFG.wiz.secs, age: 0, won: 0, got: {} });
  const clampInt = (v, lo, hi, d) => Number.isFinite(v) ? Math.floor(Math.max(lo, Math.min(hi, v))) : d;
  /** a ball that is really in play: free, or riding anything except the launch tube */
  const live = b => !b.held && !b.dead && (b.ride ? b.ride.ramp.id !== 'launch' : b.x < LANE.x0);
  const wizOn = v => !!v.wiz && (v.wiz.phase === 'intro' || v.wiz.phase === 'on');
  const eraOn = v => !!v.era && !v.era.end;
  const warpOn = v => v.warp > 0;
  const endReady = v => v.endLit && warpOn(v) && !v.era && !v.wiz && !v.multiball;
  const portalReady = v => v.portalLit && !v.era && !v.wiz && !v.multiball;
  const score = (g, pts, at, noMult) => g.addScore(pts * (warpOn(g.vars) ? CFG.clock.factor : 1), at, noMult);
  const save = (g, secs) => { g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time) + secs; };

  const rules = {
    ballSaveSecs: CFG.ballSave,
    tiltPerNudge: 34,
    init(g) {
      g.vars = {
        gsc: [false, false, false], portalLit: true, eraNo: 0, era: null, played: 0, wins: 0,
        levers: [false, false, false], lockLit: true, locks: 0,
        hour: CFG.clock.start, warp: 0, endLit: false,
        time: [false, false, false], low: [false, false, false, false], kickL: true, kickR: true,
        ship: 0, multiball: false, jackpot: CFG.jackpot.base, jacks: 0, superLit: false,
        combo: newCombo(), wiz: null, skill: null, lastMystery: null, stats: newStats(),
      };
    },
    ballStart(g) {
      const v = g.vars;
      Object.assign(v, { stats: newStats(), combo: newCombo(), multiball: false, superLit: false, jacks: 0, jackpot: CFG.jackpot.base,
        warp: 0, endLit: false, kickL: true, kickR: true, time: [false, false, false] });
      if (v.era) endEra(g, true);
      if (v.wiz && v.wiz.phase !== 'wait') v.wiz = null;
      setBumpers(g, true);
      v.skill = { cursor: Math.floor(Math.random() * 3), target: -1, until: 1e9 };
    },
    launch(g) {
      const s = g.vars.skill;
      if (!s || s.target >= 0) return;
      s.target = pick([0, 1, 2].filter(k => k !== s.cursor));
      s.until = g.time + 4;
      g.message(['SKILL SHOT', 'FLIPPERS PICK THE LANE'], 1.4, { prio: 3, color: C.teal });
    },
    update(g, dt = 0) {
      const v = g.vars;
      if (v.wiz) tickWiz(g, dt);
      if (v.era) tickEra(g, dt);
      if (v.warp > 0 && v.era?.id !== 'end' && g.balls.some(live)) tickWarp(g, dt);
      tickZone(g, dt);
      for (const b of g.balls) {
        // kickback: turn the ball into the inlane at the top of the outlane
        const k = b.kickTurn;
        if (k) {
          if (b.vy > 0 || b.ride) b.kickTurn = null;
          else if (b.y < k.y) {
            b.y = b.py = k.y; b.px = b.x; b.vx = k.dx * 130; b.vy = -170; b.kickTurn = null;
            g.sfx.play('save', 1, 1.2);
          }
        }
        // the portal counts the moment the ball dives into the vortex, not when it comes back
        const r = b.ride;
        if (r && r.ramp.id === 'portal' && !r.back && !r.seen && r.s >= r.ramp.tunnel[0]) { r.seen = true; enterPortal(g, b, r); }
      }
      const l = !!g.input?.left, r = !!g.input?.right;
      const turn = (r && !v.pressR ? 1 : 0) - (l && !v.pressL ? 1 : 0);
      v.pressL = l; v.pressR = r;
      if (turn && g.state === 'play' && !g.tilted) {
        if (v.skill) { v.skill.cursor = (v.skill.cursor + turn + 3) % 3; g.sfx.play('targetLit', .5); }
        else {
          const a = v.time, q = v.low;
          v.time = turn > 0 ? [a[2], a[0], a[1]] : [a[1], a[2], a[0]];
          v.low = turn > 0 ? [q[3], q[0], q[1], q[2]] : [q[1], q[2], q[3], q[0]];
        }
      }
      if (v.skill && g.time > v.skill.until) v.skill = null;
    },
    hit(g, el, ball) {
      if (el.kind === 'bumper') return hitBumper(g, el, ball);
      if (el.kind === 'sling') { score(g, CFG.pts.sling); return; }
      if (g.tilted) return;
      if (el.id === 'ship') return hitShip(g, ball);
      const k = ['gear', 'steam', 'coil'].indexOf(el.id);
      if (k >= 0) return hitGsc(g, k, ball);
      const n = ['leverA', 'leverB', 'leverC'].indexOf(el.id);
      if (n >= 0) hitLever(g, n, ball);
    },
    rollover(g, el, ball) {
      if (g.tilted || ball.vy <= 0) return;
      const v = g.vars, id = el.id;
      if (id.startsWith('top')) return topLane(g, +id[3], ball);
      const n = ['outL', 'inL', 'inR', 'outR'].indexOf(id);
      if (n >= 0) { score(g, id[0] === 'i' ? CFG.pts.lane : CFG.pts.outlane); return lowLane(g, n); }
      if (id === 'kickL' && v.kickL) { v.kickL = false; kickback(g, ball, 'L'); }
      else if (id === 'kickR' && v.kickR) { v.kickR = false; kickback(g, ball, 'R'); }
    },
    hole(g, el, ball) {
      if (!el.id.startsWith('drain')) return false;
      g.drain(ball);
      return true;
    },
    rampComplete(g, ramp, ball) {
      const id = ramp.id;
      if (id === 'launch') return toTopLanes(g, ball, true);
      g.vars.skill = null;
      if (id === 'portal') { if (g.practice) g.addScore(CFG.pts.portal, ball); return; }
      if (g.tilted || g.practice) {
        if (g.practice) g.addScore(CFG.pts[id], ball);
        if (id === 'horn') fromHorn(g, ball, CFG.hold.quick);
        if (id === 'boiler') toTopLanes(g, ball);
        return;
      }
      const wait = shotMade(g, id, ball);
      if (id === 'horn') fromHorn(g, ball, wait);
      if (id === 'boiler') toTopLanes(g, ball);
    },
    restore(g) {
      const v = g.vars;
      Object.assign(v, { multiball: false, era: null, warp: 0, endLit: false, superLit: false, jacks: 0, jackpot: CFG.jackpot.base, combo: newCombo(), flashAt: -9 });
      for (const k of ['kickFlash', 'hourT', 'raidT', 'timeT', 'lowT', 'slipT', 'travelT']) v[k] = null;
      for (const [k, n] of [['gsc', 3], ['levers', 3], ['time', 3], ['low', 4]]) v[k] = Array.from({ length: n }, (_, j) => !!v[k]?.[j]);
      v.locks = clampInt(v.locks, 0, CFG.locks - 1, 0);
      v.hour = clampInt(v.hour, 0, 11, CFG.clock.start);
      v.eraNo = clampInt(v.eraNo, 0, 1e6, 0);
      v.played = clampInt(v.played, 0, ERAS.length, 0);
      v.wins = clampInt(v.wins, 0, ERAS.length, 0);
      v.ship = clampInt(v.ship, 0, CFG.raid.need - 1, 0);
      v.wiz = v.wiz?.phase === 'wait' ? newWiz() : null;
      if (!v.wiz && v.played >= ERAS.length) v.played = v.wins = 0;
    },
    multiballEnd(g) {
      const v = g.vars;
      if (!v.multiball) return;
      Object.assign(v, { multiball: false, jackpot: CFG.jackpot.base, superLit: false, jacks: 0 });
      g.message(['MULTIBALL', 'OVER'], 1.6, { prio: 4 });
    },
    ballOver(g, last) {
      const v = g.vars;
      if (v.era) endEra(g, true);
      if (last || v.wiz?.phase !== 'wait') v.wiz = null;
    },
    bonus(g) {
      const s = g.vars.stats, v = g.vars;
      return [
        { label: 'Shots', n: s.shots, value: s.shots * 25e3 },
        { label: 'Clock hours', n: s.hours, value: s.hours * 25e3 },
        { label: 'Eras conquered', n: s.eras, value: s.eras * 25e4 },
        { label: 'Airship hits', n: s.ship, value: s.ship * 1e4 },
        { label: 'Eras visited', n: v.played, value: v.played * 5e4 },
        { label: 'Bumpers', n: s.bumps, value: s.bumps * 1e3 },
      ].filter(r => r.value > 0);
    },
    nearMiss(g) {
      const v = g.vars, out = [], iso = s => '\u2068' + s + '\u2069';
      const left = (n, one, many) => n === 1 ? one : `עוד ${n} ${many}`;
      out.push({ pct: v.played / ERAS.length, text: `${left(ERAS.length - v.played, 'עוד תקופה אחת', 'תקופות')} ל-${iso('PARADOX')} (${iso(v.played + '/' + ERAS.length)})` });
      if (!g.stats.multiballs) out.push({ pct: v.locks / CFG.locks, text: `${left(CFG.locks - v.locks, 'עוד נעילה אחת', 'נעילות')} ל-${iso('Chrono Multiball')} (${iso(v.locks + '/' + CFG.locks)})` });
      if (!g.stats.warps) out.push({ pct: v.hour / 12, text: `${left(12 - v.hour, 'עוד שעה אחת', 'שעות')} ל-${iso('TIME WARP')} וניקוד כפול (${iso(v.hour + '/12')})` });
      out.push({ pct: v.ship / CFG.raid.need, text: `${left(CFG.raid.need - v.ship, 'עוד פגיעה אחת', 'פגיעות')} בספינת האוויר לפרס של ${iso(fmt(CFG.raid.award))}` });
      return out.filter(o => o.pct > 0 && o.pct < 1).sort((a, b) => b.pct - a.pct).slice(0, 2);
    },
    summary(g) {
      const s = g.stats;
      return [
        ['רמפות ומסלולים', s.shots || 0],
        ['תקופות שהושלמו', (s.eras || 0) + ' / ' + (s.erasStarted || 0)],
        ['Time Warp', s.warps || 0],
        ['ספינת האוויר', s.ship || 0],
        ['Multiball', s.multiballs || 0],
        ['ג׳קפוטים', s.jackpots || 0],
        ['קומבו', s.maxCombo ? 'x' + s.maxCombo : '-'],
        ['מכפיל מקסימלי', (s.maxMult || 1) + 'X'],
        ...(s.wizards ? [['PARADOX', s.wizards], ['Grand', s.grands || 0]] : []),
      ];
    },
  };

  // ── 5a. Bumper zone: keeps the marked area lively but never sticky ──
  function setBumpers(g, on) { for (const id in BUMP) g.el[id].active = on; }

  function tickZone(g, dt) {
    const Z = CFG.zone;
    let slipping = false;
    for (const b of g.balls) {
      if (!b.free) { b.slip = null; b.zone = 0; continue; }
      if (b.still > .5 && b.y < 980 && b.x < LANE.x0) { b.vx = (b.x < MID ? 1 : -1) * rnd(90, 140); b.still = 0; } // balanced on a tip
      const inside = b.x > Z.x0 && b.x < Z.x1 && b.y > Z.y0 && b.y < Z.y1;
      b.zone = inside ? (b.zone || 0) + dt : Math.max(0, (b.zone || 0) - dt * Z.cool);
      if (!b.slip && inside && b.zone > Z.hard) {
        const e = Z.exits.reduce((a, c) => Math.hypot(c.x - b.x, c.y - b.y) < Math.hypot(a.x - b.x, a.y - b.y) ? c : a);
        b.slip = { e, t: 0 };
        g.vars.slipT = g.time; g.vars.slipX = b.x; g.vars.slipY = b.y;
        g.stat('slips'); g.event('slip');
        fx(g, 'slip', b);
        g.popup(b.x, b.y - 26, 'TIME SLIP', { color: C.teal, size: 17 });
      }
      if (!b.slip) continue;
      // out of a top lane first, then in a straight line to the exit
      const { e } = b.slip, above = b.y < 292, dx = above ? 0 : e.x - b.x, dy = above ? 40 : e.y - b.y, d = Math.hypot(dx, dy);
      b.slip.t += dt;
      if (d < 16 || b.y > e.y || b.slip.t > Z.slipMax) {
        const out = b.y > Z.y1 - 45;
        b.slip = null; b.zone = out ? 0 : Z.hard; // blocked on the way: try again at once
        if (out) { b.vx = e.vx + rnd(-15, 15); b.vy = e.vy; }
      } else {
        b.vx = dx / d * Z.slipSpeed; b.vy = dy / d * Z.slipSpeed;
        slipping = true;
      }
    }
    setBumpers(g, !slipping);
  }

  function hitBumper(g, el, ball) {
    const v = g.vars, Z = CFG.zone, tired = (ball.zone || 0) > Z.free;
    if (!g.tilted && !g.practice) {
      const [x, y] = DOME[el.id], at = { x, y };
      fx(g, 'bump', at);
      v.stats.bumps++; g.stat('bumps'); g.event('bumper');
      score(g, tired ? 1e3 : CFG.pts.bumper);
      if (eraOn(v) && v.era.id === 'jurassic') eraHit(g, at);
    }
    // every kick leans towards the way out, more so when the ball has stayed long enough
    const sp = Math.hypot(ball.vx, ball.vy) || 1, push = Z.push[tired ? 1 : 0], damp = Z.damp[tired ? 1 : 0];
    let ux = ball.vx / sp, uy = ball.vy / sp;
    if (uy < 0) uy *= 1 - push;
    uy += push;
    if (el.id !== 'bumpF' && ball.y < el.y) ux += (el.id === 'bumpL' ? 1 : -1) * Z.inward;
    if (tired && el.id !== 'bumpF') ux += (MID + 69 - ball.x) / 260;
    if (uy > 0) { // do not aim a bumper kick straight down the middle
      const drop = 1085 - ball.y, land = ball.x + ux / uy * drop - MID;
      if (Math.abs(land) < 62) ux += ((land < 0 ? -62 : 62) - land) / drop * uy;
    }
    const n = Math.hypot(ux, uy) || 1;
    ball.vx = ux / n * sp * damp; ball.vy = uy / n * sp * damp;
  }

  // ── 5b. Launch, top lanes, horn ──
  function toTopLanes(g, ball, launched) {
    const v = g.vars, s = launched ? v.skill : null;
    let lane = 0;
    g.holdBall(ball, { holdX: 392, holdY: 160, hidden: true }, s ? CFG.skillHold : CFG.hold.lane, () => {
      const open = [0, 1, 2].filter(k => !v.time[k]);
      lane = s && v.skill === s ? s.cursor : pick(open.length && Math.random() < .6 ? open : [0, 1, 2]);
      return { x: LX[lane], y: 214, vx: rnd(-14, 14), vy: 130 };
    }, b => {
      b.zone = 0;
      fx(g, 'eject', { x: LX[lane], y: 214 });
      if (!s || v.skill !== s) return;
      v.skill = null;
      if (s.cursor === s.target && !g.tilted) {
        const won = score(g, CFG.skill, { x: LX[lane], y: 300 });
        g.event('skillShot'); fx(g, 'skill');
        g.message(['SKILL SHOT', fmt(won)], 2, { prio: 6, blink: true, color: C.teal });
      } else g.message(['MISSED', 'SKILL SHOT'], 1.2, { prio: 2 });
    });
  }

  const hornOut = () => ({ x: 262, y: 712, vx: rnd(-35, -5), vy: 120 });
  function fromHorn(g, ball, wait) {
    g.holdBall(ball, { holdX: HORN.x, holdY: HORN.y, hidden: true }, wait, hornOut, b => fx(g, 'eject', b));
  }

  function topLane(g, k, ball) {
    const v = g.vars;
    score(g, CFG.pts.top, ball);
    if (g.practice || v.time[k]) return;
    v.time[k] = true; fx(g, 'lane');
    if (!v.time.every(Boolean)) return;
    v.time = [false, false, false]; v.timeT = g.time;
    g.event('time');
    multUp(g, 'T · I · ME');
  }

  function lowLane(g, n) {
    const v = g.vars;
    if (g.practice || v.low[n]) return;
    v.low[n] = true; fx(g, 'lane');
    if (!v.low.every(Boolean)) return;
    v.low = [false, false, false, false]; v.lowT = g.time; v.kickL = v.kickR = true;
    g.event('low'); fx(g, 'sides');
    const won = score(g, 1e5, CLOCK);
    g.message(['REWIND READY', '+' + fmt(won)], 1.6, { prio: 3, color: C.teal });
  }

  function multUp(g, title) {
    if (g.mult >= CFG.maxMult) {
      const won = score(g, 1e5);
      if (title) g.message([title, fmt(won)], 1.6, { prio: 4 });
      return;
    }
    g.mult++; fx(g, 'mult');
    if (title) g.message([title, 'MULTIPLIER ' + g.mult + 'X'], 2, { prio: 4, color: C.gold });
  }

  function kickback(g, ball, side) {
    const left = side === 'L';
    Object.assign(ball, { x: left ? 65 : 610, y: 972, vx: 0, vy: -2100, kickTurn: { y: 838, dx: left ? 1 : -1 } });
    g.vars.kickFlash = { side, t: g.time };
    g.event('kickback'); fx(g, 'kick');
    g.message(['REWIND!', 'BALL SAVED'], 1.4, { prio: 5, color: C.teal });
  }

  // ── 5c. Shots ──
  /** scores a main shot and returns how long a holding shot should keep the ball */
  function shotMade(g, id, ball) {
    const v = g.vars, S = SHOT[id];
    fx(g, 'shot'); v.stats.shots++; g.stat('shots');
    const won = score(g, CFG.pts[id], ball);
    if (wizOn(v)) { wizHit(g, id); return CFG.hold.quick; }
    let wait = id === 'horn' ? CFG.hold.horn : 0, said = false;
    if (v.multiball) { said = mbShot(g, id, ball); wait = .5; }
    else if (eraOn(v)) {
      said = eraShot(g, id);
      wait = Math.min(wait, .6);
      if (id === 'horn' && v.lockLit && !said && v.era.id !== 'end' && v.locks < CFG.locks - 1) { addHour(g, id); return lockBall(g, ball); }
    } else if (id === 'horn') {
      addHour(g, id);
      if (v.lockLit) return lockBall(g, ball);
      mystery(g);
      return wait;
    }
    if (id === 'loop' || id === 'orbit') lightLetter(g);
    if (id === 'boiler' && !v.lockLit && !v.multiball) pullLever(g, 0, { x: 118, y: 680 });
    said = combo(g, id, ball) || said;
    said = addHour(g, id) || said;
    if (!said) g.message([S.name, fmt(won)], 1.3, { prio: 2 });
    return wait;
  }

  function enterPortal(g, ball, ride) {
    const v = g.vars;
    v.travelT = g.time;
    if (g.practice || g.tilted) return;
    v.skill = null;
    const wizBusy = wizOn(v), start = endReady(v) ? 'end' : portalReady(v) ? ERAS[v.eraNo % ERAS.length] : null;
    const at = { ...VORTEX };
    if (start) {
      fx(g, 'shot'); v.stats.shots++; g.stat('shots');
      score(g, CFG.pts.portal, at);
      combo(g, 'portal', at, true);
      startEra(g, start);
    } else shotMade(g, 'portal', at);
    // the ball really disappears for a moment, then comes out of the brass pipe
    const wait = start ? CFG.hold.travel : wizBusy || v.multiball ? .25 : .4;
    const { ramp } = ride, s = ramp.tunnel[1];
    ball.ride = null;
    g.holdBall(ball, { holdX: VORTEX.x, holdY: VORTEX.y, hidden: true }, wait, { x: 281, y: 60, vx: 0, vy: 0 }, b => {
      b.ride = { ramp, s, v: 900, ox: 0, oy: 0, back: false, seen: true };
      g.sfx.play('ramp', 1, .7);
      g.sparks(281, 66, C.violet, 14, 240);
    });
  }

  function hitGsc(g, k, ball) {
    const v = g.vars;
    if (g.practice) { g.addScore(CFG.pts.target, ball); return; }
    score(g, CFG.pts.target);
    if (v.multiball) addJackpot(g, ball);
    bottle(g, BOTTLES[k]);
    lightLetter(g, k);
  }

  /** lights GEAR / STEAM / COIL number k, or the next dark one when k is already lit; true when it lit something */
  function lightLetter(g, k = 0) {
    const v = g.vars;
    if (v.portalLit || wizOn(v) || v.wiz) return false;
    if (v.gsc[k]) k = v.gsc.indexOf(false);
    v.gsc[k] = true;
    fx(g, 'letter', LAMP[['gear', 'steam', 'coil'][k]]);
    if (v.gsc.every(Boolean)) openPortal(g, 'GEAR STEAM COIL');
    return true;
  }

  function openPortal(g, title) {
    const v = g.vars;
    v.gsc = [false, false, false]; v.portalLit = true;
    g.event('portal');
    if (v.multiball || wizOn(v) || v.wiz) return;
    fx(g, 'portalLit');
    g.message([title, 'PORTAL IS OPEN'], 1.8, { prio: 4, color: C.violet });
  }

  function hitLever(g, n, ball) {
    const v = g.vars;
    if (g.practice) { g.addScore(CFG.pts.lever, ball); return; }
    score(g, CFG.pts.lever);
    if (v.multiball) addJackpot(g, ball);
    bottle(g, BOTTLES[3 + n]);
    pullLever(g, n, ball);
  }

  function pullLever(g, n, ball) {
    const v = g.vars;
    if (wizOn(v)) return;
    if (v.levers[n]) n = v.levers.indexOf(false);
    v.levers[n] = true; fx(g, 'letter', ball);
    if (!v.levers.every(Boolean)) return;
    v.levers = [false, false, false]; g.event('levers');
    if (v.lockLit) {
      const won = score(g, 25e4, ball);
      fx(g, 'sides'); g.message(['LEVERS PULLED', fmt(won)], 1.6, { prio: 3, color: C.teal });
    } else lightLock(g, 'LEVERS PULLED');
  }

  function lightLock(g, title) {
    const v = g.vars;
    v.lockLit = true;
    if (v.multiball || wizOn(v)) return;
    fx(g, 'lockLit'); g.message([title, 'LOCK IS LIT'], 1.8, { prio: 4, color: C.teal });
  }

  function hitShip(g, ball) {
    const v = g.vars;
    // the hull is slippery: a ball that lands on top always rolls off
    if (ball.y < 545 && Math.abs(ball.vx) < 60) ball.vx = ball.x < 390 ? -120 : 120;
    if (g.practice) { g.addScore(CFG.pts.ship, ball); return; }
    if (g.time - (v.shipT ?? -9) < .35) return;
    v.shipT = g.time;
    score(g, CFG.pts.ship); v.stats.ship++; g.stat('ship'); g.event('ship');
    fx(g, 'ship', ball);
    if (v.multiball) {
      if (!v.superLit) return addJackpot(g, ball);
      const won = score(g, v.jackpot * CFG.jackpot.superMult, SHIPC, true);
      v.superLit = false; v.jacks = 0;
      g.stat('jackpots'); g.event('jackpot'); g.event('superJackpot'); fx(g, 'superJackpot');
      g.message(['SUPER JACKPOT', fmt(won)], 2.4, { blink: true, prio: 8, color: C.gold });
      return;
    }
    if (eraOn(v)) { if (v.era.id === 'future') eraHit(g, SHIPC); return; }
    if (wizOn(v)) return;
    v.ship++;
    if (v.ship < CFG.raid.need) {
      g.popup(SHIPC.x, SHIPC.y - 44, 'AIRSHIP ' + v.ship + '/' + CFG.raid.need, { color: C.amber, size: 15 });
      return;
    }
    v.ship = 0; v.raidT = g.time;
    const won = score(g, CFG.raid.award, SHIPC, true);
    save(g, CFG.raid.save); g.event('raid'); fx(g, 'raid');
    g.message(['AIRSHIP RAID', fmt(won)], 2.4, { blink: true, prio: 7, color: C.amber });
  }

  // ── 5d. The big clock and TIME WARP ──
  function addHour(g, id) {
    const v = g.vars;
    if (warpOn(v)) {
      if (id !== 'tower' || v.era?.id === 'end') return false;
      v.warp = Math.min(CFG.clock.secs, v.warp + CFG.clock.extend);
      g.message(['CLOCK TOWER', '+' + CFG.clock.extend + ' SECONDS'], 1.3, { prio: 4, color: C.blue });
      return true;
    }
    const step = id === 'tower' ? CFG.clock.tower : 1;
    v.hour = Math.min(12, v.hour + step); v.hourT = g.time;
    v.stats.hours += step; g.event('hour');
    if (v.hour < 12) { fx(g, 'hour'); return false; }
    v.hour = 0; v.warp = CFG.clock.secs; v.endLit = true;
    g.stat('warps'); g.event('warp'); fx(g, 'warp', CLOCK);
    g.message(['TIME WARP', 'DOUBLE SCORING'], 2.4, { blink: true, prio: 7, color: C.blue });
    g.after(3, () => {
      if (!endReady(v) || g.tilted) return;
      g.message(['THE PORTAL SHIVERS', '? ? ?'], 1.6, { prio: 3, color: C.violet });
    });
    return true;
  }

  function tickWarp(g, dt) {
    const v = g.vars, was = Math.ceil(v.warp);
    v.warp = Math.max(0, v.warp - dt);
    if (v.warp === 0) {
      v.endLit = false; fx(g, 'timeUp');
      g.message(['TIME WARP OVER', 'NORMAL SCORING'], 1.4, { prio: 3, color: C.blue });
    } else if (Math.ceil(v.warp) < was && was <= 6 && !v.era && !v.wiz) fx(g, 'tick');
  }

  // ── 5e. Horn: locks, mystery, multiball ──
  function lockBall(g, ball) {
    const v = g.vars;
    v.locks++; v.lockLit = !g.stats.multiballs && v.locks < CFG.freeLocks; v.levers = [false, false, false];
    fx(g, 'lock'); g.event('lock'); score(g, CFG.lockPts, SHOT.horn);
    if (v.locks < CFG.locks) {
      g.message(['BALL ' + v.locks + ' LOCKED', CFG.locks - v.locks + ' TO MULTIBALL'], 1.8, { prio: 5, color: C.teal });
      return CFG.hold.lock;
    }
    if (v.era) endEra(g, true);
    Object.assign(v, { locks: 0, multiball: true, jackpot: CFG.jackpot.base, jacks: 0, superLit: false, combo: newCombo() });
    g.stat('multiballs'); g.event('multiball'); fx(g, 'multiball');
    g.message(['CHRONO', 'MULTIBALL'], 2.6, { blink: true, prio: 8, color: C.teal });
    for (let k = 0; k < 2; k++) g.scheduleBall(2.6 + k * .9, () => {
      if (!v.multiball) return;
      const o = hornOut();
      g.addBall(o.x, o.y, o.vx, o.vy); fx(g, 'eject', o);
    });
    g.ballSaveUntil = g.time + 2.6 + CFG.mbSave;
    return 1.8;
  }

  function mystery(g) {
    const v = g.vars, pool = ['points', 'save', 'lock', 'lock'];
    if (!v.portalLit) pool.push('portal', 'portal');
    if (g.mult < CFG.maxMult) pool.push('mult');
    if (!v.kickL || !v.kickR) pool.push('kick', 'kick');
    if (!warpOn(v)) pool.push('hours');
    const what = pick(pool.filter(x => x !== v.lastMystery));
    const say = (line, color = C.teal) => g.message(['PHONOGRAPH', line], 1.8, { prio: 5, color });
    v.lastMystery = what; g.event('mystery'); fx(g, 'mystery');
    if (what === 'points') say(fmt(score(g, CFG.mystery.points, SHOT.horn, true)), C.gold);
    else if (what === 'save') { save(g, CFG.mystery.save); say('BALL SAVE +' + CFG.mystery.save); }
    else if (what === 'lock') { v.lockLit = true; say('LOCK IS LIT'); }
    else if (what === 'portal') { v.portalLit = true; v.gsc = [false, false, false]; say('PORTAL IS OPEN', C.violet); }
    else if (what === 'mult') { multUp(g, null); say('MULTIPLIER ' + g.mult + 'X', C.gold); }
    else if (what === 'kick') { v.kickL = v.kickR = true; say('REWIND READY'); }
    else { say('TIME FLIES +2', C.blue); addHour(g, 'horn'); if (!warpOn(v)) addHour(g, 'horn'); }
  }

  function addJackpot(g, at) {
    const v = g.vars, J = CFG.jackpot, was = v.jackpot;
    v.jackpot = Math.min(J.max, was + J.add);
    g.popup(at.x, at.y - 30, v.jackpot > was ? 'JACKPOT +100K' : 'JACKPOT MAX', { color: C.gold, size: 17 });
  }

  function mbShot(g, id, ball) {
    const v = g.vars, J = CFG.jackpot;
    if (id !== 'portal' && id !== 'tower') { addJackpot(g, ball); return false; }
    const won = score(g, v.jackpot, SHOT[id], true);
    v.jackpot = Math.min(J.max, v.jackpot + J.step); v.jacks++;
    g.stat('jackpots'); g.event('jackpot'); fx(g, 'jackpot', SHOT[id]);
    g.message(['JACKPOT', fmt(won)], 2, { blink: true, prio: 6, color: C.gold });
    if (v.jacks >= J.superAfter && !v.superLit) {
      v.superLit = true; fx(g, 'superLit');
      g.message(['SUPER JACKPOT', 'HIT THE AIRSHIP'], 2, { prio: 6, color: C.gold });
    }
    return true;
  }

  // ── 5f. Eras ──
  function startEra(g, id) {
    const v = g.vars, E = CFG.eras;
    if (id === 'end') { v.endLit = false; g.event('secret'); }
    else { v.eraNo++; v.portalLit = false; v.gsc = [false, false, false]; }
    v.era = { id, left: E[id].secs, age: 0, hits: 0, won: 0, at: null, got: {}, end: 0 };
    if (id === 'egypt') moveScarab(v);
    g.stat('erasStarted'); g.event('era');
    fx(g, 'travel', VORTEX); if (id === 'end') fx(g, 'end');
    g.message([ERA[id].title, ERA[id].goal], E.intro, { blink: true, prio: 8, color: ERA[id].color });
    g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + E.intro + E.save);
  }

  function moveScarab(v) { v.era.at = pick(SHOTS.filter(s => s !== v.era.at)); v.era.t = 0; }

  /** is this shot worth something in the current era? */
  function eraWants(v, id) {
    if (!eraOn(v)) return false;
    const e = v.era;
    if (e.id === 'end') return !e.got[id];
    if (e.id === 'egypt') return e.at === id;
    if (e.id === 'london') return id === 'tower' || id === 'orbit' || id === 'loop';
    if (e.id === 'west') return id === 'horn' || id === 'orbit';
    return e.id === 'jurassic' && (id === 'boiler' || id === 'loop');
  }

  function eraShot(g, id) {
    const v = g.vars;
    if (!eraWants(v, id)) return false;
    if (v.era.id === 'west') { bottle(g, BOTTLES.find(b => !v.era.got[b])); return true; }
    v.era.got[id] = true;
    eraHit(g, SHOT[id], v.era.id === 'jurassic' ? CFG.eras.jurassic.lane : 1);
    return true;
  }

  /** WILD WEST: breaks the bottle standing on this target, or the next one still standing */
  function bottle(g, id) {
    const v = g.vars;
    if (!eraOn(v) || v.era.id !== 'west') return;
    if (v.era.got[id]) id = BOTTLES.find(b => !v.era.got[b]);
    if (!id) return;
    v.era.got[id] = true;
    const t = g.el[id];
    eraHit(g, { x: (t.ax + t.bx) / 2, y: (t.ay + t.by) / 2 });
  }

  function eraHit(g, at, n = 1) {
    const v = g.vars, e = v.era, E = CFG.eras[e.id];
    let won = 0;
    for (let k = 0; k < n; k++) won += E.each + E.step * (e.hits + k);
    won = score(g, won, at, true);
    e.hits = Math.min(E.need, e.hits + n); e.won += won;
    if (e.id === 'end') e.left = E.secs;
    g.event('eraHit');
    fx(g, e.id === 'west' ? 'bottle' : e.id === 'jurassic' && n === 1 ? 'bump' : 'hit', at, e.hits);
    if (e.hits >= E.need) {
      const bonus = score(g, E.bonus, CLOCK, true);
      e.won += bonus; e.end = g.time; e.done = true;
      v.stats.eras++; g.stat('eras'); g.event('eraDone'); g.event('era:' + e.id); fx(g, 'cleared');
      if (e.id !== 'end') v.wins++;
      g.message([e.id === 'end' ? 'YOU OUTLIVED TIME' : 'ERA CONQUERED', fmt(e.won)], 2.8, { blink: true, prio: 9, color: C.gold });
      return;
    }
    if (e.id === 'egypt') moveScarab(v);
    const word = { jurassic: 'STAMPEDE ', egypt: 'SCARAB ', west: 'BOTTLE ', london: 'EXPRESS ', future: 'DIRECT HIT ', end: 'MOMENT ' }[e.id];
    g.message([word + e.hits + '/' + E.need, fmt(won)], 1.3, { prio: 7, color: ERA[e.id].color });
  }

  function endEra(g, quiet) {
    const v = g.vars, e = v.era;
    v.era = null;
    if (!quiet) fx(g, 'timeUp');
    if (!e || e.id === 'end') return;
    v.played++;
    if (v.played >= ERAS.length && !v.wiz && g.state === 'play') { v.wiz = newWiz(); v.wiz.at = g.time + 1; }
    else if (v.played >= ERAS.length) v.played = ERAS.length - 1;
  }

  function tickEra(g, dt) {
    const v = g.vars, e = v.era, E = CFG.eras;
    if (g.tilted) { v.era = null; return; }
    e.age += dt;
    if (e.end) { if (g.time - e.end > E.summary) endEra(g, true); return; }
    if (g.balls.some(live) && e.left > 0) {
      const was = Math.ceil(e.left);
      e.left = Math.max(0, e.left - dt);
      if (Math.ceil(e.left) < was && was <= (E[e.id].warn ?? E.warn) + 1 && e.left > 0) fx(g, 'tick');
    }
    if (e.left > 0 || g.balls.some(b => b.ride && !b.ride.back && eraWants(v, b.ride.ramp.id))) return;
    e.end = g.time; fx(g, 'timeUp');
    g.message(['TIME IS UP', e.won ? fmt(e.won) : ERA[e.id].title], 2, { prio: 6, color: C.amber });
  }

  // ── 5g. Combos ──
  function combo(g, id, at, silent) {
    const c = g.vars.combo, K = CFG.combo;
    if (!COMBO.includes(id)) return false;
    const linked = c.last && c.last !== id && g.time - c.t < K.window;
    c.n = linked ? c.n + 1 : 0; c.last = id; c.t = g.time;
    if (!linked) return false;
    const len = c.n + 1, rush = len >= K.rush;
    const won = score(g, Math.min(K.max, K.step * c.n) + (rush ? K.rushPts : 0), { x: at.x, y: at.y + 30 }, true);
    g.stats.maxCombo = Math.max(g.stats.maxCombo || 0, len);
    g.event('combo'); if (rush) g.event('frenzy');
    if (silent) return true;
    fx(g, rush ? 'frenzy' : 'combo');
    g.message([rush ? 'CLOCKWORK FRENZY' : 'COMBO x' + len, fmt(won)], rush ? 2.2 : 1.6, { blink: rush, prio: rush ? 7 : 5, color: C.violet });
    return true;
  }

  // ── 5h. Wizard mode: PARADOX ──
  const wizShot = v => CFG.wiz.shot + CFG.wiz.perEra * v.wins;

  function wizHit(g, id) {
    const v = g.vars, w = v.wiz;
    if (w.phase !== 'on' || w.got[id]) return;
    w.got[id] = true;
    const n = count(w.got), all = n === SHOTS.length;
    const won = score(g, wizShot(v) + (all ? CFG.wiz.grand : 0), SHOT[id], true);
    w.won += won; g.event('wizShot');
    if (all) {
      g.stat('grands'); g.event('grand'); fx(g, 'grand', SHOT[id]);
      g.message(['MASTER OF TIME', fmt(won)], 3, { blink: true, prio: 9, color: C.gold });
      return wizEnd(g, true);
    }
    fx(g, 'hit', SHOT[id], n);
    g.message(['TIMELINE ' + n + '/6', fmt(won)], 1.2, { prio: 7, color: C.gold });
    if (w.left <= 0) wizEnd(g);
  }

  function wizEnd(g, won) {
    const w = g.vars.wiz;
    w.phase = 'end'; w.age = 0;
    g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + CFG.wiz.saveAfter);
    if (!won) fx(g, 'timeUp');
    g.message(['PARADOX', 'TOTAL ' + fmt(w.won)], CFG.wiz.summary, { prio: 7, color: C.gold });
  }

  function tickWiz(g, dt) {
    const v = g.vars, w = v.wiz, K = CFG.wiz, any = g.balls.some(live);
    if (w.phase === 'wait') {
      if (v.multiball || v.era) { w.at = g.time + 1; return; }
      if (g.tilted || !any || g.time < w.at) return;
      w.phase = 'intro'; w.age = 0; v.combo = newCombo();
      g.stat('wizards'); g.event('paradox'); fx(g, 'paradox');
      g.message(['PARADOX', 'ALL SHOTS ARE LIT'], K.intro, { blink: true, prio: 8, color: C.violet });
      return;
    }
    if (g.tilted) { v.wiz = null; v.played = v.wins = 0; return; }
    w.age += dt;
    if (w.phase === 'end') { if (w.age >= K.summary) { v.wiz = null; v.played = v.wins = 0; v.portalLit = true; } return; }
    g.ballSaveUntil = Math.max(g.ballSaveUntil, g.time + .5);
    if (w.phase === 'intro') {
      if (w.age >= K.intro) { w.phase = 'on'; g.message([K.secs + ' SECONDS'], 1.2, { prio: 7, color: C.red }); }
      return;
    }
    if (any && w.left > 0) {
      const was = Math.ceil(w.left);
      w.left = Math.max(0, w.left - dt);
      if (Math.ceil(w.left) < was && was <= K.warn + 1 && w.left > 0) fx(g, 'tick');
    }
    if (w.left <= 0 && !g.balls.some(b => b.ride && !b.ride.back && SHOT[b.ride.ramp.id] && !w.got[b.ride.ramp.id])) wizEnd(g);
  }

  // ───────────────────────── 6. Drawing ─────────────────────────
  const glowCache = new Map();
  function glowSprite(rgb) {
    let c = glowCache.get(rgb);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(.45, `rgba(${rgb},.45)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    glowCache.set(rgb, c);
    return c;
  }
  function glow(x, px, py, r, rgb, a) {
    if (a <= .01) return;
    const was = x.globalAlpha;
    x.globalAlpha = was * Math.min(1, a);
    x.drawImage(glowSprite(rgb), px - r, py - r, r * 2, r * 2);
    x.globalAlpha = was;
  }
  function ring(x, px, py, r, color, w) {
    x.strokeStyle = color; x.lineWidth = w;
    x.beginPath(); x.arc(px, py, Math.max(1, r), 0, 7); x.stroke();
  }
  let minText = 0;
  function label(x, px, py, text, color, size = 16, digits = false) {
    size = Math.max(size, minText);
    x.font = digits ? `900 ${size}px Impact, "Arial Black", sans-serif` : `900 ${Math.round(size)}px Cinzel, Georgia, serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    x.lineWidth = 4.5; x.strokeStyle = 'rgba(18,8,2,.94)'; x.strokeText(text, px, py);
    x.fillStyle = color; x.fillText(text, px, py);
  }
  /** lights a painted insert by drawing its bright version from the lamp sheet */
  function lamp(x, g, name, a) {
    const L = LAMP[name], sheet = g.assets.lamps;
    if (!L || !sheet || a <= .02) return;
    const t = LAMPS.tile, px = sheet.width / LAMPS.cols, h = t / 2;
    x.globalAlpha = Math.min(1, a);
    x.drawImage(sheet, L.i % LAMPS.cols * px, Math.floor(L.i / LAMPS.cols) * px, px, px, L.x - h, L.y - h, t, t);
    x.globalAlpha = 1;
  }

  let vortexSprite = null;
  function vortex(x, t, a, tint) {
    if (!vortexSprite) {
      const c = vortexSprite = document.createElement('canvas'); c.width = c.height = 128;
      const v = c.getContext('2d'); v.translate(64, 64); v.lineCap = 'round';
      for (let arm = 0; arm < 5; arm++) for (let k = 0; k < 40; k++) {
        const r = 4 + k * 1.45, an = arm * Math.PI * .4 + k * .105;
        v.fillStyle = `rgba(${190 + k},${170 + k},255,${.5 * (1 - k / 40)})`;
        v.beginPath(); v.arc(Math.cos(an) * r, Math.sin(an) * r, 2 + k * .07, 0, 7); v.fill();
      }
    }
    x.save(); x.translate(VORTEX.x, VORTEX.y); x.scale(1, .82); x.rotate(-t * 2.6);
    x.globalAlpha = Math.min(1, a); x.drawImage(vortexSprite, -36, -36, 72, 72);
    x.restore();
    glow(x, VORTEX.x, VORTEX.y, 46, tint, a * .55);
  }

  // slow light spots painted in the art: [x, y, radius, rgb, speed]
  const AMBIENT = [[347, 318, 26, '255,190,90', 2.1], [480, 324, 26, '110,220,255', 1.7], [407, 408, 26, '255,190,90', 2.6], [158, 868, 26, '255,180,80', 1.9],
    [515, 868, 26, '255,180,80', 2.3], [55, 366, 22, '120,255,190', 1.3], [113, 490, 24, '110,170,255', 1.6], [627, 547, 24, '255,190,90', 1.8],
    [364, 246, 20, '255,170,80', 3.1], [420, 246, 20, '255,170,80', 2.7], [310, 246, 18, '255,170,80', 2.9], [480, 246, 18, '255,170,80', 3.3], [562, 161, 26, '255,225,160', 1.1]];
  const SHOW = { portal: ['200,150,255', 170, 262], horn: ['130,240,215', 166, 600], clock: ['255,205,110', 337, 849], ship: ['255,190,110', 402, 545],
    chase: ['255,190,110'], sweep: ['255,215,130'], bonus: ['255,190,110'] };
  const SPOTS = [...LAMPS.lamps.map(l => [l[1], l[2]]), ...Object.values(DOME).map(d => [d[0], d[1]]), [55, 366], [113, 490], [627, 547], [158, 868], [515, 868], [337, 1080], [130, 1000], [545, 1000], [562, 161], [402, 545]];

  function showLevel(s, x, y, t) {
    const age = t - s.t0, fade = Math.min(1, (s.until - t) * 2), c = SHOW[s.name];
    let k;
    if (c && c.length > 1) k = Math.max(0, 1 - Math.abs(Math.hypot(x - c[1], y - c[2]) - age * 950 % 950) / 90);
    else if (s.name === 'chase') k = Math.sin(x / 50 + age * 16) > .2 ? 1 : 0;
    else if (s.name === 'sweep') k = Math.max(0, 1 - Math.abs(y - (1100 - age * 950)) / 110);
    else k = Math.sin(age * 9 + x / 80 + y / 120) > .4 ? .8 : .15;
    return k * fade;
  }

  /** a light scene for each era, drawn from a clock only (no particles to allocate) */
  function eraScene(x, id, t, still) {
    if (still) return;
    if (id === 'jurassic') for (let k = 0; k < 4; k++) { // pterosaurs crossing the table
      const p = (t * (.09 + k * .012) + k / 4) % 1, px = k % 2 ? p * 840 - 60 : 780 - p * 840, py = 130 + k * 64 + Math.sin(t * 2 + k * 3) * 22;
      const d = k % 2 ? 1 : -1, f = Math.sin(t * 7 + k * 2) * 9, s = 1.3 + k * .2;
      x.save(); x.translate(px, py); x.scale(d * s, s);
      x.fillStyle = 'rgba(12,26,8,.8)'; x.strokeStyle = 'rgba(150,240,130,.55)'; x.lineWidth = .8;
      x.beginPath(); x.moveTo(22, -3); x.lineTo(9, -5); x.lineTo(3, -9); x.quadraticCurveTo(5, -4, 2, -3); x.quadraticCurveTo(-6, -12 + f, -22, -10 + f);
      x.quadraticCurveTo(-10, -2, -8, 2); x.lineTo(-17, 5); x.lineTo(2, 4); x.closePath(); x.fill(); x.stroke(); x.restore();
    }
    else if (id === 'egypt') { // drifting sand
      x.fillStyle = 'rgba(255,214,130,.5)';
      for (let k = 0; k < 34; k++) { const px = (k * 97 + t * (60 + k % 5 * 22)) % 760 - 20, py = (k * 61 + Math.sin(t * .8 + k) * 26 + t * 14) % 1150; x.fillRect(px, py, 6 + k % 4 * 2, 1.6); }
    } else if (id === 'west') { // sunset dust and tumbleweeds
      glow(x, 337, 150, 330, '255,120,40', .22);
      x.lineWidth = 1.5; x.strokeStyle = 'rgba(214,160,92,.8)';
      for (let k = 0; k < 3; k++) {
        const d = k % 2 ? -1 : 1, p = (t * (.1 + k * .02) + k / 3) % 1, px = d > 0 ? p * 820 - 50 : 770 - p * 820, py = 330 + k * 270 - Math.abs(Math.sin(t * 3.2 + k)) * 34, a = d * t * 5 + k;
        for (let j = 0; j < 4; j++) { x.beginPath(); x.ellipse(px, py, 17, 6 + j * 3, a + j * .8, 0, 7); x.stroke(); }
      }
    } else if (id === 'london') { // fog banks
      for (let k = 0; k < 6; k++) glow(x, (k * 170 + t * (16 + k * 3)) % 960 - 120, 240 + k * 130 + Math.sin(t * .5 + k) * 20, 150, '170,190,230', .13);
    } else if (id === 'future') { // scanning light beams
      x.save(); x.globalCompositeOperation = 'lighter'; x.lineWidth = 2;
      for (let k = 0; k < 4; k++) { const y = (t * 170 + k * 300) % 1200; x.strokeStyle = k % 2 ? 'rgba(90,240,255,.34)' : 'rgba(255,90,220,.28)'; x.beginPath(); x.moveTo(40, y); x.lineTo(640, y - 60); x.stroke(); }
      x.restore();
    } else for (let k = 0; k < 14; k++) { const a = k * .45 + t * .6, r = 420 - (t * 90 + k * 30) % 420; glow(x, CLOCK.x + Math.cos(a) * r, 560 + Math.sin(a) * r, 7, '225,190,255', .8 * (r / 420)); }
  }

  function drawStatic(x, g) {
    x.fillStyle = '#0a0603'; x.fillRect(0, 0, W, H);
    if (g.assets.playfield) x.drawImage(g.assets.playfield, 0, 0, W, H);
  }

  function hands(x, g, t) {
    const v = g.vars, warp = warpOn(v);
    const sweep = Math.min(1, (g.time - (v.hourT ?? -9)) / .7);
    const hour = warp ? -t * .9 : (v.hour - 1 + sweep) * Math.PI / 6, min = warp ? -t * 7 : sweep * Math.PI * 2;
    x.save(); x.translate(CLOCK.x, CLOCK.y); x.scale(.95, 1.01); x.lineCap = 'round'; x.lineJoin = 'round';
    for (const [a, len, w] of [[hour, 46, 7], [min, 64, 4.5]]) {
      x.save(); x.rotate(a);
      x.beginPath(); x.moveTo(-w * .5, 12); x.lineTo(-w, -len * .55); x.lineTo(0, -len); x.lineTo(w, -len * .55); x.lineTo(w * .5, 12); x.closePath();
      x.fillStyle = 'rgba(0,0,0,.45)'; x.save(); x.translate(3, 5); x.fill(); x.restore();
      x.fillStyle = warp ? '#cfe6ff' : '#f0c878'; x.fill(); x.strokeStyle = '#2a1606'; x.lineWidth = 1.6; x.stroke(); x.restore();
    }
    if (CFG.motion.on && !g.reduceFx) { // a ticking second hand with a little recoil
      const f = t % 1, s = Math.floor(t) + Math.min(1, f * 9) + (f < .3 ? Math.sin(f * 34) * .18 * (1 - f / .3) : 0);
      x.save(); x.rotate((warp ? -s * 4 : s) * Math.PI / 30); x.strokeStyle = '#8f2413'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 18); x.lineTo(0, -70); x.stroke(); x.restore();
    }
    x.fillStyle = '#c8923e'; x.beginPath(); x.arc(0, 0, 8, 0, 7); x.fill(); x.strokeStyle = '#2a1606'; x.lineWidth = 1.6; x.stroke();
    x.restore();
  }

  function bottles(x, el, era, t) {
    for (let k = 0; k < BOTTLES.length; k++) {
      if (era.got[BOTTLES[k]]) continue;
      const s = el[BOTTLES[k]];
      x.save(); x.translate((s.ax + s.bx) / 2 + (k < 3 ? -4 : 4), (s.ay + s.by) / 2 + 13); x.rotate(Math.sin(t * 3 + k) * .05);
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(3, 1, 10, 4, 0, 0, 7); x.fill();
      x.beginPath(); x.moveTo(-7.5, 0); x.lineTo(-7.5, -17); x.quadraticCurveTo(-7, -22, -3, -25); x.lineTo(-3, -33); x.lineTo(3, -33); x.lineTo(3, -25); x.quadraticCurveTo(7, -22, 7.5, -17); x.lineTo(7.5, 0); x.closePath();
      x.fillStyle = k % 2 ? '#7a4a1c' : '#2f7a4c'; x.fill(); x.strokeStyle = '#120a04'; x.lineWidth = 1.4; x.stroke();
      x.fillStyle = '#f3e2b8'; x.fillRect(-6, -15, 12, 8); x.fillStyle = '#7d2b12'; x.fillRect(-4, -12, 8, 1.6);
      x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(-5, -21, 1.8, 18); x.fillStyle = '#d9b06a'; x.fillRect(-3, -36, 6, 3.4);
      x.restore();
    }
  }

  // ── Moving parts: gears are cut out of the playfield picture once, then turned in place ──
  // [x, y, rx, ry, direction * speed] in picture pixels (1296 wide). Neighbours that touch turn opposite ways.
  const PX = 1296 / W;
  const GEARS = [
    [584, 1186.5, 55, 56, 1], [676.5, 1217.5, 53, 57, -1.03], [765, 1258.5, 57, 58, .98],      // the train under the airship
    [607, 1523.5, 127, 134, .22],                                                               // wheel inside the big clock
    [495, 1816, 50, 55, -1.3], [606.5, 1955, 105, 126, .6, true],                               // above the drain
    [309, 1666, 36, 40, 1.2], [900.7, 1666, 35, 40, -1.2],                                      // slingshots
    [112.3, 1985.7, 44.5, 56, -.8], [185, 2015.7, 36, 44, 1], [1083.3, 1985.7, 44.5, 56, .8], [1011.7, 2016.7, 36, 44, -1], // corner plates
  ];
  const HUB = { x: 606.5, y: 2042, rx: 54, ry: 67 };
  const TOWER = { x: 1015.5 / PX, y: 290 / PX };
  let gearArt = null;
  const turn = { a: 0, v: 0, t: 0, hour: -9 };

  function cutGears(pf) {
    const scale = pf.naturalWidth / 1296 || 1;
    const cut = (cx, cy, rx, ry, soft, fix) => { // an ellipse of the picture as a round sprite with a soft rim
      const n = Math.ceil(ry * 2), c = document.createElement('canvas'), h = n / 2; c.width = c.height = n;
      const q = c.getContext('2d');
      q.drawImage(pf, (cx - rx) * scale, (cy - ry) * scale, rx * 2 * scale, ry * 2 * scale, 0, 0, n, n);
      if (fix) { // the lower half is hidden behind the hub: rebuild it from the upper half (six spokes)
        const u = document.createElement('canvas'); u.width = n; u.height = Math.ceil(h * 1.02); u.getContext('2d').drawImage(c, 0, 0);
        q.save(); q.translate(n, n); q.rotate(Math.PI); q.drawImage(u, 0, 0); q.restore(); q.drawImage(u, 0, 0);
      }
      const m = q.createRadialGradient(h, h, h * soft, h, h, h);
      m.addColorStop(0, '#000'); m.addColorStop(1, 'rgba(0,0,0,0)');
      q.globalCompositeOperation = 'destination-in'; q.fillStyle = m; q.fillRect(0, 0, n, n);
      return c;
    };
    // what lies in front of the big gear: the hub, and the shaded floor below it
    const cover = document.createElement('canvas'); cover.width = 260; cover.height = 150;
    const q = cover.getContext('2d'); q.drawImage(pf, 477 * scale, 1945 * scale, 260 * scale, 150 * scale, 0, 0, 260, 150);
    const m = q.createLinearGradient(0, 30, 0, 62); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000');
    q.globalCompositeOperation = 'destination-in'; q.fillStyle = m; q.fillRect(0, 0, 260, 150);
    return { gears: GEARS.map(g => cut(g[0], g[1], g[2], g[3], g[5] ? .97 : .94, g[5])), cover, hub: cut(HUB.x, HUB.y, HUB.rx, HUB.ry, .95) };
  }

  function machinery(x, g, t) {
    const M = CFG.motion, v = g.vars, pf = g.assets.playfield;
    if (!M.on || !pf) return;
    gearArt ||= cutGears(pf);
    const dt = Math.max(0, Math.min(.05, t - turn.t)); turn.t = t;
    if (v.hourT !== turn.hour) { if (g.time - (v.hourT ?? -9) < .3) turn.v += M.kick; turn.hour = v.hourT; }
    const want = g.reduceFx ? 0 : warpOn(v) ? M.warp : eraOn(v) || wizOn(v) ? M.era : M.idle;
    turn.v += (want - turn.v) * Math.min(1, dt * M.settle); turn.a += turn.v * dt;
    const put = (img, cx, cy, rx, ry, a) => { x.save(); x.translate(cx / PX, cy / PX); x.scale(rx / PX, ry / PX); x.rotate(a); x.drawImage(img, -1, -1, 2, 2); x.restore(); };
    for (let k = 0; k < GEARS.length; k++) {
      const [cx, cy, rx, ry, w, big] = GEARS[k];
      put(gearArt.gears[k], cx, cy, rx, ry, turn.a * w);
      if (big) { x.drawImage(gearArt.cover, 477 / PX, 1945 / PX, 260 / PX, 150 / PX); put(gearArt.hub, HUB.x, HUB.y, HUB.rx, HUB.ry, -turn.a * .5); }
    }
    // hands of the tower clock, drawn on its slanted face
    x.save(); x.translate(TOWER.x, TOWER.y); x.transform(1, .39, 0, 1, 0, 0); x.lineCap = 'round'; x.strokeStyle = '#2a160a';
    for (const [a, len, w] of [[turn.a * .35 + 1, 10, 2.6], [turn.a * 1.6, 15, 1.7]]) { x.lineWidth = w; x.beginPath(); x.moveTo(-Math.sin(a) * 3, Math.cos(a) * 3); x.lineTo(Math.sin(a) * len, -Math.cos(a) * len); x.stroke(); }
    x.restore();
  }

  const labels = [];
  function drawDynamic(x, g, t) {
    const v = g.vars, el = g.el, on = g.state === 'play' || g.state === 'ballEnd', calm = g.reduceFx;
    const slow = .45 + .35 * Math.sin(t * 4), fast = calm ? .6 + .25 * Math.sin(t * 4) : Math.sin(t * 12) > -.2 ? 1 : .25;
    minText = Math.min(22, 11 / (g.pxPerUnit || 1));
    const wiz = v.wiz, wOn = wizOn(v), era = eraOn(v) ? v.era : null, warp = warpOn(v), end = endReady(v), portal = portalReady(v);
    machinery(x, g, t);
    const tint = wOn ? '20,0,44' : era ? ERA[era.id].tint : warp ? '4,12,40' : null;
    if (tint) { x.fillStyle = `rgba(${tint},${wOn || era ? .36 : .22})`; x.fillRect(0, 0, W, H); }
    if (era) eraScene(x, era.id, t, calm);
    labels.length = 0;

    // inserts
    if (on) {
      const hourFlash = g.time - (v.hourT ?? -9) < .8;
      for (let h = 0; h < 12; h++) {
        let a;
        if (warp) a = h < Math.ceil(v.warp / CFG.clock.secs * 12) ? (v.warp < 6 ? fast : 1) : 0;
        else { const n = h || 12; a = n <= v.hour ? (hourFlash && n === v.hour ? fast : 1) : 0; }
        lamp(x, g, 'h' + h, a);
      }
      const tf = g.time - (v.timeT ?? -9) < 1.2, lf = g.time - (v.lowT ?? -9) < 1.2;
      ['laneT', 'laneI', 'laneE'].forEach((n, k) => {
        const s = v.skill;
        lamp(x, g, n, s ? (s.target === k ? fast : 0) : tf ? fast : v.time[k] ? 1 : 0);
      });
      ['outL', 'inL', 'inR', 'outR'].forEach((n, k) => lamp(x, g, n, lf ? fast : v.low[k] ? 1 : 0));
      const wantGsc = !v.portalLit && !wOn && !v.multiball;
      ['gear', 'steam', 'coil'].forEach((n, k) => lamp(x, g, n, v.portalLit ? (portal ? .9 : .35) : v.gsc[k] ? 1 : wantGsc ? slow * .6 : 0));
      for (let k = 0; k < 3; k++) lamp(x, g, 'lock' + (k + 1), v.multiball ? fast : k < v.locks ? 1 : k === v.locks && v.lockLit ? slow * .8 : 0);
      lamp(x, g, 'super', v.superLit ? fast : 0);
      const linked = !wOn && !era && v.combo.last && g.time - v.combo.t < CFG.combo.window;
      for (const id of SHOTS) {
        const S = SHOT[id];
        let a = .12, text = '', color = C.bone;
        if (wiz && wiz.phase !== 'wait') { const want = wiz.phase === 'on' && !wiz.got[id]; a = want ? fast : 0; if (want) { text = Math.round(wizShot(v) / 1e4) / 100 + 'M'; color = C.gold; } }
        else if (era) { const want = eraWants(v, id); a = want ? fast : 0; if (want) { text = era.id === 'jurassic' ? '+' + CFG.eras.jurassic.lane : era.id === 'egypt' ? 'SCARAB' : era.id === 'end' ? 'NOW' : era.id === 'west' ? 'BANG' : 'HIT'; color = ERA[era.id].color; } }
        else if (v.multiball) { const want = id === 'portal' || id === 'tower'; a = want ? fast * .9 : .1; if (want) { text = 'JACKPOT'; color = C.gold; } }
        else {
          if (id === 'portal' && end) { a = fast; text = '? ? ?'; color = C.violet; }
          else if (id === 'portal' && portal) { a = slow + .1; text = 'TRAVEL'; color = C.violet; }
          if (id === 'horn') { a = v.lockLit ? slow + .15 : .15; text = v.lockLit ? 'LOCK ' + (v.locks + 1) : ''; color = C.teal; }
          if (linked && COMBO.includes(id) && id !== v.combo.last) { a = Math.max(a, fast * .8); if (!text) { text = 'x' + (v.combo.n + 2); color = C.violet; } }
        }
        S.lamps.forEach((n, k) => lamp(x, g, n, a > .15 ? a * (S.lamps.length > 1 && !calm ? .65 + .35 * Math.sin(t * 9 - k * 1.6) : 1) : a));
        if (text) labels.push(S.lx, S.ly, text, color);
        S.a = a;
      }
    }

    // glows
    x.save(); x.globalCompositeOperation = 'lighter';
    for (const [px, py, r, rgb, sp] of AMBIENT) glow(x, px, py, r, rgb, .15 + .08 * Math.sin(t * sp + px));
    const away = g.time - (v.travelT ?? -9) < 1.4;
    vortex(x, away ? t * 2.4 : t, end || away ? 1 : portal ? .75 : .32, era ? ERA[era.id].rgb : end ? '225,120,255' : '170,150,255');
    if (on) for (const id of SHOTS) glow(x, SHOT[id].x, SHOT[id].y, 40, SHOT[id].rgb, SHOT[id].a * .7);
    for (const id in DOME) {
      const [px, py, rgb] = DOME[id], f = el[id].flash, base = era?.id === 'jurassic' ? fast * .55 : 0;
      glow(x, px, py + 4, 44, rgb, Math.max(f, base));
      if (f > .03) ring(x, BUMP[id][0], BUMP[id][1], 38 + (1 - f) * 18, `rgba(${rgb},${f})`, 3);
    }
    for (const id of ['slingL', 'slingR']) {
      const s = el[id];
      if (s.flash <= .05) continue;
      x.strokeStyle = `rgba(255,205,120,${s.flash})`; x.lineWidth = 6; x.lineCap = 'round';
      x.beginPath(); x.moveTo(s.ax, s.ay); x.lineTo(s.bx, s.by); x.stroke();
      glow(x, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 60, '255,180,90', s.flash * .7);
    }
    for (const id of ['leverA', 'leverB', 'leverC', 'gear', 'steam', 'coil']) {
      const s = el[id], k = ['A', 'B', 'C'].indexOf(id[5]), lit = id.startsWith('lever') && on && !wOn ? (v.levers[k] ? .75 : !v.lockLit && !v.multiball ? slow * .5 : 0) : 0;
      glow(x, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 30, id.startsWith('lever') ? '130,240,215' : '255,215,110', Math.max(lit, s.flash));
    }
    if (era?.id === 'west' && on) for (const id of BOTTLES) if (!era.got[id]) { const s = el[id]; glow(x, (s.ax + s.bx) / 2, (s.ay + s.by) / 2, 34, '150,255,190', fast * .55); }
    const shipLit = v.superLit ? fast * .8 : era?.id === 'future' ? fast * .6 : on ? .1 * (v.ship / CFG.raid.need) * 5 * slow : 0;
    glow(x, SHIPC.x, SHIPC.y - 6, 78, era?.id === 'future' ? '110,240,255' : '255,200,120', Math.max(shipLit, el.ship.flash * .8));
    for (const [side, px, ready] of [['L', 66, v.kickL], ['R', 609, v.kickR]]) {
      const f = v.kickFlash && v.kickFlash.side === side ? Math.max(0, 1 - (g.time - v.kickFlash.t) / .5) : 0;
      glow(x, px, 935, 26, '130,240,215', on && ready ? .4 + .2 * Math.sin(t * 5) : 0);
      if (f) { glow(x, px, 900, 60, '130,240,215', f); glow(x, px, 850, 44, '230,255,245', f); }
    }
    // the way out of the bumper bowl glows during a time slip
    const slip = 1 - (g.time - (v.slipT ?? -9)) / .7;
    if (slip > 0) { for (const e of CFG.zone.exits) glow(x, e.x, e.y, 46, '130,240,215', slip); ring(x, v.slipX, v.slipY, 20 + (1 - slip) * 70, `rgba(150,245,225,${slip})`, 4); }
    if (warp) glow(x, CLOCK.x, CLOCK.y, 130, '150,200,255', .3 + .14 * Math.sin(t * 5));
    if (g.show || g.state === 'ballEnd') {
      const s = g.show || { name: 'bonus', t0: 0, until: t + 9 }, rgb = (SHOW[s.name] || SHOW.chase)[0];
      for (const [px, py] of SPOTS) { const a = showLevel(s, px, py, t); if (a > .05) glow(x, px, py, 34, rgb, a * (calm ? .3 : .75)); }
    }
    x.restore();

    hands(x, g, t);
    if (era?.id === 'west' && on) bottles(x, el, era, t);
    for (let k = 0; k < labels.length; k += 4) label(x, labels[k], labels[k + 1], labels[k + 2], labels[k + 3], 16);

    if (on && !g.tilted) {
      const { x: cx, y: cy } = CLOCK, left = wOn ? wiz.left : era ? era.left : warp ? v.warp : null;
      if (left !== null || v.multiball) { x.fillStyle = 'rgba(14,7,2,.66)'; x.beginPath(); x.ellipse(cx, cy, 66, 69, 0, 0, 7); x.fill(); }
      if (left !== null) {
        label(x, cx, cy - 31, wOn ? count(wiz.got) + ' / 6' : era ? era.hits + ' / ' + CFG.eras[era.id].need : 'WARP 2X', C.bone, 17);
        const low = left <= (era?.id === 'end' ? 5 : 10);
        label(x, cx, cy + 7, String(Math.ceil(left)), low ? (Math.sin(t * 12) > 0 && !calm ? '#fff' : C.red) : wOn ? C.gold : era ? ERA[era.id].color : C.blue, 44, true);
        if (warp && (era || wOn)) label(x, cx, cy + 43, '2X', C.blue, 17, true);
      } else if (v.multiball) { label(x, cx, cy - 17, 'JACKPOT', C.bone, 16); label(x, cx, cy + 12, fmt(v.jackpot), C.gold, 25, true); }
    }
    // skill shot: the ring shows the lane the ball will take
    if (v.skill && on) {
      const s = v.skill, px = LX[s.cursor], hit = s.cursor === s.target;
      ring(x, px, 250, 21, 'rgba(0,0,0,.6)', 9); ring(x, px, 250, 21, hit ? '#9dffe6' : '#ffb04a', 5);
      if (s.target >= 0) { const r = 11 + 4 * Math.sin(t * 14); ring(x, LX[s.target], 250, r, 'rgba(0,0,0,.6)', 8); ring(x, LX[s.target], 250, r, '#7fe6d2', 5); }
    }
    const left = g.ballSaveUntil - g.time;
    if (on && left > 0) label(x, MID, 1196, wOn ? 'BALL SAVE' : 'BALL SAVE ' + Math.ceil(left), C.teal, 17);
    // plunger
    const pl = g.table.plunger, top = pl.restY + g.plunger.pull * pl.maxPull, mx = (LANE.x0 + LANE.x1) / 2;
    x.strokeStyle = '#b9853c'; x.lineWidth = 2.5; x.beginPath();
    for (let k = 0; k <= 10; k++) x.lineTo(mx + (k % 2 ? 7 : -7), top + 8 + k * (1138 - top) / 10);
    x.stroke();
    x.fillStyle = '#4a2c10'; x.fillRect(LANE.x0 + 6, top, LANE.x1 - LANE.x0 - 12, 9);
    x.fillStyle = '#f0c878'; x.fillRect(LANE.x0 + 9, top + 1, LANE.x1 - LANE.x0 - 18, 4);
    if (g.state === 'play' && g.ballInLane() && g.plunger.pull < .02 && Math.sin(t * 5) > 0) label(x, mx, pl.restY - 50, '▲', C.gold, 18, true);
  }

  function drawFlippers(x, g) {
    for (const f of g.flippers) {
      const [tx, ty] = f.tip(), dx = tx - f.x, dy = ty - f.y, len = Math.hypot(dx, dy), nx = -dy / len, ny = dx / len;
      const shape = (r0, r1, ox = 0, oy = 0) => {
        const a = Math.atan2(ny, nx);
        x.beginPath(); x.arc(f.x + ox, f.y + oy, r0, a, a + Math.PI); x.arc(tx + ox, ty + oy, r1, a + Math.PI, a + Math.PI * 2); x.closePath();
      };
      x.save();
      x.fillStyle = 'rgba(0,0,0,.42)'; shape(f.r0 + 1, f.r1 + 1, 4, 8); x.fill();
      x.fillStyle = '#2b1507'; shape(f.r0, f.r1, 0, 3); x.fill();
      x.fillStyle = f.pressed ? '#c0522a' : '#8f3517'; shape(f.r0, f.r1); x.fill();
      const gr = x.createLinearGradient(f.x + nx * 10, f.y + ny * 10, f.x - nx * 10, f.y - ny * 10);
      gr.addColorStop(0, f.dir > 0 ? '#9a6a2a' : '#ffe9b4'); gr.addColorStop(1, f.dir > 0 ? '#ffe9b4' : '#9a6a2a');
      x.fillStyle = gr; shape(f.r0 - 4, f.r1 - 3.2); x.fill();
      x.fillStyle = '#6b4315';
      for (const k of [.3, .5, .7]) { x.beginPath(); x.arc(f.x + dx * k, f.y + dy * k, 2, 0, 7); x.fill(); }
      // hub: a small gear
      x.translate(f.x, f.y); x.rotate(Math.atan2(dy, dx)); x.fillStyle = '#d9a550';
      for (let k = 0; k < 8; k++) { x.rotate(Math.PI / 4); x.fillRect(-1.8, -9, 3.6, 4); }
      x.beginPath(); x.arc(0, 0, 6.6, 0, 7); x.fill(); x.fillStyle = '#3a1e08'; x.beginPath(); x.arc(0, 0, 2.8, 0, 7); x.fill();
      x.restore();
      if (f.hitGlow > 0) {
        x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = f.hitGlow * (f.hitGlowK || .5); x.fillStyle = '#ffc46b';
        shape(f.r0, f.r1); x.fill(); x.restore();
      }
    }
  }

  // ───────────────────────── 7. Voice ─────────────────────────
  const CLIPS = /*@CLIPS@*/[]/*@END@*/;
  const SAY = { 'BALL SAVED': 'ball-saved', DANGER: 'danger', JACKPOT: 'jackpot', CHRONO: 'multiball', 'JURASSIC ERA': 'jurassic', 'ANCIENT EGYPT': 'egypt', 'WILD WEST': 'west',
    'LONDON 1885': 'london', 'YEAR 2085': 'future', 'END OF TIME': 'secret', 'ERA CONQUERED': 'era-done', 'YOU OUTLIVED TIME': 'secret-done', 'TIME IS UP': 'era-over',
    'TIME WARP': 'time-warp', 'AIRSHIP RAID': 'raid', 'COMBO x2': 'combo-2', 'COMBO x3': 'combo-3', 'COMBO x4': 'combo-4', 'CLOCKWORK FRENZY': 'frenzy',
    'MASTER OF TIME': 'grand', 'REWIND!': 'kickback', TILT: 'tilt' };
  function voiceFor([a = '', b = ''] = []) {
    if (a === 'TILT' && b) return null;
    if (a === 'SKILL SHOT') return b.startsWith('FLIP') ? null : 'skill-shot';
    if (a === 'SUPER JACKPOT') return b.startsWith('HIT') ? 'super-lit' : 'super-jackpot';
    if (a === 'PARADOX') return b.startsWith('ALL') ? 'paradox' : null;
    if (/^BALL \d LOCKED$/.test(a)) return 'ball-locked';
    if (b === 'LOCK IS LIT') return 'lock-lit';
    if (b === 'PORTAL IS OPEN') return 'portal-open';
    if (b.startsWith('MULTIPLIER')) return 'multiplier';
    return SAY[a] || (a === 'PHONOGRAPH' ? 'mystery' : null);
  }

  // ───────────────────────── 8. Table object ─────────────────────────
  const E = CFG.eras;
  const TELL = {
    horn: 'כשכתוב LOCK הכדור ננעל. 3 = מולטיבול. אחרת: פרס הפתעה',
    boiler: 'מוביל לשלושת המסלולים העליונים T·I·ME',
    portal: 'כשכתוב TRAVEL נוסעים בזמן: משימה עם שעון',
    loop: 'סיבוב מהיר סביב השולחן. טוב לקומבו',
    tower: 'מקדם את השעון שעתיים. ג׳קפוט במולטיבול',
    orbit: 'סיבוב מהיר סביב השולחן. טוב לקומבו',
  };
  return {
    id: 'time-machine', name: 'Time Machine', subtitle: 'The Clockwork Chronometer',
    brand: { line1: 'TIME', line2: 'MACHINE', tag: 'CLOCKWORK CHRONOMETER · PINBALL' },
    width: W, height: H, view: { y0: 0, y1: H }, bounds: { x0: 14, x1: 706, y0: 0, y1: H + 200 /* a fast drain passes the line in one frame: let it fall */ },
    ballsPerGame: 3, drainY: 1184,
    physics: { gravity: 1750, ballRadius: 15, substepHz: 720, maxSpeed: 4600, drag: .05 },
    plunger: { ...LANE, restY: 1100, maxPull: 24, minSpeed: 1900, maxSpeed: 3500, autoFull: true },
    theme: { led: '#ffc46b', accent: '#ffd98f', bg: '#0a0603', ballTint: '#ffb050' },
    assets: { playfield: asset('playfield.jpg'), lamps: asset('lamps.webp'), hud: asset('hud-frame.jpg') },
    voice: Object.fromEntries(CLIPS.map(c => [c, asset('voice/' + c + '.mp3')])),
    voiceFor,
    hud: {
      multLabel: n => 'MULTIPLIER ' + n + 'X', multName: 'MULTIPLIER', ballText: n => 'BALL ' + n,
      idle(g) {
        const v = g.vars, w = v.wiz;
        if (w?.phase === 'on') return { text: `TIMELINE ${count(w.got)}/6  ${Math.ceil(w.left)}`, color: w.left <= 10 ? C.red : C.gold };
        if (eraOn(v)) return { text: `${ERA[v.era.id].title}  ${Math.ceil(v.era.left)}`, color: v.era.left <= (v.era.id === 'end' ? 5 : 10) ? C.red : ERA[v.era.id].color };
        return warpOn(v) ? { text: `TIME WARP 2X  ${Math.ceil(v.warp)}`, color: C.blue } : null;
      },
      drawFrame(x, w, h, a) {
        if (a.hud) x.drawImage(a.hud, 0, 0, w, h);
        else { x.fillStyle = '#1c0f06'; x.fillRect(0, 0, w, h); }
      },
      frame: { w: 704, h: 180, display: [36, 30, 668, 160] },
    },
    help: [
      'צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני',
      'כפתור LAUNCH בפינה הימנית התחתונה: לחיצה אחת משגרת בעוצמה מלאה',
      'התחילו מהפורטל (TRAVEL, משמאל למעלה): כל מסע הוא תקופה אחרת עם משימה ושעון',
      'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT',
    ],
    rulesSheet: [
      ['מסע בזמן', `כשכתוב TRAVEL מתחת לפורטל, עלייה ברמפה שולחת את הכדור לתקופה אחרת. חמש תקופות מתחלפות לפי הסדר: JURASSIC ERA \u200F(${E.jurassic.need} פגיעות בבאמפרים; מסלול הדוד והלולאה שווים ${E.jurassic.lane}), ANCIENT EGYPT \u200F(${E.egypt.need} פגיעות במטרה שמסומנת SCARAB והיא זזה בכל פעם), WILD WEST \u200F(לנפץ ${E.west.need} בקבוקים שעומדים על המטרות בצדדים; גם השופר והמסלול הימני יורים בבקבוק), LONDON 1885 \u200F(${E.london.need} מעברים במגדל, בלולאה או במסלול הימני) ו-YEAR 2085 \u200F(${E.future.need} פגיעות בספינת האוויר). השלמת תקופה = בונוס של 1,000,000 עד 1,500,000.`],
      ['לפתוח את הפורטל', 'אחרי כל מסע הפורטל נסגר. שלוש המטרות בצד ימין, GEAR · STEAM · COIL, פותחות אותו שוב. גם הלולאה והמסלול הימני מדליקים אות.'],
      ['השעון הגדול', `כל רמפה, מסלול או כניסה לשופר מקדמים את השעון בשעה, ומגדל השעון בשעתיים. בשתים-עשרה מתחיל TIME WARP: כל הניקוד כפול 2 למשך ${CFG.clock.secs} שניות. בזמן הזה המגדל מוסיף ${CFG.clock.extend} שניות.`],
      ['סוד קטן', 'כשהשעון מצלצל שתים-עשרה, כדאי להסתכל מה כתוב מתחת לפורטל.'],
      ['נעילות', 'שלוש הידיות בצד שמאל מדליקות LOCK בשופר הפטיפון (שתי הנעילות הראשונות כבר דולקות). גם מסלול הדוד מושך ידית. 3 נעילות = Chrono Multiball עם 3 כדורים. כניסה לשופר בלי LOCK = פרס הפתעה.'],
      ['Jackpot', 'במולטיבול הפורטל ומגדל השעון = JACKPOT, מ-1,000,000 ועולה. אחרי 3 נדלק SUPER JACKPOT בספינת האוויר (כפול 2).'],
      ['ספינת האוויר', `${CFG.raid.need} פגיעות = AIRSHIP RAID: ${fmt(CFG.raid.award)} ועוד ${CFG.raid.save} שניות של Ball Save. הפגיעות נשמרות בין כדורים.`],
      ['PARADOX', `אחרי חמשת המסעות נפתח PARADOX: ${CFG.wiz.secs} שניות וכל 6 המטרות דולקות. כל אחת שווה 1,000,000, ועוד 250,000 על כל תקופה שהושלמה. כל השש = עוד 10,000,000. כדור שנופל חוזר בחינם.`],
      ['באמפרים', `שלושת הבאמפרים מלאי אנרגיה, אבל הכדור לא נשאר שם הרבה: כל מכה דוחפת אותו קצת לכיוון היציאה, ואם עברו ${CFG.zone.hard} שניות, TIME SLIP מחזיר אותו לפליפרים.`],
      ['קומבו', `רמפות ומסלולים: מטרה אחרת בתוך ${CFG.combo.window} שניות מהקודמת = 250,000, ואז 500,000 וכן הלאה. מ-x5 \u200F= CLOCKWORK FRENZY.`],
      ['\u2066T · I · ME\u2069', 'שלושת המסלולים למעלה. לחיצה על פליפר מזיזה את האורות. כולם = \u200E+1X (עד 5X). המכפיל מתאפס בכל כדור.'],
      ['Rewind (Kickback)', 'כדור שנופל במסלול החיצוני נורה חזרה, פעם אחת בכל צד. נטען בתחילת כל כדור, או כשארבעת המסלולים התחתונים דולקים.'],
      ['Skill Shot', 'בשיגור הכדור עובר מאחורי המגדל ויוצא מאחד משלושת המסלולים העליונים. הטבעת הכתומה מראה מאיפה הוא ייצא: הזיזו אותה עם הפליפרים לעיגול הטורקיז = 500,000.'],
      ['Ball Save', `ב-${CFG.ballSave} השניות הראשונות של כל כדור (ובתחילת Multiball) כדור שנופל חוזר.`],
      ['Nudge / Tilt', 'החלקה כלפי מעלה מנערת את השולחן. מד ה-TILT מתמלא; כשהוא מלא הפליפרים כבים ואין בונוס.'],
    ],
    explainFor(el) {
      const id = el.id || '';
      if (SHOT[id]) return { key: id, title: SHOT[id].he, text: TELL[id] };
      if (id === 'ship') return { key: 'ship', title: 'ספינת האוויר', text: CFG.raid.need + ' פגיעות = 1,000,000 ו-Ball Save' };
      if (BUMP[id]) return { key: 'bumper', title: 'באמפר', text: 'נקודות מהירות. הכדור יוצא משם לבד אחרי כמה שניות' };
      if (id.startsWith('lever')) return { key: 'lever', title: 'ידיות', text: 'שלוש הידיות מדליקות LOCK בשופר' };
      if (['gear', 'steam', 'coil'].includes(id)) return { key: 'gsc', title: 'GEAR · STEAM · COIL', text: 'שלושתן פותחות את פורטל הזמן' };
      if (id.startsWith('top')) return { key: 'top', title: 'T · I · ME', text: 'שלושת המסלולים = מכפיל ניקוד' };
      if (id.startsWith('kick')) return { key: 'kick', title: 'Rewind', text: 'כשהאור הטורקיז דולק, הכדור נורה חזרה למשחק' };
      if (id.startsWith('sling')) return { key: 'sling', title: 'סלינגשוט', text: 'הודף את הכדור' };
      return null;
    },
    practice: {
      serve: { L: { x: 118, y: 875, vy: 60 }, R: { x: 557, y: 875, vy: 60 } },
      targets: [
        { id: 'portal', name: 'Time Portal', flipper: 'R', event: 'ramp:portal', hint: 'פליפר ימני' },
        { id: 'tower', name: 'Clock Tower', flipper: 'L', event: 'ramp:tower', hint: 'פליפר שמאלי' },
        { id: 'loop', name: 'Time Loop', flipper: 'R', event: 'ramp:loop', hint: 'פליפר ימני' },
        { id: 'orbit', name: 'Orbit', flipper: 'L', event: 'ramp:orbit', hint: 'פליפר שמאלי' },
        { id: 'horn', name: 'Phonograph', flipper: 'R', event: 'ramp:horn', hint: 'פליפר ימני' },
        { id: 'boiler', name: 'Steam Boiler', flipper: 'R', event: 'ramp:boiler', hint: 'פליפר ימני' },
        { id: 'ship', name: 'Airship', flipper: 'L', event: 'hit:ship', hint: 'שני הפליפרים' },
      ],
    },
    missions: [
      { id: 'era', text: 'לצאת למסע בזמן', event: 'era' },
      { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
      { id: 'lock', text: 'לנעול כדור בשופר', event: 'lock' },
      { id: 'portal', text: 'לפתוח את הפורטל עם GEAR · STEAM · COIL', event: 'portal' },
      { id: 'combo', text: 'קומבו', event: 'combo' },
      { id: 'tower3', text: '{n} עליות למגדל השעון בכדור אחד', event: 'ramp:tower', count: 3, scope: 'ball' },
      { id: 'mystery', text: 'לקבל פרס מהפטיפון', event: 'mystery' },
      { id: 'time', text: 'להדליק \u2066T · I · ME\u2069', event: 'time' },
      { id: 'clear', text: 'להשלים תקופה', event: 'eraDone' },
      { id: 'warp', text: 'להגיע ל-TIME WARP', event: 'warp' },
      { id: 'raid', text: 'Airship Raid', event: 'raid' },
      { id: 'mb', text: 'להפעיל Chrono Multiball', event: 'multiball' },
      { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
      { id: 'super', text: 'Super Jackpot', event: 'superJackpot' },
      { id: 'paradox', text: 'להגיע ל-PARADOX', event: 'paradox' },
      { id: 'grand', text: 'להפוך ל-MASTER OF TIME', event: 'grand' },
      { id: 'secret', text: 'למצוא את קץ הזמן', event: 'secret' },
      { id: 's5', text: '{s} נקודות במשחק', score: 5e6 },
      { id: 's20', text: '{s} נקודות במשחק', score: 2e7 },
    ],
    daily: [
      { id: 'eras', text: '{n} מסעות בזמן במשחק אחד', event: 'era', count: 2 },
      { id: 'portal', text: '{n} עליות לפורטל במשחק אחד', event: 'ramp:portal', count: 4 },
      { id: 'tower', text: '{n} עליות למגדל במשחק אחד', event: 'ramp:tower', count: 4 },
      { id: 'combo', text: '{n} קומבואים במשחק אחד', event: 'combo', count: 2 },
      { id: 'ship', text: '{n} פגיעות בספינת האוויר במשחק אחד', event: 'ship', count: 8 },
      { id: 'bump', text: '{n} פגיעות בבאמפרים במשחק אחד', event: 'bumper', count: 40 },
      { id: 'warp', text: 'להגיע ל-TIME WARP', event: 'warp' },
      { id: 'mb', text: 'להפעיל Chrono Multiball', event: 'multiball' },
      { id: 'jackpot', text: 'Jackpot', event: 'jackpot' },
      { id: 'skill', text: 'Skill Shot', event: 'skillShot' },
      { id: 's3', text: '{s} נקודות במשחק אחד', score: 3e6 },
      { id: 's8', text: '{s} נקודות במשחק אחד', score: 8e6 },
    ],
    musicLevel: g => wizOn(g.vars) || eraOn(g.vars) ? 2 : 0,
    // each era has its own song (src/music.js)
    musicSong: g => wizOn(g.vars) ? 'paradox' : eraOn(g.vars) ? g.vars.era.id : 'main',
    config: CFG,
    build, rules,
    art: { drawStatic, drawDynamic, drawFlippers },
  };
})()
