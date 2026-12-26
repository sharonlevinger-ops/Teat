// Regression suite for the QA findings and table fixes (v1.4.1 - v1.5.0). Run from the pinball folder:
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
    const hs = g.hitStop; g.hitStop = () => {};   // hit-stop freezes are random per path: leave them out
    for (const fps of [20, 30, 60, 120]) {
      g.paused = false; g.freeze = 0;
      g.world.balls.slice().forEach((x) => g.world.removeBall(x)); g.world._acc = 0;
      g.addBall(330, 820, 120, -900);
      const t0 = g.time, w0 = g.world.time;
      for (let i = 0; i < fps; i++) g.update(1 / fps);
      out[fps] = +((g.world.time - w0) / (g.time - t0)).toFixed(2);   // physics time per game time
      g.paused = true;
    }
    g.hitStop = hs;
    return out;
  });
  check('fps: physics and game timers stay in step at 20/30/60/120 fps', Object.values(r).every((x) => Math.abs(x - 1) <= 0.03), r);
  await p.close();
}

async function testResumeOnce(ctx) {
  const { p } = await fresh(ctx); await start(p);
  await p.evaluate(() => { const g = window.__pinball.game; g.ballNo = 1; });
  await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));   // not hidden: no-op
  // resume ball 1 once
  await p.evaluate((k) => localStorage.setItem('pb-save-' + k, JSON.stringify({ ...window.__pinball.game.snapshot(), ballNo: 1 })), KEY);
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(300);
  await p.evaluate(() => document.getElementById('btnResumeSaved').click()); await p.waitForTimeout(300);
  check('resume: leaving before the launch does not use up the ball', await p.evaluate(() => window.__pinball.game.snapshot().resumed === false));
  await p.evaluate(() => { const g = window.__pinball.game; g.world.balls.slice().forEach((b) => g.world.removeBall(b)); g.addBall(300, 500, 0, 0); }); await p.waitForTimeout(200);   // on the table
  await p.evaluate((k) => localStorage.setItem('pb-save-' + k, JSON.stringify(window.__pinball.game.snapshot())), KEY);
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(300);
  const txt = await p.evaluate(() => document.getElementById('btnResumeSaved').textContent);
  check('resume: the same ball can be resumed only once (second time -> next ball)', /כדור 2 /.test(txt), txt);
  // left again on the last ball: no resume, but the score is recorded
  await p.evaluate((k) => { localStorage.removeItem('pb-top-' + k); localStorage.setItem('pb-save-' + k, JSON.stringify({ v: 1, table: k, score: 777, ballNo: 3, resumed: true, vars: {}, els: {} })); }, KEY);
  await p.reload(); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(300);
  check('resume: no balls left -> the score still enters the top 5, once', await p.evaluate((k) => JSON.parse(localStorage.getItem('pb-top-' + k) || '[]').filter((e) => e.s === 777).length === 1 && !localStorage.getItem('pb-save-' + k) && document.getElementById('btnResumeSaved').classList.contains('hidden'), KEY));
  await p.close();
}

async function testTiltStorm(ctx) {
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(async () => {
    const g = window.__pinball.game; g.onBallSummary = null;
    g.world.balls.slice().forEach((x) => g.world.removeBall(x));
    g.addBall(352, 760, 0, -600);                      // into the watch lid
    g.vars.stormCount = 3;   // STORM_EVERY = 4: the next ball into the watch starts the storm
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 40 && !g.vars.storm; i++) await sleep(50);
    const storm = g.vars.storm;
    await sleep(1300);
    g.nudge(0); g.nudge(0); g.nudge(0); g.nudge(0);   // TILT
    const tilted = g.tilted, ball = g.ballNo;
    g.world.balls.slice().forEach((x) => g.drain(x));
    let spawned = 0, ended = false;
    for (let i = 0; i < 100 && !ended; i++) { await sleep(50); if (g.ballNo === ball && g.state === 'play') spawned = Math.max(spawned, g.ballsInPlay); if (g.state !== 'play' || g.ballNo > ball) ended = true; }
    return { storm, tilted, spawned, ended };
  });
  check('tilt during Time Storm: no more balls spawn and the turn ends', r.storm && r.tilted && r.spawned === 0 && r.ended, r);
  await p.close();
}

async function testStuckCradle(ctx) {
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(async () => {
    const g = window.__pinball.game, inp = window.__pinball.input;
    g.world.balls.slice().forEach((x) => g.world.removeBall(x));
    const b = g.addBall(100, 300, 0, 0); b.vx = 0; b.vy = 0;
    const n0 = g.qa.stuck.length;
    // simulate a ball resting in a dead spot while the left flipper is held
    const grav = g.world.gravity; g.world.gravity = 0;   // let it rest in place
    const hold = setInterval(() => { inp.left = true; b.vx = 0; b.vy = 0; b.x = 100; b.y = 300; }, 5);
    await new Promise((r) => setTimeout(r, 3600)); clearInterval(hold); inp.left = false; g.world.gravity = grav;
    return { popped: g.qa.stuck.length - n0 };
  });
  check('stuck guard: a dead-spot ball is popped even while a flipper is held', r.popped >= 1, r);
  await p.close();
}

async function testReduceFx(ctx) {
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game;
    const before = g.reduceFx;
    document.getElementById('tgFx').click();
    g.shakeAmt = 0; g.shake(14);
    return { before, after: g.reduceFx, shake: g.shakeAmt, saved: localStorage.getItem('pb-reducefx') };
  });
  check('reduced effects: toggle saves and disables screen shake', r.before === false && r.after === true && r.shake === 0 && r.saved === '1', r);
  const ctx2 = await ctx.browser().newContext({ ...require('playwright').devices['iPhone 14'], reducedMotion: 'reduce', serviceWorkers: 'block' });
  const { p: p2 } = await fresh(ctx2);
  const sys = await p2.evaluate(() => window.__pinball.game.reduceFx);
  check('reduced effects: follows the system "reduce motion" setting by default', sys === true);
  await ctx2.close(); await p.close();
}

async function testNudgeSwipe(ctx) {
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, inp = window.__pinball.input; let n = 0;
    const orig = inp.onNudge; inp.onNudge = () => n++;
    const T = (id, x, y) => ({ identifier: id, clientX: x, clientY: y });
    const ev = (list) => ({ preventDefault() {}, changedTouches: list });
    inp.tStart(ev([T(1, 60, 700)])); inp.tMove(ev([T(1, 60, 650)])); inp.tEnd(ev([T(1, 60, 650)]));   // 50px flick
    const flick = n;
    inp.tStart(ev([T(2, 60, 700)])); inp.tMove(ev([T(2, 60, 610)])); inp.tEnd(ev([T(2, 60, 610)]));   // 90px swipe
    inp.onNudge = orig;
    return { flick, swipe: n - flick };
  });
  check('nudge: a small flick while flipping is not a nudge; a real swipe is', r.flick === 0 && r.swipe === 1, r);
  await p.close();
}

async function testStormEvery4(ctx) {
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(async () => {
    const g = window.__pinball.game, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), seen = [];
    for (let k = 0; k < 4; k++) {
      g.world.balls.slice().forEach((x) => g.world.removeBall(x));
      g.addBall(352, 760, 0, -600);
      for (let i = 0; i < 40 && g.vars.stormCount === k && !g.vars.storm; i++) await sleep(50);
      seen.push(g.vars.storm ? 'storm' : g.vars.stormCount);
      await sleep(1200);
    }
    return seen;
  });
  check('Time Storm starts on the 4th ball into the watch', JSON.stringify(r) === '[1,2,3,"storm"]', r);
  await p.close();
}

async function testPathShare(ctx) {
  // cradle a ball, release, flip at 35 different timings per flipper: the stone path
  // must be one target among others, not where every shot ends up
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, inp = window.__pinball.input; g.paused = true; g.hitStop = () => {};
    const out = {};
    for (const side of ['L', 'R']) for (let delay = 0; delay <= 34; delay++) {
      g.paused = false; g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0;
      g.world.balls.slice().forEach((x) => g.world.removeBall(x));
      const f = g.flippers.find((q) => q.side === side), s = side === 'L' ? 1 : -1;
      const hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; };
      hold(true); const ball = g.addBall(f.x + s * 40, f.y - 80, 0, 0);
      for (let i = 0; i < 90; i++) g.update(1 / 60);
      hold(false); for (let i = 0; i < delay; i++) g.update(1 / 60);
      hold(true); let res = 'other';
      for (let i = 0; i < 150; i++) { g.update(1 / 60); if (i === 20) hold(false); if (ball.ride) { res = ball.ride.ramp.id; break; } if (ball.held) { res = 'scoop'; break; } if (ball.dead) break; }
      out[res] = (out[res] || 0) + 1;
      g.paused = true;
    }
    return out;
  });
  check('stone path: reachable but not most flipper shots (<= 15%)', (r.path || 0) >= 2 && (r.path || 0) <= 10, r);
  await p.close();
}

async function testPathExit(ctx) {
  // the stone path's exit alternates between the left and right flipper and never drains
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, inp = window.__pinball.input; g.paused = true; g.hitStop = () => {};
    const ramp = g.builder.ramps.find((q) => q.id === 'path'), out = [];
    for (let k = 0; k < 8; k++) {
      g.paused = false; g.state = 'play'; g.timers = []; g.pending = 0;
      g.world.balls.slice().forEach((x) => g.world.removeBall(x));
      inp.left = true; inp.right = true;
      const ball = g.addBall(ramp.path.pts[0][0], ramp.path.pts[0][1], 0, 0);
      ball.ride = { ramp, s: 0, v: 900, ox: 0, oy: 0, back: false };
      let res = null;
      for (let i = 0; i < 400; i++) { g.update(1 / 60); if (ball.dead) { res = 'drain'; break; } }
      out.push(res || (ball.x < 348 ? 'L' : 'R')); g.paused = true;
    }
    inp.left = inp.right = false;
    return out.join('');
  });
  check('stone path exit: alternates left/right flipper, no drains', /^(LR){4}$|^(RL){4}$/.test(r), r);
  await p.close();
}

async function testKickbacks(ctx) {
  // an outlane ball with the kickback lit must come back into play (flippers held up), not drain
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, inp = window.__pinball.input; g.paused = true; g.hitStop = () => {};
    const out = {};
    for (const [id, x] of [['kickL', 86], ['kickR', 589]]) {
      let ok = 0, top = 2000;
      for (let k = 0; k < 6; k++) {
        g.paused = false; g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0; g.ballSaveUntil = 0;
        g.world.balls.slice().forEach((q) => g.world.removeBall(q));
        inp.left = inp.right = false; g.vars[id] = true;
        const ball = g.addBall(x, 1020, (k - 2.5) * 4, 300); let raised = false, t0 = g.time;
        for (let i = 0; i < 400; i++) {
          if (!raised && g.time - t0 > 0.4 && ball.y > 1000 && ball.vy > 0) { inp.left = inp.right = true; raised = true; }
          g.update(1 / 60); if (g.time - t0 > 0.3) top = Math.min(top, ball.y); if (ball.dead) break;
        }
        if (!ball.dead) ok++;
        g.paused = true;
      }
      out[id] = { kept: ok + '/6', top: Math.round(top) };
    }
    inp.left = inp.right = false;
    return out;
  });
  check('kickbacks: the kicked ball returns to play (6/6 each side)', r.kickL.kept === '6/6' && r.kickR.kept === '6/6' && r.kickL.top < 800 && r.kickR.top < 800, r);
  await p.close();
}

async function testRightFlipperPath(ctx) {
  // live flips on the right flipper (balls arriving from the inlane and from above, flipped at a
  // random point along the flipper): the stone path must not take most of them (it took 39/240
  // shots = 89% of the shots that reached a ramp or the watch before v1.4.8)
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const g = window.__pinball.game, inp = window.__pinball.input; g.paused = true; g.hitStop = () => {};
    const f = g.flippers.find((q) => q.side === 'R'), out = {};
    for (let k = 0; k < 240; k++) {
      g.paused = false; g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0;
      g.world.balls.slice().forEach((x) => g.world.removeBall(x)); inp.left = inp.right = false;
      const ball = k % 3 === 0 ? g.addBall(546, 1050, 0, 150) : g.addBall(f.x - (-60 + rnd() * 140), 880 + rnd() * 80, (rnd() - 0.5) * 300, 150 + rnd() * 350);
      const u = 0.1 + rnd() * 0.9, trigX = f.x - Math.cos(0.5) * f.len * u;
      let flipped = false, ff = 0, res = null;
      for (let i = 0; i < 240; i++) {
        if (!flipped && ball.y > f.y - 60 && Math.abs(ball.x - f.x) < f.len + 10 && ball.x <= trigX) { flipped = true; inp.right = true; }
        if (flipped && ++ff === 15) inp.right = false;
        g.update(1 / 60);
        if (ball.ride) { res = ball.ride.ramp.id; break; } if (ball.held) { res = 'scoop'; break; } if (ball.dead) break;
      }
      if (res) out[res] = (out[res] || 0) + 1;
      g.paused = true;
    }
    inp.right = false; return out;
  });
  check('right flipper: the stone path no longer takes most live shots (<= 25 of 240)', (r.path || 0) <= 25 && (r.path || 0) >= 5, r);
  await p.close();
}

async function testWatchRules(ctx) {
  // v1.5.0: a ball into the unlit lid counts toward TIME LOCK; the multiplier is held during a
  // Time Storm; the end of a Time Storm lights TIME LOCK
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(async () => {
    const g = window.__pinball.game, v = () => g.vars, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), msgs = [];
    const om = g.message.bind(g); g.message = (l, ...a) => { msgs.push(l.join(' ')); return om(l, ...a); };
    const shoot = async () => { g.world.balls.slice().forEach((x) => g.world.removeBall(x)); g.addBall(352, 760, 0, -600); for (let i = 0; i < 30 && !g.balls.some((b) => b.held); i++) await sleep(50); await sleep(900); };
    v().watchHits = 0; v().lockLit = false; v().stormCount = 0;
    await shoot(); const a = { hits: v().watchHits, msg: msgs.find((m) => m.includes('TO LOCK')) };
    await shoot(); const b = { lit: v().lockLit };
    // storm: multiplier held
    v().lockLit = false; v().stormCount = 3; await shoot();
    const storm = v().storm, m0 = g.mult;
    v().rampCount = 5; g.table.rules.rampComplete(g, g.builder.ramps.find((q) => q.id === 'orbit'), g.balls[0] || g.addBall(300, 600, 0, 0));
    const m1 = g.mult;
    // end of the storm: drain down to one ball
    v().lockLit = false; g.ballSaveUntil = 0;
    for (let i = 0; i < 40 && (g.balls.length + g.pending) > 1; i++) { g.balls.slice(1).forEach((x) => g.drain(x)); await sleep(200); }
    return { a, b, storm, m0, m1, stormAfter: v().storm, litAfterStorm: v().lockLit };
  });
  check('watch: a ball into the unlit lid counts toward TIME LOCK ("1 HIT TO LOCK")', r.a.hits === 1 && /1 HIT TO LOCK$/.test(r.a.msg || ''), r.a);
  check('watch: the 2nd lid shot lights TIME LOCK', r.b.lit === true, r.b);
  check('Time Storm: the multiplier does not rise during the storm', r.storm && r.m1 === r.m0, { m0: r.m0, m1: r.m1 });
  check('Time Storm: when it ends, TIME LOCK is lit', r.stormAfter === false && r.litAfterStorm === true, { stormAfter: r.stormAfter, lit: r.litAfterStorm });
  await p.close();
}

async function testRailRest(ctx) {
  // v1.5.2: after a rail (Orbit / Garden Path) both entrances rest (3 s since v1.5.3) in single-ball play, so the next
  // flip cannot go straight back onto a rail; a shot right at the orbit then passes under it. Multiball: always open.
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, v = g.vars; g.paused = true; g.hitStop = () => {};
    const step = (n) => { for (let i = 0; i < n; i++) { g.paused = false; g.update(1 / 60); g.paused = true; } };
    const orbit = g.builder.ramps.find((q) => q.id === 'orbit');
    const fire = () => { g.world.balls.slice().forEach((x) => g.world.removeBall(x)); const b = g.addBall(220, 880, -0.36 * 1500, -0.93 * 1500); let rode = false; for (let i = 0; i < 30; i++) { step(1); if (b.ride) { rode = true; break; } } g.world.balls.slice().forEach((x) => g.world.removeBall(x)); return rode; };
    const before = fire();
    const b = g.addBall(300, 600, 0, 0); g.table.rules.rampComplete(g, orbit, b); step(1);
    const closed = g.builder.ramps.every((q) => q.enabled === false), during = fire();
    step(Math.round(1.9 * 60)); const still = g.builder.ramps.every((q) => q.enabled === false);
    step(Math.round(1.0 * 60)); const reopened = g.builder.ramps.every((q) => q.enabled !== false), after = fire();
    v.multiball = true; g.addBall(300, 600, 0, 0); g.addBall(320, 600, 0, 0); g.table.rules.rampComplete(g, orbit, g.balls[0]); step(1);
    const mbOpen = g.builder.ramps.every((q) => q.enabled !== false); v.multiball = false;
    return { before, closed, during, still, reopened, after, mbOpen };
  });
  check('rail rest: after a rail both entrances close, a shot passes under, they reopen after 3 s', r.before && r.closed && !r.during && r.still && r.reopened && r.after, r);
  check('rail rest: multiball keeps the rails open', r.mbOpen, r);
  await p.close();
}

async function testFlipperFeel(ctx) {
  // v1.5.3: a strong flipper shot gives sound, sparks, flipper glow, haptic and hit-stop; a weak one is quiet; a catch thuds
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game; g.paused = true;
    const step = (n) => { for (let i = 0; i < n; i++) { g.paused = false; g.update(1 / 60); g.paused = true; } };
    const snd = []; const op = g.sfx.play.bind(g.sfx); g.sfx.play = (n, k) => { snd.push(n); return op(n, k); };
    const hap = []; g.haptic = (k) => hap.push(k); let stops = 0; const oh = g.hitStop.bind(g); g.hitStop = (s) => { stops++; return oh(s); };
    const f = g.flippers.find((q) => q.side === 'L'), inp = window.__pinball.input;
    const shot = (vy) => {
      g.world.balls.slice().forEach((x) => g.world.removeBall(x)); snd.length = 0; hap.length = 0; stops = 0; inp.left = false; step(20);
      const fx0 = g.fx.length; const b = g.addBall(f.x + 45, f.y - 30, 0, vy); step(2); inp.left = true; let glow = 0;
      for (let i = 0; i < 12; i++) { step(1); glow = Math.max(glow, f.hitGlow || 0); }
      inp.left = false; const out = { sp: Math.round(Math.hypot(b.vx, b.vy)), sound: snd.includes('flipHit'), sparks: g.fx.length - fx0, glow: +glow.toFixed(2), hap: hap.join(), stops };
      g.world.balls.slice().forEach((x) => g.world.removeBall(x)); return out;
    };
    const strong = shot(100);
    // catch: ball dropped onto the held flipper
    g.world.balls.slice().forEach((x) => g.world.removeBall(x)); inp.left = true; step(10); snd.length = 0;
    g.addBall(f.x + 40, f.y - 70, 0, 450); step(30); const thud = snd.includes('thud'); inp.left = false;
    return { strong, thud };
  });
  check('flipper feel: a strong shot gets sound, sparks, glow, haptic and hit-stop', r.strong.sound && r.strong.sparks >= 3 && r.strong.sparks <= 10 && r.strong.glow > 0.5 && r.strong.hap.length > 0 && (r.strong.sp < 1500 || r.strong.stops === 1), r.strong);
  check('flipper feel: a ball caught on a held flipper thuds', r.thud, r);
  await p.close();
}

async function testKickFeelAndSave(ctx) {
  // v1.5.4: bumper / sling effects grow with the impact; the rails chime when they close;
  // inside Claude a clip is saved through the downloads capability (here mocked)
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => {
    window.__saved = [];
    window.claude = { use: (n) => Promise.resolve(n === 'downloads' ? Object.freeze({ save: (r) => { window.__saved.push([r.filename, r.data && r.data.size]); return Promise.resolve({ status: 'saved' }); } }) : null) };
  });
  await p.goto(URL); await p.waitForFunction(() => window.__pinball); await p.evaluate(() => localStorage.clear()); await start(p);
  const r = await p.evaluate(async () => {
    const g = window.__pinball.game, snd = []; const op = g.sfx.play.bind(g.sfx); g.sfx.play = (n, k) => { snd.push(n); return op(n, k); };
    let shakes = []; const os = g.shake.bind(g); g.shake = (a) => { shakes.push(a); return os(a); };
    const bump = g.builder.kinds.bumper[0], b = g.balls[0] || g.addBall(300, 600, 0, 0);
    const n0 = g.fx.length; bump._lt = 0; g.handleHit(b, bump, 150); const soft = g.fx.length - n0;
    const n1 = g.fx.length; bump._lt = 0; g.handleHit(b, bump, 1500); const hard = g.fx.length - n1;
    g.table.rules.rampComplete(g, g.builder.ramps[0], b); const close = snd.includes('railClose');
    return { soft, hard, shakes, close };
  });
  // drive the real save button with a fake clip
  await p.evaluate(() => window.__pinball.game.paused = true);
  const saved = await p.evaluate(async () => {
    window.__pinball.clip.blob = new Blob(['x'.repeat(100)], { type: 'video/webm' });
    document.getElementById('btnClipSave').click(); await new Promise((r) => setTimeout(r, 300));
    return window.__saved;
  });
  check('bumper feel: a hard hit throws more sparks and a bigger shake than a soft one', r.hard > r.soft && r.shakes[1] > r.shakes[0], r);
  check('rail rest: the rails chime when they close', r.close, r);
  check('downloads capability: inside Claude the clip is saved through claude.use("downloads")', !errs.length && saved.length === 1 && /\.webm$/.test(saved[0][0]) && saved[0][1] === 100, { saved, errs });
  await p.close();
}

async function testCenterPost(ctx) {
  // v1.5.6: the Garden Post was removed (the player wants no helper in the gap); ball save stays 15 s
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game; g.paused = true;
    const step = (n) => { for (let i = 0; i < n; i++) { g.paused = false; g.update(1 / 60); g.paused = true; } };
    g.world.balls.slice().forEach((x) => g.world.removeBall(x));
    const b = g.addBall(348, 1120, 0, 300); let minVy = 999;
    for (let i = 0; i < 20; i++) { step(1); minVy = Math.min(minVy, b.vy); }
    return { noPost: !g.el.gardenPost, fallsThrough: minVy > 0 && Math.abs(b.x - 348) < 5, save: g.table.rules.ballSaveSecs };
  });
  check('no centre post: a ball straight down the middle falls through; ball save 15 s', r.noPost && r.fallsThrough && r.save === 15, r);
  await p.close();
}

async function testFlipperGap(ctx) {
  // v1.5.7: flipper pivots 12 px closer (250 / 446): the tip-to-tip opening is about 2 ball widths
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, [L, R] = ['L', 'R'].map((s) => g.flippers.find((f) => f.side === s));
    const tipL = L.tip(L.rest), tipR = R.tip(R.rest), open = (tipR[0] - tipL[0]) - L.r1 - R.r1, d = g.balls[0]?.r * 2 || 28;
    return { pivots: [L.x, R.x], open: Math.round(open), balls: +(open / d).toFixed(2) };
  });
  check('flipper gap: pivots 250/446, opening about 2 ball widths', r.pivots[0] === 250 && r.pivots[1] === 446 && r.balls > 1.8 && r.balls < 2.3, r);
  await p.close();
}

async function testNoComboRiver(ctx) {
  // v1.5.8: a Starlight Combo or a special combo does not light the river; the Time Storm still does
  const { p } = await fresh(ctx); await start(p);
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, v = g.vars, R = g.table.rules, b = g.balls[0] || g.addBall(300, 600, 0, 0);
    const [orbit, path] = ['orbit', 'path'].map((id) => g.builder.ramps.find((q) => q.id === id));
    R.rampComplete(g, orbit, b); R.rampComplete(g, path, b);
    const combo = v.combo.n, river = v.river;
    return { combo, river: river ? true : false };
  });
  check('combos: no river light', r.combo >= 1 && !r.river, r);
  await p.close();
}

async function testAnnouncer(ctx) {
  // v1.6.0: recorded announcer lines on the big moments; the 🗣 setting switches them off; ramp shots stay silent
  const { p, errs } = await fresh(ctx); await start(p);
  await p.waitForTimeout(1500);   // clips are fetched and decoded after the first touch
  const r = await p.evaluate(() => {
    const g = window.__pinball.game, said = []; const os = g.sfx.say.bind(g.sfx);
    g.sfx.say = (k, v) => { said.push([k, os(k, v)]); return true; };
    g.message(['TIME STORM', '3 BALLS!']); g.message(['TIME STORM', 'OVER']); g.message(['BALL SAVED']);
    g.message(['STARLIGHT ORBIT', '50,000']); g.message(['ECLIPSE JACKPOT', 'HIT THE TREE CRYSTAL']);
    const decoded = Object.keys(g.sfx._clipBuf).length, keys = Object.keys(g.table.voice).length;
    document.getElementById('tgVoice').click(); const off = g.sfx.voiceOn, stored = localStorage.getItem('pb-voice');
    g.sfx.say = os; const played = g.sfx.say('tilt', 1);
    return { said, decoded, keys, off, stored, played };
  });
  const ks = r.said.map((x) => x[0]);
  check('announcer: lines for storm / ball saved / eclipse lit, silent for "OVER" and ramp shots',
    ks.join(',') === 'time-storm,ball-saved,eclipse-lit' && r.said.every((x) => x[1]), r);
  check('announcer: all clips decode; the 🗣 setting turns it off and is saved', r.decoded === r.keys && r.keys >= 20 && r.off === false && r.stored === '0' && r.played === false && !errs.length, { decoded: r.decoded, keys: r.keys, off: r.off, stored: r.stored, errs });
  await p.close();
}

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  await wait(800);
  const b = await chromium.launch(); const ctx = await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' });
  try { for (const t of [testRewind, testCorrupt, testRotate, testFps, testResumeOnce, testTiltStorm, testStuckCradle, testReduceFx, testNudgeSwipe, testStormEvery4, testPathShare, testPathExit, testKickbacks, testRightFlipperPath, testWatchRules, testRailRest, testFlipperFeel, testKickFeelAndSave, testCenterPost, testFlipperGap, testNoComboRiver, testAnnouncer]) await t(ctx); }
  catch (e) { check('suite crashed: ' + e.message, false); }
  await b.close(); srv.kill();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
