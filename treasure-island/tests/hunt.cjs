// Treasure hunt: every rule of docs/spec-treasure-island-mode.md, driven through the real game loop.
//   NODE_PATH=$(npm root -g) node tests/hunt.cjs [screenshot-dir]        PORT=8850
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = +process.env.PORT || 8850;
(async () => {
  const dir = process.argv[2], srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' })).newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__pinball); await p.evaluate(() => localStorage.clear());
  const res = await p.evaluate(() => {
    const g = __pinball.game, out = [], ok = (n, c, x = '') => out.push([!!c, n, String(x)]); g.sfx.enabled = false; g.sfx.musicOn = false; g.paused = true;
    const step = (s = 1 / 60) => { for (let i = 0; i < Math.max(1, Math.round(s * 60)); i++) { g.paused = false; g.update(1 / 60); g.paused = true; } };
    const H = () => g.vars.hunt, clear = () => { g.balls.slice().forEach((x) => g.world.removeBall(x)); g.pending = 0; };
    // a ball parked on the table, out of the way
    const park = () => { clear(); const q = g.addBall(332, 760, 0, 0); q.__park = true; return q; };
    const hold = (s) => { for (let i = 0; i < Math.round(s * 60); i++) { const q = g.balls.find((x) => x.__park); if (q) { q.x = q.px = 332; q.y = q.py = 760; q.vx = q.vy = 0; q.still = 0; } step(); } };
    // ride a ramp to its end the real way; returns the points it paid
    const ride = (id, max = 6) => { clear(); const r = g.el[id], P = r.path.pts[0], q = g.addBall(P[0], P[1], 0, 0), s0 = g.score; q.ride = { ramp: r, s: 1, v: 2000, ox: 0, oy: 0, back: false }; let done = false; const e0 = g.onEvent; g.onEvent = (n, el) => { if (n === 'ramp:' + id) done = true; e0?.(n, el); }; for (let i = 0; i < max * 60 && !done; i++) step(); g.onEvent = e0; return g.score - s0; };
    const seven = () => { g.vars.map = {}; for (const id of ['skullL', 'laneR', 'boarding', 'skullR', 'deposit', 'pots', 'coins']) g.vars.map[id] = true; };
    const fresh = () => { g.newGame(); g.onBallSummary = null; g.vars.skill = null; g.vars.buried = null; g.saveArmed = false; park(); };
    const open = () => { fresh(); seven(); const got = ride('laneL'); return got; };
    const start = () => { const got = open(); park(); hold(1.6); return got; };

    let got = open(); ok('8th lamp pays 2,000,000 and opens the hunt', got >= 2000000 && got < 2200000 && H()?.phase === 'intro', got + ' ' + H()?.phase);
    ok('the opening shot is not a dig', H().n === 0 && !g.stats.digs);
    park(); hold(1.6); ok('clock starts at 45 after the intro', H().phase === 'on' && H().left > 44.5, H().left);

    // full run
    g.mult = 3; const pays = [], xs = []; let seq = true;
    for (let k = 0; k < 4; k++) { const x = H().x; xs.push(x); g.vars.hold = 0; const other = ['laneL', 'laneR'].find((q) => q !== x); if (k === 1) { const pay = ride(other); if (H().x !== x || H().n !== 1 || pay > 400000) seq = false; } g.vars.hold = 0; pays.push(ride(x)); }
    ok('a shot without the X pays the usual points and leaves the X', seq);
    ok('digs pay 1 / 1.5 / 2 / 2.5 million, not multiplied', pays.every((v, i) => { const extra = v - [1e6, 1.5e6, 2e6, 2.5e6][i]; return extra >= 0 && extra <= 1000000; }), pays);
    ok('the X never stays, first and fourth are not the right skull', xs.every((x, i) => x !== xs[i - 1]) && xs[0] !== 'skullR' && xs[3] !== 'skullR', xs);
    ok('fifth X = right skull', H().n === 4 && H().x === 'skullR'); g.vars.hold = 0;
    got = ride('skullR'); ok('grand treasure pays 8,000,000 and ends the hunt', got >= 8e6 && got <= 9e6 && H()?.phase === 'end' && g.stats.grands === 1, got);
    ok('the sum of the hunt is right', H().won === 15e6, H().won);
    ok('5 s of ball save after it', g.ballSaveUntil - g.time > 4.8);
    park(); hold(2.7); ok('then the hunt is off and the map is empty', H() === null && !Object.keys(g.vars.map).length, JSON.stringify(g.vars.map));

    // deposit and dig in one shot
    start(); H().n = 2; H().x = 'skullR'; g.vars.hold = 300000; got = ride('skullR'); ok('deposit and dig are both paid', got >= 2e6 + 600000, got);
    // rail rest, locks, combos
    ok('no rest for the ramps', g.el.skullL.enabled !== false && g.el.skullR.enabled !== false && !g.vars.comboLit);
    H().x = 'laneL'; g.vars.lockLit = true; g.vars.locks = 1; ride('skullL'); ok('the left skull does not swallow, locks are kept', g.vars.locks === 1 && g.vars.lockLit && !g.vars.multiball);
    ok('map lamps stay off', !Object.keys(g.vars.map).length);
    // random choice over many hunts
    let bad = 0; const cnt = {}; for (let n = 0; n < 60; n++) { start(); let prev = null; for (let k = 0; k < 4; k++) { const x = H().x; cnt[k + x] = 1; if (x === prev || ((k === 0 || k === 3) && x === 'skullR')) bad++; prev = x; g.table.rules.rampComplete(g, g.el[x], g.balls[0]); } if (H().x !== 'skullR') bad++; }
    ok('60 random hunts follow the X rules', !bad, Object.keys(cnt).length + ' kinds');

    // lost balls
    start(); const n0 = g.ballNo; let back = 0, froze = true;
    for (let k = 0; k < 3; k++) { clear(); g.addBall(332, 1105, 0, 400); step(0.1); const l0 = H().left; let w = 0; while (g.ballInLane() && w < 3) { step(); w += 1 / 60; } if (Math.abs(H().left - l0) > 0.05) froze = false; if (g.ballNo === n0 && g.state === 'play' && g.balls.length === 1) back++; for (let i = 0; i < 300 && g.balls[0]?.ride?.ramp.id === 'launch'; i++) step(); if (Math.abs(H().left - l0) > 0.05) froze = false; }
    ok('three lost balls come back by themselves', back === 3, back); ok('the clock waits for them', froze);
    // rolling back
    const x1 = H().x, n1 = H().n; clear(); { const r = g.el[x1], P = r.path.pts[0], q = g.addBall(P[0], P[1], 0, 0); q.ride = { ramp: r, s: 1, v: 300, ox: 0, oy: 0, back: false }; step(1.5); } ok('a ball that rolls back is not a dig', H().n === n1 && H().x === x1);
    // time up while riding
    start(); { const x = H().x; H().left = 0.1; const v = ride(x); ok('a ball already riding to the X still digs', v >= 1e6 && H()?.phase === 'end', v); }
    start(); H().left = 0.2; park(); hold(0.4); ok('time up ends the hunt', H()?.phase === 'end'); clear(); g.addBall(332, 1105, 0, 400); step(0.2); ok('a ball lost right after it is saved', g.state === 'play' && g.balls.length === 1);
    // tilt
    start(); g.doTilt(); step(); ok('tilt ends it', H() === null && g.score > 0);
    clear(); g.addBall(332, 1105, 0, 400); step(0.3); ok('and the ball is lost', g.state !== 'play');
    // multiball first
    fresh(); seven(); g.vars.multiball = true; clear(); { const q = g.addBall(332, 700, 0, 0), q2 = g.addBall(300, 700, 0, 0); g.table.rules.rampComplete(g, g.el.laneL, q); step(0.5); ok('finished in multiball: waits', H()?.phase === 'wait' && g.vars.multiball); }
    g.vars.multiball = false; park(); hold(0.5); const w1 = H().phase; hold(0.8); ok('starts 1 s after the multiball', w1 === 'wait' && H().phase === 'intro', w1 + ' ' + H().phase);
    // waiting and the ball is lost: next ball; last ball: cancelled
    const lose = () => { clear(); g.ballSaveUntil = 0; g.addBall(332, 1105, 0, 400); for (let i = 0; i < 400 && g.state !== 'over' && !(g.state === 'play' && g.ballInLane()); i++) step(); };
    fresh(); seven(); g.vars.multiball = true; g.table.rules.rampComplete(g, g.el.laneL, g.balls[0]); lose(); ok('ball lost while waiting: still waiting on the next ball', g.ballNo === 2 && H()?.phase === 'wait', g.ballNo + ' ' + H()?.phase);
    park(); hold(0.2); ok('and starts once that ball is on the table', H()?.phase === 'intro');
    fresh(); g.ballNo = 3; seven(); g.vars.multiball = true; g.table.rules.rampComplete(g, g.el.laneL, g.balls[0]); lose(); ok('lost on the last ball: cancelled', g.state === 'over' && H() === null, g.state);
    // save and resume in the middle
    fresh(); g.vars.map = { pots: true, coins: true }; g.ballBegin = g.progressState(); seven(); ride('laneL'); park(); hold(2); let snap = JSON.parse(JSON.stringify(g.snapshot())); g.restore(snap); ok('resume: hunt off, map as at the start of the ball', H() === null && Object.keys(g.vars.map).sort().join() === 'coins,pots' && g.ballNo === 1, JSON.stringify(g.vars.map));
    step(1); ok('resume: the game goes on', g.state === 'play');
    // restart
    start(); g.newGame(); ok('new game: hunt off, map empty', !H() && !Object.keys(g.vars.map).length);
    // buried treasure under the 8th lamp
    fresh(); seven(); g.vars.buried = { v: 100000, spot: 'laneL' }; got = ride('laneL'); ok('buried treasure under the 8th lamp is paid too', got >= 2100000 && !g.vars.buried && H()?.phase === 'intro', got);
    // practice
    g.newGame({ target: g.table.practice.targets[0], hits: 0, tries: 0 }); seven(); g.table.rules.rampComplete(g, g.el.laneL, g.balls[0] || g.addBall(332, 700, 0, 0)); ok('no hunt in practice', !H());
    g.newGame(); return out;
  });
  let bad = 0; for (const [c, n, x] of res) { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, c ? '' : x); }
  // pause + frame time + pictures on the live page
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.click('#btnStart'); await p.waitForTimeout(400);
  const setup = (n, left, x) => p.evaluate(([n, left, x]) => { const g = __pinball.game; g.vars.skill = null; if (!g.vars.hunt) { g.vars.map = {}; for (const id of ['skullL', 'laneR', 'boarding', 'skullR', 'deposit', 'pots', 'coins']) g.vars.map[id] = true; g.balls.slice().forEach((q) => g.world.removeBall(q)); const q = g.addBall(332, 760, 0, 0); g.table.rules.rampComplete(g, g.el.laneL, q); } const h = g.vars.hunt; if (n >= 0) { h.phase = 'on'; h.n = n; h.left = left; h.x = x; g.msg = null; g.msgQueue = []; } }, [n, left, x]);
  const shot = (n) => dir && p.screenshot({ path: path.join(dir, n + '.png') });
  await setup(-1); await p.waitForTimeout(500); await shot('h0'); await setup(1, 31, 'laneR'); await p.waitForTimeout(250); await shot('h1');
  const ft = await p.evaluate(() => new Promise((r) => { const a = []; let l = performance.now(); const f = (n) => { a.push(n - l); l = n; a.length < 120 ? requestAnimationFrame(f) : r(a.slice(5).sort((x, y) => x - y)[108]); }; requestAnimationFrame(f); }));
  console.log('INFO frame time p95 in the hunt (no GPU):', ft.toFixed(1), 'ms');
  await setup(4, 7, 'skullR'); await p.waitForTimeout(300); await shot('h2');
  await p.click('#btnPause').catch(() => {}); const a = await p.evaluate(() => [__pinball.game.paused, __pinball.game.vars.hunt.left]); await p.waitForTimeout(700); const c = await p.evaluate(() => __pinball.game.vars.hunt.left);
  const pz = a[0] && a[1] === c; if (!pz) bad++; console.log(pz ? 'PASS' : 'FAIL', 'pause stops the clock', a, c);
  if (errs.length) bad++; console.log(errs.length ? 'FAIL' : 'PASS', 'no page errors', errs.join(' | '));
  await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
})();
