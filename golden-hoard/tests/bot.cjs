// An aiming bot plays full games (four pages side by side): scores, how often each mode is reached, where balls are lost, stuck balls.
//   NODE_PATH=$(npm root -g) node tests/bot.cjs [games=24] [skill 0..1=0.6: how often it catches the ball and how exact its timing is]     SUB as in shots.cjs
const L = require('./lib.cjs'); const GAMES = +process.argv[2] || 24, SKILL = +(process.argv[3] ?? 0.6), PAGES = 4;
(async () => {
  const T = await L.start();
  const play = async (n) => { const c = await T.ctx(), p = await c.newPage(); p.on('pageerror', (e) => T.errs.push(e.message)); await T.sub(p); await p.goto(T.url); await p.waitForFunction(() => window.__pinball); await p.evaluate(L.kit);
    return p.evaluate(({ n, SKILL }) => {
      const { g, inp, step, clear } = K, dt = 1 / 60, SH = ['pit', 'orbit', 'tower', 'cave', 'lava', 'castle'], CX = 338.5;
      // what a held ball reaches after a release of d frames
      g.newGame(); const map = { L: {}, R: {} }, hs = g.hitStop; g.hitStop = () => {};
      for (const side of ['L', 'R']) for (let d = 0; d <= 34; d++) for (let rep = 0; rep < 2; rep++) {
        clear(); g.vars.multiball = false; g.vars.battle = g.vars.wiz = null; for (const id of ['d1', 'd2', 'd3']) { g.el[id].down = false; g.el[id].active = true; }
        const f = g.flippers.find((q) => q.side === side), s = side === 'L' ? 1 : -1, hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; };
        let ev = []; g.onEvent = (e) => ev.push(e); hold(true); const ball = g.addBall(f.x + s * 45, f.y - 80, 0, 0); for (let i = 0; i < 90; i++) step(); hold(false); for (let i = 0; i < d; i++) step(); hold(true); ev = []; let r = null;
        for (let i = 0; i < 120 && !r; i++) { step(); if (i === 20) hold(false); if (!g.balls.includes(ball)) break; if (ball.ride) r = ball.ride.ramp.id; else if (ev.some((e) => /^hit:d\d/.test(e))) r = 'egg'; else if (ev.some((e) => /^hit:bowl/.test(e))) r = 'bowl'; }
        (map[side][r || 'miss'] ||= []).push(d);
      }
      g.hitStop = hs; inp.reset?.();
      const games = [], lost = { centre: 0, L: 0, R: 0 }, from = {}, tally = {}, stuck = [], fails = {};
      const od = g.drain.bind(g); g.drain = (b) => { const saved = g.time < g.ballSaveUntil; if (b.x < 218) lost.L++; else if (b.x > 459) lost.R++; else { lost.centre++; const k = (b.__last || '?') + (saved ? ' (saved)' : ''); from[k] = (from[k] || 0) + 1; } return od(b); };
      const R = g.table.rules, oh = R.hit; R.hit = (q, el, b, sp) => { if (el.kind !== 'flipper') b.__last = el.kind; return oh(q, el, b, sp); }; R.rampFail = (q, r) => { fails[r.id] = (fails[r.id] || 0) + 1; };
      g.onEvent = (e) => { const k = e.replace(/^hit:(d|bowl|s[LR]).*$/, 'hit:$1'); tally[k] = (tally[k] || 0) + 1; };
      const goals = () => { const v = g.vars; if (v.wiz?.phase === 'on') return SH.filter((i) => !v.wiz.got[i]); if (v.battle && !v.battle.end) return v.battle.lit; if (v.multiball) return v.superLit ? ['cave', 'tower', 'lava'] : ['tower', 'lava'];
        const l = [...SH, 'egg']; if (v.lockLit) l.push('castle', 'castle'); else l.push('egg', 'egg'); if (v.hoard > 6e5) l.push('cave', 'cave'); return l; };
      const pick = (side) => { let G = goals().filter((t) => map[side][t]); if (!G.length || Math.random() > 0.85) G = [...SH, 'egg'].filter((t) => map[side][t]); if (!G.length) return null; const t = G[Math.floor(Math.random() * G.length)], ds = map[side][t]; return ds[Math.floor(Math.random() * ds.length)] + (Math.random() > SKILL ? Math.round((Math.random() - 0.5) * 6) : 0); };
      for (let k = 0; k < n; k++) {
        g.newGame(); g.onBallSummary = null; let miss = false, aim = null, settle = 0, side = null, t = 0, ball0 = g.ballNo, t0 = 0, charge = 0; const secs = [], still = new Map(), bs = [];
        while (g.state !== 'over' && t < 1800) {
          t += dt; if (g.state !== 'play') { step(); continue; }
          if (g.ballNo !== ball0) { secs.push(g.time - t0); t0 = g.time; ball0 = g.ballNo; aim = null; side = null; }
          const free = g.balls.filter((x) => x.free && x.x < 653); let l = false, r = false;
          if (aim) { aim.f++; if (aim.f > aim.d) { if (aim.s === 'L') l = true; else r = true; } if (aim.f > aim.d + 20) { aim = null; side = null; settle = 0; } }
          else if (free.length === 1) { const b = free[0];
            if (b.y < 860) { side = null; miss = Math.random() > 0.45 + SKILL * 0.6; } if (!miss && b.y > 925 && b.y < 1085 && b.vy > -50) side ||= b.x < CX ? 'L' : 'R'; if (miss && b.y > 1000 && b.y < 1085 && b.vy > 0 && t % 0.3 < 0.18) { if (b.x < CX) l = true; else r = true; }
            if (side) { if (side === 'L') l = true; else r = true; settle = Math.hypot(b.vx, b.vy) < 40 ? settle + dt : 0; if (settle > 0.35) { const d = pick(side); if (d !== null) aim = { d: Math.max(0, d), s: side, f: 0 }; } } }
          else if (t % 0.35 < 0.2) for (const b of free) if (b.y > 965 && b.y < 1090 && b.vy > -100) { if (b.x < CX) l = true; else r = true; }
          inp.left = l; inp.right = r;
          if (g.ballInLane()) { charge += dt; inp.plunger = charge > 0.4 && charge < 0.6; if (charge > 1) charge = 0; } else { inp.plunger = false; charge = 0; }
          step();
          for (const b of g.balls) { if (b.ride) b.__last = b.ride.ramp.id + (b.ride.back ? ' back' : '');
            if (!b.free || b.x > 653 || (b.y > 940 && (l || r))) { still.delete(b); continue; } const s0 = still.get(b); if (!s0 || Math.hypot(b.x - s0.x, b.y - s0.y) > 12) still.set(b, { x: b.x, y: b.y, t: g.time }); else if (g.time - s0.t > 4 && !s0.r) { s0.r = 1; stuck.push([Math.round(b.x), Math.round(b.y)]); } }
        }
        secs.push(g.time - t0); const s = g.stats;
        games.push({ score: g.score, secs: Math.round(g.time), over: g.state === 'over', shots: s.shots || 0, steals: s.steals || 0, battles: s.battles || 0, slays: s.slays || 0, mb: s.multiballs || 0, jp: s.jackpots || 0, combo: s.maxCombo || 0, runes: s.runes || 0, wiz: s.wizards || 0, grands: s.grands || 0, mult: s.maxMult, ball: Math.round(secs.reduce((a, x) => a + x, 0) / secs.length) });
      }
      return { map: Object.fromEntries(Object.entries(map).map(([s, m]) => [s, Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.length]))])), games, lost, from, tally, fails, stuck, qa: [g.qa.guard] };
    }, { n, SKILL }); };
  const rs = await Promise.all(Array.from({ length: PAGES }, () => play(Math.ceil(GAMES / PAGES)))), G = rs.flatMap((r) => r.games), sum = (k) => rs.reduce((o, r) => { for (const [q, n] of Object.entries(r[k])) o[q] = (o[q] || 0) + n; return o; }, {});
  const avg = (k) => +(G.reduce((a, x) => a + x[k], 0) / G.length).toFixed(2), sc = G.map((x) => x.score).sort((a, b) => a - b), lost = sum('lost'), stuck = rs.flatMap((r) => r.stuck);
  console.log('SHOT MAP', JSON.stringify(rs[0].map)); console.log('GAMES', G.length, 'score 10/50/90%', [0.1, 0.5, 0.9].map((q) => (sc[Math.floor(sc.length * q)] / 1e6).toFixed(1) + 'M').join(' '));
  console.log('AVG', JSON.stringify(Object.fromEntries(Object.keys(G[0]).filter((k) => k !== 'over' && k !== 'score').map((k) => [k, avg(k)]))));
  console.log('LOST', JSON.stringify(lost), 'centre after', JSON.stringify(sum('from'))); console.log('EVENTS', JSON.stringify(sum('tally'))); console.log('ROLLED BACK', JSON.stringify(sum('fails')), 'GUARD', rs.map((r) => r.qa[0]).join(' '));
  T.ok('every game ends', G.every((x) => x.over)); T.ok('no stuck balls', !stuck.length, stuck); const all = lost.L + lost.R + lost.centre; T.ok('neither outlane takes more than one ball in ten', Math.max(lost.L, lost.R) <= all * 0.1, [lost.L, lost.R, all]);
  await T.end();
})();
