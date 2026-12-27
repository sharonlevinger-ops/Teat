// Bumper-zone dwell time: drops balls in through the top lanes, with and without the anti-stick rules.
const { open } = require('./lib.cjs');
const run = async mode => {
  const { b, p, errs } = await open();
  const r = await p.evaluate(({ mode, n }) => {
    const { game: g } = window.__pinball, Z = g.table.config.zone, q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
    if (mode === 'off') { Z.hard = 1e9; Z.push = [0, 0]; Z.damp = [1, 1]; Z.inward = 0; }
    g.newGame(); g.balls.slice().forEach(x => g.world.removeBall(x)); g.vars.skill = null;
    const stay = [], hits = [], exits = { left: 0, right: 0, up: 0 }; let slips = 0, cap = 0;
    for (let k = 0; k < n; k++) {
      const x = [336, 392, 448][k % 3], ball = g.addBall(x + Math.random() * 16 - 8, 214, Math.random() * 60 - 30, 130);
      g.freeze = 0; let t = 0, out = 0; const h0 = g.vars.stats.bumps, s0 = g.stats.slips || 0;
      while (t < 20) {
        g.state = 'play'; g.ballSaveUntil = 1e12; g.freeze = 0; g.vars.warp = 0; g.vars.era = null; g.update(1 / 60); t += 1 / 60;
        if (!ball.free || ball.dead) break;
        if (ball.y > 530) break;
      }
      if (t >= 20) cap++;
      stay.push(t); hits.push(g.vars.stats.bumps - h0); slips += (g.stats.slips || 0) - s0; exits[ball.x < 400 ? 'left' : 'right']++;
      if (!ball.dead) g.world.removeBall(ball);
      g.balls.slice().forEach(x => g.world.removeBall(x));
    }
    stay.sort((a, b) => a - b); hits.sort((a, b) => a - b);
    return { mode, n, mean: +(stay.reduce((a, b) => a + b) / n).toFixed(2), median: +q(stay, .5).toFixed(2), p95: +q(stay, .95).toFixed(2), max: +stay[n - 1].toFixed(2), hitsMedian: q(hits, .5), hitsMax: hits[n - 1], slips, never: cap, exits, stuck: g.qa.stuck.length, guard: g.qa.guard };
  }, { mode, n: +process.argv[2] || 600 });
  console.log(JSON.stringify(r)); if (errs.length) console.log(errs[0]);
  await b.close();
};
Promise.all([run('on'), run('off')]);
