// screenshots: node tests/shot.cjs <outdir>
const { chromium, devices } = require('playwright'); const out = process.argv[2];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ ...devices['iPhone 13'], locale: 'he-IL' });
  const errs = []; p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + __dirname + '/../dist/time-machine.html'); await p.waitForTimeout(1200);
  await p.screenshot({ path: out + '/s1.png' });
  await p.click('#btnStart'); await p.waitForTimeout(1200); await p.screenshot({ path: out + '/s2.png' });
  console.log(errs.slice(0, 5).join('\n') || 'no errors'); await b.close();
})();
