// Bootstraps the generic engine with a table from the registry (?table=<id>)
// and runs the UI shell: HUD, menus, settings, table selector, rules,
// end-of-ball bonus summary and game-over screen.
import { Game } from './engine/game.js';
import { Renderer } from './engine/renderer.js';
import { Input } from './engine/input.js';
import { Sfx } from './engine/audio.js';
import { Haptics } from './engine/haptics.js';
import { DotMatrix } from './engine/dmd.js';
import { TABLES, DEFAULT_TABLE, CATALOG, resolveTable, myTables } from './tables/index.js';
import { customStore, validDef, slugify, CUSTOM_PREFIX, LIMITS } from './engine/custom.js';
import { store } from './engine/store.js';
import { loadAssets } from './engine/assets.js';
import { FEEL } from './engine/config.js';
import { VERSION } from './engine/version.js';
import { Recorder, RECORD_HZ } from './engine/recorder.js';
import { TUNE_PARAMS, TUNE_DEFAULTS, loadTune, saveTune, applyTune } from './engine/tuning.js';
import { Progress } from './engine/progress.js';
import { DEBUG } from './engine/config.js';

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (n) => n.toLocaleString('en-US');
const params = new URLSearchParams(location.search);
const wanted = params.get('table');
const table = resolveTable(wanted) || resolveTable(store.get('pb-table')) || TABLES[DEFAULT_TABLE];
const tableMissing = !!wanted && wanted !== table.id;   // e.g. a challenge link for a table made on another phone
store.set('pb-table', table.id);

// pinch-zoom is allowed while a menu is open (reading), locked again while playing
const viewport = document.querySelector('meta[name=viewport]');
const VP_LOCK = viewport?.content || '', VP_FREE = 'width=device-width, initial-scale=1, viewport-fit=cover';
let zoomable = false;
function setZoomable(on) {
  if (on === zoomable || !viewport) return; zoomable = on;
  viewport.setAttribute('content', on ? VP_FREE : VP_LOCK);   // re-locking also resets any zoom on iOS
}
// shared state used by several sections below (declared first: no use before definition)
let challenge = null;                                            // challenge from a friend's link
let bonusTimers = [];                                            // end-of-ball bonus count-up timers
const clip = { rec: null, blob: null, url: null, ret: null };    // the clip being recorded / shown
let restartArmed = 0;                                            // pause menu: "restart" waits for a second tap
let resumeT = 0;                                                 // countdown before the ball moves again after a pause
// open another table: remember it first, so it also opens where the page address can't
// carry ?table= (e.g. inside the Claude app, where query strings are dropped)
function goTable(id) { store.set('pb-table', id); location.search = '?table=' + encodeURIComponent(id); }
// The tab that last started/resumed a game owns the save slot (see autosave): it writes its id
// to an owner key, and any other open tab of the same table stops writing or clearing the slot.
const TAB_ID = Math.random().toString(36).slice(2, 10);
const OWNER_KEY = 'pb-save-owner-' + table.id;
const claimSave = () => store.set(OWNER_KEY, TAB_ID);
const ownsSave = () => { const o = store.get(OWNER_KEY); return !o || o === TAB_ID; };

// --- block every iOS gesture that would scroll / zoom the page ----------------
for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(ev, (e) => { if (!zoomable) e.preventDefault(); }, { passive: false });
document.addEventListener('touchmove', (e) => { if (!zoomable && !e.target.closest('.scroll, .panel')) e.preventDefault(); }, { passive: false });
setZoomable($('overlay').classList.contains('show'));
document.addEventListener('contextmenu', (e) => e.preventDefault());

// --- services + saved preferences ---------------------------------------------
const sfx = new Sfx();
sfx.enabled = store.get('pb-sound') !== '0';
// reduced effects: saved choice, else the system's "reduce motion" setting
const fxPref = store.get('pb-reducefx');
sfx.musicOn = store.get('pb-music') !== '0';
sfx.voiceOn = store.get('pb-voice') !== null ? store.get('pb-voice') !== '0' : FEEL.voice.on;
if (table.voice) sfx.loadClips(table.voice);
const haptics = new Haptics();
haptics.enabled = store.get('pb-haptics') !== '0';
const stage = $('stage');
let game;
const input = new Input(stage, {
  onNudge: (d) => game.nudge(d),
  onPause: () => { const p = currentPanel(); if (p === 'pausePanel') resume(); else if (!p) pause(); },   // Esc / P
  onFirstTouch: () => sfx.unlock(),
  onPress: () => { if (game.state === 'play' && !game.paused && !game.tilted) haptics.pulse('light'); },
});
game = new Game(table, { sfx, input, haptics });
game.reduceFx = fxPref ? fxPref === '1' : matchMedia('(prefers-reduced-motion: reduce)').matches;
document.body.classList.toggle('calm', game.reduceFx);   // menus and HUD follow the reduced-effects switch too
const renderer = new Renderer($('pf'), stage, game);
const recorder = new Recorder(6);
const progress = new Progress(table);
let tune = loadTune(table.id);
game.onBuilt = (g) => applyTune(g, tune);
applyTune(game, tune);   // the constructor built the table before the hook existed
const dmd = new DotMatrix($('dmd'), { color: table.theme.led });

document.title = table.name + ' Pinball';
const brand = table.brand || { line1: table.name, line2: '', tag: table.subtitle };
$('brandLogo').innerHTML = `${esc(brand.line1)}<br><span>${esc(brand.line2)}</span>`;
$('brandTag').textContent = brand.tag || '';
document.body.dataset.table = table.custom ? 'time-garden' : table.id;   // editor tables share the Time Garden menu skin
// player mode hides the creator tools (issue report, feel tuning, table editor)
let creator = store.get('pb-creator') === '1';
document.body.classList.toggle('creator', creator);
document.documentElement.style.setProperty('--accent', table.theme.accent || '#ff6a2a');
input.launchEl = $('launchBtn');
$('versionText').textContent = table.name + ' Pinball · v' + VERSION;
$('helpList').innerHTML = (table.help || []).map((h) => `<li>${esc(h)}</li>`).join('');
$('rulesList').innerHTML = (table.rulesSheet || []).map(([h, p]) => `<h4>${esc(h)}</h4><p>${esc(p)}</p>`).join('') || (table.help || []).map((h) => `<p>${esc(h)}</p>`).join('');

// --- HUD frame ---------------------------------------------------------------
function drawHudFrame() {
  const F = table.hud.frame, hud = $('hud');
  if (F) {
    // phones: the full width. Wide screens: at most a fifth of the height, the rest belongs to the table
    const k = Math.min(hud.parentElement.clientWidth / F.w, Math.max(110, innerHeight * 0.2) / F.h), [x0, y0, x1, y1] = F.display;
    hud.style.width = F.w * k + 'px';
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
  for (const p of document.querySelectorAll('.panel')) { p.classList.toggle('show', p.id === id); p.setAttribute('aria-hidden', String(p.id !== id)); }
  $('overlay').classList.toggle('show', !!id);
  $('overlay').classList.toggle('light', light);
  input.enabled = !id;
  input.reset();
  setZoomable(!!id);
  if (id) { refreshMenu(); focusPanel($(id)); }
  // these two open by themselves while the thumbs are still on the flippers: ignore taps for a moment
  if (id === 'bonusPanel' || id === 'overPanel') { const p = $(id); p.classList.add('arming'); setTimeout(() => p.classList.remove('arming'), 450); }
}
// menus are dialogs: screen readers hear the title, keyboard focus moves into the panel
for (const p of document.querySelectorAll('.panel')) {
  p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
  const t = p.querySelector('.logo'); if (t) { t.id ||= p.id + 'Title'; p.setAttribute('aria-labelledby', t.id); }
}
function focusPanel(p) {
  const f = p.querySelector('button.big:not(.hidden), button:not(.hidden):not(.x)');
  if (f) try { f.focus({ preventScroll: true }); } catch { /* old browsers */ }
}
// buttons start with an emoji icon: give them a clean spoken label
for (const b of document.querySelectorAll('.panel button, .panel label.btn')) {
  const t = b.textContent.trim(), clean = t.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N})]+$/u, '').trim();
  if (clean && clean !== t && !b.hasAttribute('aria-label')) b.setAttribute('aria-label', clean);
}
// short spoken status for screen readers (ball / game over), not every score change
function say(text) { const el = $('srStatus'); if (el) { el.textContent = ''; setTimeout(() => { el.textContent = text; }, 50); } }
function back() { const prev = stack.pop(); showPanel(prev || null); }

function refreshMenu() {
  const set = (id, on, label) => {
    const el = $(id); el.classList.toggle('on', on); el.querySelector('b').textContent = label ?? (on ? 'פועל' : 'כבוי');
    if (label === undefined) { el.setAttribute('role', 'switch'); el.setAttribute('aria-checked', String(!!on)); }
  };
  set('tgMusic', sfx.musicOn); set('tgSfx', sfx.enabled); set('tgVoice', sfx.voiceOn); set('tgHaptics', haptics.enabled); set('tgShake', input.motion); set('tgFx', game.reduceFx);
  set('tgCam', true, CAMS[camIdx].label); set('tgCreator', creator);
  $('hiText').textContent = game.highScore ? 'שיא אישי: ' + fmt(game.highScore) : '';
  $('pauseScore').textContent = fmt(game.score);
  $('btnEndPractice').classList.toggle('hidden', !game.practice);
  $('pauseInfo').textContent = game.practice ? '' : 'כדור ' + Math.max(1, game.ballNo) + ' מתוך ' + (table.ballsPerGame || 3) + (game.highScore ? ' · שיא אישי: ' + fmt(game.highScore) : '');
  disarmRestart();
  refreshResume();
  renderDaily();
  renderMyTables();
  $('tableList').innerHTML = CATALOG.map((t) => `<button class="tcard ${t.id === table.id ? 'cur' : ''} ${t.available ? '' : 'soon'}" data-table="${esc(t.id)}">
      <i style="background:radial-gradient(circle at 35% 30%, #fff8, transparent 50%), ${esc(t.color)}"></i>
      <div><b>${esc(t.name)}</b><small>${esc(t.subtitle)}</small></div>
      <em>${t.id === table.id ? 'עכשיו' : t.available ? 'שחק' : 'בקרוב'}</em></button>`).join('');
}

const tap = (el, fn) => el.addEventListener('click', (e) => { e.preventDefault(); sfx.unlock(); sfx.play('ui'); fn(e); });
for (const b of document.querySelectorAll('[data-open]')) tap(b, () => showPanel(b.dataset.open, { push: true }));
for (const b of document.querySelectorAll('.panel .back')) tap(b, back);
// a game that is given up still counts for the record: the one on the table, or a saved one that will not be continued
function recordAbandoned() {
  const s = progress.saved;
  if (!game.practice && (game.state === 'play' || game.state === 'ballEnd')) game.recordScore();
  else if (s && s.table === table.id) game.recordScore(s);
}
function startGame() { recordAbandoned(); claimSave(); showPanel(null); progress.clearSave(); recorder.clear(); if (challenge) challenge.beaten = false; progress.resetGame(); game.newGame(); }
tap($('btnStart'), startGame);
tap($('btnAgain'), startGame);
tap($('btnMenu'), () => { game.state = 'attract'; showPanel('startPanel'); });
function pause() {
  if (resumeT) { stopCount(); showPanel('pausePanel'); return; }   // paused again during the countdown
  if (game.state !== 'play' || game.paused) return;
  game.paused = true; sfx.setPaused(true); showPanel('pausePanel');
}
function stopCount() { clearTimeout(resumeT); resumeT = 0; $('resumeCount').classList.remove('show'); }
function unpause() { stopCount(); game.paused = false; sfx.setPaused(false); }
// back into a moving ball: a short 3-2-1 first, so the thumbs are in place. A ball that waits for LAUNCH needs none.
function resume() {
  showPanel(null);
  if (game.ballInLane() || !game.balls.length) { unpause(); return; }
  const el = $('resumeCount'); let n = 3;
  const beat = () => {
    if (!n) { unpause(); return; }
    el.textContent = n--; el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    resumeT = setTimeout(beat, 400);
  };
  beat();
}
function disarmRestart() { clearTimeout(restartArmed); restartArmed = 0; $('btnRestart').classList.remove('confirm'); $('btnRestart').textContent = game.practice ? '↻ התחל אימון מחדש' : '↻ התחל מחדש'; }
tap($('btnPause'), pause);
tap($('btnResume'), resume);
tap($('btnRestart'), () => {
  if (!game.practice && game.score > 0 && !restartArmed) {   // one slip of the thumb must not erase a good game
    $('btnRestart').textContent = 'המשחק יימחק. לחצו שוב לאישור'; $('btnRestart').classList.add('confirm');
    restartArmed = setTimeout(disarmRestart, 3500);
    return;
  }
  game.paused = false; sfx.setPaused(false);
  if (game.practice) { const tg = game.practice.target; showPanel(null); recorder.clear(); game.newGame({ target: tg, hits: 0, tries: 0 }); }
  else startGame();
});
tap($('btnCam'), cycleCam);
tap($('tgCam'), () => { cycleCam(); refreshMenu(); });
tap($('tgFx'), () => { game.reduceFx = !game.reduceFx; store.set('pb-reducefx', game.reduceFx ? '1' : '0'); if (game.reduceFx) game.shakeAmt = 0; document.body.classList.toggle('calm', game.reduceFx); refreshMenu(); });
tap($('tgSfx'), () => { sfx.enabled = !sfx.enabled; store.set('pb-sound', sfx.enabled ? '1' : '0'); refreshMenu(); });
tap($('tgVoice'), () => { sfx.voiceOn = !sfx.voiceOn; store.set('pb-voice', sfx.voiceOn ? '1' : '0'); if (sfx.voiceOn) sfx.say('welcome', FEEL.voice.volume); refreshMenu(); });
tap($('tgMusic'), () => { sfx.musicOn = !sfx.musicOn; store.set('pb-music', sfx.musicOn ? '1' : '0'); refreshMenu(); });
tap($('tgHaptics'), () => { haptics.enabled = !haptics.enabled; store.set('pb-haptics', haptics.enabled ? '1' : '0'); if (haptics.enabled) haptics.pulse('medium'); refreshMenu(); });
tap($('tgCreator'), () => { creator = !creator; store.set('pb-creator', creator ? '1' : '0'); document.body.classList.toggle('creator', creator); refreshMenu(); });
tap($('tgShake'), async () => { if (input.motion) input.motion = false; else await input.enableMotion(); refreshMenu(); });
tap($('tableList'), (e) => {
  const card = e.target.closest('[data-table]'); if (!card) return;
  const t = CATALOG.find((c) => c.id === card.dataset.table);
  if (!t) return;
  if (!t.available) { card.querySelector('em').textContent = 'בקרוב!'; return; }
  if (t.id === table.id) { back(); return; }
  store.set('pb-table', t.id);
  goTable(t.id);
});

// --- mission / daily challenge toasts -------------------------------------------
let exQueue = [], exBusy = false;
function showExplain(ex) { exQueue.push(ex); if (!exBusy) nextExplain(); }
function nextExplain() {
  const ex = exQueue.shift(), el = $('explain');
  if (!ex) { exBusy = false; return; }
  exBusy = true;
  el.querySelector('b').textContent = ex.title; el.querySelector('span').textContent = ex.text;
  el.classList.toggle('mission', !!ex.mission); el.classList.add('show');
  setTimeout(() => { el.classList.remove('show'); setTimeout(nextExplain, 250); }, ex.mission ? 2400 : 2600);
}
progress.onMission = (m) => { sfx.play('ready'); showExplain({ title: '🏅 משימה הושלמה', text: m.text, mission: true }); };
progress.onLevel = (lv) => showExplain({ title: '🌟 כל המשימות הושלמו!', text: 'רמה ' + (lv + 1) + ': אותן משימות, יעדים גבוהים יותר', mission: true });
progress.onDaily = (d, streak) => { sfx.play('mult'); showExplain({ title: '🗓 אתגר היום הושלם!', text: d.text + (streak > 1 ? ' · 🔥 רצף ' + streak + ' ימים' : ''), mission: true }); };
game.onEvent = (name) => {
  const P = game.practice;
  if (P) {
    if (name === P.target.event) { P.hits++; sfx.play('ready'); toast('🎯 ' + P.hits + ' / ' + P.tries); }
    return;
  }
  progress.event(name);
};
tap($('btnExplainReset'), () => { coachStart(); $('btnExplainReset').textContent = '✓ הרמז יוצג בשיגור הבא'; setTimeout(() => { $('btnExplainReset').textContent = '💡 הצג שוב את רמז השיגור'; }, 2000); });

// --- first game: a hint beside LAUNCH until the first ball is launched ---------------------
let coachOn = false, coachKey = '';
function coachStart() { coachOn = true; }
if (store.get('pb-coach') !== '1' && !game.highScore) coachStart();
function coachUpdate(inLane) {
  if (!coachOn && !coachKey) return;
  const playing = coachOn && game.state === 'play' && !game.paused && !game.practice;
  if (playing && !inLane && coachKey) { coachOn = false; store.set('pb-coach', '1'); }
  const key = playing && inLane ? 'go' : '';
  if (key !== coachKey) { coachKey = key; $('coach').dataset.show = key; }
}

// --- practice mode ---------------------------------------------------------------------
const PT = table.practice?.targets || [];
$('practiceList').innerHTML = PT.map((t, i) => `<button class="tcard" data-pi="${i}"><div><b>${esc(t.name)}</b></div><em class="side ${t.flipper === 'L' ? 'l' : 'r'}">${esc(t.hint || '')}</em></button>`).join('') || '<p class="note">אין יעדי אימון לשולחן הזה</p>';
tap($('practiceList'), (e) => {
  const b = e.target.closest('[data-pi]'); if (!b) return;
  showPanel(null); recorder.clear();
  game.newGame({ target: PT[+b.dataset.pi], hits: 0, tries: 0 });
});
tap($('btnEndPractice'), () => { game.paused = false; sfx.setPaused(false); game.practice = null; game.state = 'attract'; game.world.balls.slice().forEach((b) => game.world.removeBall(b)); showPanel('startPanel'); });

// --- progress: missions + score history --------------------------------------------------
function sparkline(hist) {
  if (hist.length < 2) return '<div class="note">שחקו עוד משחקים כדי לראות גרף</div>';
  const h = hist.slice(-30), max = Math.max(...h.map((e) => e.s)) || 1, W = 300, H = 70;
  const pts = h.map((e, i) => [i / (h.length - 1) * W, H - 6 - e.s / max * (H - 12)]);
  const bi = Math.max(0, h.findIndex((e) => e.s === max));   // all zero: no game equals max
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polyline points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" />
    <circle cx="${pts[bi][0]}" cy="${pts[bi][1]}" r="4" /><circle class="last" cx="${pts[pts.length - 1][0]}" cy="${pts[pts.length - 1][1]}" r="3.5" /></svg>`;
}
function dailyHtml() {
  const d = progress.daily; if (!d) return '';
  return `<b>🗓 אתגר היום</b>${esc(d.text)} ${progress.dailyDone ? '<em>✓ הושלם</em>' : ''}${progress.streak ? ` <em>🔥 ${progress.streak}</em>` : ''}`;
}
function renderDaily() {
  const d = progress.daily, c = $('dailyCard');
  c.classList.toggle('hidden', !d);
  if (d) c.innerHTML = dailyHtml();
}
function renderProgress() {
  const vs = progress.views;
  $('streakText').textContent = progress.streak ? '🔥 ' + progress.streak + ' ימים ברצף' : '';
  $('dailyBox').innerHTML = progress.daily ? esc(progress.daily.text) + (progress.dailyDone ? ' <em>✓ הושלם היום</em>' : ' <em>מתחדש בחצות</em>') : 'אין אתגר לשולחן הזה';
  $('missionLevel').textContent = progress.level ? '· רמה ' + (progress.level + 1) : '';
  $('missionCount').textContent = progress.done.size + '/' + vs.length;
  $('missionList').innerHTML = vs.map((m) => `<li class="${progress.done.has(m.id) ? 'done' : ''}"><i>${progress.done.has(m.id) ? '✓' : '○'}</i>${esc(m.text)}</li>`).join('');
  const h = progress.history;
  $('progSpark').innerHTML = sparkline(h);
  const last10 = h.slice(-10), avg = last10.length ? Math.round(last10.reduce((a, e) => a + e.s, 0) / last10.length) : 0;
  $('progStats').textContent = h.length ? `משחקים: ${h.length} · שיא: ${fmt(game.highScore)} · ממוצע 10 אחרונים: ${fmt(avg)}` : '';
}
document.querySelectorAll('[data-open="progressPanel"]').forEach((b) => b.addEventListener('click', renderProgress));

// --- feel tuning -------------------------------------------------------------------------
function renderTune() {
  $('tuneList').innerHTML = TUNE_PARAMS.map((p) => `<label class="tune"><span>${p.label}</span><b id="tv-${p.k}" dir="ltr" class="${Math.abs(tune[p.k] - TUNE_DEFAULTS[p.k]) > 1e-6 ? 'mod' : ''}">${tune[p.k].toFixed(2)}</b>
    <span class="rng" dir="ltr" style="--p:${(TUNE_DEFAULTS[p.k] - p.min) / (p.max - p.min)}"><input type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${tune[p.k]}" data-k="${p.k}"><i class="def" aria-hidden="true"></i></span></label>`).join('');
}
$('tuneList').addEventListener('input', (e) => {
  const k = e.target.dataset.k; if (!k) return;
  tune[k] = +e.target.value; $('tv-' + k).textContent = tune[k].toFixed(2); $('tv-' + k).classList.toggle('mod', Math.abs(tune[k] - TUNE_DEFAULTS[k]) > 1e-6);
  saveTune(table.id, tune); applyTune(game, tune);
});
document.querySelectorAll('[data-open="tunePanel"]').forEach((b) => b.addEventListener('click', renderTune));
tap($('btnTuneReset'), () => { tune = { ...TUNE_DEFAULTS }; saveTune(table.id, tune); applyTune(game, tune); renderTune(); });
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('הועתק ✓'); return true; } catch { toast('ההעתקה נחסמה – סמנו והעתיקו ידנית'); return false; }
}
tap($('btnTuneCopy'), () => copyText(JSON.stringify({ table: table.id, version: VERSION, tune })));

// --- report a spot ("סמן בעיה") ------------------------------------------------------------
let marking = false, markPrevCam = null, reportText = '';
tap($('btnReport'), () => {
  showPanel(null); input.enabled = false;
  marking = true; markPrevCam = renderer.mode;
  if (renderer.mode === '3d') renderer.setMode('full');   // 3D is a CSS perspective: tap mapping needs a flat view
  $('markHint').classList.add('show');
});
function endMarking() { marking = false; $('markHint').classList.remove('show'); if (markPrevCam && markPrevCam !== renderer.mode) renderer.setMode(markPrevCam); markPrevCam = null; }
tap($('btnMarkCancel'), () => { endMarking(); showPanel('pausePanel'); });
const r1 = (v) => Math.round(v * 10) / 10;
function buildReport(at) {
  const g = game;
  return JSON.stringify({
    app: 'pinball', version: VERSION, table: table.id, at: { x: Math.round(at.x), y: Math.round(at.y) },
    when: new Date().toISOString(), ua: navigator.userAgent, screen: [innerWidth, innerHeight, devicePixelRatio], cam: markPrevCam,
    state: g.state, practice: g.practice ? g.practice.target.id : null, score: g.score, ball: g.ballNo, mult: g.mult, tilt: Math.round(g.tilt),
    tune, vars: g.vars,
    balls: g.balls.map((b) => ({ x: r1(b.x), y: r1(b.y), vx: r1(b.vx), vy: r1(b.vy), ride: b.ride?.ramp.id || null, held: b.held?.hole.id || null, still: r1(b.still) })),
    flippers: g.flippers.map((f) => ({ id: f.id, angle: +f.angle.toFixed(3), pressed: f.pressed })),
    last5s: recorder.last(5).map((f) => ({ t: f.t, L: f.L ? 1 : 0, R: f.R ? 1 : 0, fl: f.fl.map((a) => +a.toFixed(2)), b: f.balls.map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.vx), Math.round(b.vy)]) })),
  });
}
function onMarkTap(x, y) {
  if (!marking) return false;
  const at = renderer.toTable(x, y);
  renderer.marker = { x: at.x, y: at.y, t0: performance.now() };
  reportText = buildReport(at);
  $('markHint').classList.remove('show');
  marking = false;
  setTimeout(() => {
    endMarking();
    $('reportNote').textContent = `נקודה (${Math.round(at.x)}, ${Math.round(at.y)}) + מצב הכדור ו-5 השניות האחרונות. העתיקו ושלחו לי בצ'אט.`;
    $('reportText').value = reportText;
    showPanel('reportPanel'); stack = ['pausePanel'];
  }, 900);
  return true;
}
stage.addEventListener('touchend', (e) => { const t = e.changedTouches[0]; if (t && (onMarkTap(t.clientX, t.clientY) || endReplayTap())) e.stopPropagation(); }, true);
stage.addEventListener('mouseup', (e) => { onMarkTap(e.clientX, e.clientY) || endReplayTap(); }, true);
tap($('btnReportCopy'), () => copyText(reportText));
tap($('btnReportShare'), async () => {
  if (navigator.share) { try { await navigator.share({ title: 'Pinball report', text: reportText }); return; } catch { /* cancelled */ } }
  copyText(reportText);
});

// --- drain replay ------------------------------------------------------------------------
let lastDrain = null, lastSummary = null, replayRet = null;
// back to where the replay was started from: the bonus count-up or the game-over screen
const retBonus = () => { if (game.state === 'ballEnd' && lastSummary) game.onBallSummary(lastSummary); };
const retOver = () => showPanel('overPanel');
function startReplay(ret, record = false) {
  if (!lastDrain || lastDrain.length < 5) { toast('אין הקלטה להצגה'); return false; }
  bonusTimers.forEach(clearTimeout); bonusTimers = [];
  showPanel(null);
  replayRet = ret;
  renderer.replay = { frames: lastDrain, pos: 0 };
  renderer.caption = record ? `${table.name} · ${fmt(lastDrain[lastDrain.length - 1].score)}` : null;
  $('replayBar').classList.toggle('show', !record);
  return true;
}
function endReplay() {
  if (!renderer.replay) return;
  renderer.replay = null; renderer.caption = null; $('replayBar').classList.remove('show');
  if (clip.rec) { clip.rec.stop(); return; }   // the recorder's onstop opens the clip panel
  const r = replayRet; replayRet = null; r?.();
}
function endReplayTap() { if (!renderer.replay || clip.rec) return false; endReplay(); return true; }
tap($('btnReplay'), () => startReplay(retBonus));

// --- share a clip: the drain replay recorded from the playfield canvas ----------------------
const CLIP_TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
function recordClip(ret) {
  const cv = $('pf');
  if (!cv.captureStream || !window.MediaRecorder) { toast('הדפדפן הזה לא תומך בהקלטת קליפ'); return; }
  const mime = CLIP_TYPES.find((t) => MediaRecorder.isTypeSupported?.(t));
  let rec;
  try { rec = new MediaRecorder(cv.captureStream(30), mime ? { mimeType: mime, videoBitsPerSecond: 3_000_000 } : {}); }
  catch { toast('לא ניתן להקליט קליפ במכשיר הזה'); return; }
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    clip.rec = null;
    if (clip.url) URL.revokeObjectURL(clip.url);
    clip.blob = new Blob(chunks, { type: rec.mimeType || mime || 'video/webm' });
    clip.url = URL.createObjectURL(clip.blob);
    $('clipVideo').src = clip.url;
    showPanel('clipPanel');
  };
  clip.ret = ret;
  if (!startReplay(null, true)) return;
  clip.rec = rec; rec.start(250);
}
const clipName = () => `${table.id}-${Date.now()}.${(clip.blob?.type || '').includes('mp4') ? 'mp4' : 'webm'}`;
// Saving a file. Inside Claude a page cannot download directly: the artifact's `downloads`
// capability asks the viewer to confirm and saves the file. It is resolved once at start-up so
// the save runs straight from the button tap. Anywhere else (the file opened on its own, the
// web version) a normal download link is used. Resolves true when the file was handed over.
let claudeDl = null;
if (window.claude?.use) window.claude.use('downloads').then((d) => { claudeDl = d; }, () => {});
async function saveBlob(blob, name) {
  if (claudeDl) {
    try { await claudeDl.save({ filename: name, data: blob }); return true; }
    catch (e) { if (e?.code !== 'declined') toast(e?.code === 'host_unavailable' ? 'אי אפשר לשמור קובץ באפליקציה הזו. פתח בדפדפן' : 'לא ניתן לשמור את הקובץ כאן'); return false; }
  }
  // inside Claude without the capability a download link is silently blocked: never report it as saved
  if (window.claude?.use) { toast('שמירת קבצים לא זמינה בתצוגה הזו'); return false; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
tap($('btnClip'), () => recordClip(retBonus));
tap($('btnClipOver'), () => recordClip(retOver));
tap($('btnClipShare'), async () => {
  if (!clip.blob) return;
  const file = new File([clip.blob], clipName(), { type: clip.blob.type });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: table.name + ' Pinball' }); return; } catch { return; } }
  if (await saveBlob(clip.blob, file.name)) toast('הקליפ נשמר');
});
tap($('btnClipSave'), async () => { if (clip.blob && await saveBlob(clip.blob, clipName())) toast('הקליפ נשמר'); });
tap($('btnClipBack'), () => { $('clipVideo').pause(); const r = clip.ret; clip.ret = null; if (r) r(); else showPanel(null); });

// --- saved game (resume after the tab was closed) ------------------------------------------
// a ball that was already resumed once is consumed: the save continues on the next ball
function resumable() {
  let s = progress.saved;
  if (s && s.resumed) s = { ...s, ballNo: s.ballNo + 1, resumed: false };
  return s && s.ballNo <= (table.ballsPerGame || 3) ? s : null;
}
function refreshResume() {
  const s = resumable(), b = $('btnResumeSaved');
  const ok = s && s.table === table.id && s.ballNo >= 1;
  b.classList.toggle('hidden', !ok);
  // a saved game is the main action; a new one stays available as the quieter button
  $('btnStart').classList.toggle('second', !!ok);
  $('btnStart').textContent = ok ? 'משחק חדש' : 'התחל משחק ▶';
  if (ok) b.innerHTML = `<span>המשך משחק ▶<small>כדור ${s.ballNo} · ${fmt(s.score)} נקודות</small></span>`;
}
tap($('btnResumeSaved'), () => { const s = resumable(); if (!s) return; claimSave(); showPanel(null); recorder.clear(); try { game.restore(s); } catch { game.newGame(); } });
let saveT = 0;
// the last ball was interrupted twice: this game cannot go on, but its score counts
if (progress.saved?.table === table.id && !resumable()) game.recordScore(progress.saved);
// another tab saved: keep this tab's "resume" button up to date
window.addEventListener('storage', (e) => { if (e.key === 'pb-save-' + table.id && currentPanel() === 'startPanel') refreshResume(); });
// a drained ball is consumed at once: reloading before the summary / game over
// can no longer replay it (the save moves on to the next ball, or is cleared)
game.onBallEnd = (sum) => {
  if (!ownsSave() || game.practice) return;
  if (sum.last) progress.clearSave();
  else { progress.save(game.snapshot(true)); saveT = performance.now(); }
};
game.onBallLive = () => autosave(performance.now(), true);
function autosave(now, force) {
  if (!ownsSave() || game.state !== 'play' || game.practice || game.tilted) return;
  if (!force && now - saveT < 5000) return;
  saveT = now; progress.save(game.snapshot());
}

// --- install hint (full screen from the home screen) ---------------------------------------
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (!standalone && 'ontouchstart' in window && store.get('pb-install-x') !== '1') $('installHint').classList.remove('hidden');
tap($('btnInstallX'), () => { store.set('pb-install-x', '1'); $('installHint').classList.add('hidden'); });

// --- table editor --------------------------------------------------------------------------
tap($('btnEditor'), () => { location.href = 'editor.html?table=' + encodeURIComponent(table.id); });

// --- offline support -----------------------------------------------------------------------
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* offline cache is optional */ });
}

// --- end-of-ball bonus summary ----------------------------------------------------
const later = (ms, fn) => bonusTimers.push(setTimeout(fn, ms));
function bonusDone() {
  bonusTimers.forEach(clearTimeout); bonusTimers = [];
  if (currentPanel() === 'bonusPanel') showPanel(null);
  game.continueBall();
}
tap($('btnBonusGo'), bonusDone);
game.onBallSummary = (s) => {
  if (s !== lastSummary) { lastSummary = s; lastDrain = recorder.last(3.5); }
  bonusTimers.forEach(clearTimeout); bonusTimers = [];
  const canReplay = !!lastDrain && lastDrain.length >= 5;
  $('btnReplay').classList.toggle('hidden', !canReplay);
  $('btnClip').classList.toggle('hidden', !canReplay || !window.MediaRecorder);
  later(900, () => {
    $('bonusTitle').textContent = s.tilted ? 'TILT · אין בונוס' : 'בונוס כדור ' + s.ball;
    $('bonusRows').innerHTML = s.tilted ? '<div class="brow in"><span>NO BONUS</span><span>0</span></div>'
      : !s.items.length ? '<div class="note" dir="rtl">אין בונוס בכדור הזה. רמפות, מעברים, מטרות, סירים ומטבעות מוסיפים בונוס.</div>'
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

// --- game over: what to aim for next -------------------------------------------------
function renderOverNext() {
  const rows = [];
  if (challenge) {
    rows.push(game.score > challenge.score
      ? `<div class="win">⚔️ ניצחת את האתגר של ${esc(challenge.by)}! (${fmt(challenge.score)})</div>`
      : `<div class="lose">⚔️ חסרו ${fmt(challenge.score - game.score)} כדי לנצח את ${esc(challenge.by)}</div>`);
  }
  if (!game.newHigh && game.highScore > game.score) rows.push(`<div>🎯 עוד ${fmt(game.highScore - game.score)} לשיא האישי שלך</div>`);
  const d = progress.daily;
  if (d) rows.push(`<div>🗓 אתגר היום: ${esc(d.text)} ${progress.dailyDone ? '✓' : ''}${progress.streak ? ' · 🔥 ' + progress.streak : ''}</div>`);
  const nm = progress.nextMission();
  if (nm) rows.push(`<div>🏅 משימה הבאה: ${esc(nm.text)}</div>`);
  $('overNext').innerHTML = rows.join('');
  // "so close": the table's nearest goals, with a progress bar each
  const near = table.rules.nearMiss?.(game) || [];
  $('overNear').innerHTML = near.length ? '<h4>כל כך קרוב…</h4>' + near.map((n) =>
    `<div><span>${esc(n.text)}</span><i><b style="width:${Math.round(Math.min(1, n.pct) * 100)}%"></b></i></div>`).join('') : '';
}

// --- challenge a friend (score + name travel in the link; no server) ---------------------------
try { challenge = JSON.parse(sessionStorage.getItem('pb-challenge') || 'null'); } catch { challenge = null; }
{
  const ch = parseInt(params.get('ch'), 10), by = (params.get('by') || '').trim().slice(0, 16);
  if (Number.isFinite(ch) && ch > 0 && ch < 1e11 && !tableMissing) {
    challenge = { score: ch, by: by || 'חבר', table: table.id, beaten: false };
    try { sessionStorage.setItem('pb-challenge', JSON.stringify(challenge)); } catch { /* ignore */ }
    history.replaceState(null, '', location.pathname + '?table=' + encodeURIComponent(table.id));
  }
  if (challenge && challenge.table !== table.id) challenge = null;
}
function renderChallenge() {
  $('challengeCard').classList.toggle('hidden', !challenge);
  if (!challenge) return;
  $('chTitle').textContent = '⚔️ ' + challenge.by + ' מאתגר/ת אותך';
  $('chSub').textContent = `לעבור ${fmt(challenge.score)} ב-${table.name}`;
}
tap($('btnChX'), () => { challenge = null; try { sessionStorage.removeItem('pb-challenge'); } catch { /* ignore */ } renderChallenge(); });
function challengeUrl() {
  const name = $('chName').value.trim().slice(0, 16);
  const u = new URL(location.pathname, location.origin);
  u.searchParams.set('table', table.id); u.searchParams.set('ch', String(game.score));
  if (name) u.searchParams.set('by', name);
  return u.toString();
}
tap($('btnChallenge'), () => {
  $('chName').value = store.get('pb-name') || '';
  $('chNote').textContent = `הציון שלך: ${fmt(game.score)} ב-${table.name}. החבר יקבל קישור וישחק על אותו שולחן.` + (table.custom ? ' (שולחן מהעורך: שלחו לו גם את קובץ השולחן)' : '');
  showPanel('challengePanel', { push: true });
});
$('chName').addEventListener('change', () => store.set('pb-name', $('chName').value.trim().slice(0, 16)));
tap($('btnChShare'), async () => {
  store.set('pb-name', $('chName').value.trim().slice(0, 16));
  const url = challengeUrl(), text = `⚔️ ${fmt(game.score)} ב-${table.name} Pinball. תצליחו לעבור?`;
  if (navigator.share) { try { await navigator.share({ title: table.name + ' Pinball', text, url }); return; } catch { return; } }
  copyText(text + ' ' + url);
});
tap($('btnChCopy'), () => copyText(challengeUrl()));

// --- my tables (made in the editor), new table, import from a file ---------------------------
function renderMyTables() {
  const list = myTables();
  $('myTableList').innerHTML = list.length ? list.map((t) => `<button class="tcard ${t.id === table.id ? 'cur' : ''}" data-my="${esc(t.id)}">
      <i style="background:radial-gradient(circle at 35% 30%, #fff8, transparent 50%), #ff8ae6"></i>
      <div><b>${esc(t.name)}</b><small>נבנה בעורך</small></div><em>${t.id === table.id ? 'עכשיו' : 'שחק'}</em></button>`).join('')
    : '<div class="empty">עוד אין. "שולחן חדש" פותח את העורך: מעלים תמונה, מסמנים אלמנטים ושומרים.</div>';
}
tap($('myTableList'), (e) => {
  const c = e.target.closest('[data-my]'); if (!c) return;
  if (c.dataset.my === table.id) { back(); return; }
  goTable(c.dataset.my);
});
tap($('btnNewTable'), () => { location.href = 'editor.html?new=1'; });
$('importFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let def;
  if (f.size > LIMITS.fileBytes) { toast('הקובץ גדול מדי (עד 8MB)'); return; }
  try { def = JSON.parse(await f.text()); } catch { toast('הקובץ לא תקין'); return; }
  if (!validDef(def)) { toast(`זה לא קובץ שולחן תקין (עד ${LIMITS.els} אלמנטים)`); return; }
  if (!def.id || !String(def.id).startsWith(CUSTOM_PREFIX)) def.id = slugify(def.name);
  try { await customStore.save(def); } catch { toast('אין מספיק מקום במכשיר לשולחן הזה'); return; }
  goTable(def.id);
});

// --- game over ---------------------------------------------------------------------
game.onGameOver = () => {
  if (ownsSave()) progress.clearSave();
  if (!game.tuned) progress.addHistory(game.score);
  $('overSpark').innerHTML = sparkline(progress.history);
  setTimeout(() => {
    $('finalScore').textContent = fmt(game.score);
    $('overBadge').textContent = game.newHigh ? '★ שיא חדש! ★' : '';
    $('overBadge').classList.toggle('show', !!game.newHigh);
    const prevBest = game.newHigh ? game.top?.[1]?.s : 0;   // after a record the useful number is the one that was beaten
    $('overHi').textContent = game.tuned ? 'שוחק עם כיוונון שונה, לכן לא נרשם כשיא' : !game.newHigh ? 'שיא אישי: ' + fmt(game.highScore) : prevBest ? 'השיא הקודם: ' + fmt(prevBest) : '';
    $('overStats').innerHTML = (table.rules.summary?.(game) || []).map(([k, v]) => `<div>${esc(k)} <b>${esc(v)}</b></div>`).join('');
    $('topList').innerHTML = (game.top || []).map((e, i) => `<li class="${i + 1 === game.rank ? 'me' : ''}">${fmt(e.s)}</li>`).join('');
    renderOverNext();
    $('btnClipOver').classList.toggle('hidden', !lastDrain || lastDrain.length < 5 || !window.MediaRecorder);
    showPanel('overPanel');
    say('סוף המשחק · ' + fmt(game.score) + ' נקודות');
  }, 900);
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { autosave(performance.now(), true); pause(); } });

// --- HUD updates (DOM only touched when values change) -------------------------
// nothing moves: the game is paused, or a menu covers a table that is not being played
const still = () => !renderer.replay && (game.paused || game.state === 'attract' || game.state === 'over');
let last = {}, dmdT = 0, shown = 0, popT = 0;   // shown: the score on the display, counting up to the real one
function updateHud(now) {
  const g = game, t = g.time;
  if (now - dmdT > (still() ? 200 : 33)) {          // the LED panel refreshes at ~30 fps max
    dmdT = now;
    const gap = g.score - shown;
    if (gap < 0 || g.reduceFx || g.state !== 'play') shown = g.score;
    else if (gap) {
      if (gap >= 50000 && !last.rising) popT = now;
      shown = gap < 100 ? g.score : shown + Math.ceil(gap * 0.035) * 10;
    }
    last.rising = shown < g.score;
    let lines, opt = {};
    if (g.msg) {
      const bl = g.msg.blink && !g.reduceFx && Math.floor(t * 6) % 2 === 0;
      lines = g.msg.lines.length === 1 ? [{ text: g.msg.lines[0], size: 22, y: 16 }] : [{ text: g.msg.lines[0], size: 13, y: 8.5 }, { text: g.msg.lines[1], size: 13, y: 23 }];
      opt = { color: g.msg.color || table.theme.led, blink: bl };
    } else if (g.state === 'attract') {
      const alt = Math.floor(now / 2500) % 2;
      lines = alt && g.highScore ? [{ text: 'HIGH SCORE', size: 12, y: 8 }, { text: fmt(g.highScore), size: 14, y: 22.5 }] : [{ text: table.name.toUpperCase(), size: 15, y: 9 }, { text: 'PRESS START', size: 11, y: 23 }];
    } else if (g.state === 'over') {
      lines = [{ text: 'GAME OVER', size: 13, y: 8.5 }, { text: fmt(g.score), size: 14, y: 23 }];
    } else {
      const idle = g.state === 'play' && table.hud.idle?.(g);   // a mode clock in place of the score
      const pop = !idle && now - popT < 200 && popT;
      lines = [{ text: idle ? idle.text : fmt(shown), size: idle ? 22 : pop ? 30 : 27, y: 16 }];
      if (idle) opt = { color: idle.color }; else if (pop) opt = { color: '#ffe9b0' };
    }
    dmd.render(lines, opt);
  }
  const mult = table.hud.multLabel(g.mult);
  if (mult !== last.mult) { $('multText').textContent = mult; $('multText').classList.toggle('hot', g.mult > 1); last.mult = mult; }
  const n = g.balls.length;
  const ball = g.practice ? '🎯 ' + g.practice.hits + '/' + g.practice.tries : g.state === 'attract' ? 'Ball: -' : n > 1 ? 'Multiball ×' + n : 'Ball: ' + Math.max(1, g.ballNo) + '/' + (table.ballsPerGame || 3);
  if (ball !== last.ball) { $('ballText').textContent = ball; $('ballText').classList.toggle('hot', n > 1); last.ball = ball; }
  // LAUNCH button: visible while a ball waits in the shooter lane; fill = plunger power
  const lb = !g.paused && g.canLaunch;
  if (lb !== last.lb) { $('launchBtn').classList.toggle('show', lb); input.launchActive = lb; last.lb = lb; }
  coachUpdate(lb);
  const pw = Math.round(g.plunger.pull * 100);
  if (pw !== last.pw) { $('launchBtn').firstElementChild.style.height = pw + '%'; $('launchBtn').classList.toggle('charging', pw > 0); last.pw = pw; }
  const tilt = Math.round(g.tilt);
  if (tilt !== last.tilt) { $('tiltMeter').firstElementChild.style.width = tilt + '%'; $('tiltMeter').classList.toggle('warn', tilt >= 60); $('tiltBox').classList.toggle('on', tilt > 0); $('tiltBox').classList.toggle('warn', tilt >= 60); last.tilt = tilt; }
}

// --- DEBUG overlay toggle (only when DEBUG is on in engine/config.js) --------------------
if (DEBUG) {
  const toggleDbg = () => { renderer.debugOn = renderer.debugOn === false; toast(renderer.debugOn ? 'DEBUG overlay: on' : 'DEBUG overlay: off'); };
  let dbgT = 0;
  $('dmdWrap').addEventListener('pointerdown', () => { clearTimeout(dbgT); dbgT = setTimeout(toggleDbg, 600); });
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $('dmdWrap').addEventListener(ev, () => clearTimeout(dbgT));
  window.addEventListener('keydown', (e) => { if (e.key === 'd' || e.key === 'D') toggleDbg(); });
}

// --- sizing ----------------------------------------------------------------------
function layout() { drawHudFrame(); dmd.resize(); renderer.resize(); }
let rz;
window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(layout, 120); });
// landscape on a phone covers the table with the "rotate" notice: pause the game behind it
const landscapeMQ = matchMedia('(orientation: landscape) and (max-height: 500px)');
const onOrient = () => { if (landscapeMQ.matches) pause(); };
landscapeMQ.addEventListener?.('change', onOrient);
showPanel('startPanel');
game.assets = await loadAssets(table.assets);
layout(); applyCam(false); refreshMenu(); renderChallenge();
if (tableMissing) toast('השולחן מהקישור לא נמצא במכשיר הזה');

// --- main loop -------------------------------------------------------------------
let prev = performance.now(), drawnAt = 0, drawnKey = null, drawnState = '';
function frame(now) {
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  // a slow frame (30 fps phones, battery saver) runs the game logic in ~1/60 s slices, so
  // shots and ball behaviour match 60/120 Hz screens; the 1/30 cap (game slows below 30 fps) stays
  const simDt = Math.min(dt, 1 / 30), slices = Math.ceil(simDt * 60 - 0.2);
  for (let i = 0; i < slices; i++) game.update(simDt / slices);
  recorder.sample(game, dt);
  if (renderer.replay) { renderer.replay.pos += dt * RECORD_HZ * 0.45; if (renderer.replay.pos >= renderer.replay.frames.length) endReplay(); }
  if (game.ballNo !== last.ballNo) { if (game.ballNo <= 1) progress.resetGame(); else progress.resetBall(); last.ballNo = game.ballNo; if (game.ballNo >= 1 && !game.practice) say('כדור ' + game.ballNo + ' · ' + fmt(game.score) + ' נקודות'); }
  if (game.state === 'play' && !game.practice) {
    progress.score(game.score); autosave(now);
    if (challenge && !challenge.beaten && game.score > challenge.score) {
      challenge.beaten = true; sfx.play('highscore');
      game.message(['CHALLENGE', 'BEATEN!'], 2.4, { blink: true, prio: 7, color: '#ff8ae6' });
    }
  }
  // saves battery: a paused table is redrawn twice a second, the one behind a menu 15 times; at once when the view changes
  const state = game.state + game.paused, wait = !still() ? 0 : game.paused ? 500 : 60;
  if (now - drawnAt >= wait || renderer.staticLayer !== drawnKey || state !== drawnState) {
    renderer.draw(game.paused ? 0 : wait ? Math.min(0.1, (now - drawnAt) / 1000) : dt);
    drawnAt = now; drawnKey = renderer.staticLayer; drawnState = state;
  }
  updateHud(now);
  sfx.update(game.state === 'play' ? (game.balls.length > 1 ? 2 : Math.max(1, game.table.musicLevel?.(game) || 0)) : game.state === 'ballEnd' ? 1 : 0);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// expose for debugging / automated tests
window.__pinball = { game, renderer, input, sfx, haptics, recorder, progress, VERSION, get challenge() { return challenge; }, clip };
