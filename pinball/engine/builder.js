// Turns a table's declarative geometry calls into physics objects.
// Every element gets an id + kind so table rules can react to it by name.
import { buildPath } from './physics.js';

export class TableBuilder {
  constructor(world) {
    this.world = world;
    this.el = {};          // id -> element (physics object + render data)
    this.walls = [];       // { pts, style } for the renderer
    this.ramps = [];
    this.holes = [];
    this.kinds = {};       // kind -> [elements]
    this.solids = [];      // closed outlines a ball centre may never be inside (QA guard)
  }
  _reg(id, kind, obj) {
    obj.id = id; obj.kind = kind;
    if (id) this.el[id] = obj;
    (this.kinds[kind] ||= []).push(obj);
    return obj;
  }
  // polyline wall; opts: { e, f, style, closed, tag, r }
  wall(pts, opts = {}) {
    const p = opts.closed ? [...pts, pts[0]] : pts;
    const segs = [];
    for (let i = 0; i < p.length - 1; i++) {
      segs.push(this.world.addSegment({ ax: p[i][0], ay: p[i][1], bx: p[i + 1][0], by: p[i + 1][1], e: opts.e ?? 0.38, f: opts.f ?? 0.015, r: opts.r ?? 0, kind: opts.kind || 'wall', id: opts.id, metal: opts.metal }));
    }
    const w = { pts: p, segs, style: opts.style || 'rail', id: opts.id };
    if (opts.id) this._reg(opts.id, opts.kind || 'wall', w);
    if (opts.style !== 'none') this.walls.push(w);
    if (opts.closed) {
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
      this.solids.push({ pts, el: w, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) });
    }
    return w;
  }
  gate(id, ax, ay, bx, by, normal) {
    const s = this.world.addSegment({ ax, ay, bx, by, e: 0.2, oneWay: normal, kind: 'gate' });
    return this._reg(id, 'gate', s);
  }
  post(id, x, y, r, opts = {}) {
    return this._reg(id, opts.kind || 'post', this.world.addCircle({ x, y, r, e: opts.e ?? 0.55, kind: opts.kind || 'post' }));
  }
  bumper(id, x, y, r, kick = 1050) {
    const c = this.world.addCircle({ x, y, r, e: 0.6, kick, kind: 'bumper' });
    c.flash = 0;
    return this._reg(id, 'bumper', c);
  }
  spinner(id, x, y, r) {
    const c = this.world.addCircle({ x, y, r, e: 0.5, spinner: true, spin: 0, kind: 'spinner' });
    c.angle = 0; c.acc = 0;
    return this._reg(id, 'spinner', c);
  }
  // triangle slingshot: a->b is the rubber kicker edge facing the playfield
  sling(id, a, b, c, kick = 620) {
    const kicker = this.world.addSegment({ ax: a[0], ay: a[1], bx: b[0], by: b[1], e: 0.5, kick, kickMin: 70, kind: 'sling' });
    const e1 = this.world.addSegment({ ax: b[0], ay: b[1], bx: c[0], by: c[1], e: 0.3, kind: 'wall' });
    const e2 = this.world.addSegment({ ax: c[0], ay: c[1], bx: a[0], by: a[1], e: 0.3, kind: 'wall' });
    kicker.tri = [a, b, c]; kicker.flash = 0; kicker.others = [e1, e2];
    const xs = [a[0], b[0], c[0]], ys = [a[1], b[1], c[1]];
    this.solids.push({ pts: [a, b, c], el: kicker, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) });
    return this._reg(id, 'sling', kicker);
  }
  flipper(id, o) { return this._reg(id, 'flipper', this.world.addFlipper(o)); }
  drop(id, ax, ay, bx, by) {
    const s = this.world.addSegment({ ax, ay, bx, by, e: 0.25, r: 3, kind: 'drop' });
    s.down = false;
    return this._reg(id, 'drop', s);
  }
  target(id, ax, ay, bx, by) {
    const s = this.world.addSegment({ ax, ay, bx, by, e: 0.3, r: 4, kind: 'target' });
    s.lit = false; s.flash = 0;
    return this._reg(id, 'target', s);
  }
  // drop target / standup target with an arbitrary outline (all edges act as one)
  dropShape(id, pts) {
    const w = this.wall(pts, { closed: true, style: 'none', e: 0.3, kind: 'drop' });
    w.segs.forEach((s) => (s.groupId = id));
    w.down = false; w.pts = pts;
    return this._reg(id, 'drop', w);
  }
  targetShape(id, pts) {
    const w = this.wall(pts, { closed: true, style: 'none', e: 0.35, kind: 'target' });
    w.segs.forEach((s) => (s.groupId = id));
    w.lit = false; w.flash = 0; w.pts = pts;
    return this._reg(id, 'target', w);
  }
  // scoring solid block (e.g. a ruined building)
  block(id, pts, opts = {}) {
    const w = this.wall(pts, { closed: true, style: 'none', e: opts.e ?? 0.4, kind: 'block' });
    w.segs.forEach((s) => { s.kind = 'block'; s.blockId = id; });
    w.flash = 0; w.lit = false;
    return this._reg(id, 'block', w);
  }
  rollover(id, x, y, r = 12) {
    const s = this.world.addSensor({ shape: 'circle', x, y, r, kind: 'rollover' });
    s.lit = false; s.flash = 0;
    return this._reg(id, 'rollover', s);
  }
  // hole / scoop: captures a ball when `open` is true
  hole(id, rect, opts = {}) {
    const s = this.world.addSensor(Object.assign({ shape: 'rect', kind: 'hole', open: true }, rect, opts));
    this.holes.push(s);
    return this._reg(id, 'hole', s);
  }
  // Wire / habitrail ramp. Either `mouth: [ax, ay, bx, by]` or, preferred,
  // `lip: { x, y, axis: [dx, dy], width }`: the entrance centre, the direction
  // the ramp climbs and the opening width. `funnel: { plus, minus }` adds short
  // metal side rails at each end of the lip (a length, flared back toward the
  // player, or an explicit [x, y] end) that steer near-miss shots into the opening.
  // Ride physics: the ball climbs `climb` (fraction of the path) losing speed so
  // that `minSpeed` is exactly enough to make it; slower balls roll back out.
  ramp(id, o) {
    let ax, ay, bx, by, dir, path = o.path;
    if (o.lip) {
      const L = o.lip, al = Math.hypot(L.axis[0], L.axis[1]), a = [L.axis[0] / al, L.axis[1] / al], p = [-a[1], a[0]], h = L.width / 2;
      ax = L.x - p[0] * h; ay = L.y - p[1] * h; bx = L.x + p[0] * h; by = L.y + p[1] * h;
      dir = a;
      if (path[0][0] !== L.x || path[0][1] !== L.y) path = [[L.x, L.y], ...path];
      const F = o.funnel || {};
      for (const [sgn, len] of [[1, F.plus], [-1, F.minus]]) {
        if (!len) continue;
        const ex = sgn > 0 ? bx : ax, ey = sgn > 0 ? by : ay;
        // a number = length, flared back from the lip; [x, y] = explicit rail end
        const [fx, fy] = Array.isArray(len) ? len : [ex - a[0] * len + sgn * p[0] * len * 0.35, ey - a[1] * len + sgn * p[1] * len * 0.35];
        this.wall([[ex, ey], [fx, fy]], { style: 'none', e: 0.3, metal: true, kind: 'wall' });
        this.post(null, ex, ey, 3, { e: 0.3 });   // rounded rail end: no sharp corner to snag on
      }
    } else [ax, ay, bx, by] = o.mouth;
    const s = this.world.addSensor({ shape: 'line', ax, ay, bx, by, kind: 'ramp' });
    const r = Object.assign({ minSpeed: 650, speed: 1500, exitSpeed: 520, climb: 0.4, style: 'wire' }, o, { sensor: s });
    r.path = buildPath(path);
    if (!dir) {
      // entry direction: from mouth centre toward the first path point beyond it
      const mx = (ax + bx) / 2, my = (ay + by) / 2, q = path[1];
      const l = Math.hypot(q[0] - mx, q[1] - my) || 1;
      dir = [(q[0] - mx) / l, (q[1] - my) / l];
    }
    r.dir = dir;
    r.climbLen = r.path.length * r.climb;
    r.decel = (r.minSpeed * r.minSpeed) / (2 * r.climbLen);
    s.ramp = r; r.flash = 0; r.lit = false;
    this.ramps.push(r);
    return this._reg(id, 'ramp', r);
  }
}
