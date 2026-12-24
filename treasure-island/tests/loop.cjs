// Loop, physics and state checks: frame rates, tunneling, state left over from the last game, long pauses, touch, rotation, tilt.
//   NODE_PATH=$(npm root -g) [PORT=8845] node tests/loop.cjs
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = process.env.PORT || '8845';
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', PORT], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
  const b = await chromium.launch(), errs = []; let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, x); };
  const open = async () => { const p = await (await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' })).newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0; window.requestAnimationFrame = (f) => r((t) => { window.__raf++; f(t); }); });
    await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(500); return p; };
  // manual stepping: the page's own loop is held still (paused) and the test drives update() itself
  const kit = () => { const g = __pinball.game, inp = __pinball.input; g.sfx.enabled = false; g.sfx.musicOn = false; g.onBallSummary = null; g.onGameOver = null; g.paused = true;
    window.K = { g, inp, step: (dt = 1 / 60) => { g.paused = false; g.update(dt); g.paused = true; }, clear: () => { g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0; g.balls.slice().forEach((x) => g.world.removeBall(x)); } }; };

  const phys = async () => {
    const p = await open(); await p.evaluate(kit);
    // the same shots (same real-time delays) at 30 / 60 / 120 Hz, sliced the way main.js slices a frame
    const rate = await p.evaluate(() => { const { g, inp, step, clear } = K, out = {}; g.newGame(); g.hitStop = () => {};
      for (const hz of [30, 60, 120]) { const o = { ramp: 0, n: 0, vmax: 0 }, fr = 1 / hz, sl = Math.ceil(fr * 60 - 0.2), tick = () => { for (let i = 0; i < sl; i++) step(fr / sl); };
        for (const side of ['L', 'R']) { const f = g.flippers.find((q) => q.side === side), s = side === 'L' ? 1 : -1, hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; };
          for (let k = 0; k < 12; k++) for (let d = 4; d <= 20; d += 2) { clear(); g.vars.railRest = -99; hold(false); const ball = g.addBall(f.x + s * (10 + k * 2), f.y - 30, 0, 0);
            for (let t = 0; t < d / 60 - 1e-6; t += fr) tick(); hold(true); let v = 0, r = 0; for (let t = 0; t < 1.6 && !r; t += fr) { tick(); if (t > 0.33) hold(false); if (!g.balls.includes(ball)) break; v = Math.max(v, Math.hypot(ball.vx, ball.vy)); if (ball.ride) r = 1; }
            o.n++; o.ramp += r; o.vmax += v; } }
        out[hz] = [Math.round(100 * o.ramp / o.n), Math.round(o.vmax / o.n)]; } inp.reset(); delete g.hitStop; return out; });
    const R = Object.values(rate); ok('30 / 60 / 120 Hz: same shots, same results [ramps %, top speed]', Math.max(...R.map((r) => r[0])) - Math.min(...R.map((r) => r[0])) <= 6 && Math.max(...R.map((r) => r[1])) / Math.min(...R.map((r) => r[1])) < 1.05, JSON.stringify(rate));
    // balls thrown at the top speed everywhere while both flippers flap
    const tun = await p.evaluate(() => { const { g, inp, step, clear } = K; g.newGame(); const q0 = g.qa.guard; let nan = 0, out = 0; const at = [];
      for (let i = 0; i < 1500; i++) { clear(); const a = Math.random() * 7, x = 180 + Math.random() * 300, y = 640 + Math.random() * 360, b = g.addBall(x, y, Math.cos(a) * 4600, Math.sin(a) * 4600), k0 = g.qa.guard;
        for (let j = 0; j < 45 && g.balls.includes(b); j++) { inp.left = inp.right = j % 12 < 6; step(); if (!Number.isFinite(b.x + b.y + b.vx + b.vy)) { nan++; break; } if (b.x < 0 || b.x > g.table.width || b.y < -20 || b.y > g.table.height + 40) { out++; break; } }
        if (g.qa.guard > k0) at.push([Math.round(b.x), Math.round(b.y)]); } inp.reset(); return { nan, out, guard: g.qa.guard - q0, at: at.slice(0, 6) }; });
    ok('1500 balls at top speed: none leaves the table, none passes a wall, no NaN', !tun.nan && !tun.out && tun.guard <= 1, JSON.stringify(tun));
    // tilt with a ball in every corner of the lower table: the turn must end
    const tilt = await p.evaluate(() => { const { g, step, clear } = K, res = []; g.continueBall = () => {};
      for (const x of [65, 113, 200, 332, 470, 549, 599]) { g.newGame(); clear(); g.addBall(x, 800, 0, 0); g.doTilt(); let t = 0; while (g.state === 'play' && t < 25) { step(); t += 1 / 60; } res.push([x, +t.toFixed(1), g.qa.stuck.length]); } return res; });
    ok('tilt: the turn always ends [x, seconds, stuck]', tilt.every((r) => r[1] < 12), JSON.stringify(tilt));
    await p.close();
  };

  const state = async () => {
    const p = await open(); await p.evaluate(kit);
    const stop = await p.evaluate(() => { const { g, inp, step, clear } = K; let n = 0; const real = g.hitStop.bind(g); g.hitStop = (s) => { n++; real(s); };
      const shots = () => { n = 0; const f = g.flippers.find((q) => q.side === 'L'); for (let k = 0; k < 12; k++) { clear(); g.vars.railRest = -99; inp.left = false; g.addBall(f.x + 20 + k * 2, f.y - 30, 0, 0); for (let i = 0; i < 10; i++) step(); inp.left = true; for (let i = 0; i < 40; i++) step(); } inp.left = false; return n; };
      g.newGame(); const first = shots(); g.time += 300; shots(); g.newGame(); return [first, shots()]; });
    ok('impact freeze on strong flips works in the second game too [first, second]', stop[1] >= stop[0] * 0.6 && stop[0] > 0, JSON.stringify(stop));
    const pop = await p.evaluate(() => { const { g, step, clear } = K; g.newGame(); g._hitPos = null; g._hitAt = undefined; g.addScore(1000); const a = g.popups.length; clear(); g.addBall(300, 700, 0, 0); g.world.time += 200; g._hitPos = { x: 1, y: 1 }; g._hitAt = g.world.time; g.newGame(); step(); g.addScore(1000); return [a, g.popups.length]; });
    ok('no score popup at a hit of the last game', pop[0] === 0 && pop[1] === 0, JSON.stringify(pop));
    const msg = await p.evaluate(() => { const { g, step } = K, seen = []; localStorage.setItem('pb-buried-treasure-island', JSON.stringify({ v: 200000, spot: 'pots' }));
      g.newGame(); g.vars.buried = null; g.vars.dugBall = 1; g.ballNo = 1; const s = JSON.parse(JSON.stringify({ ...g.snapshot(), ballNo: 2, ballScore0: g.score }));
      const m = g.message.bind(g); g.message = (l, ...r) => { seen.push(l.join(' ')); m(l, ...r); }; g.restore(s); for (let i = 0; i < 240; i++) step(); delete g.message; localStorage.removeItem('pb-buried-treasure-island'); return [g.vars.buried, seen.filter((x) => /BURIED/.test(x))]; });
    ok('resumed game: no message about a treasure that was already dug up', !msg[0] && !msg[1].length, JSON.stringify(msg));
    // everything else a new game starts from: compare with a fresh page's first game
    const diff = await p.evaluate(() => { const { g, step } = K, snap = () => { const o = {}; for (const [k, v] of Object.entries(g)) if (['number', 'boolean', 'string'].includes(typeof v)) o[k] = v; o.pull = g.plunger.pull; o.auto = g.plunger.auto; o.balls = g.balls.length; o.timers = g.timers.length; return o; };
      g.newGame(); const a = snap(); g.addScore(5e6); g.nudge(1); g.nudge(1); g.hitStop(0.1); g.flash('#fff', 1); g.shake(20); g.plunger.auto = 0.2; for (let i = 0; i < 30; i++) step(); g.nudge(1); g.hitStop(0.1); g.newGame(); const c = snap(); return Object.keys(c).filter((k) => a[k] !== c[k] && !/^(shakeAmt|flash|_last)/.test(k)).map((k) => k + ': ' + a[k] + ' -> ' + c[k]); });
    ok('nothing else is carried into a new game', !diff.length, diff.join(', '));
    await p.close();
  };

  const live = async () => {
    const p = await open(), G = (f, a) => p.evaluate(f, a); await p.click('#btnStart'); await p.waitForTimeout(400);
    // a mission that counts within one game must start again after "restart" on the first ball
    const cnt = await G(async () => { const P = __pinball.progress, nap = (ms) => new Promise((r) => setTimeout(r, ms)); for (let i = 0; i < 2; i++) __pinball.game.event('ramp:skullL'); const a = P.count.game['ramp:skullL']; __pinball.game.score = 0; document.querySelector('#btnPause').click(); await nap(80); document.querySelector('#btnRestart').click(); await nap(300); return [a, P.count.game['ramp:skullL'] || 0, __pinball.game.ballNo]; });
    ok('restart on ball 1: mission counters start from zero [before, after, ball]', cnt[0] === 2 && cnt[1] === 0, JSON.stringify(cnt));
    const raf = async () => G(() => new Promise((r) => { const a = window.__raf; let n = 0; const f = () => (++n < 30 ? requestAnimationFrame(f) : r((window.__raf - a) / 30)); requestAnimationFrame(f); }));
    const r0 = await raf(); await G(() => { for (let i = 0; i < 10; i++) { document.querySelector('#btnPause').click(); document.querySelector('#btnRestart').click(); } }); const r1 = await raf();
    ok('10 restarts: still one game loop', Math.abs(r1 - r0) < 0.2, r0.toFixed(2) + ' -> ' + r1.toFixed(2));
    const gap = await G(async () => { const g = __pinball.game, nap = () => new Promise((r) => requestAnimationFrame(r)); await nap(); const t = g.time, e = performance.now(); while (performance.now() - e < 2500); await nap(); await nap(); return g.time - t; });
    ok('a 2.5 s freeze moves the game by a moment only', gap < 0.15, gap.toFixed(3) + ' s');
    const c = await p.context().newCDPSession(p), T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts }), st = () => G(() => [__pinball.input.left, __pinball.input.right]);
    const L = { x: 60, y: 500, id: 1 }, Rr = { x: 300, y: 400, id: 2 };
    await T('touchStart', [L]); await T('touchStart', [L, Rr]); const both = await st(); await T('touchEnd', [Rr]); const one = await st(); await T('touchEnd', []); const none = await st();
    ok('two thumbs: each releases its own flipper', both[0] && both[1] && one[0] && !one[1] && !none[0] && !none[1], JSON.stringify([both, one, none]));
    await T('touchStart', [L]); await T('touchCancel', []); ok('a cancelled touch releases the flipper', !(await st())[0]);
    await T('touchStart', [L]); await G(() => document.querySelector('#btnPause').click()); const held = await st(); await T('touchEnd', []); ok('pausing with a thumb down releases the flipper', !held[0]);
    await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(400); await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(500);
    const sz = await G(() => { const s = document.querySelector('#stage'), q = __pinball.renderer; return [q.canvas.width, Math.round(q.vw * q.dpr), Math.round(q.vw), s.clientWidth, __pinball.game.paused]; }); ok('turned and turned back: canvas fits again, game paused', sz[0] === sz[1] && Math.abs(sz[2] - sz[3]) < 12 && sz[4], JSON.stringify(sz));
    await p.close();
  };
  const run = (n, f) => f().catch((e) => ok(n + ' stopped', false, e.message.slice(0, 250)));
  await Promise.all([run('physics', phys), run('state', state)]); await run('live', live);
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
})();
