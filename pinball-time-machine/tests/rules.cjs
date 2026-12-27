// Drives the rules directly: eras, locks, multiball, warp, wizard, tilt, save/restore.
const { open } = require('./lib.cjs');
(async () => { const { b, p, errs } = await open(); const r = await p.evaluate(() => { const { game: g } = window.__pinball, log = [], ok = (n, c) => log.push((c ? 'PASS ' : 'FAIL ') + n), ev = {}; g.onEvent = e => ev[e] = (ev[e] || 0) + 1; g.onBallSummary = null;
  const T = g.table, cfg = T.config, run = s => { for (let t = 0; t < s; t += 1 / 60) { g.ballSaveUntil = Math.max(g.ballSaveUntil, 0); g.update(1 / 60); } };
  const fresh = () => { g.newGame(); g.balls.slice().forEach(x => g.world.removeBall(x)); g.vars.skill = null; };
  const shoot = id => { g.balls.slice().forEach(x => g.balls.length > 1 && !x.held && g.world.removeBall(x)); const rp = g.el[id], [x, y] = rp.path.pts[0], [dx, dy] = rp.dir; const q = g.addBall(x - dx * 30, y - dy * 30, dx * 1500, dy * 1500); let t = 0, was = ev['ramp:' + id] || 0; g.ballSaveUntil = g.time + 99; while ((ev['ramp:' + id] || 0) === was && t < 6) { g.update(1 / 60); t += 1 / 60; } return (ev['ramp:' + id] || 0) > was; };
  const clear = () => { run(.1); g.balls.slice().forEach(x => g.world.removeBall(x)); };
  fresh(); for (const id of ['horn', 'boiler', 'portal', 'loop', 'tower', 'orbit']) { fresh(); ok('shot ' + id + ' completes', shoot(id)); }
  for (const id of ['portal', 'tower']) { fresh(); shoot(id); const q = g.balls[0]; run(.05); ok(id + ' returns to inlane x=' + Math.round(q.x), id === 'portal' ? q.x < 140 : q.x > 535); }
  // eras
  fresh(); const order = [];
  for (let k = 0; k < 5; k++) { g.vars.portalLit = true; shoot('portal'); const e = g.vars.era; order.push(e?.id);
    let n = 0; while (g.vars.era && !g.vars.era.end && n++ < 40) { const id = g.vars.era.id; clear();
      if (id === 'jurassic') T.rules.hit(g, g.el.bumpL, g.addBall(400, 700, 0, 0)); else if (id === 'future') { run(.4); T.rules.hit(g, g.el.ship, g.addBall(400, 700, 0, 0)); } else if (id === 'west') T.rules.hit(g, g.el[['gear', 'gear', 'leverA', 'coil'][g.vars.era.hits]], g.addBall(400, 700, 0, 0)); else shoot(id === 'egypt' ? g.vars.era.at : 'tower'); }
    ok('era ' + order[k] + ' cleared', g.vars.era?.done); clear(); g.addBall(337, 700, 0, 0); g.ballSaveUntil = g.time + 9; for (let t = 0; t < 2.4; t += 1 / 60) { g.balls[0] && (g.balls[0].y = 700, g.balls[0].vy = 0); g.update(1 / 60); } }
  ok('five different eras', new Set(order).size === 5); ok('PARADOX waits/starts', !!g.vars.wiz);
  for (let t = 0; t < 4; t += 1 / 60) { if (!g.balls.length) g.addBall(337, 700, 0, 0); g.balls[0].y = 700; g.balls[0].vy = 0; g.update(1 / 60); } ok('PARADOX on', g.vars.wiz?.phase === 'on');
  for (const id of ['horn', 'boiler', 'portal', 'loop', 'tower', 'orbit']) { clear(); shoot(id); } ok('grand award', g.stats.grands === 1); run(3); ok('after wizard: portal open, eras reset', g.vars.portalLit && !g.vars.wiz && g.vars.played === 0);
  // locks → multiball → jackpots → super
  fresh(); shoot('horn'); ok('lock 1', g.vars.locks === 1); clear(); shoot('horn'); ok('lock 2', g.vars.locks === 2 && !g.vars.lockLit); clear(); shoot('horn'); ok('unlit horn = mystery', ev.mystery > 0);
  clear(); g.vars.lockLit = false; for (const l of ['leverA', 'leverA', 'leverA']) T.rules.hit(g, g.el[l], g.addBall(200, 700, 0, 0)); ok('levers light lock', g.vars.lockLit);
  g.balls.slice().forEach(x => g.world.removeBall(x)); shoot('horn'); ok('multiball', g.vars.multiball); let mx = 0; for (let t = 0; t < 5; t += 1 / 60) { g.ballSaveUntil = g.time + 9; g.update(1 / 60); mx = Math.max(mx, g.balls.length); } ok('3 balls out (' + mx + ')', mx === 3);
  for (let k = 0; k < 3; k++) { g.world.balls.slice(1).forEach(x => g.world.removeBall(x)); g.addBall(337, 800, 0, 0); g.vars.multiball = true; shoot('tower'); } ok('jackpots + super lit', g.stats.jackpots >= 3 && g.vars.superLit); run(.4); g.vars.multiball = true; g.vars.superLit = true; T.rules.hit(g, g.el.ship, g.addBall(400, 700, 0, 0)); ok('super jackpot', ev.superJackpot === 1);
  // clock → warp → secret era
  fresh(); g.vars.portalLit = false; g.vars.hour = 11; shoot('loop'); ok('time warp', g.vars.warp > 0); clear(); g.vars.portalLit = false; const s0 = g.score; shoot('portal'); ok('secret era', g.vars.era?.id === 'end');
  // resume
  fresh(); g.vars.hour = 7; g.vars.locks = 1; g.vars.played = 2; const snap = JSON.parse(JSON.stringify(g.snapshot())); g.restore(snap); ok('resume keeps progress', g.vars.hour === 7 && g.vars.locks === 1 && g.vars.played === 2 && g.state === 'play');
  g.restore({ ...snap, vars: { hour: 'x', locks: 99, gsc: null, low: [1], era: { id: 'zzz' } } }); run(.5); ok('resume survives broken save', g.vars.hour >= 0 && g.vars.locks <= 2 && g.vars.gsc.length === 3);
  // tilt and end of game
  fresh(); g.addBall(337, 900, 0, 0); g.nudge(1); g.nudge(1); g.nudge(1); ok('tilt', g.tilted); g.ballNo = 3; for (let t = 0; t < 12 && g.state !== 'over'; t += 1 / 60) g.update(1 / 60); ok('game over after ball 3', g.state === 'over');
  ok('bumpers active at end', ['bumpL', 'bumpR', 'bumpF'].every(i => g.el[i].active));
  return log; }); console.log(r.join('\n')); if (errs.length) console.log('ERR', errs[0]); await b.close(); process.exitCode = r.some(l => l.startsWith('FAIL')) || errs.length ? 1 : 0; })();
