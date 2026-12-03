// Game helpers split out of game.js: end-of-game insights, the next-goal line, auto-save and lamp states.
import * as L from './layout.js';
import { PRACTICE, SHOT_NAMES } from './game-data.js';
import * as Missions from './missions.js';

// insights for one player's finished game
export function insights(g, st, score) {
  const out = [];
  const d = st.stats.drains, lost = d.center + d.L + d.R;
  if (lost) {
    const worst = Object.entries(d).sort((a, b) => b[1] - a[1])[0];
    const where = { center: 'במרכז, בין הפליפרים', L: 'בתעלת הצד השמאלית', R: 'בתעלת הצד הימנית' }[worst[0]];
    if (worst[1] > 0) out.push(`רוב הכדורים אבדו ${where} (${worst[1]}/${lost})`);
  }
  const best = Object.entries(st.stats.shots).sort((a, b) => b[1] - a[1])[0];
  if (best && best[1] > 0) out.push(`המכה הכי מוצלחת: ${SHOT_NAMES[best[0]]} ×${best[1]}`);
  else out.push('נסו לכוון לרמפות: הן שוות הכי הרבה');
  if (st.stats.ballTimes.length) out.push(`זמן ממוצע לכדור: ${Math.round(st.stats.ballTimes.reduce((a, b) => a + b, 0) / st.stats.ballTimes.length)} שניות`);
  if (!st.stats.shots.towerRamp) out.push(`טיפ: ל${L.TEXT.towerRamp} מכוונים מ${L.PRACTICE.towerRamp.flipper}`);
  else if (!st.stats.shots.crystal) out.push(`טיפ: ל${L.TEXT.crystal} מכוונים מ${L.PRACTICE.crystal.flipper}`);
  return out.slice(0, 4);
}

// ------------------------------------------------------------------ what to do next
export function nextGoal(g) {
  if (g.practice) { const p = g.practiceStats; return `🎯 אימון ${PRACTICE[g.practice].name}: ${p.hits}/${p.tries}${p.tries ? ` (${Math.round((p.hits / p.tries) * 100)}%)` : ''}`; }
  const mg = Missions.goal(g); if (mg) return mg;
  if (g.streakT > 0) return `🔥 ${L.TEXT.streak || 'מצב כפול'}: ${Math.ceil(g.streakT)} שניות`;
  if (g.multiball === 'final') return `⚔️ הקרב האחרון: ${Math.ceil(g.finalT)} שניות · כל מכה = ג׳קפוט`;
  if (g.finalReady) return `⚔️ ${L.TEXT.final} מוכן: ${L.TEXT.towerHole}`;
  if (g.multiball === 'castle') return g.jpLit ? `👑 ג׳קפוט דולק! ${L.TEXT.crystal} (${g.jackpots}/3)` : `⚡ טוענים ג׳קפוט ${g.mbCharge || 0}/2: כל רמפה או הקפה (${g.jackpots}/3)`;
  if (g.multiball === 'wizard') return g.jpLit ? `🔥 ג׳קפוט דולק! כל רמפה או ${L.TEXT.towerHole}` : `⚡ טוענים ג׳קפוט ${g.mbCharge || 0}/2: רמפות, הקפה ו${L.TEXT.towerHole}`;
  if (g.gateOpen) return `🏰 ${L.TEXT.gateOpen} ${L.TEXT.gateOpenSub}`;
  if (g.dwarfs >= 7) return `⛏️ ${L.TEXT.readySub}`;
  if (g.towerLocks === 2) return `🔥 עוד נעילה אחת: ${L.TEXT.mb1}`;
  if (g.mysteryLit) return `❓ ${L.TEXT.mystery} דולק`;
  const opts = [
    [g.gateNeed() - g.castleHits, `🏰 עוד ${g.gateNeed() - g.castleHits} פגיעות ב${L.TEXT.gate}`],
    [3 - g.towerLocks, `🔥 ${L.TEXT.lock} ${g.towerLocks}/3`],
    [(7 - g.dwarfs) / 2, `⛏️ ${L.TEXT.helpers} ${g.dwarfs}/7: רמפות, הקפות ו${L.TEXT.mine}`],
    [g.mage.filter((m) => !m).length, `✨ חסר ב-M-A-G-E: ${'MAGE'.split('').filter((c, i) => !g.mage[i]).join(' ')}`],
  ];
  const mh = Missions.idleHint(g); if (mh) opts.push([1.5, mh]);
  return opts.sort((a, b) => a[0] - b[0])[0][1];
}

// second HUD line: what is building up out of sight (rising jackpot, ramps toward the double-score streak)
const k = (n) => (n >= 1000 ? Math.round(n / 1000) + 'K' : String(Math.round(n)));
export function goalSub(g) {
  if (g.state !== 'playing' || g.practice) return '';
  const parts = [`💰 ${L.TEXT.towerRamp}: ${k(Math.floor(g.progJ / 1000) * 1000 * (L.ART.scoreScale || 1))}`];
  if (g.streakT <= 0) parts.push(`⚡ ${L.TEXT.crystal} ${g.streak}/5`);
  return parts.join(' · ');
}

// ------------------------------------------------------------------ save / restore (auto-save)
export function serialize(g) {
  if (g.state !== 'playing' || g.practice) return null;
  g.savePlayerState();
  const balls = g.phys.balls.map((b) => {
    if (b.mode === 'rail') { const ex = L.ramps[b.railName].exit; const end = b.rail.samples[b.rail.samples.length - 1]; return { x: end.x, y: end.y, vx: ex.vx, vy: ex.vy }; }
    if (b.mode === 'held') { const h = g.holds.find((hd) => hd.b === b)?.h; const o = h?.out || [b.x, b.y + 20]; return { x: o[0], y: o[1], vx: h ? h.kick.vx : 0, vy: h ? h.kick.vy : 200 }; }
    return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, launched: !!b.launched };
  });
  return {
    v: 1, t: Date.now(), table: L.ID, cur: g.cur, rule: g.rule || null, players: g.players.map((p) => ({ id: p.id, name: p.name, state: p.state ? { ...p.state, gameAch: [...p.state.gameAch] } : null })),
    table: { drops: g.drops, kick: g.kick, ballSave: g.ballSave, mult: g.mult, mushroomHits: g.mushroomHits, castleMode: g.castleMode, multiball: g.multiball, jackpots: g.jackpots, finalT: g.finalT, finalJackpot: g.finalJackpot, towerRampBoost: g.towerRampBoost, ballSaveArmed: g.ballSaveArmed },
    balls: balls.length ? balls : [{ x: L.PLUNGER.x, y: L.PLUNGER.y, vx: 0, vy: 0, launched: false }],
  };
}

export function restore(g, sv) {
  g.startGame({ players: sv.players.map((p) => ({ id: p.id, name: p.name })), rule: sv.rule || null });
  g.phys.balls.length = 0;
  g.players.forEach((p, i) => { const st = sv.players[i].state; p.state = st ? { ...st, gameAch: new Set(st.gameAch) } : null; });
  g.cur = sv.cur;
  g.loadPlayerState();
  const tb = sv.table;
  Object.assign(g, { drops: [false, false, false], kick: tb.kick, ballSave: tb.ballSave, mult: tb.mult, mushroomHits: tb.mushroomHits, jackpots: tb.jackpots,
    finalT: tb.finalT, finalJackpot: tb.finalJackpot, towerRampBoost: tb.towerRampBoost, ballSaveArmed: tb.ballSaveArmed });
  // multiball keeps going only if its balls came back too
  const many = sv.balls.length > 1;
  g.multiball = many ? tb.multiball : false;
  g.castleMode = many && tb.castleMode;
  if (g.castleMode) g.world.fx('princess', { on: true });
  for (const bb of sv.balls) { const b = g.phys.addBall(bb.x, bb.y, bb.vx, bb.vy); b.launched = bb.launched !== false; b.noCap = g.time + 0.5; }
  g.sound.intensity = g.multiball ? 1 : 0;
  g.world.setMood(g.moodName());
  g.ui.message('ממשיכים מאיפה שעצרת', g.players.length > 1 ? `תור של ${g.player.name}` : `כדור ${g.ballNum}`, '#9fe0ff', 2.2);
}

// ------------------------------------------------------------------ lamps
export function updateLamps(g) {
  const W = g.world, set = (n, s) => { const l = W.lamps.get(n); if (l) l.set(s); };
  for (let i = 0; i < 3; i++) { set('tower_lock_' + i, i < g.towerLocks ? 1 : i === g.towerLocks ? 2 : 0); set('lockf_' + i, i < g.towerLocks ? 1 : 0); }
  set('tower_door', g.multiball === 'wizard' ? 3 : g.towerLocks === 2 ? 2 : 0);
  set('tower_rune', g.multiball === 'wizard' ? 3 : 1);
  set('hole_tower', g.finalReady || g.multiball === 'final' || g.towerLocks === 2 || g.multiball === 'wizard' ? 3 : 2);
  set('arrow_towerHole', g.finalReady || g.towerLocks === 2 ? 3 : 2);
  set('arrow_towerRamp', g.streakT > 0 || (g.jpLit && g.multiball === 'wizard') ? 3 : g.multiball === 'wizard' ? 2 : g.towerRampBoost ? 1 : 2);
  for (let i = 0; i < 3; i++) { set('castle_gate_' + i, g.gateOpen || i < g.castleHits ? 1 : 0); set('gatef_' + i, g.gateOpen || i < g.castleHits ? 1 : 0); }
  set('castle_inside', g.gateOpen ? 2 : g.castleMode ? 1 : 0);
  set('hole_castle', g.gateOpen ? 3 : 0);
  set('arrow_castle', g.gateOpen ? 3 : 2);
  const wizJp = g.jpLit && g.multiball === 'wizard';
  set('arrow_crystal', g.castleMode ? (g.jpLit ? 3 : 2) : g.streakT > 0 || wizJp ? 3 : g.multiball ? 2 : 1); set('arrow_orbit', wizJp ? 3 : 2);
  set('crystal_glow', g.castleMode ? 2 : 0);
  set('arrow_bumpers', g.skillWindow > 0 ? 3 : g.mult > 1 ? 1 : 0);
  for (let i = 0; i < 7; i++) set('dwarf_' + i, g.dwarfs === 7 ? 3 : i < g.dwarfs ? 1 : 0);
  set('hole_mine', g.dwarfs === 7 ? 3 : 0); set('mine_inside', g.dwarfs === 7 ? 2 : 0);
  set('arrow_mine', g.dwarfs === 7 ? 3 : 0);
  set('hole_mystery', g.mysteryLit ? 3 : 0); set('hole_mystery2', g.mysteryLit ? 3 : 0); set('arrow_mystery', g.mysteryLit ? 2 : 0);
  'MAGE'.split('').forEach((c, i) => set('mage_' + c, g.mage[i] ? 1 : 0));
  set('kick_L', g.kick.L ? 2 : 0); set('kick_R', g.kick.R ? 2 : 0); // blinking = this side's save is still waiting
  ['2', '3', '4', '5'].forEach((n) => set('bx_' + n, g.bonusX >= +n ? 1 : 0));
  for (let i = 0; i < 3; i++) set('pool_' + i, g.poolLit ? 3 : i < g.poolCount % 3 ? 1 : 0);
  set('ballsave', g.ballSave > 3 ? 2 : g.ballSave > 0 ? 3 : 0);
  for (let i = 0; i < 3; i++) { set('drop_' + i, g.drops[i] ? 0 : 1); set('shield_' + i, g.shields[i] ? 1 : 0); }
}
