// Bootstraps the generic engine with a table from the registry (?table=<id>)
// and runs the UI shell: HUD, menus, settings, table selector, rules,
// end-of-ball bonus summary and game-over screen.
import { Game } from './engine/game.js';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { Sfx } from './engine/audio.js';
import { Haptics } from './engine/haptics.js';
import { DotMatrix } from './engine/dmd.js';
import { TABLES, DEFAULT_TABLE, CATALOG } from './tables/index.js';
import { store } from './engine/store.js';
import { loadAssets } from './engine/assets.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('en-US');
const params = new URLSearchParams(location.search);
const table = TABLES[params.get('table')] || TABLES[store.get('pb-table')] || TABLES[DEFAULT_TABLE];
store.set('pb-table', table.id);

// --- block every iOS gesture that would scroll / zoom the page ----------------
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!e.target.closest('.scroll')) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

// --- services + saved preferences ---------------------------------------------
const sfx = new Sfx();
sfx.enabled = store.get('pb-sound') !== '0';
sfx.musicOn = store.get('pb-music') !== '0';
const haptics = new Haptics();
haptics.enabled = store.get('pb-haptics') !== '0';
const stage = $('stage');
let game;
const input = new Input(stage, {
  onNudge: (d) => game.nudge(d),
  onFirstTouch: () => sfx.unlock(),
  onPress: () => { if (game.state === 'play' && !game.paused && !game.tilted) haptics.pulse('light'); },
});
game = new Game(table, { sfx, input, haptics });
const renderer = new Renderer($('pf'), stage, game);
const dmd = new DotMatrix($('dmd'), { color: table.theme.led });

document.title = table.name + ' Pinball';
const brand = table.brand || { line1: table.name, line2: '', tag: table.subtitle };
$('brandLogo').innerHTML = `${brand.line1}<br><span>${brand.line2}</span>`;
$('brandTag').textContent = brand.tag || '';
document.body.dataset.table = table.id;
document.documentElement.style.setProperty('--accent', table.theme.accent || '#ff6a2a');
input.launchEl = $('launchBtn');
$('helpList').innerHTML = (table.help || []).map((h) => `<li>${h}</li>`).join('');
$('rulesList').innerHTML = (table.rulesSheet || []).map(([h, p]) => `<h4>${h}</h4><p>${p}</p>`).join('') || (table.help || []).map((h) => `<p>${h}</p>`).join('');

// --- HUD frame ---------------------------------------------------------------
function drawHudFrame() {
  const F = table.hud.frame, hud = $('hud');
  if (F) {
    const w = hud.clientWidth, k = w / F.w, [x0, y0, x1, y1] = F.display;
    hud.style.setProperty('--hud-h', Math.round(F.h * k) + 'px');
    Object.assign($('disp').style, { left: x0 * k + 'px', top: y0 * k + 'px', width: (x1 - x0) * k + 'px', height: (y1 - y0) * k + 'px' });
  }
  const c = $('hudFrame'), r = c.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
  c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  table.hud.drawFrame(ctx, r.width, r.height, game.assets);
}

// --- camera modes ------------------------------------------------------------
const CAMS = [
  { id: 'full', label: '2D', name: 'שולחן מלא (2D)' },
  { id: '3d', label: '3D', name: 'תלת-ממד' },
  { id: 'dynamic', label: 'DYN', name: 'דינמית – עוקבת אחרי הכדור' },
];
let savedCam = store.get('pb-cam'); if (savedCam === 'follow') savedCam = 'dynamic';
let camIdx = CAMS.findIndex((c) => c.id === (savedCam || '3d')); if (camIdx < 0) camIdx = 1;
let toastT;
function toast(text) {
  const t = $('camToast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1300);
}
function applyCam(announce) {
  const c = CAMS[camIdx];
  renderer.setMode(c.id);
  $('camLabel').textContent = c.label;
  store.set('pb-cam', c.id);
  if (announce) toast('מצלמה: ' + c.name);
}
function cycleCam() { camIdx = (camIdx + 1) % CAMS.length; applyCam(true); }

// --- panels (with a back stack) ---------------------------------------------------
let stack = [];
const currentPanel = () => document.querySelector('.panel.show')?.id || null;
function showPanel(id, { push = false, light = false } = {}) {
  if (push) stack.push(currentPanel()); else stack = [];
  for (const p of document.querySelectorAll('.panel')) p.classList.toggle('show', p.id === id);
  $('overlay').classList.toggle('show', !!id);
  $('overlay').classList.toggle('light', light);
  input.enabled = !id;
  input.reset();
  if (id) refreshMenu();
}
function back() { const prev = stack.pop(); showPanel(prev || null); }

function refreshMenu() {
  const set = (id, on, label) => { $(id).classList.toggle('on', on); $(id).querySelector('b').textContent = label ?? (on ? 'פועל' : 'כבוי'); };
  set('tgMusic', sfx.musicOn); set('tgSfx', sfx.enabled); set('tgHaptics', haptics.enabled); set('tgShake', input.motion);
  set('tgCam', true, CAMS[camIdx].label);
  $('hiText').textContent = game.highScore ? 'HIGH SCORE ' + fmt(game.highScore) : '';
  $('pauseScore').textContent = fmt(game.score);
  $('tableList').innerHTML = CATALOG.map((t) => `<button class="tcard ${t.id === table.id ? 'cur' : ''} ${t.available ? '' : 'soon'}" data-table="${t.id}">
      <i style="background:radial-gradient(circle at 35% 30%, #fff8, transparent 50%), ${t.color}"></i>
      <div><b>${t.name}</b><small>${t.subtitle}</small></div>
      <em>${t.id === table.id ? 'עכשיו' : t.available ? 'שחק' : 'בקרוב'}</em></button>`).join('');
}

const tap = (el, fn) => el.addEventListener('click', (e) => { e.preventDefault(); sfx.unlock(); sfx.play('ui'); fn(e); });
for (const b of document.querySelectorAll('[data-open]')) tap(b, () => showPanel(b.dataset.open, { push: true }));
for (const b of document.querySelectorAll('.panel .back')) tap(b, back);
tap($('btnStart'), () => { showPanel(null); game.newGame(); });
tap($('btnAgain'), () => { showPanel(null); game.newGame(); });
tap($('btnMenu'), () => { game.state = 'attract'; showPanel('startPanel'); });
function pause() {
  if (game.state !== 'play' || game.paused) return;
  game.paused = true; sfx.setPaused(true); showPanel('pausePanel');
}
function resume() { game.paused = false; sfx.setPaused(false); showPanel(null); }
tap($('btnPause'), pause);
tap($('btnResume'), resume);
tap($('btnRestart'), () => { game.paused = false; sfx.setPaused(false); showPanel(null); game.newGame(); });
tap($('btnCam'), cycleCam);
tap($('tgCam'), () => { cycleCam(); refreshMenu(); });
tap($('tgSfx'), () => { sfx.enabled = !sfx.enabled; store.set('pb-sound', sfx.enabled ? '1' : '0'); refreshMenu(); });
tap($('tgMusic'), () => { sfx.musicOn = !sfx.musicOn; store.set('pb-music', sfx.musicOn ? '1' : '0'); refreshMenu(); });
tap($('tgHaptics'), () => { haptics.enabled = !haptics.enabled; store.set('pb-haptics', haptics.enabled ? '1' : '0'); if (haptics.enabled) haptics.pulse('medium'); refreshMenu(); });
tap($('tgShake'), async () => { if (input.motion) input.motion = false; else await input.enableMotion(); refreshMenu(); });
tap($('tableList'), (e) => {
  const card = e.target.closest('[data-table]'); if (!card) return;
  const t = CATALOG.find((c) => c.id === card.dataset.table);
  if (!t.available) { card.querySelector('em').textContent = 'בקרוב!'; return; }
  if (t.id === table.id) { back(); return; }
  store.set('pb-table', t.id);
  location.search = '?table=' + encodeURIComponent(t.id);
});

// --- end-of-ball bonus summary ----------------------------------------------------
let bonusTimers = [];
const later = (ms, fn) => bonusTimers.push(setTimeout(fn, ms));
function bonusDone() {
  bonusTimers.forEach(clearTimeout); bonusTimers = [];
  if (currentPanel() === 'bonusPanel') showPanel(null);
  game.continueBall();
}
tap($('btnBonusGo'), bonusDone);
game.onBallSummary = (s) => {
  bonusTimers.forEach(clearTimeout); bonusTimers = [];
  later(900, () => {
    $('bonusTitle').textContent = s.tilted ? 'TILT' : 'BALL ' + s.ball + ' BONUS';
    $('bonusRows').innerHTML = s.tilted ? '<div class="brow in"><span>NO BONUS</span><span>0</span></div>'
      : s.items.map((i) => `<div class="brow"><span>${i.label}${i.n ? ' ×' + i.n : ''}</span><span>${fmt(i.value)}</span></div>`).join('');
    $('bonusMult').textContent = ''; $('bonusTotal').textContent = '';
    $('btnBonusGo').textContent = s.last ? 'סיום ▶' : 'כדור הבא ▶';
    showPanel('bonusPanel', { light: true });
    const rows = [...document.querySelectorAll('#bonusRows .brow')];
    let t = 150;
    rows.forEach((r, i) => later(t + i * 300, () => { r.classList.add('in'); sfx.play('bonusTick', i); }));
    t += rows.length * 300 + 150;
    if (!s.tilted) later(t, () => { $('bonusMult').textContent = '× ' + s.mult + ' ' + (table.hud.multName || 'MULTIPLIER'); if (s.mult > 1) sfx.play('mult'); });
    t += 400;
    later(t, () => {
      const t0 = performance.now(), dur = 650;
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / dur);
        $('bonusTotal').textContent = fmt(Math.round(s.total * k));
        if (k < 1 && currentPanel() === 'bonusPanel') requestAnimationFrame(step); else sfx.play('bonusTotal');
      };
      step();
    });
    later(t + 2600, bonusDone);
  });
};

// --- game over ---------------------------------------------------------------------
game.onGameOver = () => {
  setTimeout(() => {
    $('finalScore').textContent = fmt(game.score);
    $('overBadge').textContent = game.newHigh ? '★ NEW HIGH SCORE ★' : '';
    $('overBadge').classList.toggle('show', !!game.newHigh);
    $('overHi').textContent = 'שיא אישי: ' + fmt(game.highScore);
    $('overStats').innerHTML = (table.rules.summary?.(game) || []).map(([k, v]) => `<div>${k} <b>${v}</b></div>`).join('');
    $('topList').innerHTML = (game.top || []).map((e, i) => `<li class="${i + 1 === game.rank ? 'me' : ''}">${fmt(e.s)}</li>`).join('');
    showPanel('overPanel');
  }, 900);
};
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

// --- HUD updates (DOM only touched when values change) -------------------------
let last = {}, dmdT = 0;
function updateHud(now) {
  const g = game, t = g.time;
  if (now - dmdT > 33) {          // the LED panel refreshes at ~30 fps max
    dmdT = now;
    let lines, opt = {};
    if (g.msg) {
      const bl = g.msg.blink && Math.floor(t * 6) % 2 === 0;
      lines = g.msg.lines.length === 1 ? [{ text: g.msg.lines[0], size: 22, y: 16 }] : [{ text: g.msg.lines[0], size: 13, y: 8.5 }, { text: g.msg.lines[1], size: 13, y: 23 }];
      opt = { color: g.msg.color || table.theme.led, blink: bl };
    } else if (g.state === 'attract') {
      const alt = Math.floor(now / 2500) % 2;
      lines = alt && g.highScore ? [{ text: 'HIGH SCORE', size: 12, y: 8 }, { text: fmt(g.highScore), size: 14, y: 22.5 }] : [{ text: table.name.toUpperCase(), size: 15, y: 9 }, { text: 'PRESS START', size: 11, y: 23 }];
    } else if (g.state === 'over') {
      lines = [{ text: 'GAME OVER', size: 13, y: 8.5 }, { text: fmt(g.score), size: 14, y: 23 }];
    } else {
      lines = [{ text: fmt(g.score), size: 27, y: 16 }];
    }
    dmd.render(lines, opt);
  }
  const mult = table.hud.multLabel(g.mult);
  if (mult !== last.mult) { $('multText').textContent = mult; $('multText').classList.toggle('hot', g.mult > 1); last.mult = mult; }
  const n = g.balls.length;
  const ball = g.state === 'attract' ? 'Ball: -' : n > 1 ? 'Multiball ×' + n : 'Ball: ' + Math.max(1, g.ballNo) + '/' + (table.ballsPerGame || 3);
  if (ball !== last.ball) { $('ballText').textContent = ball; $('ballText').classList.toggle('hot', n > 1); last.ball = ball; }
  // LAUNCH button: visible while a ball waits in the shooter lane; fill = plunger power
  const lb = g.state === 'play' && !g.paused && g.ballInLane();
  if (lb !== last.lb) { $('launchBtn').classList.toggle('show', lb); input.launchActive = lb; last.lb = lb; }
  const pw = Math.round(g.plunger.pull * 100);
  if (pw !== last.pw) { $('launchBtn').firstElementChild.style.height = pw + '%'; $('launchBtn').classList.toggle('charging', pw > 0); last.pw = pw; }
  const tilt = Math.round(g.tilt);
  if (tilt !== last.tilt) { $('tiltMeter').firstElementChild.style.width = tilt + '%'; $('tiltMeter').classList.toggle('warn', tilt >= 60); last.tilt = tilt; }
}

// --- sizing ----------------------------------------------------------------------
function layout() { drawHudFrame(); dmd.resize(); renderer.resize(); }
let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 120); });
showPanel('startPanel');
game.assets = await loadAssets(table.assets);
layout(); applyCam(false); refreshMenu();

// --- main loop -------------------------------------------------------------------
let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  game.update(dt);
  renderer.draw(game.paused ? 0 : dt);
  updateHud(now);
  sfx.update(game.state === 'play' ? (game.balls.length > 1 ? 2 : 1) : game.state === 'ballEnd' ? 1 : 0);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// expose for debugging / automated tests
window.__pinball = { game, renderer, input, sfx, haptics };
