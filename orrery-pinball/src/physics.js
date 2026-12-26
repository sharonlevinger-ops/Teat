// Fixed-step 2D ball physics: segments, circles, capsule flippers. No allocation inside step().
class Ball {
  constructor() { this.spin = 0; this.reset(0, 0); }
  reset(x, y) {
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.z = 0; this.r = CFG.physics.ballR;
    this.launched = false; this.ride = null; this.s = 0; this.sv = 0; this.held = 0; this.well = 0;
    this.still = 0; this.trap = 0; this.dead = false; return this;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
}
class Flipper {
  constructor(side, x, y) {
    Object.assign(this, { side, x, y, dir: side === 'L' ? 1 : -1, angle: CFG.flipper.rest, omega: 0, pressed: false });
  }
  update(dt, enabled) {
    const F = CFG.flipper, goal = this.pressed && enabled ? F.up : F.rest, prev = this.angle;
    const step = (goal < prev ? F.upSpeed : F.downSpeed) * dt;
    this.angle = Math.abs(goal - prev) <= step ? goal : prev + Math.sign(goal - prev) * step;
    this.omega = (this.angle - prev) / dt;
  }
}
class World {
  constructor() { this.segs = []; this.circles = []; this.flippers = []; this.balls = []; this.enabled = true; this.acc = 0; this.onHit = () => {}; this.onStep = () => {}; }
  seg(ax, ay, bx, by, o) {
    const s = Object.assign({ ax, ay, bx, by, e: CFG.physics.wallE, active: true, only: 0, id: '', kick: 0 }, o);
    s.x0 = Math.min(ax, bx) - 16; s.x1 = Math.max(ax, bx) + 16; s.y0 = Math.min(ay, by) - 16; s.y1 = Math.max(ay, by) + 16;
    s.dx = bx - ax; s.dy = by - ay; s.l2 = s.dx * s.dx + s.dy * s.dy || 1; this.segs.push(s); return s;
  }
  circle(x, y, r, o) { const c = Object.assign({ x, y, r, vx: 0, vy: 0, e: 0.5, id: '', kick: 0, active: true }, o); this.circles.push(c); return c; }
  advance(dt) {
    const h = 1 / CFG.physics.hz; this.acc += Math.min(dt, CFG.physics.maxFrame);
    while (this.acc >= h) { this.acc -= h; this.step(h); }
  }
  step(h) {
    const P = CFG.physics;
    for (const f of this.flippers) f.update(h, this.enabled);
    this.onStep(h);
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.dead || b.ride || b.held > 0) continue;
      b.vy += P.gravity * h; const k = 1 - P.drag * h; b.vx *= k; b.vy *= k;
      const sp = Math.hypot(b.vx, b.vy); if (sp > P.maxSpeed) { b.vx *= P.maxSpeed / sp; b.vy *= P.maxSpeed / sp; }
      b.x += b.vx * h; b.y += b.vy * h;
      for (const s of this.segs) {
        if (!s.active || b.x < s.x0 || b.x > s.x1 || b.y < s.y0 || b.y > s.y1) continue;
        if (s.only === 1 && b.launched || s.only === 2 && !b.launched) continue; // 1: one-way gate, 2: stops only a plunged ball
        if (s.only === 3 && (b.vy < 0 || (b.x - s.ax) * s.dy - (b.y - s.ay) * s.dx < 0)) continue; // 3: solid from above only
        let t = ((b.x - s.ax) * s.dx + (b.y - s.ay) * s.dy) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        this.contact(b, s.ax + s.dx * t, s.ay + s.dy * t, 0, 0, 0, s.e, s, s.kick && t > .06 && t < .94 ? s.kick : 0);
      }
      for (const c of this.circles) if (c.active) this.contact(b, c.x, c.y, c.r, c.vx, c.vy, c.e, c, c.kick);
      for (const f of this.flippers) this.flip(b, f);
      for (let j = i + 1; j < this.balls.length; j++) this.pair(b, this.balls[j]);
    }
  }
  contact(b, px, py, r, svx, svy, e, o, kick) {
    let nx = b.x - px, ny = b.y - py; const min = b.r + r, d2 = nx * nx + ny * ny;
    if (d2 >= min * min) return;
    let d = Math.sqrt(d2); if (d < 1e-6) { nx = 0; ny = -1; d = 1; } else { nx /= d; ny /= d; }
    b.x = px + nx * min; b.y = py + ny * min;
    const vn = (b.vx - svx) * nx + (b.vy - svy) * ny; if (vn >= 0) return;
    const imp = -vn; let j = imp * (1 + (imp < 60 ? 0 : e));
    b.vx += nx * j; b.vy += ny * j;
    const f = 1 - CFG.physics.friction * Math.min(1, imp / 300), tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
    b.vx -= tx * vt * (1 - f); b.vy -= ty * vt * (1 - f);
    if (kick && imp > (o.minImpact || 12)) { const out = b.vx * nx + b.vy * ny; if (out < kick) { b.vx += nx * (kick - out); b.vy += ny * (kick - out); } }
    this.onHit(o, b, imp, nx, ny);
  }
  flip(b, f) {
    const F = CFG.flipper, ex = f.dir * Math.cos(f.angle), ey = Math.sin(f.angle), rx = b.x - f.x, ry = b.y - f.y;
    let t = (rx * ex + ry * ey) / F.len; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const cx = ex * F.len * t, cy = ey * F.len * t, r = F.r0 + (F.r1 - F.r0) * t;
    let nx = rx - cx, ny = ry - cy; const d = Math.hypot(nx, ny), min = b.r + r; if (d >= min || d < 1e-6) return;
    nx /= d; ny /= d; b.x += nx * (min - d); b.y += ny * (min - d);
    const w = f.omega * f.dir, svx = -w * (cy + ny * r), svy = w * (cx + nx * r); // surface velocity, y down
    const vn = (b.vx - svx) * nx + (b.vy - svy) * ny; if (vn >= 0) return;
    const e = f.omega < 0 ? F.eMove : F.eRest, imp = -vn, j = imp * (1 + (imp < 60 ? 0 : e));
    b.vx += nx * j; b.vy += ny * j; this.onHit(f, b, imp, nx, ny);
  }
  pair(a, b) {
    if (b.dead || b.ride || b.held > 0) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r; if (d >= m || d < 1e-6) return;
    const nx = dx / d, ny = dy / d, o = (m - d) / 2; a.x -= nx * o; a.y -= ny * o; b.x += nx * o; b.y += ny * o;
    const v = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny; if (v >= 0) return;
    const j = -v * 0.95; a.vx -= nx * j; a.vy -= ny * j; b.vx += nx * j; b.vy += ny * j;
  }
}
// Smooth path for ramps: [x, y, height] control points sampled by arc length.
class Path {
  constructor(pts) {
    const p = []; for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
      for (let k = 0; k < 14; k++) { const t = k / 14, t2 = t * t, t3 = t2 * t; p.push([0, 1, 2].map(n => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3))); }
    }
    p.push(pts[pts.length - 1].slice()); this.p = p; this.l = [0];
    for (let i = 1; i < p.length; i++) this.l.push(this.l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]));
    this.len = this.l[this.l.length - 1]; this.out = { x: 0, y: 0, z: 0, slope: 0 };
  }
  at(s) {
    let lo = 0, hi = this.l.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; if (this.l[m] <= s) lo = m; else hi = m; }
    const a = this.p[lo], b = this.p[hi], L = this.l[hi] - this.l[lo] || 1, t = Math.max(0, Math.min(1, (s - this.l[lo]) / L)), o = this.out;
    o.x = a[0] + (b[0] - a[0]) * t; o.y = a[1] + (b[1] - a[1]) * t; o.z = a[2] + (b[2] - a[2]) * t; o.slope = (b[2] - a[2]) / L; return o;
  }
}
