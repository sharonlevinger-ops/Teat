// Headless checks. node tools/sim.js shots | play <seed> <games>
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = ['config', 'physics', 'table', 'game'].map(f => fs.readFileSync(path.join(__dirname, '../src', f + '.js'), 'utf8')).join('\n');
const { CFG, Game, Ball, World, Flipper } = vm.runInNewContext(src + ';({CFG,Game,Ball,World,Flipper})', { Math, console });
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const mode = process.argv[2];
if (mode === 'shots') {
  for (const side of ['L', 'R']) for (const v0 of [0, 150, 300]) {
    const res = {}; let line = '';
    for (let pos = .3; pos <= 1; pos += .02) {
      let got = null; const g = new Game((e, d) => { if (got) return; if (e === 'shot') got = d.id; else if (e === 'sun') got = 'sun'; else if (e === 'planet') got = 'planet'; else if (e === 'drop') got = 'luna' + d.i; else if (e === 'scoop') got = 'scoop'; else if (e === 'target') got = 'stand'; else if (e === 'rampIn') g.rin = 1; }, rng(1));
      g.start(); g.world.balls.length = 0; g.eclipseReady = false; const b = g.pool[0].reset(0, 0), f = g.world.flippers[side === 'L' ? 0 : 1], F = CFG.flipper; g.world.balls.push(b);
      const c = Math.cos(F.rest), s = Math.sin(F.rest), L = F.len * pos, r = F.r0 + (F.r1 - F.r0) * pos + b.r;
      b.x = f.x + f.dir * (c * L + s * r); b.y = f.y + s * L - c * r; b.vx = f.dir * c * v0; b.vy = s * v0; g.flip(side, true);
      for (let i = 0; i < 1500 && !got && g.world.balls.length; i++) g.world.advance(.001);
      const k = got || (g.rin ? 'rampShort' : 'miss'); res[k] = (res[k] || 0) + 1; line += { orbitL: 'O', orbitR: 'o', rampL: 'R', rampR: 'r', sun: 'S', planet: 'p', scoop: 'C', stand: 't', rampShort: '~', miss: '.' }[k] || (k[0] === 'l' ? 'L' : '?');
    }
    console.log(side, v0, line, JSON.stringify(res));
  }
} else {
  const seed0 = +process.argv[3] || 1, N = +process.argv[4] || 5, skill = +(process.argv[5] || .7), ev = {}, sc = [], times = [], stuck = {}, drains = {}, lastT = {}, hist = {};
  for (let n = 0; n < N; n++) {
    const R = rng(seed0 * 1000 + n); let bx = 0;
    const g = new Game((e, d) => { ev[e] = (ev[e] || 0) + 1; if (e === 'unstick') { const k = Math.round(d.x / 20) * 20 + ',' + Math.round(d.y / 20) * 20; stuck[k] = (stuck[k] || 0) + 1; } if (['planet','sun','sling','lane','flipHit','drop','target','eject','rampOut','kickback','spinHit','outlane'].includes(e)) g.last = e; if (e === 'drain') { lastT[g.last] = (lastT[g.last] || 0) + 1; const k = g.lx < 170 ? 'L' : g.lx > 390 ? 'R' : 'C'; drains[k] = (drains[k] || 0) + 1; } }, R);
    g.start(); let tick = 0; const wait = [0, 0], blind = [0, 0], probe = { w: new World(), b: new Ball() }; probe.w.flippers.push(new Flipper('L', 172, 1000), new Flipper('R', 388, 1000)); probe.w.seg(62, 925, 166, 987); probe.w.seg(498, 925, 394, 987);
    let t = 0, hold = [0, 0], aim = [.7, .7], cat = [0, 0];
    while (g.state !== 'GAME_OVER' && t < 600) {
      if (g.score !== g.ls) { g.ls = g.score; g.lt = t; } if (t - g.lt > 45) { console.log('NO PROGRESS', skill, n, t | 0, JSON.stringify(g.balls.map(b => [b.x, b.y, b.vx, b.vy, b.launched, b.held, b.auto].map(v => +(+v).toFixed(1)))), g.queue, g.state, g.world.flippers.map(f => f.angle.toFixed(2))); break; }
      t += 1 / 120; if (g.laneBall()) { g.chargeStart(); g.charge = R(); g.chargeT = 1; g.chargeEnd(); }
      for (const b of g.balls) if (b.y > 1040 && b.y < 1060) g.lx = b.x;
      // look-ahead player: flips when a flip right now sends the ball well up; reacts with a timing error and sometimes misses
      if (tick++ % 2 === 0) [0, 1].forEach(i => {
        const f = g.world.flippers[i];
        if (hold[i] > 0) { hold[i] -= 1 / 60; if (hold[i] <= 0) g.flip(f.side, false); return; }
        if (wait[i] > 0) { wait[i] -= 1 / 60; if (wait[i] <= 0) { g.flip(f.side, true); hold[i] = .16; } return; }
        if (blind[i] > 0) { blind[i] -= 1 / 60; return; }
        for (const b of g.balls) {
          if (b.ride || b.held > 0 || b.y < 930 || b.y > 1075 || b.vy < -50) continue;
          const lead = .035, w = probe.w, q = probe.b; q.reset(b.x, b.y); q.vx = b.vx; q.vy = b.vy; w.balls = [q]; w.acc = 0;
          w.flippers.forEach((F, k) => { F.angle = g.world.flippers[k].angle; F.pressed = g.world.flippers[k].pressed; });
          for (let k = 0; k < lead * 500; k++) w.step(.002); w.flippers[i].pressed = true; for (let k = 0; k < 35; k++) w.step(.002);
          if (q.vy < -1000 && Math.abs(q.vx) < 1500) { const want = b.speed < 350 ? R() < .12 : true; if (!want) return; if (R() < skill) wait[i] = Math.max(.001, lead + (R() + R() - 1) * (1.05 - skill) * .12); else blind[i] = .25; return; }
        }
      });
      g.update(1 / 120);
      for (const b of g.balls) if (b.vy > 0 && !b.ride) for (const Y of [300, 420, 520, 700, 880, 990]) if (b.oy < Y && b.y >= Y) { const h = hist[Y] ||= Array(28).fill(0); h[b.x / 20 | 0]++; } for (const b of g.balls) b.oy = b.y;
      for (const b of g.balls) { if (!isFinite(b.x + b.y + b.vx) || b.x < 0 || b.x > 612 || b.y < 0) throw Error('escaped ' + b.x + ',' + b.y); }
    }
    if (t >= 600) console.log('LONG', n, Math.round(g.score), g.last, JSON.stringify(g.balls.map(b => [b.x, b.y, b.vx, b.vy, b.launched, b.held, b.auto].map(v => +(+v).toFixed(1)))), g.queue, g.state, g.laneBall() ? 'lane' : '');
    sc.push(Math.round(g.score)); times.push(Math.round(t));
  }
  sc.sort((a, b) => a - b); times.sort((a, b) => a - b); const m = a => a[a.length >> 1];
  if (process.argv[6]) for (const Y in hist) console.log(Y, hist[Y].map(v => String(v).padStart(3)).join(''));
  console.log(JSON.stringify({ skill, N, scoreMin: sc[0], scoreMed: m(sc), scoreMax: sc[N - 1], timeMed: m(times), timeMax: times[N - 1], drains, lastT, stuck, ev: process.argv[6] ? ev : 0 }));
}
