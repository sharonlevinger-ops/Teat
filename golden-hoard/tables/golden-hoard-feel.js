// GAME FEEL of Golden Hoard: every big moment has one row here. No effect of a moment is written in the rules.
// A row:  on     switch for the whole moment
//         sound  [[name, volume, delay s, pitch step]]     shake  strength in px        flash  [colour, seconds]
//         stop   freeze in ms                              haptic 'light' | 'medium' | 'heavy'
//         show   [light show, seconds]                     sparks [colour, count, speed]
//         gold   coins that burst out                      rain   coin bursts all over the table, one after another
// Leave a field out = the moment does not have that effect.
// "Reduced effects" in the settings: no shake and no freeze, half the sparks, dim flashes.
const GOLD = '#ffd23c', FLAME = '#ff8a3c', RUNE = '#c9a8ff', GREEN = '#a8ffc8';

// one dial for each kind of effect: 0 = off, 1 = as designed, 2 = double
export const MASTER = { sound: 1, shake: 1, flash: 1, stop: 1, sparks: 1, haptic: true, show: true, flashGap: 0.35 };   // flashGap: at most one full-screen flash in this many seconds

export const FX = {
  // ---- small, frequent: short and quiet ----
  bowl: { on: true, sparks: [FLAME, 7, 230] },
  eject: { on: true, sound: [['launch', 1.3]], haptic: 'light', sparks: [FLAME, 12, 280] },
  caveEject: { on: true, sound: [['fire', 1.8]], haptic: 'light', sparks: [FLAME, 16, 300] },
  shot: { on: true, sound: [['rampDone', 0.8]] },
  shieldLit: { on: true, sound: [['targetLit', 0.9]] },
  rune: { on: true, sound: [['targetLit', 0.6]], haptic: 'light', sparks: [RUNE, 12, 180] },
  exit: { on: true, sound: [['rollover', 2]], sparks: [GREEN, 14, 260] },
  tick: { on: true, sound: [['tick', 2.5]], haptic: 'light' },
  // ---- medium: a goal is done ----
  egg: { on: true, sound: [['ready', 0.8]], haptic: 'medium', gold: 16 },
  lockLit: { on: true, sound: [['ready', 0.9]], show: ['siege', 1] },
  sides: { on: true, sound: [['ready', 0.9]], haptic: 'light', show: ['mult', 1.2] },
  mult: { on: true, sound: [['mult', 1]], flash: [GOLD, 0.25], show: ['mult', 1.4] },
  mystery: { on: true, sound: [['mystery', 1]], haptic: 'light', show: ['runes', 1] },
  combo: { on: true, sound: [['combo', 1.2]], flash: [FLAME, 0.2], haptic: 'medium', show: ['combo', 1.2] },
  skill: { on: true, sound: [['jackpot', 0.9]], flash: [GREEN, 0.3], haptic: 'medium', show: ['combo', 1.2] },
  kick: { on: true, sound: [['kickback', 1]], shake: 7, flash: [FLAME, 0.2], stop: 45, haptic: 'medium' },
  kickSave: { on: true, sound: [['save', 1.5]], haptic: 'light', sparks: [FLAME, 14, 260] },
  lock: { on: true, sound: [['lock', 1]], shake: 6, stop: 60, haptic: 'medium', show: ['siege', 1.3] },
  steal: { on: true, sound: [['gold', 1.8], ['gold', 1.26, 0.35]], shake: 4, flash: [GOLD, 0.35], haptic: 'medium', show: ['hoard', 1.6], gold: 24 },
  strike: { on: true, sound: [['strike', 1.6]], shake: 8, flash: [FLAME, 0.3], stop: 50, haptic: 'medium', sparks: [FLAME, 24, 320] },
  treasure: { on: true, sound: [['strike', 1.3], ['gold', 1.44, 0.1]], shake: 4, flash: [GOLD, 0.25], haptic: 'medium', gold: 26 },
  slayLit: { on: true, sound: [['ready', 1, 0.35]], show: ['dragon', 1.2] },
  timeUp: { on: true, sound: [['timeUp', 1]], haptic: 'light' },
  // ---- big: rare, everything at once ----
  rumble: { on: true, sound: [['rumble', 1]], shake: 4, haptic: 'light', show: ['dragon', 0.8] },   // the breath before the roar
  wake: { on: true, sound: [['roar', 1]], shake: 14, flash: [FLAME, 0.6], stop: 80, haptic: 'heavy', show: ['dragon', 2.4] },
  siege: { on: true, sound: [['multiball', 1.8]], shake: 15, flash: [FLAME, 0.7], stop: 120, haptic: 'heavy', show: ['siege', 3.2] },
  siegeBall: { on: true, sound: [['fire', 1.8]], shake: 5, haptic: 'light', sparks: [FLAME, 16, 300] },
  jackpot: { on: true, sound: [['jackpot', 1]], shake: 6, flash: [GOLD, 0.35], stop: 50, haptic: 'heavy', show: ['siege', 1.8], gold: 14 },
  superJackpot: { on: true, sound: [['roar', 0.7], ['jackpot', 1, 0.25]], shake: 12, flash: [GOLD, 0.6], stop: 90, haptic: 'heavy', show: ['dragon', 2.4], gold: 30, rain: 4 },
  firestorm: { on: true, sound: [['fire', 2], ['jackpot', 0.9, 0.1]], shake: 8, flash: [FLAME, 0.35], stop: 50, haptic: 'heavy', show: ['dragon', 1.8] },
  runes: { on: true, sound: [['jackpot', 1]], shake: 10, flash: [RUNE, 0.6], haptic: 'heavy', show: ['runes', 3] },
  slay: { on: true, sound: [['roar', 1], ['jackpot', 1, 0.45], ['gold', 1.8, 0.9]], shake: 16, flash: [GOLD, 0.7], stop: 130, haptic: 'heavy', show: ['dragon', 3], gold: 24, rain: 8 },
  hoardOpen: { on: true, sound: [['roar', 0.8], ['gold', 1.8, 0.4]], shake: 8, flash: [GOLD, 0.6], haptic: 'heavy', show: ['hoard', 2], rain: 5 },
  grand: { on: true, sound: [['roar', 1], ['jackpot', 1, 0.4], ['gold', 1.8, 0.8], ['jackpot', 0.8, 1.3]], shake: 18, flash: [GOLD, 0.8], stop: 150, haptic: 'heavy', show: ['dragon', 3.4], gold: 30, rain: 14 },
};

// movement inside the picture (drawn by the table)
export const MOTION = {
  coinFlight: { on: true, coins: 14, secs: 0.8 },        // stolen coins fly from the wheel into the cave's mouth
  hoardPop: { on: true, from: 20_000, size: 0.22, secs: 0.3 },   // the hoard's number jumps on a gain of `from` or more
  dragonHurt: { on: true, secs: 0.6 },                   // a strike: the eyes flare and fire bursts from the mouth
  battleMusic: { on: true },                             // drums in the battle and in THE GOLDEN HOARD too
};

/** Play one moment. at = {x, y} for the sparks and coins; pitch = step for sounds that rise (strikes). */
export function fx(g, name, at, pitch = 1) {
  const F = FX[name], M = MASTER; if (!F || !F.on) return;
  const calm = g.reduceFx, few = (n) => Math.round(n * M.sparks * (calm ? 0.5 : 1));
  for (const [s, vol = 1, delay = 0] of M.sound > 0 && F.sound || []) { if (delay) g.after(delay, () => g.sfx.play(s, pitch, vol * M.sound)); else g.sfx.play(s, pitch, vol * M.sound); }
  if (F.shake && M.shake > 0) g.shake(F.shake * M.shake);
  if (F.flash && M.flash > 0 && !(Math.abs(g.time - (g.vars.flashAt ?? -9)) < M.flashGap)) { g.vars.flashAt = g.time; g.flash(F.flash[0], F.flash[1] * M.flash); }
  if (F.stop && M.stop > 0 && !calm) g.hitStop(F.stop / 1000 * M.stop);
  if (F.haptic && M.haptic) g.haptic(F.haptic);
  if (F.show && M.show) g.lightshow(...F.show);
  if (at && F.sparks) g.sparks(at.x, at.y, F.sparks[0], few(F.sparks[1]), F.sparks[2]);
  if (at && F.gold) burst(g, at.x, at.y, few(F.gold));
  if (F.rain) for (let i = 0, n = few(F.rain); i < n; i++) g.after(i * 0.15, () => burst(g, 80 + Math.random() * 500, 200 + Math.random() * 600, 12));
}
function burst(g, x, y, n) { g.sparks(x, y, GOLD, n, 220); g.sparks(x, y, '#fff6c8', Math.ceil(n / 3), 160); }
