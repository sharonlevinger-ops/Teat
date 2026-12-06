// Browser QA for the real page (HUD, overlays, touch, camera, storage, daily challenges).
// Serves the project from disk into headless Chromium (no web server, Google Fonts blocked).
// Run: node tests/ui.cjs        (exit code 1 if anything fails)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
let fails = 0, passes = 0;
const ok = (c, m) => { c ? passes++ : fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const wait = (p, ms) => p.waitForTimeout(ms);

async function open(browser, { width = 390, height = 844, init, url = 'index.html' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await ctx.route('http://pinball.test/**', (r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(r.request().url()).pathname));
    if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' });
  });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) page.errors.push(m.text()); });
  await page.goto('http://pinball.test/' + url);
  await page.waitForFunction(() => window.__pinball && !document.getElementById('overlay').classList.contains('hidden'));
  return { ctx, page };
}
// synthetic multi-touch on an element (Chromium supports the Touch constructor)
const touch = (page, sel, type, pts) => page.evaluate(([sel, type, pts]) => {
  const el = document.querySelector(sel);
  const mk = (p) => new Touch({ identifier: p.id, target: el, clientX: p.x, clientY: p.y });
  const all = pts.map(mk);
  el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : all, changedTouches: all, targetTouches: all }));
}, [sel, type, pts]);
const tap = (page, sel) => page.evaluate((sel) => { const el = document.querySelector(sel); el.click(); }, sel);
const state = (page) => page.evaluate(() => {
  const { game } = window.__pinball;
  return { st: game.state, paused: game.paused, score: game.score, ball: game.ballNumber, cur: game.current, mult: game.multiplier,
    L: game.flippers.left.pressed, R: game.flippers.right.pressed, held: game.plungerHeld, charge: game.plungerCharge,
    modes: game.balls.map((b) => b.mode), overlay: !document.getElementById('overlay').classList.contains('hidden') };
});
const startGame = async (page, players = 1) => {
  if (players > 1) await tap(page, `[data-act=p${players}]`);
  await wait(page, 450); await tap(page, '[data-act=start]'); await wait(page, 300);
};
const launch = async (page, ms = 700) => {
  await touch(page, '#btn-launch', 'touchstart', [{ id: 9, x: 370, y: 800 }]); await wait(page, ms);
  await touch(page, '#btn-launch', 'touchend', [{ id: 9, x: 370, y: 800 }]); await wait(page, 300);
};
const rectsOverlap = (page) => page.evaluate(() => {
  const r = (id) => document.getElementById(id).getBoundingClientRect();
  const q = r('quest'), hit = (a, b) => !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top);
  return { overlap: hit(q, r('btn-pause')) || hit(q, r('btn-camera')), inside: q.left >= 0 && q.right <= innerWidth, h: q.height };
});

(async () => {
  const browser = await chromium.launch();

  // ---------- 1. boot, HUD, touch flippers, launch button, nudge ----------
  {
    const { ctx, page } = await open(browser);
    ok(!page.errors.length, 'boots without console errors ' + (page.errors[0] || ''));
    ok(await page.$$eval('button', (bs) => bs.every((b) => b.type === 'button')), 'every button is type=button');
    await startGame(page);
    let s = await state(page);
    ok(s.st === 'playing' && !s.overlay && s.modes[0] === 'plunger', 'PLAY starts a game with a ball on the plunger');
    await touch(page, '#btn-launch', 'touchstart', [{ id: 9, x: 370, y: 800 }]); await wait(page, 450);
    s = await state(page); ok(s.held && s.charge > 0.2, `holding LAUNCH charges the plunger (${s.charge.toFixed(2)})`);
    await touch(page, '#btn-launch', 'touchend', [{ id: 9, x: 370, y: 800 }]); await wait(page, 250);
    s = await state(page); ok(!s.held && s.modes[0] !== 'plunger', 'releasing LAUNCH fires the ball');
    await touch(page, '#stage', 'touchstart', [{ id: 1, x: 60, y: 600 }]); await wait(page, 60);
    s = await state(page); ok(s.L && !s.R, 'touch on the left half raises only the left flipper');
    await touch(page, '#stage', 'touchstart', [{ id: 2, x: 330, y: 600 }]); await wait(page, 60);
    s = await state(page); ok(s.L && s.R, 'second finger on the right half: both flippers up');
    await touch(page, '#stage', 'touchend', [{ id: 1, x: 60, y: 600 }]); await wait(page, 60);
    s = await state(page); ok(!s.L && s.R, 'lifting one finger drops only its flipper');
    await touch(page, '#stage', 'touchend', [{ id: 2, x: 330, y: 600 }]); await wait(page, 60);
    s = await state(page); ok(!s.L && !s.R, 'all fingers up: both flippers down');
    const nudges = await page.evaluate(() => new Promise((res) => {
      let n = 0; const off = window.__pinball.game.on((t) => { if (t === 'nudge') n++; }); setTimeout(() => { off(); res(n); }, 400);
      const el = document.getElementById('stage');
      const T = (y) => [new Touch({ identifier: 5, target: el, clientX: 100, clientY: y })];
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: T(600), changedTouches: T(600) }));
      el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: T(530), changedTouches: T(530) }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: T(530) }));
    }));
    ok(nudges === 1, 'quick upward swipe nudges once');
    const flick = await page.evaluate(() => new Promise((res) => {
      let n = 0; const off = window.__pinball.game.on((t) => { if (t === 'nudge') n++; }); setTimeout(() => { off(); res(n); }, 300);
      const el = document.getElementById('stage');
      const T = (x, y) => [new Touch({ identifier: 6, target: el, clientX: x, clientY: y })];
      // a hard thumb flick on a flip: 50 px up and sideways, not a nudge
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: T(100, 600), changedTouches: T(100, 600) }));
      el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: T(150, 550), changedTouches: T(150, 550) }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], changedTouches: T(150, 550) }));
    }));
    ok(flick === 0, 'a short sideways thumb flick does not nudge');
    await page.evaluate(() => window.__pinball.game.award(12345));
    await wait(page, 100);
    const hud = await page.evaluate(() => ({ score: document.getElementById('hud-score').textContent, game: window.__pinball.game.score.toLocaleString('en-US'), ball: document.getElementById('hud-ball').textContent }));
    ok(hud.score === hud.game && hud.ball === '1/3', `HUD score/ball follow the game (${hud.score}, ${hud.ball})`);
    await page.evaluate(() => window.__pinball.game.addMultiplier(2)); await wait(page, 100);
    ok((await page.textContent('#hud-mult')) === '3X', 'HUD multiplier follows the game');

    // ---------- 2. pause: freezes, releases held input, overlay blocks the table ----------
    await touch(page, '#stage', 'touchstart', [{ id: 3, x: 60, y: 600 }]); await wait(page, 50);
    await tap(page, '#btn-pause'); await wait(page, 150);
    s = await state(page); ok(s.paused && s.overlay && !s.L, 'pause opens the menu and drops a held flipper');
    ok(await page.evaluate(() => window.__pinball.sfx.musicPaused === true), 'pause menu pauses the music');
    const p0 = await page.evaluate(() => window.__pinball.game.balls.map((b) => [b.x, b.y]).join());
    await touch(page, '#stage', 'touchend', [{ id: 3, x: 60, y: 600 }]);
    await touch(page, '#stage', 'touchstart', [{ id: 4, x: 60, y: 600 }]); await wait(page, 400);
    s = await state(page);
    ok(!s.L && p0 === (await page.evaluate(() => window.__pinball.game.balls.map((b) => [b.x, b.y]).join())), 'while paused: table touches ignored, simulation frozen');
    await touch(page, '#stage', 'touchend', [{ id: 4, x: 60, y: 600 }]);
    await tap(page, '[data-act=resume]'); await wait(page, 200);
    s = await state(page); ok(!s.paused && !s.overlay && !s.L && !s.R, 'resume returns to play with nothing stuck pressed');
    ok(await page.evaluate(() => window.__pinball.sfx.musicPaused === false), 'resume brings the music back');

    // ---------- 3. visibility + orientation auto-pause ----------
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await wait(page, 100); s = await state(page); ok(s.paused && s.overlay, 'switching away (visibility hidden) pauses');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
    await tap(page, '[data-act=resume]'); await wait(page, 150);
    await page.setViewportSize({ width: 844, height: 390 }); await wait(page, 300);
    s = await state(page);
    const rot = await page.evaluate(() => getComputedStyle(document.getElementById('rotate')).display);
    ok(s.paused && rot !== 'none', 'turning to landscape pauses and shows the rotate notice');
    await page.setViewportSize({ width: 390, height: 844 }); await wait(page, 300);
    await tap(page, '[data-act=resume]'); await wait(page, 150);
    ok(!(await state(page)).paused, 'back to portrait: resume works');

    // ---------- 4. bonus panel never outlives a restart; restart mid-drain ----------
    await page.evaluate(() => {
      const g = window.__pinball.game; g.rules.ball = { ramps: 6, loops: 2, castles: 2, bumpers: 40, jackpots: 1, damage: 10 };
      g.ballSave = 0; for (const b of g.balls) Object.assign(b, { mode: 'free', ramp: null, hold: null, x: 342, y: 1500, vx: 0, vy: 0 });
    });
    await wait(page, 500);
    ok(await page.evaluate(() => document.getElementById('bonus').classList.contains('show')), 'end-of-ball bonus panel shows on drain');
    await tap(page, '#btn-pause'); await wait(page, 100); await tap(page, '[data-act=restart]'); await wait(page, 2500);
    const b = await page.evaluate(() => ({ show: document.getElementById('bonus').classList.contains('show'), rowsIn: document.querySelectorAll('#bonus .row.in').length }));
    s = await state(page);
    ok(!b.show && s.ball === 1 && s.score === 0 && s.modes.length === 1 && s.modes[0] === 'plunger', 'restart mid-drain: clean ball 1, bonus panel gone');
    ok(b.rowsIn === 0 || !b.show, 'bonus rows stop animating after restart (no orphan timers)');
    ok(!page.errors.length, 'no runtime errors during play/pause/restart ' + (page.errors[0] || ''));
    await ctx.close();
  }

  // ---------- 5. camera modes, button anchoring, quest banner vs buttons ----------
  for (const width of [320, 375, 430]) {
    const { ctx, page } = await open(browser, { width, height: Math.round(width * 2.16) });
    await startGame(page);
    const texts = await page.evaluate(() => {
      const { game } = window.__pinball, s = game.rules, out = [];
      for (const set of [{ stage: 'gates', extraLit: true }, { stage: 'siege', locks: 1, extraLit: true }, { mb: true, jackpot: 9999999 },
        { mb: false, stage: 'dragon', dragonHP: 120, dragonMax: 450, extraLit: true }, { stage: 'victory', extraLit: true }, { stage: 'wizard', wizardUntil: game.time + 30 }]) out.push(set);
      return out;
    });
    for (const mode of ['flat', 'tilt', 'follow']) {
      await page.evaluate((m) => { const { renderer } = window.__pinball; localStorage.setItem('pinball.camera', m); }, mode);
      // cycle the real button until the mode matches
      for (let i = 0; i < 3 && (await page.evaluate(() => window.__pinball.renderer.mode)) !== mode; i++) { await tap(page, '#btn-camera'); await wait(page, 450); }
      const anchored = await page.evaluate(() => {
        const { renderer, game } = window.__pinball, A = game.table.theme.skin.anchors, out = {};
        for (const k of ['pause', 'camera']) {
          const el = document.getElementById('btn-' + k), r = el.getBoundingClientRect(), [sx, sy] = renderer.toScreen(A[k][0], A[k][1]);
          // layout box (offset*), not the bounding rect: the tilt camera 3D-transforms the table and its buttons together
          out[k] = el.classList.contains('anchored') ? Math.hypot(el.offsetLeft + el.offsetWidth / 2 - sx, el.offsetTop + el.offsetHeight / 2 - sy) : -1;
        }
        return out;
      });
      if (mode === 'follow') ok(anchored.pause === -1 && anchored.camera === -1, `${width}px follow: buttons move to the corners`);
      else ok(anchored.pause >= 0 && anchored.pause < 2 && anchored.camera < 2, `${width}px ${mode}: buttons sit on the painted ones (off by ${anchored.pause.toFixed(1)} / ${anchored.camera.toFixed(1)} px)`);
      let worst = null;
      for (const set of texts) {
        await page.evaluate((set) => Object.assign(window.__pinball.game.rules, set), set); await wait(page, 80);
        const r = await rectsOverlap(page); if (r.overlap || !r.inside) worst = { set, r };
      }
      ok(!worst, `${width}px ${mode}: quest banner never covers the buttons or leaves the screen` + (worst ? ' ' + JSON.stringify(worst) : ''));
    }
    ok(!page.errors.length, `${width}px: no errors while switching cameras`);
    await ctx.close();
  }

  // ---------- 6. toggles stay in sync across reloads ----------
  {
    const { ctx, page } = await open(browser);
    await startGame(page); await tap(page, '#btn-pause'); await wait(page, 150);
    await tap(page, '[data-act=sound]'); await wait(page, 450); await tap(page, '[data-act=voice]'); await wait(page, 100);
    const a = await page.evaluate(() => ({ labels: [...document.querySelectorAll('.toggles .btn')].map((b) => b.textContent + (b.classList.contains('off') ? '/off' : '') + (b.classList.contains('muted') ? '/muted' : '')),
      sfx: window.__pinball.sfx.enabled, music: window.__pinball.sfx.musicEnabled, ls: [localStorage.getItem('pinball.sound'), localStorage.getItem('pinball.voice')] }));
    ok(a.sfx === false && a.ls[0] === 'off' && a.ls[1] === 'off' && a.labels[0] === 'SOUND: OFF/off' && a.labels[1] === 'MUSIC: ON/muted' && a.labels[2] === 'VOICE: OFF/off/muted',
      'sound/voice toggles update state, storage and labels ' + JSON.stringify(a.labels));
    await page.reload(); await page.waitForFunction(() => window.__pinball);
    await startGame(page); await tap(page, '#btn-pause'); await wait(page, 150);
    const b = await page.evaluate(() => ({ sfx: window.__pinball.sfx.enabled, labels: [...document.querySelectorAll('.toggles .btn')].map((b) => b.textContent) }));
    ok(!b.sfx && b.labels[0] === 'SOUND: OFF' && b.labels[2] === 'VOICE: OFF', 'after reload the saved sound settings are applied and shown');
    await tap(page, '[data-act=sound]'); await wait(page, 450); await tap(page, '[data-act=voice]');
    await ctx.close();
  }

  // ---------- 7. storage blocked (private mode / sandbox): still playable ----------
  {
    const init = () => { const boom = () => { throw new Error('SecurityError'); }; Storage.prototype.getItem = boom; Storage.prototype.setItem = boom; Storage.prototype.removeItem = boom; };
    const { ctx, page } = await open(browser, { init });
    await startGame(page);
    await page.evaluate(() => { const g = window.__pinball.game; g.award(50000); g.player.ball = 3; g.ballSave = 0; for (const b of g.balls) Object.assign(b, { mode: 'free', x: 342, y: 1500, vx: 0, vy: 0 }); });
    await wait(page, 3500);
    const prompt = await page.evaluate(() => document.querySelector('#overlay h2')?.textContent);
    ok(prompt === 'NEW HIGH SCORE!', 'a top-5 score asks for initials');
    await page.evaluate(() => { const el = document.getElementById('initials'); el.value = 'z9!q'; el.dispatchEvent(new Event('input')); });
    ok((await page.evaluate(() => document.getElementById('initials').value)) === 'Z9Q', 'initials are cleaned to 3 letters / digits');
    await tap(page, '[data-act=saveInitials]'); await wait(page, 300);
    const r = await page.evaluate(() => ({ st: window.__pinball.game.state, hs: window.__pinball.game.highScore, over: document.querySelector('#overlay h2')?.textContent,
      top: [...document.querySelectorAll('.top div:not(.top-lbl)')].map((d) => d.textContent + (d.classList.contains('new') ? '*' : '')) }));
    ok(r.st === 'gameover' && r.hs >= 50000 && r.over === 'GAME OVER', 'storage throwing: game still plays to game over and keeps the high score in memory');
    ok(r.top.length === 1 && /^1Z9Q50,000\*$/.test(r.top[0]), 'game over shows the top-5 table with the new entry marked ' + JSON.stringify(r.top));
    ok(!page.errors.length, 'storage throwing: no errors ' + (page.errors[0] || ''));
    await ctx.close();
  }

  // ---------- 8. daily challenges and pass & play UI ----------
  {
    const { ctx, page } = await open(browser);
    await startGame(page, 2);
    const lbl = await page.evaluate(() => [document.getElementById('hud-score-lbl').textContent, window.__pinball.game.playerCount, localStorage.getItem('pinball.players')]);
    ok(lbl[0] === 'PLAYER 1', '2 players: HUD names the player ' + JSON.stringify(lbl));
    const seen = await page.evaluate(async () => {
      const { game } = window.__pinball; Object.assign(game.rules.stats, { loops: 9, skill: 9, mb: 9, jackpots: 9, slain: 9, comboMax: 9, multMax: 9, castles: 9, bumpers: 999 });
      game.award(400000);
      const m = document.getElementById('message'), out = [];
      for (let i = 0; i < 45; i++) { await new Promise((r) => setTimeout(r, 200)); if (m.classList.contains('show') && /DAILY/.test(m.textContent) && !out.includes(m.textContent)) out.push(m.textContent); }
      return out;
    });
    ok(seen.length === 3, `three daily challenges done together show one after another (${seen.length})`);
    const key = await page.evaluate(() => Object.keys(localStorage).find((k) => k.startsWith('pinball.daily.')));
    ok(key && JSON.parse(await page.evaluate((k) => localStorage.getItem(k), key)).length === 3, 'daily progress saved for today');
    await page.evaluate(() => { const g = window.__pinball.game; g.ballSave = 0; for (const b of g.balls) Object.assign(b, { mode: 'free', x: 342, y: 1500, vx: 0, vy: 0 }); });
    await wait(page, 5000);
    ok((await page.textContent('#hud-score-lbl')) === 'PLAYER 2' && (await page.textContent('#hud-score')) === '0', 'after player 1 drains the HUD shows player 2 at 0');
    await tap(page, '#btn-pause'); await wait(page, 100); await tap(page, '[data-act=menu]'); await wait(page, 200);
    ok(/3\/3/.test(await page.textContent('.daily-lbl')), 'menu shows today\'s challenges as done (3/3)');
    await ctx.close();
  }

  // ---------- 9. classic (non-artwork) table renders ----------
  {
    const { ctx, page } = await open(browser, { url: 'index.html?table=dragon-castle-classic' });
    await startGame(page); await launch(page);
    const r = await page.evaluate(() => ({ over: !!window.__pinball.renderer.layers.over, mode: window.__pinball.game.balls[0]?.mode }));
    ok(r.over && r.mode !== 'plunger' && !page.errors.length, 'classic table: overlay layer, launch works, no errors');
    await ctx.close();
  }

  // ---------- 10. drawbridge: banner fits on small phones, bridge is drawn raised / lowered ----------
  for (const width of [320, 390]) {
    const { ctx, page } = await open(browser, { width, height: width === 320 ? 568 : 844 });
    await startGame(page); await launch(page); await wait(page, 600);
    const cut = await page.evaluate(async () => {
      const { game } = window.__pinball, s = game.rules, out = [];
      const cases = [() => { s.stage = 'siege'; s.bridgeUp = true; s.locks = 0; }, () => { s.bridgeHits = 1; }, () => { s.bridgeUp = false; s.locks = 1; }, () => { s.extraLit = true; },
        () => { s.bridgeUp = false; s.extraLit = false; }, () => { s.stage = 'dragon'; s.dragonHP = 150; s.dragonMax = 150; }];
      for (const f of cases) {
        f(); await new Promise((r) => setTimeout(r, 120));
        const el = document.querySelector('#quest .q-text');
        if (el.scrollWidth > el.clientWidth + 1 && !/EXTRA BALL/.test(el.textContent)) out.push(el.textContent);
      }
      return out;
    });
    ok(!cut.length, `${width}px: quest banners are not cut off ${cut.length ? JSON.stringify(cut) : ''}`);
    if (width === 390) {
      // pixels of the castle doorway with the bridge raised vs. lowered must differ (the plank covers the arch)
      const px = await page.evaluate(async () => {
        const { game, renderer } = window.__pinball, s = game.rules;
        game.paused = true;
        const grab = async (up) => {
          s.stage = 'siege'; s.mb = false; s.bridgeUp = up; s.bridgeOpenUntil = 0;
          for (let i = 0; i < 40; i++) { game.time += 0.02; renderer.render(0); }
          const [x, y] = renderer.toScreen(492, 492), d = renderer.dpr, c = renderer.canvas.getContext('2d');
          return [...c.getImageData(Math.round(x * d) - 6, Math.round(y * d) - 6, 12, 12).data];
        };
        const up = await grab(true), down = await grab(false);
        let diff = 0; for (let i = 0; i < up.length; i += 4) diff += Math.abs(up[i] - down[i]) + Math.abs(up[i + 1] - down[i + 1]) + Math.abs(up[i + 2] - down[i + 2]);
        return diff / (up.length / 4);
      });
      ok(px > 40, `raised drawbridge visibly covers the castle doorway (mean pixel difference ${px.toFixed(0)})`);
    }
    ok(!page.errors.length, `${width}px: no errors with the bridge states ` + (page.errors[0] || ''));
    await ctx.close();
  }

  // ---------- 11. tutorial, modes, streak, top-5 migration, recorded effects ----------
  {
    // a returning player from before the update: one old high score, a 3-day streak that ended yesterday
    const init = () => {
      const d = new Date(); d.setDate(d.getDate() - 1); const y = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
      if (!localStorage.getItem('seeded')) {
        localStorage.setItem('seeded', '1');
        localStorage.setItem('pinball.hs.dragon-castle', '123456');
        localStorage.setItem('pinball.streak.dragon-castle', JSON.stringify({ last: y, n: 3 }));
      }
    };
    const { ctx, page } = await open(browser, { init });
    const menu = await page.evaluate(() => ({ top: [...document.querySelectorAll('.top div:not(.top-lbl)')].map((d) => d.textContent), daily: document.querySelector('.daily-lbl')?.textContent,
      coach: document.querySelector('[data-act=coach]')?.textContent, modes: [...document.querySelectorAll('.chip.mode')].map((c) => c.textContent + (c.classList.contains('on') ? '*' : '')) }));
    ok(menu.top.length === 1 && menu.top[0] === '1---123,456', 'old single high score appears in the top-5 list ' + JSON.stringify(menu.top));
    ok(/3-DAY STREAK/.test(menu.daily || ''), 'a streak that ended yesterday is still shown (3 days) ' + menu.daily);
    ok(menu.coach === 'TUTORIAL: ON' && menu.modes.join() === 'CASUAL*,TOURNAMENT', 'menu: tutorial on for a first game, casual mode selected');
    // tutorial: launch -> flip -> aim
    await startGame(page);
    const c1 = await page.evaluate(() => document.getElementById('coach').className);
    ok(/show at-launch/.test(c1), 'first game: the tutorial points at LAUNCH');
    await launch(page);
    ok(/at-flip/.test(await page.evaluate(() => document.getElementById('coach').className)), 'after the launch: tap left / right');
    await touch(page, '#stage', 'touchstart', [{ id: 1, x: 60, y: 600 }]); await touch(page, '#stage', 'touchend', [{ id: 1, x: 60, y: 600 }]);
    await touch(page, '#stage', 'touchstart', [{ id: 2, x: 330, y: 600 }]); await touch(page, '#stage', 'touchend', [{ id: 2, x: 330, y: 600 }]);
    ok(/at-top/.test(await page.evaluate(() => document.getElementById('coach').className)), 'both flippers used: shoot the glowing ramps');
    const under = await page.evaluate(() => getComputedStyle(document.getElementById('coach')).pointerEvents);
    ok(under === 'none', 'the tutorial never blocks touches');
    await page.evaluate(() => window.__pinball.game.emit('ramp', { id: 'treasury', name: 'TREASURY' })); await wait(page, 100);
    const done = await page.evaluate(() => ({ cls: document.getElementById('coach').className, ls: localStorage.getItem('pinball.coach') }));
    ok(done.cls === 'hidden' && done.ls === 'off', 'first ramp shot finishes the tutorial (saved: it does not come back)');
    // daily challenge done today extends the streak to 4
    await page.evaluate(() => { const g = window.__pinball.game; g.rules.stats.loops = 9; g.rules.stats.skill = 3; g.rules.stats.mb = 2; g.rules.stats.jackpots = 3; g.rules.stats.slain = 1; g.rules.stats.comboMax = 5; g.rules.stats.multMax = 5; g.rules.stats.castles = 9; g.rules.stats.bumpers = 200; g.award(400000); });
    await wait(page, 900);
    const st = await page.evaluate(() => JSON.parse(localStorage.getItem('pinball.streak.dragon-castle')));
    ok(st.n === 4, `completing a daily challenge extends the streak (${st.n})`);
    // tournament mode: chip, HUD label, 8 s ball save message
    await tap(page, '#btn-pause'); await wait(page, 200); await tap(page, '[data-act=menu]'); await wait(page, 450);
    await tap(page, '[data-act=tournament]'); await wait(page, 450);
    const t1 = await page.evaluate(() => ({ lbl: document.querySelector('.top-lbl, .hs')?.textContent, ls: localStorage.getItem('pinball.mode') }));
    ok(/TOURNAMENT/.test(t1.lbl) && t1.ls === 'tournament', 'choosing TOURNAMENT shows its own high-score table');
    await tap(page, '[data-act=start]'); await wait(page, 300);
    const coachAgain = await page.evaluate(() => document.getElementById('coach').className);
    ok(coachAgain === 'hidden', 'second game: no tutorial');
    await launch(page);
    const t2 = await page.evaluate(() => ({ lbl: document.getElementById('hud-score-lbl').textContent, msg: document.getElementById('message').textContent, save: window.__pinball.game.ballSave }));
    ok(t2.lbl === 'TOURNAMENT' && /BALL SAVE 8s/.test(t2.msg) && t2.save <= 8, `tournament game: HUD label and 8 s ball save (${t2.lbl}, ${t2.msg})`);
    // recorded effects: fetched and decoded once audio is unlocked
    const fx = await page.evaluate(async () => { const { sfx } = window.__pinball; sfx.unlock(); for (let i = 0; i < 30 && !['roar', 'chain', 'thud', 'rumble', 'coins'].every((k) => sfx.hasClip('sfx:' + k)); i++) await new Promise((r) => setTimeout(r, 100));
      return ['roar', 'chain', 'thud', 'rumble', 'coins'].filter((k) => sfx.hasClip('sfx:' + k)); });
    ok(fx.length === 5, 'all 5 recorded effects load and decode ' + JSON.stringify(fx));
    ok(!page.errors.length, 'no errors across tutorial / modes / streak ' + (page.errors[0] || ''));
    await ctx.close();
  }
  // two players both making the top 5: initials asked best score first, both marked
  {
    const { ctx, page } = await open(browser);
    await startGame(page, 2);
    await page.evaluate(() => { const g = window.__pinball.game; g.players[0].score = 20000; g.players[1].score = 90000; g.players.forEach((p) => (p.ball = 4)); g._gameOver(); });
    await wait(page, 900);
    const a = await page.evaluate(() => document.querySelector('#overlay .players-lbl')?.textContent);
    await page.evaluate(() => { document.getElementById('initials').value = 'BOB'; }); await tap(page, '[data-act=saveInitials]'); await wait(page, 450);
    const b = await page.evaluate(() => document.querySelector('#overlay .players-lbl')?.textContent);
    await page.evaluate(() => { document.getElementById('initials').value = 'AL'; }); await tap(page, '[data-act=saveInitials]'); await wait(page, 300);
    const top = await page.evaluate(() => [...document.querySelectorAll('.top div:not(.top-lbl)')].map((d) => d.textContent + (d.classList.contains('new') ? '*' : '')));
    ok(a === 'PLAYER 2' && b === 'PLAYER 1', 'pass & play: the higher score enters initials first');
    ok(top.join() === '1BOB90,000*,2AL20,000*', 'both new entries are in the table and marked ' + JSON.stringify(top));
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${passes} passed, ${fails} failed`);
  if (fails) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exit(1); });
