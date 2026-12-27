const { chromium, devices } = require('playwright');
exports.open = async (o = {}) => {
  const b = await chromium.launch(); const p = await b.newPage({ ...devices['iPhone 13'], ...o });
  const errs = []; p.on('pageerror', e => errs.push(e.stack)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + __dirname + '/../dist/time-machine.html'); await p.waitForTimeout(900);
  // take the clock away from the page: tests step the game themselves
  await p.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await p.waitForTimeout(60);
  return { b, p, errs };
};
