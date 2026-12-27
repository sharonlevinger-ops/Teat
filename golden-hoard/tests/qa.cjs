// The findings of the 1.4.4 QA review: records, LAUNCH corner, changed feel values, reload, damaged save, battery, wide screens, tabs, keyboard, text size, mashing.
//   NODE_PATH=$(npm root -g) [PORT=8847] node tests/qa.cjs [shot-prefix]
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
const PORT = process.env.PORT || '8847', SHOT = process.argv[2], URL_ = `http://localhost:${PORT}/`;
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', PORT], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
  const b = await chromium.launch(), errs = []; let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); };
  const ready = async (p) => { await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(400); };
  const ctx = (o = {}) => b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', ...o });
  const open = async (o, c) => { const p = await (c || await ctx(o)).newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(URL_); await ready(p); return p; };
  const rel = async (p) => { await p.reload(); await ready(p); };
  const start = async (p) => { await p.click('#btnStart'); await p.waitForTimeout(300); };
  const hi = (p) => p.evaluate(() => [+localStorage['pb-hi-golden-hoard'] || 0, JSON.parse(localStorage['pb-top-golden-hoard'] || '[]').map((e) => e.s)]);
  const lose = (p) => p.evaluate(() => { const g = __pinball.game; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.saveArmed = false; g.ballSaveUntil = 0; g.addBall(338, 1000, 0, 900); });
  const wide = { isMobile: false, hasTouch: false, deviceScaleFactor: 1, userAgent: undefined, viewport: { width: 1440, height: 900 } };

  const records = async () => {
    let p = await open(); await start(p); await p.evaluate(() => { __pinball.game.score = 30e6; __pinball.game.ballNo = 3; }); await lose(p); await p.waitForSelector('#bonusPanel.show'); await rel(p);
    let h = await hi(p); ok('closed during the last bonus: the record is kept', h[0] >= 30e6 && h[1].length === 1, h);
    p = await open(); await start(p); await p.evaluate(() => { const g = __pinball.game; g.ballNo = 3; g.score = 30e6; g.resumedBall = 3; g.saveArmed = false; __pinball.progress.save(g.snapshot()); }); await rel(p); await rel(p);
    h = await hi(p); ok('last ball interrupted twice: the score counts, once', h[0] === 30e6 && h[1].length === 1 && !(await p.isVisible('#btnResumeSaved')), h);
    p = await open(); await start(p); await p.evaluate(() => { __pinball.game.score = 30e6; }); await p.click('#btnPause'); await p.click('#btnRestart'); await p.click('#btnRestart'); await p.waitForTimeout(200);
    h = await hi(p); ok('restart in the middle: the score counts, once', h[0] === 30e6 && h[1].length === 1 && await p.evaluate(() => __pinball.game.score === 0 && !__pinball.game.newHigh), h);
    await p.evaluate(() => { const g = __pinball.game; g.score = 50e6; g.ballNo = 3; }); await lose(p); await p.waitForSelector('#bonusPanel.show'); await p.click('#btnBonusGo'); await p.waitForSelector('#overPanel.show');
    h = await hi(p); ok('a finished game: one line, marked as a new record', h[0] >= 50e6 && h[1].length === 2 && await p.isVisible('#overBadge.show') && await p.evaluate(() => document.querySelectorAll('#topList .me').length === 1), h);
    const c = await ctx(), A = await open(0, c), B = await open(0, c), over = (q, s) => q.evaluate((s) => { const g = __pinball.game; g.newGame(); g.score = s; g.gameOver(); }, s); await over(A, 50e6); await B.waitForFunction(() => (localStorage['pb-top-golden-hoard'] || '').includes('50000000'));   /* tabs see each other's storage a moment later */ await over(B, 10e6); h = await hi(B); ok('a second tab does not lower the record', h[0] === 50e6 && h[1].length === 2, h);
    // changed feel values
    p = await open(); await p.evaluate(() => localStorage.setItem('pb-tune-golden-hoard', '{"gravity":0.7}')); await rel(p); await start(p); await p.evaluate(() => { const g = __pinball.game; g.score = 90e6; g.ballNo = 3; }); await lose(p); await p.waitForSelector('#bonusPanel.show'); await p.click('#btnBonusGo'); await p.waitForSelector('#overPanel.show');
    ok('changed feel values: no record, and the player is told', (await hi(p))[0] === 0 && (await p.textContent('#overHi')).includes('כיוונון'), await p.textContent('#overHi'));
    p = await open(); await start(p); ok('default feel values: a normal game', !(await p.evaluate(() => __pinball.game.tuned)));
    ok('values changed in the middle of a game count too', await p.evaluate(() => { __pinball.game.nudgeScale = 1; const i = document.createElement('input'); i.dataset.k = 'gravity'; document.querySelectorAll('[data-open="tunePanel"]')[0].click(); const e = document.querySelector('[data-k="gravity"]'); e.value = 0.8; e.dispatchEvent(new Event('input', { bubbles: true })); return __pinball.game.tuned; }));
  };
  const saves = async () => {
    const p = await open(); await start(p);
    const r0 = await p.evaluate(() => { const g = __pinball.game; g.vars.runes = { 0: true }; g.vars.locks = 1; g.vars.wake = 1; g.startBall(); g.balls.slice(1).forEach((x) => g.world.removeBall(x)); g.vars.runes = { 0: true, 2: true, 4: true }; g.vars.locks = 2; g.vars.wake = 2; g.vars.wiz = { phase: 'on', left: 20, got: {} }; g.el.sL1.lit = true; g.score = 9e6; __pinball.progress.save(g.snapshot()); return g.ballNo; });
    await rel(p); await p.click('#btnResumeSaved'); await p.waitForTimeout(300);
    const r = await p.evaluate(() => { const g = __pinball.game, v = g.vars; return { ball: g.ballNo, score: g.score, map: Object.keys(v.runes).length, locks: v.locks, wake: v.wake, side: g.el.sL1.lit, wiz: v.wiz }; }); ok('reload in the middle of a ball: same ball, points and progress kept, no running mode', r.ball === r0 && r.score === 9e6 && r.map === 3 && r.locks === 2 && r.wake === 2 && r.side && r.wiz === null, r);
    await p.evaluate(() => { const g = __pinball.game; g.vars.runes = { 0: true, 2: true }; g.score = 4e6; }); await lose(p); await p.waitForSelector('#bonusPanel.show'); await rel(p); await p.click('#btnResumeSaved'); await p.waitForTimeout(300);
    const r2 = await p.evaluate(() => { const g = __pinball.game; return { ball: g.ballNo, score: g.score, map: Object.keys(g.vars.runes).length }; }); ok('closed after a ball: its progress is kept', r2.ball === r0 + 1 && r2.score >= 4e6 && r2.map === 2, r2);
    const n0 = errs.length;
    for (const s of ['{"score":5,"ballNo":1,"vars":{"runes":5,"stats":null,"wiz":7,"locks":"x","shields":4,"hoard":"a"},"els":{"d1":null}}', '{"score":5,"ballNo":2,"vars":null,"els":[1],"stats":7}', '{"score":-5,"ballScore0":"a","ballNo":1,"vars":{"wiz":{"phase":"on"},"combo":[],"skill":3,"locks":99,"wake":-4,"hoard":1e99,"shields":[1]}}']) {
      await p.evaluate((s) => { localStorage['pb-save-golden-hoard'] = s.replace('{', '{"table":"golden-hoard",'); }, s); await p.evaluate(() => { __pinball.game.state = 'attract'; __pinball.progress.save = () => {}; }); await rel(p); await p.click('#btnResumeSaved'); await p.waitForTimeout(700);
      const o = await p.evaluate(() => { const g = __pinball.game; return [g.state, g.ballNo, g.score, g.balls.length]; }); ok('damaged save opens as a playable game', o[0] === 'play' && o[1] >= 1 && o[2] >= 0 && o[3] === 1 && errs.length === n0, o); }
  };
  const input = async () => {
    const p = await open(); await start(p); const c = await p.context().newCDPSession(p), T = (type, touchPoints) => c.send('Input.dispatchTouchEvent', { type, touchPoints });
    ok('LAUNCH is there when the player has to launch', await p.waitForSelector('#launchBtn.show', { timeout: 3000 }).then(() => true, () => false));
    await p.evaluate(() => { const g = __pinball.game; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.vars.multiball = true; g.saveArmed = false; g.ballSaveUntil = g.time + 15; g.addBall(338, 300, 0, 0); g.addBall(338, 1080, 0, 900); window.__lane = 0; window.__la = 0; const f = () => { if (g.ballInLane()) window.__lane++; if (window.__lane > 1 && __pinball.input.launchActive) window.__la++; requestAnimationFrame(f); }; f(); });
    await p.waitForFunction(() => window.__lane > 3); await T('touchStart', [{ x: 345, y: 615 }]); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));   // two frames, however slow the machine is
    const r = await p.evaluate(() => [__pinball.input.right, __pinball.game.flippers.find((f) => f.side === 'R').pressed]); await T('touchEnd', []); await p.waitForTimeout(700); const la = await p.evaluate(() => [window.__lane, window.__la]);
    ok('multiball ball save: the right thumb keeps its flipper', r[0] && r[1] && la[1] === 0, [r, la]);
    const q = await open(wide); await start(q); const key = (k, code, repeat = false, type = 'keydown') => q.evaluate(([k, code, repeat, type]) => { window.dispatchEvent(new KeyboardEvent(type, { key: k, code, repeat })); const i = __pinball.input; return [i.left, i.right, __pinball.game.paused, document.querySelector('.panel.show')?.id || null]; }, [k, code, repeat, type]);
    ok('Hebrew keyboard: both flippers', (await key('ז', 'KeyZ'))[0] && (await key('.', 'Slash'))[1]); await key('ז', 'KeyZ', false, 'keyup'); await key('.', 'Slash', false, 'keyup');
    for (let i = 0; i < 6; i++) await key('n', 'KeyN', i > 0); ok('holding N is one nudge', await q.evaluate(() => !__pinball.game.tilted && __pinball.game.tilt > 0));
    const a = await key('Escape', 'Escape'), a2 = await key('p', 'KeyP'); await q.waitForTimeout(200); ok('Esc pauses, P goes on', a[2] && a[3] === 'pausePanel' && a2[3] === null, [a, a2]);
  };
  const screen = async () => {
    const p = await open(); await p.evaluate(() => { window.__d = 0; const r = __pinball.renderer, o = r.draw.bind(r); r.draw = (x) => { window.__d++; o(x); }; window.__f = 0; const k = () => { window.__f++; requestAnimationFrame(k); }; k(); }); const rate = async () => { const a = await p.evaluate(() => window.__d); await p.waitForTimeout(1500); return Math.round((await p.evaluate(() => window.__d) - a) / 1.5); };
    const m = await rate(); await start(p); const f0 = await p.evaluate(() => [window.__d, window.__f]); const pl = await rate(); const f1 = await p.evaluate(() => [window.__d, window.__f]), full = (f1[0] - f0[0]) / (f1[1] - f0[1]); await p.click('#btnPause'); const pa = await rate(); ok('drawings per second: menu <= 17, pause <= 3, play: every frame', m <= 17 && pa <= 3 && full > 0.9, { menu: m, play: pl, pause: pa, playPerFrame: +full.toFixed(2) });
    await p.click('#btnResume'); const px = await p.evaluate(async () => { const g = __pinball.game, out = {}; const o = CanvasRenderingContext2D.prototype.fillText; let min = 99; CanvasRenderingContext2D.prototype.fillText = function (s, ...r) { if (this.canvas.id === 'pf') { const t = this.getTransform(); min = Math.min(min, parseFloat(this.font.match(/([\d.]+)px/)[1]) * Math.min(t.a, t.d) / __pinball.renderer.dpr); } return o.call(this, s, ...r); }; for (let i = 0; i < 3; i++) { document.querySelector('#btnCam').click(); await new Promise((r) => setTimeout(r, 350)); min = 99; await new Promise((r) => setTimeout(r, 250)); out[__pinball.renderer.mode] = +min.toFixed(1); } return out; });
    ok('texts on the table are at least 10.5 px', Object.values(px).every((v) => v >= 10.5), px);
    for (const [n, o] of [['desk', wide], ['ipadL', { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1 }], ['phone', {}]]) { const q = await open(o); await start(q); await q.waitForTimeout(900);
      for (const mode of ['3d', 'dynamic', 'full']) { const l = await q.evaluate(() => { const h = document.querySelector('#hud').getBoundingClientRect(), r = __pinball.renderer; return { mode: r.mode, hud: Math.round(h.height), hudW: Math.round(h.width), H: innerHeight, W: innerWidth, tableW: Math.round(r.vw), stageH: Math.round(document.querySelector('#pf').getBoundingClientRect().height) }; });
        ok(n + ' ' + l.mode + ': the display leaves the table its room', l.hud <= l.H * 0.21 && (n !== 'phone' || l.hudW === l.W), l); if (SHOT) await q.screenshot({ path: SHOT + n + '-' + l.mode + '.png' }); await q.click('#btnCam'); await q.waitForTimeout(900); } }
  };
  const mash = async () => { const p = await open(); const r = await p.evaluate(() => { const g = __pinball.game, inp = __pinball.input; g.paused = true; g.sfx.enabled = false; const bend = (hz) => { g.newGame(); g.balls.slice().forEach((x) => g.world.removeBall(x)); const step = () => { g.paused = false; g.update(1 / 60); g.paused = true; }; for (let i = 0; i < 90; i++) { inp.left = hz ? (i % Math.round(60 / hz)) < 60 / hz / 2 : false; step(); } g.balls.slice().forEach((x) => g.world.removeBall(x)); const r = g.builder.ramps.find((q) => q.id === 'tower'), [cx, cy] = r.path.pts[0], b = g.addBall(cx - r.dir[0] * 150 + 14, cy - r.dir[1] * 150, r.dir[0] * 1500, r.dir[1] * 1500), a0 = Math.atan2(b.vy, b.vx); step(); inp.reset(); return Math.abs(Math.atan2(b.vy, b.vx) - a0); }; return { calm: bend(0), normal: bend(2.5), mash: bend(5) }; });
    ok('aim help: for normal play, not for blind mashing', r.normal > 0.03 && r.normal === r.calm && r.mash < r.normal * 0.2, r); };
  const parts = [records, saves, input, screen, mash]; await Promise.all(parts.map((f) => f().catch((e) => ok(f.name + ' stopped', false, e.message.slice(0, 300)))));
  ok('no page errors', !errs.length, errs); await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
})();
