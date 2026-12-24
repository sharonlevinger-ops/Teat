// UI flow on the real page: start -> launch -> multiball -> loot lost -> game over -> treasure buried -> dug up next game; save/resume; frame time.
//   NODE_PATH=$(npm root -g) node tests/flow.cjs [url-or-file] [screenshot-dir]
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', '8831'], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
  const url = process.argv[2] || 'http://localhost:8831/', dir = process.argv[3];
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' })).newPage(), errs = [];
  let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, x); };
  p.on('pageerror', (e) => errs.push(e.message)); p.on('requestfailed', (r) => errs.push('failed ' + r.url().slice(0, 90)));
  const shot = (n) => dir && p.screenshot({ path: path.join(dir, n + '.png') });
  const G = (f, a) => p.evaluate(f, a), wait = (f, ms = 9000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false);
  await p.goto(url); await p.waitForFunction(() => window.__pinball); await p.click('#btnStart'); await p.waitForTimeout(500);
  // a finger rests on the button for ~100 ms
  const c = await p.context().newCDPSession(p); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 345, y: 615 }] }); await p.waitForTimeout(100); await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  ok('launch: ball reaches the table', await wait(() => { const q = __pinball.game; return q.vars.skill === null && q.balls.some((x) => x.free && x.x < 640); }));
  const ride = () => G(() => { const g = __pinball.game, r = g.el.skullL; g.vars.lockLit = true; g.balls.slice().forEach((x) => g.world.removeBall(x)); const x = g.addBall(178, 506, 0, 0); x.ride = { ramp: r, s: 1, v: 1500, ox: 0, oy: 0, back: false }; });
  await ride(); ok('left skull locks a ball', await wait(() => __pinball.game.vars.locks === 1)); await shot('lock');
  await G(() => { __pinball.game.vars.locks = 2; }); await ride();
  ok('third lock: 3-ball multiball', await wait(() => __pinball.game.balls.length === 3)); await shot('multiball');
  const ft = await G(() => new Promise((res) => { const a = []; let l = performance.now(); const f = (n) => { a.push(n - l); l = n; a.length < 120 ? requestAnimationFrame(f) : res(a.slice(5).sort((x, y) => x - y)[Math.floor(a.length * 0.95) - 5]); }; requestAnimationFrame(f); }));
  console.log('INFO frame time p95 (software rendering here, no GPU):', ft.toFixed(1), 'ms');
  await G(() => { const g = __pinball.game; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.pending = 0; g.vars.multiball = false; g.ballSaveUntil = 0; g.vars.hold = 300000; const x = g.addBall(518, 562, 0, 0); x.ride = { ramp: g.el.skullR, s: 1, v: 1500, ox: 0, oy: 0, back: false }; g.__s = g.stats.banked || 0; });
  ok('right skull banks 300,000 x2', await wait(() => (__pinball.game.stats.banked || 0) - __pinball.game.__s === 600000 && __pinball.game.vars.hold < 60000), await G(() => String(__pinball.game.stats.banked)));
  await G(() => { const g = __pinball.game; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.ballNo = 3; g.ballSaveUntil = 0; g.vars.hold = 400000; g.addBall(332, 1000, 0, 900); });
  ok('game over panel', await wait(() => document.querySelector('#overPanel')?.classList.contains('show'), 15000)); await p.waitForTimeout(400); await shot('over');
  const bur = await G(() => localStorage.getItem('pb-buried-treasure-island')); ok('half of the lost loot is buried', /"v":2\d\d000/.test(bur || ''), bur);
  ok('game over names the treasure', (await p.textContent('#overNear')).includes('קבור'));
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.click('#btnStart'); await p.waitForTimeout(500);
  ok('next game: X on the map', await G(() => !!__pinball.game.vars.buried));
  const dug = await G(() => { const g = __pinball.game, spot = g.vars.buried.spot, v = g.vars.buried.v; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.__spot = spot;
    const s0 = g.score; g.vars.map = {}; const T = g.table.rules; g.vars.potCount = 0;
    // reach each map task through the real rule hooks
    const ball = g.addBall(300, 800, 0, 0);
    if (spot === 'laneL' || spot === 'laneR' || spot === 'skullL' || spot === 'skullR') T.rampComplete(g, g.el[spot], ball);
    else if (spot === 'deposit') { g.vars.hold = 260000; T.rampComplete(g, g.el.skullR, ball); }
    else if (spot === 'pots') { g.vars.potCount = 19; T.hit(g, g.el.potL, ball, 500); }
    else for (const id of spot === 'boarding' ? ['b1', 'b2', 'b3', 'b4', 'b5'] : ['cL1', 'cL2', 'cL3', 'cR1', 'cR2', 'cR3']) { if (spot === 'boarding') g.el[id].down = true; T.hit(g, g.el[id], ball, 500); }
    return { spot, gone: !g.vars.buried, gained: g.score - s0 >= v }; });
  ok('digging it up pays once', dug.gone && dug.gained, dug.spot);
  await G(() => { const g = __pinball.game; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.saveArmed = false; g.ballSaveUntil = 0; g.addBall(332, 1000, 0, 900); });
  ok('ball 1 is lost', await wait(() => __pinball.game.ballNo === 2, 15000)); await p.waitForTimeout(600);
  await p.reload(); await p.waitForFunction(() => window.__pinball); const res = await p.isVisible('#btnResumeSaved'); ok('saved game offered', res);
  if (res) { await p.click('#btnResumeSaved'); await p.waitForTimeout(500); ok('resume: treasure from ball 1 stays dug', await G(() => __pinball.game.vars.buried === null && __pinball.game.ballNo === 2)); }
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
})();
