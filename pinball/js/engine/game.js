// Game engine: ball lifecycle, plunger, scoring, sensors, tilt, high score.
// A table definition (js/tables/*.js) supplies geometry, theme and rules.
import { PhysicsWorld } from './physics.js';
import { smoothPath, buildPath, samplePath } from './geometry.js';
import { storage } from './storage.js';

const SIM_DT = 1 / 240;
const SUBSTEPS = 3;

export class Game {
  constructor(table) {
    this.table = table;
    this.listeners = new Set();
    this.paused = false;
    this.state = 'attract'; // attract | playing | gameover
    this.time = 0;
    this._acc = 0;
    this._timers = [];
    this.highScore = Number(storage.get(`pinball.hs.${table.id}`) || 0);
    this._build();
    this.resetBall();
  }

  // Per-player values (Pass & Play): score, ball number and rules state.
  get player() { return this.players?.[this.current]; }
  get score() { return this.player ? this.player.score : 0; }
  set score(v) { if (this.player) this.player.score = v; }
  get ballNumber() { return this.player ? this.player.ball : 1; }
  get rules() { return this.player ? this.player.rules : null; }
  get playerCount() { return this.players ? this.players.length : 1; }

  // ---------- setup ----------
  _build() {
    const T = this.table, P = T.physics;
    const w = this.world = new PhysicsWorld(P);
    this.ballRadius = w.ballRadius;

    for (const wall of T.walls) w.addPolyline(wall.points, { r: wall.r ?? 4, e: wall.e ?? 0.45, kind: 'wall' });
    for (const g of T.gates || []) {
      const s = w.addSegment({ ax: g.a[0], ay: g.a[1], bx: g.b[0], by: g.b[1], r: 3, e: 0.3, kind: 'gate', oneWay: g.blockNormal });
      g._seg = s;
    }
    for (const p of T.posts || []) w.addCircle({ x: p.x, y: p.y, r: p.r, e: p.e ?? 0.7, kind: 'post' });

    this.bumpers = (T.bumpers || []).map(b => {
      const st = { def: b, flash: 0, cool: 0 };
      w.addCircle({ x: b.x, y: b.y, r: b.r, e: 0.5, kind: 'bumper', kick: b.kick ?? 900, owner: st });
      return st;
    });

    this.slings = (T.slingshots || []).map(s => {
      const st = { def: s, flash: 0 };
      const pts = s.points;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        const isKick = i === s.kickEdge;
        w.addSegment({ ax: a[0], ay: a[1], bx: b[0], by: b[1], r: isKick ? 5 : 4, e: isKick ? 0.6 : 0.4,
          kind: isKick ? 'sling' : 'wall', kick: isKick ? (s.kick ?? 780) : 0, owner: st });
      }
      return st;
    });

    this.dropBanks = (T.dropBanks || []).map(bank => {
      const st = { def: bank, targets: [], resetAt: 0 };
      for (const t of bank.targets) {
        const tg = { def: t, down: false, flash: 0 };
        tg.seg = w.addSegment({ ax: t.a[0], ay: t.a[1], bx: t.b[0], by: t.b[1], r: 5, e: 0.35, kind: 'drop', owner: { bank: st, target: tg } });
        st.targets.push(tg);
      }
      return st;
    });

    this.standups = (T.standups || []).map(t => {
      const st = { def: t, flash: 0 };
      w.addSegment({ ax: t.a[0], ay: t.a[1], bx: t.b[0], by: t.b[1], r: 5, e: 0.3, kind: 'standup', owner: st, oneWay: t.oneWay ?? null });
      return st;
    });

    this.flippers = {};
    for (const fd of T.flippers) this.flippers[fd.side] = w.addFlipper(fd);

    this.lanes = (T.lanes || []).map(l => ({ def: l, lit: false, inside: false }));
    this.saucers = (T.saucers || []).map(s => ({ def: s, inside: false, flash: 0 }));
    this.ramps = (T.ramps || []).map(r => {
      const pts = smoothPath(r.path, 10);
      return { def: r, path: buildPath(pts), points: pts, inside: false, flash: 0 };
    });
    this.orbits = (T.orbits || []).map(o => ({ def: o, inside: false }));
    this.kickbacks = (T.kickbacks || []).map(k => ({ def: k, inside: false, lit: true, flash: 0 }));
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data = {}) {
    for (const fn of this.listeners) fn(type, data, this);
    if (this.table.rules?.onEvent && this.rules) this.table.rules.onEvent(this, type, data, this.rules);
  }
  after(sec, fn) { this._timers.push({ at: this.time + sec, fn }); }

  // ---------- game flow ----------
  start(playerCount = 1) {
    this.state = 'playing';
    this.totalBalls = this.table.balls ?? 3;
    this._timers = [];
    this.players = Array.from({ length: Math.max(1, Math.min(4, playerCount)) }, (_, i) => ({
      id: i + 1, score: 0, ball: 1, rules: this.table.rules?.init ? this.table.rules.init(this) : {},
    }));
    this.current = 0;
    for (const b of this.dropBanks) this._resetBank(b);
    for (const l of this.lanes) l.lit = false;
    this.paused = false;
    this.newBall();
    this.emit('start');
  }

  resetBall() {
    const p = this.table.plunger.rest;
    this.ball = { x: p[0], y: p[1], vx: 0, vy: 0, mode: 'plunger', ramp: null, hold: null };
    this.plungerCharge = 0;
    this.plungerHeld = false;
    this.stuckTime = 0;
    if (this.multiplier === undefined) { this.multiplier = 1; this.totalBalls = this.table.balls ?? 3; this.tilt = 0; this.tilted = false; this.ballSave = 0; }
  }

  newBall() {
    this.resetBall();
    this.multiplier = 1;
    this.tilt = 0;
    this.tilted = false;
    this.ballSaveArmed = true;
    this.ballSave = 0;
    for (const k of this.kickbacks) k.lit = true; // a second chance on each side, every ball
    for (const f of Object.values(this.flippers)) f.enabled = true;
    this.emit('newBall', { ball: this.ballNumber, player: this.current + 1, players: this.playerCount });
  }

  addMultiplier(n = 1) {
    const max = this.table.maxMultiplier ?? 6;
    const before = this.multiplier;
    this.multiplier = Math.min(max, this.multiplier + n);
    if (this.multiplier !== before) this.emit('multiplier', { value: this.multiplier });
  }

  award(points, label) {
    if (this.state !== 'playing' || this.tilted) return;
    const pts = Math.round(points * this.multiplier);
    this.score += pts;
    this.emit('score', { points: pts, label });
  }

  message(text, opts = {}) { this.emit('message', { text, ...opts }); }

  // ---------- input ----------
  setFlipper(side, pressed) {
    const f = this.flippers[side];
    if (!f) return;
    if (this.state !== 'playing' || this.paused) { f.pressed = false; if (side === 'right') this.plungerHeld = false; return; }
    if (side === 'right' && this.ball.mode === 'plunger') this.setPlunger(pressed);
    if (f.pressed === pressed) return;
    f.pressed = pressed;
    if (pressed && f.enabled) this.emit('flipper', { side });
  }

  setPlunger(pressed) {
    if (this.state !== 'playing' || this.paused) { this.plungerHeld = false; return; }
    if (pressed) {
      if (this.ball.mode === 'plunger') this.plungerHeld = true;
    } else if (this.plungerHeld) {
      this.plungerHeld = false;
      if (this.ball.mode === 'plunger') this._launch();
    }
  }

  nudge(dirX) {
    if (this.state !== 'playing' || this.paused || this.tilted) return;
    const N = this.table.nudge || {};
    if (this.ball.mode === 'free') {
      this.ball.vx += dirX * (N.side ?? 160);
      this.ball.vy -= N.up ?? 200;
    }
    this.tilt += 1;
    this.emit('nudge', { dirX });
    const limit = N.tiltLimit ?? 3.2;
    if (this.tilt >= limit) this._doTilt();
    else if (this.tilt >= limit - 1.2) this.emit('tiltWarning', { level: this.tilt / limit });
  }

  _doTilt() {
    this.tilted = true;
    this.ballSave = 0;
    for (const f of Object.values(this.flippers)) { f.enabled = false; f.pressed = false; }
    this.emit('tilt');
  }

  _launch() {
    const P = this.table.plunger;
    const c = Math.max(0.08, this.plungerCharge);
    const speed = P.minSpeed + (P.maxSpeed - P.minSpeed) * c;
    this.lastLaunchPower = c;
    this.ball.mode = 'free';
    this.ball.y = P.rest[1]; // the pulled-back position is visual only
    this.ball.vx = 0;
    this.ball.vy = -speed;
    this.plungerCharge = 0;
    if (this.ballSaveArmed) { this.ballSave = this.table.ballSaveSeconds ?? 10; this.ballSaveArmed = false; }
    this.emit('launch', { power: c });
  }

  // ---------- simulation ----------
  update(frameDt) {
    if (this.paused) return;
    this._acc += Math.min(frameDt, 0.05);
    while (this._acc >= SIM_DT) {
      this._tick(SIM_DT);
      this._acc -= SIM_DT;
    }
  }

  _tick(dt) {
    this.time += dt;
    // timers
    if (this._timers.length) {
      const due = this._timers.filter(t => t.at <= this.time);
      if (due.length) {
        this._timers = this._timers.filter(t => t.at > this.time);
        for (const t of due) t.fn();
      }
    }
    const fade = (o) => { if (o.flash > 0) o.flash = Math.max(0, o.flash - dt); };
    this.bumpers.forEach(b => { fade(b); if (b.cool > 0) b.cool -= dt; });
    this.slings.forEach(fade); this.standups.forEach(fade); this.kickbacks.forEach(fade); this.saucers.forEach(fade); this.ramps.forEach(fade);
    for (const bank of this.dropBanks) bank.targets.forEach(fade);
    if (this.tilt > 0) this.tilt = Math.max(0, this.tilt - (this.table.nudge?.decay ?? 0.55) * dt);
    if (this.ballSave > 0 && this.ball.mode === 'free') this.ballSave = Math.max(0, this.ballSave - dt);

    const b = this.ball;
    if (b.mode === 'plunger') {
      if (this.plungerHeld) this.plungerCharge = Math.min(1, this.plungerCharge + dt / (this.table.plunger.chargeTime ?? 0.9));
      const p = this.table.plunger.rest;
      b.x = p[0]; b.y = p[1] + this.plungerCharge * (this.table.plunger.pull ?? 30);
      b.vx = b.vy = 0;
    }

    const h = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      this.world.updateFlippers(h);
      if (b.mode === 'free') {
        this.world.stepBall(b, h, this._onHit);
        this._sensors();
        if (b.mode !== 'free') break;
      }
    }

    if (b.mode === 'ramp') this._rampTravel(dt);
    else if (b.mode === 'held') {
      b.hold.t -= dt;
      if (b.hold.t <= 0 && b.hold.ramp) {
        // ramp with a stop (e.g. into a castle gate): ride back down the same path
        b.mode = 'ramp'; b.ramp = b.hold.ramp; b.ramp.back = true; b.hold = null;
      } else if (b.hold.t <= 0) {
        const ej = b.hold.saucer.def.eject;
        b.mode = 'free';
        b.vx = ej[0] + (Math.random() - 0.5) * 60;
        b.vy = ej[1];
        this.emit('saucerEject', { id: b.hold.saucer.def.id });
        b.hold = null;
      }
    } else if (b.mode === 'free') {
      this._checkPlungerReturn();
      this._checkStuck(dt);
      if (b.y > this.table.drainY) this._drain();
    }
  }

  _onHit = (kind, c, impact) => {
    if (this.state !== 'playing') return;
    switch (kind) {
      case 'bumper': {
        const st = c.owner;
        st.flash = 0.14;
        if (st.cool <= 0) { st.cool = 0.06; this.award(st.def.score ?? 100); this.emit('bumper', { id: st.def.id }); }
        break;
      }
      case 'sling':
        if (impact > 60) { c.owner.flash = 0.12; this.award(c.owner.def.score ?? 10); this.emit('sling', { id: c.owner.def.id }); }
        break;
      case 'drop': {
        const { bank, target } = c.owner;
        if (target.down) break;
        target.down = true; target.flash = 0.3;
        c.active = false;
        this.award(bank.def.score ?? 500);
        this.emit('dropTarget', { bank: bank.def.id, label: target.def.label });
        if (bank.targets.every(t => t.down)) {
          this.award(bank.def.bankScore ?? 5000, bank.def.name);
          this.emit('bankComplete', { bank: bank.def.id });
          this.after(1.2, () => this._tryResetBank(bank));
        }
        break;
      }
      case 'standup':
        if (impact > 80 && c.owner.flash <= 0) { c.owner.flash = 0.35; this.award(c.owner.def.score ?? 500); this.emit('standup', { id: c.owner.def.id }); }
        break;
      case 'flipper':
        break;
      case 'wall':
        if (impact > 500) this.emit('wallHit', { impact });
        break;
    }
  };

  _tryResetBank(bank) {
    const b = this.ball;
    const near = bank.targets.some(t => {
      const mx = (t.def.a[0] + t.def.b[0]) / 2, my = (t.def.a[1] + t.def.b[1]) / 2;
      return Math.hypot(b.x - mx, b.y - my) < 40;
    });
    if (near) { this.after(0.4, () => this._tryResetBank(bank)); return; }
    this._resetBank(bank);
    this.emit('bankReset', { bank: bank.def.id });
  }
  _resetBank(bank) { for (const t of bank.targets) { t.down = false; t.seg.active = true; } }

  _inside(shape, x, y) {
    if (shape.r !== undefined) { const dx = x - shape.x, dy = y - shape.y; return dx * dx + dy * dy < shape.r * shape.r; }
    return x >= shape.x1 && x <= shape.x2 && y >= shape.y1 && y <= shape.y2;
  }

  _sensors() {
    const b = this.ball;
    for (const l of this.lanes) {
      const ins = this._inside(l.def, b.x, b.y);
      if (ins && !l.inside) this._laneRollover(l);
      l.inside = ins;
    }
    for (const o of this.orbits) {
      const ins = this._inside(o.def, b.x, b.y);
      if (ins && !o.inside && b.vy < -200) { this.award(o.def.score ?? 1000, o.def.name); this.emit('orbit', { id: o.def.id, name: o.def.name }); }
      o.inside = ins;
    }
    for (const k of this.kickbacks) {
      const ins = this._inside(k.def, b.x, b.y);
      if (ins && !k.inside && b.vy > 0 && k.lit && !this.tilted) {
        k.lit = false; k.flash = 0.8;
        b.vx = k.def.kick[0]; b.vy = k.def.kick[1];
        this.emit('kickback', { id: k.def.id });
      }
      k.inside = ins;
    }
    for (const s of this.saucers) {
      const ins = this._inside(s.def, b.x, b.y);
      if (ins && !s.inside && Math.hypot(b.vx, b.vy) < (s.def.maxSpeed ?? 1500)) {
        s.inside = true; s.flash = 1;
        b.mode = 'held'; b.x = s.def.x; b.y = s.def.y; b.vx = b.vy = 0;
        b.hold = { saucer: s, t: s.def.hold ?? 1.2 };
        this.award(s.def.score ?? 2500, s.def.name);
        this.emit('saucer', { id: s.def.id, name: s.def.name });
        return;
      }
      s.inside = ins;
    }
    for (const r of this.ramps) {
      const ins = this._inside(r.def.entry, b.x, b.y);
      if (ins && !r.inside && b.vy < -50) {
        const sp = Math.hypot(b.vx, b.vy);
        if (sp >= (r.def.minSpeed ?? 800)) {
          r.inside = true;
          b.mode = 'ramp';
          b.ramp = { r, s: 0, speed: Math.max(650, Math.min(1150, sp * 0.75)) };
          this.emit('rampEnter', { id: r.def.id, name: r.def.name, silent: !!r.def.silent });
          return;
        }
        // A faster route sharing this mouth (listed first) defers to the next ramp.
        if (r.def.fallthrough) { r.inside = ins; continue; }
        // Not enough speed: rolls back down off the ramp lip.
        b.vy = Math.abs(b.vy) * 0.35; b.vx *= 0.5;
        this.emit('rampFail', { id: r.def.id });
      }
      r.inside = ins;
    }
  }

  _laneRollover(l) {
    l.lit = true;
    this.award(l.def.score ?? 300);
    this.emit('lane', { id: l.def.id, group: l.def.group });
    const group = this.lanes.filter(x => x.def.group === l.def.group);
    if (group.every(x => x.lit)) {
      this.emit('lanesComplete', { group: l.def.group });
      this.after(0.6, () => group.forEach(x => (x.lit = false)));
    }
  }

  /** Rotate lit state within a lane group (lane change on flipper press). */
  rotateLanes(group, dir = 1) {
    const g = this.lanes.filter(x => x.def.group === group);
    if (g.length < 2 || g.every(x => x.lit) || g.every(x => !x.lit)) return;
    const lit = g.map(x => x.lit);
    g.forEach((x, i) => (x.lit = lit[(i - dir + g.length) % g.length]));
  }

  _rampTravel(dt) {
    const b = this.ball, st = b.ramp, def = st.r.def;
    st.s += (st.back ? -1 : 1) * st.speed * dt;
    const p = samplePath(st.r.path, st.s);
    b.x = p.x; b.y = p.y;
    if (!st.back && def.hold && st.s >= st.r.path.length) {
      st.s = st.r.path.length;
      b.mode = 'held';
      b.hold = { t: def.hold, ramp: st };
      st.r.flash = 0.6;
      this.award(def.score ?? 5000, def.name);
      this.emit('ramp', { id: def.id, name: def.name, silent: !!def.silent });
      return;
    }
    if (st.back && st.s <= 0) {
      const ex = def.exitVelocity;
      b.mode = 'free'; b.vx = ex[0] + (Math.random() - 0.5) * 50; b.vy = ex[1];
      st.r.inside = false; b.ramp = null;
      return;
    }
    if (!st.back && st.s >= st.r.path.length) {
      const ex = typeof def.exitVelocity === 'function' ? def.exitVelocity(this) : def.exitVelocity;
      const at = typeof def.exitAt === 'function' ? def.exitAt(this) : def.exitAt;
      if (at) { b.x = at[0]; b.y = at[1]; }
      b.mode = 'free';
      b.vx = ex[0]; b.vy = ex[1];
      st.r.flash = 0.6;
      st.r.inside = false;
      b.ramp = null;
      this.award(st.r.def.score ?? 5000, st.r.def.name);
      this.emit('ramp', { id: st.r.def.id, name: st.r.def.name, silent: !!st.r.def.silent });
    }
  }

  _checkPlungerReturn() {
    const b = this.ball, z = this.table.plunger.zone;
    if (b.x > z.x1 && b.x < z.x2 && b.y > z.y1 && b.y < z.y2 && Math.hypot(b.vx, b.vy) < 60) {
      b.mode = 'plunger';
      this.plungerCharge = 0;
    }
  }

  _checkStuck(dt) {
    const b = this.ball;
    const a = this._stuckAnchor || (this._stuckAnchor = { x: b.x, y: b.y });
    if (Math.hypot(b.x - a.x, b.y - a.y) > 12) { a.x = b.x; a.y = b.y; this.stuckTime = 0; return; }
    this.stuckTime += dt;
    if (this.stuckTime > 3) {
      // A held flipper cradling the ball is not "stuck".
      const cradled = Object.values(this.flippers).some(f => f.pressed && Math.hypot(b.x - f.x, b.y - f.y) < f.length + 30);
      if (!cradled) { b.vx = (Math.random() - 0.5) * 300; b.vy = -500; this.emit('ballSearch'); }
      this.stuckTime = 0;
    }
  }

  _drain() {
    const b = this.ball;
    b.mode = 'gone';
    if (this.ballSave > 0 && !this.tilted) {
      this.ballSave = 0;
      this.emit('ballSaved');
      this.after(0.9, () => { this.resetBall(); this.ballSaveArmed = false; });
      return;
    }
    this.emit('drain', { ball: this.ballNumber });
    for (const f of Object.values(this.flippers)) f.pressed = false;
    this.after(1.6, () => {
      this.player.ball++;
      const n = this.players.length;
      for (let k = 1; k <= n; k++) {
        const i = (this.current + k) % n;
        if (this.players[i].ball <= this.totalBalls) { this.current = i; this.newBall(); return; }
      }
      this._gameOver();
    });
  }

  _gameOver() {
    this.state = 'gameover';
    const best = Math.max(...this.players.map(p => p.score));
    const isNew = best > this.highScore;
    if (isNew) { this.highScore = best; storage.set(`pinball.hs.${this.table.id}`, String(best)); }
    this.emit('gameOver', { score: best, scores: this.players.map(p => p.score), highScore: this.highScore, isNew });
  }
}
