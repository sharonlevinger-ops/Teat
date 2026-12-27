// Game feel: every row of the feel table plays, its switches work, reduced effects calm it, and each sound's loudness is measured (offline render).
//   NODE_PATH=$(npm root -g) node tests/feel.cjs
const L = require('./lib.cjs');
(async () => {
  const T = await L.start(), p = await T.open(); await p.evaluate(L.kit);
  const r = await p.evaluate(async () => {
    const { FX, MASTER, fx } = await import('/tables/golden-hoard-feel.js'), { g, step, clear } = K, log = [];
    for (const k of ['shake', 'flash', 'hitStop', 'lightshow', 'haptic', 'sparks']) { const o = g[k].bind(g); g[k] = (...a) => { log.push([k, ...a]); o(...a); }; }
    const op = g.sfx.play.bind(g.sfx), names = new Set(); g.sfx.play = (n, k, v) => { log.push(['sound', n, k, v]); names.add(n); op(n, k, v); };
    const play = (n) => { g.newGame(); clear(); log.length = 0; fx(g, n, { x: 300, y: 500 }); const now = log.slice(); for (let i = 0; i < 200; i++) step(); return now; }, dead = [], calmBad = [], offBad = [], kinds = (l) => new Set(l.map((q) => q[0]));
    for (const n of Object.keys(FX)) {
      if (!play(n).length) dead.push(n);
      FX[n].on = false; if (play(n).length) offBad.push(n); FX[n].on = true;
      g.reduceFx = true; if (kinds(play(n)).has('hitStop')) calmBad.push(n); if (g.shakeAmt > 0.3) calmBad.push(n + ' shake'); g.reduceFx = false;
    }
    const dial = {}; for (const [m, k] of [['sound', 'sound'], ['shake', 'shake'], ['flash', 'flash'], ['stop', 'hitStop'], ['haptic', 'haptic'], ['show', 'lightshow']]) { const o = MASTER[m]; MASTER[m] = 0; dial[m] = !kinds(play('slay')).has(k); MASTER[m] = o; }
    g.newGame(); clear(); log.length = 0; for (let i = 0; i < 60; i++) { fx(g, 'jackpot'); step(); } const flashes = log.filter((q) => q[0] === 'flash').length;
    // loudness: every sound through the real mixer
    const { Sfx } = await import('/engine/audio.js'), AC = window.AudioContext, out = {};
    const render = async (f, secs = 2.5) => { let c; window.AudioContext = function () { return (c = new OfflineAudioContext(1, 44100 * secs, 44100)); }; const s = new Sfx(); s._ok = () => true; s.unlock(); s.musicBus.gain.value = 0.42; f(s, c); window.AudioContext = AC; const d = (await c.startRendering()).getChannelData(0); let pk = 0, best = 0; for (const x of d) pk = Math.max(pk, Math.abs(x)); for (let i = 0; i + 8820 < d.length; i += 4410) { let e = 0; for (let j = 0; j < 8820; j++) e += d[i + j] ** 2; best = Math.max(best, e / 8820); } return [+pk.toFixed(2), +(10 * Math.log10(best + 1e-9)).toFixed(1)]; };
    for (const n of [...names, 'bumper', 'sling', 'flip', 'wall', 'drain']) { const vs = Object.values(FX).flatMap((f) => f.sound || []).filter((q) => q[0] === n).map((q) => q[1]); out[n] = await render((s) => s.play(n, 1, vs.length ? Math.max(...vs) : 1)); }
    for (const lv of [1, 2]) out['music ' + lv] = await render((s, c) => { const d = lv > 1 ? 0.165 : 0.215; s.music.level = lv; for (let i = 0, t = 0.05; t < 9; i++, t += d) s.music.play(i, t, d); }, 10);
    return { dead, offBad, calmBad, dial, flashes, out };
  });
  T.ok('every moment plays', !r.dead.length, r.dead); T.ok('a moment switched off is silent', !r.offBad.length, r.offBad); T.ok('reduced effects: no freeze, no shake', !r.calmBad.length, r.calmBad);
  T.ok('each master dial at 0 removes its effect', Object.values(r.dial).every(Boolean), r.dial); T.ok('60 jackpots in one second: at most 3 full-screen flashes', r.flashes <= 3, r.flashes);
  T.ok('no sound clips', Object.values(r.out).every((q) => q[0] < 1), ''); console.log('LOUDNESS [peak, dB]', Object.entries(r.out).sort((a, b) => b[1][1] - a[1][1]).map(([k, q]) => k + ' ' + q.join('/')).join('  '));
  await T.end();
})().catch((e) => { console.log('FAIL stopped', e.message.slice(0, 400)); process.exit(1); });
