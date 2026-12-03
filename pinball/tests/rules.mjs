import { Game } from '../js/engine/game.js';
import table from '../js/tables/dragon-castle.js';
const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
const run = (g, s) => { for (let i = 0; i < s * 60; i++) g.update(1 / 60); };
// 1. Tilt
{ const g = new Game(table); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 2);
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
{ const g = new Game(table); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false);
  for (let i = 0; i < 6; i++) { g.nudge(1); run(g, 2.5); } ok(!g.tilted, 'one nudge every 2.5s never tilts'); }
// 3. Pause freezes
{ const g = new Game(table); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, .5);
  const p = [g.ball.x, g.ball.y]; g.paused = true; run(g, 2); ok(p[0] === g.ball.x && p[1] === g.ball.y, 'pause freezes the ball'); g.paused = false; }
// 4. Pause while plunger held
{ const g = new Game(table); g.start(1); g.setPlunger(true); run(g, .3); g.paused = true; g.setFlipper('right', false); g.setPlunger(false); g.paused = false; run(g, 1);
  ok(!g.plungerHeld && g.ball.mode === 'plunger', 'pausing releases a held plunger without launching'); }
// 5. Restart mid-drain clears pending timers
{ const g = new Game(table); g.start(1); g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 16);
  Object.assign(g.ball, { mode: 'free', x: 342, y: 1400, vx: 0, vy: 300 }); run(g, 0.3); g.start(1); run(g, 3);
  ok(g.ballNumber === 1 && g.score === 0 && g.ball.mode === 'plunger', 'restart during drain starts clean'); }
// 6. High score
{ const g = new Game(table); g.start(1); g.score = 123456; g.player.ball = 3; Object.assign(g.ball, { mode: 'free', x: 342, y: 1500, vx: 0, vy: 0 }); g.ballSave = 0; run(g, 3);
  ok(g.state === 'gameover' && g.highScore >= 123456, 'game over stores high score'); }
// 7. Skill shot reachable
{ let hits = 0; for (let n = 0; n < 30; n++) { const g = new Game(table); g.start(1); g.on(t => { if (t === 'message') {} }); let sk = false; g.on((t, d) => { if (t === 'message' && d.text === 'SKILL SHOT!') sk = true; });
  g.setPlunger(true); run(g, .9); g.setPlunger(false); run(g, 4); if (sk) hits++; } ok(hits > 0, `skill shot reachable (${hits}/30 launches)`); }
// 8. Every ramp can be entered from a flipper shot (sweep flip timing)
{ const found = {}; for (let side of ['left', 'right']) for (let x = 0; x < 30; x++) for (let delay = 0; delay < 12; delay++) {
    const g = new Game(table); g.start(1); g.on((t, d) => { if (t === 'ramp' || t === 'orbit') found[d.id] = (found[d.id] || 0) + 1; });
    const f = g.flippers[side]; const px = side === 'left' ? 255 + x * 1.5 : 433 - x * 1.5;
    Object.assign(g.ball, { mode: 'free', x: px, y: 1260, vx: 0, vy: 50 });
    run(g, delay / 60); g.setFlipper(side, true); run(g, 1.2); }
  for (const id of ['drawbridge', 'bumpers-ramp', 'castle', 'treasury', 'bumpers', 'loop-l', 'loop-r']) ok(found[id] > 0, `shot "${id}" makeable from a flipper (${found[id] || 0} hits in sweep)`); }
