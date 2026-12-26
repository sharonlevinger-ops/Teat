// Screenshots: node tools/shot.cjs <outDir> [page]
const { chromium } = require('playwright'), path = require('path'); const out = process.argv[2], page = process.argv[3] || path.join(__dirname, '../index.html');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  p.on('console', m => m.type() === 'error' && console.log('console:', m.text())); p.on('pageerror', e => console.log('ERR', e.message, e.stack?.slice(0, 400)));
  await p.goto('file://' + page + '#debug'); await p.waitForFunction('window.__pb', null, { timeout: 50000 }); const snap = async n => { await p.screenshot({ path: `${out}/${n}.png`, timeout: 60000 }); console.log(n); };
  await p.waitForTimeout(1500); await snap('menu'); await p.evaluate(() => __pb.play()); await p.waitForTimeout(1500); await snap('play');
  await p.evaluate(() => { const g = __pb.g, b = g.balls[0]; b.launched = false; b.x = 250; b.y = 620; b.vx = 500; b.vy = -1500; document.getElementById('hint').classList.remove('show'); g.done = [0, 2]; g.phase = 1; g.luna = [1, 0, 1, 0]; g.lanes = [1, 0, 1]; g.mult = 3; g.missionOn = true; }); await p.waitForTimeout(400); await snap('mid');
  await p.evaluate(() => { const g = __pb.g; g.eclipseReady = true; g.sunHit({ x: 280, y: 350, nx: 0, ny: 1, imp: 500 }); g.balls[0].x = 200; g.balls[0].y = 700; g.balls[0].vy = -900; }); await p.waitForTimeout(3000); await p.evaluate(() => { __pb.view.moonP = 1; __pb.view.dark = 1; const b = __pb.g.balls[0]; if (b) { b.x = 125; b.y = 484; b.vx = 0; b.vy = -1700; } }); await p.waitForTimeout(900); await snap('eclipse'); console.log(await p.evaluate(() => JSON.stringify(__pb.view.r.info.render)));
  await p.evaluate(() => { __pb.g.mission = null; __pb.g.multi = null; __pb.over(); }); await p.waitForTimeout(700); await snap('over'); await p.click('#home'); await p.click('#toRules'); await p.waitForTimeout(500); await snap('rules');
  await b.close();
})();
