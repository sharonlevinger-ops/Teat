// The player's path through the screens: first play hints, pause / countdown / restart, bonus, game over, record, saved game, touch sizes.
//   NODE_PATH=$(npm root -g) [PORT=8841] node tests/ui.cjs [device] [screenshot-prefix] [url]
const { chromium, devices } = require('playwright'); const { spawn } = require('child_process'); const path = require('path');
(async () => {
  const port = process.env.PORT || '8841', dev = process.argv[2] || 'iPhone 14', pre = process.argv[3], url = process.argv[4] || `http://localhost:${port}/`;
  const srv = spawn('python3', ['-m', 'http.server', port], { cwd: path.join(__dirname, '..'), stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
  const b = await chromium.launch(), p = await (await b.newContext({ ...devices[dev], serviceWorkers: 'block' })).newPage(), errs = [];
  let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, x); };
  p.on('pageerror', (e) => errs.push(e.message));
  const G = (f, a) => p.evaluate(f, a), wait = (f, ms = 9000) => p.waitForFunction(f, null, { timeout: ms }).then(() => true, () => false);
  const shot = (n) => pre && p.screenshot({ path: pre + '-' + n + '.png' }), nap = (ms) => p.waitForTimeout(ms);
  // every visible control is at least 44x44 (the HUD buttons through their enlarged hit area) and inside the screen or a scrolling panel
  const sizes = async (n) => ok(n + ': controls are 44px or more', ...await G(() => { const l = [...document.querySelectorAll('.panel.show button, .panel.show summary, .panel.show label.btn')].filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [e.id || e.textContent.trim(), Math.round(r.width), Math.round(r.height)]; }).filter((r) => r[1] < 44 || r[2] < 44); return [!l.length, JSON.stringify(l)]; }));
  const inView = (id) => G((q) => { const r = document.querySelector(q).getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.top >= 0 && r.bottom <= innerHeight && !!e?.closest(q); }, id);
  const coach = () => G(() => document.querySelector('#coach').dataset.show || '');
  const drain = (last) => G((l) => { const g = __pinball.game; if (l) g.ballNo = 3; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.saveArmed = false; g.ballSaveUntil = 0; g.addBall(332, 1000, 0, 900); }, last);
  const mid = () => G(() => { const g = __pinball.game; g.balls.slice().forEach((x) => g.world.removeBall(x)); g.ballSaveUntil = g.time + 60; g.addBall(332, 700, 0, -200); });

  await p.goto(url); await p.waitForFunction(() => window.__pinball); await nap(700);
  ok('start button in view', await inView('#btnStart')); await sizes('start'); await shot('1start');
  for (const id of ['btnPause', 'btnCam']) ok(id + ' answers 7px outside its edge', await G((i) => { const o = document.querySelector('#overlay'); o.style.display = 'none'; const r = document.getElementById(i).getBoundingClientRect(); const h = [[r.left - 5, r.top + 9], [r.right + 5, r.top + 9], [r.left + 9, r.bottom + 5]].every(([x, y]) => document.elementFromPoint(x, y)?.closest('#' + i)); o.style.display = ''; return h; }, id));
  await p.click('#btnStart'); await nap(700);
  ok('first game: launch hint', await coach() === 'go'); await shot('2launch');
  await mid(); await nap(300); ok('ball in play: no hints on the table, remembered', await coach() === '' && await G(() => localStorage.getItem('pb-coach')) === '1' && !(await p.textContent('#stage')).includes('פליפר')); await shot('3play');
  // first hits on every kind of element: no explanation line; a finished mission still shows its line
  await G(() => { const g = __pinball.game; for (const k of ['potL', 'skullL', 'laneL', 'slingL', 'chest']) if (g.el[k]) g.onTouch?.(Object.assign(Object.create(g.el[k]), { id: k })); }); await nap(150);
  ok('first hits: no explanation line', await G(() => !document.querySelector('#explain').classList.contains('show') && !__pinball.game.onTouch));
  await G(() => __pinball.progress.onMission({ text: 'בדיקה' })); await nap(150); ok('finished mission: its line still shows', await G(() => document.querySelector('#explain').classList.contains('show')));
  await mid(); await G(() => { __pinball.game.score = 4200000; }); await p.click('#btnPause'); await sizes('pause'); await shot('4pause');
  await p.click('#btnRestart'); ok('restart asks first', await G(() => __pinball.game.score >= 4200000 && document.querySelector('#btnRestart').classList.contains('confirm'))); await shot('5confirm');
  await nap(3700); ok('the question goes away by itself', !await G(() => document.querySelector('#btnRestart').classList.contains('confirm')));
  await p.click('#btnResume'); await nap(200); const c1 = await G(() => [__pinball.game.paused, document.querySelector('#resumeCount').textContent, __pinball.game.balls[0].y]); await shot('6count');
  await nap(300); ok('countdown: 3, the ball stands still', c1[0] && c1[1] === '3' && c1[2] === await G(() => __pinball.game.balls[0].y));
  await p.click('#btnPause'); ok('pause during the countdown opens the menu', await p.isVisible('#pausePanel')); await nap(1500); ok('and the game stays paused', await G(() => __pinball.game.paused));
  await p.click('#btnResume'); ok('then the game runs', await wait(() => !__pinball.game.paused, 3000));
  await mid(); await G(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); });
  ok('hidden tab: pause menu', await p.isVisible('#pausePanel') && await G(() => __pinball.game.paused));
  await p.click('#pausePanel [data-open=settingsPanel]'); await nap(250); ok('settings: back in view without scrolling', await inView('#settingsPanel .back')); await sizes('settings'); await shot('7settings');
  await p.click('#tgFx'); ok('reduced effects also calm the menus', await G(() => document.body.classList.contains('calm') && localStorage.getItem('pb-reducefx') === '1')); await p.click('#tgFx');
  await p.click('#btnExplainReset'); await p.click('#settingsPanel .back'); await p.click('#btnRestart'); await p.click('#btnRestart'); await nap(500);
  ok('second tap restarts', await G(() => __pinball.game.score === 0 && __pinball.game.ballNo === 1)); ok('"show hints again" brings the launch hint back', await coach() === 'go');
  await p.click('#btnPause'); await p.click('#btnResume'); await nap(100); ok('ball waiting for launch: no countdown', !await G(() => __pinball.game.paused));

  await mid(); await G(() => { __pinball.game.score = 1500000; __pinball.game.vars.map = { pots: 1, coins: 1 }; __pinball.game.vars.locks = 2; });
  // recorded in the page itself: how long the panel ignores taps after it opens
  await G(() => { const q = document.querySelector('#bonusPanel'); window.__arm = []; new MutationObserver(() => { const on = q.classList.contains('show') && getComputedStyle(q).pointerEvents === 'none'; if (on !== (window.__arm.length % 2 === 1)) window.__arm.push(performance.now()); }).observe(q, { attributes: true, attributeFilter: ['class'] }); });
  await drain(); await p.waitForSelector('#bonusPanel.show', { timeout: 9000 }); await nap(1600); { const a = await G(() => window.__arm); ok('bonus: taps ignored for a moment, then accepted', a.length === 2 && a[1] - a[0] > 400 && a[1] - a[0] < 1200, a.length === 2 ? Math.round(a[1] - a[0]) + ' ms' : JSON.stringify(a)); } await sizes('bonus'); await shot('8bonus');
  await wait(() => __pinball.game.ballNo === 2 && __pinball.game.state === 'play');
  await p.reload(); await p.waitForFunction(() => window.__pinball); await nap(700);
  ok('saved game: continue is primary, new game secondary', await G(() => !document.querySelector('#btnResumeSaved').classList.contains('hidden') && document.querySelector('#btnStart').classList.contains('second'))); await shot('9saved');
  const over = async (sc) => { await G((s) => { const g = __pinball.game; g.score = s; g.vars.locks = 2; g.vars.map = { pots: 1, coins: 1, a: 1 }; g.vars.hold = 400000; }, sc); await drain(true); await p.waitForSelector('#overPanel.show', { timeout: 15000 }); await nap(700); };
  await p.click('#btnResumeSaved'); await nap(400); await over(5000000);
  ok('record: said in Hebrew, next to the best before it (the restarted game)', await G(() => document.querySelector('#overBadge').textContent.includes('שיא חדש') && document.querySelector('#overHi').textContent.includes('4,200,000') && JSON.parse(localStorage['pb-top-treasure-island']).length === 2), await G(() => document.querySelector('#overHi').textContent + ' | ' + localStorage['pb-top-treasure-island']));
  ok('play again in view under the score', await inView('#btnAgain')); await sizes('over'); await shot('10over');
  await p.click('#btnAgain'); await nap(500); ok('one tap: a new game runs', await G(() => __pinball.game.state === 'play' && __pinball.game.ballNo === 1));
  ok('hints are not shown again', await G(() => localStorage.getItem('pb-coach')) === '1' ? await coach() === '' : true);
  await over(9000000); ok('second record shows the one that was beaten', /השיא הקודם: 5,\d{3},\d{3}/.test(await p.textContent('#overHi')), await p.textContent('#overHi')); await shot('11over2');
  await p.click('#btnAgain'); await nap(400); await over(1000); ok('no record: personal best', (await p.textContent('#overHi')).includes('שיא אישי: 9,') && !await p.isVisible('#overBadge')); ok('play again in view', await inView('#btnAgain'));
  ok('no page errors', !errs.length, errs.join(' | '));
  await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log('FAIL test stopped:', e.message.slice(0, 300)); process.exit(1); });
