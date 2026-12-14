// Bootstraps the generic engine with a table from the registry (?table=<id>).
import { Game } from './engine/game.js';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { Sfx } from './engine/audio.js';
import { DotMatrix } from './engine/dmd.js';
import { TABLES, DEFAULT_TABLE } from './tables/index.js';
import { store } from './engine/store.js';
import { loadAssets } from './engine/assets.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const table = TABLES[params.get('table')] || TABLES[DEFAULT_TABLE];

// --- block every iOS gesture that would scroll / zoom the page ----------------
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!e.target.closest('.panel')) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());

const sfx = new Sfx();
sfx.enabled = store.get('pb-sound') !== '0';
const stage = $('stage');
let game;
const input = new Input(stage, { onNudge: (d) => game.nudge(d), onFirstTouch: () => sfx.unlock() });
game = new Game(table, { sfx, input });
const renderer = new Renderer($('pf'), stage, game);
const dmd = new DotMatrix($('dmd'), { color: table.theme.led });

document.title = table.name + ' Pinball';
$('helpList').innerHTML = (table.help || []).map((h) => `<li>${h}</li>`).join('');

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
const CAMS = [{ id: 'full', label: '2D', name: 'שולחן מלא' }, { id: '3d', label: '3D', name: 'תלת-ממד' }, { id: 'follow', label: 'ZOOM', name: 'מעקב כדור' }];
let camIdx = CAMS.findIndex((c) => c.id === (store.get('pb-cam') || '3d')); if (camIdx < 0) camIdx = 1;
function applyCam() {
  const c = CAMS[camIdx];
  renderer.setMode(c.id);
  $('camLabel').textContent = c.label; $('camName').textContent = c.name;
  store.set('pb-cam', c.id);
}
function cycleCam() { camIdx = (camIdx + 1) % CAMS.length; applyCam(); }

// --- overlay / menus ----------------------------------------------------------
function showPanel(id) {
  for (const p of document.querySelectorAll('.panel')) p.classList.toggle('show', p.id === id);
  $('overlay').classList.toggle('show', !!id);
  input.enabled = !id;
}
function refreshMenu() {
  $('soundName').textContent = sfx.enabled ? 'פועל' : 'כבוי';
  $('shakeName').textContent = input.motion ? 'פועל' : 'כבוי';
  $('hiText').textContent = game.highScore ? 'HIGH SCORE ' + game.highScore.toLocaleString('en-US') : '';
}
const tap = (id, fn) => $(id).addEventListener('click', (e) => { e.preventDefault(); sfx.unlock(); fn(); });
tap('btnStart', () => { showPanel(null); game.newGame(); });
tap('btnAgain', () => { showPanel(null); game.newGame(); });
tap('btnPause', () => {
  if (game.state === 'attract' || game.state === 'over') return;
  game.paused = true; refreshMenu(); showPanel('pausePanel');
});
tap('btnResume', () => { game.paused = false; showPanel(null); });
tap('btnRestart', () => { game.paused = false; showPanel(null); game.newGame(); });
tap('btnCam', cycleCam);
tap('btnCam2', () => { cycleCam(); });
tap('btnSound', () => { sfx.enabled = !sfx.enabled; store.set('pb-sound', sfx.enabled ? '1' : '0'); refreshMenu(); });
tap('btnShake', async () => { if (input.motion) input.motion = false; else await input.enableMotion(); refreshMenu(); });
game.onGameOver = () => {
  setTimeout(() => {
    $('finalScore').textContent = game.score.toLocaleString('en-US');
    $('overHi').textContent = (game.newHigh ? 'NEW HIGH SCORE! ' : 'HIGH SCORE ') + game.highScore.toLocaleString('en-US');
    showPanel('overPanel');
  }, 1200);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'play' && !game.paused) { game.paused = true; refreshMenu(); showPanel('pausePanel'); }
});

// --- HUD updates (DOM only touched when values change) -------------------------
let last = {};
function updateHud() {
  const g = game, t = g.time;
  let lines;
  if (g.msg) {
    const bl = g.msg.blink && Math.floor(t * 6) % 2 === 0;
    lines = g.msg.lines.length === 1 ? [{ text: g.msg.lines[0], size: 22, y: 16 }] : [{ text: g.msg.lines[0], size: 13, y: 8.5 }, { text: g.msg.lines[1], size: 13, y: 23 }];
    dmd.render(lines, { color: g.msg.color || table.theme.led, blink: bl });
  } else if (g.state === 'attract') {
    const alt = Math.floor(performance.now() / 2500) % 2;
    dmd.render(alt && g.highScore ? [{ text: 'HIGH SCORE', size: 12, y: 8 }, { text: g.highScore.toLocaleString('en-US'), size: 14, y: 22.5 }] : [{ text: table.name.toUpperCase(), size: 15, y: 9 }, { text: 'PRESS START', size: 11, y: 23 }]);
  } else if (g.state === 'over') {
    dmd.render([{ text: 'GAME OVER', size: 13, y: 8.5 }, { text: g.score.toLocaleString('en-US'), size: 14, y: 23 }]);
  } else {
    dmd.render([{ text: g.score.toLocaleString('en-US'), size: 27, y: 16 }]);
  }
  const mult = table.hud.multLabel(g.mult);
  if (mult !== last.mult) { $('multText').textContent = mult; $('multText').classList.toggle('hot', g.mult > 1); last.mult = mult; }
  const n = g.balls.length;
  const ball = g.state === 'attract' ? 'Ball: -' : n > 1 ? 'Multiball ×' + n : 'Ball: ' + Math.max(1, g.ballNo) + '/' + (table.ballsPerGame || 3);
  if (ball !== last.ball) { $('ballText').textContent = ball; $('ballText').classList.toggle('hot', n > 1); last.ball = ball; }
  const tilt = Math.round(g.tilt);
  if (tilt !== last.tilt) { $('tiltMeter').firstElementChild.style.width = tilt + '%'; $('tiltMeter').classList.toggle('warn', tilt >= 60); last.tilt = tilt; }
}

// --- sizing ----------------------------------------------------------------------
function layout() {
  drawHudFrame(); dmd.resize(); renderer.resize();
}
let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 120); });
showPanel('startPanel');
game.assets = await loadAssets(table.assets);
layout(); applyCam(); refreshMenu();

// --- main loop -------------------------------------------------------------------
let prev = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  game.update(dt);
  renderer.draw(game.paused ? 0 : dt);
  updateHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// expose for debugging / automated tests
window.__pinball = { game, renderer, input };
