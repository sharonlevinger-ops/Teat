// Generic 2D pinball physics: one ball against static segments, circles and
// rotating flippers. Knows nothing about any specific table.
import { closestOnSegment } from './geometry.js';

export class Flipper {
  constructor(def) {
    this.id = def.id;
    this.side = def.side;            // 'left' | 'right'
    this.x = def.x; this.y = def.y;  // pivot
    this.length = def.length;
    this.r0 = def.r0 ?? 14;          // pivot radius
    this.r1 = def.r1 ?? 7;           // tip radius
    this.rest = def.rest;            // radians
    this.up = def.up;
    this.upSpeed = def.upSpeed ?? 30;     // rad/s
    this.downSpeed = def.downSpeed ?? 18;
    this.e = def.restitution ?? 0.45;
    this.power = def.power ?? 1;     // share of the blade's surface speed passed to the ball (shot strength along the blade)
    this.angle = this.rest;
    this.omega = 0;
    this.pressed = false;
    this.enabled = true;
  }
  get tipX() { return this.x + Math.cos(this.angle) * this.length; }
  get tipY() { return this.y + Math.sin(this.angle) * this.length; }
  update(dt) {
    if (!(dt > 1e-6)) return; // zero / negative / NaN step: nothing moves (and no divide by zero)
    const target = this.pressed && this.enabled ? this.up : this.rest;
    const speed = target === this.up ? this.upSpeed : this.downSpeed;
    const diff = target - this.angle;
    const step = speed * dt;
    if (Math.abs(diff) <= step) {
      this.omega = diff / dt;
      this.angle = target;
      if (diff === 0) this.omega = 0;
    } else {
      const s = Math.sign(diff);
      this.omega = s * speed;
      this.angle += s * step;
    }
  }
}

export class PhysicsWorld {
  constructor(cfg) {
    this.gravity = cfg.gravity ?? 1500;
    this.ballRadius = cfg.ballRadius ?? 13;
    this.maxSpeed = cfg.maxSpeed ?? 3200;
    this.rolling = cfg.rollingFriction ?? 0.06; // fraction of speed lost per second
    this.wallFriction = cfg.wallFriction ?? 0.08;
    this.restingThreshold = cfg.restingThreshold ?? 45; // no bounce below this normal speed
    this.rng = cfg.rng ?? Math.random; // pass a seeded rng for deterministic simulations
    this.segments = [];
    this.circles = [];
    this.flippers = [];
  }

  addSegment(s) {
    const seg = {
      ax: s.ax, ay: s.ay, bx: s.bx, by: s.by,
      r: s.r ?? 3, e: s.e ?? 0.5, kind: s.kind ?? 'wall',
      active: true, owner: s.owner ?? null, oneWay: s.oneWay ?? null,
      kick: s.kick ?? 0, id: s.id ?? null,
    };
    this.segments.push(seg);
    return seg;
  }
  addPolyline(points, opts = {}) {
    const out = [];
    for (let i = 0; i < points.length - 1; i++) {
      out.push(this.addSegment({ ...opts, ax: points[i][0], ay: points[i][1], bx: points[i + 1][0], by: points[i + 1][1] }));
    }
    return out;
  }
  addCircle(c) {
    const circ = { x: c.x, y: c.y, r: c.r, e: c.e ?? 0.6, kind: c.kind ?? 'post', kick: c.kick ?? 0, owner: c.owner ?? null, active: true };
    this.circles.push(circ);
    return circ;
  }
  addFlipper(def) {
    const f = new Flipper(def);
    this.flippers.push(f);
    return f;
  }

  updateFlippers(dt) {
    for (const f of this.flippers) f.update(dt);
  }

  /** Integrate and collide the ball for one sub-step. onHit(kind, collider, impact) */
  stepBall(ball, dt, onHit) {
    if (!(dt > 0)) return;
    // never let a NaN/Infinity spread: fall back to the last good position, at rest
    if (!Number.isFinite(ball.vx) || !Number.isFinite(ball.vy)) { ball.vx = 0; ball.vy = 0; }
    if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) {
      if (!ball._safe) return;
      ball.x = ball._safe.x; ball.y = ball._safe.y; ball.vx = 0; ball.vy = 0;
    }
    const safe = ball._safe || (ball._safe = { x: 0, y: 0 });
    safe.x = ball.x; safe.y = ball.y;
    ball.vy += this.gravity * dt;
    const damp = 1 - this.rolling * dt;
    ball.vx *= damp; ball.vy *= damp;
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    const R = this.ballRadius;
    for (const s of this.segments) {
      if (!s.active) continue;
      this._collideSegment(ball, s, R, onHit);
    }
    for (const c of this.circles) {
      if (!c.active) continue;
      this._collideCircle(ball, c, R, onHit);
    }
    for (const f of this.flippers) this._collideFlipper(ball, f, R, onHit);
    // speed cap after all kicks, so no sub-step can move the ball further than intended
    const sp = Math.hypot(ball.vx, ball.vy);
    if (sp > this.maxSpeed) { ball.vx *= this.maxSpeed / sp; ball.vy *= this.maxSpeed / sp; }
    if (!Number.isFinite(ball.x + ball.y + ball.vx + ball.vy)) { ball.x = safe.x; ball.y = safe.y; ball.vx = 0; ball.vy = 0; }
  }

  _collideSegment(ball, s, R, onHit) {
    const [cx, cy, t] = closestOnSegment(ball.x, ball.y, s.ax, s.ay, s.bx, s.by);
    let dx = ball.x - cx, dy = ball.y - cy;
    // A ball can't balance forever on the very tip of a post: tiny real-world imperfection.
    if ((t === 0 || t === 1) && Math.abs(dx) < 0.5) dx = (this.rng() < 0.5 ? -0.5 : 0.5);
    const minD = R + s.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 < 1e-9) return;
    if (s.oneWay) {
      // Only blocks a ball that is on the oneWay normal side and moving into it.
      const [nx, ny] = s.oneWay;
      const side = (ball.x - s.ax) * nx + (ball.y - s.ay) * ny;
      if (side < 0 || ball.vx * nx + ball.vy * ny >= 0) return;
    }
    const d = Math.sqrt(d2);
    const nx = dx / d, ny = dy / d;
    ball.x += nx * (minD - d);
    ball.y += ny * (minD - d);
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      const impact = -vn;
      let e = impact < this.restingThreshold ? 0 : s.e;
      ball.vx -= (1 + e) * vn * nx;
      ball.vy -= (1 + e) * vn * ny;
      // On the rounded tip of a post/wall end the ball rolls rather than slides: no Coulomb friction,
      // so a ball resting on top always rolls off (it could otherwise balance there forever).
      const onCap = t === 0 || t === 1;
      if (!onCap) this._friction(ball, nx, ny, (1 + e) * impact);
      else if (ny < -0.7 && Math.abs(ball.vx) < 40) ball.vx += (nx >= 0 ? 1 : -1) * 18; // roll off the top
      if (s.kick && impact > 60) {
        // Active kicker (slingshot): force a strong outgoing normal speed.
        const out = ball.vx * nx + ball.vy * ny;
        const k = s.kick * (0.85 + this.rng() * 0.25);
        ball.vx += nx * (k - out);
        ball.vy += ny * (k - out);
      }
      if (onHit) onHit(s.kind, s, impact);
    }
  }

  /** Coulomb-style friction: tangential loss proportional to the normal impulse. */
  _friction(ball, nx, ny, normalImpulse) {
    const vn = ball.vx * nx + ball.vy * ny;
    const tvx = ball.vx - vn * nx, tvy = ball.vy - vn * ny;
    const vt = Math.hypot(tvx, tvy);
    if (vt < 1e-6) return;
    const loss = Math.min(vt, this.wallFriction * normalImpulse);
    ball.vx -= (tvx / vt) * loss;
    ball.vy -= (tvy / vt) * loss;
  }

  _collideCircle(ball, c, R, onHit) {
    let dx = ball.x - c.x;
    const dy = ball.y - c.y;
    // dead-centre on top of a post/bumper: a tiny imperfection, or it bounces/balances there forever
    if (Math.abs(dx) < 0.5 && dy < 0) dx = this.rng() < 0.5 ? -0.5 : 0.5;
    const minD = R + c.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 < 1e-9) return;
    const d = Math.sqrt(d2);
    const nx = dx / d, ny = dy / d;
    ball.x = c.x + nx * minD;
    ball.y = c.y + ny * minD;
    const vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0 || c.kick) {
      const impact = Math.max(0, -vn);
      if (vn < 0) {
        const e = impact < this.restingThreshold ? 0 : c.e;
        ball.vx -= (1 + e) * vn * nx;
        ball.vy -= (1 + e) * vn * ny;
      }
      if (c.kick) {
        const out = ball.vx * nx + ball.vy * ny;
        if (out < c.kick) { ball.vx += nx * (c.kick - out); ball.vy += ny * (c.kick - out); }
      }
      if (onHit) onHit(c.kind, c, impact);
    }
  }

  _collideFlipper(ball, f, R, onHit) {
    const tx = f.tipX, ty = f.tipY;
    const [cx, cy, t] = closestOnSegment(ball.x, ball.y, f.x, f.y, tx, ty);
    const rr = f.r0 + (f.r1 - f.r0) * t;
    const dx = ball.x - cx, dy = ball.y - cy;
    const minD = R + rr;
    const d2 = dx * dx + dy * dy;
    if (d2 >= minD * minD || d2 < 1e-9) return;
    const d = Math.sqrt(d2);
    const nx = dx / d, ny = dy / d;
    ball.x += nx * (minD - d);
    ball.y += ny * (minD - d);
    // Velocity of the flipper surface at the contact point.
    const rx = cx + nx * rr - f.x, ry = cy + ny * rr - f.y;
    const svx = -f.omega * ry * f.power, svy = f.omega * rx * f.power;
    let rvx = ball.vx - svx, rvy = ball.vy - svy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const impact = -vn;
      const e = impact < this.restingThreshold ? 0 : f.e;
      rvx -= (1 + e) * vn * nx;
      rvy -= (1 + e) * vn * ny;
      ball.vx = rvx + svx;
      ball.vy = rvy + svy;
      if (onHit) onHit('flipper', f, impact);
    }
  }
}
