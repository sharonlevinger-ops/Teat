// Generic pinball game controller: balls, plunger, drains, ball save, tilt,
// ramps rides, holes, scoring, messages. Table-specific behaviour lives in
// table.rules (hooks) and table.art (drawing).
import { World, Ball, pointAt, clamp } from './physics.js';
import { TableBuilder } from './builder.js';
import { store } from './store.js';

export class Game {
  constructor(table, { sfx, input }) {
    this.table = table; this.sfx = sfx; this.input = input;
    this.state = 'attract'; this.paused = false;
    this.time = 0; this.score = 0; this.ballNo = 0;
    this.assets = {};
    this.highScore = +(store.get('pb-hi-' + table.id) || 0);
    this.fx = []; this.shakeAmt = 0; this.flashColor = null; this.flashT = 0;
    this.timers = [];
    this.msg = null; this.msgQueue = [];
    this.build();
  }

  // ---- setup ---------------------------------------------------------------
  build() {
    const T = this.table;
    this.world = new World(T.physics);
    this.world.onHit = (b, o, s) => this.handleHit(b, o, s);
    this.world.onSensor = (b, s, info) => this.handleSensor(b, s, info);
    this.builder = new TableBuilder(this.world);
    T.build(this.builder);
    this.el = this.builder.el;
    const P = T.plunger;
    this.plunger = { pull: 0, firing: 0, auto: 0, seg: this.world.addSegment({ ax: P.x0, ay: P.restY, bx: P.x1, by: P.restY, e: 0.05, kind: 'plunger' }) };
    this.flippers = this.builder.kinds.flipper || [];
    this.mult = 1; this.tilt = 0; this.tilted = false; this.ballSaveUntil = 0; this.saveArmed = false;
    this.pendingServes = 0;
    this.vars = {};
    T.rules.init?.(this);
  }

  newGame() {
    this.build();
    this.score = 0; this.ballNo = 0; this.state = 'play'; this.time = 0;
    this.timers = []; this.msg = null; this.msgQueue = [];
    this.sfx.play('start');
    this.startBall();
  }

  startBall() {
    this.ballNo++;
    this.state = 'play';
    this.tilted = false; this.tilt = 0; this.mult = 1;
    this.flippers.forEach((f) => (f.enabled = true));
    this.saveArmed = true;
    this.table.rules.ballStart?.(this);
    this.serveBall(false);
    this.message([this.table.hud.ballText(this.ballNo)], 1.6);
  }

  serveBall(auto) {
    const P = this.table.plunger;
    const b = new Ball((P.x0 + P.x1) / 2, P.restY - this.table.physics.ballRadius - 1, this.table.physics.ballRadius);
    this.world.addBall(b);
    if (auto) this.plunger.auto = 0.45;
    return b;
  }

  // spawn a ball anywhere (multiball ejects)
  addBall(x, y, vx, vy) {
    const b = new Ball(x, y, this.table.physics.ballRadius);
    b.vx = vx; b.vy = vy; this.world.addBall(b); return b;
  }

  get balls() { return this.world.balls; }
  get ballsInPlay() { return this.world.balls.length; }

  // ---- timers / messages / fx ---------------------------------------------
  after(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }
  message(lines, secs = 2, opts = {}) {
    const m = { lines, secs, until: 0, blink: !!opts.blink, prio: opts.prio || 0, color: opts.color };
    if (!this.msg || m.prio >= this.msg.prio) { if (this.msg && this.msg.prio < m.prio) this.msgQueue.length = 0; this._showMsg(m); }
    else if (this.msgQueue.length < 4) this.msgQueue.push(m);
  }
  _showMsg(m) { m.until = this.time + m.secs; this.msg = m; }
  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }
  flash(color, secs = 0.25) { this.flashColor = color; this.flashT = secs; this.flashMax = secs; }
  sparks(x, y, color, n = 10, speed = 260) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      this.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + Math.random() * 0.35, age: 0, color, size: 1.5 + Math.random() * 2.5 });
    }
  }
  addScore(v) {
    if (this.tilted || this.state !== 'play') return 0;
    const pts = Math.round(v * this.mult);
    this.score += pts; return pts;
  }

  // ---- input-driven actions ----------------------------------------------
  nudge(dir) {
    if (this.state !== 'play' || this.paused || this.tilted) return;
    const d = dir || (Math.random() < 0.5 ? -1 : 1);
    for (const b of this.balls) if (b.free) { b.vx += d * 170; b.vy -= 150; }
    this.shake(9); this.sfx.play('nudge');
    this.tilt += this.table.rules.tiltPerNudge ?? 34;
    if (this.tilt >= 100) this.doTilt();
    else if (this.tilt >= 60) { this.sfx.play('tiltWarn'); this.message(['DANGER', 'TILT WARNING'], 1.2, { blink: true, prio: 5, color: '#ff5a3c' }); }
  }
  doTilt() {
    this.tilted = true; this.tilt = 100;
    this.flippers.forEach((f) => { f.enabled = false; f.pressed = false; });
    this.ballSaveUntil = 0;
    this.sfx.play('tilt'); this.shake(14);
    this.message(['TILT'], 99, { blink: true, prio: 9, color: '#ff3b30' });
  }
  ballInLane() {
    const P = this.table.plunger;
    return this.balls.some((b) => b.free && b.x > P.x0 && b.y > P.restY - 140);
  }

  // ---- physics callbacks ---------------------------------------------------
  handleHit(b, o, speed) {
    const now = this.world.time;
    const key = o.blockId ? this.el[o.blockId] : o.groupId ? this.el[o.groupId] : o;
    if (now - (key._lt || 0) < 0.09 && o.kind !== 'bumper' && o.kind !== 'sling') return;
    key._lt = now;
    const R = this.table.rules;
    switch (o.kind) {
      case 'wall': case 'gate': case 'post': case 'plunger':
        if (speed > 220) this.sfx.play('wall', speed / 1500);
        return;
      case 'flipper': return;
      case 'bumper': o.flash = 1; this.sfx.play('bumper'); this.sparks(b.x, b.y, '#d8ff4a', 8); this.shake(3); break;
      case 'sling': o.flash = 1; this.sfx.play('sling'); this.shake(2); break;
      case 'drop':
        if (key.down) return;
        key.down = true;
        if (key.segs) key.segs.forEach((sg) => (sg.active = false)); else o.active = false;
        this.sfx.play('drop'); this.sparks(b.x, b.y - 10, '#ffd23c', 6);
        break;
      case 'target': key.flash = 1; this.sfx.play('target'); this.sparks(b.x, b.y, '#9dff4a', 6); break;
      case 'block': key.flash = 1; this.sfx.play('target'); break;
      case 'spinner': if (speed > 150) this.sfx.play('wall', 0.5); break;
      default: break;
    }
    R.hit?.(this, key, b, speed);
  }

  handleSensor(b, s, info) {
    const R = this.table.rules;
    if (s.kind === 'ramp') {
      const r = s.ramp, dot = b.vx * r.dir[0] + b.vy * r.dir[1];
      if (dot <= 0) return; // coming back out of the ramp area
      if (r.enabled === false) return;
      if (dot >= r.minSpeed) {
        b.ride = { ramp: r, s: 0, speed: Math.max(r.speed, dot * 0.9) };
        this.sfx.play('ramp'); r.flash = 1;
        R.rampEnter?.(this, r, b);
      } else {
        // not enough speed: roll back out of the ramp entrance
        b.x = b.px; b.y = b.py;
        b.vx -= 1.6 * dot * r.dir[0]; b.vy -= 1.6 * dot * r.dir[1];
        this.sfx.play('rampFail');
        R.rampFail?.(this, r, b);
      }
      return;
    }
    if (s.kind === 'hole') {
      if (info.enter && s.open && !this.tilted) {
        const handled = R.hole?.(this, s, b);
        if (!handled) this.holdBall(b, s, 0.8, { vx: 0, vy: 500 });
      }
      return;
    }
    if (s.kind === 'rollover' && info.enter) {
      s.flash = 1; this.sfx.play('rollover');
      R.rollover?.(this, s, b);
      return;
    }
    R.sensor?.(this, s, b, info);
  }

  holdBall(b, hole, secs, eject, onRelease) {
    const x = hole.holdX ?? (hole.x0 + hole.x1) / 2, y = hole.holdY ?? (hole.y0 + hole.y1) / 2;
    b.held = { hole, until: this.time + secs, x, y, eject, onRelease };
    b.vx = 0; b.vy = 0;
  }
  releaseBall(b) {
    const h = b.held; if (!h) return;
    b.held = null;
    const ej = typeof h.eject === 'function' ? h.eject() : h.eject;
    b.x = ej.x ?? h.x; b.y = ej.y ?? h.y; b.vx = ej.vx; b.vy = ej.vy; b.px = b.x; b.py = b.y;
    h.onRelease?.(b);
  }

  // ---- main update -----------------------------------------------------------
  update(dt) {
    if (this.paused) return;
    this.time += dt;
    const T = this.table, R = T.rules, inp = this.input, P = T.plunger;

    // flippers
    const play = this.state === 'play' && !this.tilted;
    for (const f of this.flippers) {
      const want = play && (f.side === 'L' ? inp.left : inp.right);
      if (want && !f.pressed) this.sfx.play('flip');
      else if (!want && f.pressed) this.sfx.play('flipDown');
      f.pressed = want;
    }

    // plunger (manual or auto)
    const pl = this.plunger;
    if (pl.auto > 0) {
      pl.auto -= dt; pl.pull = Math.min(0.92, pl.pull + dt * 2.6);
      if (pl.auto <= 0) this.firePlunger();
    } else if (this.state === 'play' && inp.plunger && this.ballInLane()) {
      pl.pull = Math.min(1, pl.pull + dt * 1.25);
      pl.holding = true;
    } else if (pl.holding && !inp.plunger) {
      pl.holding = false; this.firePlunger();
    } else if (!inp.plunger) pl.holding = false;
    const py = P.restY + pl.pull * P.maxPull;
    this.world.moveSegment(pl.seg, P.x0, py, P.x1, py);
    if (pl.firing > 0) pl.firing -= dt;

    // physics
    this.world.step(Math.min(dt, 1 / 30));

    // rides (wire ramps)
    for (const b of this.balls) {
      if (b.ride) {
        const r = b.ride.ramp; b.ride.s += b.ride.speed * dt;
        const p = pointAt(r.path, b.ride.s);
        b.x = p.x; b.y = p.y; b.roll += b.ride.speed * dt / b.r;
        b.z = Math.sin(Math.PI * clamp(b.ride.s / r.path.length, 0, 1));
        if (b.ride.s >= r.path.length) {
          b.ride = null; b.z = 0;
          const sp = r.exitSpeed;
          b.vx = p.dx * sp; b.vy = p.dy * sp; b.px = b.x; b.py = b.y;
          R.rampComplete?.(this, r, b);
        }
      } else if (b.held) {
        b.x = b.held.x; b.y = b.held.y;
        if (this.time >= b.held.until) this.releaseBall(b);
      }
    }

    // spinners
    for (const s of this.builder.kinds.spinner || []) {
      const d = (s.spin || 0) * dt;
      s.angle += d; s.acc += Math.abs(d);
      s.spin *= Math.exp(-0.8 * dt);
      const tick = Math.PI / 4;
      while (s.acc >= tick) { s.acc -= tick; if (Math.abs(s.spin) > 1.5) { this.sfx.play('spin'); R.spinnerTick?.(this, s); } }
    }

    // ball save arms when the ball leaves the shooter lane
    if (this.saveArmed && this.balls.some((b) => b.free && b.x < P.x0)) {
      this.saveArmed = false; this.ballSaveUntil = this.time + (R.ballSaveSecs ?? 10);
    }

    // drains + stuck balls
    for (const b of [...this.balls]) {
      if (!b.free) continue;
      if (b.y > T.drainY && b.x < P.x0) { this.drain(b); continue; }
      const sp = Math.hypot(b.vx, b.vy);
      const inLane = b.x > P.x0;
      if (sp < 10 && !inLane && !this.flippers.some((f) => f.pressed)) {
        b.still += dt;
        if (b.still > 4) { b.vx = (Math.random() - 0.5) * 500; b.vy = -500; b.still = 0; }
      } else b.still = 0;
    }

    // tilt meter decay
    if (!this.tilted) this.tilt = Math.max(0, this.tilt - 14 * dt);

    // timers
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.t <= this.time);
      this.timers = this.timers.filter((t) => t.t > this.time);
      due.forEach((t) => t.fn());
    }
    // messages
    if (this.msg && this.time >= this.msg.until) { this.msg = null; const n = this.msgQueue.shift(); if (n) this._showMsg(n); }

    // decay flashes
    for (const k of ['bumper', 'sling', 'target', 'rollover', 'block', 'ramp']) for (const o of this.builder.kinds[k] || []) if (o.flash > 0) o.flash = Math.max(0, o.flash - dt * 4);

    // fx
    for (const p of this.fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
    this.fx = this.fx.filter((p) => p.age < p.life);
    this.shakeAmt *= Math.exp(-9 * dt);
    if (this.flashT > 0) this.flashT -= dt;

    if (this.state === 'play') R.update?.(this, dt);
  }

  firePlunger() {
    const P = this.table.plunger, pl = this.plunger;
    const power = pl.pull; pl.pull = 0; pl.firing = 0.12;
    if (power < 0.04) return;
    const speed = P.minSpeed + (P.maxSpeed - P.minSpeed) * power;
    for (const b of this.balls) {
      if (b.free && b.x > P.x0 && b.y > P.restY - 60) {
        // the plunger face snaps back to rest carrying the ball with it
        b.y = Math.min(b.y, P.restY - b.r - 0.5); b.py = b.y;
        b.vy = -speed * (0.97 + Math.random() * 0.06); b.vx = 0;
      }
    }
    this.sfx.play('launch');
    this.table.rules.launch?.(this, power);
  }

  drain(b) {
    this.world.removeBall(b);
    const R = this.table.rules;
    if (this.state !== 'play') return;
    if (!this.tilted && this.time < this.ballSaveUntil) {
      this.sfx.play('save');
      this.message(['BALL SAVED'], 1.5, { prio: 3 });
      this.serveBall(true);
      return;
    }
    if (this.ballsInPlay > 0) {
      R.ballLost?.(this, b);
      if (this.ballsInPlay === 1) R.multiballEnd?.(this);
      return;
    }
    // last ball gone
    this.sfx.play('drain'); this.shake(6);
    R.multiballEnd?.(this);
    this.endBall();
  }

  endBall() {
    this.state = 'ballEnd';
    this.flippers.forEach((f) => (f.pressed = false));
    const bonus = this.tilted ? [] : (this.table.rules.bonus?.(this) || []);
    this.msg = null; this.msgQueue = [];
    let total = 0, delay = 0;
    if (this.tilted) { this.message(['TILT', 'NO BONUS'], 1.8, { prio: 9 }); delay = 1.9; }
    for (const item of bonus) {
      total += item.value;
      this.after(delay, () => this.message([item.label, item.value.toLocaleString('en-US')], 0.75, { prio: 8 }));
      delay += 0.8;
    }
    if (bonus.length) {
      const tot = total;
      this.after(delay, () => { this.score += tot; this.message(['TOTAL BONUS', tot.toLocaleString('en-US')], 1.2, { prio: 8 }); });
      delay += 1.3;
    }
    this.after(delay + 0.3, () => {
      if (this.ballNo >= (this.table.ballsPerGame || 3)) this.gameOver();
      else this.startBall();
    });
  }

  gameOver() {
    this.state = 'over';
    this.tilted = false; this.msg = null;
    if (this.score > this.highScore) { this.highScore = this.score; store.set('pb-hi-' + this.table.id, String(this.score)); this.newHigh = true; } else this.newHigh = false;
    this.sfx.play('gameover');
    this.onGameOver?.();
  }
}
