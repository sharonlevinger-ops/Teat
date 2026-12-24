// How wide is every shot? Fires each flipper from many cradle spots and delays and counts what the ball reaches first.
//   NODE_PATH=$(npm root -g) node tests/shots.cjs        SUB='[["old code","new code"]]' tries other code in the table file
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = +process.env.PORT || 8801, SUB = JSON.parse(process.env.SUB || '[]');
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' })).newPage();
  if (SUB.length) await p.route('**/tables/treasure-island.js*', async (rt) => { const rs = await rt.fetch(); let t = await rs.text(); for (const [a, c] of SUB) { if (!t.includes(a)) throw new Error('SUB not found: ' + a); t = t.split(a).join(c); } await rt.fulfill({ response: rs, body: t }); });
  await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__pinball);
  const res = await p.evaluate(() => {
    const g = __pinball.game, inp = __pinball.input; g.sfx.enabled = false; g.sfx.musicOn = false; g.newGame(); g.onBallSummary = null; g.hitStop = () => {}; g.paused = true;
    const step = () => { g.paused = false; g.update(1 / 60); g.paused = true; }; const out = { L: {}, R: {} }, near = [];
    for (const side of ['L', 'R']) { const f = g.flippers.find((q) => q.side === side), s = side === 'L' ? 1 : -1;
      const hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; };
      for (let k = 0; k < 16; k++) for (let d = 4; d <= 20; d++) {
        g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.vars.railRest = -99;
        for (const id of ['b1', 'b2', 'b3', 'b4', 'b5']) { g.el[id].down = false; g.el[id].active = true; }
        // the ball rolls down the flipper from a different spot each time
        hold(false); const ball = g.addBall(f.x + s * (10 + k * 1.5), f.y - 30, 0, 0); let evs = []; g.onEvent = (n) => evs.push(n);
        for (let i = 0; i < d; i++) step(); hold(true); evs = []; let r = null, up = 0, vmax = 0;
        for (let i = 0; i < 110 && !r; i++) { step(); if (i === 20) hold(false); if (!g.balls.includes(ball)) break; vmax = Math.max(vmax, Math.hypot(ball.vx, ball.vy)); if (ball.ride) r = ball.ride.ramp.id;
          else { const h = evs.find((e) => /^hit:(b\d|c[LR]|pot|hull)/.test(e)); if (h) r = h.replace(/\d$/, ''); }
          if (ball.x > 545 && ball.y < 620 && !r) up = 1; }
        r = r || (up ? 'at right mouth, not in' : 'none'); if (r === 'at right mouth, not in') near.push(Math.round(vmax)); out[side][r] = (out[side][r] || 0) + 1;
      } }
    return { out, near };
  });
  console.log('L', JSON.stringify(res.out.L)); console.log('R', JSON.stringify(res.out.R)); console.log('near', res.near.join(' '));
  await b.close(); srv.kill();
})();
