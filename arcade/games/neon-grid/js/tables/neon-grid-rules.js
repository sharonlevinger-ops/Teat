// Rules for Neon Grid: hack the grid, take down the firewall, lock balls in the CORE,
// Overdrive multiball (jackpots, super jackpot on the HYPERWIRE), the AI boss, Overload (wizard mode),
// combos, skill shot, end-of-ball bonus, extra balls and daily challenges.
// Talks to the engine only through events and the Game API (award, message, addMultiplier, addBall,
// lockBall, rideRamp, awardExtraBall, after).

const fmt = (n) => n.toLocaleString('en-US');

const LOOPS = new Set(['loop-l', 'loop-r']);
const CORE_IN = [493, 520];          // where a ball sits inside the CORE

const TILT_IGNORES = new Set(['lane', 'lanesComplete', 'bumper', 'standup', 'dropTarget', 'bankComplete', 'kickback', 'flipper', 'multiplier']);

/** A message (or other effect) a moment later, dropped if this ball has ended or another player is up. */
function later(g, s, t, fn) {
  const serial = g.ballSerial;
  g.after(t, () => { if (g.ballSerial === serial && !g.ballOver && g.rules === s) fn(); });
}

const newStats = () => ({ ramps: 0, wires: 0, hyper: 0, skill: 0, mb: 0, jackpots: 0, crashed: 0, comboMax: 0, multMax: 1, bumpers: 0, firewalls: 0, packets: 0 });
const newBallStats = () => ({ ramps: 0, wires: 0, bumpers: 0, jackpots: 0, damage: 0, drops: 0 });

export const rules = {
  init: () => ({
    fx: { core: -9, tower: -9, hit: -9, wire: -9, grid: -9, firewall: -9 },
    side: null, sideUntil: 0, skillLane: 1, skillUntil: 0, skillArmed: false,
    level: 1, stage: 'hack', hacks: 0, lockLit: false, locks: 0, pendingMB: false, mb: false,
    jackpot: 25000, jackpots: 0, superLit: false, addLit: false, addUsed: false,
    bossMax: 100, bossHP: 100, extraLit: false, extraGiven: 0, wizardUntil: 0, wizardId: 0, wizardPending: false,
    packetLit: false, bumperHits: 0,
    combo: 0, lastShot: -9, lastId: null,
    stats: newStats(), ball: newBallStats(),
  }),

  /** A game continued from a save starts at the plunger, so whatever was running is brought to rest. */
  restore(g, s) {
    if (s.mb) { s.mb = false; s.stage = 'boss'; s.bossHP = s.bossMax; } // as if the multiball had ended
    s.pendingMB = false; s.superLit = false; s.addLit = false;
    if (s.stage === 'wizard') { s.stage = 'hack'; s.hacks = 0; s.wizardUntil = 0; }
    if (s.stage === 'victory') s.wizardPending = true;                  // opens on the next launch
  },

  onEvent(g, type, d, s) {
    if (g.tilted && type === 'ramp' && d.id === 'core') { coreTilted(g, s, d.ball); return; }
    if (g.tilted && TILT_IGNORES.has(type)) return;
    if (type === 'multiplier') s.stats.multMax = Math.max(s.stats.multMax, d.value);

    switch (type) {
      case 'newBall':
        s.skillLane = Math.floor((g.rng ?? Math.random)() * 3);
        s.skillArmed = true;
        s.mb = false; s.pendingMB = false; s.combo = 0; s.ball = newBallStats(); s.side = null;
        if (s.stage === 'wizard') endWizard(g, s);
        g.lanes.forEach((l) => (l.lit = false));
        break;

      case 'rampStop':
        if (d.event === 'coreBoot') { s.fx.core = g.time; g.emit('sfx', { name: 'boot' }); break; }
        if (g.tilted) break; // tilted: no diverter, the ball rides on round the horseshoe
        if (d.event === 'coreDivert' && d.ball) g.rideRamp(d.ball, 'core', { speed: Math.max(300, d.ball.ramp?.speed ?? 600) });
        else if (d.event === 'wireDivert' && d.ball) {
          const hyper = s.mb && s.superLit;
          d.ball.superRide = hyper; // the super jackpot is paid at the end even if the multiball ends meanwhile
          g.rideRamp(d.ball, hyper ? 'wire-x' : 'wire-l', { speed: Math.max(300, d.ball.ramp?.speed ?? 600) });
          s.fx.wire = g.time;
          g.emit('sfx', { name: 'wire' });
        }
        break;

      case 'launch':
        if (s.wizardPending) g.after(0.8, () => startWizard(g, s));
        break;

      case 'ramp':
        if (d.id === 'launch') { s.skillUntil = g.time + 1.6; break; }
        if (g.tilted) break; // tilted: a ramp still rides (the ball is dead), but scores and advances nothing
        if (d.id === 'release') break;
        if (d.id === 'core') { ballInCore(g, s, d.ball); break; }
        if (d.id === 'wire-l' || d.id === 'wire-x') { wireRide(g, s, d); break; }
        if (LOOPS.has(d.id)) majorShot(g, s, d.id, d.name);
        break;

      case 'lane':
        if (d.group !== 'top') break;
        if (g.time < s.skillUntil && s.skillArmed) {
          s.skillUntil = 0; s.skillArmed = false;
          const idx = g.lanes.findIndex((l) => l.def.id === d.id);
          if (idx === s.skillLane) { s.stats.skill++; g.award(20000, 'SKILL SHOT'); g.message('SKILL SHOT!', { big: true, say: 'Skill shot!' }); g.emit('sfx', { name: 'zap' }); }
        }
        break;
      case 'flipper':
        g.rotateLanes('top', d.side === 'right' ? 1 : -1);
        break;
      case 'lanesComplete':
        if (d.group === 'pulse') { pulseComplete(g, s); break; }
        g.addMultiplier(1); g.award(2000); s.fx.grid = g.time;
        if (s.mb && s.stage !== 'wizard' && !s.addUsed && !s.addLit) {
          s.addLit = true;
          g.message('ADD-A-BALL LIT · UPLINK', { big: true });
        } else g.message(`N-E-O! ${g.multiplier}X`, { big: true });
        if (s.stage === 'boss') damage(g, s, 10);
        break;
      case 'kickback':
        g.message('SECOND CHANCE!', { big: true, say: 'Second chance!' });
        break;
      case 'bumper':
        s.bumperHits++; s.stats.bumpers++; s.ball.bumpers++;
        if (s.stage === 'wizard') g.award(1000);
        if (s.stage === 'boss' && s.bumperHits % 3 === 0) damage(g, s, 1, true);
        if (s.bumperHits % 25 === 0) { g.award(5000); g.message('VOLTAGE SURGE!', { big: true }); }
        break;

      case 'dropTarget':
        s.ball.drops++; s.fx.firewall = g.time;
        if (s.stage === 'boss') damage(g, s, 5);
        else if (s.stage === 'wizard') g.award(5000);
        break;
      case 'bankComplete':
        if (s.stage === 'firewall') firewallDown(g, s);
        else if (s.stage !== 'boss') g.message('FIREWALL BREACHED');
        break;

      case 'standup':
        if (d.id !== 'mainframe') break;
        s.fx.tower = g.time;
        mainframeHit(g, s);
        break;

      case 'multiballEnd':
        if (s.stage === 'wizard') break; // Overload runs its full time
        if (!s.mb) break;
        s.mb = false; s.superLit = false; s.addLit = false;
        g.message(s.jackpots ? `MULTIBALL OVER · ${s.jackpots} JACKPOT${s.jackpots > 1 ? 'S' : ''}` : 'MULTIBALL OVER');
        s.stage = 'boss'; s.bossHP = s.bossMax;
        later(g, s, 1.8, () => { s.fx.tower = g.time; g.emit('sfx', { name: 'glitch' }); g.message('THE AI IS AWAKE!', { big: true, say: 'Warning. The AI is awake!' }); });
        break;

      case 'drain': {
        if (s.stage === 'wizard') endWizard(g, s);
        if (g.tilted) break;
        const B = s.ball;
        const lines = [
          ['RAMPS', B.ramps, 1000], ['WIRES', B.wires, 3000], ['FIREWALL', B.drops, 500],
          ['BUMPERS', B.bumpers, 100], ['JACKPOTS', B.jackpots, 10000], ['AI DAMAGE', B.damage, 200],
        ].filter((l) => l[1] > 0);
        const base = lines.reduce((t, l) => t + l[1] * l[2], 0);
        if (base <= 0) break;
        const mult = g.multiplier;
        g.emit('bonus', { lines, base, mult, total: base * mult });
        g.award(base);
        d.delay = Math.max(d.delay, 1.2 + lines.length * 0.35 + 1.4);
        break;
      }
    }
  },
};

/** UPLINK / DOWNLINK made (or a ride that started as one): combos, quest, side alternation. */
function majorShot(g, s, id, name, { quiet = false, super: sup = false } = {}) {
  s.ball.ramps++; s.stats.ramps++;

  // combos chain by switching ramps (UPLINK <-> DOWNLINK) inside 4 s; the same ramp again starts over
  s.combo = g.time - s.lastShot < 4 && id !== s.lastId ? s.combo + 1 : 1;
  s.lastShot = g.time; s.lastId = id;
  s.stats.comboMax = Math.max(s.stats.comboMax, s.combo);
  if (s.combo >= 2) {
    const c = Math.min(6, s.combo), v = 2500 * c * c;
    g.award(v, 'COMBO');
    if (s.combo >= 3) g.message(`${s.combo}X COMBO +${fmt(v * g.multiplier)}`, { big: s.combo >= 4, say: s.combo >= 4 ? 'Super combo!' : '' });
  }

  if (s.stage === 'wizard') {
    g.award(25000 * s.level, 'OVERLOAD');
    g.message(`OVERLOAD +${fmt(25000 * s.level * g.multiplier)}`);
    s.fx.core = s.fx.tower = g.time;
    return;
  }

  if (s.mb) { if (!sup) jackpot(g, s); return; }

  // UPLINK then DOWNLINK inside 7 s opens the wire (the DOWNLINK switches onto it);
  // DOWNLINK then UPLINK is a CROSSLINK
  const other = id === 'loop-l' ? 'loop-r' : 'loop-l';
  if (id === 'loop-l' && s.side === 'loop-l' && g.time < s.sideUntil) {
    g.award(7500); s.side = null;
    g.message('CROSSLINK +' + fmt(7500 * g.multiplier), { big: true });
  } else {
    if (!quiet) g.message(name);
    s.side = other; s.sideUntil = g.time + 7;
  }
  if (s.stats.ramps === 15 && !s.extraLit && s.extraGiven < 2) { s.extraLit = true; later(g, s, 1, () => g.message('EXTRA BALL LIT · UPLINK', { big: true, say: 'Extra ball is lit' })); }

  if (s.stage === 'hack') {
    s.hacks++;
    s.fx.grid = g.time;
    if (s.hacks >= 2 + s.level) {
      s.hacks = 0; s.stage = 'firewall';
      // targets come back up only once no ball is on them (else one pops up under a ball and fires it off)
      g.dropBanks.forEach((b) => g._tryResetBank(b));
      g.award(10000 * s.level);
      later(g, s, 0.9, () => g.message('GRID HACKED! FIREWALL ONLINE', { big: true, say: 'Grid hacked. Firewall online!' }));
    }
  } else if (s.stage === 'boss') damage(g, s, 12);
}

function firewallDown(g, s) {
  s.stage = 'lock'; s.lockLit = true; s.locks = 0; s.fx.firewall = g.time; s.fx.core = g.time;
  s.stats.firewalls++;
  g.award(5000, 'FIREWALL');
  g.emit('sfx', { name: 'glitch' });
  g.message('FIREWALL DOWN! LOCK IS LIT', { big: true, say: 'Firewall down. Lock is lit!' });
}

function mainframeHit(g, s) {
  if (s.packetLit) {
    s.packetLit = false; s.stats.packets++;
    g.award(15000); g.addMultiplier(1);
    g.emit('sfx', { name: 'zap' });
    g.message(`PACKET CAPTURED! ${g.multiplier}X`, { big: true, say: 'Packet captured!' });
  }
  if (s.stage === 'boss') { damage(g, s, 15); g.emit('sfx', { name: 'glitch' }); return; }
  if (s.stage === 'wizard') { g.award(25000 * s.level, 'OVERLOAD'); return; }
  if (s.stage === 'firewall') {
    // the mainframe can crack the firewall too: each hit knocks down a standing target
    const t = g.dropBanks[0]?.targets.find((x) => !x.down);
    if (t) { g._onHit('drop', t.seg, 999); }
    return;
  }
  if (!s.packetLit) g.message('MAINFRAME');
}

/** A ball dropped into the CORE: extra ball, lock, or (third) the multiball eruption. */
function ballInCore(g, s, ball) {
  s.fx.core = g.time;
  majorShot(g, s, 'loop-l', 'UPLINK', { quiet: true });
  if (s.extraLit && !s.pendingMB) {
    s.extraLit = false; s.extraGiven++;
    g.awardExtraBall();
    g.message('EXTRA BALL!', { big: true, say: 'Extra ball!' });
    if (!(s.stage === 'lock' && s.lockLit)) { release(g, s, ball, 0.8); return; }
  }
  if (s.stage === 'lock' && s.lockLit) {
    if (s.locks < 2) {
      s.locks++;
      g.emit('sfx', { name: 'lock' });
      g.message(`CORE LOCKED ${s.locks}/2`, { big: true, say: 'Core locked' });
      if (ball) g.lockBall(ball);
      return;
    }
    // third: OVERDRIVE multiball, the CORE fires all three down the wire
    s.locks = 0; s.lockLit = false; s.mb = true; s.jackpots = 0; s.superLit = false; s.jackpot = 25000 * s.level;
    s.addLit = false; s.addUsed = false; s.stats.mb++;
    g.message('OVERDRIVE MULTIBALL!', { big: true, say: 'Overdrive multiball!' });
    g.ballSave = Math.max(g.ballSave, 12);
    erupt(g, s, ball);
    return;
  }
  release(g, s, ball, 0.4);
}

/** The CORE lets a ball out of its bottom, down the S-wire. */
function release(g, s, ball, delay = 0.3) {
  if (!ball) return;
  g.emit('sfx', { name: 'release' });
  g.rideRamp(ball, 'release', { delay, speed: 520 });
}

function erupt(g, s, ball) {
  s.fx.core = g.time;
  g.emit('sfx', { name: 'release' });
  if (ball) g.rideRamp(ball, 'release', { delay: 0.5, speed: 560 });
  for (const t of [1.1, 1.7]) g.after(t, () => {
    if (s.mb && !g.tilted && g.rules === s && g.state === 'playing') { s.fx.core = g.time; coreBall(g); }
  });
}

/** A new ball out of the CORE (multiball, add-a-ball, Overload). */
function coreBall(g) {
  const b = g.addBall(CORE_IN[0], CORE_IN[1], 0, 0);
  g.rideRamp(b, 'release', { speed: 560 });
  return b;
}

/** Tilted on the way into the CORE: nothing locks, the ball comes straight back out. */
function coreTilted(g, s, ball) {
  if (s.pendingMB) s.pendingMB = false;
  if (ball) g.rideRamp(ball, 'release', { delay: 0.3, speed: 520 });
}

function wireRide(g, s, d) {
  s.fx.wire = g.time;
  s.ball.wires++; s.stats.wires++;
  const sup = d.id === 'wire-x' && !!d.ball?.superRide;
  if (d.ball) d.ball.superRide = false;
  majorShot(g, s, 'loop-r', 'DOWNLINK', { quiet: true, super: sup });
  if (d.id === 'wire-x') {
    s.stats.hyper++;
    if (sup) {
      s.superLit = false; s.ball.jackpots++; s.stats.jackpots++;
      const v = s.jackpot * 3;
      g.award(v, 'SUPER JACKPOT');
      g.emit('sfx', { name: 'zap' }); g.emit('sfx', { name: 'crash' });
      g.message(`SUPER JACKPOT ${fmt(v * g.multiplier)}`, { big: true, say: 'Super jackpot!' });
      s.fx.core = s.fx.tower = g.time;
    } else g.message('HYPERWIRE!', { big: true, say: 'Hyperwire!' });
    return;
  }
  if (s.mb || s.stage === 'wizard') return;
  g.award(10000, 'DATA STREAM');
  s.packetLit = true;
  g.message('DATA STREAM · PACKET LIT AT THE MAINFRAME', { big: true, say: 'Data stream!' });
}

function jackpot(g, s) {
  s.jackpots++; s.stats.jackpots++; s.ball.jackpots++;
  g.award(s.jackpot, 'JACKPOT');
  g.message(`JACKPOT ${fmt(s.jackpot * g.multiplier)}`, { big: true, say: 'Jackpot!' });
  g.emit('sfx', { name: 'zap' });
  s.fx.core = g.time;
  if (s.addLit) {
    s.addLit = false; s.addUsed = true;
    later(g, s, 1.0, () => {
      if (!s.mb) return;
      s.fx.core = g.time; g.emit('sfx', { name: 'release' });
      coreBall(g);
      g.ballSave = Math.max(g.ballSave, 5);
      g.message('ADD-A-BALL!', { big: true });
    });
  }
  s.jackpot += 5000 * s.level;
  if (s.jackpots % 3 === 0 && !s.superLit) {
    s.superLit = true;
    later(g, s, 1.4, () => g.message('SUPER JACKPOT LIT · DOWNLINK', { big: true, say: 'Super jackpot is lit' }));
  }
}

/** PULSE complete: relight a used kickback (left first), else a SURGE bonus. In a tournament only N-E-O relights them. */
function pulseComplete(g, s) {
  s.fx.pulse = g.time;
  const k = g.tournament ? null : g.kickbacks.find((x) => !x.lit);
  if (k) {
    k.lit = true; k.flash = 0.8; g._saveKicks?.();
    g.award(2500);
    g.message(`KICKBACK ${k.def.id === 'kickL' ? 'LEFT' : 'RIGHT'} RELIT`, { big: true, say: 'Kickback relit' });
  } else {
    g.award(5000 * s.level, 'SURGE');
    g.message(`PULSE SURGE +${fmt(5000 * s.level * g.multiplier)}`, { big: true });
  }
  g.emit('sfx', { name: 'zap' });
  if (s.stage === 'boss') damage(g, s, 8);
}

function damage(g, s, n, quiet = false) {
  if (s.stage !== 'boss' || n <= 0) return;
  s.bossHP = Math.max(0, s.bossHP - n);
  s.ball.damage += n;
  s.fx.tower = g.time; s.fx.hit = g.time;
  if (s.bossHP > 0) { if (!quiet) g.message(`AI −${n}`); return; }
  s.stats.crashed++;
  const v = 100000 * s.level;
  g.award(v, 'SYSTEM CRASHED');
  g.emit('sfx', { name: 'crash' });
  g.message(`SYSTEM CRASHED! +${fmt(v * g.multiplier)}`, { big: true, say: 'System crashed!' });
  if (s.extraGiven < 2 && !s.extraLit) { s.extraLit = true; later(g, s, 2.2, () => g.message('EXTRA BALL LIT · UPLINK', { big: true, say: 'Extra ball is lit' })); }
  s.level++;
  s.bossMax = 100 + 40 * (s.level - 1);
  s.bossHP = s.bossMax;
  if (s.stats.crashed >= 2) {
    s.stage = 'victory';
    g.after(3.6, () => startWizard(g, s));
  } else { s.stage = 'hack'; s.hacks = 0; }
}

const ballInPlay = (g) => g.balls.some((b) => b.mode !== 'plunger' && b.mode !== 'gone');

function startWizard(g, s) {
  if (s.stage !== 'victory') return;
  if (g.state !== 'playing' || g.rules !== s || !ballInPlay(g) || g.tilted) { s.wizardPending = true; return; }
  s.wizardPending = false;
  s.stage = 'wizard';
  s.wizardUntil = g.time + 30;
  const id = ++s.wizardId;
  g.message('OVERLOAD!', { big: true, say: 'Overload!' });
  g.emit('sfx', { name: 'release' });
  g.ballSave = Math.max(g.ballSave, 10);
  s.fx.core = g.time;
  coreBall(g);
  g.after(30, () => { if (s.stage === 'wizard' && s.wizardId === id) endWizard(g, s); });
}

function endWizard(g, s) {
  s.stage = 'hack'; s.hacks = 0; s.wizardUntil = 0;
  g.message('SYSTEM REBOOTED');
}

/** One-line quest status shown under the HUD (null hides it). */
export function status(g, s) {
  if (!s) return null;
  const combo = g.time - s.lastShot < 4 && s.combo >= 2 ? s.combo : 0;
  let text, hp = null, tone = '';
  if (s.stage === 'wizard') { text = `⚡ OVERLOAD · ${Math.max(0, Math.ceil(s.wizardUntil - g.time))}s`; tone = 'gold'; }
  else if (s.mb && s.addLit) { text = '➕ ADD-A-BALL · JACKPOT ON A RAMP'; tone = 'fire'; }
  else if (s.mb) { text = s.superLit ? '⚡ SUPER JACKPOT · DOWNLINK → HYPERWIRE' : `⚡ JACKPOT ON EITHER RAMP · ${fmt(s.jackpot * g.multiplier)}`; tone = 'fire'; }
  else if (s.stage === 'hack') text = `💻 HACK THE GRID · RAMPS ${s.hacks}/${2 + s.level}`;
  else if (s.stage === 'firewall') { const up = g.dropBanks[0]?.targets.filter((t) => !t.down).length ?? 0; text = `🧱 TAKE DOWN THE FIREWALL · ${3 - up}/3`; }
  else if (s.stage === 'lock') text = s.locks < 2 ? `🔒 LOCK LIT · UPLINK INTO THE CORE ${s.locks}/2` : '🔒 MULTIBALL READY · UPLINK';
  else if (s.stage === 'victory') { text = '🤖 SYSTEM CRASHED · OVERLOAD INCOMING…'; tone = 'gold'; }
  else if (s.stage === 'boss') { text = `🤖 CRASH THE AI · ${s.bossHP}/${s.bossMax}`; hp = s.bossHP / s.bossMax; tone = 'dragon'; }
  if (s.packetLit && !s.mb && s.stage !== 'wizard') text += ' · 📦 MAINFRAME';
  if (s.extraLit && !s.mb) text += ' · ⭐ EXTRA BALL';
  return { text, hp, combo, tone, level: s.level };
}

export const challenges = [
  { id: 'wires3', en: '3 WIRE RIDES IN ONE GAME', text: 'רכבו על המסילה 3 פעמים במשחק אחד', done: (g, s) => (s?.stats?.wires ?? 0) >= 3 },
  { id: 'skill', en: 'HIT A SKILL SHOT', text: 'קלעו Skill Shot', done: (g, s) => (s?.stats?.skill ?? 0) >= 1 },
  { id: 'mb', en: 'START OVERDRIVE MULTIBALL', text: 'הפעילו Overdrive Multiball', done: (g, s) => (s?.stats?.mb ?? 0) >= 1 },
  { id: 'jackpot', en: 'SCORE A JACKPOT', text: 'השיגו Jackpot', done: (g, s) => (s?.stats?.jackpots ?? 0) >= 1 },
  { id: 'ai', en: 'CRASH THE AI', text: 'הפילו את ה-AI', done: (g, s) => (s?.stats?.crashed ?? 0) >= 1 },
  { id: 'score300', en: 'SCORE 300,000 IN ONE GAME', text: 'צברו 300,000 נקודות במשחק אחד', done: (g) => (g?.score ?? 0) >= 300000 },
  { id: 'combo4', en: 'A 4-SHOT COMBO', text: 'בצעו קומבו של 4 זריקות', done: (g, s) => (s?.stats?.comboMax ?? 0) >= 4 },
  { id: 'mult4', en: 'REACH 4X MULTIPLIER', text: 'הגיעו למכפיל 4X', done: (g, s) => (s?.stats?.multMax ?? 0) >= 4 },
  { id: 'firewall2', en: 'TAKE DOWN THE FIREWALL TWICE', text: 'הפילו את ה-FIREWALL פעמיים במשחק אחד', done: (g, s) => (s?.stats?.firewalls ?? 0) >= 2 },
  { id: 'packet', en: 'CAPTURE A DATA PACKET', text: 'תפסו Data Packet ב-MAINFRAME', done: (g, s) => (s?.stats?.packets ?? 0) >= 1 },
];
