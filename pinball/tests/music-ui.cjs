// Music Stage page in a real browser (Playwright): boots and plays with corrupted saved data,
// and the band sound set runs through a limiter. Only the Music Stage page is loaded.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await ctx.route('http://pinball.test/**', (r) => { const f = path.join(ROOT, new URL(r.request().url()).pathname); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' }); r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }); });
  await ctx.route(/fonts\.(googleapis|gstatic)/, (r) => r.abort());
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('http://pinball.test/music.html'); await p.waitForTimeout(600);
  const today = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; });
  const cases = {
    'daily record is a number': [[`pinball.daily.music-stage.${today}`, '5']],
    'daily record is an object': [[`pinball.daily.music-stage.${today}`, '{"a":1}']],
    'daily record has junk entries': [[`pinball.daily.music-stage.${today}`, '[null,5,{"x":1}]']],
    'high score is text': [['pinball.hs.music-stage', 'abc']],
    'high score is infinite': [['pinball.hs.music-stage', '1e999']],
    'everything corrupted at once': [[`pinball.daily.music-stage.${today}`, '7'], ['pinball.hs.music-stage', 'NaN'], ['pinball.hs.music-stage.t', 'x'], ['pinball.top.music-stage', '{"no":1}'], ['pinball.players', 'zz'], ['pinball.camera', '9'], ['pinball.mode', '{}']],
  };
  for (const [name, pairs] of Object.entries(cases)) {
    await p.evaluate((kv) => { localStorage.clear(); for (const [k, v] of kv) localStorage.setItem(k, v); }, pairs);
    errs.length = 0; await p.reload(); await p.waitForTimeout(1000);
    const menu = await p.evaluate(() => !!document.querySelector('[data-act=start]'));
    let advanced = 0, hsText = '';
    if (menu) {
      await p.evaluate(() => document.querySelector('[data-act=start]').click());
      const t0 = await p.evaluate(() => window.__pinball.game.time); await p.waitForTimeout(900);
      advanced = await p.evaluate(() => window.__pinball.game.time) - t0;
      await p.evaluate(() => document.getElementById('btn-pause').click()); await p.waitForTimeout(200);
      hsText = await p.evaluate(() => document.querySelector('#overlay .hs b')?.textContent || '');
    }
    ok(menu && advanced > 0.5 && !errs.length && !/NaN|∞|Infinity/.test(hsText), `${name}: boots, plays, high score "${hsText}" (errors: ${errs.length})`);
  }
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1000);
  await p.evaluate(() => document.querySelector('[data-act=start]').click()); await p.waitForTimeout(300);
  const lim = await p.evaluate(() => { const s = window.__pinball.sfx; s.unlock(); return s.limiter ? { th: s.limiter.threshold.value, ratio: s.limiter.ratio.value } : null; });
  ok(lim && lim.th === -10 && lim.ratio === 12, `band sound set runs through a limiter (${JSON.stringify(lim)})`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
