// Which shots does each flipper reach? Rolls a ball down the inlane and flips at every moment.
const { open } = require('./lib.cjs');
const run = async side => { const { b, p } = await open(); const r = await p.evaluate(side => { const { game: g, input } = window.__pinball; const res = {}, order = [];
  g.newGame(); const E = g.table.practice.serve[side];
  for (let d = 0; d < 80; d++) for (let rep = 0; rep < 3; rep++) { g.balls.slice().forEach(x => g.world.removeBall(x)); g.state = 'play'; g.timers = []; g.pending = 0; g.vars.multiball = false; g.vars.era = null; g.vars.wiz = null; g.vars.skill = null; g.vars.locks = 0;
    const ball = g.addBall(E.x, E.y, (rep - 1) * 6, 60); let f = 0, hit = 'none', flip = null; const old = g.onTouch;
    const f0 = 30 + d; g.onTouch = el => { if (f > f0 && hit === 'none' && !el.id.startsWith('flip')) hit = el.id; };
    for (; f < f0 + 110; f++) { input[side === 'L' ? 'left' : 'right'] = f >= f0 && f < f0 + 20; g.freeze = 0; g.ballSaveUntil = 0; g.update(1 / 120); if (ball.dead || hit !== 'none') break; }
    g.onTouch = old; input.left = input.right = false; res[hit] = (res[hit] || 0) + 1; }
  return res; }, side); console.log(side, JSON.stringify(Object.fromEntries(Object.entries(r).sort((a, b) => b[1] - a[1])))); await b.close(); };
Promise.all([run('L'), run('R')]);
