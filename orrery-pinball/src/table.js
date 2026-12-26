// Table geometry. Lower half and shot fan are mirrored around x = 280. Shared by physics and renderer.
const MIR = x => 560 - x;
function buildTable(world) {
  const T = { walls: [], posts: [], luna: [], stand: [], planets: [], slings: [], slingSegs: [], lanes: [220, 280, 340] };
  const arc = (cx, cy, r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
  const wall = (pts, o = {}) => { for (let i = 0; i < pts.length - 1; i++) world.seg(...pts[i], ...pts[i + 1], o); if (!o.hidden) T.walls.push({ pts, kind: o.kind || 'rail' }); };
  const mirror = pts => pts.map(([x, y]) => [MIR(x), y]);
  const both = (pts, o) => { wall(pts, o); wall(mirror(pts), o); };
  const post = (x, y, r, o = {}) => { world.circle(x, y, r, { e: .55, id: 'post', ...o }); T.posts.push({ x, y, r }); };

  // Outer shell: left wall, arch, shooter lane.
  wall([[20, 600], ...arc(306, 306, 286, 180, 360, 44), [592, 1112]], { kind: 'outer' });
  wall([[20, 600], [40, 612]], { kind: 'outer' }); wall([[40, 732], [20, 750], [20, 965], [205, 1150]], { kind: 'outer' });
  world.seg(34, 612, 34, 732);
  wall([[544, 220], [544, 556], [518, 588], [518, 632], [544, 644], [544, 965], [355, 1150]], { kind: 'outer' });
  wall([[548, 1100], [592, 1100]], { hidden: true, e: .1 });
  wall([[548, 220], [548, 1112]], { hidden: true });
  wall([[500, 96], [524, 132], [538, 176], [544, 220]], { only: 1, kind: 'gate' });
  wall([[180, 49], [180, 96]], { only: 2, hidden: true, e: .5 });

  // Islands between the shots (their mouths are the ramp entries).
  const islandL = [[100, 505], [68, 518], [68, 306], ...arc(306, 306, 238, 182, 225, 10), [148, 190], [152, 330], [150, 500]];
  both(islandL, { kind: 'island' });
  for (const f of [x => x, MIR]) { world.seg(f(100), 505, f(100), 470); world.seg(f(100), 470, f(150), 470); }
  for (const x of [150, 100, 68, MIR(150), MIR(100), MIR(68)]) post(x, x === 68 || x === MIR(68) ? 518 : 503, 5);
  for (const m of [0, 1]) {
    const f = m ? MIR : x => x;
    T.stand.push(world.seg(f(95), 508, f(74), 517, { id: 'stand' + m, e: .5 }));
    // move the target face just in front of the island wall
    const s = T.stand[m]; s.ay += 4; s.by += 4; s.y0 += 4; s.y1 += 4;
  }
  // Top lanes.
  for (const x of [190, 250, 310, 370]) { wall([[x, 108], [x, 158]], { kind: 'lane' }); post(x, 106, 4); post(x, 160, 4); }

  // Lower playfield.
  both([[62, 800], [62, 925], [166, 987]], { kind: 'guide' }); post(62, 798, 4); post(MIR(62), 798, 4);
  for (const m of [0, 1]) {
    const f = m ? MIR : x => x, tri = [[106, 800], [106, 900], [160, 934]].map(([x, y]) => [f(x), y]);
    world.seg(...tri[0], ...tri[1]); world.seg(...tri[1], ...tri[2]);
    T.slingSegs.push(world.seg(...tri[2], ...tri[0], { id: 'sling' + m, kick: CFG.sling.kick, minImpact: CFG.sling.minImpact, e: .5 }));
    for (const [x, y] of tri) world.circle(x, y, 5, { e: .5, id: 'post' });
    T.slings.push(tri);
  }
  world.flippers.push(new Flipper('L', 172, 1000), new Flipper('R', MIR(172), 1000));

  // Polaris: a rubber post below the flipper gap that gives some centre drains a second chance.
  world.circle(280, 1080, 9, { id: 'polaris', e: .8, kick: 430 }); T.polaris = { x: 280, y: 1080, r: 9 };

  // LUNA drop targets.
  for (let i = 0; i < 4; i++) T.luna.push(world.seg(40, 613 + i * 30, 40, 641 + i * 30, { id: 'luna' + i, e: .45 }));

  // The orrery: a sun and three moving planets.
  const O = CFG.orrery; T.sun = world.circle(O.x, O.y, O.sunR, { id: 'sun', kick: O.sunKick, e: .6, minImpact: 40 });
  for (let i = 0; i < 3; i++) T.planets.push(world.circle(0, 0, O.planetR, { id: 'planet' + i, kick: O.kick, e: .6 }));

  // Comet tail: a one-way flap under the orrery. Shots pass up through it; falling balls are thrown to the sides, not down the middle.
  wall([[222, 478], [280, 436], [338, 478]], { only: 3, kind: 'flap', e: .35 });

  // Ramps: ridden as paths with height.
  const L = [[125, 500, 0], [124, 430, 22], [122, 330, 58], [118, 240, 84], [134, 168, 96], [112, 112, 98], [70, 128, 94], [46, 200, 86], [44, 320, 76], [44, 520, 62], [44, 660, 50], [58, 760, 36], [82, 830, 16]];
  T.ramps = [{ id: 'rampL', x0: 100, x1: 150, y: 488, path: new Path(L) }, { id: 'rampR', x0: MIR(150), x1: MIR(100), y: 488, path: new Path(L.map(([x, y, z]) => [MIR(x), y, z])) }];
  // Wormhole: opens behind the fallen LUNA bank and carries the ball through a glass tube to the top lanes.
  T.worm = { id: 'worm', min: CFG.worm.min, path: new Path([[38, 672, 0], [16, 646, 34], [4, 560, 54], [4, 420, 58], [6, 300, 60], [26, 180, 62], [84, 84, 62], [170, 32, 58], [246, 26, 44], [280, 62, 16]]) };
  return T;
}
