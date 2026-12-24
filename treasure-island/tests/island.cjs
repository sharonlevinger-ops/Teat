// Treasure Island check. Run from the treasure-island folder:
//   NODE_PATH=$(npm root -g) node tests/island.cjs [games=12]
// 1. launch: plunger at several strengths -> does the ball ride the top wire and land in the N-E-O lanes
// 2. shot map: ball cradled on each flipper, released, flipped after 0..34 frames -> what it reaches
// 3. bot games: an aiming bot plays full games; prints features, lost balls and stuck balls
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const path = require('path');
const PORT = +process.env.PORT || 8799, PATCH = JSON.parse(process.env.PATCH || '{}'), GAMES = +process.argv[2] || 12;

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: path.join(__dirname, '..'), stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 800));
  const b = await chromium.launch(); const p = await (await b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block' })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // SUB: try other code in the table file without editing it, e.g. SUB='[["potKick: 1000","potKick: 800"]]'
  const SUB = JSON.parse(process.env.SUB || '[]');
  if (SUB.length) await p.route('**/tables/treasure-island.js*', async (rt) => { const rs = await rt.fetch(); let t = await rs.text(); for (const [a, c] of SUB) { if (!t.includes(a)) throw new Error('SUB not found: ' + a); t = t.replace(a, c); } await rt.fulfill({ response: rs, body: t }); });
  await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => window.__pinball);
  await p.evaluate(() => localStorage.clear());
  const res = await p.evaluate(({ GAMES, PATCH }) => {
    const g = window.__pinball.game, inp = window.__pinball.input, dt = 1 / 60;
    g.sfx.enabled = false; g.sfx.musicOn = false; g.paused = true;
    const step = () => { g.paused = false; g.update(dt); g.paused = true; };
    const clear = () => { g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0; g.world.balls.slice().forEach((x) => g.world.removeBall(x)); };
    // PATCH: try other numbers without editing the table, e.g. PATCH='{"len":101}'
    const built = g.onBuilt; g.onBuilt = (q) => { built?.(q); for (const f of g.flippers) { if (PATCH.len) f.len = PATCH.len; if (PATCH.aim) f.aim = PATCH.aim; } for (const [id, [x, y, r]] of Object.entries(PATCH.pots || {})) Object.assign(g.el[id], { x, y, r }); };
    let evs = [];
    g.onEvent = (name) => evs.push(name);

    // ---- 1. launch ----
    const launch = [];
    // skill shot: after the launch press, a "player" presses the flipper toward the cyan marker after `react` s (-1 = never)
    for (const react of [-1, 0.3, 0.6, 0.9, 1.1, 1.3]) for (let k = 0; k < 3; k++) {
      const hold = react;
      g.newGame(); g.onBallSummary = null; evs = [];
      for (let i = 0; i < 20; i++) step();
      let t = 0; inp.plunger = true; step(); step(); inp.plunger = false;
      let out = 'none', maxT = 6, pressed = 0;
      for (let i = 0; i < maxT * 60; i++) {
        t += dt; const sk = g.vars.skill;
        if (react >= 0 && !pressed && t >= react && sk && sk.target) {
          const L = ['L', 'M', 'R'], d = (L.indexOf(sk.target) - L.indexOf(sk.cursor) + 3) % 3;
          if (d === 1) inp.right = true; else inp.left = true; pressed = 1;
        } else if (pressed === 1) { inp.left = inp.right = false; pressed = 2; }
        step();
        const ball = g.balls[0]; if (!ball) break;
        const r = (!sk && 'exit');
        if (r) { out = r; break; }
        if (ball.y > 700 && ball.x < 640) { out = 'fell@' + Math.round(ball.x); break; }
      }
      if (out === 'none') { const ball = g.balls[0]; out = ball ? `pos ${Math.round(ball.x)},${Math.round(ball.y)} lane=${g.ballInLane()}` : 'gone'; }
      launch.push((hold < 0 ? 'none' : hold + 's') + ':' + out + (evs.includes('skillShot') ? '*SKILL*' : ''));
    }

    // ---- 2. shot map ----
    g.newGame(); g.onBallSummary = null;
    const map = { L: {}, R: {} };
    const hs = g.hitStop; g.hitStop = () => {};
    for (const side of ['L', 'R']) for (let d = 0; d <= 34; d++) {
      clear(); evs = [];
      for (const id of ['b1', 'b2', 'b3', 'b4', 'b5']) { const e = g.el[id]; e.down = false; e.active = true; }
      g.vars.railRest = -99;
      const f = g.flippers.find((q) => q.side === side), s = side === 'L' ? 1 : -1;
      const hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; };
      hold(true); const ball = g.addBall(f.x + s * 45, f.y - 80, 0, 0);
      for (let i = 0; i < 90; i++) step();
      hold(false); for (let i = 0; i < d; i++) step();
      hold(true); let res = null; evs = [];
      for (let i = 0; i < 150; i++) {
        step(); if (i === 20) hold(false);
        if (ball.ride) { res = ball.ride.ramp.id; break; }
        if (ball.held) { res = 'vault'; break; }
        if (ball.dead || !g.balls.includes(ball)) break;
      }
      if (!res) { const h = evs.find((e) => e.startsWith('hit:') && !e.includes('flip') && !e.includes('sling')) || evs.find((e) => e.startsWith('roll:')); res = h || (g.balls.includes(ball) ? 'miss' : 'drain'); }
      (map[side][res] ||= []).push(d);
    }
    g.hitStop = hs; inp.left = inp.right = false;

    // ---- 3. bot games ----
    const games = []; const lost = { centre: 0, outlaneL: 0, outlaneR: 0 }; const tally = {};
    const od = g.drain.bind(g); g.drain = (bb) => { if (bb.x < 217) lost.outlaneL++; else if (bb.x > 446) lost.outlaneR++; else { lost.centre++; const w = bb.__last || '?'; from[w] = (from[w] || 0) + 1; } return od(bb); };
    // what a ball touched last before the centre drain, and the time a player gets between a pot and the flippers
    const from = {}, react = []; const oh = g.table.rules.hit;
    g.table.rules.hit = (gg, el, bb, sp) => { if (el.kind !== 'flipper') { bb.__last = POT.includes(el.id) ? 'pot' : el.kind; bb.__pt = POT.includes(el.id) ? gg.time : null; } return oh(gg, el, bb, sp); };
    const POT = ['potL', 'potR', 'potC'];
    g.onEvent = (name) => { const k = name.replace(/^(hit|roll):(c[LR]\d|b\d|pot\w)$/, '$1:group'); tally[k] = (tally[k] || 0) + 1; };
    const want = ['skullL', 'skullR', 'skullL', 'skullR', 'laneL', 'laneR', 'hit:b1', 'hit:b2', 'hit:b3', 'hit:b4', 'hit:b5'];
    const pick = (side) => { for (let i = 0; i < 6; i++) { const t = want[Math.floor(Math.random() * want.length)], ds = map[side][t]; if (ds && ds.length) return { t, d: ds[Math.floor(Math.random() * ds.length)] + (Math.random() < 0.4 ? (Math.random() < 0.5 ? -1 : 1) : 0) }; } return null; };
    const stuckList = [];
    for (let n = 0; n < GAMES; n++) {
      g.newGame(); g.onBallSummary = null;
      let aim = null, settle = 0, catchSide = null, flipT = 0, charge = 0, ballStart = 0, t = 0, lastBall = g.ballNo;
      const ballSecs = []; const still = new Map();
      while (g.state !== 'over' && t < 1500) {
        t += dt;
        if (g.state === 'ballEnd' || g.state === 'bonus') { step(); continue; }
        if (g.ballNo !== lastBall) { ballSecs.push(g.time - ballStart); ballStart = g.time; lastBall = g.ballNo; aim = null; catchSide = null; }
        const balls = g.balls.filter((x) => x.free && x.x < LANE());
        let L = false, R = false;
        if (balls.length === 1 && !aim) {
          const ball = balls[0];
          if (ball.y > 920 && ball.y < 1080 && ball.vy > -50) catchSide = catchSide || (ball.x < 332 ? 'L' : 'R');
          if (ball.y < 850) catchSide = null;
          if (catchSide) {
            if (catchSide === 'L') L = true; else R = true;
            settle = Math.hypot(ball.vx, ball.vy) < 40 ? settle + dt : 0;
            if (settle > 0.35) { const X = g.vars.hunt?.x, xd = X && map[catchSide][X], a = xd && Math.random() < 0.8 ? { t: X, d: xd[Math.floor(Math.random() * xd.length)] + (Math.random() < 0.4 ? (Math.random() < 0.5 ? -1 : 1) : 0) } : pick(catchSide); if (a) aim = { ...a, side: catchSide, f: 0 }; else { catchSide = null; settle = 0; flipT = 0.15; } }
          }
          if (flipT > 0) { flipT -= dt; L = true; R = true; }
        } else if (aim) {
          aim.f++;
          if (aim.f > Math.max(0, aim.d)) { if (aim.side === 'L') L = true; else R = true; }
          if (aim.f > Math.max(0, aim.d) + 20) { aim = null; catchSide = null; settle = 0; }
        } else {
          const ph = t % 0.35 < 0.2;
          for (const ball of balls) if (ball.y > 960 && ball.y < 1085 && ball.vy > -100 && ph) { if (ball.x < 332) L = true; else R = true; }
        }
        inp.left = L; inp.right = R;
        if (g.ballInLane()) { charge += dt; inp.plunger = charge < 0.5 + Math.random() * 0.6; if (!inp.plunger) charge = 0; } else { inp.plunger = false; charge = 0; }
        step();
        for (const bb of g.balls) { if (bb.ride) bb.__last = 'exit ' + bb.ride.ramp.id + (bb.ride.back ? ' back' : ''); if (bb.__pt && bb.y > 1000) { react.push(g.time - bb.__pt); bb.__pt = null; } }
        // stuck watch: a free ball (not cradled on a raised flipper) that hardly moves for 4 s
        for (const ball of g.balls) {
          if (!ball.free || ball.held || ball.ride || (ball.y > 940 && (inp.left || inp.right)) || g.ballInLane()) { still.delete(ball); continue; }
          const s0 = still.get(ball);
          if (!s0 || Math.hypot(ball.x - s0.x, ball.y - s0.y) > 12) still.set(ball, { x: ball.x, y: ball.y, t: g.time });
          else if (g.time - s0.t > 4 && !s0.rep) { s0.rep = true; stuckList.push([Math.round(ball.x), Math.round(ball.y), 'balls ' + g.balls.length, inp.left || inp.right ? 'flipper up' : '']); }
        }
      }
      ballSecs.push(g.time - ballStart);
      const st = g.stats;
      games.push({ score: g.score, secs: Math.round(g.time), over: g.state === 'over', ramps: st.ramps || 0, mb: st.multiballs || 0, jp: st.jackpots || 0, dep: st.deposits || 0, banked: st.banked || 0, combo: st.maxCombo || 0, dug: st.dug || 0, maps: st.maps || 0, hunts: st.hunts || 0, digs: st.digs || 0, grands: st.grands || 0, map: Object.keys(g.vars.map).length, buried: g.vars.nextBuried?.v || 0, mult: st.maxMult, secPerBall: Math.round(ballSecs.reduce((a, x) => a + x, 0) / ballSecs.length) });
    }
    function LANE() { return g.table.plunger.x0 - 2; }
    inp.left = inp.right = inp.plunger = false;
    react.sort((a, x) => a - x);
    return { from, react: [0.1, 0.5].map((q) => +(react[Math.floor(react.length * q)] || 0).toFixed(2)), launch, map: Object.fromEntries(Object.entries(map).map(([s, m]) => [s, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.join(',')]))])), games, lost, tally, stuckList, qa: { stuck: g.qa.stuck.length, guard: g.qa.guard } };
  }, { GAMES, PATCH });
  console.log('LAUNCH', res.launch.join(' | '));
  console.log('SHOT MAP L', JSON.stringify(res.map.L));
  console.log('SHOT MAP R', JSON.stringify(res.map.R));
  for (const x of res.games) console.log(JSON.stringify(x));
  const G = res.games, avg = (k) => +(G.reduce((a, x) => a + x[k], 0) / G.length).toFixed(2);
  console.log('AVG', JSON.stringify({ score: Math.round(avg('score')), secPerBall: avg('secPerBall'), ramps: avg('ramps'), mb: avg('mb'), jp: avg('jp'), dep: avg('dep'), banked: avg('banked'), dug: avg('dug'), map: avg('map') }));
  console.log('LOST', JSON.stringify(res.lost), 'centre, last touched', JSON.stringify(res.from), 'pot -> flippers, s (10%, median)', res.react.join(' '));
  console.log('EVENTS', JSON.stringify(res.tally));
  console.log('STUCK', JSON.stringify(res.stuckList), 'QA', JSON.stringify(res.qa), 'ERRORS', errs);
  await b.close(); srv.kill();
})();
