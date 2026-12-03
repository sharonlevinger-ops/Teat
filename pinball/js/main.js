// App wiring: picks a table, connects engine, renderer, input, HUD and overlays.
import { Game } from './engine/game.js';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { Sfx } from './engine/audio.js';
import { storage } from './engine/storage.js';
import dragonCastle from './tables/dragon-castle.js';
import dragonCastleClassic from './tables/dragon-castle-classic.js';

const TABLES = { [dragonCastle.id]: dragonCastle, [dragonCastleClassic.id]: dragonCastleClassic };
const table = TABLES[new URLSearchParams(location.search).get('table')] || dragonCastle;

const $ = (id) => document.getElementById(id);
const stage = $('stage'), canvas = $('table'), wrap = $('tablewrap');
const hud = { score: $('hud-score'), mult: $('hud-mult'), ball: $('hud-ball'), scoreLbl: $('hud-score-lbl') };
const overlay = $('overlay'), msgEl = $('message'), tiltEl = $('tilt');

const game = new Game(table);
const renderer = new Renderer(canvas, game);
const sfx = new Sfx();
sfx.enabled = storage.get('pinball.sound') !== 'off';

// ---------- layout ----------
function resize() {
  const r = stage.getBoundingClientRect();
  renderer.resize(r.width, r.height, window.devicePixelRatio || 1);
  placeButtons();
}

// On artwork tables, put the real buttons exactly on the painted ones (flat camera only).
function placeButtons() {
  const A = table.theme.skin?.anchors;
  const els = { pause: $('btn-pause'), camera: $('btn-camera'), launch: $('btn-launch') };
  for (const el of Object.values(els)) { el.style.cssText = ''; el.classList.remove('anchored'); }
  if (!A || renderer.mode === 'follow') return;
  renderer.render(0); // computes the view transform
  for (const key of ['pause', 'camera']) {
    if (!A[key]) continue;
    const [x, y, r] = A[key];
    const [sx, sy, s] = renderer.toScreen(x, y);
    const d = Math.max(36, r * 2 * s);
    Object.assign(els[key].style, { left: sx - d / 2 + 'px', top: sy - d / 2 + 'px', right: 'auto', width: d + 'px', height: d + 'px' });
    els[key].classList.add('anchored');
  }
  if (A.launch) {
    const [x1, y1, x2, y2] = A.launch;
    const [ax, ay] = renderer.toScreen(x1, y1), [bx, by] = renderer.toScreen(x2, y2);
    const w = Math.max(44, bx - ax), h = Math.max(44, by - ay);
    const top = Math.min(ay, renderer.cssH - h - 2), left = Math.min(ax, renderer.cssW - w - 2);
    Object.assign(els.launch.style, { left: left + 'px', top: top + 'px', right: 'auto', bottom: 'auto', width: w + 'px', height: h + 'px' });
    els.launch.classList.add('anchored');
  }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 250));

// ---------- iOS: no zoom / scroll / selection ----------
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (!e.target.closest('.scroll')) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
document.addEventListener('contextmenu', (e) => e.preventDefault());
let lastTouchEnd = 0;
document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - lastTouchEnd < 300 && !e.target.closest('button')) e.preventDefault(); lastTouchEnd = now; }, { passive: false });

// ---------- input ----------
const input = new Input(stage, {
  flipper: (side, down) => game.setFlipper(side, down),
  plunger: (down) => game.setPlunger(down),
  nudge: (dir) => game.nudge(dir),
  any: () => sfx.unlock(),
});

const launchBtn = $('btn-launch');
const launchDown = (e) => { e.preventDefault(); e.stopPropagation(); sfx.unlock(); game.setPlunger(true); launchBtn.classList.add('down'); };
const launchUp = (e) => { e.preventDefault(); e.stopPropagation(); game.setPlunger(false); launchBtn.classList.remove('down'); };
launchBtn.addEventListener('touchstart', launchDown, { passive: false });
launchBtn.addEventListener('touchend', launchUp, { passive: false });
launchBtn.addEventListener('touchcancel', launchUp, { passive: false });
launchBtn.addEventListener('mousedown', launchDown);
launchBtn.addEventListener('mouseup', launchUp);

function tapButton(el, fn) {
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); sfx.unlock(); fn(); }, { passive: false });
  el.addEventListener('mousedown', (e) => { e.stopPropagation(); });
  el.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
}
// Avoid double firing (touchstart + synthetic click) on touch devices.
// Guard against the touchstart + synthetic click pair firing twice (per button).
const once = (fn) => { let last = 0; return () => { const n = performance.now(); if (n - last < 400) return; last = n; fn(); }; };

const CAMERA_MODES = ['flat', 'tilt', 'follow'];
const CAMERA_NAMES = { flat: 'CLASSIC', tilt: '3D CABINET', follow: 'FOLLOW' };
let camIndex = Math.max(0, CAMERA_MODES.indexOf(storage.get('pinball.camera') || 'flat'));
function applyCamera() {
  const mode = CAMERA_MODES[camIndex];
  renderer.mode = mode;
  wrap.classList.toggle('tilt', mode === 'tilt');
  storage.set('pinball.camera', mode);
  if (renderer.cssW) placeButtons();
}
applyCamera();
tapButton($('btn-camera'), once(() => { camIndex = (camIndex + 1) % CAMERA_MODES.length; applyCamera(); showMessage('CAMERA: ' + CAMERA_NAMES[CAMERA_MODES[camIndex]]); }));
tapButton($('btn-pause'), once(() => { if (game.state === 'playing') pause(); }));

// ---------- HUD & messages ----------
const fmt = (n) => n.toLocaleString('en-US');
let shownScore = -1, shownMult = -1, shownBall = -1;
function updateHud() {
  if (game.score !== shownScore) { shownScore = game.score; hud.score.textContent = fmt(game.score); }
  if (game.multiplier !== shownMult) {
    shownMult = game.multiplier; hud.mult.textContent = game.multiplier + 'X';
    hud.mult.parentElement.classList.remove('pop'); void hud.mult.offsetWidth; hud.mult.parentElement.classList.add('pop');
  }
  const ballKey = `${game.current}:${game.ballNumber}`;
  if (ballKey !== shownBall) {
    shownBall = ballKey;
    hud.ball.textContent = `${Math.min(game.ballNumber, game.totalBalls)}/${game.totalBalls}`;
    hud.scoreLbl.textContent = game.playerCount > 1 ? `PLAYER ${game.current + 1}` : 'SCORE';
  }
  const lvl = Math.min(1, game.tilt / (table.nudge?.tiltLimit ?? 3.2));
  tiltEl.style.setProperty('--lvl', lvl.toFixed(3));
  tiltEl.classList.toggle('show', lvl > 0.05 || game.tilted);
  launchBtn.classList.toggle('ready', game.state === 'playing' && game.ball.mode === 'plunger');
}

let msgTimer = 0;
function showMessage(text, big = false, dur = 1.6) {
  msgEl.textContent = text;
  msgEl.className = 'show' + (big ? ' big' : '');
  msgTimer = dur;
}

game.on((type, d) => {
  switch (type) {
    case 'flipper': sfx.play('flipper'); break;
    case 'bumper': sfx.play('bumper'); break;
    case 'sling': sfx.play('sling'); break;
    case 'dropTarget': sfx.play('drop'); break;
    case 'standup': sfx.play('standup'); break;
    case 'lane': sfx.play('lane'); break;
    case 'launch':
      sfx.play('launch');
      if (game.ballSave >= (table.ballSaveSeconds ?? 10) - 0.1) showMessage(`BALL SAVE ${table.ballSaveSeconds ?? 10}s`, false, 1.4);
      break;
    case 'ramp': if (!d.silent) sfx.play('ramp'); break;
    case 'kickback': sfx.play('launch'); renderer.shake = 0.6; break;
    case 'saucer': sfx.play('saucer'); break;
    case 'wallHit': sfx.play('wall'); break;
    case 'message': showMessage(d.text, d.big); if (d.big) sfx.play('big'); break;
    case 'nudge': renderer.shake = 1; sfx.play('nudge'); break;
    case 'tiltWarning': showMessage('DANGER!', true, 1); break;
    case 'tilt': showMessage('TILT', true, 3); sfx.play('tilt'); renderer.shake = 1.5; break;
    case 'ballSaved': showMessage('BALL SAVED', true); break;
    case 'drain': sfx.play('drain'); if (!game.tilted) showMessage('BALL LOST'); break;
    case 'newBall': if (game.state === 'playing') showMessage((d.players > 1 ? `PLAYER ${d.player} · ` : '') + 'BALL ' + d.ball, d.players > 1, 1.6); break;
    case 'gameOver': setTimeout(() => showGameOver(d), 600); break;
  }
});

// ---------- overlays ----------
function openOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.remove('hidden');
  input.enabled = false;
  input.releaseAll();
  overlay.querySelectorAll('[data-act]').forEach((b) => tapButton(b, once(() => actions[b.dataset.act]())));
}
function closeOverlay() { overlay.classList.add('hidden'); input.enabled = true; }

const help = `
  <div class="help" dir="rtl">
    <div><b>פליפר שמאל/ימין</b> — נגיעה בחצי השמאלי/הימני של המסך (אפשר את שניהם יחד)</div>
    <div><b>שיגור</b> — החזקה על LAUNCH (או על הצד הימני) ושחרור. ככל שמחזיקים יותר, השיגור חזק יותר</div>
    <div><b>Nudge</b> — החלקה מהירה של אצבע כלפי מעלה. יותר מדי = TILT</div>
    <div><b>Pass &amp; Play</b> — עד 4 שחקנים על אותו אייפון, מתחלפים בכל כדור</div>
    <div><b>מצלמה</b> — כפתור המצלמה מחליף בין קלאסי, 3D ומעקב</div>
  </div>`;

const actions = {
  start: () => { closeOverlay(); game.start(playerCount); },
  p1: () => setPlayers(1), p2: () => setPlayers(2), p3: () => setPlayers(3), p4: () => setPlayers(4),
  resume: () => { closeOverlay(); game.paused = false; },
  restart: () => { closeOverlay(); game.start(playerCount); },
  menu: () => showStart(),
  sound: () => {
    sfx.enabled = !sfx.enabled; storage.set('pinball.sound', sfx.enabled ? 'on' : 'off');
    const b = overlay.querySelector('[data-act=sound]'); if (b) b.textContent = 'SOUND: ' + (sfx.enabled ? 'ON' : 'OFF');
  },
};

let playerCount = Math.min(4, Math.max(1, Number(storage.get('pinball.players')) || 1));
function setPlayers(n) {
  playerCount = n; storage.set('pinball.players', String(n));
  overlay.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c.dataset.act === 'p' + n));
}
const playerChips = () => `
  <div class="players-lbl">PASS &amp; PLAY</div>
  <div class="chips">${[1, 2, 3, 4].map((n) => `<button class="chip${n === playerCount ? ' on' : ''}" data-act="p${n}">${n}P</button>`).join('')}</div>`;

function showStart() {
  openOverlay(`
    <div class="card">
      <h1>DRAGON<span>&amp;</span>CASTLE</h1>
      <div class="sub">PINBALL</div>
      <div class="hs">HIGH SCORE<b>${fmt(game.highScore)}</b></div>
      ${playerChips()}
      <button class="big-btn" data-act="start">PLAY</button>
      ${help}
    </div>`);
}
function pause() {
  game.paused = true;
  openOverlay(`
    <div class="card">
      <h2>PAUSED</h2>
      <div class="hs">HIGH SCORE<b>${fmt(game.highScore)}</b></div>
      <button class="big-btn" data-act="resume">RESUME</button>
      <button class="btn" data-act="restart">RESTART</button>
      <button class="btn" data-act="menu">MAIN MENU</button>
      <button class="btn" data-act="sound">SOUND: ${sfx.enabled ? 'ON' : 'OFF'}</button>
      ${help}
    </div>`);
}
function showGameOver(d) {
  openOverlay(`
    <div class="card">
      <h2>GAME OVER</h2>
      ${d.scores.length > 1
        ? `<div class="scores">${d.scores.map((sc, i) => `<div class="${sc === d.score ? 'win' : ''}"><span>PLAYER ${i + 1}</span><b>${fmt(sc)}</b></div>`).join('')}</div>`
        : `<div class="final">${fmt(d.score)}</div>`}
      ${d.isNew ? '<div class="newhs">NEW HIGH SCORE!</div>' : `<div class="hs">HIGH SCORE<b>${fmt(d.highScore)}</b></div>`}
      <button class="big-btn" data-act="restart">PLAY AGAIN</button>
      <button class="btn" data-act="menu">MAIN MENU</button>
    </div>`);
}

const landscape = matchMedia('(orientation: landscape) and (max-height: 500px)');
const onOrient = () => { if (landscape.matches && game.state === 'playing' && !game.paused) pause(); };
landscape.addEventListener ? landscape.addEventListener('change', onOrient) : landscape.addListener(onOrient);

document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing' && !game.paused) pause(); });

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (game.state === 'playing') game.update(dt);
  renderer.render(dt);
  updateHud();
  if (msgTimer > 0) { msgTimer -= dt; if (msgTimer <= 0) msgEl.className = ''; }
  requestAnimationFrame(frame);
}

async function boot() {
  const skin = table.theme.skin;
  if (skin?.image) {
    renderer.skinImage = await new Promise((res) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = skin.image;
    });
  }
  resize();
  // Wait (briefly) for the display font so table labels use it.
  try {
    await Promise.race([document.fonts.load('900 20px Cinzel'), new Promise((r) => setTimeout(r, 1500))]);
    if (document.fonts.check('900 20px Cinzel')) renderer.rebuild();
  } catch (e) { /* ignore */ }
  showStart();
  requestAnimationFrame(frame);
}
boot();
window.__pinball = { game, renderer, input }; // handy for debugging
