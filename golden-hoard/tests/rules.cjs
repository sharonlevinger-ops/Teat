// The table's rules through the real rides and holes: hoard, dragon battle, castle and siege, runes, the golden hoard, lanes, tilt, save.
//   NODE_PATH=$(npm root -g) node tests/rules.cjs
const L = require('./lib.cjs');
(async () => {
  const T = await L.start(), p = await T.open(); await p.evaluate(L.kit);
  const res = await p.evaluate(() => {
    const { g, inp, step, clear } = K, out = [], ok = (n, c, x) => out.push([n, !!c, x === undefined ? '' : x]), v = () => g.vars, run = (s) => { for (let i = 0; i < s * 60; i++) step(); };
    // a ball waiting in the middle of the table keeps the turn alive and the clocks running
    const start = () => { g.newGame(); clear(); g.ballSaveUntil = 0; g.saveArmed = false; v().skill = null; };
    const ride = (id, s = 6) => { const r = g.el[id], b = g.addBall(...r.path.pts[0], 0, 0), s0 = g.score; b.ride = { ramp: r, s: 1, v: 1600, ox: 0, oy: 0, back: false }; let t = 0, seen = 0; while (t < s) { step(); t += 1 / 60; if (!b.ride) seen = 1; if (seen && !b.held) break; } const o = [Math.round(b.x), Math.round(b.vx)]; if (g.balls.length > 1 || g.state !== 'play') g.world.removeBall(b); else { b.x = b.px = 338; b.y = b.py = 700; b.vx = 0; b.vy = 0; g.world.removeBall(b); } return { got: g.score - s0, at: o }; };
    const roll = (id) => g.table.rules.rollover(g, g.el[id], { x: g.el[id].x, y: g.el[id].y, vx: 0, vy: 300 });
    // hoard
    start(); v().hoard = 600000; let r = ride('cave'); ok('cave steals the hoard once, it starts again', r.got === 700000 && v().hoard === 250000 && v().wake === 1, r); ok('cave throws the ball back toward the right flipper', r.at[1] >= 0 && r.at[1] < 60, r.at);
    v().hoard = 1999000; ride('orbit'); ok('hoard stops at 2,000,000', v().hoard === 2e6); g.mult = 3; g.vars.combo.last = null; r = ride('cave'); ok('the multiplier does not touch the hoard', r.got === 2e6 + 300000, r.got);
    // battle
    r = ride('cave'); let q = v().battle; ok('third visit wakes the dragon, no steal', q && q.lit.length === 2 && v().wake === 0 && g.ballSaveUntil > g.time + 5, r.got); g.mult = 1;
    const paid = []; for (let i = 0; i < 3; i++) { v().combo.last = null; const id = q.lit[0], b4 = g.score, base = g.table && { pit: 5e4, castle: 5e4, orbit: 75e3, tower: 1e5, lava: 1e5 }[id]; ride(id); paid.push(g.score - b4 - base); } ok('strikes pay 500k, 750k, 1M', paid.join() === '500000,750000,1000000', paid); ok('then only the cave is lit', q.lit.join() === 'cave' && q.left >= 15);
    v().combo.last = null; v().hoard = 500000; r = ride('cave'); ok('slay pays 3M + hoard', r.got === 3.6e6 && g.stats.slays === 1, r.got); run(2.5); ok('battle is over', !v().battle);
    start(); v().wake = 2; ride('cave'); g.addBall(338, 700, 0, 0); for (let i = 0; i < 60 * 45; i++) { const b = g.balls[0]; if (b) { b.x = b.px = 338; b.y = b.py = 700; b.vx = b.vy = 0; } step(); } ok('battle clock runs out by itself', !v().battle && g.state === 'play');
    start(); v().wake = 2; ride('cave'); clear(); const l0 = v().battle.left; run(3); ok('battle clock waits when no ball is on the table', Math.abs(v().battle.left - l0) < 0.05);
    // locks and siege
    start(); r = ride('castle'); ok('castle locks, throws the ball back left', v().locks === 1 && !v().lockLit && r.at[1] < -400, r); ride('castle'); run(1); ok('a visit to the closed castle lights the next lock', v().locks === 1 && v().lockLit);
    v().lockLit = false; for (const id of ['d1', 'd2', 'd3']) { const e = g.el[id]; e.down = true; e.active = false; g.table.rules.hit(g, e, { x: 190, y: 600, vx: 0, vy: 0 }, 500); } ok("the dragon's egg lights the lock", v().lockLit); run(1.5); ok('the egg targets stand up again', ['d1', 'd2', 'd3'].every((id) => !g.el[id].down && g.el[id].active));
    v().locks = 2; { const b = g.addBall(518, 730, 0, 0); b.ride = { ramp: g.el.castle, s: 1, v: 1600, ox: 0, oy: 0, back: false }; run(4); } ok('third lock: three balls', v().multiball && g.balls.length === 3, g.balls.length);
    clear(); g.addBall(338, 700, 0, -9); v().combo.last = null; const j = []; for (const id of ['tower', 'lava', 'tower']) { v().multiball = true; const s = g.score; g.balls[0].y = 600; g.balls[0].vy = 0; g.balls[0].x = 338; v().combo.last = null; ride(id); j.push(g.score - s >= 1e5 + 1e6); } ok('three jackpots light the super', j.every(Boolean) && v().superLit, v().jackpot); const jp = v().jackpot; v().combo.last = null; v().multiball = true; const s1 = g.score; ride('cave'); ok('super jackpot = twice the jackpot', g.score - s1 >= jp * 2 && !v().superLit, g.score - s1);
    // multiball ends with one ball left
    start(); v().multiball = true; g.addBall(338, 700, 0, 0); const b2 = g.addBall(338, 1000, 0, 900); g.drain(b2); ok('one ball left: multiball over', !v().multiball && g.state === 'play');
    // runes
    start(); ride('tower'); ride('tower'); ok('first round: a shot gives one rune only', Object.keys(v().runes).length === 1, v().runes); for (const id of ['orbit', 'lava', 'castle', 'pit']) ride(id); v().pitLast = null; const n6 = [0, 2, 4, 6, 8, 10].filter((i) => v().runes[i]).length; ok('five shots: five runes', n6 >= 5, v().runes);
    v().runes = { 0: true, 2: true, 4: true, 6: true, 8: true, 10: true }; ride('tower'); ok('second round opens after all six', v().runes[1]); for (const i of [3, 5, 9, 11]) v().runes[i] = true; ride('castle'); ok('twelve runes open the golden hoard', !!v().wiz && g.stats.runes >= 6);
    v().wiz = { ...v().wiz, phase: 'wait', at: 0 }; v().lockLit = false; v().wake = v().locks = 0; clear(); g.addBall(338, 700, 0, 0); step(); ok('it starts with a ball on the table', v().wiz.phase === 'intro' && !Object.keys(v().runes).length); run(2); clear(); ok('and runs', v().wiz.phase === 'on');
    g.mult = 1; const w = []; for (const id of ['pit', 'orbit', 'tower', 'cave', 'lava', 'castle']) w.push(ride(id).got); ok('six shots: 1M each, the last + 10M', w.slice(0, 5).every((x) => x >= 1e6 && x < 1.6e6) && w[5] > 1.1e7, w); ok('no lock, steal or battle inside the mode', v().locks === 0 && v().wake === 0 && !v().battle); run(3); ok('the mode ends', !v().wiz);
    start(); v().wiz = { phase: 'on', at: 0, left: 45, age: 0, won: 0, got: {} }; const b3 = g.addBall(338, 1000, 0, 900); run(1); ok('a ball lost in the mode comes back', g.state === 'play' && g.balls.length === 1 && v().wiz.left > 43);
    // lanes, kickbacks, side targets
    start(); roll('outL'); roll('inL'); ok('lanes light shields', v().shields.join() === 'true,true,false'); inp.right = true; step(); inp.right = false; step(); ok('a flipper press moves them', v().shields.join() === 'false,true,true', v().shields.join()); v().kickL = false; roll('outL'); ok('all three: +1X and both kickbacks', g.mult === 2 && v().kickL && !v().shields.some(Boolean));
    for (const [id, x, y] of [['kickL', 54, 100], ['kickR', 624, 100]]) { clear(); g.addBall(x, 930, 0, 300); g.ballSaveUntil = 0; let min = 9e3, at = null; for (let i = 0; i < 150 && at === null; i++) { step(); const b = g.balls[0]; if (!b) break; min = Math.min(min, b.y); if (min < 840 && b.y > 890 && b.vy > 0) at = Math.round(b.x); } ok(id + ': the ball comes back through the inlane', at > 76 && at < 132 || at > 548 && at < 604, [at, min | 0]); }
    ok('the second ball in the same outlane is lost', (() => { clear(); g.ballSaveUntil = 0; v().kickL = false; g.addBall(54, 930, 0, 300); const n = g.ballNo; run(5); return g.ballNo === n + 1; })());
    // mystery: every award, never a dead one
    start(); const say = new Set(), m = g.message.bind(g); g.message = (l, ...a) => { if (l[0] === 'DUNGEON PIT') say.add(l[1]); m(l, ...a); }; for (let i = 0; i < 80; i++) { v().lockLit = i % 2 > 0; v().kickL = i % 3 > 0; v().runes = {}; v().wiz = null; if (g.mult > 4) g.mult = 1; ride('pit'); } delete g.message; ok('dungeon pit gives all its awards', say.size >= 7, [...say]);
    // tilt: a ball inside a hole still comes out and the turn ends
    for (const id of ['cave', 'castle', 'pit']) { start(); const b = g.addBall(...g.el[id].path.pts[0], 0, 0); b.ride = { ramp: g.el[id], s: 1, v: 900, ox: 0, oy: 0, back: false }; g.doTilt(); let t = 0; while (g.state === 'play' && t < 15) { step(); t += 1 / 60; } ok('tilt with a ball in ' + id + ': the turn ends, no points', g.state !== 'play' && g.score === 0, +t.toFixed(1)); }
    start(); v().wiz = { phase: 'on', at: 0, left: 45, age: 0, won: 0, got: {} }; g.addBall(338, 800, 0, 0); g.doTilt(); const n0 = g.ballNo; run(6); ok('tilt ends the golden hoard too', !v().wiz && g.ballNo === n0 + 1);
    // practice: no modes
    g.newGame(g.practice = { target: g.table.practice.targets[2], hits: 0, tries: 0 }); clear(); ride('cave'); ride('cave'); ride('cave'); ok('practice: no battle, no locks', !v().battle && v().wake === 0); g.practice = null;
    return out;
  });
  for (const r of res) T.ok(...r);
  await T.end();
})().catch((e) => { console.log('FAIL stopped', e.message.slice(0, 400)); process.exit(1); });
