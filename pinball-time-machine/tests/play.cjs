// Whole games by a simple robot: node tests/play.cjs <games>
const { open } = require('./lib.cjs');
const run = async (n, seed) => { const { b, p, errs } = await open(); const r = await p.evaluate(n => { const { game: g, input } = window.__pinball, ev = {}, out = []; const old = g.onEvent, fall = { left: 0, centre: 0, right: 0 }; g.onEvent = (e, x) => { ev[e] = (ev[e] || 0) + 1; };
  g.onBallSummary = null; g.onBallEnd = null; const dr = g.drain.bind(g); g.drain = b => { fall[b.x < 235 ? 'left' : b.x > 440 ? 'right' : 'centre']++; dr(b); };
  let maxZone = 0, longest = 0, stuck = [], guard = 0, bad = 0;
  for (let k = 0; k < n; k++) { g.newGame(); let t = 0; const hold = { L: 0, R: 0 }, wait = { L: 0, R: 0 }; const zone = new Map();
    while (g.state !== 'over' && t < 1200) { const dt = 1 / 60; t += dt; input.plunger = g.canLaunch;
      for (const f of g.flippers) { const s = f.side; if (hold[s] > 0) hold[s] -= dt; else if (wait[s] > 0) { wait[s] -= dt; if (wait[s] <= 0) hold[s] = .16; }
        else if (g.balls.some(q => { if (!q.free) return false; const dx = (q.x - f.x) * f.dir, line = f.y + dx * Math.tan(.6); return dx > 18 && dx < 100 && q.y > line - 48 && q.y < line + 20 && q.vy > -60; })) wait[s] = .001 + Math.random() * .1; }
      input.left = hold.L > 0; input.right = hold.R > 0; g.update(dt);
      const Z = g.table.config.zone;
      for (const q of g.balls) { if (Number.isNaN(q.x)) bad++; const i = q.free && q.x > 296 && q.x < 526 && q.y > 200 && q.y < 512; const z = i ? (zone.get(q.id) || 0) + dt : 0; zone.set(q.id, z); if (z > maxZone) maxZone = z; } }
    longest = Math.max(longest, t); stuck.push(...g.qa.stuck); guard += g.qa.guard; out.push([Math.round(t), g.score]); }
  const s = out.map(o => o[1]).sort((a, b) => a - b); return { n, secs: Math.round(out.reduce((a, o) => a + o[0], 0) / n), longest, medianScore: s[n >> 1], topScore: s[n - 1], maxZone: +maxZone.toFixed(2), stuck, guard, bad, fall, ev }; }, n); console.log(JSON.stringify(r)); if (errs.length) console.log('ERR', errs[0]); await b.close(); };
Promise.all([1, 2, 3].map(s => run(+process.argv[2] || 12, s)));
