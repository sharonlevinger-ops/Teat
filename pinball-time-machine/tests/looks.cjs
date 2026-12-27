// staged screenshots of the main situations: node tests/looks.cjs <outdir>
const { open } = require('./lib.cjs'); const out = process.argv[2];
(async () => { const { b, p, errs } = await open(); const stage = {
  start: g => { g.vars.skill.target = (g.vars.skill.cursor + 1) % 3; },
  jurassic: g => { g.vars.era = { id: 'jurassic', left: 27, hits: 6, got: {}, end: 0, age: 0, won: 0 }; g.message(['STAMPEDE 6/14', '135,000'], 9, { prio: 9, color: '#a8f59a' }); },
  egypt: g => { g.vars.era = { id: 'egypt', left: 31, hits: 1, at: 'horn', got: {}, end: 0, age: 0, won: 0 }; },
  west: g => { g.vars.era = { id: 'west', left: 33, hits: 2, got: { steam: true, leverA: true }, end: 0, age: 0, won: 0 }; },
  london: g => { g.vars.era = { id: 'london', left: 25, hits: 1, got: {}, end: 0, age: 0, won: 0 }; },
  future: g => { g.vars.era = { id: 'future', left: 8, hits: 3, got: {}, end: 0, age: 0, won: 0 }; },
  multi: g => { Object.assign(g.vars, { multiball: true, jackpot: 1750000, superLit: true }); g.addBall(300, 700, 0, 0); g.addBall(420, 620, 0, 0); g.message(['CHRONO', 'MULTIBALL'], 9, { prio: 9 }); },
  paradox: g => { g.vars.wins = 3; g.vars.wiz = { phase: 'on', left: 33, got: { horn: true, loop: true }, age: 0, won: 0 }; },
  warp: g => { g.vars.warp = 21; g.vars.endLit = true; g.vars.combo = { last: 'loop', t: g.time, n: 1 }; },
  slip: g => { g.vars.slipT = g.time - .12; g.vars.slipX = 400; g.vars.slipY = 380; g.popup(400, 354, 'TIME SLIP', { color: '#7fe6d2', size: 17 }); g.addBall(400, 380, 0, 0); } };
  for (const [n, f] of Object.entries(stage)) { await p.evaluate(src => { const { game: g, renderer: R } = window.__pinball; document.getElementById('overlay').classList.remove('show'); g.newGame(); g.msg = null; if (src.includes('skill.target') === false) { g.balls.slice().forEach(x => g.world.removeBall(x)); g.vars.skill = null; g.addBall(360, 760, 0, 0); } g.time = 20; g.vars.hourT = 1; (0, eval)('(' + src + ')')(g); g.table.vars; R.draw(1 / 60); }, f.toString()); await p.screenshot({ path: `${out}/l_${n}.png` }); }
  console.log(errs[0] || 'ok'); await b.close(); })();
