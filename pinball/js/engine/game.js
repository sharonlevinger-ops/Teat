// Game engine: ball lifecycle, plunger, scoring, sensors, tilt, high score.
// A table definition (js/tables/*.js) supplies geometry, theme and rules.
import { PhysicsWorld } from './physics.js';
import { smoothPath, buildPath, samplePath } from './geometry.js';
import { storage } from './storage.js';

const SIM_DT = 1 / 240;
const SUBSTEPS = 3;

/** Seconds between two animation-frame timestamps (ms), as the game loop feeds Game.update:
 *  clamped to [0, 0.05] (a stalled or hidden tab doesn't fast-forward), 0 for a timestamp that
 *  goes backwards or isn't a number. */
export function frameDelta(now, last) {
  const dt = (now - last) / 1000;
  return dt > 0 ? Math.min(0.05, dt) : 0;
}

export class Game {
  /**
   * @param table  table definition (js/tables/*.js)
   * @param opts   { rng?: () => number in [0,1), storage?: {get,set} }: inject for deterministic tests
   *               without touching the player's saved data.
   */
  constructor(table, opts = {}) {
    this.table = table;
    this.rng = opts.rng ?? Math.random;
    this.store = opts.storage ?? storage;
    this.listeners = new Set();
    this.paused = false;
    this.state = 'attract'; // attract | playing | gameover
    this.time = 0;
    this._acc = 0;
    this._timers = [];
    this._gen = 0;     // bumped when a game starts / ends: timers of an older game never fire
    this._ballSeq = 0;
    this.balls = [];
    this.mode = 'casual'; // casual | tournament (shorter ball save, kickbacks re-lit by the lanes, own high scores)
    this.highScore = this._readHighScore();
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
  get tournament() { return this.mode === 'tournament'; }
  get hsKey() { return `pinball.hs.${this.table.id}${this.tournament ? '.t' : ''}`; }
  /** Ball save after the launch: the table's, or the shorter tournament one. */
  get ballSaveSeconds() { return this.tournament ? (this.table.tournament?.ballSave ?? 8) : (this.table.ballSaveSeconds ?? 10); }

  /** Saved high score. A table with safeStorage reads a missing / corrupted value ("abc", "1e999") as 0. */
  _readHighScore() {
    const v = Number(this.store.get(this.hsKey) || 0);
    if (!this.table.safeStorage) return v;
    return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }

  // Balls (multiball): this.ball is the first one, for code that only needs one.
  get ball() { return this.balls[0]; }
  get plungerBall() { return this.balls.find(b => b.mode === 'plunger'); }
  get ballsInPlay() { return this.balls.filter(b => b.mode !== 'gone').length; }
  _makeBall(x, y, mode = 'free') {
    return { id: ++this._ballSeq, x, y, z: 0, rampSpeed: 0, vx: 0, vy: 0, mode, ramp: null, hold: null, ins: new Set(), stuckT: 0, anchor: null, auto: 0 };
  }

  // ---------- setup ----------
  _build() {
    const T = this.table, P = T.physics;
    const w = this.world = new PhysicsWorld({ ...P, rng: this.rng });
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
      const st = { def: s, flash: 0, cool: 0 };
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
      const pts = smoothPath(r.path, 10), path = buildPath(pts);
      // optional stops along the ride: { at: [x, y], t: seconds, event } -> distance along the path
      const stops = (r.stops || []).map(st => {
        let best = Infinity, at = 0;
        for (let d = 0; d <= path.length; d += 2) { const q = samplePath(path, d), dd = (q.x - st.at[0]) ** 2 + (q.y - st.at[1]) ** 2; if (dd < best) { best = dd; at = d; } }
        return { ...st, s: at };
      });
      // optional entry cone: only shots heading up the ramp's mouth (within entryCone degrees of it) go in
      let dir = null;
      if (r.entryCone) {
        const a = samplePath(path, 0), c = samplePath(path, Math.min(40, path.length));
        const d = r.entryDir ? [Math.cos(r.entryDir * Math.PI / 180), Math.sin(r.entryDir * Math.PI / 180)] : [c.x - a.x, c.y - a.y];
        const n = Math.hypot(d[0], d[1]) || 1; dir = [d[0] / n, d[1] / n];
      }
      return { def: r, path, points: pts, stops, inside: false, flash: 0, dir, cone: r.entryCone ? Math.cos(r.entryCone * Math.PI / 180) : -2 };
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

  /** Stop everything: pending timers, listeners, held inputs. The instance can't be used afterwards. */
  destroy() {
    this._timers = []; this._gen++;
    this.listeners.clear();
    this.paused = true;
    this.plungerHeld = false;
    for (const f of Object.values(this.flippers || {})) f.pressed = false;
    this.state = 'destroyed';
  }

  // ---------- game flow ----------
  start(playerCount = 1, { mode } = {}) {
    if (mode) this.mode = mode === 'tournament' ? 'tournament' : 'casual';
    this.highScore = this._readHighScore();
    this.state = 'playing';
    this.totalBalls = this.table.balls ?? 3;
    this._timers = []; this._gen++;
    this.players = Array.from({ length: Math.max(1, Math.min(4, playerCount)) }, (_, i) => ({
      id: i + 1, score: 0, ball: 1, extraBalls: 0, kicks: null, rules: this.table.rules?.init ? this.table.rules.init(this) : {},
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
    this.balls = [this._makeBall(p[0], p[1], 'plunger')];
    this.plungerCharge = 0;
    this.plungerHeld = false;
    if (this.multiplier === undefined) { this.multiplier = 1; this.totalBalls = this.table.balls ?? 3; this.tilt = 0; this.tilted = false; this.ballSave = 0; }
  }

  newBall() {
    this.resetBall();
    this.ballSerial = (this.ballSerial || 0) + 1; // identifies this ball (rules drop delayed messages of an ended one)
    this.ballOver = false;
    this.multiplier = 1;
    this.tilt = 0;
    this.tilted = false;
    this.ballSaveArmed = true;
    this.ballSave = 0;
    // casual: a second chance on each side, every ball. Tournament: each player's kickbacks stay used
    // until the top lanes are completed (remembered per player across turns)
    const kicks = this.tournament ? this.player?.kicks : null;
    this.kickbacks.forEach((k, i) => (k.lit = kicks ? kicks[i] : true));
    this._saveKicks();
    for (const f of Object.values(this.flippers)) f.enabled = true;
    this.emit('newBall', { ball: this.ballNumber, player: this.current + 1, players: this.playerCount });
  }

  addMultiplier(n = 1) {
    const max = this.table.maxMultiplier ?? 6;
    const before = this.multiplier;
    this.multiplier = Math.min(max, this.multiplier + n);
    if (this.multiplier !== before) this.emit('multiplier', { value: this.multiplier });
  }

  /** Put another ball in play at (x, y) with velocity (vx, vy) — multiball. */
  addBall(x, y, vx = 0, vy = 0) {
    const b = this._makeBall(x, y, 'free');
    b.vx = vx; b.vy = vy;
    this.balls.push(b);
    this.emit('ballAdded', { count: this.ballsInPlay });
    return b;
  }

  /** Serve a new ball to the plunger; auto = seconds until it launches by itself. */
  serveBall(auto = 0) {
    if (this.state !== 'playing') return;
    if (this.plungerBall) { this.after(0.8, () => this.serveBall(auto)); return; }
    const p = this.table.plunger.rest;
    const b = this._makeBall(p[0], p[1], 'plunger');
    b.auto = auto;
    this.balls.push(b);
    this.plungerCharge = 0;
    this.plungerHeld = false; // a press held from before can't charge (or launch) the new ball
  }

  /** Take a ball off the table (e.g. locked in the castle). Serves a new one if none are left. */
  lockBall(b) {
    b.mode = 'gone';
    this.balls = this.balls.filter(x => x !== b && x.mode !== 'gone');
    if (!this.balls.length) this.serveBall(1.2); // nothing left in play: a new ball, auto-launched
  }

  /**
   * Send a ball along a ride-only ramp (one without an entry), e.g. from the castle gate into the well.
   * A ball waiting in a stop/hold carries on after `delay` seconds. The ramp's 'ramp' event fires at the end.
   */
  rideRamp(b, id, { delay = 0, speed = 420 } = {}) {
    const r = this.ramps.find(x => x.def.id === id);
    if (!r || !b || b.mode === 'gone') return false;
    if (delay > 0) { b.mode = 'held'; b.ramp = null; b.rampSpeed = 0; b.hold = { t: delay, next: { r, v0: speed } }; return true; }
    this._startRide(b, r, speed);
    return true;
  }
  _startRide(b, r, v0) {
    const q0 = samplePath(r.path, 0);
    b.mode = 'ramp'; b.hold = null;
    b.ramp = { r, s: 0, s0: 0, off: [b.x - q0.x, b.y - q0.y], v0, speed: v0 };
    if (Math.hypot(b.ramp.off[0], b.ramp.off[1]) < 1) b.ramp.off = null;
  }

  awardExtraBall() {
    if (!this.player) return;
    this.player.extraBalls++;
    this.emit('extraBall', {});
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
    if (this.state !== 'playing' || this.paused) { f.pressed = false; if (side === 'right') this._dropPlunger(); return; }
    // The right flipper doubles as the plunger only while nothing else is in play: in multiball
    // (or after a save with balls still up) it must stay a flipper. A charge already held still releases.
    if (side === 'right' && this.plungerBall && !this.plungerBall.auto) {
      const busy = this.balls.some((x) => x !== this.plungerBall && (x.mode === 'free' || x.mode === 'ramp' || x.mode === 'held'));
      if (pressed ? !busy : this.plungerHeld) this.setPlunger(pressed);
    }
    if (f.pressed === pressed) return;
    f.pressed = pressed;
    if (pressed && f.enabled) this.emit('flipper', { side });
  }

  /** Let go of the plunger without launching (pause / not playing): the spring returns to rest. */
  _dropPlunger() {
    this.plungerHeld = false;
    if (!(this.plungerBall?.auto > 0)) this.plungerCharge = 0;
  }

  setPlunger(pressed) {
    if (this.state !== 'playing' || this.paused) { this._dropPlunger(); return; }
    const pb = this.plungerBall;
    if (pb?.auto > 0) { this.plungerHeld = false; return; } // auto-plunge owns this ball
    if (pressed) {
      if (pb) this.plungerHeld = true;
    } else if (this.plungerHeld) {
      this.plungerHeld = false;
      if (pb) this._launch();
    }
  }

  nudge(dirX) {
    if (this.state !== 'playing' || this.paused || this.tilted) return;
    const N = this.table.nudge || {};
    for (const b of this.balls) if (b.mode === 'free') {
      b.vx += dirX * (N.side ?? 160);
      b.vy -= N.up ?? 200;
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
    const P = this.table.plunger, b = this.plungerBall;
    if (!b) return;
    const c = Math.max(0.08, this.plungerCharge);
    const speed = P.minSpeed + (P.maxSpeed - P.minSpeed) * c;
    this.lastLaunchPower = c;
    b.mode = 'free';
    b.y = P.rest[1]; // the pulled-back position is visual only
    b.vx = 0;
    b.vy = -speed;
    b.auto = 0;
    this.plungerCharge = 0;
    if (this.ballSaveArmed) { this.ballSave = this.ballSaveSeconds; this.ballSaveArmed = false; }
    this.emit('launch', { power: c });
  }

  // ---------- simulation ----------
  update(frameDt) {
    if (this.paused || !(frameDt > 0) || !Number.isFinite(frameDt)) return; // negative / NaN / Infinity / zero frame: nothing to simulate
    this._acc += Math.min(frameDt, 0.05);
    while (this._acc >= SIM_DT) {
      this._tick(SIM_DT);
      this._acc -= SIM_DT;
    }
  }

  /** Where to draw a ball this frame: between its last two simulated positions, by how far the
   *  clock has run into the next tick (smooth on 120 Hz screens and uneven frames). Teleports aren't blended. */
  drawPos(b) {
    if (b.px === undefined || this.paused) return b;
    const a = Math.min(1, this._acc / SIM_DT), dx = b.x - b.px, dy = b.y - b.py;
    if (dx * dx + dy * dy > 1600) return b; // > 40 px in one tick: a jump (lock, serve, kick), draw where it is
    return { x: b.px + dx * a, y: b.py + dy * a };
  }

  _tick(dt) {
    this.time += dt;
    for (const b of this.balls) { b.px = b.x; b.py = b.y; }
    // timers
    if (this._timers.length) {
      const due = this._timers.filter(t => t.at <= this.time);
      if (due.length) {
        this._timers = this._timers.filter(t => t.at > this.time);
        const gen = this._gen;
        for (const t of due) { if (this._gen !== gen) break; t.fn(); } // a timer ended / restarted the game
      }
    }
    const fade = (o) => { if (o.flash > 0) o.flash = Math.max(0, o.flash - dt); };
    this.bumpers.forEach(b => { fade(b); if (b.cool > 0) b.cool -= dt; });
    this.slings.forEach(s => { fade(s); if (s.cool > 0) s.cool -= dt; }); this.standups.forEach(fade); this.kickbacks.forEach(fade); this.saucers.forEach(fade); this.ramps.forEach(fade);
    for (const bank of this.dropBanks) bank.targets.forEach(fade);
    if (this.tilt > 0) this.tilt = Math.max(0, this.tilt - (this.table.nudge?.decay ?? 0.55) * dt);
    if (this.ballSave > 0 && this.balls.some(b => b.mode === 'free')) this.ballSave = Math.max(0, this.ballSave - dt);

    const pb = this.plungerBall;
    if (pb) {
      if (pb.auto > 0) {
        // auto-plunge (served after a lock / during multiball)
        pb.auto -= dt;
        this.plungerCharge = Math.min(0.85, this.plungerCharge + dt * 2);
        this.plungerHeld = false;
        if (pb.auto <= 0) this._launch();
      } else if (this.plungerHeld) this.plungerCharge = Math.min(1, this.plungerCharge + dt / (this.table.plunger.chargeTime ?? 0.9));
      if (pb.mode === 'plunger') {
        const p = this.table.plunger.rest;
        pb.x = p[0]; pb.y = p[1] + this.plungerCharge * (this.table.plunger.pull ?? 30);
        pb.vx = pb.vy = 0;
      }
    }

    const h = dt / SUBSTEPS;
    for (let i = 0; i < SUBSTEPS; i++) {
      this.world.updateFlippers(h);
      for (const b of this.balls) {
        if (b.mode !== 'free') continue;
        this.world.stepBall(b, h, this._onHit);
        this._sensors(b);
      }
      if (this.balls.length > 1) this._ballContacts();
    }

    for (const b of [...this.balls]) {
      if (b.mode === 'ramp') this._rampTravel(b, dt);
      else if (b.mode === 'held') {
        b.hold.t -= dt;
        if (b.hold.t <= 0 && b.hold.next) {
          // sent on another ride while it waited (e.g. from the castle gate down into the well)
          const next = b.hold.next; b.hold = null; this._startRide(b, next.r, next.v0);
        } else if (b.hold.t <= 0 && b.hold.ramp) {
          // ramp with a stop (e.g. into a castle gate): ride back down the same path
          b.mode = 'ramp'; b.ramp = b.hold.ramp; b.ramp.back = true; b.hold = null;
        } else if (b.hold.t <= 0) {
          const ej = b.hold.saucer.def.eject;
          b.mode = 'free';
          b.vx = ej[0] + (this.rng() - 0.5) * 60;
          b.vy = ej[1];
          this.emit('saucerEject', { id: b.hold.saucer.def.id });
          b.hold = null;
        }
      } else if (b.mode === 'free') {
        this._checkPlungerReturn(b);
        this._checkStuck(b, dt);
        if (b.y > this.table.drainY) this._drain(b);
      }
    }
  }

  // Equal-mass ball-to-ball collisions during multiball.
  _ballContacts() {
    const R2 = this.ballRadius * 2;
    const fb = this.balls.filter(b => b.mode === 'free');
    for (let i = 0; i < fb.length; i++) for (let j = i + 1; j < fb.length; j++) {
      const a = fb[i], c = fb[j];
      const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
      if (d >= R2 || d < 1e-6) continue;
      const nx = dx / d, ny = dy / d, push = (R2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push; c.x += nx * push; c.y += ny * push;
      const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
      if (rel >= 0) continue;
      const j2 = -(1 + 0.9) * rel / 2;
      a.vx -= j2 * nx; a.vy -= j2 * ny; c.vx += j2 * nx; c.vy += j2 * ny;
    }
  }

  _onHit = (kind, c, impact) => {
    if (this.state !== 'playing') return;
    switch (kind) {
      case 'bumper': {
        const st = c.owner;
        st.flash = 0.14;
        if (st.cool <= 0) { st.cool = 0.06; this.award(st.def.score ?? 100); this.emit('bumper', { id: st.def.id, impact }); }
        break;
      }
      case 'sling':
        // a sling with a cooldown fires once per hit even if the ball touches its corner again a few ms later
        if (impact > 60 && !(c.owner.def.cooldown && c.owner.cool > 0)) {
          if (c.owner.def.cooldown) c.owner.cool = c.owner.def.cooldown;
          c.owner.flash = 0.12; this.award(c.owner.def.score ?? 10); this.emit('sling', { id: c.owner.def.id, impact });
        }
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
    const near = bank.targets.some(t => {
      const mx = (t.def.a[0] + t.def.b[0]) / 2, my = (t.def.a[1] + t.def.b[1]) / 2;
      return this.balls.some(b => Math.hypot(b.x - mx, b.y - my) < 40);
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

  // Each ball remembers which sensors it is inside, so two balls never share one.
  _enter(b, o, ins) {
    const was = b.ins.has(o);
    if (ins) b.ins.add(o); else b.ins.delete(o);
    return ins && !was;
  }

  _sensors(b) {
    for (const l of this.lanes) {
      if (this._enter(b, l, this._inside(l.def, b.x, b.y))) this._laneRollover(l);
    }
    for (const o of this.orbits) {
      if (this._enter(b, o, this._inside(o.def, b.x, b.y)) && b.vy < -200) { this.award(o.def.score ?? 1000, o.def.name); this.emit('orbit', { id: o.def.id, name: o.def.name }); }
    }
    for (const k of this.kickbacks) {
      if (this._enter(b, k, this._inside(k.def, b.x, b.y)) && b.vy > 0 && k.lit && !this.tilted) {
        k.lit = false; k.flash = 0.8; this._saveKicks();
        b.vx = k.def.kick[0]; b.vy = k.def.kick[1];
        this.emit('kickback', { id: k.def.id });
      }
    }
    for (const s of this.saucers) {
      if (this._enter(b, s, this._inside(s.def, b.x, b.y)) && Math.hypot(b.vx, b.vy) < (s.def.maxSpeed ?? 1500)) {
        s.flash = 1;
        b.mode = 'held'; b.x = s.def.x; b.y = s.def.y; b.vx = b.vy = 0;
        b.hold = { saucer: s, t: s.def.hold ?? 1.2 };
        this.award(s.def.score ?? 2500, s.def.name);
        this.emit('saucer', { id: s.def.id, name: s.def.name, ball: b });
        return;
      }
    }
    for (const r of this.ramps) {
      if (!r.def.entry) continue; // ride-only route (rideRamp), not a shot
      const ins = this._inside(r.def.entry, b.x, b.y);
      if (ins && !b.ins.has(r) && b.vy < -50) {
        const sp = Math.hypot(b.vx, b.vy);
        // Coming in across the mouth instead of up it: glances off the side of the ramp.
        if (r.dir && (b.vx * r.dir[0] + b.vy * r.dir[1]) < r.cone * sp) {
          const nx = -r.dir[1], ny = r.dir[0], vn = b.vx * nx + b.vy * ny;
          b.vx -= 1.5 * vn * nx; b.vy -= 1.5 * vn * ny;                 // side rail, restitution 0.5
          b.ins.add(r);
          this.emit('rampFail', { id: r.def.id, side: true });
          continue;
        }
        if (sp >= (r.def.minSpeed ?? 800)) {
          b.ins.add(r);
          b.mode = 'ramp';
          const v0 = Math.max(300, Math.min(r.def.maxEntrySpeed ?? 1250, sp * 0.8)); // follows the shot; a short steep climb caps it
          // pick up the ball where it actually is: nearest point of the first part of the path,
          // then ease the remaining offset away over the first 70 px (no jump onto the rail)
          let s0 = 0, best = Infinity;
          for (let d = 0; d <= r.path.length * 0.3; d += 3) {
            const q = samplePath(r.path, d), dd = (q.x - b.x) ** 2 + (q.y - b.y) ** 2;
            if (dd < best) { best = dd; s0 = d; }
          }
          const q0 = samplePath(r.path, s0);
          b.ramp = { r, s: s0, s0, off: [b.x - q0.x, b.y - q0.y], v0, speed: v0 };
          // a ramp that glides into its exit point decides it now, so the ride can blend into it
          if (r.def.blend && r.def.exitAt) b.ramp.target = typeof r.def.exitAt === 'function' ? r.def.exitAt(this) : r.def.exitAt;
          this.emit('rampEnter', { id: r.def.id, name: r.def.name, silent: !!r.def.silent });
          return;
        }
        // A faster route sharing this mouth (listed first) defers to the next ramp.
        if (r.def.fallthrough) { b.ins.add(r); continue; }
        // A little short of the speed it needs: climbs part of the way up, then rolls back down the ramp.
        const min = r.def.minSpeed ?? 800, from = r.def.rollbackFrom ?? min * 0.7;
        if (!r.def.silent && !r.def.hold && sp >= from && r.path.length > 80) {
          b.ins.add(r);
          b.mode = 'ramp';
          const v0 = Math.max(300, sp * 0.8);
          const reach = 0.2 + 0.4 * (sp - from) / Math.max(1, min - from);       // fraction of the climb it makes
          const firstStop = r.stops.length ? Math.min(...r.stops.map((x) => x.s)) - 10 : Infinity;
          b.ramp = { r, s: 0, s0: 0, off: null, v0, speed: v0, failAt: Math.max(75, Math.min(firstStop, r.path.length * reach * 0.6)) };
          const q0 = samplePath(r.path, 0); b.ramp.off = [b.x - q0.x, b.y - q0.y];
          this.emit('rampEnter', { id: r.def.id, name: r.def.name, silent: !!r.def.silent, short: true });
          return;
        }
        // Far too slow: bounces off the ramp lip.
        b.vy = Math.abs(b.vy) * 0.35; b.vx *= 0.5;
        this.emit('rampFail', { id: r.def.id });
      }
      if (ins) b.ins.add(r); else b.ins.delete(r);
    }
  }

  _laneRollover(l) {
    l.lit = true;
    this.award(l.def.score ?? 300);
    this.emit('lane', { id: l.def.id, group: l.def.group });
    const group = this.lanes.filter(x => x.def.group === l.def.group);
    if (group.every(x => x.lit)) {
      this.emit('lanesComplete', { group: l.def.group });
      if (this.tournament && this.kickbacks.some(k => !k.lit)) {
        this.kickbacks.forEach(k => (k.lit = true)); this._saveKicks();
        this.emit('kickbackLit');
      }
      this.after(0.6, () => group.forEach(x => (x.lit = false)));
    }
  }

  _saveKicks() { if (this.player) this.player.kicks = this.kickbacks.map(k => k.lit); }

  /** Rotate lit state within a lane group (lane change on flipper press). */
  rotateLanes(group, dir = 1) {
    const g = this.lanes.filter(x => x.def.group === group);
    if (g.length < 2 || g.every(x => x.lit) || g.every(x => !x.lit)) return;
    const lit = g.map(x => x.lit);
    g.forEach((x, i) => (x.lit = lit[(i - dir + g.length) % g.length]));
  }

  /** Height of a ramp (0 = playfield, 1 = top) at fraction u of its length. */
  _rampHeight(def, u) {
    const ss = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    if (def.hold || def.profile === 'climb') return ss(u / 0.85);       // climbs all the way to a stop
    if (def.profile === 'sink') return (def.startZ ?? 0.6) * (1 - u) - (def.sinkZ ?? 1.6) * Math.max(0, (u - 0.8) / 0.2) ** 2; // rolls down, drops into a hole
    if (def.profile === 'tunnel') return ss(u / 0.25) * Math.min(1, 0.35 + ss((1 - u) / 0.6) * 0.65); // up, then gently down
    if (def.profile === 'down') return (def.startZ ?? 1) * ss((1 - u) / (def.fall ?? 0.3));          // starts up high (a diverter), rides, comes down
    const up = def.rise ?? 0.3, down = def.fall ?? 0.3;                  // arch: up, across, down
    return Math.min(ss(u / up), ss((1 - u) / down));
  }

  _rampTravel(b, dt) {
    const st = b.ramp, def = st.r.def, L = st.r.path.length;
    if (st.pause > 0) {                                    // waiting at a stop
      st.pause -= dt; b.rampSpeed = 0;
      if (st.pause <= 0) { if (st.reverseNext) { st.back = true; st.backT = 0; st.reverseNext = false; } else st.resumeT = 0; }
      return;
    }
    if (!st.back && st.failAt !== undefined && st.s >= st.failAt) {
      // a short shot: it stops climbing and rolls back down the way it came
      st.back = true; st.backT = 0; st.rolledBack = true; st.v0 = Math.max(380, st.speed ?? st.v0);
      this.emit('rampFail', { id: def.id, rolledBack: true });
    }
    if (!st.back) for (const stop of st.r.stops) {
      if (st.s < stop.s || st.stopped?.has(stop)) continue;
      (st.stopped ||= new Set()).add(stop);
      if (stop.when && !stop.when(this)) continue;          // conditional stop (e.g. only while a door is shut)
      st.reverseNext = !!stop.reverse;                      // blocked: roll back down the way it came
      st.s = stop.s; st.pause = stop.t ?? 0.4; b.rampSpeed = 0;
      this.emit('rampStop', { id: def.id, event: stop.event, ball: b });
      return;
    }
    const E = this.table.physics.rampEnergy;
    if (E && !st.back && !def.hold) {
      // real rolling: the ball keeps its speed from one rail to the next and the speed follows the
      // track: it slows climbing (up the table or up the ramp), speeds up coming down, loses a little
      // to rolling friction on the way
      if (st.resumeT !== undefined) { st.speed = Math.max(st.speed || 0, def.kickOut ?? E.min); st.resumeT = undefined; } // pushed out after a stop
      const v = st.speed ?? st.v0, y0 = samplePath(st.r.path, st.s).y, z0 = this._rampHeight(def, st.s / L) * (def.height ?? 1);
      st.s += v * dt;
      const q = samplePath(st.r.path, st.s), z1 = this._rampHeight(def, Math.min(1, st.s / L)) * (def.height ?? 1);
      const v2 = v * v + 2 * this.table.physics.gravity * (q.y - y0) - 2 * E.lift * (z1 - z0) - 2 * (def.friction ?? E.friction) * v * dt;
      st.speed = Math.min(def.maxSpeed ?? E.max, Math.sqrt(Math.max(v2, E.min * E.min)));
      b.z = z1;
    } else {
      // energy: slower near the top of the climb, faster on the way down
      const h = this._rampHeight(def, st.s / L);
      const vt = Math.max(380, st.v0 * (def.topSpeed ?? 0.5));
      st.speed = Math.sqrt(vt * vt + (st.v0 * st.v0 - vt * vt) * (1 - h));
      if (st.back) { st.backT = (st.backT || 0) + dt; st.speed *= Math.min(1, 0.25 + st.backT / 0.35); } // rolls out of a stop
      else if (st.resumeT !== undefined) { st.resumeT += dt; st.speed *= Math.min(1, 0.3 + st.resumeT / 0.4); } // pushed out after a stop
      else if (def.hold) st.speed *= Math.min(1, 0.3 + (L - st.s) / 45);                                // eases into the stop
      b.z = h * (def.height ?? 1);
      st.s += (st.back ? -1 : 1) * st.speed * dt;
    }
    b.rampSpeed = st.speed;
    const p = samplePath(st.r.path, st.s);
    b.x = p.x; b.y = p.y;
    if (st.off && !st.back) {
      const k = Math.max(0, 1 - (st.s - st.s0) / 70), e = k * k * (3 - 2 * k);
      b.x += st.off[0] * e; b.y += st.off[1] * e;
      if (k <= 0) st.off = null;
    }
    if (st.target && !st.back) {
      // ease from the rail into the chosen exit point over the last `blend` px
      const left = L - st.s, k = Math.max(0, Math.min(1, 1 - left / def.blend));
      const e = k * k * (3 - 2 * k);
      b.x += (st.target[0] - b.x) * e; b.y += (st.target[1] - b.y) * e;
    }
    // hidden while it passes behind painted art (castle, dragon's head)
    b.hidden = !!def.hide && def.hide.some(([x1, y1, x2, y2]) => b.x > x1 && b.x < x2 && b.y > y1 && b.y < y2);
    // passing under something raised (a wireform, a building): drawn beneath the table's overlay art
    b.under = !!def.under && def.under.some(([x1, y1, x2, y2]) => b.x > x1 && b.x < x2 && b.y > y1 && b.y < y2);
    if (!st.back && def.hold && st.s >= st.r.path.length) {
      st.s = st.r.path.length;
      b.mode = 'held';
      b.rampSpeed = 0;
      b.hold = { t: def.hold, ramp: st };
      st.r.flash = 0.6;
      this.award(def.score ?? 5000, def.name);
      this.emit('ramp', { id: def.id, name: def.name, silent: !!def.silent, ball: b });
      return;
    }
    if (st.back && st.s <= 0) {
      let ex = def.exitVelocity;
      if (st.rolledBack || typeof ex === 'function' || !ex) {
        // rolled back out of the mouth: leaves along the start of the ramp, the way it came
        const a = samplePath(st.r.path, 12), z = samplePath(st.r.path, 0), d = Math.hypot(z.x - a.x, z.y - a.y) || 1;
        const v = Math.min(600, Math.max(200, st.speed || 300));
        ex = [(z.x - a.x) / d * v, (z.y - a.y) / d * v];
      }
      b.mode = 'free'; b.vx = ex[0] + (this.rng() - 0.5) * 50; b.vy = ex[1];
      b.ins.delete(st.r); b.ramp = null; b.z = 0; b.rampSpeed = 0; b.hidden = false; b.under = false;
      return;
    }
    if (!st.back && st.s >= st.r.path.length) {
      let ex = typeof def.exitVelocity === 'function' ? def.exitVelocity(this) : def.exitVelocity;
      if (def.exitCarry !== undefined) {
        // leaves the rail the way it was rolling, keeping part of its speed
        const a = samplePath(st.r.path, L - 12), z = samplePath(st.r.path, L), d = Math.hypot(z.x - a.x, z.y - a.y) || 1;
        const v = Math.min(def.exitMax ?? Infinity, st.speed * def.exitCarry);
        ex = [(z.x - a.x) / d * v, (z.y - a.y) / d * v];
      }
      const at = st.target || (typeof def.exitAt === 'function' ? def.exitAt(this) : def.exitAt);
      if (at) { b.x = at[0]; b.y = at[1]; }
      b.mode = 'free';
      b.vx = ex[0]; b.vy = ex[1];
      b.z = 0; b.rampSpeed = 0; b.hidden = false; b.under = false;
      st.r.flash = 0.6;
      b.ins.delete(st.r);
      b.ramp = null;
      this.award(def.score ?? 5000, def.name);
      this.emit('ramp', { id: def.id, name: def.name, silent: !!def.silent, ball: b });
    }
  }

  _checkPlungerReturn(b) {
    const z = this.table.plunger.zone;
    if (b.x > z.x1 && b.x < z.x2 && b.y > z.y1 && b.y < z.y2 && Math.hypot(b.vx, b.vy) < 60) {
      if (this.plungerBall) { b.vy = -900; return; } // lane already occupied: kick it back up
      b.mode = 'plunger';
      if (this.balls.length > 1) b.auto = 0.8;
      this.plungerCharge = 0;
    }
  }

  _checkStuck(b, dt) {
    const a = b.anchor || (b.anchor = { x: b.x, y: b.y });
    if (Math.hypot(b.x - a.x, b.y - a.y) > 12) { a.x = b.x; a.y = b.y; b.stuckT = 0; return; }
    b.stuckT += dt;
    // a ball resting far from the flippers is rescued sooner than one that may be cradled
    const nearFlipper = Object.values(this.flippers).some(f => Math.hypot(b.x - f.x, b.y - f.y) < f.length + 30);
    if (b.stuckT > (nearFlipper ? 3 : 1.5)) {
      // A held flipper cradling the ball is not "stuck".
      const cradled = Object.values(this.flippers).some(f => f.pressed && Math.hypot(b.x - f.x, b.y - f.y) < f.length + 30);
      if (!cradled) { this.emit('ballSearch', { x: b.x, y: b.y, vx: b.vx, vy: b.vy }); b.vx = (this.rng() - 0.5) * 300; b.vy = -500; }
      b.stuckT = 0;
    }
  }

  _drain(b) {
    b.mode = 'gone';
    const others = this.balls.filter(x => x !== b && x.mode !== 'gone');
    if (others.length) {
      // multiball: lose this ball only
      this.balls = this.balls.filter(x => x !== b);
      if (this.ballSave > 0 && !this.tilted) { this.emit('ballSaved', { multiball: true }); this.serveBall(0.6); return; }
      this.emit('ballLost', { remaining: this.ballsInPlay });
      if (this.ballsInPlay === 1) this.emit('multiballEnd');
      return;
    }
    if (this.ballSave > 0 && !this.tilted) {
      this.ballSave = 0;
      this.emit('ballSaved');
      this.balls = this.balls.filter(x => x !== b); // the drained ball must not linger as 'gone'
      this.after(0.9, () => {
        if (this.state !== 'playing') return;
        // serveBall (not resetBall) so a ball added meanwhile (e.g. a mode starting) isn't wiped
        this.balls = this.balls.filter(x => x.mode !== 'gone');
        if (this.balls.length) this.serveBall(0.8); else this.resetBall(); // balls still up: auto-launch the save
        this.ballSaveArmed = false;
      });
      return;
    }
    this.ballOver = true; // drained for good: nothing more happens on this ball
    const info = { ball: this.ballNumber, delay: 1.6 };
    this.emit('drain', info); // listeners/rules may lengthen info.delay (end-of-ball bonus)
    for (const f of Object.values(this.flippers)) f.pressed = false;
    this.after(info.delay, () => {
      if (this.state !== 'playing' || !this.player) return;
      if ((this.player?.extraBalls ?? 0) > 0) {
        this.player.extraBalls--;
        this.emit('shootAgain');
        this.newBall();
        return;
      }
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
    this._timers = []; this._gen++; // nothing from the finished game may fire later
    const best = Math.max(...this.players.map(p => p.score));
    const isNew = best > this.highScore;
    if (isNew) { this.highScore = best; this.store.set(this.hsKey, String(best)); }
    this.emit('gameOver', { mode: this.mode, score: best, scores: this.players.map(p => p.score), highScore: this.highScore, isNew });
  }
}
