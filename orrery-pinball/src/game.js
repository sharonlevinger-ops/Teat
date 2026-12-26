// Rules and state machine. No DOM and no rendering: everything visible/audible goes out through emit().
const MISSIONS = [
  { id: 'mercury', he: 'כוכב חמה', task: 'מסלולים', secs: 45, need: 2, color: 0xffb27a },
  { id: 'venus', he: 'נוגה', task: 'רמפות', secs: 50, need: 2, color: 0xffe08a },
  { id: 'mars', he: 'מאדים', task: 'מטרות', secs: 45, need: 4, color: 0xff5a3c },
  { id: 'jupiter', he: 'צדק', task: 'כוכבי לכת', secs: 40, need: 10, color: 0xf0c9a0 },
  { id: 'saturn', he: 'שבתאי', task: 'סיבובי טבעת', secs: 45, need: 16, color: 0xd9f0c0 },
];
const SHOTS = ['orbitL', 'rampL', 'sun', 'rampR', 'orbitR'];
const WIZ_SHOTS = [...SHOTS, 'scoop'];
const fmt = n => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ',');

class Game {
  constructor(emit = () => {}, rnd = Math.random) {
    this.emit = emit; this.rnd = rnd; this.world = new World(); this.T = buildTable(this.world);
    this.world.onHit = (o, b, imp, nx, ny) => this.hit(o, b, imp, nx, ny); this.world.onStep = h => this.tick(h);
    this.state = 'MENU'; this.pool = [new Ball(), new Ball(), new Ball(), new Ball()];
    this.angle = 0; this.orrSpeed = CFG.orrery.speed; this.spinner = { a: 0, v: 0, n: 0 }; this.disc = { a: 0, w: CFG.disc.idle }; this.newState();
  }
  newState() {
    Object.assign(this, {
      score: 0, ball: 1, extra: 0, extraUsed: false, mult: 1, done: [], round: 0, sel: 0, mission: null, missionOn: true, relight: 0,
      luna: [0, 0, 0, 0], lunaT: 0, phase: 0, sunN: 0, eclipses: 0, eclipseReady: false, multi: null, wiz: null, kick: true, stand: [0, 0], lanes: [0, 0, 0], skill: null, well: false, wellN: 0,
      save: 0, saveArmed: false, combo: 0, comboT: 0, comboLast: '', tilt: 0, tilted: false, charge: 0, charging: false, queue: 0, queueT: 0,
      bonusT: 0, time: 0, stats: { shots: 0, planets: 0, ramps: 0, orbits: 0, jackpots: 0, combo: 0, missions: 0, eclipses: 0, wiz: 0 }, b: { shots: 0 }, cool: {}, grace: 0,
    });
    this.world.enabled = true;
  }
  get balls() { return this.world.balls; }
  get phaseNeed() { return this.eclipses ? CFG.rules.lunaNext : CFG.rules.lunaFirst; }
  get dark() { return !!this.multi; }
  start() { this.newState(); this.state = 'PLAYING'; this.world.balls.length = 0; this.raiseLuna(); this.spawn(); this.emit('start'); }
  spawn(auto = false) {
    const b = this.pool.find(p => !this.world.balls.includes(p)); if (!b) return;
    b.reset(CFG.plunger.x, CFG.plunger.y); b.launched = true; b.auto = auto ? .55 : 0; this.world.balls.push(b);
    if (!auto) { this.saveArmed = true; this.skill = { lane: Math.floor(this.rnd() * 3), t: 0, live: false }; this.charge = 0; this.charging = false; }
    this.emit('spawn');
  }
  laneBall() { return this.world.balls.find(b => b.launched && b.x > 548 && b.y > 1000 && Math.abs(b.vy) < 60 && !b.auto); }
  chargeStart() { if (this.state === 'PLAYING' && this.laneBall()) { this.charging = true; this.chargeT = 0; this.charge = 0; return true; } return false; }
  chargeEnd() {
    if (!this.charging) return; this.charging = false; const b = this.laneBall(); if (!b) return;
    const p = this.chargeT * 1000 < CFG.plunger.tapMs ? 1 : this.charge; this.charge = 0; this.launch(b, p);
  }
  launch(b, p) {
    const P = CFG.plunger; b.vy = -(P.minV + (P.maxV - P.minV) * p + (this.rnd() - .5) * P.jitter); b.auto = 0; b.held = 0;
    if (this.skill && !this.skill.live) { this.skill.live = true; this.skill.t = CFG.rules.skillWindow; }
    this.emit('launch', { p });
  }
  flip(side, down) {
    const f = this.world.flippers[side === 'L' ? 0 : 1]; if (f.pressed === down) return; f.pressed = down;
    if (this.state !== 'PLAYING' || this.tilted) return;
    this.emit(down ? 'flip' : 'unflip', { side });
    if (down) {
      const d = side === 'L' ? -1 : 1, r = a => d < 0 ? [a[1], a[2], a[0]] : [a[2], a[0], a[1]];
      this.lanes = r(this.lanes); if (this.skill) this.skill.lane = (this.skill.lane + d + 3) % 3;
    }
  }
  nudge(dx, dy) {
    if (this.state !== 'PLAYING' || this.tilted) return; const N = CFG.nudge;
    for (const b of this.balls) if (!b.ride && !b.held && !(b.launched && b.x > 540)) { b.vx += dx * N.side; b.vy -= dy * N.v; b.vx += (this.rnd() - .5) * 40; }
    this.tilt += N.tiltAdd; this.emit('nudge', { dx, dy });
    if (this.tilt >= 1) { this.tilted = true; this.world.enabled = false; this.mission = null; this.multi = null; this.wiz = null; this.save = 0; this.saveArmed = false; this.skill = null; this.queue = 0; this.emit('tilt'); this.emit('mode'); }
    else if (this.tilt > .62) this.emit('danger');
  }
  add(n, mult = true) { if (this.tilted) return 0; const v = Math.round(n * (mult ? this.mult : 1)); this.score += v; return v; }
  award(ev, n, d = {}, mult = false) { const v = this.add(n, mult); this.emit(ev, { v, ...d }); return v; }

  // --- fixed-step simulation of everything that touches the ball ---
  tick(h) {
    const O = CFG.orrery, w = this.world; this.time += h;
    const goal = this.multi || this.wiz ? O.speedFast : O.speed; this.orrSpeed += (goal - this.orrSpeed) * Math.min(1, h * 1.5); this.angle += this.orrSpeed * h;
    this.T.planets.forEach((p, i) => { const a = this.angle + i * Math.PI * 2 / 3; p.x = O.x + O.orbitR * Math.cos(a); p.y = O.y + O.orbitR * Math.sin(a); p.vx = -O.orbitR * Math.sin(a) * this.orrSpeed; p.vy = O.orbitR * Math.cos(a) * this.orrSpeed; });
    const S = this.spinner; if (S.v) { S.a += S.v * h; S.v *= 1 - CFG.spinner.damp * h; S.n += Math.abs(S.v) * h / Math.PI; while (S.n >= 1) { S.n--; this.spin(); } if (Math.abs(S.v) < 1.5) S.v = 0; }
    if (this.chain >= 0 && this.time - this.chainT > CFG.sling.chain) { this.chain = -1; for (const s of this.T.slingSegs) s.kick = CFG.sling.kick; }
    const D = CFG.disc, base = this.multi || this.wiz ? D.multi : D.idle; this.disc.w += (base - this.disc.w) * D.damp * h; this.disc.a += this.disc.w * h;
    if (this.state !== 'PLAYING') return;
    for (let i = w.balls.length - 1; i >= 0; i--) this.track(w.balls[i], h);
  }
  track(b, h) {
    if (b.auto > 0) { b.auto -= h; if (b.auto <= 0) { b.auto = 0; this.launch(b, .75 + this.rnd() * .25); } }
    if (b.well > 0) return this.wellStep(b, h);
    if (b.held > 0) { b.held -= h; if (b.held <= 0) { b.held = 0; b.vx = CFG.scoop.vx + (this.rnd() - .5) * 40; b.vy = CFG.scoop.vy; b.x = 506; this.emit('eject', { b }); } return; }
    if (b.ride) return this.rideStep(b, h);
    const x = b.x, y = b.y, py = b.py ?? y; b.py = y;
    if (b.launched && x < 500 && y > 118) b.launched = false;
    if (y > CFG.table.drainY) return this.drain(b);
    const up = b.vy < 0, cross = Y => up ? py > Y && y <= Y : py < Y && y >= Y;
    // turning dial: drags the ball with it; the gravity well catches it when lit
    const D = CFG.disc, W = CFG.well, dx = x - D.x, dy = y - D.y, dd = Math.hypot(dx, dy);
    if (dd < D.r) { const g = D.grip * h * Math.min(1, Math.abs(this.disc.w) / 3); b.vx += (-this.disc.w * dy - b.vx) * g; b.vy += (this.disc.w * dx - b.vy) * g;
      if (this.well && dd < W.r && b.speed < W.maxV) { this.well = false; b.well = W.secs; b.wr = dd; b.wa = Math.atan2(dy, dx); b.held = 9; this.emit('wellIn', { x, y }); return; } }
    if (this.lunaT > 0 && this.luna.every(Boolean) && Math.hypot(x - CFG.worm.x, y - CFG.worm.y) < CFG.worm.r) { b.ride = this.T.worm; b.s = 1; b.sv = CFG.worm.speed; b.made = true; this.raiseLuna(); this.award('worm', CFG.score.worm, { x, y }); return; }
    // ramp mouths
    for (const r of this.T.ramps) if (up && x > r.x0 && x < r.x1 && y < r.y && y > r.y - 12) { b.ride = r; b.s = 12; b.sv = b.speed; b.made = false; this.emit('rampIn', { b }); return; }
    // orbits
    if (up && cross(330)) { if (x < 68) this.shot('orbitL', b); else if (x > 492 && x < 544) this.shot('orbitR', b); }
    if (x > 492 && x < 544 && cross(430)) { this.spinner.v = Math.sign(-b.vy || 1) * Math.min(60, Math.abs(b.vy) * CFG.spinner.gain); this.emit('spinHit'); }
    // top lanes
    if (!up && x > 190 && x < 370 && cross(134)) this.lane(Math.min(2, Math.floor((x - 190) / 60)));
    // scoop
    const C = CFG.scoop; if (Math.hypot(x - C.x, y - C.y) < C.r) { b.x = C.x; b.y = C.y; b.vx = b.vy = 0; b.held = C.hold; this.scoop(b); return; }
    // outlanes / inlanes
    if (!up && cross(880)) {
      if (x < 62 && this.kick && !this.tilted) { this.kick = false; b.vy = CFG.kickback.v; b.vx = 0; b.x = 38; this.emit('kickback'); }
      else if (x < 62 || x > 498 && x < 544) this.emit('outlane');
      else if (x < 106 || x > 454 && x < 498) this.add(1000);
    }
    // a ball that rests where no flipper can reach it gets a push
    const K = CFG.stuck, sp = b.speed, atFlip = y > 900 && x > 60 && x < 500, inLane = b.launched && x > 548;
    if (!inLane && !atFlip && sp < K.speed) b.still += h; else b.still = Math.max(0, b.still - h * 3);
    b.trap = !inLane && !atFlip && Math.hypot(x - (b.ax ?? x), y - (b.ay ?? y)) < 70 ? b.trap + h : 0; if (!b.trap) { b.ax = x; b.ay = y; }
    if (b.still > K.secs || b.trap > K.hopeless) { b.still = b.trap = 0; b.vx += (this.rnd() - .5) * 500; b.vy -= 350; this.emit('unstick', { x, y }); }
  }
  wellStep(b, h) {
    const W = CFG.well, D = CFG.disc; b.well -= h; const k = Math.max(0, b.well / W.secs), r = b.wr * k ** .8; b.wa += (3 + (1 - k) * 22) * h; b.x = D.x + Math.cos(b.wa) * r; b.y = D.y + Math.sin(b.wa) * r; b.py = b.y;
    if (b.well > 0) return; b.well = b.held = 0; b.vx = (this.rnd() - .5) * 90; b.vy = -W.v; this.award('wellOut', CFG.score.well, { x: b.x, y: b.y });
  }
  lightWell() { if (!this.well) { this.well = true; this.wellN = 0; this.emit('wellLit'); } }
  rideStep(b, h) {
    const R = CFG.ramp, p = b.ride.path, q = p.at(b.s);
    b.sv -= (q.slope * R.climb + R.friction * Math.sign(b.sv)) * h;
    const min = b.ride.min || R.crawl; if (b.made && b.sv < min) b.sv = min; if (b.made && b.sv > 900) b.sv = 900;
    b.s += b.sv * h;
    if (!b.made && b.s > p.len * .3) { b.made = true; this.shot(b.ride.id, b); }
    if (b.s <= 0) { b.x = p.p[0][0]; b.y = 500; b.vx = (this.rnd() - .5) * 60; b.vy = Math.min(700, Math.abs(b.sv)); b.ride = null; b.z = 0; b.py = b.y; return; }
    if (b.s >= p.len) { const e = p.p[p.p.length - 1]; b.x = e[0]; b.y = e[1]; b.vx = 0; b.vy = R.exitV; b.ride = null; b.z = 0; b.py = b.y; this.emit('rampOut', { b }); return; }
    const o = p.at(b.s); b.vx = (o.x - b.x) / h; b.vy = (o.y - b.y) / h; b.x = o.x; b.y = o.y; b.z = o.z;
  }

  // --- frame-rate-independent timers, called once per frame ---
  update(dt) {
    dt = Math.min(dt, CFG.physics.maxFrame); const R = CFG.rules;
    if (this.state === 'PLAYING') {
      if (this.charging) { this.chargeT += dt; const c = this.chargeT / CFG.plunger.chargeTime % 2; this.charge = c > 1 ? 2 - c : c; }
      this.tilt = Math.max(0, this.tilt - CFG.nudge.tiltDecay * dt);
      if (this.save > 0) { this.save -= dt; if (this.save <= 0) this.grace = R.saveGrace; } else this.grace = Math.max(0, this.grace - dt);
      if (this.saveArmed && this.balls.some(b => !b.launched)) { this.saveArmed = false; this.save = Math.max(this.save, R.ballSave); }
      if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
      if (this.skill?.live) { this.skill.t -= dt; if (this.skill.t <= 0) this.skill = null; }
      for (const k in this.cool) this.cool[k] = Math.max(0, this.cool[k] - dt);
      if (this.lunaT > 0) { this.lunaT -= dt; if (this.lunaT <= 0) this.raiseLuna(); }
      const wait = this.balls.some(b => b.held > 0) || this.balls.every(b => b.launched && b.y > 900);
      if (this.mission && !wait) { this.mission.t -= dt; if (this.mission.t <= 0) { const m = this.mission; this.mission = null; this.relight = 0; this.missionOn = false; this.emit('missionFail', { m }); this.emit('mode'); } }
      if (this.wiz && !wait) { this.wiz.t -= dt; if (this.wiz.t <= 0) this.endWiz(); }
      if (this.queue > 0) { this.queueT -= dt; if (this.queueT <= 0 && !this.balls.some(b => b.launched && b.x > 548)) { this.queue--; this.queueT = .9; this.spawn(true); } }
    } else if (this.state === 'BONUS') { this.bonusT -= dt; if (this.bonusT <= 0) this.nextBall(); }
    this.world.advance(dt);
  }

  // --- events ---
  hit(o, b, imp, nx, ny) {
    if (this.state !== 'PLAYING') return; const id = o.id;
    if (o instanceof Flipper) { if (imp > 60) this.emit('flipHit', { imp }); return; }
    if (!id || id === 'post') { if (imp > 90) this.emit('wall', { imp, x: b.x, y: b.y }); return; }
    if (imp < 25 || this.tilted) return;
    if (id === 'polaris') { this.emit('polaris', { x: o.x, y: o.y, nx, ny, imp }); return; }
    const at = { x: b.x - nx * b.r, y: b.y - ny * b.r, nx, ny, imp };
    if (id.startsWith('planet')) { this.stats.planets++; const v = this.add(CFG.score.planet); this.emit('planet', { ...at, i: +id[6], v }); this.progress('jupiter'); }
    else if (id === 'sun') this.sunHit(at);
    else if (id.startsWith('sling')) { if (imp >= CFG.sling.minImpact) {
      // repeated kicks fade out, so two slings can never juggle a ball forever
      const L = CFG.sling; this.chain = this.time - (this.chainT || -9) < L.chain ? this.chain + 1 : 0; this.chainT = this.time;
      const k = L.kick * L.fade ** (this.chain + 1); for (const s of this.T.slingSegs) s.kick = k; b.vy += (this.rnd() - .5) * L.scatter; this.add(CFG.score.sling); this.emit('sling', { ...at, i: +id[5] }); } }
    else if (id.startsWith('luna')) this.lunaHit(+id[4], at);
    else if (id.startsWith('stand')) {
      const i = +id[5]; if (this.cool[id] > 0) return; this.cool[id] = .3; this.add(CFG.score.standup); this.stand[i] = 1; this.emit('target', at); this.progress('mars'); this.light();
      if (this.stand[0] && this.stand[1]) { this.stand = [0, 0]; if (!this.kick) { this.kick = true; this.emit('kickLit'); } else this.award('standDone', 50000, {}, true); }
    }
  }
  light() { if (!this.missionOn && !this.mission && !this.wiz) { this.relight++; if (this.relight >= 2) { this.missionOn = true; this.emit('obsLit'); } } }
  lunaHit(i, at) {
    if (this.luna[i]) return; this.luna[i] = 1; this.T.luna[i].active = false; this.add(CFG.score.target); this.emit('drop', { ...at, i }); this.progress('mars'); this.light();
    if (!this.luna.every(Boolean)) return;
    this.lunaT = CFG.rules.lunaReset; this.emit('wormOpen'); const v = this.add(CFG.score.luna);
    if (!this.multi && !this.wiz && !this.eclipseReady) { this.phase++; if (this.phase >= this.phaseNeed) { this.eclipseReady = true; this.emit('eclipseReady', { v }); } else this.emit('moon', { v, left: this.phaseNeed - this.phase }); }
    else if (this.multi) { this.multi.value += CFG.score.jackpotStep; this.emit('jackpotUp', { v: this.multi.value }); }
    else this.emit('lunaDone', { v });
  }
  raiseLuna() { this.luna = [0, 0, 0, 0]; this.lunaT = 0; for (const s of this.T.luna) s.active = true; this.emit('raise'); }
  sunHit(at) {
    if (this.cool.sun > 0) { this.emit('sun', { ...at, soft: true }); return; } this.cool.sun = .5; this.add(CFG.score.sun);
    if (this.eclipseReady && !this.wiz) return this.startEclipse(at);
    this.emit('sun', at);
    if (this.multi?.super) { this.multi.super = false; this.multi.count = 0; this.stats.jackpots++; this.award('super', CFG.score.superJackpot * this.multi.superN++, at); }
    else if (!this.mission && !this.wiz && this.done.length < 5) this.pick();
    if (!this.multi && !this.wiz && !this.eclipseReady && ++this.sunN >= CFG.rules.sunSpot) { this.sunN = 0; const i = this.luna.indexOf(0); if (i >= 0 && !this.lunaT) { this.emit('spot', { i }); this.lunaHit(i, at); } }
    this.shot('sun', null, at);
  }
  pick() { do this.sel = (this.sel + 1) % 5; while (this.done.includes(this.sel)); this.emit('select', { i: this.sel }); }
  startEclipse(at) {
    this.eclipseReady = false; this.phase = 0; this.eclipses++; this.stats.eclipses++;
    this.multi = { value: CFG.score.jackpot, count: 0, lit: { rampL: 1, rampR: 1 }, super: false, superN: 1 };
    this.queue += 2; this.queueT = 1.6; this.save = CFG.rules.multiSave; this.award('eclipse', CFG.score.eclipse, at); this.emit('mode');
  }
  shot(id, b, at) {
    if (this.tilted || this.cool[id] > 0) return; if (id !== 'sun') this.cool[id] = .8;
    const S = CFG.score, R = CFG.rules, p = b ? { x: b.x, y: b.y } : { x: at.x, y: at.y };
    if (id !== 'sun') this.disc.w = Math.min(CFG.disc.max, this.disc.w + CFG.disc.add);
    this.stats.shots++; this.b.shots++; let v = 0;
    if (id.startsWith('orbit')) { v = this.add(S.orbit); this.stats.orbits++; } else if (id.startsWith('ramp')) { v = this.add(S.ramp); this.stats.ramps++; }
    if (id !== 'sun') {
      this.combo = this.comboT > 0 ? Math.min(R.comboMax, this.combo + 1) : 1; this.comboT = R.comboWindow; this.stats.combo = Math.max(this.stats.combo, this.combo);
      this.emit('shot', { id, v, combo: this.combo, ...p });
      if (this.combo > 1) this.award('combo', S.combo * (this.combo - 1), { n: this.combo, ...p });
      if (this.combo === R.comboExtraBall && !this.extraUsed) this.extraBall();
    }
    if (this.multi && this.multi.lit[id] && !this.multi.super) {
      const M = this.multi; M.count++; this.stats.jackpots++; this.award('jackpot', M.value, { n: M.count, ...p }); M.value += S.jackpotStep; if (M.count >= 3) { M.super = true; this.emit('superLit'); }
    }
    this.progress(id.startsWith('orbit') ? 'mercury' : id.startsWith('ramp') ? 'venus' : ''); this.wizShot(id, p);
  }
  extraBall() { this.extraUsed = true; this.extra++; this.emit('extraBall'); }
  spin() { if (this.state !== 'PLAYING' || this.tilted) return; this.add(CFG.score.spin); this.emit('spin'); this.progress('saturn'); this.disc.w = Math.min(CFG.disc.max, this.disc.w + .12); if (!this.well && ++this.wellN >= CFG.well.spins) this.lightWell(); }
  lane(i) {
    if (this.tilted) return; const S = CFG.score;
    if (this.skill?.live) { if (this.skill.lane === i) this.award('skill', S.skill); this.skill = null; }
    this.add(S.lane); this.lanes[i] = 1; this.emit('lane', { i });
    if (this.lanes.every(Boolean)) { this.lanes = [0, 0, 0]; if (this.mult < CFG.rules.maxMult) this.mult++; this.award('lanes', S.lanesDone, { mult: this.mult }); this.lightWell(); }
  }
  scoop(b) {
    if (this.tilted) return; this.add(CFG.score.scoop); this.emit('scoop', { b }); this.wizShot('scoop', b);
    if (this.mission || this.wiz || this.multi) return;
    if (this.done.length === 5) { b.held = 2.6; return this.startWiz(); }
    if (!this.missionOn) return;
    const M = MISSIONS[this.sel], r = this.round, R = CFG.rules; b.held = 2.2; this.missionOn = false;
    this.mission = { i: this.sel, id: M.id, n: 0, need: M.id === 'jupiter' || M.id === 'saturn' ? M.need + r * 5 : M.need + r * R.missionStep, t: Math.max(25, M.secs - r * R.missionTimeStep) };
    this.emit('mission', { m: this.mission }); this.emit('mode');
  }
  progress(id) {
    const m = this.mission; if (!m || m.id !== id) return; m.n++;
    if (m.n < m.need) { if (id === 'saturn' || id === 'jupiter') { this.add(5000, false); this.emit('missionTick', { m }); } else this.award('missionStep', CFG.score.missionHit, { m }); return; }
    this.mission = null; this.done.push(m.i); this.stats.missions++; this.award('missionDone', CFG.score.missionDone + Math.ceil(m.t) * CFG.score.missionSec, { m });
    if (this.done.length < 5) { this.pick(); this.missionOn = false; this.relight = 0; } else { this.missionOn = true; this.emit('wizReady'); }
    if (this.done.length === 3 && !this.extraUsed) this.extraBall(); this.emit('mode');
  }
  startWiz() { this.wiz = { t: CFG.rules.wizSecs, lit: Object.fromEntries(WIZ_SHOTS.map(s => [s, 1])), n: 0 }; this.wizNew = true; this.save = CFG.rules.wizSave; this.stats.wiz++; this.emit('wiz'); this.emit('mode'); }
  wizShot(id, p) {
    const W = this.wiz; if (!W || !W.lit[id]) return; W.lit[id] = 0; W.n++; this.award('wizHit', CFG.score.wizShot * (W.lap || 1), { n: W.n, x: p.x, y: p.y });
    if (WIZ_SHOTS.every(s => !W.lit[s])) { this.award('wizAll', CFG.score.wizAll, p); W.lap = (W.lap || 1) + 1; W.n = 0; for (const s of WIZ_SHOTS) W.lit[s] = 1; }
  }
  endWiz() { this.wiz = null; this.done = []; this.round++; this.missionOn = true; this.save = Math.max(4, Math.min(this.save, 4)); this.emit('wizEnd'); this.emit('mode'); }
  drain(b) {
    this.world.balls.splice(this.world.balls.indexOf(b), 1); this.emit('drain');
    if (!this.tilted && (this.save > 0 || this.grace > 0)) { if (!this.multi && !this.wiz) this.save = 0; this.grace = 0; this.queue++; this.queueT = Math.max(this.queueT, .3); this.emit('saved'); return; }
    const left = this.balls.length + this.queue;
    if (left === 1 && this.multi) { this.multi = null; this.emit('eclipseEnd'); this.emit('mode'); }
    if (!left) this.endBall();
  }
  endBall() {
    const S = CFG.score; const wasWiz = this.wiz; this.mission = null; this.multi = null; this.wiz = null; if (wasWiz) { this.done = []; this.round++; }
    const base = this.b.shots * S.bonusShot + this.done.length * S.bonusPlanet, total = this.tilted ? 0 : base * this.mult;
    this.score += total; this.state = 'BONUS'; this.bonusT = this.tilted ? 1.6 : 3; this.charging = false; for (const f of this.world.flippers) f.pressed = false;
    this.emit('bonus', { shots: this.b.shots, planets: this.done.length, mult: this.mult, total, tilted: this.tilted }); this.emit('mode');
  }
  nextBall() {
    if (this.extra > 0) { this.extra--; this.again = true; } else { this.ball++; this.again = false; }
    if (this.ball > CFG.rules.balls) { this.state = 'GAME_OVER'; this.emit('gameOver'); return; }
    Object.assign(this, { mult: 1, lanes: [0, 0, 0], tilt: 0, tilted: false, combo: 0, comboT: 0, save: 0, grace: 0, queue: 0, kick: true, b: { shots: 0 } });
    if (!this.missionOn) this.missionOn = true; this.world.enabled = true; this.state = 'PLAYING'; this.spawn(); this.emit('nextBall', { again: this.again });
  }
}
