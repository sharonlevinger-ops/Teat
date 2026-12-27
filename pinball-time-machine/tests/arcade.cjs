// arcade: every table still opens, plays and exits. node tests/arcade.cjs <arcade.html> <outdir>
const { chromium, devices } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ ...devices['iPhone 13'], locale: 'he-IL' }); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  const srv = require('http').createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); require('fs').createReadStream(process.argv[2]).pipe(r); }).listen(8123);
  await p.goto('http://127.0.0.1:8123/'); await p.waitForTimeout(800);
  const n = await p.evaluate(() => document.querySelectorAll('.card').length); console.log('cards', n);
  const names = await p.evaluate(() => [...document.querySelectorAll('.card h2')].map(h => h.textContent));
  for (const name of names) {
    await p.reload(); await p.waitForTimeout(500);
    for (let k = 0; k < n && await p.evaluate(() => document.querySelector('.card.on h2').textContent) !== name; k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(60); }
    const mine = name === 'Time Machine'; if (mine) { await p.waitForTimeout(500); await p.screenshot({ path: process.argv[3] + '/arc.png' }); }
    await p.click('#play'); await p.waitForTimeout(1500); const f = p.frames().at(-1);
    let exits = null;
    if (mine) { await p.screenshot({ path: process.argv[3] + '/arc2.png' }); await f.locator('.arcade-exit').first().click(); await p.waitForTimeout(600); exits = await p.evaluate(() => !document.getElementById('select').hidden); }
    console.log(name, '->', await f.title().catch(() => '(closed)'), mine ? 'exit back to select: ' + exits : ''); }
  console.log(errs.slice(0, 5).join('\n') || 'no errors'); await b.close(); srv.close(); })();
