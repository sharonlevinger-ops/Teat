// Game rules: scoring, modes (wizard multiball, save the princess, final battle), dwarf treasure,
// M-A-G-E, combos, multiplayer turns, practice mode, daily challenge, per-game stats, save/restore.
import * as L from './layout.js';
import * as Store from './store.js';
import * as Meta from './game-meta.js';
import * as Missions from './missions.js';
import { rng, seedRng, hash, defaultSeed } from './rng.js';

import { BALL_SAVE_SECONDS, fmt, ACHIEVEMENTS, SHOT_NAMES, PRACTICE } from './game-data.js';
export { BALL_SAVE_SECONDS, ACHIEVEMENTS, SHOT_NAMES, PRACTICE };

export const TILT_NUDGES = 3;     // nudges inside the window that tilt the machine
export const TILT_WINDOW = 5;     // seconds
const NUDGE_COOLDOWN = 0.35;      // one swipe = one nudge
export const FLIPPER_LEN = { easy: 1.06, normal: 1, hard: 0.92 }; // × each table's flipper length
export const PROG_MAX = 120000;          // progressive jackpot cap
export const STREAK_RAMPS = 5;           // main ramps for the double-score streak
const SIDE_COMBO_WINDOW = 3, SIDE_COMBO_VALUE = 25000;
const WIZARD_JACKPOT = 100000, JACKPOT_CHARGE = 2;
const SKILL_CYCLE = 0.5;                 // seconds each bumper stays lit while the ball waits in the plunger lane
const STUCK_RADIUS = 40, STUCK_SECONDS = 6; // a ball wandering inside this circle this long gets a nudge

// fields that belong to one player (swapped on every turn change in multiplayer)
const PLAYER_FIELDS = ['score', 'ballNum', 'bonusX', 'mageDone', 'mage', 'towerLocks', 'castleHits', 'gateOpen', 'dwarfs', 'treasures',
  'princessSaved', 'gateOpens', 'mysteryLit', 'shields', 'bestCombo', 'gameAch', 'stats', 'flags', 'finalReady', 'missionsDone'];
const newStats = () => ({ drains: { center: 0, L: 0, R: 0 }, shots: { towerRamp: 0, crystal: 0, orbit: 0, tower: 0, castle: 0, mine: 0, mystery: 0 }, ballTimes: [], ballStart: null });
const newFlags = () => ({ wizard: false, castle: false, treasure: false, gate: false, princess: false });
const clone = (v) => (v instanceof Set ? new Set(v) : v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export class Game {
  constructor(phys, world, sound, ui, settings = Store.loadSettings()) {
    this.phys = phys; this.world = world; this.sound = sound; this.ui = ui;
    this.settings = settings;
    this.state = 'attract';
    this.profiles = Store.loadProfiles();
    this.best = Store.loadBest(this.profiles.selected[0]);
    phys.handlers.onHit = (...a) => this.onHit(...a);
    phys.handlers.onSubstep = (...a) => this.onSubstep(...a);
    phys.handlers.onRailExit = (...a) => this.onRailExit(...a);
    this.time = 0;
    this.holds = [];
    this.timers = [];
    this.players = [{ id: this.profiles.selected[0], name: Store.profileName(this.profiles, this.profiles.selected[0]) }];
    this.cur = 0;
    this.practice = null;
    this.resetGameVars();
  }

  get maxBalls() { return (this.rule && this.rule.balls) || this.settings.balls || 3; }
  // jackpots go through here so the weekly 'double jackpot' rule applies to all of them
  jackpot(n, x, y) { return this.addScore(n * ((this.rule && this.rule.jackpotX) || 1), x, y); }
  get player() { return this.players[this.cur]; }
  // false while tilted: the ball plays out, but nothing scores or saves it
  get bonusMax() { return L.ART.bonusMax || 5; } // end-of-ball bonus multiplier cap (showcase tables go to x10)
  get live() { return this.state === 'playing' && !this.tilt; }

  resetGameVars() {
    Object.assign(this, {
      score: 0, ballNum: 1, bonusX: 1, mult: 1, mushroomHits: 0, combo: 0, lastShotT: -99, bestCombo: 0,
      mage: [false, false, false, false], mageDone: 0, kick: { L: true, R: true },
      towerLocks: 0, castleHits: 0, gateOpen: false, castleMode: false, jackpots: 0, princessSaved: false,
      drops: [false, false, false], shields: [false, false, false], mysteryLit: false, dwarfs: 0, treasures: 0,
      ballSave: 0, ballSaveArmed: true, multiball: false, ramps: 0, gameAch: new Set(), skillWindow: 0, towerRampBoost: false,
      pendingBalls: 0, ballLostTimer: 0, tilt: false, stats: newStats(), flags: newFlags(), finalReady: false, finalT: 0, finalJackpot: 0,
      gateOpens: 0, skillBumper: -1, poolCount: 0, poolLit: false, progJ: 25000, streak: 0, streakT: 0, standups: [], trapT: 0,
      dailyDone: false, missionsDone: [], mission: null, skillLock: -1, skillCycleI: -1, mbCharge: 0, jpLit: false, lastRampSide: null, lastRampT: -9, bumpChain: 0,
    });
  }

  // apply settings that touch the physics / table
  applySettings(settings = this.settings) {
    this.settings = settings;
    this.phys.gravityScale = settings.speed || 1;
    // difficulty = length of the lower flippers (the gap between the tips): easy long, hard short
    const k = FLIPPER_LEN[settings.difficulty] || 1;
    for (const f of this.phys.flippers) if (f.cfg.baseLen) f.cfg.len = f.cfg.baseLen * k;
    this.world.fx?.('flipperLen', { k });
  }

  // ------------------------------------------------------------------ flow
  // players: [{id, name}] (1-4), practice: key of PRACTICE or null
  startGame({ players, practice = null, rule = null } = {}) {
    this.phys.balls.length = 0;
    this.holds = []; this.timers = [];
    this.resetGameVars();
    this.practice = practice;
    this.rule = practice ? null : rule; // weekly challenge twist (Store.weeklyRule)
    // same table + same week = same random bounces for everyone in the weekly challenge
    seedRng(this.rule && this.rule.week ? hash(`week:${this.rule.week}:${L.ID}`) : defaultSeed());
    this.clearTilt();
    this.players = (players && players.length ? players : this.players).slice(0, 4).map((p) => ({ id: p.id, name: p.name, state: null }));
    this.cur = 0;
    this.bests = Object.fromEntries(this.players.map((p) => [p.id, Store.loadBest(p.id)]));
    this.best = this.bests[this.players[0].id];
    this.challenge = Store.todayChallenge();
    this.dailyAlready = Object.fromEntries(this.players.map((p) => [p.id, Store.dailyStatus(p.id).doneToday]));
    this.state = 'playing';
    if (L.castleGate.seg) L.castleGate.seg.enabled = true;
    for (const d of L.dropTargets) if (d.seg) d.seg.enabled = true;
    this.world.fx('dropReset');
    this.world.fx('gateOpen', { open: false });
    this.world.fx('princess', { on: false });
    this.world.setMood('normal');
    this.sound.play('start');
    this.sound.intensity = 0;
    if (practice) { this.practiceStats = { tries: 0, hits: 0 }; this.feedPractice(); this.ui.message('אימון: ' + PRACTICE[practice].name, 'כוונו עם ' + PRACTICE[practice].flipper, '#9fe0ff', 2.4); return; }
    this.newBall();
    const who = this.players.length > 1 ? `תור של ${this.player.name}` : `${this.player.name}, בהצלחה!`;
    this.ui.message(who, 'משכו את הקפיץ לשיגור', '#ffe08a', 2.2);
  }

  newBall() {
    const b = this.phys.addBall(L.PLUNGER.x, L.PLUNGER.y);
    b.launched = false;
    this.ballSaveArmed = true;
    this.skillWindow = 0;
    this.clearTilt();
    this.mult = (this.rule && this.rule.mult) || 1; this.mushroomHits = 0;
    this.kick.L = this.kick.R = true; // one outlane save per side, per ball
    this.blessUsed = false; this.standupsDone = false;
    this.stats.ballStart = this.time;
    return b;
  }

  // ---------- practice: feed the ball to the flipper for the chosen shot, again and again
  feedPractice() {
    const f = PRACTICE[this.practice].feed;
    for (const b of [...this.phys.balls]) this.phys.removeBall(b);
    const b = this.phys.addBall(f.x, f.y, f.vx, f.vy);
    b.launched = true; b.riseStart = this.time; b.noCap = this.time + 1;
    this.practiceStats.tries++;
    this.practiceFeedT = this.time;
    this.world.fx('ring', { x: f.x, y: f.y });
  }

  // ---------- multiplayer: save / load one player's progress
  savePlayerState() { const st = {}; for (const k of PLAYER_FIELDS) st[k] = clone(this[k]); this.player.state = st; }
  loadPlayerState() {
    const st = this.player.state;
    if (!st) { // first turn of this player
      Object.assign(this, { score: 0, ballNum: 1, bonusX: 1, mageDone: 0, mage: [false, false, false, false], towerLocks: 0, castleHits: 0, gateOpen: false,
        dwarfs: 0, treasures: 0, princessSaved: false, gateOpens: 0, mysteryLit: false, shields: [false, false, false], bestCombo: 0, gameAch: new Set(), stats: newStats(), flags: newFlags(), finalReady: false });
    } else for (const k of PLAYER_FIELDS) this[k] = clone(st[k]);
    // the table must show this player's gate
    if (L.castleGate.seg) L.castleGate.seg.enabled = !this.gateOpen;
    this.world.fx('gateOpen', { open: this.gateOpen });
    this.best = this.bests[this.player.id];
    this.dailyDone = false;
  }

  activeBalls() { return this.phys.balls.length + this.pendingBalls; }

  later(sec, fn) { this.timers.push({ t: this.time + sec, fn }); }

  addScore(n, x, y) {
    if (this.practice || this.tilt) return 0;
    const v = Math.round(n * (this.multiball ? 2 : 1) * (this.streakT > 0 ? 2 : 1) * (L.ART.scoreScale || 1));
    this.score += v;
    if (x !== undefined) this.ui.popup(v, x, y);
    if (this.score >= 1_000_000) this.achieve('million');
    return v;
  }

  achieve(id) {
    if (this.practice || this.gameAch.has(id)) return;
    this.gameAch.add(id);
    const isNew = !this.best.achievements.includes(id);
    if (isNew) { this.best.achievements.push(id); Store.saveBest(this.player.id, this.best); this.ui.toast('🏆 הישג חדש: ' + ACHIEVEMENTS[id]); }
  }

  shot(name, x, y) {
    if (this.stats.shots[name] !== undefined) this.stats.shots[name]++;
    // combo tracking for major shots
    if (this.time - this.lastShotT < 5) this.combo++; else this.combo = 1;
    this.lastShotT = this.time;
    if (this.combo >= 2) {
      const v = this.addScore(10000 * this.combo, x, y);
      this.ui.message(`קומבו x${this.combo}`, '+' + fmt(v), '#7fe6ff', 1.2, { minor: true });
      this.sound.play('combo', this.combo);
      if (this.combo > this.bestCombo) this.bestCombo = this.combo;
      if (this.combo >= 5) this.achieve('combo5');
    }
  }

  // ------------------------------------------------------------------ physics events
  onHit(type, ball, obj, imp) {
    if (!this.live) { if (type === 'bumper') this.world.fx('bumper', { bumper: obj }); else if (type === 'wall' || type === 'rock' || type === 'tower') this.sound.play('wall', Math.min(1, imp / 1500)); return; }
    const vol = Math.min(1, imp / 1500);
    switch (type) {
      case 'bumper': {
        this.world.fx('bumper', { bumper: obj });
        this.bumpChain = this.time - (this.lastBumpT ?? -9) < 1 ? Math.min(12, (this.bumpChain || 0) + 1) : 0; // a run of hits climbs the scale
        this.lastBumpT = this.time;
        this.sound.play('bumper', this.bumpChain);
        Missions.onEvent(this, 'bumper');
        this.addScore((L.ART.bumperValue || 1000) * this.mult, obj.x, obj.y);
        this.mushroomHits++;
        if (this.mushroomHits % 12 === 0 && this.mult < 5) { this.mult++; this.ui.message(`${L.TEXT.bumpers} x${this.mult}`, L.TEXT.bumpersSub, '#ff9ef0', 1.5, { minor: true }); this.sound.play('magic'); this.world.setMood(this.moodName()); }
        if (this.skillWindow > 0 && L.bumpers.indexOf(obj) !== this.skillBumper) { this.skillWindow = 0; this.world.fx('skillTarget', { i: -1 }); }
        if (this.skillWindow > 0) { this.skillWindow = 0; this.world.fx('skillTarget', { i: -1 }); const v = this.addScore(50000); this.ui.message('מכת פתיחה!', '+' + fmt(v), '#fff27a', 1.8); this.sound.play('jackpot'); this.world.fx('lightshow'); this.achieve('skill'); }
        break;
      }
      case 'sling':
        this.world.fx('sling', { side: obj.side, x: ball.x, y: ball.y });
        this.sound.play('sling'); this.addScore(110);
        break;
      case 'drop': {
        const i = obj.i;
        if (this.drops[i]) break;
        this.drops[i] = true; obj.seg.enabled = false;
        this.world.fx('drop', { i }); this.sound.play('drop');
        Missions.onEvent(this, 'drop');
        this.addScore(2500 * this.mult, obj.cx, obj.cy);
        if (this.drops.every(Boolean)) {
          this.addScore(25000);
          this.mysteryLit = true;
          this.ui.message(L.TEXT.drops, L.TEXT.mystery + ' דולק', '#9fb8ff', 1.8);
          this.sound.play('magic');
          this.later(1.4, () => this.resetDrops());
        }
        break;
      }
      case 'shield': {
        const i = obj.i;
        this.world.fx('shield', { i }); this.sound.play('target');
        Missions.onEvent(this, 'shield');
        this.addScore((this.shields[i] ? 1500 : 5000) * this.mult, obj.cx, obj.cy);
        this.shields[i] = true;
        if (this.shields.every(Boolean)) {
          this.shields = [false, false, false];
          this.addScore(30000);
          if (!this.blessUsed) { // the 15 s save from the shields: once per ball, later sets only score
            this.blessUsed = true;
            this.ballSave = Math.max(this.ballSave, 15);
            this.ui.message(L.TEXT.bless, 'הצלת כדור ל-15 שניות', '#ff9a8a', 1.8);
            this.sound.play('save');
          } else { this.ui.message(L.TEXT.bless, '+30,000', '#ff9a8a', 1, { minor: true }); this.sound.play('magic'); }
        }
        break;
      }
      case 'gate': {
        if (this.gateOpen || imp < 220 || this.time - (this.gateHitT || -9) < 0.8) break; // real hits only, not a ball rattling against it
        this.gateHitT = this.time;
        this.world.fx('gate'); this.sound.play('target');
        this.castleHits++;
        this.addScore(5000, L.castleGate.x, L.castleGate.y);
        if (this.castleHits >= this.gateNeed()) this.openGate();
        break;
      }
      case 'flipper': if (imp > 180) this.sound.play('flipHit', vol); break;
      case 'ball': this.sound.play('ball', vol); break;
      case 'post': this.sound.play('post', vol); this.addScore(50); break;
      case 'tower': case 'wall': case 'rock': this.sound.play('wall', vol); if (L.FX.octopus && ball.x > L.FX.octopus[2] && ball.y < L.FX.octopus[3]) this.world.fx('octopus'); break;
      default: break;
    }
  }

  resetDrops() {
    this.drops = [false, false, false];
    for (const d of L.dropTargets) d.seg.enabled = true;
    this.world.fx('dropReset');
    this.sound.play('kick');
  }

  // hits needed to open the gate: more every time it has been opened in this game
  gateNeed() { return (L.ART.gateHits || 3) + 2 * (this.gateOpens || 0); }

  openGate() {
    this.gateOpen = true; this.flags.gate = true; this.gateOpens = (this.gateOpens || 0) + 1;
    L.castleGate.seg.enabled = false;
    this.world.fx('gateOpen', { open: true });
    this.ui.message(L.TEXT.gateOpen, L.TEXT.gateOpenSub, '#ffcf6a', 2.2);
    this.sound.play('lock');
  }
  closeGate() {
    this.gateOpen = false; this.castleHits = 0;
    L.castleGate.seg.enabled = true;
    this.world.fx('gateOpen', { open: false });
  }

  onSubstep(b, px, py) {
    if (this.state !== 'playing' && this.state !== 'attract') return;
    const speed = Math.hypot(b.vx, b.vy);
    // ramps (all one-way, entered going up the table)
    for (const [name, r] of Object.entries(L.ramps)) {
      const e = r.entry;
      const sd = r.side;
      const sideIn = sd && px < sd.x && b.x >= sd.x && b.y > sd.y0 && b.y < sd.y1 && b.vx > 0;
      if (sideIn || (py >= e.y && b.y < e.y && Math.abs(b.x - e.x) < e.w / 2 && b.vy < 0)) {
        if (speed >= r.minSpeed) {
          this.phys.enterRail(b, name, speed);
          this.sound.play(r.noScore ? 'wire' : (r.as || name) === 'orbit' ? 'wire' : 'ramp');
          if (name === 'crystal') this.world.fx('crystal');
          return;
        }
        if (sideIn) { b.vx = -Math.abs(b.vx) * 0.35; this.sound.play('rampFail'); } else if ((r.as || name) !== 'orbit') { b.y = e.y + 1; b.vy = Math.abs(b.vy) * 0.35; this.sound.play('rampFail'); }
      }
    }
    // approach lanes: a ball moving up through the lane in front of a scoop is caught by it
    for (const h of L.holes) {
      const isGate = h.id === 'castle';
      const ap = isGate ? { y: L.castleGate.a[1] + 26, x0: L.castleGate.x - 50, x1: L.castleGate.x + 50 } : h.approach;
      if (ap && py >= ap.y && b.y < ap.y && b.x > ap.x0 && b.x < ap.x1 && b.vy < -300 && !(b.noCap > this.time)) {
        if (isGate && !this.gateOpen) { this.onHit('gate', b, L.castleGate, 400); continue; } // a shot up the gate lane counts as a gate hit
        this.capture(b, h); return;
      }
    }
    // saucers
    for (const h of L.holes) {
      if (h.id === "castle" && !this.gateOpen) continue;
      const d = Math.hypot(b.x - h.x, b.y - h.y);
      if (d < h.r * 0.95 && speed < 1700 && !(b.noCap > this.time)) { this.capture(b, h); return; }
    }
    // sensors (enter detection)
    b.inside = b.inside || {};
    const sens = (id, x, y, r, fn) => {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < r) { if (!b.inside[id]) { b.inside[id] = true; fn(); } } else if (d > r + 6) b.inside[id] = false;
    };
    for (const r of L.rollovers) sens('ro' + r.id, r.x, r.y, r.r, () => this.rollover(r, b));
    sens('pool', L.pool.x, L.pool.y, L.pool.r, () => this.poolHit(b));
    if (L.standups) for (const t of L.standups) sens('su' + t.i, t.x, t.y, t.r + (L.ART.standupReach ?? 15), () => this.standupHit(t, b));
    for (const t of L.shieldTargets) if (t.sensor) sens('sh' + t.i, t.x, t.y, t.r + 4, () => this.onHit('shield', b, t, 200));
    for (const k of L.kickbacks) {
      const inLane = L.inOutlane({ x: b.x, y: 99999 }) && (k.side === 'L' ? b.x < L.CX : b.x > L.CX);
      if (inLane && py < k.trig && b.y >= k.trig && b.vy > 0) this.kickback(k, b);
    }
    // spinner + orbit
    const sp = L.spinner;
    if (sp && (py - sp.y) * (b.y - sp.y) < 0 && b.x > sp.a[0] && b.x < sp.b[0]) {
      const spins = Math.max(1, Math.round(Math.abs(b.vy) / 160));
      this.world.fx('spin', { speed: Math.abs(b.vy) });
      for (let i = 0; i < Math.min(spins, 8); i++) setTimeout(() => this.sound.play('spinner'), i * 45);
      if (this.state === 'playing') this.addScore(150 * spins * this.mult);
    }
    // launched?
    if (!b.launched && b.y < 1100) { b.launched = true; this.onLaunched(b); }
  }

  // lake / glade stand-up targets (tables that define L.standups)
  standupHit(t, b) {
    if (!this.live) return;
    this.world.fx('standup', { i: t.i }); this.sound.play('target');
    this.addScore(5000 * this.mult, t.x, t.y);
    if (!this.standups[t.i]) {
      this.standups[t.i] = true;
      if (L.standups.every((s) => this.standups[s.i])) {
        this.standups = [];
        this.advanceDwarf();
        const v = this.addScore(30000);
        const first = !this.standupsDone; // lights the mystery hole once per ball; later sets score and advance the helpers
        this.standupsDone = true;
        if (first) this.mysteryLit = true;
        this.ui.message(L.TEXT.standups || 'המטרות הושלמו!', `+${fmt(v)}${first ? ` · ${L.TEXT.mystery} דולק` : ''}`, '#bfe8ff', first ? 1.8 : 1, { minor: !first }); this.sound.play('magic');
      }
    }
  }

  onLaunched() {
    if (this.ballSaveArmed) { this.ballSave = (this.rule && this.rule.ballSave !== undefined) ? this.rule.ballSave : (this.settings.ballSave ?? BALL_SAVE_SECONDS); this.ballSaveArmed = false; }
    this.skillWindow = 5;
    // the bumper that was lit when the plunger was released (timed by the player); random only if nobody chose
    this.skillBumper = this.skillLock >= 0 ? this.skillLock : Math.floor(rng() * L.bumpers.length);
    this.skillLock = -1;
    this.world.fx('skillTarget', { i: this.skillBumper });
  }

  rollover(r, b) {
    if (!this.live) return;
    const i = 'MAGE'.indexOf(r.id);
    this.sound.play('rollover');
    this.addScore(1000, r.x, r.y);
    if (!this.mage[i]) {
      this.mage[i] = true;
      if (this.mage.every(Boolean)) {
        this.mage = [false, false, false, false];
        this.mageDone++;
        // risk / reward: finishing M-A-G-E while the outlane save is still lit trades the save for a double step
        const traded = L.kickbacks.some((kb) => this.kick[kb.side]);
        this.bonusX = Math.min(this.bonusMax, this.bonusX + (traded ? 2 : 1));
        if (traded) for (const kb of L.kickbacks) this.kick[kb.side] = false;
        this.addScore(25000);
        this.ui.message('M · A · G · E', traded ? `בונוס x${this.bonusX} · ההצלות בצדדים הוחלפו בבונוס כפול` : `בונוס x${this.bonusX}`, '#ffd27a', 2);
        this.sound.play('magic');
        this.achieve('mage');
      }
    }
  }

  laneChange(dir) {
    if (this.state !== 'playing') return;
    if (dir < 0) this.mage.push(this.mage.shift()); else this.mage.unshift(this.mage.pop());
  }

  poolHit(b) {
    if (!this.live) { this.world.fx('splash', { x: b.x, y: b.y, h: 4 }); return; }
    this.world.fx('splash', { x: b.x, y: b.y, h: 4 });
    this.sound.play('pool');
    this.addScore(this.multiball ? 5000 : 1000);
    if (this.poolLit) {
      this.poolLit = false;
      const v = this.addScore(15000 * this.mult, b.x, b.y);
      this.ui.message(L.TEXT.poolJackpot || 'ג׳קפוט הבריכה', '+' + fmt(v), '#7fe6ff', 1.4); this.sound.play('jackpot'); this.world.fx('lightshow');
    } else if (++this.poolCount % 3 === 0) { this.poolLit = true; this.ui.message((L.TEXT.poolJackpot || 'ג׳קפוט הבריכה') + ' דולק', 'עברו שוב בבריכה', '#7fe6ff', 1.4, { minor: true }); this.sound.play('magic'); }
  }

  kickback(k, b) {
    if (!this.live || b.vy <= 0) return;
    if (this.kick[k.side]) {
      this.kick[k.side] = false;         // each side has its own save, once per ball
      b.outlane = false;                 // flippers must see this ball again
      // the ball is lifted up the outlane and hops over the guide into the inlane, which rolls it to the flipper
      b.x = k.x; b.y = k.trig;
      this.phys.enterRail(b, 'kick' + k.side, 1300);
      this.sound.play('kickback');
      this.world.fx('burst', { x: k.x, y: k.y, color: 0x6dff8a, n: 30 });
      const other = L.kickbacks.find((q) => q.side !== k.side && this.kick[q.side]);
      this.ui.message('הכדור ניצל!', other ? `בצד ${other.side === 'L' ? 'השמאלי' : 'הימני'} עוד יש הצלה` : 'בפעם הבאה בצד – הכדור אבד', '#6dff8a', 1.6);
    }
  }

  capture(b, h) {
    b.sinkFrom = [b.x, b.y]; b.sinkStart = this.time; // drives the sinking animation in World
    b.mode = 'held'; b.vx = b.vy = 0; b.x = h.x; b.y = h.y; b.h = 0;
    this.sound.play('hole');
    this.world.fx('spark', { x: h.x, y: h.y, h: 10, color: 0xffffff, n: 18 });
    let delay = 1.0;
    if (this.live && !this.practice) delay = this.awardHole(h, b) || 1.0;
    this.holds.push({ b, h, t: this.time + delay });
  }

  kickOut(hd) {
    const { b, h } = hd;
    b.mode = 'field';
    b.noCap = this.time + 0.6;
    b.riseStart = this.time; // rising-out-of-the-hole animation in World
    this.world.fx('ring', { x: h.out ? h.out[0] : h.x, y: h.out ? h.out[1] : h.y });
    const j = 1 + (rng() - 0.5) * 0.12;
    b.vx = h.kick.vx * j; b.vy = h.kick.vy * j;
    if (h.out) { b.x = h.out[0]; b.y = h.out[1]; } else { b.x = h.x + Math.sign(h.kick.vx) * 4; b.y = h.y + Math.sign(h.kick.vy) * 4; }
    if (h.tunnel) {
      // underground passage: the ball reappears on the inlane wireform and rolls to a flipper
      this.sound.play('wire');
      this.world.fx('burst', { x: b.x, y: b.y, h: 10, color: 0xffd080, n: 24, speed: 1.2 });
    } else {
      this.sound.play('kick');
      this.world.fx('spark', { x: h.x, y: h.y, h: 10, color: 0xffd080, n: 12 });
    }
  }

  awardHole(h, b) {
    switch (h.id) {
      case 'tower': {
        this.world.fx('flame');
        Missions.onEvent(this, 'hole:tower');
        if (this.finalReady && !this.multiball) { this.stats.shots.tower++; this.startFinal(h); return 2.6; }
        this.addScore((this.towerRampBoost ? 20000 : 10000) * this.mult, h.x, h.y);
        this.towerRampBoost = false;
        if (this.multiball === 'final') { this.finalHit(h.x, h.y); return 1.0; }
        if (this.multiball === 'wizard') { this.wizardShot(h.x, h.y, true); return 1.0; }
        if (this.multiball) { const v = this.jackpot(100000); this.ui.message(L.TEXT.mb1Jackpot, '+' + fmt(v), '#7fc8ff', 1.6); this.sound.play('jackpot'); this.world.fx('lightshow'); return 1.0; }
        this.towerLocks++;
        this.sound.play('lock');
        if (this.towerLocks >= 3) {
          this.towerLocks = 0;
          this.startMultiball('wizard', h);
          return 2.2;
        }
        this.ui.message(`${L.TEXT.lock} ${this.towerLocks}/3`, L.TEXT.lockSub, '#8fc8ff', 1.6);
        this.shot('tower', h.x, h.y);
        return 1.4;
      }
      case 'castle': {
        this.stats.shots.castle++;
        this.closeGate();
        if (this.multiball === 'final') { this.finalHit(h.x, h.y); return 1.0; }
        if (!this.castleMode && !this.multiball) {
          this.castleMode = true; this.jackpots = 0;
          this.world.fx('princess', { on: true });
          this.startMultiball('castle', h);
          return 2.4;
        }
        if (this.time - (this.castleJT || -9) > 3) { this.castleJT = this.time; this.jackpot(75000, h.x, h.y); this.sound.play('jackpot'); this.world.fx('lightshow'); }
        return 1.2;
      }
      case 'mystery2':
      case 'mystery': {
        if (!this.mysteryLit) { this.addScore(h.tunnel ? 1000 : 5000, h.x, h.y); return h.tunnel ? 0.35 : 0.8; }
        this.mysteryLit = false;
        this.achieve('mystery');
        const awards = [
          ['100,000 נקודות', () => this.addScore(100000)],
          ['ג׳קפוט מתגבר +30,000', () => { this.progJ = Math.min(PROG_MAX, this.progJ + 30000); }],
          ['בונוס +1', () => { this.bonusX = Math.min(this.bonusMax, this.bonusX + 1); }],
          [`${L.TEXT.crystal} +1 לרצף`, () => { this.streak = Math.min(4, this.streak + 1); }],
          [`שני ${L.TEXT.helpers}`, () => { this.advanceDwarf(); this.advanceDwarf(); }],
          [L.TEXT.gateOpen.replace('!', ''), () => { if (!this.gateOpen && !this.castleMode) this.openGate(); else this.addScore(80000); }],
          [`${L.TEXT.bumpers} +1`, () => { this.mult = Math.min(5, this.mult + 1); }],
        ];
        const [label, fn] = awards[Math.floor(rng() * awards.length)];
        fn();
        this.ui.message(L.TEXT.mystery, label, '#d79bff', 2);
        this.sound.play('magic');
        this.shot('mystery', h.x, h.y);
        return 1.8;
      }
      case 'mine': {
        this.world.fx('mineHit');
        if (this.multiball !== 'final') Missions.onStartHole(this); // the forge starts the next mission
        if (this.multiball === 'final') { this.stats.shots.mine++; this.finalHit(h.x, h.y); return 1.0; }
        if (this.dwarfs >= 7) {
          this.treasures++;
          const v = this.addScore(300000 + 150000 * (this.treasures - 1), h.x, h.y);
          this.dwarfs = 0;
          this.world.fx('treasure'); this.world.setMood('treasure');
          this.later(3, () => this.world.setMood(this.moodName()));
          this.ui.message(L.TEXT.treasure + '!', '+' + fmt(v), '#ffd24a', 2.6);
          this.sound.play('treasure'); this.world.fx('lightshow');
          this.achieve('treasure'); this.flags.treasure = true; this.stats.shots.mine++;
          this.checkFinalReady();
          return 2.6;
        }
        this.addScore(5000, h.x, h.y); this.advanceDwarf();
        this.shot('mine', h.x, h.y);
        return h.tunnel ? 0.45 : 1.0;
      }
    }
    return 1;
  }

  advanceDwarf() {
    if (this.dwarfs >= 7) return;
    this.dwarfs++;
    if (this.dwarfs === 7) { this.ui.message(L.TEXT.ready, L.TEXT.readySub, '#ffb347', 2); this.sound.play('magic'); }
  }

  startMultiball(kind, hole) {
    this.multiball = kind;
    this.mbCharge = 0; this.jpLit = false;
    this.sound.play('multiball'); this.world.fx('lightshow');
    this.sound.intensity = 1;
    this.world.setMood(kind === 'castle' ? 'castle' : 'multiball');
    if (kind === 'wizard') { this.ui.message(L.TEXT.mb1 + '!', L.TEXT.mb1Sub, '#7fc8ff', 2.6); this.achieve('wizard'); this.world.fx('flame'); this.flags.wizard = true; }
    else if (kind === 'castle') { this.ui.message(L.TEXT.mb2, L.TEXT.mb2Sub, '#ffcf6a', 2.6); this.flags.castle = true; }
    this.checkFinalReady();
    const extra = Math.max(0, 3 - this.phys.balls.length);
    this.pendingBalls += extra;
    for (let i = 0; i < extra; i++) {
      this.later(0.9 + i * 0.8, () => {
        this.pendingBalls--;
        if (this.state !== 'playing') return;
        const o = hole.out || [hole.x, hole.y + 6];
        const nb = this.phys.addBall(o[0] + (rng() - 0.5) * 4, o[1], hole.kick.vx * (0.8 + rng() * 0.4), hole.kick.vy);
        nb.noCap = this.time + 0.8; nb.riseStart = this.time;
        nb.launched = true;
        this.sound.play('kick');
        this.world.fx('burst', { x: hole.x, y: hole.y, color: kind === 'castle' ? 0xffcf6a : 0x7fc8ff });
      });
    }
    this.ballSave = Math.max(this.ballSave, 10);
  }

  // ---------- final battle (wizard mode): unlocked by wizard multiball + princess multiball + treasure in one game
  checkFinalReady() {
    if (this.finalReady || this.multiball === 'final') return;
    if (this.flags.wizard && this.flags.castle && this.flags.treasure) {
      this.finalReady = true;
      this.later(2.8, () => { this.ui.message(L.TEXT.final + ' מוכן!', 'הכניסו כדור ל' + L.TEXT.towerHole, '#ff7ad9', 2.6); this.sound.play('lock'); this.world.fx('lightshow'); });
    }
  }
  startFinal(hole) {
    this.finalReady = false;
    this.finalT = 45; this.finalJackpot = 0;
    this.flags = newFlags(); // the next final needs all three again
    this.startMultiball('final', hole);
    this.ui.message(L.TEXT.final + '!', '45 שניות · כל מכה = ג׳קפוט', '#ff7ad9', 2.8);
    this.world.setMood('treasure'); this.world.fx('flame');
    this.achieve('final');
  }
  finalHit(x, y) {
    this.finalJackpot++;
    const v = this.jackpot(150000 * this.finalJackpot, x, y);
    this.ui.message(`ג׳קפוט ${this.finalJackpot}`, '+' + fmt(v), '#ff7ad9', 1.2);
    this.sound.play('jackpot'); this.world.fx('lightshow');
    this.world.fx('burst', { x, y, color: 0xff7ad9, n: 50, speed: 2.4 });
  }

  endMultiball() {
    this.mbCharge = 0; this.jpLit = false;
    if (!this.multiball) return;
    const kind = this.multiball;
    this.multiball = false;
    this.sound.intensity = 0;
    if (kind === 'final') {
      this.finalT = 0;
      this.ui.message(L.TEXT.final + ' הסתיים', `${this.finalJackpot} ג׳קפוטים`, '#ff7ad9', 2.2);
      this.world.setMood(this.moodName());
      return;
    }
    if (kind === 'castle') {
      this.castleMode = false;
      this.world.fx('princess', { on: false });
      if (!this.princessSaved) this.ui.message('המולטיבול הסתיים', `${this.jackpots} ג׳קפוטים`, '#ffcf6a', 1.6);
    } else this.ui.message('המולטיבול הסתיים', '', '#7fc8ff', 1.2);
    this.world.setMood(this.moodName());
  }

  moodName() {
    if (this.rule && this.rule.champ) { if (this.time - this.stats.ballStart < 4) return `🏆 ${this.rule.name}`; }
    else if (this.rule && this.time - this.stats.ballStart < 4) return `🗓 אתגר השבוע: ${this.rule.name}`;
    if (this.multiball === 'final') return 'treasure';
    if (this.multiball === 'castle') return 'castle';
    if (this.multiball) return 'multiball';
    if (this.mult >= 3) return 'hot';
    return 'normal';
  }

  onRailExit(b, name) {
    if (!this.live || L.ramps[name].noScore) return;
    const origName = name;
    name = L.ramps[name].as || name; // a second entry of the same ramp scores as that ramp
    this.world.fx('railFlash', { rail: this.phys.rails[origName] });
    if (this.practice) {
      if ((name === 'tower' ? 'towerRamp' : name) === this.practice) { this.practiceStats.hits++; this.sound.play('jackpot'); this.world.fx('lightshow'); this.ui.message('פגיעה!', `${this.practiceStats.hits}/${this.practiceStats.tries}`, '#7fffa0', 1); }
      this.later(0.8, () => { if (this.state === 'playing' && this.practice) this.feedPractice(); });
      return;
    }
    this.ramps++;
    Missions.onEvent(this, 'ramp');
    if (name === 'orbit') Missions.onEvent(this, 'orbit');
    if (this.multiball === 'final') { this.stats.shots[name === 'tower' ? 'towerRamp' : name]++; this.finalHit(b.x, b.y); return; }
    if (name === 'orbit') {
      const v = this.addScore(25000 * this.mult, b.x, b.y);
      this.sound.play('magic'); this.advanceDwarf(); this.shot('orbit', b.x, b.y);
      if (this.multiball === 'wizard') this.wizardShot(b.x, b.y);
      if (this.castleMode) this.castleCharge();
      this.sideCombo(b, origName);
      return;
    }
    if (name === 'tower') {
      const pj = this.addScore(this.progJ, b.x, b.y - 30);
      this.ui.message('ג׳קפוט מתגבר', '+' + fmt(pj), '#ffe27a', 1.2);
      this.progJ = 25000;
      const v = this.addScore(30000 * this.mult, b.x, b.y);
      this.towerRampBoost = true;
      if (this.multiball === 'wizard') this.wizardShot(b.x, b.y);
      if (this.castleMode) this.castleCharge();
      this.advanceDwarf(); this.shot('towerRamp', b.x, b.y);
    } else {
      this.world.fx('crystal');
      if (this.castleMode && !this.jpLit) {
        this.addScore(40000 * this.mult, b.x, b.y);
        this.castleCharge(); // the jackpot isn't lit yet: this shot charges it
      } else if (this.castleMode) {
        this.jpLit = false; this.mbCharge = 0;
        this.jackpots++;
        const v = this.jackpot(250000 + 50000 * (this.jackpots - 1), b.x, b.y);
        this.ui.message(`ג׳קפוט ${this.jackpots}`, '+' + fmt(v), '#ffe27a', 1.8);
        this.sound.play('jackpot'); this.world.fx('lightshow');
        this.world.fx('burst', { x: b.x, y: b.y, color: 0xffe27a, n: 60 });
        if (this.jackpots === 3 && !this.princessSaved) {
          this.princessSaved = true;
          const p = this.addScore(1_000_000);
          this.ui.message(L.TEXT.saved, '+' + fmt(p), '#ff9ad0', 3);
          this.sound.play('treasure'); this.world.fx('lightshow'); this.achieve('princess'); this.flags.princess = true;
          this.world.fx('burst', { x: L.FX.castle[0], y: L.FX.castle[1], h: 160, color: 0xff9ad0, n: 120, speed: 3 });
        }
      } else {
        const v = this.addScore(40000 * this.mult, b.x, b.y);
        if (this.multiball === 'wizard') this.wizardShot(b.x, b.y);
      }
      this.advanceDwarf(); this.shot('crystal', b.x, b.y);
      if (++this.streak >= STREAK_RAMPS && this.streakT <= 0) {
        this.streak = 0; this.streakT = 20;
        this.ui.message(L.TEXT.streak || 'מצב כפול!', '20 שניות · כל ניקוד כפול', '#ff9a40', 2.4);
        this.sound.play('multiball'); this.world.fx('lightshow'); this.world.fx('streak', { on: true });
      }
    }
    this.sideCombo(b, origName);
  }

  // a ramp from one side right after a ramp from the other side (within 3 s) = side-to-side combo
  sideCombo(b, rampName) {
    const side = L.ramps[rampName].entry.x < L.CX ? 'L' : 'R';
    if (this.lastRampSide && this.lastRampSide !== side && this.time - this.lastRampT < SIDE_COMBO_WINDOW) {
      const v = this.jackpot(SIDE_COMBO_VALUE * this.mult, b.x, b.y - 40);
      this.ui.message('קומבו צד לצד!', '+' + fmt(v), '#9fffd8', 1.4);
      this.sound.play('jackpot'); this.world.fx('burst', { x: b.x, y: b.y, color: 0x9fffd8, n: 30 });
      this.lastRampSide = null;
    } else this.lastRampSide = side;
    this.lastRampT = this.time;
  }

  // castle multiball: any ramp or orbit charges the jackpot; once lit (2 shots) the main ramp collects it
  castleCharge() {
    if (this.jpLit) return;
    this.mbCharge = (this.mbCharge || 0) + 1;
    if (this.mbCharge >= JACKPOT_CHARGE) { this.jpLit = true; this.ui.message('ג׳קפוט דולק!', L.TEXT.crystal, '#ffe27a', 1.4); this.sound.play('magic'); }
  }

  // wizard multiball: each shot charges the jackpot; once lit (2 shots) the next ramp or the lock hole collects it
  wizardShot(x, y, hole = false) {
    if (this.jpLit) {
      this.jpLit = false; this.mbCharge = 0;
      const v = this.jackpot(WIZARD_JACKPOT, x, y);
      this.ui.message(L.TEXT.mb1Jackpot, '+' + fmt(v), '#7fc8ff', 1.6);
      this.sound.play('jackpot'); this.world.fx('lightshow');
      return;
    }
    if (hole && this.mbCharge === 0) { this.addScore(10000, x, y); }
    this.mbCharge = (this.mbCharge || 0) + 1;
    if (this.mbCharge >= JACKPOT_CHARGE) { this.jpLit = true; this.ui.message('ג׳קפוט דולק!', `רמפה או ${L.TEXT.towerHole}`, '#7fc8ff', 1.4); this.sound.play('magic'); }
  }

  // ------------------------------------------------------------------ plunger
  plungerLaunch(power) {
    const b = this.phys.balls.find((x) => x.mode === 'field' && x.x > L.FIELD.laneIn && x.y > 1150);
    this.sound.play('plunger');
    if (!b) return;
    if (!b.launched && this.skillCycleI >= 0) this.skillLock = this.skillCycleI; // skill shot: lock the bumper lit right now
    b.vy = -(950 + power * 2550) * (0.98 + rng() * 0.04);
    b.vx = 0;
  }
  laneBusy() { return this.phys.balls.some((x) => x.x > L.FIELD.laneIn && x.y > L.PLUNGER.y - 90 && x.mode === 'field'); }
  ballInLane() { return this.phys.balls.some((x) => x.mode === 'field' && x.x > L.FIELD.laneIn && x.y > L.PLUNGER.y - 62 && Math.abs(x.vy) < 60); }

  // the ball sits on (or just above) the flippers, where the player can still flip it
  onFlippers(b) {
    const [fl, fr] = L.flippers;
    return b.y > fl.y - 40 && b.x > fl.x - 30 && b.x < fr.x + 30;
  }

  // ------------------------------------------------------------------ nudge / tilt
  // side = the half of the screen that was swiped ('L' pushes the ball right, 'R' pushes it left).
  // 2 nudges within TILT_WINDOW = warning, 3 = tilt: flippers die, nothing scores, no save, no bonus.
  nudge(side) {
    if (this.state !== 'playing' || this.tilt || this.practice) return false;
    if (this.time - this.lastNudgeT < NUDGE_COOLDOWN) return false;
    this.lastNudgeT = this.time;
    this.phys.nudge(side === 'L' ? 1 : -1);
    this.world.shake = Math.max(this.world.shake || 0, 0.9);
    this.sound.play('nudge');
    this.nudges = this.nudges.filter((t) => this.time - t < TILT_WINDOW);
    this.nudges.push(this.time);
    if (this.nudges.length >= TILT_NUDGES) this.doTilt();
    else if (this.nudges.length === TILT_NUDGES - 1) { this.ui.flashFrame?.(); this.ui.message('⚠️ זהירות!', 'עוד ניעור אחד = הטיה', '#ffb347', 1.2); this.sound.play('tiltWarn'); }
    return true;
  }
  doTilt() {
    this.tilt = true; this.phys.tilted = true; this.phys.releaseFlippers();
    this.ballSave = 0; this.skillWindow = 0;
    if (this.streakT > 0) { this.streakT = 0; this.world.fx('streak', { on: false }); }
    this.ui.flashFrame?.(true);
    this.ui.message('TILT', 'הכדור אבד: בלי ניקוד ובלי בונוס', '#ff4a4a', 2.6);
    this.sound.play('tilt');
    this.world.setMood('drain');
  }
  clearTilt() { this.tilt = false; this.phys.tilted = false; this.nudges = []; this.lastNudgeT = -9; }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    this.time += dt;
    // timers
    if (this.timers.length) {
      const due = this.timers.filter((t) => t.t <= this.time);
      this.timers = this.timers.filter((t) => t.t > this.time);
      due.forEach((t) => t.fn());
    }
    // holes
    if (this.holds.length) {
      const due = this.holds.filter((h) => h.t <= this.time);
      this.holds = this.holds.filter((h) => h.t > this.time);
      due.forEach((h) => this.kickOut(h));
    }
    if (this.ballSave > 0) this.ballSave = Math.max(0, this.ballSave - dt);
    if (this.state === 'playing' && !this.practice) {
      if (this.streakT > 0) { this.streakT -= dt; if (this.streakT <= 0) { this.world.fx('streak', { on: false }); this.ui.message((L.TEXT.streak || 'מצב כפול') + ' הסתיים', '', '#ff9a40', 1.2, { minor: true }); } }
      this.progJ = Math.min(PROG_MAX, this.progJ + 400 * dt);
      Missions.update(this, dt);
      const tz = L.trapZone; // a pen the ball can loiter in: after a few seconds it is nudged out
      if (tz) {
        const inZ = this.phys.balls.find((o) => o.mode === 'field' && o.x > tz.x0 && o.x < tz.x1 && o.y > tz.y0 && o.y < tz.y1);
        this.trapT = inZ ? this.trapT + dt : 0;
        if (inZ && this.trapT > tz.after) { inZ.vx = (tz.out[0] - inZ.x) * 3; inZ.vy = Math.abs(inZ.vy) + 500; this.trapT = 0; this.world.fx('spark', { x: inZ.x, y: inZ.y, color: 0x9ff0ff, n: 16 }); }
      }
    }
    if (this.multiball === 'final' && this.state === 'playing') { this.finalT -= dt; if (this.finalT <= 0) this.endMultiball(); }
    if (this.practice && this.state === 'playing' && this.time - this.practiceFeedT > 9) this.feedPractice(); // ball wandered off
    if (this.state === 'playing' && !this.practice && !this.dailyDone && !this.dailyAlready[this.player.id] && this.challenge.done(this.dailySnapshot())) {
      this.dailyDone = true; this.dailyAlready[this.player.id] = true;
      const st = Store.completeDaily(this.player.id);
      this.ui.message('🎯 האתגר היומי הושלם!', `${this.challenge.text} · רצף ${st.streak} ימים`, '#9fffb0', 2.6);
      this.sound.play('treasure'); this.world.fx('lightshow'); this.achieve('daily');
    }
    if (this.skillWindow > 0) this.skillWindow = Math.max(0, this.skillWindow - dt);
    // skill shot: while a new ball waits on the plunger the lit bumper steps round; the release locks it
    const waiting = this.state === 'playing' && !this.practice && this.phys.balls.some((o) => o.mode === 'field' && !o.launched && o.x > L.FIELD.laneIn);
    const ci = !waiting || !L.bumpers.length ? -1 : this.skillLock >= 0 ? this.skillLock : Math.floor(this.time / SKILL_CYCLE) % L.bumpers.length;
    if (ci !== this.skillCycleI) { this.skillCycleI = ci; if (ci >= 0 || this.skillWindow <= 0) this.world.fx('skillTarget', { i: ci }); }
    // the last ball is past the flippers with nothing to save it: a short slow-motion beat and the lights dip
    if (this.state === 'playing' && !this.practice && !this.multiball && this.ballSave <= 0) {
      const fb = this.phys.balls.length === 1 && this.pendingBalls === 0 ? this.phys.balls[0] : null;
      if (fb && fb.mode === 'field' && !fb.lostFx && fb.y > L.flippers[0].y + 60 && fb.vy > 0 && fb.x < L.FIELD.laneIn) { fb.lostFx = true; this.world.fx('lost'); }
    }

    // drains & stuck balls
    for (const b of [...this.phys.balls]) {
      if (b.mode === 'field' && b.y > L.DRAIN_Y && b.x < L.FIELD.laneIn) this.drain(b);
      else if (b.mode === 'field') {
        const sp = Math.hypot(b.vx, b.vy);
        const inLane = b.x > L.FIELD.laneIn && b.y > L.PLUNGER.y - 62;
        const restingOnFlippers = this.onFlippers(b); // the player can flip it: no auto-nudge
        if (sp < 12 && !inLane && !restingOnFlippers) { b.still += dt; if (b.still > 2.2) { b.vx = (rng() - 0.5) * 600; b.vy = -500 - rng() * 300; b.still = 0; } } else b.still = 0;
        // a ball rocking back and forth in one small spot (too fast for the 'still' check) also gets a nudge
        if (inLane || restingOnFlippers || L.flippers.some((f) => Math.hypot(b.x - f.x, b.y - f.y) < f.len + 20)) b.anc = null; // the player may be holding it on a flipper
        else if (!b.anc || Math.hypot(b.x - b.anc.x, b.y - b.anc.y) > STUCK_RADIUS) b.anc = { x: b.x, y: b.y, t: this.time };
        else if (this.time - b.anc.t > STUCK_SECONDS) { b.vx = (rng() - 0.5) * 700; b.vy = -600 - rng() * 300; b.anc = null; }
      }
    }
    // rolling sound
    let maxSp = 0;
    for (const b of this.phys.balls) if (b.mode === 'field') maxSp = Math.max(maxSp, Math.hypot(b.vx, b.vy)); else if (b.mode === 'rail') maxSp = Math.max(maxSp, b.rv * 1.2);
    this.sound.setRoll(this.state === 'playing' ? maxSp : 0);

    if (this.state === 'playing') this.updateLamps();
  }

  dailySnapshot() { return { shots: this.stats.shots, flags: this.flags, score: this.score, mageDone: this.mageDone, bestCombo: this.bestCombo }; }

  drain(b) {
    this.phys.removeBall(b);
    if (this.state !== 'playing') return;
    if (this.practice) { this.later(0.5, () => { if (this.state === 'playing' && this.practice) this.feedPractice(); }); return; }
    const left = this.activeBalls();
    if (this.ballSave > 0 && !this.tilt && (left === 0 || this.multiball)) {
      this.ui.message('הכדור ניצל!', 'שוב לשיגור', '#ff8a8a', 1.4);
      this.sound.play('save');
      this.pendingBalls++;
      const respawn = () => {
        if (this.state !== 'playing') { this.pendingBalls--; return; }
        if (this.laneBusy()) { this.later(0.6, respawn); return; } // another ball is still on the plunger
        this.pendingBalls--;
        const nb = this.phys.addBall(L.PLUNGER.x, L.PLUNGER.y);
        nb.launched = true;
        if (this.multiball) this.later(0.6, () => this.plungerLaunch(0.55 + rng() * 0.1));
      };
      respawn();
      return;
    }
    if (this.multiball && left <= 1) this.endMultiball();
    if (left > 0) return;
    // end of ball: remember how it was lost
    this.stats.drains[b.outlane ? (b.outSide || (b.x < L.CX ? 'L' : 'R')) : 'center']++;
    if (this.stats.ballStart !== null) this.stats.ballTimes.push(this.time - this.stats.ballStart);
    this.sound.play('drain');
    this.world.setMood('drain');
    if (this.castleMode) { this.castleMode = false; this.world.fx('princess', { on: false }); }
    this.multiball = false; this.finalT = 0;
    const base = this.dwarfs * 5000 + this.mageDone * 15000 + this.mushroomHits * 300 + this.ramps * 4000 + this.towerLocks * 10000;
    const bonus = this.tilt ? 0 : base * this.bonusX; // a tilted ball loses its end-of-ball bonus
    this.score += bonus;
    if (!this.tilt) this.ui.bonus(bonus, this.bonusX);
    this.ramps = 0;
    Missions.onBallEnd(this);
    this.combo = 0; this.streak = 0; if (this.streakT > 0) { this.streakT = 0; this.world.fx('streak', { on: false }); }
    this.later(2.6, () => this.nextTurn());
  }

  nextTurn() {
    if (this.state !== 'playing') return; // quit / game over while the end-of-ball timer was running
    this.bonusX = 1;
    this.ballNum++;
    this.savePlayerState();
    const n = this.players.length;
    const next = (this.cur + 1) % n;
    const nextBall = this.players[next].state ? this.players[next].state.ballNum : 1;
    if (nextBall > this.maxBalls) { this.gameOver(); return; }
    const changed = next !== this.cur;
    if (changed) { this.cur = next; this.loadPlayerState(); }
    this.world.setMood('normal');
    this.newBall();
    const last = this.ballNum === this.maxBalls ? 'כדור אחרון!' : '';
    if (n > 1 && changed && this.onHandoff) this.onHandoff(this.player.name, this.ballNum, last); // full-screen 'pass the phone'
    else if (n > 1) this.ui.message(`תור של ${this.player.name}`, `כדור ${this.ballNum}${last ? ' · ' + last : ''}`, '#ffe08a', 2);
    else this.ui.message(`כדור ${this.ballNum}`, last, '#ffe08a', 1.6);
  }

  insights(st, score) { return Meta.insights(this, st, score); }

  gameOver() {
    if (this.state !== 'playing') return;
    if (this.practice) { this.state = 'over'; this.ui.practiceOver?.(this.practice, this.practiceStats); return; }
    this.savePlayerState();
    this.state = 'over';
    this.sound.play('gameover');
    this.sound.intensity = 0;
    const results = this.players.filter((p) => p.state).map((p) => {
      const st = p.state;
      const best = this.bests[p.id];
      const prev = best.score;
      const newRecord = st.score > best.score;
      best.games = (best.games || 0) + 1;
      if (newRecord) best.score = st.score;
      if (st.bestCombo > (best.combo || 0)) best.combo = st.bestCombo;
      Store.saveBest(p.id, best);
      Store.pushHistory(p.id, { t: Date.now(), score: st.score, combo: st.bestCombo, ach: [...st.gameAch], drains: st.stats.drains, shots: st.stats.shots, players: this.players.length });
      return { id: p.id, name: p.name, score: st.score, newRecord, prevBest: prev, best, combo: st.bestCombo, ach: [...st.gameAch], insights: this.insights(st, st.score) };
    });
    if (this.rule && this.rule.week) for (const r of results) Store.addWeekResult(r.name, r.score, this.rule.week);
    Store.clearSave();
    const r = results[0];
    this.ui.gameOver({ ...r, players: results.length > 1 ? [...results].sort((a, b) => b.score - a.score) : null, rule: this.rule && this.rule.week ? this.rule : null, champ: !!(this.rule && this.rule.champ), week: this.rule && this.rule.week ? Store.loadWeek(this.rule.week) : null, codes: this.rule && this.rule.week ? results.map((x) => ({ name: x.name, code: Store.resultCode(x.name, x.score, this.rule.week) })) : null });
  }

  nextGoal() { return Meta.nextGoal(this); }
  goalSub() { return Meta.goalSub(this); }

  serialize() { return Meta.serialize(this); }
  restore(sv) { return Meta.restore(this, sv); }

  updateLamps() { return Meta.updateLamps(this); }
}
