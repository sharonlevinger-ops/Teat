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
const questEl = $('quest'), bonusEl = $('bonus');
const quest = { text: questEl.querySelector('.q-text'), combo: questEl.querySelector('.q-combo'), hp: questEl.querySelector('.q-hp i') };

const game = new Game(table);
const renderer = new Renderer(canvas, game);
const sfx = new Sfx();
sfx.setEnabled(storage.get('pinball.sound') !== 'off');
sfx.musicEnabled = storage.get('pinball.music') !== 'off';
let voiceOn = storage.get('pinball.voice') !== 'off';

// ---------- voice callouts (speech synthesis) ----------
let voice = null;
function pickVoice() {
  const vs = window.speechSynthesis?.getVoices?.() || [];
  voice = vs.find((v) => /en-GB/i.test(v.lang) && /daniel|arthur|male/i.test(v.name)) || vs.find((v) => /en-GB/i.test(v.lang)) || vs.find((v) => /^en/i.test(v.lang)) || null;
}
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
let lastSay = 0;
// recorded announcer clips (assets/voice/<slug>.mp3); speech synthesis is only the fallback
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
if (table.theme.voice) sfx.preloadClips(Object.fromEntries(table.theme.voice.lines.map((t) => [slug(t), `${table.theme.voice.dir}/${slug(t)}.mp3`])));
function say(text) {
  if (!text || !voiceOn || !sfx.enabled) return;
  if (sfx.playClip(slug(text))) return;
  if (!window.speechSynthesis) return;
  const now = performance.now();
  if (now - lastSay < 700) speechSynthesis.cancel();
  lastSay = now;
  try {
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.lang = voice?.lang || 'en-GB'; u.rate = 1.02; u.pitch = 0.7; u.volume = 1;
    speechSynthesis.speak(u);
  } catch (e) { /* ignore */ }
}

// ---------- daily challenges ----------
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function todaysChallenges() {
  const all = table.challenges || [];
  if (!all.length) return [];
  let seed = [...todayKey()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const pool = all.slice(), out = [];
  while (out.length < Math.min(3, all.length)) {
    seed = (seed * 1103515245 + 12345) >>> 0;
    out.push(pool.splice(seed % pool.length, 1)[0]);
  }
  return out;
}
const dailyStoreKey = () => `pinball.daily.${table.id}.${todayKey()}`;
const dailyDone = () => { try { return JSON.parse(storage.get(dailyStoreKey()) || '[]'); } catch (e) { return []; } };
let dailyCheckT = 0;
function checkDaily(dt) {
  dailyCheckT -= dt;
  if (dailyCheckT > 0 || !game.rules) return;
  dailyCheckT = 0.5;
  const done = dailyDone();
  for (const c of todaysChallenges()) {
    if (done.includes(c.id)) continue;
    let ok = false;
    try { ok = c.done(game, game.rules); } catch (e) { ok = false; }
    if (ok) {
      done.push(c.id); storage.set(dailyStoreKey(), JSON.stringify(done));
      // queued at high priority: several finishing together show one after another
      showMessage('DAILY CHALLENGE ✓', true, 2.2, { prio: 2, sub: c.en || c.text, subDir: c.en ? 'ltr' : 'rtl' });
      sfx.play('big');
    }
  }
}
function dailyHtml() {
  const list = todaysChallenges();
  if (!list.length) return '';
  const done = dailyDone();
  return `<div class="daily" dir="rtl" lang="he"><div class="daily-lbl" dir="ltr" lang="en">DAILY CHALLENGES · ${done.filter((id) => list.some((c) => c.id === id)).length}/${list.length}</div>
    ${list.map((c) => `<div class="ch${done.includes(c.id) ? ' done' : ''}"><i>${done.includes(c.id) ? '✓' : '○'}</i>${c.text}</div>`).join('')}</div>`;
}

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
  // buttons in the default top-right corner: the quest banner must leave room for them
  const anchored = !!A && renderer.mode !== 'follow';
  stage.classList.toggle('buttons-top', !anchored || !A.pause);
  if (!anchored) return;
  renderer.updateView(0, { shake: false }); // the view transform only: no drawing, no camera/shake change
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
  el.addEventListener('click', (e) => { e.stopPropagation(); fn(); el.blur(); }); // keep keys for the game
}
// Avoid double firing (touchstart + synthetic click) on touch devices.
// Guard against the touchstart + synthetic click pair firing twice (per button).
const once = (fn) => { let last = -Infinity; return () => { const n = performance.now(); if (n - last < 400) return; last = n; fn(); }; };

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
let shownScore = -1, shownMult = -1, shownBall = -1, shownTilt = '';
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
  const lvl = Math.min(1, game.tilt / (table.nudge?.tiltLimit ?? 3.2)), lvlS = lvl.toFixed(2);
  if (lvlS !== shownTilt) { shownTilt = lvlS; tiltEl.style.setProperty('--lvl', lvlS); } // no style write per frame
  tiltEl.classList.toggle('show', lvl > 0.05 || game.tilted);
  updateQuest();
  launchBtn.classList.toggle('ready', game.state === 'playing' && !!game.plungerBall && !game.plungerBall.auto);
}

let shownQuest = '', shownCombo = -1, shownHp = -1, intensity = -1;
function updateQuest() {
  const st = game.state === 'playing' && table.status ? table.status(game, game.rules) : null;
  const key = st ? st.text + '|' + st.tone : '';
  if (key !== shownQuest) {
    shownQuest = key;
    questEl.className = st ? st.tone : 'hidden';
    if (st) quest.text.textContent = st.text;
  }
  const combo = st?.combo || 0;
  if (combo !== shownCombo) {
    shownCombo = combo;
    quest.combo.textContent = combo ? `COMBO ×${combo}` : '';
    quest.combo.classList.remove('on'); void quest.combo.offsetWidth;
    quest.combo.classList.toggle('on', combo > 0);
  }
  const hp = st?.hp ?? -1;
  if (hp !== shownHp) { shownHp = hp; if (hp >= 0) quest.hp.style.width = (hp * 100).toFixed(1) + '%'; }
  // music follows the action
  const lvl = !st ? 0 : st.tone === 'gold' ? 2 : st.tone === 'fire' || st.tone === 'dragon' ? 1 : 0;
  if (lvl !== intensity) { intensity = lvl; sfx.setIntensity(lvl); }
}

let bonusTimers = [];
function showBonus(d) {
  bonusTimers.forEach(clearTimeout); bonusTimers = [];
  bonusEl.innerHTML = `<h3>BONUS</h3>${d.lines.map(([name, n, v]) => `<div class="row"><span>${name} ${n} × ${fmt(v)}</span><b>${fmt(n * v)}</b></div>`).join('')}
    ${d.mult > 1 ? `<div class="row"><span>MULTIPLIER</span><b>× ${d.mult}</b></div>` : ''}
    <div class="row total"><span>TOTAL</span><b>${fmt(d.total)}</b></div>`;
  bonusEl.classList.add('show');
  const rows = [...bonusEl.querySelectorAll('.row')];
  rows.forEach((r, i) => bonusTimers.push(setTimeout(() => { r.classList.add('in'); sfx.play(r.classList.contains('total') ? 'big' : 'lane'); }, 350 + i * 330)));
  bonusTimers.push(setTimeout(() => bonusEl.classList.remove('show'), 700 + rows.length * 330 + 1300));
}
function hideBonus() { bonusTimers.forEach(clearTimeout); bonusTimers = []; bonusEl.classList.remove('show'); }

// Messages: a lower-priority message never replaces a higher one still on screen (it is dropped,
// or queued if it's big); equal top-priority ones (daily challenges) queue up instead of overwriting.
let msgTimer = 0, msgPrio = 0;
const msgQueue = [];
function showMessage(text, big = false, dur = 1.6, opts = {}) {
  const prio = opts.prio ?? (big ? 1 : 0);
  if (msgTimer > 0 && (prio < msgPrio || (prio >= 2 && msgPrio >= 2))) {
    if (prio >= 1 && msgQueue.length < 4) msgQueue.push([text, big, dur, opts]);
    return;
  }
  msgEl.textContent = text;
  if (opts.sub) {
    const sub = document.createElement('small');
    sub.textContent = opts.sub; sub.dir = opts.subDir || 'auto';
    if (opts.subDir === 'rtl') sub.lang = 'he';
    msgEl.appendChild(sub);
  }
  msgEl.className = 'show' + (big ? ' big' : '') + (opts.sub ? ' has-sub' : '');
  msgTimer = dur; msgPrio = prio;
}
function clearMessages() { msgQueue.length = 0; msgTimer = 0; msgPrio = 0; msgEl.className = ''; }
function stopAnnouncements() { hideBonus(); sfx.stopVoice(); window.speechSynthesis?.cancel(); }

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
    case 'ramp': if (d.id === 'well') { sfx.play('saucer'); break; } if (!d.silent) sfx.play('ramp'); sfx.play('land'); break;
    case 'rampEnter': sfx.play('clack'); break;
    case 'rampStop':
      if (d.event === 'bridgeBump') { sfx.play('wall'); sfx.play('standup'); }     // knocked on the raised bridge
      else if (d.event === 'lowerBridge') { sfx.play('drop'); setTimeout(() => { if (!game.paused) sfx.play('clack'); }, 450); } // chains, then the plank lands
      else sfx.play('saucer');
      break;
    case 'kickback': sfx.play('launch'); renderer.shake = 0.6; break;
    case 'score': if (/JACKPOT|DRAGON SLAIN/.test(d.label || '')) renderer.shake = Math.max(renderer.shake, /SUPER|SLAIN/.test(d.label) ? 1.3 : 0.8); break;
    case 'saucer': sfx.play('saucer'); break;
    case 'wallHit': sfx.play('wall'); break;
    case 'message': showMessage(d.text, d.big); if (d.big) sfx.play('big'); say(d.say); break;
    case 'bonus': showBonus(d); break;
    case 'ballAdded': sfx.play('launch'); break;
    case 'extraBall': sfx.play('big'); break;
    case 'shootAgain': showMessage('SHOOT AGAIN!', true, 2); say('Shoot again!'); break;
    case 'start': hideBonus(); sfx.startMusic(); break;
    case 'nudge': renderer.shake = 1; sfx.play('nudge'); break;
    case 'tiltWarning': showMessage('DANGER!', true, 1); say('Danger!'); break;
    case 'tilt': showMessage('TILT', true, 3); sfx.play('tilt'); renderer.shake = 1.5; say('Tilt!'); break;
    case 'ballSaved': showMessage('BALL SAVED', true); say('Ball saved'); break;
    case 'drain': sfx.play('drain'); if (!game.tilted) showMessage('BALL LOST'); break;
    case 'newBall': if (game.state === 'playing') showMessage((d.players > 1 ? `PLAYER ${d.player} · ` : '') + 'BALL ' + d.ball, d.players > 1, 1.6); break;
    case 'gameOver': setTimeout(() => showGameOver(d), 600); say('Game over'); break;
  }
});

// ---------- overlays ----------
function openOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.remove('hidden');
  input.enabled = false;
  input.releaseAll();
  overlay.querySelectorAll('[data-act]').forEach((b) => { b.type = 'button'; tapButton(b, once(() => actions[b.dataset.act]())); });
}
function closeOverlay() {
  overlay.classList.add('hidden'); input.enabled = true;
  if (overlay.contains(document.activeElement)) document.activeElement.blur(); // hidden focus would eat keys
}

const help = `
  <div class="help" dir="rtl" lang="he">
    <div><b>פליפר שמאל/ימין</b> — נגיעה בחצי השמאלי/הימני של המסך (אפשר את שניהם יחד)</div>
    <div><b>שיגור</b> — החזקה על LAUNCH (או על הצד הימני) ושחרור. ככל שמחזיקים יותר, השיגור חזק יותר</div>
    <div><b>Nudge</b> — החלקה מהירה של אצבע כלפי מעלה. יותר מדי = TILT</div>
    <div><b>Pass &amp; Play</b> — עד 4 שחקנים על אותו אייפון, מתחלפים בכל כדור</div>
    <div><b>מצלמה</b> — כפתור המצלמה מחליף בין קלאסי, 3D ומעקב</div>
    <div><b>המסע</b> — ⚔ פרצו את השערים (זריקות לרמפות) ← 🌉 ירו ל-DRAWBRIDGE כדי להוריד את הגשר ← 🏰 נעלו 2 כדורים בטירה (הם נופלים לבאר) ← הזריקה השלישית מפעילה <b>Multiball</b> (Jackpot בטירה, Super Jackpot ב-Dragon Loop) ← 🐉 הביסו את הדרקון ← אחרי שני דרקונים: 💰 <b>Dragon's Hoard</b></div>
    <div><b>קומבו</b> — זריקות רצופות תוך 4 שניות. <b>Extra Ball</b> נדלק בטירה אחרי ניצחון על הדרקון או 5 לולאות</div>
  </div>`;

const actions = {
  start: () => { closeOverlay(); stopAnnouncements(); clearMessages(); sfx.unlock(); sfx.setMusicPaused(false); game.start(playerCount); setTimeout(() => say('Welcome to Dragon and Castle!'), 300); },
  p1: () => setPlayers(1), p2: () => setPlayers(2), p3: () => setPlayers(3), p4: () => setPlayers(4),
  resume: () => { closeOverlay(); game.paused = false; sfx.setMusicPaused(false); },
  restart: () => { closeOverlay(); stopAnnouncements(); clearMessages(); sfx.setMusicPaused(false); game.start(playerCount); },
  menu: () => { stopAnnouncements(); clearMessages(); showStart(); },
  sound: () => {
    sfx.setEnabled(!sfx.enabled); storage.set('pinball.sound', sfx.enabled ? 'on' : 'off');
    if (!sfx.enabled) window.speechSynthesis?.cancel();
    setToggle('sound', 'SOUND', sfx.enabled);
    setToggle('music', 'MUSIC', sfx.musicEnabled); setToggle('voice', 'VOICE', voiceOn); // shown muted with sound off
  },
  music: () => {
    sfx.musicEnabled = !sfx.musicEnabled; storage.set('pinball.music', sfx.musicEnabled ? 'on' : 'off');
    setToggle('music', 'MUSIC', sfx.musicEnabled);
  },
  voice: () => {
    voiceOn = !voiceOn; storage.set('pinball.voice', voiceOn ? 'on' : 'off');
    if (!voiceOn) { sfx.stopVoice(); window.speechSynthesis?.cancel(); }
    setToggle('voice', 'VOICE', voiceOn);
    say(voiceOn ? 'Voice on' : '');
  },
};

// toggle buttons: label + state; .off when off, .muted when it can't be heard because SOUND is off
function setToggle(act, label, on) {
  const b = overlay.querySelector(`[data-act=${act}]`);
  if (!b) return;
  b.textContent = `${label}: ${on ? 'ON' : 'OFF'}`;
  b.classList.toggle('off', !on);
  b.classList.toggle('muted', act !== 'sound' && !sfx.enabled);
  b.setAttribute('aria-pressed', String(on));
}
const toggleHtml = (act, label, on) =>
  `<button type="button" class="btn${on ? '' : ' off'}${act !== 'sound' && !sfx.enabled ? ' muted' : ''}" data-act="${act}" aria-pressed="${on}">${label}: ${on ? 'ON' : 'OFF'}</button>`;

let playerCount = Math.min(4, Math.max(1, Number(storage.get('pinball.players')) || 1));
function setPlayers(n) {
  playerCount = n; storage.set('pinball.players', String(n));
  overlay.querySelectorAll('.chip').forEach((c) => { const on = c.dataset.act === 'p' + n; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
}
const playerChips = () => `
  <div class="players-lbl">PASS &amp; PLAY</div>
  <div class="chips">${[1, 2, 3, 4].map((n) => `<button type="button" class="chip${n === playerCount ? ' on' : ''}" data-act="p${n}" aria-pressed="${n === playerCount}">${n}P</button>`).join('')}</div>`;

function showStart() {
  openOverlay(`
    <div class="card scroll">
      <h1>DRAGON<span>&amp;</span>CASTLE</h1>
      <div class="sub">PINBALL</div>
      <div class="hs">HIGH SCORE<b>${fmt(game.highScore)}</b></div>
      ${playerChips()}
      <button type="button" class="big-btn" data-act="start">PLAY</button>
      ${dailyHtml()}
      ${help}
    </div>`);
}
function pause() {
  game.paused = true; sfx.setMusicPaused(true);
  openOverlay(`
    <div class="card scroll">
      <h2>PAUSED</h2>
      <div class="hs">HIGH SCORE<b>${fmt(game.highScore)}</b></div>
      <button type="button" class="big-btn" data-act="resume">RESUME</button>
      <button type="button" class="btn" data-act="restart">RESTART</button>
      <button type="button" class="btn" data-act="menu">MAIN MENU</button>
      <div class="toggles">
        ${toggleHtml('sound', 'SOUND', sfx.enabled)}
        ${toggleHtml('music', 'MUSIC', sfx.musicEnabled)}
        ${toggleHtml('voice', 'VOICE', voiceOn)}
      </div>
      ${dailyHtml()}
      ${help}
    </div>`);
}
function showGameOver(d) {
  openOverlay(`
    <div class="card scroll">
      <h2>GAME OVER</h2>
      ${d.scores.length > 1
        ? `<div class="scores">${d.scores.map((sc, i) => `<div class="${sc === d.score ? 'win' : ''}"><span>PLAYER ${i + 1}</span><b>${fmt(sc)}</b></div>`).join('')}</div>`
        : `<div class="final">${fmt(d.score)}</div>`}
      ${d.isNew ? '<div class="newhs">NEW HIGH SCORE!</div>' : `<div class="hs">HIGH SCORE<b>${fmt(d.highScore)}</b></div>`}
      <button type="button" class="big-btn" data-act="restart">PLAY AGAIN</button>
      <button type="button" class="btn" data-act="menu">MAIN MENU</button>
      ${dailyHtml()}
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
  if (game.state === 'playing') { game.update(dt); if (!game.paused) checkDaily(dt); }
  // rolling rumble follows the fastest ball riding a ramp
  const rolling = game.state === 'playing' && !game.paused ? Math.max(0, ...game.balls.map((b) => (b.mode === 'ramp' ? b.rampSpeed : 0))) : 0;
  sfx.roll(rolling);
  renderer.render(dt);
  updateHud();
  if (msgTimer > 0) {
    msgTimer -= dt;
    if (msgTimer <= 0) { msgEl.className = ''; msgPrio = 0; if (msgQueue.length) showMessage(...msgQueue.shift()); }
  }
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
window.__pinball = { game, renderer, input, sfx }; // handy for debugging
