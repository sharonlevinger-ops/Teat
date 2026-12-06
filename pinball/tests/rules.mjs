// Rules / engine tests. Deterministic (seeded rng) and isolated: every game gets an in-memory
// store, so nothing touches the player's saved high score or daily progress.
// Run: node tests/rules.mjs   (exit code 1 if anything fails)
import { Game } from '../js/engine/game.js';
import { memoryStorage, storage } from '../js/engine/storage.js';
import { buildPath, samplePath, offsetPolyline } from '../js/engine/geometry.js';
import { Flipper, PhysicsWorld } from '../js/engine/physics.js';
import table from '../js/tables/dragon-castle.js';
let fails = 0, passes = 0;
const ok = (c, m) => { c ? passes++ : fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const run = (g, s) => { for (let i = 0; i < s * 60; i++) g.update(1 / 60); };
/** mulberry32: small seeded PRNG */
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let seedN = 1;
const newGame = (seed = seedN++) => new Game(table, { rng: rng(seed), storage: memoryStorage() });
/** start a game and launch the first ball */
const begin = (players = 1) => { const g = newGame(); g.start(players); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 1); return g; };
const shot = (g, id, ball) => g.emit('ramp', { id, name: id.toUpperCase(), ball });
/** drop every ball into the drain with no ball save, then let the drain/bonus/next-ball timers run */
const drainAll = (g, wait = 6) => { g.ballSave = 0; for (const b of g.balls) Object.assign(b, { mode: 'free', ramp: null, hold: null, x: 342, y: 1500, vx: 0, vy: 0 }); run(g, wait); };
// 1. Tilt
{ const g = newGame(); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 2);
  let ev = []; g.on(t => ev.push(t));
  g.nudge(1); g.nudge(1); g.nudge(1); g.nudge(1);
  ok(g.tilted, 'tilt after rapid nudges');
  g.setFlipper('left', true); run(g, 0.1); ok(g.flippers.left.angle === g.flippers.left.rest, 'flippers dead while tilted');
  const before = g.score; g.award(1000); ok(g.score === before, 'no scoring while tilted');
  Object.assign(g.ball, { mode: 'free', x: 74, y: 1100, vx: 0, vy: 100 }); run(g, 3);
  ok(!ev.includes('kickback'), 'kickback disabled while tilted');
  ok(ev.includes('drain') && !ev.includes('ballSaved'), 'tilted ball drains without ball save');
  run(g, 2); ok(!g.tilted && g.ballNumber === 2 && g.flippers.left.enabled, 'next ball restores flippers'); }
// 2. Gentle nudging does not tilt
{ const g = newGame(); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false);
  for (let i = 0; i < 6; i++) { g.nudge(1); run(g, 2.5); } ok(!g.tilted, 'one nudge every 2.5s never tilts'); }
// 3. Pause freezes
{ const g = newGame(); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, .5);
  const p = [g.ball.x, g.ball.y]; g.paused = true; run(g, 2); ok(p[0] === g.ball.x && p[1] === g.ball.y, 'pause freezes the ball'); g.paused = false; }
// 4. Pause while plunger held
{ const g = newGame(); g.start(1); g.setPlunger(true); run(g, .3); g.paused = true; g.setFlipper('right', false); g.setPlunger(false); g.paused = false; run(g, 1);
  ok(!g.plungerHeld && g.ball.mode === 'plunger', 'pausing releases a held plunger without launching'); }
// 5. Restart mid-drain clears pending timers
{ const g = newGame(); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 16);
  Object.assign(g.ball, { mode: 'free', x: 342, y: 1400, vx: 0, vy: 300 }); run(g, 0.3); g.start(1); run(g, 3);
  ok(g.ballNumber === 1 && g.score === 0 && g.ball.mode === 'plunger', 'restart during drain starts clean'); }
// 6. High score
{ const g = newGame(); g.start(1); g.score = 123456; g.player.ball = 3; Object.assign(g.ball, { mode: 'free', x: 342, y: 1500, vx: 0, vy: 0 }); g.ballSave = 0; run(g, 3);
  ok(g.state === 'gameover' && g.highScore >= 123456, 'game over stores high score'); }
// 7. Skill shot reachable
{ let hits = 0; for (let n = 0; n < 30; n++) { const g = newGame(); g.start(1); g.on(t => { if (t === 'message') {} }); let sk = false; g.on((t, d) => { if (t === 'message' && d.text === 'SKILL SHOT!') sk = true; });
  g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 4); if (sk) hits++; } ok(hits > 0, `skill shot reachable (${hits}/30 launches)`); }
// 8. Every ramp can be entered from a flipper shot (sweep flip timing)
{ const found = {}; for (let side of ['left', 'right']) for (let x = 0; x < 30; x++) for (let delay = 0; delay < 12; delay++) {
    const g = newGame(); g.start(1); g.on((t, d) => { if (t === 'ramp' || t === 'orbit') found[d.id] = (found[d.id] || 0) + 1; });
    const f = g.flippers[side]; const px = side === 'left' ? 255 + x * 1.5 : 433 - x * 1.5;
    Object.assign(g.ball, { mode: 'free', x: px, y: 1260, vx: 0, vy: 50 });
    run(g, delay / 60); g.setFlipper(side, true); run(g, 2.6); }
  for (const id of ['drawbridge', 'bumpers-ramp', 'castle', 'treasury', 'bumpers', 'loop-l', 'loop-r']) ok(found[id] > 0, `shot "${id}" makeable from a flipper (${found[id] || 0} hits in sweep)`); }
// 9. Quest: gates -> lock x2 -> multiball -> jackpot -> dragon -> slain
{ const g = newGame(); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 2);
  const s = g.rules, shot = (id, ball) => g.emit('ramp', { id, name: id.toUpperCase(), ball });
  for (let i = 0; i < 3; i++) { shot('bumpers-ramp'); run(g, 0.2); }
  ok(s.stage === 'siege' && s.bridgeUp, 'three ramps break the gates and raise the drawbridge');
  shot('castle'); ok(s.locks === 0, 'castle shot with the bridge up does not lock');
  shot('drawbridge'); ok(!s.bridgeUp, 'drawbridge shot lowers the bridge');
  shot('castle', g.ball); run(g, 2.5);
  ok(s.locks === 1 && g.balls.length === 1 && g.ball.mode !== 'gone', 'castle locks a ball and serves a new one');
  run(g, 2); shot('castle', g.ball); run(g, 3); shot('castle'); run(g, 1.5);
  ok(s.mb && g.ballsInPlay === 3, `third castle shot starts 3-ball multiball (${g.ballsInPlay} balls)`);
  const before = g.score; shot('castle'); ok(g.score - before >= 25000 && s.jackpots === 1, 'castle scores a jackpot during multiball');
  g.ballSave = 0;
  for (const b of g.balls.slice(1)) Object.assign(b, { mode: 'free', ramp: null, hold: null, x: 342, y: 1500, vx: 0, vy: 0 });
  run(g, 0.5);
  ok(!s.mb && s.stage === 'dragon' && g.ballsInPlay === 1, 'losing balls down to one ends multiball and wakes the dragon');
  for (let i = 0; i < 4; i++) shot('loop-l');
  ok(s.stats.slain === 1 && s.stage === 'gates' && s.level === 2 && s.extraLit, 'dragon loops slay the dragon, next level, extra ball lit');
  shot('castle', g.ball); ok(g.player.extraBalls === 1, 'castle collects the extra ball');
  const st = table.status(g, s); ok(st && st.text.includes('GATES'), 'status line: ' + st.text);
}
// 10. Extra ball: shoot again keeps the ball number
{ const g = newGame(); g.start(1); g.player.extraBalls = 1; g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 2);
  let bonus = null; g.on((t, d) => { if (t === 'bonus') bonus = d; });
  g.rules.ball = { ramps: 3, loops: 0, castles: 0, bumpers: 0, jackpots: 0, damage: 0 }; g.ballSave = 0; Object.assign(g.ball, { mode: 'free', x: 342, y: 1500, vx: 0, vy: 0 }); run(g, 5);
  ok(g.ballNumber === 1 && g.player.extraBalls === 0 && g.ball.mode === 'plunger', 'shoot again: same ball number');
  ok(bonus && bonus.base === 3000, 'end-of-ball bonus counts ramps'); }
// 11. Multiball ball save serves a replacement ball
{ const g = newGame(); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 1);
  g.addBall(495, 650, 0, 360); g.ballSave = 5; Object.assign(g.balls[1], { x: 342, y: 1500, vx: 0, vy: 0 }); run(g, 0.2);
  ok(g.ballsInPlay === 2 && !!g.plungerBall, 'multiball ball save serves a replacement'); g.ballSave = 0; let launched = false; g.on(t => { if (t === 'launch') launched = true; }); run(g, 1.5); ok(launched, 'replacement auto-launches'); }

// ---------- 12. Wizard mode (Dragon's Hoard) ----------
{ const g = begin(), s = g.rules; const msgs = []; g.on((t, d) => { if (t === 'message') msgs.push(d.text); });
  s.stage = 'dragon'; s.stats.slain = 1; s.level = 2; s.dragonMax = 150; s.dragonHP = 20; s.lastShot = -99;
  shot(g, 'loop-l');
  ok(s.stats.slain === 2 && s.stage === 'victory', 'second dragon slain: victory beat before the hoard');
  ok(s.dragonHP === s.dragonMax && s.dragonHP > 0, `next dragon HP is full right away (${s.dragonHP}/${s.dragonMax}), never 0/max`);
  ok(/SLAIN/.test(table.status(g, s).text), 'status during the victory beat: ' + table.status(g, s).text);
  g.ballSave = 999; // keep balls coming back so only the timer can end the mode
  run(g, 4);
  ok(s.stage === 'wizard' && g.ballsInPlay >= 2, `wizard starts after 3.6 s with an extra ball (${g.ballsInPlay} balls)`);
  ok(table.status(g, s).tone === 'gold' && /HOARD/.test(table.status(g, s).text), 'wizard status: ' + table.status(g, s).text);
  s.lastShot = -99; const b0 = g.score; shot(g, 'drawbridge');
  ok(g.score - b0 === 25000 * s.level * g.multiplier, `every major shot scores the hoard (+${g.score - b0})`);
  const bb = g.score; g.emit('bumper', { id: 'x' }); ok(g.score - bb === 1000 * g.multiplier, 'bumpers score 1000 during the hoard');
  ok(s.stage === 'wizard' && s.gates === 0, 'hoard shots do not advance the gates');
  run(g, 25); ok(s.stage === 'wizard', 'hoard still running before its 30 s are up');
  run(g, 5);
  ok(s.stage === 'gates' && s.wizardUntil === 0 && msgs.includes('THE HOARD IS SEALED'), 'hoard timer expiry seals it (back to the gates)');
}
{ // a new ball seals a running hoard
  const g = begin(), s = g.rules;
  s.stage = 'victory'; s.stats.slain = 2;
  s.wizardPending = true; g.emit('launch', { power: 0.5 }); run(g, 1);
  ok(s.stage === 'wizard', 'pending hoard opens on the next launch');
  drainAll(g, 8);
  ok(s.stage === 'gates' && g.state === 'playing' && g.ballNumber === 2 && !s.mb, 'draining out of the hoard seals it; next ball starts at the gates');
}
{ // ball drains during the victory beat: the hoard waits for the next ball instead of starting on an empty table
  const g = begin(), s = g.rules;
  s.stage = 'dragon'; s.stats.slain = 1; s.dragonHP = 5; s.lastShot = -99; shot(g, 'loop-r');
  ok(s.stage === 'victory', 'victory beat started');
  drainAll(g, 6);
  ok(s.wizardPending && s.stage === 'victory' && g.ballsInPlay === 1 && g.plungerBall, 'no ball in play at 3.6 s: hoard pending, no stray ball added');
  g.setPlunger(true); run(g, .5); g.setPlunger(false); run(g, 1.5);
  ok(s.stage === 'wizard' && !s.wizardPending, 'hoard opens once the next ball is launched');
}

// ---------- 13. Super jackpot ----------
{ const g = begin(), s = g.rules;
  s.stage = 'siege'; s.locks = 2; shot(g, 'castle', g.ball); run(g, 1.5);
  ok(s.mb && !s.superLit, 'multiball started, super not lit yet');
  for (let i = 1; i <= 3; i++) { s.lastShot = -99; shot(g, 'castle'); ok(s.superLit === (i === 3), `jackpot ${i}: super ${i === 3 ? 'lit' : 'not lit'}`); }
  const j = s.jackpot; s.lastShot = -99; const before = g.score; const jp = s.stats.jackpots;
  shot(g, 'drawbridge'); ok(s.superLit, 'a non-loop shot does not collect the super jackpot');
  s.lastShot = -99; const b2 = g.score; shot(g, 'loop-l');
  ok(g.score - b2 === j * 3 * g.multiplier, `dragon loop collects the super jackpot = 3x jackpot (+${g.score - b2}, jackpot ${j})`);
  ok(!s.superLit && s.stats.jackpots === jp + 1, 'super jackpot unlit after collecting, counted as a jackpot');
  s.lastShot = -99; const b3 = g.score; shot(g, 'loop-r'); ok(g.score - b3 < j * 3, 'a second loop is a normal multiball shot');
  ok(before < g.score, 'scores grew');
}

// ---------- 14. Pass & Play ----------
{ const g = begin(2);
  ok(g.playerCount === 2 && g.current === 0 && g.ballNumber === 1, '2 players: player 1, ball 1');
  const p1 = g.players[0], p2 = g.players[1];
  ok(p1.rules !== p2.rules, 'each player has their own rules state');
  for (let i = 0; i < 3; i++) shot(g, 'bumpers-ramp');
  const p1Stage = p1.rules.stage, p1Score = p1.score;
  ok(p1Stage === 'siege' && p2.rules.stage === 'gates', 'player 1 progress does not leak to player 2');
  drainAll(g);
  ok(g.current === 1 && g.ballNumber === 1 && g.score === 0, 'after player 1 drains, player 2 is up on ball 1 with 0 points');
  ok(g.rules === p2.rules && p1.rules.stage === p1Stage && p1.score >= p1Score, 'player 1 state kept while player 2 plays');
  g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 1);
  g.award(5000); drainAll(g);
  ok(g.current === 0 && g.ballNumber === 2, 'back to player 1, ball 2');
  let over = null; g.on((t, d) => { if (t === 'gameOver') over = d; });
  for (let n = 0; n < 4 && g.state === 'playing'; n++) { g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 1); if (g.current === 1) g.award(400000); drainAll(g); }
  ok(g.state === 'gameover' && over, 'game over after both players use their balls');
  ok(over && over.scores.length === 2 && over.score === Math.max(...over.scores) && over.scores[1] > over.scores[0], `winner = highest score (P1 ${over?.scores[0]}, P2 ${over?.scores[1]})`);
  ok(g.store.get('pinball.hs.' + table.id) === String(over.score) && storage.get('pinball.hs.' + table.id) === null, 'high score saved to the injected store only (real storage untouched)');
}

// ---------- 15. Engine edge cases ----------
{ ok(JSON.stringify(samplePath(buildPath([]), 3)) === JSON.stringify({ x: 0, y: 0, dx: 0, dy: -1 }), 'samplePath: empty path is safe');
  const one = samplePath(buildPath([[5, 7]]), 10); ok(one.x === 5 && one.y === 7 && Number.isFinite(one.dx), 'samplePath: single point is safe');
  const p = samplePath(buildPath([[0, 0], [10, 0]]), NaN); ok(p.x === 0 && p.dx === 1, 'samplePath: NaN distance clamps to the start');
  const off = offsetPolyline([[0, 0], [10, 0], [10, 0], [10, 10]], 2); ok(off.every(q => q.every(Number.isFinite)) && off[2][0] === 12, 'offsetPolyline: duplicate points keep a real offset');
  const sharp = offsetPolyline([[0, 0], [10, 0], [0, 0.1]], 2); ok(Math.hypot(sharp[1][0] - 10, sharp[1][1]) <= 2 * 2.5 + 1e-9, 'offsetPolyline: hairpin miter is clamped');
  const f = new Flipper({ id: 'l', side: 'left', x: 0, y: 0, length: 80, rest: 0.5, up: -0.5 }); f.pressed = true;
  f.update(0); f.update(-1); f.update(NaN); ok(f.angle === 0.5 && Number.isFinite(f.omega), 'Flipper.update ignores dt <= 1e-6');
  const w = new PhysicsWorld({ rng: () => 0.5 }); w.addSegment({ ax: 0, ay: 100, bx: 200, by: 100 });
  const ball = { x: 50, y: 50, vx: 10, vy: 0 }; w.stepBall(ball, 1 / 240); ball.vx = NaN; w.stepBall(ball, 1 / 240);
  ok([ball.x, ball.y, ball.vx, ball.vy].every(Number.isFinite), 'NaN velocity is reset, never spreads');
  ball.x = Infinity; w.stepBall(ball, 1 / 240); ok(Number.isFinite(ball.x) && ball.x < 100, 'non-finite position falls back to the last good one');
}
{ const g = begin(); g.serveBall(1.0); const pb = g.plungerBall;
  g.setPlunger(true); ok(!g.plungerHeld, 'plunger press ignored while a ball auto-plunges');
  g.setPlunger(false); ok(pb.mode === 'plunger', 'releasing does not launch an auto ball early');
  run(g, 1.3); ok(pb.mode !== 'plunger' && !g.plungerHeld, 'auto ball launches on its own timer');
  g.setPlunger(true); g.serveBall(0); ok(!g.plungerHeld, 'serving a ball clears a held plunger press');
}
{ const g = begin(); g.player.extraBalls = undefined; drainAll(g, 4); ok(g.state === 'playing' && g.ballNumber === 2, 'drain with a missing extraBalls field still advances');
  let fired = false; g.after(0.5, () => { fired = true; }); const seen = []; g.on(t => seen.push(t));
  g.destroy(); run(g, 2); ok(!fired && !seen.length && g._timers.length === 0, 'destroy() clears timers and listeners');
}
{ // same seed, same game
  const play = (seed) => { const g = new Game(table, { rng: rng(seed), storage: memoryStorage() }); g.start(1); g.setPlunger(true); run(g, .7); g.setPlunger(false); run(g, 8); return [g.score, Math.round(g.ball?.x ?? -1), Math.round(g.ball?.y ?? -1)].join(','); };
  ok(play(7) === play(7), 'seeded games are deterministic (' + play(7) + ')');
}

// ---------- 16. Regression: ball save, then a castle lock must serve a new ball ----------
{ const g = begin(), s = g.rules;
  g.ballSave = 5; Object.assign(g.ball, { mode: 'free', x: 342, y: 1500, vx: 0, vy: 0 }); run(g, 1.5);
  ok(g.balls.length === 1 && g.ball.mode === 'plunger' && !g.balls.some(b => b.mode === 'gone'), 'ball save leaves no drained ball behind in the list');
  g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 1.5);
  s.stage = 'siege'; s.locks = 0; shot(g, 'castle', g.ball); run(g, 3);
  ok(s.locks === 1 && g.ballsInPlay === 1 && g.ball && g.ball.mode !== 'gone', 'after a ball save, locking in the castle still serves (and launches) a new ball');
}
{ // a full game with ball saves always reaches game over (no ball lost in limbo)
  const g = begin(); let saved = 0; g.on(t => { if (t === 'ballSaved') saved++; });
  for (let n = 0; n < 12 && g.state === 'playing'; n++) {
    if (g.plungerBall) { g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 1); }
    g.ballSave = n % 2 ? 5 : 0; for (const b of g.balls) Object.assign(b, { mode: 'free', x: 342, y: 1500, vx: 0, vy: 0 }); run(g, 6);
    if (g.state === 'playing') ok(g.balls.length > 0 && g.balls.every(b => b.mode !== 'gone'), `ball ${n}: a live ball is always available`);
  }
  ok(g.state === 'gameover' && saved > 0, `game ends normally after ${saved} ball saves`);
}

// ---------- 17. TILT freezes progress (QA defect) ----------
{ const g = begin(), s = g.rules; for (let i = 0; i < 4; i++) g.nudge(1);
  for (let i = 0; i < 3; i++) shot(g, 'bumpers-ramp');
  ok(g.tilted && s.stage === 'gates' && s.gates === 0, 'tilted: ramps do not break the gates');
  s.stage = 'siege'; s.locks = 1; shot(g, 'castle', g.ball);
  ok(s.locks === 1 && g.balls.length === 1 && g.ball.mode !== 'gone', 'tilted: castle does not lock the ball');
  s.locks = 2; shot(g, 'castle'); run(g, 1.5); ok(!s.mb && g.ballsInPlay === 1, 'tilted: no multiball (no balls added)');
  s.extraLit = true; shot(g, 'castle'); ok(g.player.extraBalls === 0 && s.extraLit, 'tilted: extra ball not collected');
  s.stage = 'dragon'; s.dragonHP = 5; shot(g, 'loop-l'); ok(s.stats.slain === 0 && s.dragonHP === 5, 'tilted: no dragon damage');
  const m = g.multiplier; g.emit('lanesComplete', { group: 'top' }); ok(g.multiplier === m, 'tilted: lanes give no multiplier');
}
{ const g = begin(), s = g.rules; s.stage = 'siege'; s.locks = 2; shot(g, 'castle'); for (let i = 0; i < 4; i++) g.nudge(1); run(g, 1.5);
  ok(g.ballsInPlay === 1, 'tilt right after multiball starts cancels the pending extra balls'); }

// ---------- 18. Wizard keeps its full timer down to one ball (QA defect: ended on multiballEnd) ----------
{ const g = begin(), s = g.rules; s.stage = 'victory'; s.wizardPending = true; g.emit('launch', {}); run(g, 1);
  ok(s.stage === 'wizard' && g.ballsInPlay === 2, 'hoard running with 2 balls'); g.ballSave = 0;
  Object.assign(g.balls[1], { mode: 'free', ramp: null, hold: null, x: 342, y: 1500, vx: 0, vy: 0 }); run(g, .3);
  ok(s.stage === 'wizard' && s.wizardUntil - g.time > 25, 'losing one ball does not end the hoard early (HUD timer stays true)');
  g.rules.stage = 'wizard'; for (let i = 0; i < 4; i++) g.nudge(1); g.ballSave = 0;
  for (const b of g.balls) Object.assign(b, { mode: 'free', ramp: null, hold: null, x: 342, y: 1500, vx: 0, vy: 0 }); run(g, 0.3);
  ok(s.stage === 'gates', 'draining the last ball seals the hoard'); }

// ---------- 19. Plunger / pause / game over hygiene ----------
{ const g = begin(); g.serveBall(0); g.setPlunger(true); run(g, .5); g.paused = true; g.setPlunger(false); g.paused = false; run(g, .1);
  ok(g.plungerCharge === 0 && !g.plungerHeld && !!g.plungerBall, 'plunger released during pause springs back (no leftover charge)');
  g.setPlunger(true); run(g, .05); g.setPlunger(false); ok(g.lastLaunchPower < 0.15, `a quick tap after that is a soft launch (${g.lastLaunchPower.toFixed(2)})`); }
{ const g = begin(); g.player.ball = 3; g.after(20, () => g.message('LATE')); drainAll(g, 4);
  ok(g.state === 'gameover' && g._timers.length === 0, 'game over clears pending timers'); }
{ const g = begin(), s = g.rules; s.stage = 'siege'; s.locks = 2; shot(g, 'castle'); run(g, 1.5); g.start(1); run(g, 2);
  ok(g.ballsInPlay === 1 && g.ball.mode === 'plunger' && !g.rules.mb && g.multiplier === 1 && g.ballSave === 0, 'restart during multiball: one ball, fresh rules'); }

// ---------- 20. Physics checks on the real table ----------
{ const g = newGame(); g.start(1); let srch = 0, hits = 0; g.on(t => { if (t === 'ballSearch') srch++; if (t === 'bumper') hits++; });
  Object.assign(g.ball, { mode: 'free', x: 589, y: 967 - 16 - 13.5, vx: 0, vy: 0 }); run(g, 3);
  const away = !g.ball || g.ball.mode !== 'free' || Math.abs(g.ball.x - 589) > 20 || g.ball.y > 1000;
  ok(srch === 0 && away, `ball dropped dead-centre on a bumper falls off it (${hits} hits, no ball search)`); }
{ const g = begin(); let srch = 0; g.on(t => { if (t === 'ballSearch') srch++; }); g.setFlipper('left', true); run(g, .3);
  const f = g.flippers.left; Object.assign(g.ball, { mode: 'free', x: f.x + 50, y: f.y - 60, vx: 0, vy: 0 }); run(g, 8);
  ok(srch === 0 && g.ball.mode === 'free' && g.ball.y < f.y, 'a ball cradled on a held flipper for 8 s is left alone (no ball search)'); }
{ const g = begin(); let srch = 0; g.on(t => { if (t === 'ballSearch') srch++; });
  Object.assign(g.ball, { mode: 'free', x: 143, y: 840 - 4 - 13.5, vx: 0, vy: 0 }); run(g, 3); ok(srch === 1, 'a ball resting away from the flippers is rescued by ball search'); }
{ const g = begin(); let k = []; g.on((t, d) => { if (t === 'kickback') k.push(d.id); });
  Object.assign(g.ball, { mode: 'free', x: 74, y: 1120, vx: 0, vy: 200 }); run(g, 1.2);
  ok(k[0] === 'kickL' && !g.kickbacks[0].lit && g.ball.y < 1150, 'lit kickback rescues the ball and goes out');
  Object.assign(g.ball, { mode: 'free', x: 74, y: 1120, vx: 0, vy: 200 }); g.ballSave = 0; run(g, 2);
  ok(k.filter(x => x === 'kickL').length === 1, 'an unlit kickback does not fire again on the same ball');
  run(g, 4); ok(g.kickbacks.every(x => x.lit), 'kickbacks re-arm for the next ball'); }

// ---------- 21. Rules details ----------
{ const g = begin(), s = g.rules; shot(g, 'drawbridge'); run(g, 3.9); shot(g, 'bumpers-ramp'); const c1 = s.combo; run(g, 4.1); shot(g, 'bumpers-ramp');
  ok(c1 === 2 && s.combo === 1, 'combo: shots 3.9 s apart chain, 4.1 s apart do not');
  shot(g, 'loop-l'); ok(table.status(g, s).combo === 2, 'status shows the live combo'); run(g, 4.1); ok(table.status(g, s).combo === 0, 'status combo clears after 4 s'); }
{ const g = begin(), s = g.rules; shot(g, 'drawbridge'); run(g, 3); shot(g, 'treasury'); const lit = s.treasureLit; s.lastShot = -99; const sc = g.score; shot(g, 'castle');
  ok(lit && !s.treasureLit && g.multiplier === 2 && g.score - sc >= 15000, 'drawbridge -> treasury lights the treasure; castle collects it (+1X)');
  const g2 = begin(); shot(g2, 'drawbridge'); run(g2, 7.2); shot(g2, 'treasury'); ok(!g2.rules.treasureLit, 'treasure combo expires after 7 s'); }
{ const g = begin(), s = g.rules; for (let i = 0; i < 4; i++) { s.extraLit = s.extraGiven < 2; shot(g, 'castle'); }
  ok(g.player.extraBalls === 2 && s.extraGiven === 2, 'at most 2 extra balls per game');
  s.stats.loops = 4; s.lastShot = -99; shot(g, 'loop-l'); ok(!s.extraLit, 'the 5th loop does not relight a 3rd extra ball'); }
{ const g = begin(), s = g.rules; s.ball = { ramps: 5, loops: 2, castles: 1, bumpers: 30, jackpots: 1, damage: 40 }; g.addMultiplier(2);
  let info, bon, nb = -1; g.on((t, d) => { if (t === 'drain') info = d; if (t === 'bonus') bon = d; if (t === 'newBall' && nb < 0) nb = g.time; });
  const sc = g.score, t0 = g.time; drainAll(g, 6);
  ok(bon.base === 38000 && bon.total === 114000 && g.score - sc === 114000, `bonus = sum x multiplier (${bon.base} x ${bon.mult})`);
  ok(info.delay > 4 && nb - t0 >= info.delay - 0.05, `drain waits for the bonus count (${info.delay.toFixed(1)} s, next ball at ${(nb - t0).toFixed(1)} s)`); }
{ const g = begin(), s = g.rules; s.stage = 'dragon'; s.dragonHP = 1; s.lastShot = -99; shot(g, 'loop-l');
  ok(s.level === 2 && s.dragonMax === 120 && s.dragonHP === 120 && /0\/4/.test(table.status(g, s).text), 'level 2: dragon 120 HP, gates need 4 shots');
  for (let i = 0; i < 4; i++) shot(g, 'bumpers-ramp'); shot(g, 'drawbridge'); s.locks = 2; shot(g, 'castle'); ok(s.jackpot === 50000, 'level 2 jackpot starts at 50,000'); }
{ const g = begin(), s = g.rules; const cases = { gates: [{}, ''], siege: [{ stage: 'siege', locks: 2 }, ''], mb: [{ mb: true }, 'fire'], dragon: [{ mb: false, stage: 'dragon', dragonHP: 40, dragonMax: 100 }, 'dragon'], victory: [{ stage: 'victory' }, 'gold'], wizard: [{ stage: 'wizard', wizardUntil: g.time + 12.2 }, 'gold'] };
  let bad = []; for (const [k, [set, tone]] of Object.entries(cases)) { Object.assign(s, set); const st = table.status(g, s); if (st.tone !== tone || !st.text) bad.push(k); if (k === 'dragon' && st.hp !== 0.4) bad.push('hp'); if (k === 'wizard' && !/13s/.test(st.text)) bad.push('timer'); }
  ok(!bad.length, 'status text/tone/hp correct for every stage ' + bad.join()); }
for (const n of [3, 4]) { const g = begin(n); const order = ['1:1']; let over = null; g.on((t, d) => { if (t === 'newBall') order.push(`${d.player}:${d.ball}`); if (t === 'gameOver') over = d; });
  for (let k = 0; k < n * 3 + 2 && g.state === 'playing'; k++) { if (g.plungerBall) { g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 1); } g.award(1000 * (g.current + 1)); drainAll(g, 5); }
  const want = []; for (let b = 1; b <= 3; b++) for (let p = 1; p <= n; p++) want.push(`${p}:${b}`);
  ok(order.join() === want.join() && over?.scores.join() === Array.from({ length: n }, (_, i) => 3000 * (i + 1)).join(), `${n} players: rotation ${order.length} turns, per-player scores, game over`); }

// ---------- 22. Drawbridge & dungeon well (real rides through the ramp stops) ----------
const siegeUp = () => { const g = begin(), s = g.rules; for (let i = 0; i < 3; i++) { shot(g, 'bumpers-ramp'); run(g, 0.2); } run(g, 1); return [g, s]; };
{ const [g, s] = siegeUp(); const ev = []; g.on((t, d) => ev.push([t, d?.id, d?.event]));
  ok(s.bridgeUp && table.status(g, s).text.includes('DRAWBRIDGE'), 'siege starts with the bridge raised (status says so)');
  g.rideRamp(g.ball, 'castle', { speed: 600 }); run(g, 3);
  ok(ev.some(e => e[2] === 'bridgeBump') && !ev.some(e => e[0] === 'ramp' && e[1] === 'castle') && s.locks === 0, 'castle ride with the bridge up bumps the bridge and rolls back (no lock)');
  ok(g.ball && g.ball.mode === 'free' && g.ballsInPlay === 1, 'the bounced ball is back in play');
  ev.length = 0; Object.assign(g.ball, { mode: 'free', vx: 0, vy: 0 }); g.rideRamp(g.ball, 'drawbridge', { speed: 600 }); for (let i = 0; i < 300 && !ev.some(e => e[2] === 'lowerBridge'); i++) run(g, 1 / 60); run(g, 0.2);
  ok(g.ball.mode === 'ramp' && ev.some(e => e[2] === 'lowerBridge') && !s.bridgeUp, 'drawbridge ride pauses at the gate and lowers the bridge');
  const until = (f, t = 6) => { for (let i = 0; i < t * 60 && !f(); i++) run(g, 1 / 60); };
  until(() => ev.some(e => e[0] === 'ramp' && e[1] === 'drawbridge')); ok(ev.some(e => e[0] === 'ramp' && e[1] === 'drawbridge') && g.ball?.mode === 'free', 'then the ball rolls out over it');
  g.ballSave = 30; Object.assign(g.ball, { x: 300, y: 1000, vx: 0, vy: 0 });
  ev.length = 0; Object.assign(g.ball, { mode: 'free', vx: 0, vy: 0 }); g.rideRamp(g.ball, 'castle', { speed: 600 }); run(g, 2);
  ok(s.locks === 1 && ev.some(e => e[0] === 'ramp' && e[1] === 'castle'), 'with the bridge down the castle locks');
  run(g, 3); ok(ev.some(e => e[0] === 'ramp' && e[1] === 'well') && g.ballsInPlay === 1 && g.ball.mode !== 'gone', 'the locked ball rolls into the well; a new ball is served');
  ok(!g.balls.some(b => b.mode === 'gone'), 'no gone balls linger after the well lock');
  Object.assign(g.ball, { mode: 'free', x: 300, y: 1000, vx: 0, vy: 0 }); run(g, 0.5); shot(g, 'castle', g.ball); run(g, 2.5);
  ok(s.locks === 2, 'second lock');
  run(g, 1); Object.assign(g.ball, { mode: 'free', x: 300, y: 1000, vx: 0, vy: 0 }); ev.length = 0; shot(g, 'castle', g.ball); run(g, 0.3);
  ok(s.mb && g.ballsInPlay === 1 && s.pendingMB, 'third shot: multiball waits for the ball to reach the well');
  run(g, 4); ok(g.ballsInPlay === 3 && !s.pendingMB && g.balls.every(b => b.mode !== 'gone'), `the well erupts with 3 balls (${g.ballsInPlay})`);
  ok(!s.bridgeUp, 'bridge stays down through multiball'); }
{ const [g, s] = siegeUp(); g.rideRamp(g.ball, 'treasury', { speed: 600 }); run(g, 5);
  ok(s.bridgeUp && g.ball.mode === 'free', 'treasury ride through the castle leaves the bridge raised (only opened momentarily)'); }
{ const [g, s] = siegeUp(); g.rideRamp(g.ball, 'castle', { speed: 600 }); for (let i = 0; i < 4; i++) g.nudge(1); run(g, 4);
  ok(g.tilted && s.locks === 0 && !g.balls.some(b => b.mode === 'held'), 'tilted: no lock and no ball left stuck at the bridge'); }
// ---------- 23. Audit regressions ----------
const park = (g) => Object.assign(g.ball, { mode: 'free', ramp: null, hold: null, x: 300, y: 1000, vx: 0, vy: 0 });
{ const [g, s] = siegeUp(); shot(g, 'drawbridge'); s.locks = 2; park(g); shot(g, 'castle', g.ball); run(g, 0.5);
  for (let i = 0; i < 4; i++) g.nudge(1); run(g, 3);
  ok(!s.pendingMB && !s.mb && s.locks === 2, 'tilt on the way into the well: multiball is lost, the siege stays ready (no stuck pending eruption)');
  ok(g.balls.length === 1 && g.ball.mode === 'free' && g.ball.y > 640, 'tilt on the way into the well: the ball rolls back out of the well');
  drainAll(g, 8); s.stage = 'siege'; s.bridgeUp = false; s.locks = 0; park(g); shot(g, 'castle', g.ball); run(g, 3);
  ok(s.locks === 1 && !g.balls.some(b => b.lockN), 'after that, the next castle shot locks normally (ball taken into the well)'); }
{ const [g, s] = siegeUp(); shot(g, 'drawbridge'); park(g); shot(g, 'castle', g.ball); run(g, 0.5);
  for (let i = 0; i < 4; i++) g.nudge(1); run(g, 0.9);
  ok(s.locks === 0 && g.balls.length === 1 && g.ball.mode === 'free', 'tilt during a lock ride: the lock is not counted, the ball rolls out'); }
{ const [g, s] = siegeUp(); g.emit('rampStop', { id: 'launch', event: 'castleGate' }); park(g); shot(g, 'castle', g.ball);
  ok(s.locks === 0 && s.bridgeOpenUntil > g.time, 'the bridge opening briefly for a launch does not let a castle shot lock'); }
{ const g = begin(); let fired = 0; g.player.ball = 3; g.ballSave = 0; park(g); g.ball.y = 1500; run(g, 0.05);
  const at = g._timers[0].at; g._timers.push({ at, fn: () => fired++ });
  for (let i = 0; i < 2000 && g.state === 'playing'; i++) g._tick(1 / 240);
  ok(g.state === 'gameover' && fired === 0, 'a timer due in the same tick as game over does not fire into the finished game'); }
{ const g = begin(); let fired = 0; g.after(0.5, () => fired++); g.start(1); run(g, 1); ok(fired === 0, 'restarting cancels the old game\'s timers'); }
// ---------- 24. Playtest quick wins ----------
{ const [g, s] = siegeUp(); shot(g, 'treasury'); ok(s.bridgeUp && s.bridgeHits === 1 && /1\/2/.test(table.status(g, s).text), 'one TREASURY shot cracks the bridge chains (1/2 in the status)');
  shot(g, 'treasury'); ok(!s.bridgeUp && s.bridgeHits === 0, 'a second TREASURY shot lowers the bridge');
  park(g); shot(g, 'castle', g.ball); run(g, 3); ok(s.locks === 1, 'and the castle then locks'); }
{ const [g, s] = siegeUp(); shot(g, 'treasury'); drainAll(g, 6); ok(s.bridgeUp && s.bridgeHits === 1, 'chain progress is kept across balls');
  for (let i = 0; i < 2; i++) { shot(g, 'bumpers-ramp'); } ok(s.bridgeHits === 1, 'other shots do not count toward the chains'); }
{ const g = begin(), s = g.rules; const msgs = []; g.on((t, d) => { if (t === 'message') msgs.push(d.text); });
  s.stage = 'dragon'; s.dragonHP = 5; s.extraGiven = 0; shot(g, 'loop-l');      // slay: "EXTRA BALL LIT" is due 2 s later
  ok(s.extraLit, 'slaying lights the extra ball');
  drainAll(g, 6);
  ok(!msgs.includes('EXTRA BALL LIT AT THE CASTLE'), 'a delayed message of a ball that drained is dropped (not shown during the drain / next ball)');
  ok(s.extraLit, '...but the extra ball stays lit'); }
{ const g = begin(), s = g.rules; const msgs = []; g.on((t, d) => { if (t === 'message') msgs.push(d.text); });
  for (let i = 0; i < 3; i++) shot(g, 'bumpers-ramp'); run(g, 1.2); ok(msgs.some(m => m.startsWith('GATES BROKEN')), 'delayed messages still show while the ball is in play'); }
// ---------- 25. Medium effort + deep polish ----------
{ const g = begin(), s = g.rules; const got = []; g.on((t, d) => { if (t === 'score' && d.label === 'COMBO') got.push(d.points); });
  for (const id of ['loop-l', 'treasury', 'drawbridge', 'treasury', 'bumpers-ramp', 'loop-r', 'treasury']) { shot(g, id); run(g, 0.5); }
  ok(JSON.stringify(got) === JSON.stringify([10000, 22500, 40000, 62500, 90000, 90000]), `combo pays 2,500 × n² capped at 6 (${got.join(', ')})`); }
{ const g = begin(), s = g.rules; const sfx = []; g.on((t, d) => { if (t === 'sfx') sfx.push(d.name); });
  s.stage = 'siege'; s.locks = 2; shot(g, 'castle'); run(g, 1.5);
  ok(sfx.includes('rumble'), 'multiball eruption plays the rumble');
  ok(!s.addLit, 'add-a-ball not lit at multiball start');
  g.emit('lanesComplete', { group: 'top' }); ok(s.addLit && /ADD-A-BALL/.test(table.status(g, s).text), 'completing the lanes in multiball lights add-a-ball (status says so)');
  const n0 = g.ballsInPlay; s.lastShot = -99; shot(g, 'castle'); run(g, 2);
  ok(g.ballsInPlay === n0 + 1 && !s.addLit && s.addUsed && sfx.includes('coins'), `the next castle jackpot adds a ball from the well (${n0} → ${g.ballsInPlay})`);
  g.emit('lanesComplete', { group: 'top' }); ok(!s.addLit, 'only one add-a-ball per multiball'); }
{ const g = begin(), s = g.rules; const sfx = []; g.on((t, d) => { if (t === 'sfx') sfx.push(d.name); });
  ok(s.dragonMax === 80, 'the first dragon has 80 HP');
  s.stage = 'dragon'; s.dragonHP = 5; shot(g, 'loop-l'); ok(s.stage === 'gates' && sfx.includes('roar'), 'first dragon slain: back to the gates (roar)');
  s.stage = 'dragon'; s.dragonHP = 5; shot(g, 'loop-l'); ok(s.stage === 'victory', 'second dragon opens the hoard');
  run(g, 4.5); ok(s.stage === 'wizard', 'hoard starts');
  g.ballSave = 0; drainAll(g, 8); s.stage = 'dragon'; s.dragonHP = 5; shot(g, 'loop-l'); ok(s.stage === 'victory', 'the third dragon opens the hoard too (every dragon from the second on)'); }
{ const g = newGame(); g.start(1, { mode: 'tournament' }); ok(g.tournament && g.ballSaveSeconds === 8, 'tournament: 8 s ball save');
  g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, .5); ok(Math.abs(g.ballSave - 8) < 0.7, `tournament ball save starts at 8 s (${g.ballSave.toFixed(1)})`);
  g.kickbacks[0].lit = false; g._saveKicks(); g.ballSave = 0; drainAll(g, 6);
  ok(g.kickbacks[0].lit === false && g.kickbacks[1].lit, 'tournament: a used kickback stays off on the next ball');
  const ev = []; g.on(t => ev.push(t)); for (const l of g.lanes) l.lit = false; for (const l of g.lanes) g._laneRollover(l);
  ok(g.kickbacks.every(k => k.lit) && ev.includes('kickbackLit'), 'tournament: completing the top lanes re-lights the kickbacks'); }
{ const g = newGame(); g.start(2, { mode: 'tournament' }); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, .5);
  g.kickbacks[1].lit = false; g._saveKicks(); g.ballSave = 0; drainAll(g, 6);
  ok(g.current === 1 && g.kickbacks.every(k => k.lit), 'tournament pass & play: player 2 starts with both kickbacks');
  g.ballSave = 0; drainAll(g, 6); ok(g.current === 0 && !g.kickbacks[1].lit, 'player 1 gets their used kickback back as it was'); }
{ const g = newGame(); g.start(1); ok(!g.tournament && g.ballSaveSeconds === 15, 'casual: the table ball save (15 s)');
  g.player.ball = 3; g.score = 777; g.ballSave = 0; drainAll(g, 4);
  g.start(1, { mode: 'tournament' }); ok(g.highScore === 0, 'tournament keeps its own high score');
  g.player.ball = 3; g.score = 555; g.ballSave = 0; drainAll(g, 4); g.start(1, { mode: 'casual' });
  ok(g.highScore === 777, 'casual high score untouched by the tournament game'); }
{ const g = begin(), s = g.rules; const sfx = []; g.on((t, d) => { if (t === 'sfx') sfx.push(d.name); });
  for (let i = 0; i < 3; i++) shot(g, 'bumpers-ramp'); shot(g, 'drawbridge'); ok(sfx.includes('bridge'), 'lowering the bridge plays the chain + thud effect'); }
console.log(`\n${passes} passed, ${fails} failed`);
if (fails) process.exitCode = 1;
