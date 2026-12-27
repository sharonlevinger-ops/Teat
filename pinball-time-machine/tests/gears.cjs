// close-ups of the moving gears at a few angles: node tests/gears.cjs <outdir>
const { open } = require('./lib.cjs'); const out = process.argv[2];
(async () => { const { b, p, errs } = await open({ viewport: { width: 900, height: 1700 }, deviceScaleFactor: 1 });
  await p.evaluate(() => { const { game: g } = window.__pinball; document.getElementById('overlay').classList.remove('show'); g.newGame(); g.balls.slice().forEach(x => g.world.removeBall(x)); g.vars.skill = null; g.msg = null; g.addBall(60, 640, 0, 0); });
  for (const k of [0, 1, 2]) { await p.evaluate(k => { const { game: g, renderer: R } = window.__pinball; for (let i = 0; i < k * 45; i++) { g.time += 1 / 60; R.draw(1 / 60); } R.draw(1 / 60); }, k); await p.screenshot({ path: `${out}/gears${k}.png` }); }
  console.log(errs[0] || 'ok'); await b.close(); })();
