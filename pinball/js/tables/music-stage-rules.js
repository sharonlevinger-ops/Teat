// Rules for Music Stage: soundcheck, assemble the band, lock balls BACKSTAGE in the amp,
// Encore multiball (jackpots, super jackpot on the WAH-WAH), the crowd hype meter (standing ovation),
// World Tour (wizard mode), keys, gold records, combos, skill shot, end-of-ball bonus, extra balls
// and daily challenges.
// Talks to the engine only through events and the Game API (award, message, addMultiplier, addBall,
// lockBall, rideRamp, awardExtraBall, after).

const fmt = (n) => n.toLocaleString('en-US');

const RAMPS = new Set(['guitar', 'pedal']);
const RECORDS = ['rock', 'jazz', 'pop'];
const AMP_IN = [560, 640];          // where a ball waits inside the amp
const BAND = ['sax', 'drums', 'guitar', 'keys'];

const TILT_IGNORES = new Set(['lane', 'lanesComplete', 'bumper', 'standup', 'kickback', 'flipper', 'multiplier']);

/** A message (or other effect) a moment later, dropped if this ball has ended or another player is up. */
function later(g, s, t, fn) {
  const serial = g.ballSerial;
  g.after(t, () => { if (g.ballSerial === serial && !g.ballOver && g.rules === s) fn(); });
}

const newStats = () => ({ ramps: 0, pedals: 0, guitars: 0, skill: 0, mb: 0, jackpots: 0, ovations: 0, comboMax: 0, railCombos: 0, multMax: 1, records: 0, golds: 0, chords: 0, bands: 0 });
const newBallStats = () => ({ ramps: 0, records: 0, keys: 0, band: 0, jackpots: 0, hype: 0 });

export const rules = {
  init: () => ({
    fx: { amp: -9, crowd: -9, hit: -9, wah: -9, keys: -9, gold: -9, band: -9, rec: {} },
    skillRec: 1, skillUntil: 0, skillArmed: false,
    level: 1, stage: 'soundcheck', checks: 0, band: {}, lockLit: false, locks: 0, mb: false,
    jackpot: 25000, jackpots: 0, superLit: false, addLit: false, addUsed: false,
    hypeMax: 100, hype: 0, extraLit: false, extraGiven: 0, wizardUntil: 0, wizardId: 0, wizardPending: false,
    recLit: {}, recHits: 0,
    combo: 0, lastShot: -9, lastId: null,
    stats: newStats(), ball: newBallStats(),
  }),

  onEvent(g, type, d, s) {
    if (g.tilted && type === 'ramp' && d.id === 'backstage') { ampTilted(g, s, d.ball); return; }
    if (g.tilted && TILT_IGNORES.has(type)) return;
    if (type === 'multiplier') s.stats.multMax = Math.max(s.stats.multMax, d.value);

    switch (type) {
      case 'newBall':
        s.skillRec = 1 + Math.floor((g.rng ?? Math.random)() * 2); // JAZZ or POP (the plunge can reach those two first)
        s.skillArmed = true;
        s.mb = false; s.combo = 0; s.ball = newBallStats();
        if (s.stage === 'wizard') endWizard(g, s);
        g.lanes.forEach((l) => (l.lit = false));
        s.recLit = {};
        break;

      case 'rampStop':
        if (g.tilted) break; // tilted: no lock, the ball rides on round the loop
        if (d.event === 'backstage' && d.ball) {
          g.rideRamp(d.ball, 'backstage', { speed: Math.max(300, d.ball.ramp?.speed ?? 600) });
          g.emit('sfx', { name: 'drumroll' });
        }
        break;

      case 'launch':
        if (s.wizardPending) g.after(0.8, () => startWizard(g, s));
        break;

      case 'ramp':
        if (d.id === 'launch') { s.skillUntil = g.time + 2.5; break; }
        if (g.tilted) break; // tilted: a ramp still rides (the ball is dead), but scores and advances nothing
        if (d.id === 'encore') break;
        if (d.id === 'backstage') { ballInAmp(g, s, d.ball); break; }
        if (RAMPS.has(d.id)) majorShot(g, s, d.id, d.name);
        break;

      case 'bumper': recordHit(g, s, d.id); break;

      case 'lane':
        s.fx.keys = g.time; s.ball.keys++;
        break;
      case 'flipper':
        g.rotateLanes('keys', d.side === 'right' ? 1 : -1);
        break;
      case 'lanesComplete':
        if (d.group !== 'keys') break;
        fullChord(g, s);
        break;
      case 'kickback':
        g.message('SECOND CHANCE!', { big: true, say: 'Second chance!' });
        break;

      case 'standup':
        bandMember(g, s, d.id);
        if (s.stage === 'boss') hype(g, s, 15);
        else if (s.stage === 'wizard') g.award(25000 * s.level, 'WORLD TOUR');
        g.emit('sfx', { name: 'cymbal' });
        break;

      case 'multiballEnd':
        if (s.stage === 'wizard') break; // World Tour runs its full time
        if (!s.mb) break;
        s.mb = false; s.superLit = false; s.addLit = false;
        g.message(s.jackpots ? `ENCORE OVER · ${s.jackpots} JACKPOT${s.jackpots > 1 ? 'S' : ''}` : 'ENCORE OVER');
        s.stage = 'boss'; s.hype = 0;
        later(g, s, 1.8, () => { s.fx.crowd = g.time; g.emit('sfx', { name: 'crowd' }); g.message('THE CROWD WANTS MORE!', { big: true, say: 'The crowd wants more!' }); });
        break;

      case 'drain': {
        if (s.stage === 'wizard') endWizard(g, s);
        if (g.tilted) break;
        const B = s.ball;
        const lines = [
          ['RAMPS', B.ramps, 1000], ['RECORDS', B.records, 100], ['KEYS', B.keys, 300],
          ['BAND', B.band, 1000], ['JACKPOTS', B.jackpots, 10000], ['CROWD HYPE', B.hype, 200],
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

/** GUITAR / WAH-WAH made (or a ride that counts as one): combos, quest, extra ball. */
function majorShot(g, s, id, name, { quiet = false } = {}) {
  s.ball.ramps++; s.stats.ramps++;
  if (id === 'pedal') { s.stats.pedals++; s.fx.wah = g.time; g.emit('sfx', { name: 'wah' }); }
  else { s.stats.guitars++; g.emit('sfx', { name: 'riff' }); }

  // RAIL COMBO: the WAH-WAH rail drops the ball to the left flipper; GUITAR from there inside 4 s pays extra
  const railCombo = id === 'guitar' && s.lastId === 'pedal' && g.time - s.lastShot < 4;
  // combos chain by switching ramps (GUITAR <-> WAH-WAH) inside 4 s; the same ramp again starts over
  s.combo = g.time - s.lastShot < 4 && id !== s.lastId ? s.combo + 1 : 1;
  s.lastShot = g.time; s.lastId = id;
  s.stats.comboMax = Math.max(s.stats.comboMax, s.combo);
  if (s.combo >= 2) {
    const c = Math.min(6, s.combo), v = 2500 * c * c;
    g.award(v, 'COMBO');
    if (s.combo >= 3) g.message(`${s.combo}X COMBO +${fmt(v * g.multiplier)}`, { big: s.combo >= 4, say: s.combo >= 4 ? 'Super combo!' : '' });
  }
  if (railCombo) {
    const v = 15000 * s.level;
    s.stats.railCombos = (s.stats.railCombos || 0) + 1;
    g.award(v, 'RAIL COMBO');
    s.fx.wah = g.time;                                   // the rail lights up again
    later(g, s, 1.0, () => g.message(`RAIL COMBO +${fmt(v * g.multiplier)}`, { big: true }));
  }

  if (s.stage === 'wizard') {
    g.award(25000 * s.level, 'WORLD TOUR');
    g.message(`WORLD TOUR +${fmt(25000 * s.level * g.multiplier)}`);
    s.fx.crowd = g.time;
    return;
  }

  if (s.mb) {
    if (id === 'pedal' && s.superLit) superJackpot(g, s);
    else jackpot(g, s);
    return;
  }

  if (!quiet) {
    if (id === 'guitar' && s.combo >= 2) g.message('GUITAR SOLO!', { big: true, say: 'Guitar solo!' });
    else if (id === 'pedal' && s.combo >= 2) g.message('WAH-WAH!', { big: true, say: 'Wah wah!' });
    else g.message(name);
  }
  if (s.stats.ramps === 15 && !s.extraLit && s.extraGiven < 2) { s.extraLit = true; later(g, s, 1, () => g.message('EXTRA BALL LIT · GUITAR', { big: true, say: 'Extra ball is lit' })); }

  if (id === 'guitar' && s.stage === 'band') bandMember(g, s, 'guitar');

  if (s.stage === 'soundcheck') {
    s.checks++;
    if (s.checks >= 2 + s.level) {
      s.checks = 0; s.stage = 'band'; s.band = {};
      g.award(10000 * s.level);
      later(g, s, 0.9, () => g.message('SOUNDCHECK COMPLETE! ASSEMBLE THE BAND', { big: true, say: 'Soundcheck complete!' }));
    }
  } else if (s.stage === 'boss') hype(g, s, 12);
}

/** A band member lit (SAX, DRUMS, GUITAR, KEYS). All four light the lock. */
function bandMember(g, s, who) {
  if (who === 'sax' || who === 'drums') { s.ball.band++; s.fx.band = g.time; }
  if (s.stage !== 'band' || s.band[who]) return;
  s.band[who] = true;
  s.fx.band = g.time;
  const n = BAND.filter((b) => s.band[b]).length;
  if (n < BAND.length) { g.message(`${who.toUpperCase()} READY ${n}/4`); return; }
  s.stage = 'lock'; s.lockLit = true; s.locks = 0; s.fx.amp = g.time;
  s.stats.bands++;
  g.award(5000 * s.level, 'FULL BAND');
  g.emit('sfx', { name: 'crowd' });
  g.message('FULL BAND! LOCK IS LIT', { big: true, say: 'Full band! Lock is lit' });
}

/** A record (pop bumper) hit: lights it; all three = GOLD RECORD. Also the skill shot on the plunge. */
function recordHit(g, s, id) {
  if (!RECORDS.includes(id)) return;
  s.recHits++; s.stats.records++; s.ball.records++;
  s.fx.rec[id] = g.time;
  if (g.time < s.skillUntil && s.skillArmed) {
    s.skillUntil = 0; s.skillArmed = false;
    if (RECORDS.indexOf(id) === s.skillRec) { s.stats.skill++; g.award(20000, 'SKILL SHOT'); g.message('SKILL SHOT!', { big: true, say: 'Skill shot!' }); g.emit('sfx', { name: 'cymbal' }); }
  }
  if (s.stage === 'wizard') g.award(1000);
  if (s.stage === 'boss' && s.recHits % 3 === 0) hype(g, s, 1, true);
  if (s.recHits % 25 === 0) { g.award(5000); g.message('ON REPEAT!', { big: true }); }
  if (!s.recLit[id]) {
    s.recLit[id] = true;
    if (RECORDS.every((r) => s.recLit[r])) {
      s.recLit = {};
      goldRecord(g, s);
    }
  }
}

/** GOLD RECORD: relight a used kickback, else a bonus. */
function goldRecord(g, s) {
  s.fx.gold = g.time; s.stats.golds++;
  const k = g.kickbacks.find((x) => !x.lit);
  if (k) {
    k.lit = true; k.flash = 0.8; g._saveKicks?.();
    g.award(2500);
    g.message('GOLD RECORD! KICKBACK RELIT', { big: true, say: 'Kickback relit' });
  } else {
    g.award(5000 * s.level, 'GOLD RECORD');
    g.message(`GOLD RECORD +${fmt(5000 * s.level * g.multiplier)}`, { big: true, say: 'Gold record!' });
  }
  if (s.stage === 'boss') hype(g, s, 8);
}

/** All five KEYS: multiplier, band member, add-a-ball in multiball. */
function fullChord(g, s) {
  g.addMultiplier(1); g.award(2000); s.fx.keys = g.time; s.stats.chords++;
  if (s.mb && s.stage !== 'wizard' && !s.addUsed && !s.addLit) {
    s.addLit = true;
    g.message('ADD-A-BALL LIT · GUITAR', { big: true });
  } else g.message(`FULL CHORD! ${g.multiplier}X`, { big: true, say: 'Full chord!' });
  bandMember(g, s, 'keys');
  if (s.stage === 'boss') hype(g, s, 10);
}

/** A ball dropped BACKSTAGE into the amp: extra ball, lock, or (third) Encore multiball. */
function ballInAmp(g, s, ball) {
  s.fx.amp = g.time;
  majorShot(g, s, 'guitar', 'GUITAR', { quiet: true });
  if (s.extraLit) {
    s.extraLit = false; s.extraGiven++;
    g.awardExtraBall();
    g.message('EXTRA BALL!', { big: true, say: 'Extra ball!' });
    if (!(s.stage === 'lock' && s.lockLit)) { release(g, s, ball, 0.8); return; }
  }
  if (s.stage === 'lock' && s.lockLit) {
    if (s.locks < 2) {
      s.locks++;
      g.emit('sfx', { name: 'lock' });
      g.message(`BACKSTAGE ${s.locks}/2`, { big: true, say: 'Backstage' });
      if (ball) g.lockBall(ball);
      return;
    }
    // third: ENCORE multiball, the amp fires all three back onto the stage
    s.locks = 0; s.lockLit = false; s.mb = true; s.jackpots = 0; s.superLit = false; s.jackpot = 25000 * s.level;
    s.addLit = false; s.addUsed = false; s.stats.mb++;
    g.message('ENCORE MULTIBALL!', { big: true, say: 'Encore multiball!' });
    g.emit('sfx', { name: 'crowd' });
    g.ballSave = Math.max(g.ballSave, 12);
    erupt(g, s, ball);
    return;
  }
  release(g, s, ball, 0.4);
}

/** The amp fires a ball back up the wire loop into the records. */
function release(g, s, ball, delay = 0.3) {
  if (!ball) return;
  g.emit('sfx', { name: 'riff' });
  g.rideRamp(ball, 'encore', { delay, speed: 900 });
}

function erupt(g, s, ball) {
  s.fx.amp = g.time;
  if (ball) g.rideRamp(ball, 'encore', { delay: 0.5, speed: 900 });
  for (const t of [1.2, 1.9]) g.after(t, () => {
    if (s.mb && !g.tilted && g.rules === s && g.state === 'playing') { s.fx.amp = g.time; ampBall(g); }
  });
}

/** A new ball out of the amp (multiball, add-a-ball, World Tour). */
function ampBall(g) {
  const b = g.addBall(AMP_IN[0], AMP_IN[1], 0, 0);
  g.rideRamp(b, 'encore', { speed: 900 });
  return b;
}

/** Tilted on the way into the amp: nothing locks, the ball comes straight back out. */
function ampTilted(g, s, ball) {
  if (ball) g.rideRamp(ball, 'encore', { delay: 0.3, speed: 900 });
}

function jackpot(g, s) {
  s.jackpots++; s.stats.jackpots++; s.ball.jackpots++;
  g.award(s.jackpot, 'JACKPOT');
  g.message(`JACKPOT ${fmt(s.jackpot * g.multiplier)}`, { big: true, say: 'Jackpot!' });
  g.emit('sfx', { name: 'cymbal' });
  s.fx.amp = s.fx.crowd = g.time;
  if (s.addLit) {
    s.addLit = false; s.addUsed = true;
    later(g, s, 1.0, () => {
      if (!s.mb) return;
      s.fx.amp = g.time; g.emit('sfx', { name: 'riff' });
      ampBall(g);
      g.ballSave = Math.max(g.ballSave, 5);
      g.message('ADD-A-BALL!', { big: true });
    });
  }
  s.jackpot += 5000 * s.level;
  if (s.jackpots % 3 === 0 && !s.superLit) {
    s.superLit = true;
    later(g, s, 1.4, () => g.message('SUPER JACKPOT LIT · WAH-WAH', { big: true, say: 'Super jackpot is lit' }));
  }
}

function superJackpot(g, s) {
  s.superLit = false; s.ball.jackpots++; s.stats.jackpots++;
  const v = s.jackpot * 3;
  g.award(v, 'SUPER JACKPOT');
  g.emit('sfx', { name: 'crowd' }); g.emit('sfx', { name: 'cymbal' });
  g.message(`SUPER JACKPOT ${fmt(v * g.multiplier)}`, { big: true, say: 'Super jackpot!' });
  s.fx.amp = s.fx.crowd = s.fx.wah = g.time;
}

/** The crowd hype meter fills; full = STANDING OVATION. */
function hype(g, s, n, quiet = false) {
  if (s.stage !== 'boss' || n <= 0) return;
  s.hype = Math.min(s.hypeMax, s.hype + n);
  s.ball.hype += n;
  s.fx.crowd = g.time; s.fx.hit = g.time;
  if (s.hype < s.hypeMax) { if (!quiet) g.message(`HYPE +${n}`); return; }
  s.stats.ovations++;
  const v = 100000 * s.level;
  g.award(v, 'STANDING OVATION');
  g.emit('sfx', { name: 'crowd' });
  g.message(`STANDING OVATION! +${fmt(v * g.multiplier)}`, { big: true, say: 'Standing ovation!' });
  if (s.extraGiven < 2 && !s.extraLit) { s.extraLit = true; later(g, s, 2.2, () => g.message('EXTRA BALL LIT · GUITAR', { big: true, say: 'Extra ball is lit' })); }
  s.level++;
  s.hypeMax = 100 + 40 * (s.level - 1);
  s.hype = 0;
  if (s.stats.ovations >= 2) {
    s.stage = 'victory';
    g.after(3.6, () => startWizard(g, s));
  } else { s.stage = 'soundcheck'; s.checks = 0; }
}

const ballInPlay = (g) => g.balls.some((b) => b.mode !== 'plunger' && b.mode !== 'gone');

function startWizard(g, s) {
  if (s.stage !== 'victory') return;
  if (g.state !== 'playing' || g.rules !== s || !ballInPlay(g) || g.tilted) { s.wizardPending = true; return; }
  s.wizardPending = false;
  s.stage = 'wizard';
  s.wizardUntil = g.time + 30;
  const id = ++s.wizardId;
  g.message('WORLD TOUR!', { big: true, say: 'World tour!' });
  g.emit('sfx', { name: 'crowd' });
  g.ballSave = Math.max(g.ballSave, 10);
  s.fx.amp = g.time;
  ampBall(g);
  g.after(30, () => { if (s.stage === 'wizard' && s.wizardId === id) endWizard(g, s); });
}

function endWizard(g, s) {
  s.stage = 'soundcheck'; s.checks = 0; s.wizardUntil = 0;
  g.message('TOUR COMPLETE');
}

/** One-line quest status shown under the HUD (null hides it). */
export function status(g, s) {
  if (!s) return null;
  const combo = g.time - s.lastShot < 4 && s.combo >= 2 ? s.combo : 0;
  let text, hp = null, tone = '';
  if (s.stage === 'wizard') { text = `🌍 WORLD TOUR · ${Math.max(0, Math.ceil(s.wizardUntil - g.time))}s`; tone = 'gold'; }
  else if (s.mb && s.addLit) { text = '➕ ADD-A-BALL · JACKPOT ON A RAMP'; tone = 'fire'; }
  else if (s.mb) { text = s.superLit ? '⚡ SUPER JACKPOT · WAH-WAH' : `⚡ JACKPOT ON EITHER RAMP · ${fmt(s.jackpot * g.multiplier)}`; tone = 'fire'; }
  else if (s.stage === 'soundcheck') text = `🎚️ SOUNDCHECK · RAMPS ${s.checks}/${2 + s.level}`;
  else if (s.stage === 'band') text = '🎸 BAND · ' + BAND.map((b) => (s.band[b] ? '✓' : '·') + b.toUpperCase()).join(' ');
  else if (s.stage === 'lock') text = s.locks < 2 ? `🔒 LOCK LIT · GUITAR BACKSTAGE ${s.locks}/2` : '🔒 ENCORE READY · GUITAR';
  else if (s.stage === 'victory') { text = '📣 STANDING OVATION · WORLD TOUR INCOMING…'; tone = 'gold'; }
  else if (s.stage === 'boss') { text = `📣 CROWD HYPE · ${s.hype}/${s.hypeMax}`; hp = s.hype / s.hypeMax; tone = 'dragon'; }
  if (s.extraLit && !s.mb) text += ' · ⭐ EXTRA BALL';
  return { text, hp, combo, tone, level: s.level };
}

export const challenges = [
  { id: 'pedal3', en: '3 WAH-WAH SHOTS IN ONE GAME', text: 'קלעו 3 פעמים ל-WAH-WAH במשחק אחד', done: (g, s) => (s?.stats?.pedals ?? 0) >= 3 },
  { id: 'skill', en: 'HIT A SKILL SHOT', text: 'קלעו Skill Shot', done: (g, s) => (s?.stats?.skill ?? 0) >= 1 },
  { id: 'mb', en: 'START ENCORE MULTIBALL', text: 'הפעילו Encore Multiball', done: (g, s) => (s?.stats?.mb ?? 0) >= 1 },
  { id: 'jackpot', en: 'SCORE A JACKPOT', text: 'השיגו Jackpot', done: (g, s) => (s?.stats?.jackpots ?? 0) >= 1 },
  { id: 'ovation', en: 'GET A STANDING OVATION', text: 'השיגו Standing Ovation', done: (g, s) => (s?.stats?.ovations ?? 0) >= 1 },
  { id: 'score300', en: 'SCORE 300,000 IN ONE GAME', text: 'צברו 300,000 נקודות במשחק אחד', done: (g) => (g?.score ?? 0) >= 300000 },
  { id: 'combo4', en: 'A 4-SHOT COMBO', text: 'בצעו קומבו של 4 זריקות', done: (g, s) => (s?.stats?.comboMax ?? 0) >= 4 },
  { id: 'mult4', en: 'REACH 4X MULTIPLIER', text: 'הגיעו למכפיל 4X', done: (g, s) => (s?.stats?.multMax ?? 0) >= 4 },
  { id: 'band2', en: 'ASSEMBLE THE BAND TWICE', text: 'אספו את הלהקה פעמיים במשחק אחד', done: (g, s) => (s?.stats?.bands ?? 0) >= 2 },
  { id: 'gold', en: 'EARN A GOLD RECORD', text: 'השיגו Gold Record', done: (g, s) => (s?.stats?.golds ?? 0) >= 1 },
];
