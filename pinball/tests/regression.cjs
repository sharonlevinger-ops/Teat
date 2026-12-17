// Regression suite for the QA findings (v1.4.1). Run from the pinball folder:
//   NODE_PATH=$(npm root -g) node tests/regression.cjs
// Starts its own static server, drives the game with Playwright (iPhone 14)
// and exits non-zero if any check fails.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');

const PORT = 8799, URL = `http://localhost:${PORT}/`, KEY = 'time-garden';
const results = [];
const check = (name, ok, info) => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  ' + JSON.stringify(info) : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function fresh(ctx, storage = {}) {
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL); await p.waitForFunction(() => window.__pinball);
  await p.evaluate((st) => { localStorage.clear(); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); }, storage);
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(400);
  return { p, errs };
}
const start = (p) => p.evaluate(() => document.getElementById('btnStart').click()).then(() => p.waitForTimeout(400));
// drain every ball with ball save off (end of ball)
const drainAll = (p) => p.evaluate(() => { const g = window.__pinball.game; g.ballSaveUntil = 0; g.world.balls.slice().forEach((x) => g.drain(x)); });

async function testRewind(ctx) {
  const { p } = await fresh(ctx); await start(p);
  // ball 2 drains -> reload during the bonus summary -> resume must give ball 3, not ball 2
  await p.evaluate(() => { const g = window.__pinball.game; g.ballNo = 2; g.score = 4_000_000; });
  await drainAll(p); await p.waitForTimeout(300);
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(400);
  const s = await p.evaluate((k) => JSON.parse(localStorage.getItem('pb-save-' + k) || 'null'), KEY);
  check('rewind: save moves to the next ball after a drain', s && s.ballNo === 3 && s.score >= 4_000_000, s && { ballNo: s.ballNo, score: s.score });
  await p.evaluate(() => document.getElementById('btnResumeSaved').click()); await p.waitForTimeout(300);
  const g = await p.evaluate(() => ({ ball: window.__pinball.game.ballNo, state: window.__pinball.game.state }));
  check('rewind: resume continues on ball 3', g.ball === 3 && g.state === 'play', g);
  // last ball drains -> reload -> no resume offered
  await drainAll(p); await p.waitForTimeout(300);
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(400);
  const offer = await p.evaluate(() => !document.getElementById('btnResumeSaved').classList.contains('hidden'));
  check('rewind: no resume after the last ball drained', !offer);
  await p.close();
}

async function testCorrupt(ctx) {
  const cases = { [`pb-hi-${KEY}`]: 'abc', [`pb-top-${KEY}`]: '{}', [`pb-hist-${KEY}`]: '{"a":1}', [`pb-save-${KEY}`]: '[1,2]',
    [`pb-missions-${KEY}`]: '{"x":1}', 'pb-streak': '"str"', [`pb-daily-${KEY}`]: '7' };
  for (const [k, v] of Object.entries(cases)) {
    const { p, errs } = await fresh(ctx, { [k]: v }); await start(p);
    await p.evaluate(() => { const g = window.__pinball.game; g.score = 1234; g.ballNo = 3; g.onBallSummary = null; });
    await drainAll(p); await p.waitForTimeout(3500);
    const r = await p.evaluate(() => ({ state: window.__pinball.game.state, hi: window.__pinball.game.highScore,
      crash: !document.getElementById('crash').classList.contains('hidden') }));
    check(`corrupt storage ${k}=${v}: game over without a crash`, r.state === 'over' && !r.crash && Number.isFinite(r.hi) && r.hi === 1234 && !errs.length, { ...r, errs: errs.slice(0, 1) });
    await p.close();
  }
}

async function testRotate(ctx) {
  const { p } = await fresh(ctx); await start(p);
  await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(400);
  const t0 = await p.evaluate(() => window.__pinball.game.time); await p.waitForTimeout(1000);
  const r = await p.evaluate((t) => ({ paused: window.__pinball.game.paused, advanced: +(window.__pinball.game.time - t).toFixed(2) }), t0);
  check('rotate: landscape pauses the game', r.paused && r.advanced === 0, r);
  await p.close();
}

async function testFps(ctx) {
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, out = {};
    g.paused = true;   // stop the page loop; step by hand
    for (const fps of [20, 30, 60, 120]) {
      g.paused = false; g.freeze = 0;
      g.world.balls.slice().forEach((x) => g.world.removeBall(x)); g.world._acc = 0;
      g.addBall(330, 820, 120, -900);
      const t0 = g.time, w0 = g.world.time;
      for (let i = 0; i < fps; i++) g.update(1 / fps);
      out[fps] = +((g.world.time - w0) / (g.time - t0)).toFixed(2);   // physics time per game time (hit-stop accounts for the gap below 1)
      g.paused = true;
    }
    return out;
  });
  check('fps: physics and game timers stay in step at 20/30/60/120 fps', Object.values(r).every((x) => Math.abs(x - r[60]) <= 0.05), r);
  await p.close();
}

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  await wait(800);
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' });
  try { for (const t of [testRewind, testCorrupt, testRotate, testFps]) await t(ctx); }
  catch (e) { check('suite crashed: ' + e.message, false); }
  await b.close(); srv.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
