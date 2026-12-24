// The outlanes and their cannons: does a loaded cannon always fire, and does the ball it saves come back to a flipper?
//   NODE_PATH=$(npm root -g) [PORT=8846] node tests/cannon.cjs        SUB='[["old","new"]]' tries other code in the table file
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = process.env.PORT || '8846', SUB = JSON.parse(process.env.SUB || '[]');
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', PORT], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' })).newPage(); let bad = 0;
  p.on('pageerror', (e) => { bad++; console.log('FAIL page error', e.message); });
  if (SUB.length) await p.route('**/tables/treasure-island.js*', async (rt) => { const rs = await rt.fetch(); let t = await rs.text(); for (const [a, c] of SUB) { if (!t.includes(a)) throw new Error('SUB not found: ' + a); t = t.replace(a, c); } await rt.fulfill({ response: rs, body: t }); });
  await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__pinball);
  const res = await p.evaluate(() => {
    const g = __pinball.game, inp = __pinball.input, out = []; g.sfx.enabled = false; g.sfx.musicOn = false; g.onBallSummary = null; g.onGameOver = null; g.paused = true;
    const step = () => { g.paused = false; g.update(1 / 60); g.paused = true; }; let lost = null; g.drain = (q) => { lost = [Math.round(q.x), Math.round(q.y)]; g.world.removeBall(q); };
    for (const side of ['L', 'R']) { const o = { side, n: 400, fired: 0, noFire: [], reach: 0, played: 0, lost3s: 0, where: {}, path: null, stuck: 0 };
      for (let i = 0; i < o.n; i++) {
        g.newGame(); g.balls.slice().forEach((x) => g.world.removeBall(x)); g.timers = []; g.saveArmed = false; lost = null; let fired = -1, reach = 0; const evs = [], late = Math.floor(Math.random() * 9), look = []; let idle = i % 2; g.onEvent = (n) => evs.push(n); inp.left = inp.right = false;
        // the ball comes over the top of the lane from the table, at any speed
        const sx = side === 'L' ? 1 : -1, x0 = side === 'L' ? 64 + Math.random() * 6 : 598 - Math.random() * 6, q = g.addBall(x0, 826, sx * (Math.random() - 0.7) * 300, Math.random() * 900), pa = [];
        for (let j = 0; j < 480 && !lost; j++) { step(); if (fired < 0 && evs.includes('cannon')) fired = j; if (j % 5 === 0) pa.push([Math.round(q.x), Math.round(q.y)]);
          if (fired < 0) continue; if (j - fired > 300 || (reach && (q.ride || q.y < 860))) break;   // hit back up: saved
          // a person: sees the ball near a flipper and presses 0-130 ms late; every second try does not press at all (does the ball lie on a flipper by itself?)
          inp.left = inp.right = false;
          for (const f of g.flippers) { const [tx, ty] = f.tip(f.rest), a = tx - f.x, c = ty - f.y, k = Math.max(0, Math.min(1, ((q.x - f.x) * a + (q.y - f.y) * c) / (a * a + c * c))), d = Math.hypot(q.x - f.x - a * k, q.y - f.y - c * k); if (!reach && d < 32) { reach = k < 0.85 ? 1 : -1; } if (d < 40 && q.vy > -50 && k > 0.35) look.push([j + late, f.side]); }
          if (!idle) for (const [at, sd] of look) if (j >= at && j < at + 9) inp[sd === 'L' ? 'left' : 'right'] = true;
          if (idle && reach) break; }
        if (fired >= 0) { o.fired++; o.reach += reach === 1; if (!idle) o.played++; if (lost && !idle) { o.lost3s++; const w = lost[0] < 217 ? 'outL' : lost[0] > 447 ? 'outR' : 'centre'; o.where[w] = (o.where[w] || 0) + 1; } } else if (o.noFire.length < 2) o.noFire.push(pa.slice(0, 16));
        o.stuck += g.qa.stuck.length; if (!o.path && fired >= 0) o.path = pa.slice(0, 30); }
      out.push(o); } return out; });
  for (const o of res) { const ok = (n, c, x) => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', o.side, n, x); };
    ok('a loaded cannon always fires', o.fired === o.n, o.fired + '/' + o.n + ' ' + JSON.stringify(o.noFire)); ok('the saved ball comes down on the body of a flipper, not on its tip or between them', o.reach >= o.fired * 0.97, o.reach + '/' + o.fired);
    ok('a player who presses up to 0.13 s late still hits it back up (9 of 10)', o.lost3s <= o.played * 0.1, o.lost3s + '/' + o.played + ' lost ' + JSON.stringify(o.where) + ' stuck ' + o.stuck); console.log('   path', JSON.stringify(o.path)); }
  await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
})();
