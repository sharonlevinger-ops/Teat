// Two balls enter an inlane together, 300 times on each side, flippers down and held: they must never prop each other up.
//   NODE_PATH=$(npm root -g) node tests/jam.cjs
const L = require('./lib.cjs');
(async () => {
  const T = await L.start(), p = await T.open(); await p.evaluate(L.kit);
  const r = await p.evaluate(() => {
    const { g, step, clear, inp } = K, R = Math.random, jams = [];
    for (const x0 of [108, 570]) for (const held of [false, true]) for (let i = 0; i < 300; i++) {
      g.newGame(); clear(); g.drain = (b) => { g.balls = g.balls.filter((q) => q !== b); }; inp.left = inp.right = held;
      const two = [g.addBall(x0 + (R() - 0.5) * 8, 820 + R() * 20, (R() - 0.5) * 300, R() * 500), g.addBall(x0 + (R() - 0.5) * 20, 770 + R() * 20, (R() - 0.5) * 300, R() * 900)];
      let was = null, n = 0;
      for (let f = 0; f < 480; f++) {
        step(); if (two.some((o) => !g.balls.includes(o) || o.y > 940)) break;
        const at = two.flatMap((o) => [o.x, o.y]); if (was && at.every((v, j) => Math.abs(v - was[j]) < 6)) n++; else { was = at; n = 0; }
        if (n > 120) { jams.push(at.map(Math.round)); break; }
      }
    }
    return jams;
  });
  T.ok('two balls never jam in an inlane', !r.length, [r.length, r.slice(0, 4)]);
  await T.end();
})().catch((e) => { console.log('FAIL stopped', e.message.slice(0, 400)); process.exit(1); });
