// Shared builder for a table: walls, the lower playfield (flippers, slings, inlanes, outlanes,
// drain funnel) and sensible defaults. Coordinates are pixels of the 768x1376 art.

export const IMG = { w: 768, h: 1376 };
export const BALL_R = 14;
const deg = Math.PI / 180;

export function makeTable(spec) {
  const walls = [];
  const poly = (points, opts = {}) => walls.push({ points, closed: !!opts.closed, kind: opts.kind || 'wall' });
  const lo = spec.lower;
  const FIELD = { left: spec.field.left, right: spec.field.laneOut, top: 30, bottom: 1376, laneIn: spec.field.laneIn, laneOut: spec.field.laneOut };
  const CX = lo.cx;

  // plunger lane
  const ly = spec.plunger.laneTop;
  poly([[FIELD.laneIn, 1240], [FIELD.laneIn, ly + 10]]);
  poly([[FIELD.laneOut, 1240], [FIELD.laneOut, ly - 30]]);
  poly([[FIELD.laneIn, 1240], [FIELD.laneOut, 1240]]);
  // outer walls, structures, extra rails
  for (const w of spec.walls) poly(w.pts || w, w.pts ? w : {});
  for (const s of spec.solids) poly(s, { closed: true, kind: 'rock' });

  // lower playfield
  poly(lo.funnelL); poly(lo.funnelR);
  poly(lo.slingL); poly(lo.slingR);
  poly(lo.guideL); poly(lo.guideR);
  // no centre post: the flipper tips are close enough (about two balls apart) that a ball down the middle can be saved
  const posts = [
    { x: lo.guideL[0][0], y: lo.guideL[0][1], r: 6 }, { x: lo.guideR[0][0], y: lo.guideR[0][1], r: 6 },
    { x: lo.slingL[0][0], y: lo.slingL[0][1], r: 7 }, { x: lo.slingR[0][0], y: lo.slingR[0][1], r: 7 },
    ...(spec.posts || []),
  ];
  const slings = [{ a: lo.slingL[0], b: lo.slingL[2], side: 'L' }, { a: lo.slingR[2], b: lo.slingR[0], side: 'R' }];
  const fl = lo.flipper;
  const flippers = [
    { id: 'LL', side: 'L', x: fl.lx, y: fl.y, len: fl.len, baseLen: fl.len, r0: 14, r1: 9, rest: fl.rest * deg, up: -28 * deg },
    { id: 'LR', side: 'R', x: fl.rx, y: fl.y, len: fl.len, baseLen: fl.len, r0: 14, r1: 9, rest: Math.PI - fl.rest * deg, up: Math.PI + 28 * deg },
    ...(spec.extraFlippers || []),
  ];
  const gL = lo.guideL[0][0], gR = lo.guideR[0][0], oy = lo.outlaneY;
  const inOutlane = (b) => (b.x < gL && b.y > oy) || (b.x > gR && b.x < FIELD.laneIn && b.y > oy);

  const dropTargets = spec.drops.centers.map(([cx, cy], i) => {
    const [ux, uy] = spec.drops.dir, half = 16;
    return { i, cx, cy, a: [cx - ux * half, cy - uy * half], b: [cx + ux * half, cy + uy * half], nx: -uy, ny: ux };
  });
  const shieldTargets = spec.shields.map(([x, y, r, sensor], i) => ({ i, x, y, r, cx: x, cy: y, sensor: !!sensor, lamp: [x, y] }));

  return {
    IMG, BALL_R, CX, FIELD, walls, CENTER_POST: null, posts, slings, flippers, dropTargets, shieldTargets,
    SLING_L: lo.slingL, SLING_R: lo.slingR, inOutlane, OUTLANE_Y: oy, gates: spec.gates || [], MUSH_SPRITES: [], TARGET_SPRITE: null,
    bumpers: spec.bumpers.map(([x, y, r, color, weak]) => ({ x, y, r, color, weak: !!weak, cap: [x, y - 4] })),
    standups: (spec.standups || []).map(([x, y, r], i) => ({ i, x, y, r })), trapZone: spec.trapZone || null, current: spec.current || null,
    castleGate: spec.castleGate, holes: spec.holes, spinner: spec.spinner || null,
    rollovers: spec.rollovers, kickbacks: spec.kickbacks.map((k) => {
      // trig: line a falling ball crosses to fire it · top: top of the inlane guide · inlane: where the saved ball lands
      const gd = (k.side === 'L' ? lo.guideL : lo.guideR)[0], sl = (k.side === 'L' ? lo.slingL : lo.slingR)[0];
      return { ...k, trig: k.y - 30, top: gd[1], inlane: [(gd[0] + sl[0]) / 2, Math.max(gd[1], sl[1]) + 28] };
    }), pool: spec.pool, ramps: spec.ramps,
    PLUNGER: { x: (FIELD.laneIn + FIELD.laneOut) / 2, y: 1212 }, DRAIN_Y: lo.drainY,
    LAMPS: spec.lamps, MISSIONS: spec.missions || null, MISSION_FINAL: spec.missionFinal || null, ID: spec.id, ART: spec.art, TEXT: spec.text, PRACTICE: spec.practice, FX: spec.fx,
  };
}
