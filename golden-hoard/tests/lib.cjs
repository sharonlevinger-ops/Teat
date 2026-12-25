// Shared by the tests: a local server on a free port, a page with the game, and a kit that steps the game by hand.
const { chromium, devices } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' };
exports.devices = devices;
exports.start = async () => {
  const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
    fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); }); });
  await new Promise((r) => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`, b = await chromium.launch(), errs = []; let bad = 0;
  const T = { url, b, errs, ok: (n, c, x = '') => { if (!c) bad++; console.log(c ? 'PASS' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); },
    ctx: (o = {}) => b.newContext({ ...devices['iPhone 14'], serviceWorkers: 'block', ...o }),
    open: async (o, c, u) => { const p = await (c || await T.ctx(o)).newPage(); p.on('pageerror', (e) => errs.push(e.message)); await p.goto(u || url); await p.waitForFunction(() => window.__pinball); await p.waitForTimeout(400); return p; },
    // SUB='[["old","new"]]' in the environment tries other code in the table file
    sub: async (p) => { const SUB = JSON.parse(process.env.SUB || '[]'); if (SUB.length) await p.route('**/tables/golden-hoard.js*', async (rt) => { const rs = await rt.fetch(); let t = await rs.text(); for (const [a, c] of SUB) { if (!t.includes(a)) throw new Error('SUB not found: ' + a); t = t.split(a).join(c); } await rt.fulfill({ response: rs, body: t }); }); },
    end: async () => { T.ok('no page errors', !errs.length, errs.slice(0, 5).join(' | ')); await b.close(); srv.close(); process.exit(bad ? 1 : 0); } };
  return T;
};
// manual stepping: the page's own loop is held still (paused) and the test drives update() itself
exports.kit = () => { const g = __pinball.game, inp = __pinball.input; g.sfx.enabled = false; g.sfx.musicOn = false; g.onBallSummary = null; g.onGameOver = null; g.paused = true;
  window.K = { g, inp, step: (dt = 1 / 60) => { g.paused = false; g.update(dt); g.paused = true; }, clear: () => { g.state = 'play'; g.tilted = false; g.timers = []; g.pending = 0; g.balls.slice().forEach((x) => g.world.removeBall(x)); } }; };
