// How wide is every shot? Fires each flipper from many cradle spots and delays and counts what the ball reaches first.
//   NODE_PATH=$(npm root -g) node tests/shots.cjs        SUB='[["old code","new code"]]' tries other code in the table file
const L = require('./lib.cjs');
(async () => {
  const T = await L.start();
  const one = async (side) => { const c = await T.ctx(), p = await c.newPage(); p.on('pageerror', (e) => T.errs.push(e.message)); await T.sub(p); await p.goto(T.url); await p.waitForFunction(() => window.__pinball); await p.evaluate(L.kit);
    return p.evaluate((side) => { const { g, inp, step, clear } = K, out = {}, t = {}; g.newGame(); g.hitStop = () => {};
      const f = g.flippers.find((q) => q.side === side), s = side === 'L' ? 1 : -1, hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; };
      for (let k = 0; k < 16; k++) for (let d = 4; d <= 20; d++) {
        clear(); g.vars.battle = g.vars.wiz = null; g.vars.multiball = false; for (const id of ['d1', 'd2', 'd3']) { g.el[id].down = false; g.el[id].active = true; }
        hold(false); const ball = g.addBall(f.x + s * (10 + k * 1.5), f.y - 30, 0, 0); let evs = []; g.onEvent = (n) => evs.push(n);
        for (let i = 0; i < d; i++) step(); hold(true); evs = []; let r = null;
        for (let i = 0; i < 110 && !r; i++) { step(); if (i === 20) hold(false); if (!g.balls.includes(ball)) break; if (ball.ride) r = ball.ride.ramp.id; else { const h = evs.find((e) => /^hit:(d\d|s[LR]|bowl)/.test(e)); if (h) r = h.replace(/^hit:(d|s[LR]|bowl).*$/, '$1'); } }
        out[r = r || 'none'] = (out[r] || 0) + 1; (t[r] ||= []).push(d);
      }
      return { out, t: Object.fromEntries(Object.entries(t).map(([k, a]) => [k, [Math.min(...a), Math.max(...a)]])) }; }, side); };
  const [a, b] = await Promise.all([one('L'), one('R')]);
  console.log('L', JSON.stringify(a.out)); console.log('R', JSON.stringify(b.out));
  for (const id of ['lava', 'castle', 'cave']) T.ok('left flipper reaches ' + id, (a.out[id] || 0) >= 8, a.out[id] || 0);
  for (const id of ['orbit', 'tower', 'pit', 'd']) T.ok('right flipper reaches ' + id, (b.out[id] || 0) >= 8, b.out[id] || 0);
  await T.end();
})();
