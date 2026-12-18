// Balance check with an "aiming" bot (v1.4.7). Run from the pinball folder:
//   NODE_PATH=$(npm root -g) node tests/balance.cjs [games=20]
// The bot plays like a decent player: it catches the ball on a raised flipper,
// lets it settle, then releases and flips after a measured delay to aim at a
// target (the delay -> target map is measured first, the same way a player
// learns the shots), with a little timing error. Multiball falls back to
// simple reflex flipping. Prints per-game averages of the main features.
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const PORT = 8798, GAMES = +process.argv[2] || 20;

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch(); const p = await (await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__pinball);
  await p.evaluate(() => localStorage.clear());
  const res = await p.evaluate((GAMES) => {
    const g = window.__pinball.game, inp = window.__pinball.input, dt = 1 / 60;
    g.sfx.enabled = false; g.sfx.musicOn = false; g.paused = true;   // the page loop stops; we step by hand
    const step = () => { g.paused = false; g.update(dt); g.paused = true; };
    // ---- 1. learn the shots: delay after release -> where the ball goes ----
    g.newGame(); g.onBallSummary = null;
    const map = { L: {}, R: {} };
    const hs = g.hitStop; g.hitStop = () => {};
    for (const side of ['L', 'R']) for (let d = 0; d <= 34; d++) {
      g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0;
      g.world.balls.slice().forEach((x) => g.world.removeBall(x));
      const f = g.flippers.find((q) => q.side === side), s = side === 'L' ? 1 : -1;
      const hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; };
      hold(true); const ball = g.addBall(f.x + s * 40, f.y - 80, 0, 0);
      for (let i = 0; i < 90; i++) step();
      hold(false); for (let i = 0; i < d; i++) step();
      hold(true); let res = null;
      for (let i = 0; i < 150; i++) { step(); if (i === 20) hold(false); if (ball.ride) { res = ball.ride.ramp.id; break; } if (ball.held) { res = 'scoop'; break; } if (ball.dead) break; }
      if (res) (map[side][res] ||= []).push(d);
    }
    g.hitStop = hs; inp.left = inp.right = false;
    // ---- 2. play full games ----
    const games = [], acc = {}, lost = { centre: 0, outlane: 0 };
    let lastAim = null;
    g.onEvent = (name) => {
      if (!lastAim || g.time - lastAim.t > 3) return;
      const hit = name === 'ramp:orbit' ? 'orbit' : name === 'ramp:path' ? 'path' : name === 'hole:scoop' ? 'scoop' : null;
      if (hit) { const a = (acc[lastAim.target] ||= { tries: 0, hit: 0 }); if (hit === lastAim.target) a.hit++; lastAim = null; }
    };
    const od = g.drain.bind(g); g.drain = (b) => { if (b.x < 120 || b.x > 560) lost.outlane++; else lost.centre++; return od(b); };
    const pick = () => {
      const v = g.vars, want = v.lockLit || v.stormCount >= 2 ? ['scoop', 'scoop', 'orbit', 'path'] : ['orbit', 'path', 'scoop'];
      for (let tries = 0; tries < 6; tries++) {
        const t = want[Math.floor(Math.random() * want.length)], side = Math.random() < 0.5 ? 'L' : 'R';
        const ds = map[side][t]; if (ds && ds.length) return { side, d: ds[Math.floor(Math.random() * ds.length)] + (Math.random() < 0.4 ? (Math.random() < 0.5 ? -1 : 1) : 0), t };
      }
      return null;
    };
    for (let n = 0; n < GAMES; n++) {
      g.newGame(); g.onBallSummary = null;
      let aim = null, settle = 0, catchSide = null, flipT = 0, charge = 0, ballStart = 0;
      const ballSecs = [], shots = { aimed: 0 }; let maxLocks = 0, lockLitN = 0, wasLit = false;
      let lastBall = g.ballNo, t = 0;
      while (g.state !== 'over' && t < 1800) {
        t += dt;
        if (g.ballNo !== lastBall) { ballSecs.push(g.time - ballStart); ballStart = g.time; lastBall = g.ballNo; aim = null; catchSide = null; }
        const balls = g.balls.filter((x) => x.free && x.x < 620);
        let L = false, R = false;
        if (balls.length === 1 && !aim) {
          const ball = balls[0];
          // catch: raise the flipper on the side the ball is coming down to
          if (ball.y > 1080 && ball.y < 1230 && ball.vy > -50) catchSide = catchSide || (ball.x < 348 ? 'L' : 'R');
          if (ball.y < 1000) catchSide = null;
          if (catchSide) {
            if (catchSide === 'L') L = true; else R = true;
            settle = Math.hypot(ball.vx, ball.vy) < 40 ? settle + dt : 0;
            if (settle > 0.35) {
              const a = pick();
              if (a && a.side === catchSide) { aim = { ...a, f: 0 }; shots.aimed++; shots[a.t] = (shots[a.t] || 0) + 1; }
              else if (a) { catchSide = null; settle = 0; flipT = 0.15; }   // pass: just flip it away
            }
          }
          if (flipT > 0) { flipT -= dt; L = true; R = true; }
        } else if (aim) {
          aim.f++;
          if (aim.f > Math.max(0, aim.d)) { if (aim.side === 'L') L = true; else R = true; }
          if (aim.f === Math.max(0, aim.d) + 1) { lastAim = { target: aim.t, t: g.time }; (acc[aim.t] ||= { tries: 0, hit: 0 }).tries++; }
          if (aim.f > Math.max(0, aim.d) + 20) { aim = null; catchSide = null; settle = 0; }
        } else {
          // multiball: reflex flipping
          // pulse (never hold forever): 0.2 s up, 0.15 s down
          const ph = t % 0.35 < 0.2;
          for (const ball of balls) if (ball.y > 1120 && ball.y < 1235 && ball.vy > -100 && ph) { if (ball.x < 345) L = true; else R = true; }
        }
        inp.left = L; inp.right = R;
        if (g.ballInLane()) { charge += dt; inp.plunger = charge < 0.5 + Math.random() * 0.5; if (!inp.plunger) charge = 0; } else { inp.plunger = false; charge = 0; }
        step();
        maxLocks = Math.max(maxLocks, g.vars.locks || 0); if (g.vars.lockLit && !wasLit) lockLitN++; wasLit = !!g.vars.lockLit;
      }
      if (g.state !== 'over') games.timeout = (games.timeout || []).concat([{ state: g.state, ball: g.ballNo, tilted: g.tilted, pending: g.pending, aim, catchSide, settle: +settle.toFixed(2),
        balls: g.world.balls.map((x) => ({ x: Math.round(x.x), y: Math.round(x.y), vx: Math.round(x.vx), vy: Math.round(x.vy), free: x.free, held: !!x.held, ride: !!x.ride })) }]);
      ballSecs.push(g.time - ballStart);
      const st = g.stats;
      games.push({ score: g.score, secs: Math.round(g.time), storms: st.storms || 0, multiballs: st.multiballs || 0, jackpots: st.jackpots || 0, combos: st.combos || 0, ramps: st.ramps || 0, maxLocks, lockLitN, ballSec: Math.round(ballSecs.reduce((a, x) => a + x, 0) / ballSecs.length), shots });
    }
    inp.left = inp.right = inp.plunger = false;
    return { acc, lost, timeout: games.timeout, map: Object.fromEntries(Object.entries(map).map(([s, m]) => [s, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.length]))])), games, stuck: g.qa.stuck.length };
  }, GAMES);
  const G = res.games, avg = (k) => (G.reduce((a, x) => a + x[k], 0) / G.length);
  const med = (k) => { const s = G.map((x) => x[k]).sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  console.log('shot map (timings per target):', JSON.stringify(res.map));
  for (const x of G) console.log(JSON.stringify(x));
  console.log('\nper game (avg):', JSON.stringify({ score: Math.round(avg('score')), medianScore: med('score'), minutes: +(avg('secs') / 60).toFixed(1), secPerBall: Math.round(avg('ballSec')),
    storms: +avg('storms').toFixed(2), gamesWithStorm: G.filter((x) => x.storms > 0).length + '/' + G.length, multiballs: +avg('multiballs').toFixed(2), jackpots: +avg('jackpots').toFixed(2), combos: +avg('combos').toFixed(2), ramps: +avg('ramps').toFixed(1), lockLitTimes: +avg('lockLitN').toFixed(2), maxLocks: +avg('maxLocks').toFixed(2),
    scoreWithStorm: Math.round(G.filter((x) => x.storms).reduce((a, x) => a + x.score, 0) / Math.max(1, G.filter((x) => x.storms).length)), scoreNoStorm: Math.round(G.filter((x) => !x.storms).reduce((a, x) => a + x.score, 0) / Math.max(1, G.filter((x) => !x.storms).length)) }));
  console.log('aim accuracy:', JSON.stringify(res.acc), ' balls lost:', JSON.stringify(res.lost));
  if (res.timeout) console.log('TIMEOUT', JSON.stringify(res.timeout));
  console.log('stuck', res.stuck, 'errors', errs);
  await b.close(); srv.kill();
})();
