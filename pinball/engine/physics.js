// Generic 2D pinball physics. Knows nothing about any specific table.
// Units: table units (y grows downward), seconds.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

let nextBallId = 1;

export class Ball {
  constructor(x, y, r) {
    this.id = nextBallId++;
    this.x = x; this.y = y; this.px = x; this.py = y;
    this.vx = 0; this.vy = 0;
    this.r = r;
    this.ride = null;   // set while the ball travels a wire ramp (engine skips physics)
    this.held = null;   // set while the ball sits in a hole / saucer
    this.dead = false;
    this.still = 0;     // seconds spent nearly motionless (stuck detection)
    this.roll = 0;      // visual roll angle
    this.z = 0;         // visual elevation (ramps)
  }
  get free() { return !this.ride && !this.held && !this.dead; }
}

export class Flipper {
  constructor(o) {
    Object.assign(this, {
      x: 0, y: 0, side: 'L', len: 90, r0: 13, r1: 7,
      rest: 0.52, up: -0.46, upSpeed: 32, downSpeed: 20, e: 0.42, eRest: 0.18,
    }, o);
    this.dir = this.side === 'L' ? 1 : -1;
    this.angle = this.rest; this.prev = this.rest; this.omega = 0;
    this.pressed = false; this.enabled = true;
  }
  update(h) {
    this.prev = this.angle;
    const target = this.pressed && this.enabled ? this.up : this.rest;
    const sp = target < this.angle ? this.upSpeed : this.downSpeed;
    const step = sp * h;
    if (Math.abs(target - this.angle) <= step) this.angle = target;
    else this.angle += Math.sign(target - this.angle) * step;
    this.omega = (this.angle - this.prev) / h;
  }
  tip(a = this.angle) {
    return [this.x + this.dir * this.len * Math.cos(a), this.y + this.len * Math.sin(a)];
  }
}

// --- the world -------------------------------------------------------------

export class World {
  constructor(opts = {}) {
    this.gravity = opts.gravity ?? 1500;
    this.substepHz = opts.substepHz ?? 720;
    this.maxSpeed = opts.maxSpeed ?? 4200;
    this.drag = opts.drag ?? 0.06;
    this.segments = [];
    this.circles = [];
    this.flippers = [];
    this.sensors = [];
    this.balls = [];
    this.onHit = null;     // (ball, obj, impactSpeed) => void
    this.onSensor = null;  // (ball, sensor, info) => void
    this.time = 0;
    this._acc = 0;
  }

  addSegment(s) {
    const o = Object.assign({ e: 0.4, f: 0.015, kick: 0, kickMin: 0, active: true, r: 0 }, s);
    o.minX = Math.min(o.ax, o.bx) - (o.r || 0); o.maxX = Math.max(o.ax, o.bx) + (o.r || 0);
    o.minY = Math.min(o.ay, o.by) - (o.r || 0); o.maxY = Math.max(o.ay, o.by) + (o.r || 0);
    this.segments.push(o); return o;
  }
  moveSegment(o, ax, ay, bx, by) {
    o.ax = ax; o.ay = ay; o.bx = bx; o.by = by;
    o.minX = Math.min(ax, bx) - o.r; o.maxX = Math.max(ax, bx) + o.r;
    o.minY = Math.min(ay, by) - o.r; o.maxY = Math.max(ay, by) + o.r;
  }
  addCircle(c) {
    const o = Object.assign({ e: 0.5, f: 0.01, kick: 0, active: true }, c);
    this.circles.push(o); return o;
  }
  addFlipper(f) { const o = new Flipper(f); this.flippers.push(o); return o; }
  addSensor(s) { const o = Object.assign({ active: true, inside: new Set() }, s); this.sensors.push(o); return o; }
  addBall(b) { this.balls.push(b); return b; }
  removeBall(b) { b.dead = true; this.balls = this.balls.filter((x) => x !== b); }

  step(dt, nudge) {
    this._acc += dt;
    const h = 1 / this.substepHz;
    let n = 0;
    while (this._acc >= h && n < 40) {
      this._acc -= h; n++;
      this.substep(h, nudge);
      nudge = null; // apply a nudge impulse once
    }
    if (n >= 40) this._acc = 0;
  }

  substep(h) {
    this.time += h;
    for (const f of this.flippers) f.update(h);
    const balls = this.balls;
    const drag = 1 - this.drag * h;
    for (const b of balls) {
      if (!b.free) continue;
      b.px = b.x; b.py = b.y;
      b.vy += this.gravity * h;
      b.vx *= drag; b.vy *= drag;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > this.maxSpeed) { const k = this.maxSpeed / sp; b.vx *= k; b.vy *= k; }
      b.x += b.vx * h; b.y += b.vy * h;
      b.roll += sp * h / b.r;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const b of balls) {
        if (!b.free) continue;
        for (const s of this.segments) if (s.active) this.collideSegment(b, s, pass === 0);
        for (const c of this.circles) if (c.active) this.collideCircle(b, c, pass === 0);
        for (const f of this.flippers) this.collideFlipper(b, f, h, pass === 0);
      }
    }
    // ball vs ball
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i]; if (!a.free) continue;
      for (let j = i + 1; j < balls.length; j++) {
        const c = balls[j]; if (!c.free) continue;
        const dx = c.x - a.x, dy = c.y - a.y, rr = a.r + c.r, d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, pen = (rr - d) / 2;
        a.x -= nx * pen; a.y -= ny * pen; c.x += nx * pen; c.y += ny * pen;
        const rv = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
        if (rv < 0) {
          const j2 = -(1 + 0.9) * rv / 2;
          a.vx -= j2 * nx; a.vy -= j2 * ny; c.vx += j2 * nx; c.vy += j2 * ny;
        }
      }
    }
    for (const b of balls) if (b.free) this.checkSensors(b);
  }

  // impulse response shared by every static collider
  resolve(b, nx, ny, e, f, kick, obj, report, surfVx = 0, surfVy = 0) {
    const rvx = b.vx - surfVx, rvy = b.vy - surfVy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) return;
    const impact = -vn;
    const ee = impact < 45 ? 0 : e; // kill micro-bounces so balls can rest
    b.vx -= (1 + ee) * vn * nx; b.vy -= (1 + ee) * vn * ny;
    if (f) {
      // Coulomb friction: the tangential change is bounded by f x normal impulse,
      // so a rolling ball keeps its speed while a hard glancing hit still grips
      const tvx = rvx - vn * nx, tvy = rvy - vn * ny, vt = Math.hypot(tvx, tvy);
      if (vt > 1e-6) {
        const dv = Math.min(vt, f * 6 * (1 + ee) * impact);
        b.vx -= tvx / vt * dv; b.vy -= tvy / vt * dv;
      }
    }
    if (kick && impact > (obj.kickMin || 0)) {
      const out = b.vx * nx + b.vy * ny;
      if (out < kick) { b.vx += nx * (kick - out); b.vy += ny * (kick - out); }
    }
    if (report && this.onHit) this.onHit(b, obj, impact);
  }

  collideSegment(b, s, report) {
    const r = b.r + s.r;
    if (b.x < s.minX - b.r || b.x > s.maxX + b.r || b.y < s.minY - b.r || b.y > s.maxY + b.r) return;
    const abx = s.bx - s.ax, aby = s.by - s.ay;
    const len2 = abx * abx + aby * aby || 1e-9;
    const t = clamp(((b.x - s.ax) * abx + (b.y - s.ay) * aby) / len2, 0, 1);
    const cx = s.ax + abx * t, cy = s.ay + aby * t;
    let dx = b.x - cx, dy = b.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    let d = Math.sqrt(d2), nx, ny;
    if (d < 1e-6) { nx = -aby; ny = abx; const l = Math.hypot(nx, ny); nx /= l; ny /= l; d = 0; }
    else { nx = dx / d; ny = dy / d; }
    if (s.oneWay) { // only blocks balls on the normal side that move against it
      if (nx * s.oneWay[0] + ny * s.oneWay[1] <= 0) return;
      if (b.vx * nx + b.vy * ny >= 0) return;
    }
    b.x = cx + nx * r; b.y = cy + ny * r;
    this.resolve(b, nx, ny, s.e, s.f, s.kick, s, report);
  }

  collideCircle(b, c, report) {
    const dx = b.x - c.x, dy = b.y - c.y, r = b.r + c.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d;
    b.x = c.x + nx * r; b.y = c.y + ny * r;
    let sx = 0, sy = 0;
    if (c.spin) { // spinning disc: surface velocity drags the ball slightly
      const vt = c.spin * c.r; sx = -ny * vt * 0.15; sy = nx * vt * 0.15;
    }
    this.resolve(b, nx, ny, c.e, c.f, c.kick, c, report, sx, sy);
    if (c.spinner) {
      const tvx = -ny, tvy = nx; // tangent
      const vt = b.vx * tvx + b.vy * tvy;
      c.spin = clamp((c.spin || 0) + vt / c.r * 0.35, -40, 40);
    }
  }

  collideFlipper(b, f, h, report) {
    const [tx, ty] = f.tip();
    const abx = tx - f.x, aby = ty - f.y, len2 = abx * abx + aby * aby;
    const t = clamp(((b.x - f.x) * abx + (b.y - f.y) * aby) / len2, 0, 1);
    const cx = f.x + abx * t, cy = f.y + aby * t;
    const rad = f.r0 + (f.r1 - f.r0) * t, r = b.r + rad;
    const dx = b.x - cx, dy = b.y - cy, d2 = dx * dx + dy * dy;
    if (d2 >= r * r) return;
    const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d;
    b.x = cx + nx * r; b.y = cy + ny * r;
    // surface velocity of the contact point
    const rx = (cx + nx * rad) - f.x, ry = (cy + ny * rad) - f.y, w = f.omega;
    const svx = f.dir > 0 ? -w * ry : w * ry;
    const svy = f.dir > 0 ? w * rx : -w * rx;
    // a moving flipper bats the ball; a still (held / resting) one is dead
    // rubber that soaks up energy, which is what makes catches and cradles work
    const moving = Math.abs(w) > 2;
    this.resolve(b, nx, ny, moving ? f.e : f.eRest, moving ? 0.01 : 0.04, 0, f, report, svx, svy);
    // Aim control. A swinging flipper steers the shot by where it meets the
    // ball: near the base (early flip) the ball crosses to the opposite side,
    // near the tip (late flip) it goes up the same side. Applied a little each
    // contact substep, so the result is smooth and depends on timing.
    if (w < -2 && f.pressed && f.aim) {
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 250) {
        const cross = f.side === 'L' ? f.aim[0] : Math.PI - f.aim[0];
        const same = f.side === 'L' ? f.aim[1] : Math.PI - f.aim[1];
        const want = cross + (same - cross) * clamp((t - 0.3) / 0.6, 0, 1);
        const cur = Math.atan2(-b.vy, b.vx);
        const d = (want - cur) * 0.6;
        if (cur > 0.1 && cur < Math.PI - 0.1) { const a = cur + d; b.vx = Math.cos(a) * sp; b.vy = -Math.sin(a) * sp; }
      }
    }
  }

  checkSensors(b) {
    for (const s of this.sensors) {
      if (!s.active) continue;
      let inside = false, cross = 0;
      if (s.shape === 'circle') {
        const dx = b.x - s.x, dy = b.y - s.y; inside = dx * dx + dy * dy < s.r * s.r;
      } else if (s.shape === 'rect') {
        inside = b.x > s.x0 && b.x < s.x1 && b.y > s.y0 && b.y < s.y1;
      } else if (s.shape === 'line') {
        // crossing test between previous and current centre
        const side = (px, py) => (s.bx - s.ax) * (py - s.ay) - (s.by - s.ay) * (px - s.ax);
        const s0 = side(b.px, b.py), s1 = side(b.x, b.y);
        if ((s0 > 0) !== (s1 > 0)) {
          const abx = s.bx - s.ax, aby = s.by - s.ay, l2 = abx * abx + aby * aby;
          const t = ((b.x - s.ax) * abx + (b.y - s.ay) * aby) / l2;
          if (t >= 0 && t <= 1) cross = s1 > 0 ? 1 : -1;
        }
        if (cross && this.onSensor) this.onSensor(b, s, { cross });
        continue;
      }
      const was = s.inside.has(b.id);
      if (inside && !was) { s.inside.add(b.id); this.onSensor && this.onSensor(b, s, { enter: true }); }
      else if (!inside && was) { s.inside.delete(b.id); this.onSensor && this.onSensor(b, s, { exit: true }); }
    }
  }
}

// --- path helpers (ramps / wireforms) -------------------------------------

// Catmull-Rom through control points -> dense polyline with cumulative length
export function buildPath(pts, samplesPerSeg = 14) {
  const out = [];
  const P = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    for (let k = 0; k < samplesPerSeg; k++) {
      const t = k / samplesPerSeg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1].slice());
  const cum = [0];
  for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  return { pts: out, cum, length: cum[cum.length - 1] };
}

export function pointAt(path, s) {
  const { pts, cum } = path;
  s = clamp(s, 0, path.length);
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; }
  const seg = cum[hi] - cum[lo] || 1, t = (s - cum[lo]) / seg;
  const a = pts[lo], b = pts[hi];
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / seg, dy: (b[1] - a[1]) / seg };
}

// polyline from an arc (for curved walls)
export function arcPoints(cx, cy, r, a0, a1, n = 24) {
  const out = [];
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return out;
}
