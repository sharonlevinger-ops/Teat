// Missions, daily challenge, practice screen, playing without a network, long play.
//   NODE_PATH=$(npm root -g) node tests/goals.cjs
const L = require('./lib.cjs');
(async () => {
  const T = await L.start();
  const missions = async () => {
    const p = await T.open(); await p.click('#btnStart'); await p.waitForTimeout(300); await p.evaluate(L.kit);
    const r = await p.evaluate(() => { const { g } = K, P = __pinball.progress, bad = [], early = [];
      for (const m of P.views) { if (P.done.has(m.id)) { early.push(m.id); continue; } P.resetGame(); if (m.score) { P.score(m.score - 10); if (P.done.has(m.id)) early.push(m.id); P.score(m.score); } else for (let i = 0; i < m.need; i++) { if (P.done.has(m.id)) early.push(m.id); g.event(m.event); } if (!P.done.has(m.id) && P.level === 0) bad.push(m.id); }
      return { bad, early, level: P.level, left: P.done.size, texts: P.views.map((q) => q.text) }; });
    T.ok('every mission can be completed, none too early', !r.bad.length && !r.early.length, r); T.ok('the full set opens level 2', r.level === 1 && r.left === 0, r.level); console.log('LEVEL 2', r.texts.join(' | '));
    // the daily challenge on 40 days
    const D = await Promise.all([0, 1, 2, 3].map(async (k) => { const c = await T.ctx(), q = await c.newPage(); await q.clock.install({ time: new Date('2026-12-25T12:00:00') }); await q.goto(T.url); await q.waitForFunction(() => window.__pinball).catch(() => {}); const out = [];
      for (let d = 0; d < 10; d++) { await q.clock.setFixedTime(new Date(Date.UTC(2026, 11, 25 + k * 10 + d, 12))); out.push(await q.evaluate(() => { const P = __pinball.progress, d = P.daily; P.resetGame(); const was = P.dailyDone; if (d.score) P.score(d.score); else for (let i = 0; i < d.need; i++) P.event(d.event); return [d.id, was, P.dailyDone, P.streak]; })); } return out; }));
    const all = D.flat(); T.ok('daily: 40 days, each new, each can be done, the streak grows', all.every((q) => !q[1] && q[2]) && D.every((q) => q[9][3] === 10), { kinds: new Set(all.map((q) => q[0])).size, streak: D[0][9][3], bad: all.filter((q) => q[1] || !q[2]).slice(0, 3) });
  };
  const practice = async () => {
    const p = await T.open(), n = await p.evaluate(() => __pinball.table?.practice?.targets.length ?? document.querySelectorAll('#practiceList [data-pi]').length); T.ok('practice: six targets listed', n === 6, n);
    for (let i = 0; i < n; i++) {
      await p.evaluate((i) => { document.querySelector(`#practiceList [data-pi="${i}"]`).click(); }, i); await p.waitForTimeout(150); await p.evaluate((f) => { if (!window.K) new Function('return ' + f)()(); }, L.kit.toString());
      const r = await p.evaluate(() => { const { g, inp, step } = K, P = g.practice, side = P.target.flipper, hold = (v) => { inp.left = side === 'L' && v; inp.right = side === 'R' && v; }, hi = localStorage.length; let bad = '', wait = 0, off = 0, rel = -1, d = 0;
        for (let f = 0; f < 60 * 240 && P.hits < 3; f++) { const b = g.balls.find((q) => q.free), sp = b ? Math.hypot(b.vx, b.vy) : 99; if (rel < 0) { hold(!!b && b.y > 860); wait = b && b.y > 930 && sp < 40 ? wait + 1 : 0; if (wait > 20) { rel = 0; } } else { rel++; hold(rel > d % 30); if (rel > d % 30 + 20) { rel = -1; wait = 0; d++; } } step(); if (g.vars.battle || g.vars.wiz || g.vars.multiball) bad = 'mode'; if (g.state !== 'play') { bad = g.state; break; } }
        const o = { id: P.target.id, hits: P.hits, tries: P.tries, bad }; inp.left = inp.right = false; return o; });
      T.ok('practice ' + r.id + ': can be hit, hits are counted, no modes start', r.hits >= 3 && r.tries >= r.hits && !r.bad, r);
      await p.evaluate(() => { __pinball.game.paused = false; });
    }
    T.ok('practice: no record, no saved game', await p.evaluate(() => !__pinball.game.highScore && !Object.keys(localStorage).some((k) => k.startsWith('pb-save') && localStorage[k])));
  };
  const offline = async () => {
    const c = await T.ctx({ serviceWorkers: 'allow' }), p = await T.open({}, c); const sw = await p.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))])); T.ok('offline: the service worker is ready', sw); await p.waitForTimeout(1200);
    await c.setOffline(true); const q = await c.newPage(); const errs = []; q.on('pageerror', (e) => errs.push(e.message)); await q.goto(T.url); await q.waitForFunction(() => window.__pinball, null, { timeout: 9000 }); await q.click('#btnStart'); await q.waitForTimeout(1500);
    const r = await q.evaluate(() => { const g = __pinball.game; return { state: g.state, art: Object.values(g.assets).filter(Boolean).length, voice: Object.keys(g.sfx._clipBuf || {}).length }; }); T.ok('offline: opens from nothing and plays, with art and voice', r.state === 'play' && r.art === 5 && r.voice === 30 && !errs.length, { ...r, errs });
  };
  // the player sees the green marker, waits `react` seconds, then taps one flipper until the ring is there
  const skill = async () => {
    const p = await T.open(); await p.click('#btnStart'); await p.waitForTimeout(300); await p.evaluate(L.kit);
    const r = await p.evaluate(() => { const { g, inp, step } = K, o = {};
      for (const react of [0.4, 0.8, 1.2, null]) { let won = 0, n = 0, time = 0;
        for (let i = 0; i < 30; i++) { g.newGame(); let ev = 0; g.onEvent = (e) => { if (e === 'skillShot') ev = 1; }; for (let f = 0; f < 60 && !g.ballInLane(); f++) step(); let seen = -1, tap = 0;
          for (let f = 0; f < 600; f++) { const k = g.vars.skill; if (seen < 0 && k?.target) seen = f; if (seen >= 0 && !k) { time += (f - seen) / 60; break; } inp.plunger = f < 100 && !k?.target; inp.left = inp.right = false; if (react !== null && seen >= 0 && f - seen > react * 60 && k.cursor !== k.target && ++tap % 14 < 5) inp.right = true; step(); }
          for (let f = 0; f < 5; f++) step(); n++; won += ev; }
        o[react === null ? 'no taps' : react + ' s'] = [won, n, +(time / n).toFixed(2)]; }
      return o; });
    T.ok('skill shot: won with a slow reaction (0.8 s), never without a tap', r['0.8 s'][0] >= 27 && r['no taps'][0] === 0, r);
  };
  const long = async () => {
    const p = await T.open(); await p.click('#btnStart'); await p.waitForTimeout(300); await p.evaluate(L.kit);
    const r = await p.evaluate(() => { const { g, inp, step } = K, x = document.createElement('canvas'); x.width = 720; x.height = 1220; const c = x.getContext('2d'), up = [], dr = []; let max = { fx: 0, popups: 0, timers: 0, queue: 0 }, sane = true;
      for (let i = 0; i < 60 * 1200; i++) { if (g.state === 'over' || g.state === 'attract') g.newGame(); inp.left = inp.right = i % 26 < 9; inp.plunger = g.ballInLane() && i % 90 < 30; const m = i % 40 === 0, a = m && performance.now(); step(); if (m) { up.push(performance.now() - a); const b = performance.now(); g.table.art.drawDynamic(c, g, g.time); dr.push(performance.now() - b); }
        max = { fx: Math.max(max.fx, g.fx.length), popups: Math.max(max.popups, g.popups.length), timers: Math.max(max.timers, g.timers.length), queue: Math.max(max.queue, g.msgQueue.length) }; if (!Number.isFinite(g.score) || g.balls.some((b) => !Number.isFinite(b.x + b.y))) sane = false; }
      const q = (l) => +l.sort((a, b) => a - b)[Math.floor(l.length * 0.95)].toFixed(2); return { max, sane, update95: q(up), draw95: q(dr) }; });
    T.ok('20 minutes of play: nothing piles up, all numbers sane', r.sane && r.max.fx < 900 && r.max.timers < 60 && r.max.queue < 12, r); T.ok('95% of the frames: the rules and physics take under 4 ms', r.update95 < 4, r.update95);
  };
  await long().catch((e) => T.ok('long ran', false, e.message.slice(0, 300)));   // alone: it measures time
  await Promise.all([missions, practice, offline, skill].map((f) => f().catch((e) => T.ok(f.name + ' ran', false, e.message.slice(0, 300)))));
  await T.end();
})();
