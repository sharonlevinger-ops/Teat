// App wiring: picks a table, connects engine, renderer, input, HUD and overlays.
import { Game } from './engine/game.js';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { Sfx } from './engine/audio.js';
import { storage } from './engine/storage.js';
import { Haptics } from './engine/haptics.js';
import { FEEL, DEBUG, art } from './engine/feel.js';
import { createDebug } from './engine/debug.js';
import { readSave, writeSave, clearSave, resumePoint } from './engine/save.js';
import dragonCastle from './tables/dragon-castle.js';
import dragonCastleClassic from './tables/dragon-castle-classic.js';
import neonGrid from './tables/neon-grid.js';

const TABLES = { [dragonCastle.id]: dragonCastle, [dragonCastleClassic.id]: dragonCastleClassic, [neonGrid.id]: neonGrid };
// ?table=<id>, or the page's own <html data-table="..."> (each game has its own page)
const table = TABLES[new URLSearchParams(location.search).get('table')] || TABLES[document.documentElement.dataset.table] || dragonCastle;
// what the menus and the announcer say for this table (Dragon & Castle's words by default)
const UI = {
  titleHtml: 'DRAGON<span>&amp;</span>CASTLE', sub: 'PINBALL', welcome: 'Welcome to Dragon and Castle!', font: 'Cinzel',
  coachAim: null, help: null, ...(table.theme.ui || {}),
};
if (table.theme.ui?.title) UI.titleHtml = `${table.theme.ui.title[0]}<span>${table.theme.ui.joiner ?? ''}</span>${table.theme.ui.title[1]}`;

const VERSION = '1.4.1';
// what the menus say for this table
const MENU = {
  title: ['NEON', 'GRID'], tag: 'HACK THE CITY · PINBALL', welcome: UI.welcome,
  how: ['צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני', 'LAUNCH בפינה הימנית התחתונה: החזיקו לטעינה ושחררו לשיגור',
    'החלקה מהירה כלפי מעלה = Nudge (ניעור). יותר מדי = TILT', 'השורה שמעל השולחן אומרת מה המטרה הבאה'],
  stats: [['הפלות AI', 'crashed'], ['Jackpots', 'jackpots'], ['רמפות', 'ramps'], ['מכפיל שיא', 'multMax'], ['קומבו שיא', 'comboMax'], ['באמפרים', 'bumpers']],
};

const $ = (id) => document.getElementById(id);
const stage = $('stage'), canvas = $('table'), wrap = $('tablewrap');
const hud = { score: $('hud-score'), mult: $('hud-mult'), ball: $('hud-ball'), scoreLbl: $('hud-score-lbl') };
const overlay = $('overlay'), msgEl = $('message'), tiltEl = $('tilt');
const questEl = $('quest'), bonusEl = $('bonus');
const quest = { text: questEl.querySelector('.q-text'), combo: questEl.querySelector('.q-combo'), hp: questEl.querySelector('.q-hp i') };

const game = new Game(table);
const renderer = new Renderer(canvas, game);
const sfx = new Sfx();
sfx.profile = table.theme.audio || 'classic';
sfx.setEnabled(storage.get('pinball.sound') !== 'off');
sfx.musicEnabled = storage.get('pinball.music') !== 'off';
const haptics = new Haptics();
haptics.enabled = storage.get('pinball.haptics') !== 'off';
const debug = DEBUG ? createDebug(game) : null;
renderer.debug = debug;
// reduced effects: the saved choice, else the system's "reduce motion" setting
function setReduceFx(on) { renderer.reduceFx = on; art.level = on ? FEEL.reduced.art : 1; document.body.classList.toggle('calm', on); }
{ const v = storage.get('pinball.reducefx'); setReduceFx(v === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : v === 'on'); }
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
if (table.theme.samples) sfx.preloadClips(Object.fromEntries(Object.entries(table.theme.samples).map(([k, u]) => ['sfx:' + k, u])));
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
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const yesterdayKey = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
// Daily streak: days in a row with at least one daily challenge done
const streakKey = () => `pinball.streak.${table.id}`;
const readStreak = () => { try { const s = JSON.parse(storage.get(streakKey()) || 'null'); return s && typeof s.last === 'string' && s.n > 0 ? s : null; } catch (e) { return null; } };
function streakDays() { const s = readStreak(); return s && (s.last === todayKey() || s.last === yesterdayKey()) ? s.n : 0; }
function bumpStreak() {
  const s = readStreak(), today = todayKey();
  if (s && s.last === today) return { n: s.n, extended: false };
  const n = s && s.last === yesterdayKey() ? s.n + 1 : 1;
  storage.set(streakKey(), JSON.stringify({ last: today, n }));
  return { n, extended: true };
}

// Top-5 high scores with initials (one list per mode)
const topKey = (m) => `pinball.top.${table.id}${m === 'tournament' ? '.t' : ''}`;
const cleanName = (n) => String(n || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
function topList(m) {
  let l = null;
  try { l = JSON.parse(storage.get(topKey(m)) || 'null'); } catch (e) { l = null; }
  if (!Array.isArray(l)) l = [];
  return l.filter((e) => e && Number.isFinite(e.s) && e.s > 0).map((e) => ({ n: cleanName(e.n) || '---', s: e.s })).sort((a, b) => b.s - a.s).slice(0, 5);
}
// Older saves only kept one high score: move it into the list once, at boot (before a game can overwrite it)
for (const m of ['casual', 'tournament']) {
  if (storage.get(topKey(m)) !== null) continue;
  const hs = Number(storage.get(`pinball.hs.${table.id}${m === 'tournament' ? '.t' : ''}`) || 0);
  storage.set(topKey(m), JSON.stringify(hs > 0 ? [{ n: '---', s: hs }] : []));
}
const qualifies = (m, sc) => { const l = topList(m); return sc > 0 && (l.length < 5 || sc > l[l.length - 1].s); };
function addTop(m, n, sc) {
  const l = topList(m), e = { n, s: sc };
  l.push(e); l.sort((a, b) => b.s - a.s);
  storage.set(topKey(m), JSON.stringify(l.slice(0, 5)));
  return l.indexOf(e);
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
      const st = bumpStreak();
      // queued at high priority: several finishing together show one after another
      const sub = (c.en || c.text) + (st.extended && st.n > 1 ? ` · 🔥 ${st.n}-DAY STREAK` : '');
      showMessage('DAILY CHALLENGE ✓', true, 2.2, { prio: 2, sub, subDir: c.en ? 'ltr' : 'rtl' });
      sfx.play('big');
    }
  }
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
    const d = Math.max(44, r * 2 * s);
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
  const ballKey = `${game.current}:${game.ballNumber}:${game.mode}:${game.playerCount}`;
  if (ballKey !== shownBall) {
    shownBall = ballKey;
    hud.ball.textContent = `${Math.min(game.ballNumber, game.totalBalls)}/${game.totalBalls}`;
    hud.scoreLbl.textContent = game.playerCount > 1 ? `PLAYER ${game.current + 1}` : game.tournament ? 'TOURNAMENT' : 'SCORE';
  }
  const lvl = Math.min(1, game.tilt / (table.nudge?.tiltLimit ?? 3.2)), lvlS = lvl.toFixed(2);
  if (lvlS !== shownTilt) { shownTilt = lvlS; tiltEl.style.setProperty('--lvl', lvlS); } // no style write per frame
  tiltEl.classList.toggle('show', lvl > 0.05 || game.tilted);
  updateQuest();
  launchBtn.classList.toggle('ready', game.state === 'playing' && !!game.plungerBall && !game.plungerBall.auto);
}

let shownQuest = '', shownCombo = -1, shownHp = -1, intensity = -1;
// a wrapped quest line breaks only after a " · ", never inside a counter ("RAMPS 0/3") or before a separator
const questLine = (t) => t.replace(/ (\d+\/\d+)/g, '\u00a0$1').replace(/ · /g, '\u00a0· ');
function updateQuest() {
  const st = game.state === 'playing' && table.status ? table.status(game, game.rules) : null;
  const key = st ? st.text + '|' + st.tone : '';
  if (key !== shownQuest) {
    shownQuest = key;
    questEl.className = st ? st.tone : 'hidden';
    if (st) quest.text.textContent = questLine(st.text);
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
    case 'flipper':
      sfx.play('flipper');
      if (coach?.step === 'flip') { coach.seen.add(d.side); if (coach.seen.size === 2) coachShow('aim'); }
      break;
    case 'bumper': sfx.play('bumper'); break;
    case 'sling': sfx.play('sling'); break;
    case 'dropTarget': sfx.play('drop'); break;
    case 'standup': sfx.play('standup'); break;
    case 'lane': sfx.play('lane'); break;
    case 'launch':
      sfx.play('launch');
      if (game.ballSave >= game.ballSaveSeconds - 0.1) showMessage(`BALL SAVE ${game.ballSaveSeconds}s`, false, 1.4);
      if (coach?.step === 'launch') coachShow('flip');
      break;
    case 'ramp': if (coach?.step === 'aim' && d.id !== 'launch' && d.id !== 'well') coachDone(); if (d.id === 'well') { sfx.play('saucer'); break; } if (!d.silent) sfx.play('ramp'); sfx.play('land'); break;
    case 'rampEnter': sfx.play('clack'); break;
    case 'rampStop':
      if (d.event === 'bridgeBump') { if (!sfx.sample('thud', 0.55)) { sfx.play('wall'); sfx.play('standup'); } } // knocked on the raised bridge
      else if (d.event !== 'lowerBridge' && !table.theme.quietStops) sfx.play('saucer'); // (lowering plays the 'bridge' effect from the rules)
      break;
    case 'kickback': sfx.play('launch'); renderer.shake = 0.6; break;
    case 'kickbackLit': showMessage('KICKBACKS LIT'); sfx.play('lane'); break;
    case 'sfx':
      if (d.name === 'bridge') {
        if (!sfx.sample('chain', 0.8)) sfx.play('drop');
        if (!sfx.sample('thud', 0.9, 0.55)) setTimeout(() => { if (!game.paused) sfx.play('clack'); }, 450);
      } else if (!sfx.sample(d.name, d.name === 'roar' ? 0.9 : 0.75)) {
        const fb = table.theme.sampleFallback?.[d.name]; // not decoded yet (first seconds, slow network): a synth stand-in
        if (fb) sfx.play(fb);
      }
      break;
    case 'score': if (/JACKPOT|SLAIN|CRASHED/.test(d.label || '')) renderer.shake = Math.max(renderer.shake, /SUPER|SLAIN|CRASHED/.test(d.label) ? 1.3 : 0.8); break;
    case 'saucer': sfx.play('saucer'); break;
    case 'wallHit': sfx.play('wall'); break;
    case 'message': showMessage(d.text, d.big); if (d.big) sfx.play('big'); say(d.say); break;
    case 'bonus': showBonus(d); break;
    case 'ballAdded': sfx.play('launch'); break;
    case 'extraBall': sfx.play('big'); break;
    case 'shootAgain': showMessage('SHOOT AGAIN!', true, 2); say('Shoot again!'); break;
    case 'start': hideBonus(); sfx.startMusic(); coachShow(coachOn ? 'launch' : null); break;
    case 'resumed': hideBonus(); sfx.startMusic(); coachShow(null); break;
    case 'nudge': renderer.shake = 1; sfx.play('nudge'); break;
    case 'tiltWarning': showMessage('DANGER!', true, 1); say('Danger!'); break;
    case 'tilt': showMessage('TILT', true, 3); sfx.play('tilt'); renderer.shake = 1.5; say('Tilt!'); break;
    case 'ballSaved': showMessage('BALL SAVED', true); say('Ball saved'); break;
    case 'drain': sfx.play('drain'); if (!game.tilted) showMessage('BALL LOST'); break;
    case 'newBall': if (game.state === 'playing') showMessage((d.players > 1 ? `PLAYER ${d.player} · ` : '') + 'BALL ' + d.ball, d.players > 1, 1.6); break;
    case 'gameOver': { const rec = recordScores(d); coachShow(null); setTimeout(() => showGameOver(d, rec), 600); } say('Game over'); break;
  }
});

// ---------- feel: vibration and hit-stop (values in engine/feel.js) ----------
let freeze = 0; // seconds the table stays frozen after a big hit
function feel(name) {
  if (FEEL.haptic[name]) haptics.pulse(FEEL.haptic[name]);
  if (FEEL.hitStop.on && FEEL.hitStop[name]) freeze = Math.max(freeze, FEEL.hitStop[name]);
}
game.on((type, d) => {
  if (type === 'score') { if (/JACKPOT|SLAIN|CRASHED/.test(d.label || '')) feel(/SUPER|SLAIN|CRASHED/.test(d.label) ? 'super' : 'jackpot'); }
  else if (type === 'message') { if (/MULTIBALL!$/.test(d.text)) feel('multiball'); }
  else feel(type);
});

// ---------- first-game tutorial (coach marks; touches pass through to the table) ----------
const coachEl = document.createElement('div');
coachEl.id = 'coach'; coachEl.className = 'hidden'; coachEl.setAttribute('aria-live', 'polite');
stage.appendChild(coachEl);
// each game has its own tutorial (Dragon & Castle keeps the key it always had)
const coachKey = table.id === 'dragon-castle' ? 'pinball.coach' : `pinball.coach.${table.id}`;
let coachOn = storage.get(coachKey) !== 'off';
let coach = null; // { step, t, seen }
const COACH = {
  launch: { he: 'החזיקו את LAUNCH ושחררו. ככל שמחזיקים יותר, השיגור חזק יותר', en: 'HOLD LAUNCH · RELEASE', at: 'at-launch', max: 0 },
  flip: { he: 'נגיעה בצד שמאל או ימין של המסך מפעילה את הפליפר. אפשר את שניהם יחד', en: '◀ TAP LEFT · TAP RIGHT ▶', at: 'at-flip', max: 9 },
  aim: { he: UI.coachAim?.he || 'כוונו לרמפות שמהבהבות. השורה למעלה אומרת מה המטרה הבאה', en: UI.coachAim?.en || 'SHOOT THE GLOWING RAMPS', at: 'at-top', max: 8 },
};
function coachShow(step) {
  coach = step ? { step, t: 0, seen: new Set() } : null;
  if (!step) { coachEl.className = 'hidden'; return; }
  const c = COACH[step];
  coachEl.className = 'show ' + c.at;
  coachEl.innerHTML = `<b dir="rtl" lang="he">${c.he}</b><small>${c.en}</small>`;
}
function coachDone() { coachShow(null); coachOn = false; storage.set(coachKey, 'off'); }
function coachTick(dt) {
  if (!coach) return;
  coach.t += dt;
  const c = COACH[coach.step];
  if (c.max && coach.t > c.max) { if (coach.step === 'flip') coachShow('aim'); else coachDone(); }
}

// ---------- overlays ----------
function openOverlay(html) {
  overlay.innerHTML = html;
  overlay.classList.remove('hidden');
  input.enabled = false;
  input.releaseAll();
  overlay.querySelectorAll('[data-act]').forEach((b) => { b.addEventListener('click', (e) => { e.stopPropagation(); sfx.unlock(); actions[b.dataset.act](); }); });
}
function closeOverlay() {
  overlay.classList.add('hidden'); input.enabled = true;
  if (overlay.contains(document.activeElement)) document.activeElement.blur(); // hidden focus would eat keys
}

const help = UI.help ? `<div class="help" dir="rtl" lang="he">${UI.help}</div>` : `
  <div class="help" dir="rtl" lang="he">
    <div><b>פליפר שמאל/ימין</b> — נגיעה בחצי השמאלי/הימני של המסך (אפשר את שניהם יחד)</div>
    <div><b>שיגור</b> — החזקה על LAUNCH (או על הצד הימני) ושחרור. ככל שמחזיקים יותר, השיגור חזק יותר</div>
    <div><b>Nudge</b> — החלקה מהירה של אצבע כלפי מעלה. יותר מדי = TILT</div>
    <div><b>Pass &amp; Play</b> — עד 4 שחקנים על אותו אייפון, מתחלפים בכל כדור</div>
    <div><b>מצלמה</b> — כפתור המצלמה מחליף בין קלאסי, 3D ומעקב</div>
    <div><b>המסע</b> — ⚔ פרצו את השערים (זריקות לרמפות) ← 🌉 ירו ל-DRAWBRIDGE כדי להוריד את הגשר ← 🏰 נעלו 2 כדורים בטירה (הם נופלים לבאר) ← הזריקה השלישית מפעילה <b>Multiball</b> (Jackpot בטירה, Super Jackpot ב-Dragon Loop) ← 🐉 הביסו את הדרקון ← מהדרקון השני והלאה: 💰 <b>Dragon's Hoard</b>. במולטיבול: השלימו את F-I-R כדי להדליק <b>Add-a-Ball</b> בטירה</div>
    <div><b>Tournament</b> — Ball save של 8 שניות, ה-Kickbacks נדלקים מחדש רק בהשלמת F-I-R, וטבלת שיאים נפרדת</div>
    <div><b>קומבו</b> — זריקות רצופות תוך 4 שניות, הפרס גדל בריבוע (עד 90,000).<b> רצף יומי</b> — כל יום עם אתגר יומי שהושלם. <b>Extra Ball</b> נדלק בטירה אחרי ניצחון על הדרקון או 5 לולאות</div>
  </div>`;

// ---------- menus (same structure as Neon Skyline / Golden Hoard / Haunted Manor) ----------
// Base screens (start, pause, game over) are redrawn by `base`; sub-screens (settings, rules,
// high scores, players, progress) return to it with the back button.
let base = () => showStart();
let restartArmed = null, armT = 0; // restart waits for a second tap when there is a score to lose
let resumeT = 0;                   // 3-2-1 countdown before the ball moves again after a pause
const countEl = document.createElement('div');
countEl.id = 'resumeCount'; countEl.setAttribute('aria-hidden', 'true');
stage.appendChild(countEl);

function menuHtml(cls, title, body, back = false) {
  return `<div class="menu scroll ${cls}" role="document">${title}${body}${back ? '<button type="button" class="back" data-act="back">חזרה</button>' : ''}</div>`;
}
const head = (t) => `<h2 class="mhead">${t}</h2>`;
const bigBtn = (act, label) => `<button type="button" class="big" data-act="${act}">${label}</button>`;
const mBtn = (act, label, cls = '') => `<button type="button" class="${cls}" data-act="${act}">${label}</button>`;
const row2 = (...b) => `<div class="row2">${b.join('')}</div>`;
const modeName = (m) => (m === 'tournament' ? 'טורניר' : 'רגיל');
const bestOf = (m) => Math.max(topList(m)[0]?.s || 0, Number(storage.get(`pinball.hs.${table.id}${m === 'tournament' ? '.t' : ''}`)) || 0);

function openMenu(html) {
  disarm();
  openOverlay(html);
  // menus that open by themselves while the thumbs are on the flippers ignore taps for a moment
  if (overlay.querySelector('.menu.auto')) { overlay.classList.add('arming'); setTimeout(() => overlay.classList.remove('arming'), 450); }
}
function disarm() {
  clearTimeout(armT);
  if (restartArmed) { restartArmed.b.textContent = restartArmed.label; restartArmed.b.classList.remove('confirm'); }
  restartArmed = null;
}
/** true when the action may go on; otherwise the button asks for a second tap */
function confirmed(act) {
  const again = restartArmed?.act === act;
  disarm();
  if (again || game.state !== 'playing' || !game.players.some((p) => p.score > 0)) return true;
  const b = overlay.querySelector(`[data-act=${act}]`);
  restartArmed = { act, b, label: b.textContent };
  b.textContent = 'המשחק יימחק. לחצו שוב לאישור'; b.classList.add('confirm');
  armT = setTimeout(disarm, 3500);
  return false;
}
// ---- the game in progress is saved (every 2 s, on pause, on leaving), and offered on the start screen ----
let saveT = 0;
function autosave(force) {
  if (game.state !== 'playing' || !game.players.some((p) => p.score > 0)) return;
  const now = performance.now();
  if (!force && now - saveT < 2000) return;
  saveT = now; writeSave(game);
}
game.on((type) => {
  if (type === 'launch' || type === 'drain' || type === 'tilt' || type === 'newBall') saveT = -1e9; // a used ball is saved at once
  else if (type === 'start' || type === 'gameOver') clearSave(table);
});
window.addEventListener('pagehide', () => autosave(true));
// left after the last ball: nothing to continue, but the score still counts
{
  const s = readSave(table);
  if (s && !resumePoint(s, table.balls ?? 3)) {
    for (const p of s.players) if (qualifies(s.mode, p.score)) addTop(s.mode, s.players.length === 1 ? cleanName(storage.get('pinball.initials')) || '---' : '---', p.score);
    const k = `pinball.hs.${table.id}${s.mode === 'tournament' ? '.t' : ''}`, best = Math.max(...s.players.map((p) => p.score));
    if (best > (Number(storage.get(k)) || 0)) storage.set(k, String(best));
    clearSave(table);
  }
}
/** What "continue" would open: the paused game behind the menu, or the saved one. */
function resumable() {
  if (game.state === 'playing') return { live: true, players: game.players, current: game.current };
  const s = readSave(table);
  return s && resumePoint(s, table.balls ?? 3);
}
function resumeSaved() {
  if (game.state === 'playing') { resume(); return; }
  const s = readSave(table);
  stopCount(); disarm(); closeOverlay(); stopAnnouncements(); clearMessages(); sfx.unlock(); sfx.setMusicPaused(false);
  freeze = 0;
  if (!s || !game.restore(s)) { showStart(); return; }
  autosave(true);
}

function newGame(welcome) {
  freeze = 0;
  stopCount(); disarm(); closeOverlay(); stopAnnouncements(); clearMessages(); sfx.unlock(); sfx.setMusicPaused(false);
  game.start(playerCount, { mode });
  if (welcome) setTimeout(() => say(MENU.welcome), 300);
}
function stopCount() { clearTimeout(resumeT); resumeT = 0; countEl.classList.remove('show'); }
function unpause() { stopCount(); game.paused = false; sfx.setMusicPaused(false); }
// back into a moving ball: a short 3-2-1 first. A ball that waits for LAUNCH needs none.
function resume() {
  disarm(); closeOverlay();
  if (!game.balls.length || (game.plungerBall && game.balls.length === 1)) { unpause(); return; }
  let n = 3;
  const beat = () => {
    if (!n) { unpause(); return; }
    countEl.textContent = n--; countEl.classList.remove('show'); void countEl.offsetWidth; countEl.classList.add('show');
    resumeT = setTimeout(beat, 400);
  };
  beat();
}

const actions = {
  start: () => newGame(true),
  again: () => newGame(false),
  restart: () => { if (confirmed('restart')) newGame(false); },
  menu: () => { autosave(true); stopAnnouncements(); clearMessages(); showStart(); }, // the game stays open behind the menu
  resumeSaved, resume, back: () => base(),
  settings: () => showSettings(), rules: () => showRules(), scores: () => showScores(), players: () => showPlayers(), progress: () => showProgress(),
  p1: () => setPlayers(1), p2: () => setPlayers(2), p3: () => setPlayers(3), p4: () => setPlayers(4),
  casual: () => setMode('casual'), tournament: () => setMode('tournament'),
  coach: () => { coachOn = !coachOn; storage.set(coachKey, coachOn ? 'on' : 'off'); if (!coachOn) coachShow(null); refreshToggles(); },
  sound: () => {
    sfx.setEnabled(!sfx.enabled); storage.set('pinball.sound', sfx.enabled ? 'on' : 'off');
    if (!sfx.enabled) window.speechSynthesis?.cancel();
    refreshToggles();
  },
  music: () => { sfx.musicEnabled = !sfx.musicEnabled; storage.set('pinball.music', sfx.musicEnabled ? 'on' : 'off'); refreshToggles(); },
  voice: () => {
    voiceOn = !voiceOn; storage.set('pinball.voice', voiceOn ? 'on' : 'off');
    if (!voiceOn) { sfx.stopVoice(); window.speechSynthesis?.cancel(); }
    refreshToggles();
    say(voiceOn ? 'Voice on' : '');
  },
  haptics: () => { haptics.enabled = !haptics.enabled; storage.set('pinball.haptics', haptics.enabled ? 'on' : 'off'); haptics.pulse('medium'); refreshToggles(); },
  calm: () => { setReduceFx(!renderer.reduceFx); storage.set('pinball.reducefx', renderer.reduceFx ? 'on' : 'off'); refreshToggles(); },
  camera: () => { camIndex = (camIndex + 1) % CAMERA_MODES.length; applyCamera(); refreshToggles(); },
};

// ---- settings: real switches. Music and the announcer are dimmed while all sound is off ----
const CAMERA_HE = { flat: 'קלאסי', tilt: '3D', follow: 'מעקב' };
const TOGGLES = [
  ['sound', '🔊 כל הצלילים', () => sfx.enabled], ['music', '🎵 מוזיקה', () => sfx.musicEnabled], ['voice', '🗣 קריין', () => voiceOn],
  ['haptics', '📳 רטט', () => haptics.enabled], ['calm', '🌙 אפקטים מופחתים (פחות הבזקים)', () => renderer.reduceFx],
  ['coach', '💡 הדרכה בתחילת משחק', () => coachOn],
];
function refreshToggles() {
  for (const [act, , on] of TOGGLES) {
    const b = overlay.querySelector(`.tg[data-act=${act}]`); if (!b) return;
    b.classList.toggle('on', on()); b.setAttribute('aria-checked', String(on()));
    b.classList.toggle('muted', (act === 'music' || act === 'voice') && !sfx.enabled);
  }
  overlay.querySelector('#camName').textContent = CAMERA_HE[CAMERA_MODES[camIndex]];
}
function showSettings() {
  openMenu(menuHtml('', head('הגדרות'), `
    <div class="toggles">
      ${TOGGLES.map(([act, label]) => `<button type="button" class="tg" role="switch" data-act="${act}"><span>${label}</span><b></b></button>`).join('')}
      <button type="button" class="tg" data-act="camera"><span>🎥 מצלמה</span><b id="camName"></b></button>
    </div>
    <div class="note">באייפון: מתג השקט בצד המכשיר משתיק את צלילי הדפדפן.</div>
    <div class="note ver" dir="ltr">${MENU.title.join(' ')} Pinball · v${VERSION}</div>`, true));
  refreshToggles();
}
function showRules() { openMenu(menuHtml('', head('חוקי השולחן'), help, true)); }

// ---- players and mode ----
let playerCount = Math.min(4, Math.max(1, Number(storage.get('pinball.players')) || 1));
// Game mode: casual, or tournament (8 s ball save, kickbacks re-lit only by the top lanes, own high scores)
let mode = storage.get('pinball.mode') === 'tournament' ? 'tournament' : 'casual';
function setPlayers(n) { playerCount = n; storage.set('pinball.players', String(n)); markChips(); }
function setMode(m) { mode = m; storage.set('pinball.mode', m); markChips(); }
function markChips() {
  overlay.querySelectorAll('.chip').forEach((c) => {
    const on = c.dataset.act === 'p' + playerCount || c.dataset.act === mode;
    c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on));
  });
}
function showPlayers() {
  openMenu(menuHtml('', head('שחקנים ומצב'), `
    <h4 class="sect">כמה שחקנים</h4>
    <div class="chips">${[1, 2, 3, 4].map((n) => `<button type="button" class="chip" data-act="p${n}" aria-label="${n} שחקנים">${n}</button>`).join('')}</div>
    <div class="note">עד 4 שחקנים על אותו אייפון, מתחלפים בכל כדור.</div>
    <h4 class="sect">מצב משחק</h4>
    <div class="chips two">${['casual', 'tournament'].map((m) => `<button type="button" class="chip" data-act="${m}">${modeName(m)}</button>`).join('')}</div>
    <div class="note">טורניר: Ball save של 8 שניות בלבד, וטבלת שיאים נפרדת.</div>`, true));
  markChips();
}

// ---- high scores ----
function topHtml(m, marks = []) {
  const l = topList(m);
  if (!l.length) return '<div class="note empty">עוד אין שיאים. שחקו כדי לקבוע את הראשון.</div>';
  return `<div class="top" dir="ltr">${l.map((e, i) => `<div class="${marks.includes(i) ? 'new' : ''}"><i>${i + 1}</i><span>${e.n}</span><b>${fmt(e.s)}</b></div>`).join('')}</div>`;
}
function showScores() {
  openMenu(menuHtml('', head('שיאים'), ['casual', 'tournament'].map((m) => `<h4 class="sect">משחק ${modeName(m)}</h4>${topHtml(m)}`).join(''), true));
}

// ---- daily challenges ----
const dailyLeft = () => { const done = dailyDone(), list = todaysChallenges(); return { done, list, n: list.filter((c) => done.includes(c.id)).length, next: list.find((c) => !done.includes(c.id)) }; };
function dailyCard() {
  const d = dailyLeft();
  if (!d.list.length) return '';
  return `<button type="button" class="dcard" data-act="progress"><b>🗓 אתגרי היום · <bdi>${d.n}/${d.list.length}</bdi>${streakDays() ? ` · 🔥 רצף ${streakDays()} ימים` : ''}</b><span>${d.next ? d.next.text : 'כל האתגרים הושלמו ✓'}</span></button>`;
}
function dailyList() {
  const d = dailyLeft();
  return `<ul class="missions">${d.list.map((c) => { const ok = d.done.includes(c.id); return `<li class="${ok ? 'done' : ''}"><i>${ok ? '✓' : ''}</i><span>${c.text}</span></li>`; }).join('')}</ul>`;
}
function showProgress() {
  const d = dailyLeft(), n = streakDays();
  openMenu(menuHtml('', head('התקדמות'), `
    <h4 class="sect">אתגרי היום <span><bdi>${d.n}/${d.list.length}</bdi></span></h4>${dailyList()}
    <h4 class="sect">רצף יומי</h4><div class="note">${n ? `🔥 ${n} ימים ברצף` : 'השלימו אתגר אחד ביום כדי להתחיל רצף.'}</div>
    <h4 class="sect">שיא אישי</h4>
    <div class="sheet stats">${['casual', 'tournament'].map((m) => `<div>${modeName(m)} <b>${bestOf(m) ? fmt(bestOf(m)) : '—'}</b></div>`).join('')}</div>`, true));
}

// ---- start / pause / game over ----
function showStart() {
  base = showStart;
  const saved = resumable(), sp = saved?.players[saved.current], savedP = saved?.players.length > 1 ? `שחקן ${saved.current + 1} · ` : '';
  const best = bestOf(mode);
  const setup = playerCount > 1 || mode !== 'casual' ? [playerCount > 1 ? `${playerCount} שחקנים` : 'שחקן 1', ...(mode !== 'casual' ? [modeName(mode)] : [])].join(' · ') : 'שחקנים';
  openMenu(menuHtml('start', `<h1 class="mlogo" dir="ltr">${MENU.title[0]}<span>${MENU.title[1]}</span></h1><div class="mtag" dir="ltr">${MENU.tag}</div>`, `
    ${best ? `<div class="hi">שיא אישי: ${fmt(best)}</div>` : ''}
    ${saved ? `${bigBtn('resumeSaved', `<span>המשך משחק ▶<small>${savedP}כדור ${sp.ball} · ${fmt(sp.score)} נקודות</small></span>`)}${mBtn('start', 'משחק חדש')}` : bigBtn('start', 'התחל משחק ▶')}
    ${dailyCard()}
    ${row2(mBtn('players', '👥 ' + setup), mBtn('progress', '🏅 התקדמות'))}
    ${row2(mBtn('scores', '🏆 שיאים'), mBtn('rules', '📜 חוקים'))}
    ${mBtn('settings', '⚙︎ הגדרות', 'ghost')}
    <details class="how"><summary>איך משחקים</summary><ul>${MENU.how.map((h) => `<li>${h}</li>`).join('')}</ul></details>`));
}
function pause() {
  stopCount();
  game.paused = true; sfx.setMusicPaused(true);
  autosave(true);
  showPause();
}
function showPause() {
  base = showPause;
  const best = Math.max(game.highScore, bestOf(game.mode));
  const info = [...(game.playerCount > 1 ? [`שחקן ${game.current + 1}`] : []), `כדור ${Math.min(game.ballNumber, game.totalBalls)} מתוך ${game.totalBalls}`,
    ...(game.tournament ? ['טורניר'] : []), ...(best ? [`שיא אישי: ${fmt(best)}`] : [])];
  openMenu(menuHtml('', head('הפסקה'), `
    <div class="pscore">${fmt(game.score)}</div>
    <div class="hi info">${info.join(' · ')}</div>
    ${bigBtn('resume', 'המשך משחק ▶')}
    ${mBtn('restart', '↻ התחל מחדש')}
    ${row2(mBtn('scores', '🏆 שיאים'), mBtn('rules', '📜 חוקים'))}
    ${row2(mBtn('settings', '⚙︎ הגדרות', 'ghost'), mBtn('menu', 'תפריט ראשי', 'ghost'))}`));
}
// Game over: the scores enter the top 5 at once (leaving the page can't lose them); then every player
// who made it types initials, best score first.
function recordScores(d) {
  const m = d.mode || 'casual', prevBest = topList(m)[0]?.s || 0, marks = [], entries = [];
  const name = d.scores.length === 1 ? cleanName(storage.get('pinball.initials')) || '---' : '---'; // until typed
  for (const q of d.scores.map((sc, i) => ({ sc, i })).sort((a, b) => b.sc - a.sc)) {
    if (!qualifies(m, q.sc)) continue;
    const at = addTop(m, name, q.sc); // lower scores go in below, so earlier places don't move
    marks.push(at); entries.push({ ...q, at });
  }
  return { m, prevBest, marks, entries };
}
function nameTop(m, at, n) { const l = topList(m); if (l[at]) { l[at].n = n; storage.set(topKey(m), JSON.stringify(l)); } }
function showGameOver(d, { m, prevBest, marks, entries }) {
  const next = () => {
    const q = entries.shift();
    if (!q) return showFinal(d, m, marks, prevBest);
    promptInitials(q, d.scores.length > 1, (name) => { nameTop(m, q.at, name); next(); });
  };
  next();
}
function promptInitials(q, multi, done) {
  let saved = false;
  actions.saveInitials = () => {
    if (saved) return; saved = true;
    const el = overlay.querySelector('#initials');
    const name = cleanName(el?.value) || 'AAA';
    storage.set('pinball.initials', name);
    el?.blur();
    done(name);
  };
  openMenu(menuHtml('auto', head('נכנסת לטבלת השיאים!'), `
    ${multi ? `<div class="hi">שחקן ${q.i + 1}</div>` : ''}
    <div class="final">${fmt(q.sc)}</div>
    <label class="note mid" for="initials">ראשי תיבות (עד 3 אותיות באנגלית)</label>
    <input id="initials" class="initials" dir="ltr" maxlength="3" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false"
      enterkeyhint="done" placeholder="AAA" value="${cleanName(storage.get('pinball.initials'))}">
    ${bigBtn('saveInitials', 'שמור')}`));
  const el = overlay.querySelector('#initials');
  el.addEventListener('input', () => { const v = cleanName(el.value); if (v !== el.value) el.value = v; });
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); actions.saveInitials(); } });
}
function showFinal(d, m, marks, prevBest) {
  const show = () => {
    base = show;
    const st = d.scores.length === 1 ? game.rules?.stats : null, best = bestOf(m);
    openMenu(menuHtml(marks.length ? '' : 'auto', head('סוף המשחק'), `
      ${d.scores.length > 1
        ? `<div class="scores">${d.scores.map((sc, i) => `<div class="${sc === d.score ? 'win' : ''}"><span>שחקן ${i + 1}</span><b>${fmt(sc)}</b></div>`).join('')}</div>`
        : `<div class="final">${fmt(d.score)}</div>`}
      ${d.isNew ? '<div class="badge">★ שיא חדש! ★</div>' : ''}
      ${d.isNew ? (prevBest ? `<div class="hi">השיא הקודם: ${fmt(prevBest)}</div>` : '') : best ? `<div class="hi">שיא אישי: ${fmt(best)}</div>` : ''}
      ${bigBtn('again', 'שחק שוב ▶')}
      ${dailyCard()}
      <div class="sheet">
        ${st ? `<h4 class="sect">סיכום המשחק</h4><div class="stats">${MENU.stats.map(([label, k]) => `<div>${label} <b>${fmt(st[k] ?? 0)}</b></div>`).join('')}</div>` : ''}
        <h4 class="sect">השיאים שלך${m === 'tournament' ? ' · טורניר' : ''}</h4>${topHtml(m, marks)}
      </div>
      ${row2(mBtn('progress', '🏅 התקדמות'), mBtn('menu', 'תפריט ראשי', 'ghost'))}`));
  };
  show();
}

const landscape = matchMedia('(orientation: landscape) and (max-height: 500px)');
const onOrient = () => { if (landscape.matches && game.state === 'playing' && (!game.paused || resumeT)) pause(); };
landscape.addEventListener ? landscape.addEventListener('change', onOrient) : landscape.addListener(onOrient);

document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing' && (!game.paused || resumeT)) pause(); });

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (debug) dt = debug.time(dt);
  if (game.state === 'playing') {
    if (freeze > 0 && !game.paused) freeze -= dt; else game.update(dt);
    if (!game.paused) { checkDaily(dt); coachTick(dt); autosave(); }
  }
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
    renderer.overlayImages = await Promise.all((skin.overlays || []).map((o) => new Promise((res) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = o.image;
    })));
  }
  resize();
  // Wait (briefly) for the display font so table labels use it.
  try {
    await Promise.race([document.fonts.load(`900 20px ${UI.font}`), new Promise((r) => setTimeout(r, 1500))]);
    if (document.fonts.check(`900 20px ${UI.font}`)) renderer.rebuild();
  } catch (e) { /* ignore */ }
  showStart();
  requestAnimationFrame(frame);
}
boot();
window.__pinball = { game, renderer, input, sfx }; // handy for debugging
