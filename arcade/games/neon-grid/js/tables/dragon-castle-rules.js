// Rules for Dragon & Castle: the quest (stages), multiball, jackpots, combos,
// dragon battle, wizard mode, end-of-ball bonus, extra balls and daily challenges.
// Everything here talks to the engine only through events and the Game API
// (award, message, addMultiplier, addBall, lockBall, awardExtraBall, after).

const fmt = (n) => n.toLocaleString('en-US');

// shots that count as "major" (combos, quest progress, dragon damage)
const MAJOR = { drawbridge: 20, treasury: 20, 'bumpers-ramp': 10, castle: 15, 'loop-l': 30, 'loop-r': 30 };
const CASTLE_EXIT = [495, 650];

const TILT_IGNORES = new Set(['ramp', 'lane', 'lanesComplete', 'bumper', 'orbit', 'saucer', 'kickback', 'flipper', 'multiplier']);

/** A message (or other effect) a moment later, dropped if this ball has ended or another player is up. */
function later(g, s, t, fn) {
  const serial = g.ballSerial;
  g.after(t, () => { if (g.ballSerial === serial && !g.ballOver && g.rules === s) fn(); });
}

const newStats = () => ({ loops: 0, skill: 0, mb: 0, jackpots: 0, slain: 0, comboMax: 0, multMax: 1, castles: 0, bumpers: 0 });
const newBallStats = () => ({ ramps: 0, loops: 0, castles: 0, bumpers: 0, jackpots: 0, damage: 0 });

export const rules = {
  init: () => ({
    fx: { dragon: -9, castle: -9, battle: -9, hit: -9 },
    treasureLit: false, side: null, sideUntil: 0, bumperHits: 0, skillLane: 1, skillUntil: 0, skillArmed: false,
    // quest
    level: 1, stage: 'gates', gates: 0, locks: 0, mb: false, jackpot: 25000, jackpots: 0, superLit: false,
    dragonMax: 80, dragonHP: 80, extraLit: false, extraGiven: 0, wizardUntil: 0, wizardId: 0,
    // castle drawbridge: raised for the siege until a DRAWBRIDGE shot lowers it
    bridgeUp: false, bridgeOpenUntil: 0, bridgeHits: 0, pendingMB: false, lastBumpSay: -99,
    // multiball add-a-ball: complete the top lanes to light it, collect with a castle jackpot (once per multiball)
    addLit: false, addUsed: false,
    // combos
    combo: 0, lastShot: -9,
    stats: newStats(), ball: newBallStats(),
  }),

  /** A game continued from a save starts at the plunger, so whatever was running is brought to rest. */
  restore(g, s) {
    if (s.pendingMB) { s.pendingMB = false; s.mb = false; s.locks = 2; }          // the multiball is ready to start again
    else if (s.mb) { s.mb = false; s.stage = 'dragon'; s.dragonHP = s.dragonMax; s.bridgeUp = false; } // as if it had ended
    s.superLit = false; s.addLit = false;
    if (s.stage === 'wizard') { s.stage = 'gates'; s.gates = 0; s.wizardUntil = 0; }
    if (s.stage === 'victory') s.wizardPending = true;                              // opens on the next launch
  },

  onEvent(g, type, d, s) {
    // TILT: the ball is dead until it drains. Shots still happen physically, but nothing advances
    // (no locks, multiball, extra ball, dragon damage, skill shot, combos, lanes).
    if (g.tilted && type === 'ramp' && d.id === 'well') { wellTilted(g, s, d.ball); return; }
    if (g.tilted && TILT_IGNORES.has(type)) return;
    if (type === 'bumper' || (type === 'ramp' && d.id === 'drawbridge')) s.fx.dragon = g.time;
    if (type === 'ramp' && (d.id === 'castle' || d.id === 'treasury')) s.fx.castle = g.time;
    if (type === 'lanesComplete' || type === 'multiplier' || type === 'kickback') s.fx.battle = g.time;
    if (type === 'multiplier') s.stats.multMax = Math.max(s.stats.multMax, d.value);

    switch (type) {
      case 'newBall':
        s.skillLane = Math.floor((g.rng ?? Math.random)() * 3);
        s.skillArmed = true;
        s.mb = false; s.pendingMB = false; s.combo = 0; s.ball = newBallStats();
        if (s.stage === 'wizard') endWizard(g, s);
        g.lanes.forEach((l) => (l.lit = false));
        break;

      case 'rampStop': {
        const shut = s.bridgeUp && s.stage === 'siege' && !s.mb && !(g.time < s.bridgeOpenUntil);
        if (d.event === 'castleGate' || (d.event === 'lowerBridge' && g.tilted)) {
          s.fx.castle = g.time;                                 // the gate blazes as the castle lets the ball out
          if (shut) s.bridgeOpenUntil = g.time + 1.5;           // the bridge swings down just to let it out
        } else if (d.event === 'lowerBridge') {
          lowerBridge(g, s);
        } else if (d.event === 'bridgeBump' && !g.tilted) {
          g.award(500);
          const say = g.time - s.lastBumpSay > 6; if (say) s.lastBumpSay = g.time;
          g.message('THE BRIDGE IS UP · SHOOT THE DRAWBRIDGE', { say: say ? 'The bridge is up!' : '' });
        }
        break;
      }

      case 'launch':
        if (s.wizardPending) g.after(0.8, () => startWizard(g, s));
        break;

      case 'ramp':
        if (d.id === 'launch') { s.skillUntil = g.time + 1.6; break; }
        if (d.id === 'well') { ballInWell(g, s, d.ball); break; }
        majorShot(g, s, d);
        break;

      case 'lane':
        if (g.time < s.skillUntil && s.skillArmed) {
          s.skillUntil = 0; s.skillArmed = false; // only the first lane after the plunge counts
          const idx = g.lanes.findIndex((l) => l.def.id === d.id);
          if (idx === s.skillLane) { s.stats.skill++; g.award(20000, 'SKILL SHOT'); g.message('SKILL SHOT!', { big: true, say: 'Skill shot!' }); }
        }
        break;
      case 'flipper':
        g.rotateLanes('top', d.side === 'right' ? 1 : -1);
        break;
      case 'lanesComplete':
        g.addMultiplier(1); g.award(2000);
        if (s.mb && s.stage !== 'wizard' && !s.addUsed && !s.addLit) {
          s.addLit = true;
          g.message('ADD-A-BALL LIT AT THE CASTLE', { big: true });
        } else g.message(`FIRE! ${g.multiplier}X`, { big: true });
        if (s.stage === 'dragon') damage(g, s, 10);
        break;
      case 'kickback':
        g.message('SECOND CHANCE!', { big: true, say: 'Second chance!' });
        break;
      case 'bumper':
        s.bumperHits++; s.stats.bumpers++; s.ball.bumpers++;
        if (s.stage === 'wizard') g.award(1000);
        if (s.stage === 'dragon' && s.bumperHits % 3 === 0) damage(g, s, 1, true);
        if (s.bumperHits % 25 === 0) { g.award(5000); g.message('DRAGON FIRE!', { big: true }); }
        break;

      case 'multiballEnd':
        s.bridgeUp = false;
        if (s.stage === 'wizard') break; // the hoard runs its full 30 s, even down to one ball (ends on drain)
        if (!s.mb) break;
        s.mb = false;
        g.message(s.jackpots ? `MULTIBALL OVER · ${s.jackpots} JACKPOT${s.jackpots > 1 ? 'S' : ''}` : 'MULTIBALL OVER');
        s.stage = 'dragon'; s.dragonHP = s.dragonMax; s.addLit = false;
        later(g, s, 1.8, () => { g.emit('sfx', { name: 'roar' }); g.message('THE DRAGON AWAKES!', { big: true, say: 'The dragon awakes!' }); });
        break;

      case 'drain': {
        if (s.stage === 'wizard') endWizard(g, s);
        if (g.tilted) break;
        const B = s.ball;
        const lines = [
          ['RAMPS', B.ramps, 1000], ['DRAGON LOOPS', B.loops, 5000], ['CASTLE', B.castles, 2000],
          ['BUMPERS', B.bumpers, 100], ['JACKPOTS', B.jackpots, 10000], ['DRAGON DAMAGE', B.damage, 200],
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

function majorShot(g, s, d) {
  const id = d.id, loop = id === 'loop-l' || id === 'loop-r';
  // per-ball / per-game tallies
  if (id === 'castle') { s.ball.castles++; s.stats.castles++; }
  else if (loop) { s.ball.loops++; s.stats.loops++; }
  else s.ball.ramps++;

  // combo: major shots chained within 4 s
  s.combo = g.time - s.lastShot < 4 ? s.combo + 1 : 1;
  s.lastShot = g.time;
  s.stats.comboMax = Math.max(s.stats.comboMax, s.combo);
  if (s.combo >= 2) {
    // grows with the square of the chain (2: 10k, 3: 22.5k, 4: 40k, 5: 62.5k, 6+: 90k): worth the risk
    const c = Math.min(6, s.combo), v = 2500 * c * c;
    g.award(v, 'COMBO');
    if (s.combo >= 3) g.message(`${s.combo}X COMBO +${fmt(v * g.multiplier)}`, { big: s.combo >= 4, say: s.combo >= 4 ? 'Super combo!' : '' });
  }

  // wizard mode: every shot is a fortune
  if (s.stage === 'wizard') {
    g.award(25000 * s.level, "DRAGON'S HOARD");
    g.message(`HOARD +${fmt(25000 * s.level * g.multiplier)}`);
    s.fx.castle = s.fx.dragon = g.time;
    return;
  }

  if (s.mb) { multiballShot(g, s, d, loop); return; }

  if (id === 'castle') castleShot(g, s, d);
  else if (loop) {
    s.fx.dragon = g.time; s.fx.castle = g.time;
    if (s.stats.loops === 5 && !s.extraLit && s.extraGiven < 2) { s.extraLit = true; g.message('EXTRA BALL LIT AT THE CASTLE', { big: true, say: 'Extra ball is lit' }); }
    else if (s.stats.loops % 3 === 0) { g.addMultiplier(1); g.message(`DRAGON LOOP! ${g.multiplier}X`, { big: true, say: 'Dragon loop!' }); }
    else g.message('DRAGON LOOP!', { big: true });
  } else if (id === 'bumpers-ramp') g.message('BUMPERS');
  else if (id === 'drawbridge' && s.bridgeUp && s.stage === 'siege') {
    lowerBridge(g, s);
    s.side = 'treasury'; s.sideUntil = g.time + 7;
  } else if (id === 'treasury' && s.bridgeUp && s.stage === 'siege') {
    // the easier way in: two TREASURY shots break the bridge chains
    s.bridgeHits++;
    if (s.bridgeHits >= 2) lowerBridge(g, s, 'CHAINS BROKEN! LOCK IS LIT');
    else g.message('TREASURY · 1 MORE TO BREAK THE CHAINS', { big: true });
    s.side = 'drawbridge'; s.sideUntil = g.time + 7;
  } else {
    // drawbridge -> treasury (or back) inside 7 s lights the treasure in the castle
    const other = id === 'drawbridge' ? 'treasury' : 'drawbridge';
    if (s.side === id && g.time < s.sideUntil) {
      g.award(10000); s.treasureLit = true; s.side = null;
      g.message('DRAGON COMBO · TREASURE LIT', { big: true, say: 'Dragon combo!' });
    } else {
      g.message(d.name);
      s.side = other; s.sideUntil = g.time + 7;
    }
  }

  if (s.stage === 'gates') {
    s.gates++;
    const need = 2 + s.level;
    if (s.gates >= need) {
      s.gates = 0; s.stage = 'siege';
      s.bridgeUp = true; s.bridgeOpenUntil = 0; s.bridgeHits = 0; s.fx.bridge = g.time; // the castle pulls up its drawbridge
      g.award(10000 * s.level);
      later(g, s, 0.9, () => g.message('GATES BROKEN! LOWER THE DRAWBRIDGE', { big: true, say: 'The gates are broken. Lower the drawbridge!' }));
    }
  } else if (s.stage === 'dragon' && MAJOR[id]) damage(g, s, MAJOR[id]);
}

function lowerBridge(g, s, text = 'DRAWBRIDGE DOWN! LOCK IS LIT') {
  s.bridgeUp = false; s.bridgeHits = 0; s.fx.bridge = g.time; s.fx.castle = g.time;
  g.emit('sfx', { name: 'bridge' }); // chains, then the plank lands
  g.award(5000, 'DRAWBRIDGE');
  g.message(text, { big: true, say: 'The drawbridge is down. Lock is lit!' });
}

function castleShot(g, s, d) {
  if (s.stage === 'siege' && s.bridgeUp) {
    // (normally the ball already turned back at the raised bridge; this covers any other way in)
    g.message('THE BRIDGE IS UP · SHOOT THE DRAWBRIDGE');
    return;
  }
  if (s.extraLit) {
    s.extraLit = false; s.extraGiven++;
    g.awardExtraBall();
    g.message('EXTRA BALL!', { big: true, say: 'Extra ball!' });
  }
  if (s.treasureLit) { s.treasureLit = false; g.award(15000); g.addMultiplier(1); g.message(`TREASURE! ${g.multiplier}X`, { big: true, say: 'Treasure!' }); }

  if (s.stage !== 'siege') { if (!s.extraLit) g.message('CASTLE'); return; }
  if (s.locks < 2) {
    s.locks++;
    // the locked ball rolls down the plank, round the walkway and drops into the dungeon well
    if (d.ball && g.rideRamp(d.ball, 'well', { delay: 0.35 })) d.ball.lockN = s.locks;
    else g.message(`BALL ${s.locks} LOCKED`, { big: true, say: `Ball ${s.locks} locked` });
    return;
  }
  // third castle shot: CASTLE SIEGE multiball
  s.locks = 0; s.mb = true; s.jackpots = 0; s.superLit = false; s.jackpot = 25000 * s.level; s.addLit = false; s.addUsed = false;
  s.stats.mb++;
  g.message('CASTLE SIEGE MULTIBALL!', { big: true, say: 'Multiball!' });
  g.ballSave = Math.max(g.ballSave, 12);
  // the shot ball joins the locked ones in the well, which then erupts with all three
  if (d.ball && g.rideRamp(d.ball, 'well', { delay: 0.35 })) { s.pendingMB = true; return; }
  erupt(g, s);
}

/** Multiball: the dungeon well throws the balls back out onto the castle walkway. */
function erupt(g, s, ball) {
  s.pendingMB = false; s.fx.well = g.time; s.fx.castle = g.time;
  g.emit('sfx', { name: 'rumble' });
  if (ball) { ball.vx = -40; ball.vy = 360; }
  for (const [t, vx] of [[0.35, -90], [0.75, 90]]) g.after(t, () => {
    if (s.mb && !g.tilted && g.rules === s) { s.fx.well = g.time; g.addBall(CASTLE_EXIT[0], CASTLE_EXIT[1], vx, 360); }
  });
}

/** Tilted on the way into the well: the lock (or the multiball) is lost and the ball rolls back out. */
function wellTilted(g, s, ball) {
  if (ball) { ball.vx = -40; ball.vy = 360; }
  if (s.pendingMB) { s.pendingMB = false; s.mb = false; s.locks = 2; } // the siege is still ready to start again
  else if (ball?.lockN) s.locks = Math.max(0, ball.lockN - 1);
  if (ball) ball.lockN = 0;
}

/** A ball has dropped into the well: locked, or (third shot) the multiball eruption. */
function ballInWell(g, s, ball) {
  s.fx.well = g.time;
  if (s.pendingMB) { erupt(g, s, ball); return; }
  const n = ball?.lockN || s.locks;
  if (ball) g.lockBall(ball);
  g.message(`BALL ${n} LOCKED`, { big: true, say: `Ball ${n} locked` });
}

function multiballShot(g, s, d, loop) {
  const id = d.id;
  if (id === 'castle') {
    if (s.extraLit) { s.extraLit = false; s.extraGiven++; g.awardExtraBall(); g.message('EXTRA BALL!', { big: true, say: 'Extra ball!' }); }
    s.jackpots++; s.stats.jackpots++; s.ball.jackpots++;
    g.award(s.jackpot, 'JACKPOT');
    g.message(`JACKPOT ${fmt(s.jackpot * g.multiplier)}`, { big: true, say: 'Jackpot!' });
    g.emit('sfx', { name: 'coins' });
    if (s.addLit) {
      // add-a-ball: the well throws out one more
      s.addLit = false; s.addUsed = true;
      later(g, s, 1.2, () => {
        if (!s.mb) return;
        s.fx.well = g.time; g.emit('sfx', { name: 'rumble' });
        g.addBall(CASTLE_EXIT[0], CASTLE_EXIT[1], -60, 360);
        g.ballSave = Math.max(g.ballSave, 5);
        g.message('ADD-A-BALL!', { big: true });
      });
    }
    s.jackpot += 5000 * s.level;
    s.fx.castle = g.time; s.fx.battle = g.time;
    if (s.jackpots % 3 === 0) { s.superLit = true; later(g, s, 1.4, () => g.message('SUPER JACKPOT LIT · DRAGON LOOP', { big: true, say: 'Super jackpot is lit' })); }
  } else if (loop && s.superLit) {
    s.superLit = false; s.ball.jackpots++; s.stats.jackpots++;
    const v = s.jackpot * 3;
    g.award(v, 'SUPER JACKPOT');
    g.emit('sfx', { name: 'coins' }); g.emit('sfx', { name: 'roar' });
    g.message(`SUPER JACKPOT ${fmt(v * g.multiplier)}`, { big: true, say: 'Super jackpot!' });
    s.fx.dragon = s.fx.castle = s.fx.battle = g.time;
  } else {
    // every other shot scores double during multiball
    g.award(MAJOR[id] ? 5000 : 1500);
    g.message(`${d.name} ×2`);
  }
}

function damage(g, s, n, quiet = false) {
  if (s.stage !== 'dragon' || n <= 0) return;
  s.dragonHP = Math.max(0, s.dragonHP - n);
  s.ball.damage += n;
  s.fx.dragon = g.time; s.fx.hit = g.time;
  if (s.dragonHP > 0) { if (!quiet) g.message(`DRAGON −${n}`); return; }
  // slain!
  s.stats.slain++;
  const v = 100000 * s.level;
  g.award(v, 'DRAGON SLAIN');
  g.emit('sfx', { name: 'roar' });
  g.message(`DRAGON SLAIN! +${fmt(v * g.multiplier)}`, { big: true, say: 'The dragon is slain!' });
  s.fx.battle = s.fx.castle = g.time;
  if (s.extraGiven < 2 && !s.extraLit) { s.extraLit = true; later(g, s, 2, () => g.message('EXTRA BALL LIT AT THE CASTLE', { big: true, say: 'Extra ball is lit' })); }
  s.level++;
  s.dragonMax = 80 + 40 * (s.level - 1);
  // the next dragon's HP is ready right away, so the HUD never shows 0/max
  s.dragonHP = s.dragonMax;
  if (s.stats.slain >= 2) {
    // from the second dragon on, every dragon opens the hoard: a short 'victory' beat (no damage, no quest) first
    s.stage = 'victory';
    g.after(3.6, () => startWizard(g, s));
  } else { s.stage = 'gates'; s.gates = 0; }
}

const ballInPlay = (g) => g.balls.some((b) => b.mode !== 'plunger' && b.mode !== 'gone');

function startWizard(g, s) {
  if (s.stage !== 'victory') return;
  // no ball in play (it drained during the victory beat) or another player is up (Pass & Play):
  // the hoard opens on this player's next launch instead
  if (g.state !== 'playing' || g.rules !== s || !ballInPlay(g) || g.tilted) { s.wizardPending = true; return; }
  s.wizardPending = false;
  s.stage = 'wizard';
  s.wizardUntil = g.time + 30;
  const id = ++s.wizardId;
  g.message("DRAGON'S HOARD!", { big: true, say: "Wizard mode! The dragon's hoard!" });
  g.emit('sfx', { name: 'coins' });
  g.ballSave = Math.max(g.ballSave, 10);
  s.fx.well = g.time;
  g.addBall(CASTLE_EXIT[0], CASTLE_EXIT[1], 0, 360);
  g.after(30, () => { if (s.stage === 'wizard' && s.wizardId === id) endWizard(g, s); });
}

function endWizard(g, s) {
  s.stage = 'gates'; s.gates = 0; s.wizardUntil = 0;
  g.message('THE HOARD IS SEALED');
}

/** One-line quest status shown under the HUD (null hides it). */
export function status(g, s) {
  if (!s) return null;
  const combo = g.time - s.lastShot < 4 && s.combo >= 2 ? s.combo : 0;
  let text, hp = null, tone = '';
  if (s.stage === 'wizard') { text = `💰 DRAGON'S HOARD · ${Math.max(0, Math.ceil(s.wizardUntil - g.time))}s`; tone = 'gold'; }
  else if (s.mb && s.addLit) { text = '➕ ADD-A-BALL · JACKPOT AT THE CASTLE'; tone = 'fire'; }
  else if (s.mb) { text = s.superLit ? '🔥 SUPER JACKPOT · DRAGON LOOP' : `🔥 JACKPOT AT THE CASTLE · ${fmt(s.jackpot * g.multiplier)}`; tone = 'fire'; }
  else if (s.stage === 'gates') text = `⚔ STORM THE GATES · SHOTS ${s.gates}/${2 + s.level}`;
  else if (s.stage === 'siege' && s.bridgeUp) text = `🌉 DRAWBRIDGE OR 2× TREASURY${s.bridgeHits ? ` (${s.bridgeHits}/2)` : ''}`;
  else if (s.stage === 'siege') text = s.locks < 2 ? `🏰 LOCK LIT · SHOOT THE CASTLE ${s.locks}/2` : '🏰 MULTIBALL READY · CASTLE';
  else if (s.stage === 'victory') { text = "🐉 DRAGON SLAIN · THE HOARD OPENS…"; tone = 'gold'; }
  else if (s.stage === 'dragon') { text = `🐉 SLAY THE DRAGON · ${s.dragonHP}/${s.dragonMax}`; hp = s.dragonHP / s.dragonMax; tone = 'dragon'; }
  if (s.extraLit && !s.mb) text += ' · ⭐ EXTRA BALL';
  return { text, hp, combo, tone, level: s.level };
}

/** Daily challenges: three are picked per day; each is checked against the current game.
 *  `en` is the short English title (HUD toast), `text` the Hebrew line (menu panel). */
export const challenges = [
  { id: 'loops3', en: '3 DRAGON LOOPS IN ONE GAME', text: 'עשו 3 Dragon Loops במשחק אחד', done: (g, s) => (s?.stats?.loops ?? 0) >= 3 },
  { id: 'skill', en: 'HIT A SKILL SHOT', text: 'קלעו Skill Shot', done: (g, s) => (s?.stats?.skill ?? 0) >= 1 },
  { id: 'mb', en: 'START CASTLE SIEGE MULTIBALL', text: 'הפעילו Castle Siege Multiball', done: (g, s) => (s?.stats?.mb ?? 0) >= 1 },
  { id: 'jackpot', en: 'SCORE A JACKPOT', text: 'השיגו Jackpot', done: (g, s) => (s?.stats?.jackpots ?? 0) >= 1 },
  { id: 'dragon', en: 'SLAY THE DRAGON', text: 'הביסו את הדרקון', done: (g, s) => (s?.stats?.slain ?? 0) >= 1 },
  { id: 'score300', en: 'SCORE 300,000 IN ONE GAME', text: 'צברו 300,000 נקודות במשחק אחד', done: (g) => (g?.score ?? 0) >= 300000 },
  { id: 'combo4', en: 'A 4-SHOT COMBO', text: 'בצעו קומבו של 4 זריקות', done: (g, s) => (s?.stats?.comboMax ?? 0) >= 4 },
  { id: 'mult4', en: 'REACH 4X MULTIPLIER', text: 'הגיעו למכפיל 4X', done: (g, s) => (s?.stats?.multMax ?? 0) >= 4 },
  { id: 'castle5', en: '5 CASTLE SHOTS IN ONE GAME', text: 'קלעו 5 פעמים לטירה במשחק אחד', done: (g, s) => (s?.stats?.castles ?? 0) >= 5 },
  { id: 'bumpers100', en: '100 BUMPER HITS IN ONE GAME', text: '100 פגיעות בבאמפרים במשחק אחד', done: (g, s) => (s?.stats?.bumpers ?? 0) >= 100 },
];
