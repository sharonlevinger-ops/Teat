// Generic pinball game controller: balls, plunger, drains, ball save, tilt,
// ramp rides, holes, scoring, messages, "juice" (popups, hit-stop, shake,
// light shows) and QA guards. Table-specific behaviour lives in table.rules
// (hooks) and table.art (drawing).
import { World, Ball, pointAt, clamp } from './physics.js';
import { TableBuilder } from './builder.js';
import { store } from './store.js';
import { DEBUG, FEEL } from './config.js';

const fmt = (n) => n.toLocaleString('en-US');
const MASH = { taps: 5, secs: 1 };   // this many presses of one flipper within this time = mashing
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

const POP_RISE = 55;   // popups rise this fast (table units per second)
const popupsMeet = (a, b) => Math.abs(a.x - b.x) < a.hw + b.hw && Math.abs((a.y - a.age * POP_RISE) - (b.y - b.age * POP_RISE)) < (a.size + b.size) * 0.5;

export class Game {
  constructor(table, { sfx, input, haptics }) {
    this.table = table; this.sfx = sfx; this.input = input; this.haptics = haptics;
    this.state = 'attract'; this.paused = false;
    this.time = 0; this.score = 0; this.ballNo = 0;
    this.assets = {};
    const hi = Number(store.get('pb-hi-' + table.id));
    this.highScore = Number.isFinite(hi) && hi > 0 ? hi : 0;   // corrupted value -> 0
    this.fx = []; this.popups = []; this.shakeAmt = 0; this.flashColor = null; this.flashT = 0;
    this.freeze = 0; this.show = null;
    this.timers = [];
    this.msg = null; this.msgQueue = [];
    this.qa = { guard: 0, stuck: [] };      // counters for automated tests
    this.reduceFx = false;                  // shell setting: softer flashes, no screen shake
    this.stats = {};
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
    this.pending = 0;
    this.vars = {};
    T.rules.init?.(this);
    this.onBuilt?.(this);   // shell hook (e.g. live tuning)
  }

  // ---- events (missions, practice, explanations, reports) -------------------------
  // Named game events: 'hit:<id>', 'roll:<id>', 'ramp:<id>', 'hole:<id>', and any
  // table-specific name the rules emit (e.g. 'multiball').
  event(name, el) { this.onEvent?.(name, el); }
  // first contact with an element (for "what is this?" hints)
  touch(el) { if (el && el.id) this.onTouch?.(el); }

  newGame(practice = null) {
    this.practice = practice;   // { target, hits, tries } while in practice mode
    this.gameId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);   // one line in the score table per game
    this.tuned = false; this.newHigh = false; this.rank = 0;   // tuned: played with changed "feel" values (set by applyTune)
    this.build();
    this.score = 0; this.ballNo = 0; this.state = 'play'; this.time = 0;
    this.timers = []; this.msg = null; this.msgQueue = []; this.popups = []; this.fx = [];
    this.qa.stuck = []; this.resumedBall = 0;
    // the clocks start again from 0: times remembered from the last game would lie in the future
    this.freeze = 0; this._lastFlipStop = undefined; this._flipHit = null; this._hitAt = undefined;
    this.stats = { maxMult: 1 }; this.summary = null; this.show = null;
    this.sfx.play('start');
    if (!practice && FEEL.voice?.on) this.after(0.35, () => this.sfx.say?.('welcome', FEEL.voice.volume));
    this.startBall();
  }

  startBall() {
    this.ballNo++;
    this.ballBegin = this.progressState();   // a resumed ball starts again from exactly this
    this.ballScore0 = this.score;   // a resumed ball starts again from this score (resume is not a free retry)
    this.state = 'play';
    this.tilted = false; this.tilt = 0; this.mult = 1;
    this.flippers.forEach((f) => (f.enabled = true));
    this.saveArmed = true;
    this.table.rules.ballStart?.(this);
    if (this.practice) { this.servePractice(); this.message(['PRACTICE', this.practice.target.name.toUpperCase()], 1.8); return; }
    this.serveBall(false);
    this.message([this.table.hud.ballText(this.ballNo)], 1.6);
  }

  serveBall(auto) {
    const P = this.table.plunger;
    const b = new Ball((P.x0 + P.x1) / 2, P.restY - this.table.physics.ballRadius - 1, this.table.physics.ballRadius);
    this.world.addBall(b);
    if (auto) { this.plunger.auto = 0.45; this.plunger.served = true; }
    return b;
  }

  // practice: drop a ball into the inlane that feeds the target's flipper
  servePractice() {
    const P = this.table.practice, side = this.practice.target.flipper || 'L';
    if (this.tilted) { this.tilted = false; this.tilt = 0; this.flippers.forEach((f) => (f.enabled = true)); this.msg = null; }
    const s = P.serve[side];
    this.practice.tries++;
    this.addBall(s.x, s.y, s.vx || 0, s.vy || 60);
  }

  // the player may launch: a ball waits in the lane, nothing serves it automatically and no other ball is in play
  // (otherwise the LAUNCH button would take the right flipper's corner of the screen)
  get canLaunch() {
    const x0 = this.table.plunger.x0;
    return this.state === 'play' && !this.plunger.served && this.ballInLane() && !this.balls.some((b) => !b.held && b.x < x0);
  }

  // ---- save / resume ------------------------------------------------------------
  progressState() {
    const els = {};
    for (const [id, el] of Object.entries(this.el)) {
      const o = {};
      if ('lit' in el) o.lit = !!el.lit;
      if ('down' in el) o.down = !!el.down;
      if (Object.keys(o).length) els[id] = o;
    }
    return { vars: JSON.parse(JSON.stringify(this.vars)), els, stats: { ...this.stats } };
  }
  // in the middle of a ball: the progress (map, locks, lamps) is the one this ball began with, like its points.
  // ended: the ball is over, so what it achieved is kept
  snapshot(ended = false) {
    return { v: 1, table: this.table.id, id: this.gameId, tuned: this.tuned, score: this.score, ballScore0: ended ? this.score : this.ballScore0 ?? this.score, ballNo: this.ballNo + (ended ? 1 : 0),
      resumed: !ended && this.resumedBall === this.ballNo, ...((!ended && this.ballBegin) || this.progressState()), at: Date.now() };
  }
  // resume at the start of the saved ball (the ball goes back to the plunger)
  restore(s) {
    this.newGame();
    this.world.balls.slice().forEach((b) => this.world.removeBall(b));
    // back to the start of the saved ball: the points scored during that ball go with it
    this.score = Math.max(0, Number.isFinite(s.ballScore0) ? s.ballScore0 : s.score); this.ballNo = s.ballNo - 1;
    if (isObj(s.stats)) for (const [k, n] of Object.entries(s.stats)) if (Number.isFinite(n)) this.stats[k] = n;
    if (typeof s.id === 'string') this.gameId = s.id;
    this.tuned ||= !!s.tuned;
    // damaged saves: a value of another type than the game's own is ignored
    for (const [k, x] of Object.entries(isObj(s.vars) ? s.vars : {})) {
      const d = this.vars[k];
      if (d === undefined || (d === null ? x === null || isObj(x) : typeof d === typeof x && Array.isArray(d) === Array.isArray(x) && x !== null)) this.vars[k] = x;
    }
    this.table.rules.restore?.(this);
    for (const [id, o] of Object.entries(isObj(s.els) ? s.els : {})) {
      const el = this.el[id]; if (!el || !isObj(o)) continue;
      if ('lit' in o) el.lit = o.lit;
      if ('down' in o) { el.down = o.down; (el.segs || [el]).forEach((sg) => (sg.active = !o.down)); }
    }
    this.startBall();
    this.resumedBall = this.ballNo;   // a second resume of this ball moves on to the next one
    // the resumed ball starts over like any ball: back at 1X (its points went back to the ball's start too)
    this.message(['GAME RESUMED', 'BALL ' + this.ballNo], 2, { prio: 6 });
  }

  // spawn a ball anywhere (multiball ejects)
  addBall(x, y, vx, vy) {
    const b = new Ball(x, y, this.table.physics.ballRadius);
    b.vx = vx; b.vy = vy; this.world.addBall(b); return b;
  }
  // a ball that will enter play after a delay counts as "in play" meanwhile,
  // so a drain in between never ends the turn early
  scheduleBall(sec, fn) {
    this.pending++;
    this.after(sec, () => {
      this.pending = Math.max(0, this.pending - 1);
      if (this.state !== 'play') return;
      if (this.tilted && !this.practice) {
        // TILT: waiting balls are cancelled; the turn ends when the table is empty
        if (this.ballsInPlay === 0 && this.pending === 0) { this.table.rules.multiballEnd?.(this); this.endBall(); }
        return;
      }
      fn();
    });
  }

  get balls() { return this.world.balls; }
  get ballsInPlay() { return this.world.balls.length; }

  // ---- timers / messages / juice ---------------------------------------------
  after(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }
  // announcer line for a message, if the table has one for it (v1.6.0)
  callout(lines) {
    const V = FEEL.voice;
    if (!V || !V.on || this.practice || !this.table.voiceFor) return;
    const k = this.table.voiceFor(lines);
    if (k) this.sfx.say?.(k, V.volume);
  }
  message(lines, secs = 2, opts = {}) {
    this.callout(lines);
    const m = { lines, secs, until: 0, blink: !!opts.blink, prio: opts.prio || 0, color: opts.color };
    if (!this.msg || m.prio >= this.msg.prio) { if (this.msg && this.msg.prio < m.prio) this.msgQueue.length = 0; this._showMsg(m); }
    else if (this.msgQueue.length < 4) this.msgQueue.push(m);
  }
  _showMsg(m) { m.until = this.time + m.secs; this.msg = m; }
  shake(a) { if (!this.reduceFx) this.shakeAmt = Math.max(this.shakeAmt, a); }
  flash(color, secs = 0.25) { this.flashColor = color; this.flashT = secs; this.flashMax = secs; }
  // freeze the simulation for a few frames: makes big hits feel heavy
  hitStop(sec = 0.06) { this.freeze = Math.max(this.freeze, sec); }
  // table-wide light show; the table art reads g.show { name, t0, until }
  lightshow(name, secs = 2) { this.show = { name, t0: this.time, until: this.time + secs }; }
  haptic(kind) { this.haptics?.pulse(kind); }
  // bumper / sling feedback (FEEL.bumper / FEEL.sling in config.js): sparks, shake and haptic grow with the impact
  kickFeel(C, b, speed) {
    if (!C.on) return;
    const k = clamp((speed - C.lowSpeed) / (C.highSpeed - C.lowSpeed), 0, 1);
    if (C.sparks.on) this.sparks(b.x, b.y, C.sparks.color, Math.round((C.sparks.min + (C.sparks.max - C.sparks.min) * k) * (this.reduceFx ? 0.5 : 1)));
    if (C.shake.on) this.shake(C.shake.min + (C.shake.max - C.shake.min) * k);
    if (C.haptic.on) this.haptic('light');
  }
  // flipper impact feedback (FEEL.flipperHit in config.js): sound, sparks, glow, haptic,
  // and for strong / huge shots hit-stop, a tiny shake and a bright trail. Scaled by exit speed.
  flipperFeel(dt) {
    const F = FEEL.flipperHit;
    for (const f of this.flippers) if (f.hitGlow > 0) f.hitGlow = Math.max(0, f.hitGlow - dt * 1000 / F.glow.ms);
    const h = this._flipHit;
    if (!h || this.world.time - h.t < F.delayMs / 1000) return;
    this._flipHit = null;
    const b = h.b, sp = Math.hypot(b.vx, b.vy);
    if (b.dead || sp < F.minSpeed || b.vy > 0) return;
    const k = clamp((sp - F.minSpeed) / (F.hugeSpeed - F.minSpeed), 0, 1);
    if (F.sound.on) this.sfx.play('flipHit', k * F.sound.volume);
    if (F.sparks.on && this.fx.length < 260) {
      const n = Math.min(F.sparks.cap, Math.round((F.sparks.min + (F.sparks.max - F.sparks.min) * k) * (this.reduceFx ? 0.5 : 1)));
      const dir = Math.atan2(b.vy, b.vx);
      for (let i = 0; i < n; i++) {
        const a = dir + (Math.random() - 0.5) * 1.2, s = F.sparks.speed * (0.5 + Math.random()) * (0.7 + 0.6 * k);
        this.fx.push({ x: h.x, y: h.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.2 + Math.random() * 0.2, age: 0, color: F.sparks.color, size: 1.2 + Math.random() * 1.8 });
      }
    }
    if (F.glow.on) { h.f.hitGlow = 1; h.f.hitGlowK = (0.4 + 0.6 * k) * F.glow.intensity * (this.reduceFx ? 0.4 : 1); }
    if (F.haptic.on) this.haptic(sp >= F.strongSpeed ? 'medium' : 'light');
    if (sp >= F.strongSpeed && F.hitStop.on && this.time - (this._lastFlipStop ?? -9) > F.hitStop.cooldownMs / 1000) { this._lastFlipStop = this.time; this.hitStop(F.hitStop.ms / 1000); }
    if (sp >= F.hugeSpeed) {
      if (F.shake.on) this.shake(F.shake.px);
      if (F.trail.on) b.trailUntil = this.time + F.trail.ms / 1000;
    }
  }
  sparks(x, y, color, n = 10, speed = 260) {
    if (this.fx.length > 260) n = Math.min(n, 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random());
      this.fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.35 + Math.random() * 0.35, age: 0, color, size: 1.5 + Math.random() * 2.5 });
    }
  }
  // floating text rising from a point on the table
  popup(x, y, text, opts = {}) {
    const small = opts.pts && opts.pts < 100_000;
    // small hits close together become one growing number
    const near = small && this.popups.find((p) => p.small && p.age < 0.5 && Math.hypot(p.x - x, p.y - p.age * POP_RISE - y) < 70);
    if (near) {
      near.pts += opts.pts; near.text = '+' + fmt(near.pts); near.life = Math.min(2, near.age + 0.8);
      this.fitPopup(near); return;
    }
    if (this.popups.length > 14) this.popups.shift();
    const p = { x, y, text, color: opts.color || '#fff3c4', size: Math.max(opts.size || 17, Math.min(25, 11 / (this.pxPerUnit || 1))), age: 0, life: opts.life || 1.0, pts: opts.pts, small };
    this.fitPopup(p);
    // all popups rise at the same speed: a free line now stays free
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4]) {
      p.y = y + k * p.size * 1.15;
      if (!this.popups.some((q) => popupsMeet(p, q))) break;
    }
    this.popups.push(p);
  }
  // half the width of the text, and a place inside the table
  fitPopup(p) { p.hw = p.text.length * p.size * 0.31 + 4; p.x = Math.max(p.hw + 24, Math.min(this.table.width - p.hw - 24, p.x)); }
  stat(name, n = 1) { this.stats[name] = (this.stats[name] || 0) + n; }

  // add points (x multiplier). `at` (ball or {x,y}) shows a popup there; when
  // omitted, the position of the hit being handled right now is used.
  // flat = true: the playfield multiplier does not apply (used for multiball jackpots)
  addScore(v, at, flat = false) {
    if (this.tilted || this.state !== 'play') return 0;
    const pts = Math.round(flat ? v : v * this.mult);
    this.score += pts;
    const pos = at === undefined ? (this.world.time - (this._hitAt ?? -1) < 0.02 ? this._hitPos : null) : at;
    if (pos && pts > 0) {
      const big = pts >= 1_000_000, mid = pts >= 100_000;
      this.popup(pos.x, pos.y - 18, '+' + fmt(pts), { pts, color: big ? '#ffd23c' : mid ? '#ffe9a0' : '#ffffff', size: big ? 26 : mid ? 20 : 15, life: big ? 1.6 : 1 });
    }
    return pts;
  }

  // ---- input-driven actions ----------------------------------------------
  nudge(dir) {
    if (this.state !== 'play' || this.paused || this.tilted) return;
    const d = dir || (Math.random() < 0.5 ? -1 : 1);
    const k = this.nudgeScale ?? 1;
    for (const b of this.balls) if (b.free) { b.vx += d * 170 * k; b.vy -= 150 * k; }
    this.shake(9); this.sfx.play('nudge'); this.haptic('medium');
    this.tilt += this.table.rules.tiltPerNudge ?? 34;
    if (this.tilt >= 100) this.doTilt();
    else if (this.tilt >= 60) { this.sfx.play('tiltWarn'); this.haptic('alarm'); this.message(['DANGER', 'TILT WARNING'], 1.2, { blink: true, prio: 5, color: '#ff5a3c' }); }
  }
  doTilt() {
    this.tilted = true; this.tilt = 100;
    this.flippers.forEach((f) => { f.enabled = false; f.pressed = false; });
    this.ballSaveUntil = 0;
    this.sfx.play('tilt'); this.shake(14); this.haptic('alarm');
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
    this._hitPos = { x: b.x, y: b.y }; this._hitAt = now;
    const R = this.table.rules;
    switch (o.kind) {
      case 'wall': case 'gate': case 'post': case 'plunger':
        if (speed > 220) this.sfx.play(o.metal ? 'metal' : 'wall', speed / 1500);
        return;
      case 'flipper': {
        const moving = Math.abs(o.omega) > 2;
        if (moving && FEEL.flipperHit.on) this._flipHit = { b, f: o, t: now, x: b.x, y: b.y };   // effects in flipperFeel()
        else if (!moving && o.pressed && FEEL.cradle.on && speed > FEEL.cradle.minImpact) this.sfx.play('thud', Math.min(1, speed / 900) * FEEL.cradle.volume);
        else if (speed > 500) this.sfx.play('wall', speed / 2500);
        return;
      }
      case 'bumper': o.flash = 1; this.sfx.play('bumper'); this.kickFeel(FEEL.bumper, b, speed); break;
      case 'sling': o.flash = 1; this.sfx.play('sling'); this.kickFeel(FEEL.sling, b, speed); break;
      case 'drop':
        if (key.down) return;
        key.down = true;
        if (key.segs) key.segs.forEach((sg) => (sg.active = false)); else o.active = false;
        this.sfx.play('drop'); this.sparks(b.x, b.y - 10, '#ffd23c', 6); this.haptic('light');
        break;
      case 'target': key.flash = 1; this.sfx.play('target'); this.sparks(b.x, b.y, '#9dff4a', 6); break;
      case 'block': key.flash = 1; this.sfx.play('target'); break;
      case 'spinner': if (speed > 150) this.sfx.play('wall', 0.5); break;
      default: break;
    }
    R.hit?.(this, key, b, speed);
    if (key.id) { this.touch(key); this.event('hit:' + key.id, key); }
  }

  handleSensor(b, s, info) {
    const R = this.table.rules;
    this._hitPos = { x: b.x, y: b.y }; this._hitAt = this.world.time;
    if (s.kind === 'ramp') {
      const r = s.ramp, dot = b.vx * r.dir[0] + b.vy * r.dir[1];
      if (dot <= 40 || r.enabled === false) return; // moving out of / along the entrance
      // optional mouth width in angle: a ball crossing the lip at a steep angle to the
      // ramp's axis glances off the side instead of riding up (ramps without entryCone accept any forward ball)
      const sp = Math.hypot(b.vx, b.vy) || 1, ok = !r.entryCone || dot >= Math.cos(r.entryCone) * sp;
      if (DEBUG) this.dbgEntry = { id: r.id, deg: Math.round(Math.acos(Math.min(1, dot / sp)) * 180 / Math.PI), ok, t: this.time };
      if (!ok) return;
      // Enter the ramp. Keep where the ball crossed the lip so the ride starts
      // exactly there and blends onto the ramp's centre line (no snapping).
      const p0 = r.path.pts[0];
      b.ride = { ramp: r, s: 0, v: dot, ox: b.x - p0[0], oy: b.y - p0[1], back: false };
      this.sfx.play('ramp'); r.flash = 1;
      this.touch(r);
      R.rampEnter?.(this, r, b);
      return;
    }
    if (s.kind === 'hole') {
      if (info.enter && s.open && !this.tilted) {
        this.touch(s); this.event('hole:' + s.id, s);
        const handled = R.hole?.(this, s, b);
        if (!handled) this.holdBall(b, s, 0.8, { vx: 0, vy: 500 });
      }
      return;
    }
    if (s.kind === 'rollover' && info.enter) {
      s.flash = 1; this.sfx.play('rollover');
      R.rollover?.(this, s, b);
      this.touch(s); this.event('roll:' + s.id, s);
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
    b.safeX = b.x; b.safeY = b.y;
    h.onRelease?.(b);
  }

  // ---- QA guard: a ball can never leave the table or sit inside a solid ------
  guardBall(b) {
    const B = this.table.bounds;
    let bad = B && (b.x < B.x0 || b.x > B.x1 || b.y < B.y0 || b.y > B.y1 || Number.isNaN(b.x) || Number.isNaN(b.y));
    if (!bad) {
      for (const s of this.builder.solids) {
        if (s.el.down) continue;
        if (b.x < s.minX || b.x > s.maxX || b.y < s.minY || b.y > s.maxY) continue;
        if (pointInPoly(b.x, b.y, s.pts)) { bad = true; break; }
      }
    }
    if (!bad) {
      for (const f of this.flippers) {
        const [tx, ty] = f.tip(), abx = tx - f.x, aby = ty - f.y;
        const t = clamp(((b.x - f.x) * abx + (b.y - f.y) * aby) / (abx * abx + aby * aby), 0, 1);
        if (Math.hypot(b.x - (f.x + abx * t), b.y - (f.y + aby * t)) < (f.r0 + (f.r1 - f.r0) * t) * 0.8) { bad = true; break; }
      }
    }
    if (bad && b.safeX !== undefined) {
      this.qa.guard++;
      b.x = b.px = b.safeX; b.y = b.py = b.safeY;
      b.vx *= -0.4; b.vy = Math.min(b.vy * -0.4, -120);
    } else if (!bad) { b.safeX = b.x; b.safeY = b.y; }
  }

  // ---- main update -----------------------------------------------------------
  update(dt) {
    if (this.paused) return;
    // below 30 fps the whole simulation (physics, timers, rides) slows down
    // together, so ball save / combo windows stay in step with the ball
    dt = Math.min(dt, 1 / 30);
    this.time += dt;
    const T = this.table, R = T.rules, inp = this.input, P = T.plunger;

    // flippers
    const play = this.state === 'play' && !this.tilted;
    for (const f of this.flippers) {
      const want = play && (f.side === 'L' ? inp.left : inp.right);
      if (want && !f.pressed) { this.sfx.play('flip'); (f.taps ||= []).push(this.time); if (f.taps.length > MASH.taps) f.taps.shift(); }
      else if (!want && f.pressed) this.sfx.play('flipDown');
      f.pressed = want;
    }

    // plunger (manual or auto)
    const pl = this.plunger;
    if (pl.served && !this.ballInLane()) pl.served = false;
    if (pl.auto > 0) {
      pl.auto -= dt; pl.pull = pl.full ? Math.min(1, pl.pull + dt * 4) : Math.min(0.92, pl.pull + dt * 2.6);
      if (pl.auto <= 0) { if (pl.full) pl.pull = 1; pl.full = false; this.firePlunger(); }
    } else if (this.state === 'play' && inp.plunger && this.ballInLane()) {
      // P.autoFull: one press launches at full power (the plunger pulls back by itself)
      if (P.autoFull) { if (!pl.holding) { pl.auto = 0.28; pl.full = true; } }
      else pl.pull = Math.min(1, pl.pull + dt * 1.25);
      pl.holding = true;
    } else if (pl.holding && !inp.plunger) {
      pl.holding = false; this.firePlunger();
    } else if (!inp.plunger) pl.holding = false;
    const py = P.restY + pl.pull * P.maxPull;
    this.world.moveSegment(pl.seg, P.x0, py, P.x1, py);
    if (pl.firing > 0) pl.firing -= dt;

    // ramp assist: a ball already heading at a ramp entrance (within a narrow
    // cone, close to the lip) is bent gently toward the opening's centre, so a
    // shot that is almost right goes in instead of clipping the side rail
    // (two mouths side by side: only the one the ball is aimed at best pulls it)
    // no help while a flipper is hammered blindly: aiming has to pay more than mashing
    const mash = this.flippers.some((f) => f.taps?.length >= MASH.taps && this.time - f.taps[0] < MASH.secs);
    for (const b of this.balls) {
      if (!b.free || mash) continue;
      const sp = Math.hypot(b.vx, b.vy); if (sp < 500) continue;
      const cur = Math.atan2(b.vy, b.vx); let best = null, off = 9;
      for (const r of this.builder.ramps) {
        const A = r.assist; if (!A || r.enabled === false) continue;   // a closed ramp does not pull shots in
        const c = r.path.pts[0], dx = c[0] - b.x, dy = c[1] - b.y, d = Math.hypot(dx, dy);
        if (d > A.range || d < 8 || b.vx * r.dir[0] + b.vy * r.dir[1] <= 0) continue;
        let diff = Math.atan2(dy, dx) - cur;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        if (Math.abs(diff) <= A.cone && Math.abs(diff) < Math.abs(off)) { best = A; off = diff; }
      }
      if (!best) continue;
      const a = cur + Math.sign(off) * Math.min(Math.abs(off), best.rate * dt);
      b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
    }

    // physics (hit-stop freezes the balls for a few frames)
    const frozen = this.freeze > 0;
    if (frozen) this.freeze -= dt;
    else {
      this.world.step(dt);
      for (const b of this.balls) if (b.free) this.guardBall(b);
    }
    this.flipperFeel(dt);

    // rides (wire ramps)
    for (const b of this.balls) {
      if (b.ride && !frozen) {
        const rd = b.ride, r = rd.ramp;
        // climbing loses speed, the far side gains it back (capped)
        if (rd.s < r.climbLen) rd.v -= r.decel * dt;
        else rd.v = Math.min(r.speed, rd.v + r.decel * 1.5 * dt);
        if (!rd.back && rd.v <= 0) { rd.back = true; this.sfx.play('rampFail'); R.rampFail?.(this, r, b); }
        rd.s += rd.v * dt;
        const p = pointAt(r.path, Math.max(0, rd.s));
        const k = Math.exp(-Math.max(0, rd.s) / 35);          // entry offset fades out over ~35 units
        b.x = p.x + rd.ox * k; b.y = p.y + rd.oy * k; b.roll += Math.abs(rd.v) * dt / b.r;
        b.z = Math.sin(Math.PI * clamp(rd.s / r.path.length, 0, 1)) * (r.height ?? 1);   // low ramps (e.g. a stone path) lift the ball less
        if (rd.s <= 0) {
          // not enough speed: rolls back down out of the entrance
          b.ride = null; b.z = 0;
          b.vx = -r.dir[0] * Math.abs(rd.v) + (Math.random() - 0.5) * 40; b.vy = -r.dir[1] * Math.abs(rd.v);
          b.px = b.x - b.vx / 720; b.py = b.y - b.vy / 720; b.safeX = b.x; b.safeY = b.y;
        } else if (rd.s >= r.path.length) {
          b.ride = null; b.z = 0;
          const sp = r.exitSpeed, e = r.exitDir || [p.dx, p.dy];   // exitDir: a fixed way out instead of the path's own
          b.vx = e[0] * sp; b.vy = e[1] * sp; b.px = b.x; b.py = b.y; b.safeX = b.x; b.safeY = b.y;
          R.rampComplete?.(this, r, b);
          this.event('ramp:' + r.id, r);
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
      const cradled = this.flippers.some((f) => f.pressed && Math.hypot(b.x - f.x, b.y - f.y) < f.len + 30);
      if (sp < 12 && !inLane && !cradled) {
        b.still += dt;
        if (b.still > 3) {
          // dead spot: pop the ball back toward the middle of the table
          if (this.qa.stuck.length < 200) this.qa.stuck.push([Math.round(b.x), Math.round(b.y)]);
          b.vx = Math.sign(T.width / 2 - b.x) * (250 + Math.random() * 150); b.vy = -560; b.still = 0;
          this.shake(4);
        }
      } else b.still = 0;
    }

    // continuous audio: rolling + wire ramp
    let fast = 0, onRail = false;
    for (const b of this.balls) { if (b.ride) onRail = true; else if (b.free && b.x < P.x0) fast = Math.max(fast, Math.hypot(b.vx, b.vy)); }
    this.sfx.loops?.(this.state === 'play' ? Math.min(1, fast / 2600) : 0, onRail);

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
    const pk = Math.pow(0.96, dt * 60);   // same slowing at every frame rate
    for (const p of this.fx) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= pk; p.vy *= pk; }
    if (this.fx.length) this.fx = this.fx.filter((p) => p.age < p.life);
    for (const p of this.popups) p.age += dt;
    if (this.popups.length) this.popups = this.popups.filter((p) => p.age < p.life);
    this.shakeAmt *= Math.exp(-9 * dt);
    if (this.flashT > 0) this.flashT -= dt;
    if (this.show && this.time > this.show.until) this.show = null;
    if (this.mult > (this.stats.maxMult || 1)) this.stats.maxMult = this.mult;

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
    this.sfx.play('launch'); this.haptic(power > 0.7 ? 'medium' : 'light');
    this.table.rules.launch?.(this, power);
  }

  drain(b) {
    this.world.removeBall(b);
    const R = this.table.rules;
    if (this.state !== 'play') return;
    if (this.practice) {
      // practice never ends a turn: the next ball drops to the flipper
      if (this.ballsInPlay === 0 && this.pending === 0) { this.sfx.play('drain'); this.scheduleBall(0.7, () => this.servePractice()); }
      return;
    }
    if (!this.tilted && this.time < this.ballSaveUntil) {
      this.sfx.play('save');
      this.message(['BALL SAVED'], 1.5, { prio: 3 });
      this.popup(b.x, this.table.drainY - 80, 'BALL SAVED', { color: '#7ff2e0', size: 22 });
      this.serveBall(true);
      return;
    }
    // Multiball: the turn only ends when the LAST ball (including balls still
    // waiting to be ejected) is gone.
    if (this.ballsInPlay > 0 || this.pending > 0) {
      R.ballLost?.(this, b);
      if (this.ballsInPlay + this.pending === 1) R.multiballEnd?.(this);
      return;
    }
    this.sfx.play('drain'); this.shake(6); this.haptic('heavy');
    R.multiballEnd?.(this);
    this.endBall();
  }

  // End of ball: bonus items x current multiplier, presented by the UI
  // (onBallSummary) or, headless, on the DMD.
  endBall() {
    this.state = 'ballEnd';
    this.flippers.forEach((f) => (f.pressed = false));
    this.table.rules.ballOver?.(this, this.ballNo >= (this.table.ballsPerGame || 3));   // before the bonus, tilted or not
    const items = this.tilted ? [] : (this.table.rules.bonus?.(this) || []);
    const subtotal = items.reduce((a, i) => a + i.value, 0), mult = this.tilted ? 1 : this.mult, total = subtotal * mult;
    this.score += total;
    this.msg = null; this.msgQueue = [];
    const last = this.ballNo >= (this.table.ballsPerGame || 3);
    this.summary = { ball: this.ballNo, items, subtotal, mult, total, tilted: this.tilted, last, score: this.score };
    this.message(this.tilted ? ['TILT', 'NO BONUS'] : ['TOTAL BONUS', fmt(total)], 3, { prio: 8 });
    if (last) this.recordScore();   // now, not on the game over screen: the page may be closed before it
    this._continued = false;
    this.onBallEnd?.(this.summary);   // shell: the drained ball is consumed in the save slot
    if (this.onBallSummary) this.onBallSummary(this.summary);
    else this.after(2.2, () => this.continueBall());
  }
  continueBall() {
    if (this.state !== 'ballEnd' || this._continued) return;
    this._continued = true; this.msg = null;
    if (this.summary.last) this.gameOver();
    else this.startBall();
  }

  gameOver() {
    this.state = 'over';
    if (!this.practice && FEEL.voice?.on) this.sfx.say?.('game-over', FEEL.voice.volume);
    this.tilted = false; this.msg = null;
    this.recordScore();
    this.sfx.play(this.newHigh ? 'highscore' : 'gameover');
    this.onGameOver?.();
  }

  // personal best + top 5. May run more than once for a game (its last ball, then game over): one line per game id.
  // s: a saved game that will not be played on; default = the game on the table
  recordScore(s = { score: this.score, id: this.gameId, tuned: this.tuned }) {
    const id = this.table.id, own = s.id === this.gameId;
    // another tab may have set a higher record since this page was opened
    const hi = Number(store.get('pb-hi-' + id)); if (hi > this.highScore && Number.isFinite(hi)) this.highScore = hi;
    const counts = !s.tuned && !(own && this.practice) && s.score > 0;
    if (counts && s.score > this.highScore) { this.highScore = s.score; store.set('pb-hi-' + id, String(s.score)); if (own) this.newHigh = true; }
    let top = [];
    try { top = JSON.parse(store.get('pb-top-' + id) || '[]'); } catch { top = []; }
    if (!Array.isArray(top)) top = [];
    top = top.filter((e) => e && Number.isFinite(e.s));
    let entry = null;
    if (counts) {
      const old = s.id && top.find((e) => e.g === s.id);
      if (old) { old.s = Math.max(old.s, s.score); entry = old; } else { entry = { s: s.score, d: Date.now(), g: s.id }; top.push(entry); }
      top.sort((a, b) => b.s - a.s); top = top.slice(0, 5);
      store.set('pb-top-' + id, JSON.stringify(top));
    }
    if (own) this.rank = top.indexOf(entry) + 1;
    this.top = top;
  }
}

function pointInPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
