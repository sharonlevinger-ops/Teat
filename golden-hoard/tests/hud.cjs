// Texts on the table and the display: do they cover each other, do they fit, in random play of every mode.
//   NODE_PATH=$(npm root -g) node tests/hud.cjs
const L = require('./lib.cjs');
(async () => {
  const T = await L.start(), sizes = [[360, 640], [390, 844], [430, 932], [768, 1024]];
  const one = async ([w, h]) => {
    const p = await T.open({ viewport: { width: w, height: h } }); await p.click('#btnStart'); await p.waitForTimeout(300); await p.evaluate(L.kit);
    return p.evaluate(() => {
      const { g, step, clear, inp } = K, cv = document.createElement('canvas'), x = cv.getContext('2d'), now = [], R = Math.random, art = g.table.art, u = g.pxPerUnit;
      const m = document.createElement('canvas').getContext('2d'); const box = (s, px, py, size) => { m.font = `bold ${size}px Impact, "Arial Black", sans-serif`; const w = m.measureText(s).width; return { s, x0: px - w / 2, x1: px + w / 2, y0: py - size * 0.4, y1: py + size * 0.4, size }; };
      const ft = x.fillText.bind(x); x.fillText = (s, a, b) => { if (s !== '▲' && x.globalAlpha > 0.5) now.push(box(s, a, b, parseFloat(x.font.match(/([\d.]+)px/)[1]))); ft(s, a, b); };
      const over = (a, b) => { const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return w > 0 && h > 0 ? w * h / Math.min((a.x1 - a.x0) * (a.y1 - a.y0), (b.x1 - b.x0) * (b.y1 - b.y0)) : 0; };
      const res = {}, pairs = {}, small = new Set(), cut = new Set(), msgs = {}, wide = {}, ob = g.message.bind(g); g.message = (l, ...r) => { for (const s of l) { const c = document.createElement('canvas').getContext('2d'); c.font = `bold ${l.length === 1 ? 22 : 13}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`; const k = 146 / c.measureText(s).width; if (k < 0.8) wide[s] = +k.toFixed(2); } return ob(l, ...r); };
      for (const mode of ['normal', 'combo', 'battle', 'siege', 'wizard']) {
        let bad = 0, n = 0; g.newGame(); g.vars.skill = null;
        for (let i = 0; i < 60 * 150; i++) {
          if (g.state !== 'play' || !g.balls.length && !g.pending) { g.newGame(); g.vars.skill = null; clear(); }
          const v = g.vars; if (i % 600 === 0) { clear(); v.skill = null; v.multiball = false; v.battle = v.wiz = null; g.addBall(330, 500, 100, -900); }
          g.ballSaveUntil = g.time + 9; const A = g.table.rules;
          if (i % 600 === 5 && mode === 'battle') { v.wake = 2; A.rampComplete(g, g.el.cave, g.balls[0]); }
          if (i % 600 === 5 && mode === 'siege') { v.locks = 2; v.lockLit = true; A.rampComplete(g, g.el.castle, g.balls[0]); }
          if (i % 600 === 5 && mode === 'wizard') { v.wizReady = true; for (let r = 0; r < 12; r++) v.runes[r] = true; }
          if (mode !== 'normal' && i % 110 === 60) { const ids = ['tower', 'lava', 'cave', 'orbit', 'pit', 'castle'], b = g.balls.find((q) => q.free && q.x < 650); if (b) { const id = ids[Math.floor(R() * 6)]; b.x = { tower: 237, lava: 529, cave: 420, orbit: 140, pit: 180, castle: 500 }[id]; b.y = { tower: 457, lava: 547, cave: 368, orbit: 560, pit: 640, castle: 600 }[id]; try { A.rampComplete(g, g.el[id], b); } catch (e) { return { err: id + ' ' + e.message }; } } }
          inp.left = inp.right = i % 24 < 10; step();
          if (i % 6) continue; n++; now.length = 0; art.drawDynamic(x, g, g.time);
          const pop = g.popups.filter((q) => q.age < q.life * 0.7).map((q) => box(q.text, q.x, q.y - q.age * 55, q.size)), all = now.map((q) => ({ ...q, lab: 1 })).concat(pop);
          for (const q of all) { if (q.size * u < 10.5) small.add(q.s); if (q.x0 < 0 || q.x1 > 720) cut.add(q.s); }
          let hit = 0; for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) if (over(all[a], all[b]) > 0.2) { hit = 1; const k = [all[a], all[b]].map((q) => (q.lab ? '[' : '') + q.s.replace(/\d[\d,]*/g, '#')).sort().join(' / '); pairs[k] = (pairs[k] || 0) + 1; }
          bad += hit;
        }
        res[mode] = Math.round(100 * bad / n);
      }
      return { res, pairs: Object.entries(pairs).sort((a, b) => b[1] - a[1]).slice(0, 14), small: [...small], cut: [...cut].slice(0, 9), wide, px: +(u * 17).toFixed(1) };
    });
  };
  const rs = await Promise.all(sizes.map(one)); rs.forEach((r, i) => {
    const s = sizes[i].join('x'); if (r.err) return T.ok(s + ' ran', false, r.err);
    T.ok(s + ': texts do not cover each other (% of the time, by mode)', Math.max(...Object.values(r.res)) <= 3, r.res); if (i === 1) console.log('PAIRS', JSON.stringify(r.pairs));
    T.ok(s + ': at least 10.5 px', !r.small.length, r.small.slice(0, 8)); T.ok(s + ': nothing cut at the edge', !r.cut.length, r.cut); if (i === 1) T.ok('display lines keep at least 80% of their width', !Object.keys(r.wide).length, r.wide);
  });
  await T.end();
})().catch((e) => { console.log('FAIL stopped', e.message.slice(0, 600)); process.exit(1); });
