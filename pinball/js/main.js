// Bootstrap: renderer, post-processing, input, main loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Physics } from './physics.js';
import { World, V } from './world.js';
import { Game } from './game.js';
import * as Store from './store.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { CameraRig, MODES } from './camera.js';
import * as L from './layout.js';

const $ = (s) => document.querySelector(s);
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const CAM_KEY = 'fcp_cam2';
export const APP_VERSION = '6.0.0';
const STEP = 1 / 240;      // fixed physics step: same ball behaviour at 60 Hz, 120 Hz or while the frame rate dips
const MAX_STEPS = 24;      // catch up at most 0.1 s in one frame (a slow device slows the game instead of choking)
const SLOW_MO = 0.35;      // speed of the 'ball is lost' beat

async function boot() {
  const canvas = $('#gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // keep the concept art's exact colours
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // the chosen table must be active before anything is built
  const tableId = L.useTable(Store.loadTableId());
  Store.setTable(tableId);
  $('#loadTxt').textContent = `בונים את ${L.TEXT.name}…`;
  await nextFrame();
  const physics = new Physics();
  const world = new World(renderer);
  $('#loadTxt').textContent = 'מדליקים את הלהבה הכחולה…';
  await nextFrame();

  const rig = new CameraRig(innerWidth / innerHeight);
  try { const c = +localStorage.getItem(CAM_KEY); if (c >= 0 && c < MODES.length) { rig.set(c); rig.snap(); } } catch { /* ignore */ }
  world.camera = rig.cam;

  // post-processing: MSAA scene target + bloom for the glowing magic
  const size = new THREE.Vector2(innerWidth, innerHeight);
  const rt = new THREE.WebGLRenderTarget(size.x * pixelRatio, size.y * pixelRatio, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio);
  composer.addPass(new RenderPass(world.scene, rig.cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.35, 0.45, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const sound = new Sound();
  sound.setTheme(L.ID);
  const ui = new UI();
  ui.setShowcase(!!L.ART.showcase); // themed top display; the canvas sits below it
  let settings = Store.loadSettings();
  const game = new Game(physics, world, sound, ui, settings);
  const baseRatio = pixelRatio;
  const maxRatio = () => (settings.battery ? Math.min(baseRatio, 1.25) : baseRatio);
  let ruleOverride = null; // weekly challenge rule (speed / difficulty) while that game runs
  function applySettings() {
    const eff = ruleOverride ? { ...settings, ...(ruleOverride.speed ? { speed: ruleOverride.speed } : {}), ...(ruleOverride.difficulty ? { difficulty: ruleOverride.difficulty } : {}) } : settings;
    game.applySettings(eff);
    bloom.enabled = settings.glow !== false;
    renderer.shadowMap.enabled = !settings.battery;
    world.key.castShadow = !settings.battery;
    pixelRatio = maxRatio();
    document.body.classList.toggle('btnmode', settings.controls === 'buttons');
    resize();
  }
  world.update(0.016, physics, game);
  renderer.compile(world.scene, rig.cam);

  const tilt = new THREE.Matrix4().makeRotationX(world.table.rotation.x);
  const tmp = new THREE.Vector3();
  ui.project = (x, y, h) => {
    tmp.copy(V(x, y, h)).applyMatrix4(tilt).project(rig.cam);
    const r = canvas.getBoundingClientRect(); // the canvas may not fill the screen (showcase top display)
    return { x: r.left + (tmp.x * 0.5 + 0.5) * r.width, y: r.top + (-tmp.y * 0.5 + 0.5) * r.height };
  };

  let needRender = true; // set when a paused (frozen) frame has to be drawn again
  // ---------------------------------------------------------------- resize
  function resize() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    rig.setAspect(w / h);
    needRender = true;
  }
  addEventListener('resize', resize);
  applySettings();
  addEventListener('orientationchange', () => setTimeout(resize, 200));

  // ---------------------------------------------------------------- input
  const touchSide = new Map();
  const keys = new Set();
  let paused = false;
  const sideCount = { L: 0, R: 0 };
  function flip(side, down) {
    const was = sideCount[side] > 0;
    sideCount[side] = Math.max(0, sideCount[side] + (down ? 1 : -1));
    const now = sideCount[side] > 0;
    if (was === now) return;
    physics.setFlipper(side, now);
    if (game.state === 'playing' && !paused && !game.tilt) {
      sound.play(now ? 'flipper' : 'flipperDown');
      if (now) game.laneChange(side === 'L' ? -1 : 1);
    }
  }
  let pulling = false, pullStartT = 0;
  let dragY0 = null, dragPull = null; // drag-down on the plunger = manual power
  function plungerDown(y) { if (!game.ballInLane() || paused) return; pulling = true; pullStartT = performance.now(); dragY0 = y ?? null; dragPull = null; sound.play('pull'); }
  function plungerUp() {
    if (!pulling) return; pulling = false;
    const quick = dragPull === null && performance.now() - pullStartT < 180;
    game.plungerLaunch(quick ? 0.62 : physics.plunger.pull);
    dragY0 = dragPull = null;
    releaseT = 0.12;
  }
  let releaseT = 0;

  // drop every held flipper: a touchend lost while the app was in the background must not leave a flipper stuck up
  function releaseAll() {
    touchSide.clear(); swipes.clear(); keys.clear();
    sideCount.L = sideCount.R = 0;
    pulling = false; dragY0 = dragPull = null; // a plunger touch lost in the background must not stay 'held'
    physics.releaseFlippers();
    for (const id of ['#fbL', '#fbR']) $(id).classList.remove('down');
  }
  // nudge: a quick upward swipe (≥ 40 px within 0.35 s) on either half of the screen
  const swipes = new Map();
  const SWIPE_PX = 40, SWIPE_MS = 350;
  function checkSwipe(t) {
    const s = swipes.get(t.identifier);
    if (!s || s.done || paused) return;
    if (s.y - t.clientY >= SWIPE_PX && performance.now() - s.t <= SWIPE_MS) { s.done = true; game.nudge(s.side); }
  }

  const isUI = (el) => el && el.closest && el.closest('button, .card');
  window.addEventListener('touchstart', (e) => {
    sound.unlock();
    if (isUI(e.target)) return;
    e.preventDefault();
    for (const t of e.changedTouches) swipes.set(t.identifier, { y: t.clientY, t: performance.now(), side: t.clientX < innerWidth / 2 ? 'L' : 'R', done: false });
    if (settings.controls === 'buttons') return; // flippers only from the on-screen buttons
    for (const t of e.changedTouches) {
      const side = t.clientX < innerWidth / 2 ? 'L' : 'R';
      touchSide.set(t.identifier, side); flip(side, true);
    }
  }, { passive: false });
  const endTouch = (e) => {
    sound.unlock();
    for (const t of e.changedTouches) { swipes.delete(t.identifier); const side = touchSide.get(t.identifier); if (side) { touchSide.delete(t.identifier); flip(side, false); } }
    if (!isUI(e.target)) e.preventDefault();
  };
  window.addEventListener('touchend', endTouch, { passive: false });
  window.addEventListener('touchcancel', endTouch, { passive: false });
  window.addEventListener('touchmove', (e) => { if (!isUI(e.target) || e.target.closest('#plunger')) e.preventDefault(); for (const t of e.changedTouches) checkSwipe(t); }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
  // mouse (desktop testing)
  window.addEventListener('mousedown', (e) => { sound.unlock(); if (isUI(e.target) || e.sourceCapabilities?.firesTouchEvents) return; const s = e.clientX < innerWidth / 2 ? 'L' : 'R'; touchSide.set('m', s); flip(s, true); });
  window.addEventListener('mouseup', () => { const s = touchSide.get('m'); if (s) { touchSide.delete('m'); flip(s, false); } });
  // keyboard
  window.addEventListener('keydown', (e) => {
    sound.unlock();
    if (keys.has(e.code)) return; keys.add(e.code);
    if (['KeyZ', 'ShiftLeft', 'ArrowLeft'].includes(e.code)) flip('L', true);
    if (['Slash', 'ShiftRight', 'ArrowRight'].includes(e.code)) flip('R', true);
    if (['Space', 'Enter', 'ArrowDown'].includes(e.code)) plungerDown();
    if (e.code === 'KeyC') camNext();
    if (e.code === 'ArrowUp' || e.code === 'KeyN') { const b = physics.balls.find((o) => o.mode === 'field'); game.nudge(b && b.x > L.CX ? 'R' : 'L'); }
    if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (['KeyZ', 'ShiftLeft', 'ArrowLeft'].includes(e.code)) flip('L', false);
    if (['Slash', 'ShiftRight', 'ArrowRight'].includes(e.code)) flip('R', false);
    if (['Space', 'Enter', 'ArrowDown'].includes(e.code)) plungerUp();
  });

  // on-screen flipper buttons (Settings -> controls: buttons)
  for (const [id, side] of [['#fbL', 'L'], ['#fbR', 'R']]) {
    const el = $(id);
    const down = (e) => { e.preventDefault(); e.stopPropagation(); sound.unlock(); for (const t of e.changedTouches || []) swipes.set(t.identifier, { y: t.clientY, t: performance.now(), side, done: false }); if (!el.classList.contains('down')) { el.classList.add('down'); flip(side, true); } };
    const up = (e) => { e.preventDefault(); e.stopPropagation(); if (el.classList.contains('down')) { el.classList.remove('down'); flip(side, false); } };
    el.addEventListener('touchstart', down, { passive: false }); el.addEventListener('touchend', up, { passive: false }); el.addEventListener('touchcancel', up, { passive: false });
    el.addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) checkSwipe(t); }, { passive: false });
    el.addEventListener('mousedown', down); el.addEventListener('mouseup', up); el.addEventListener('mouseleave', up);
  }

  const pl = $('#plunger');
  pl.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); sound.unlock(); plungerDown(e.changedTouches[0].clientY); }, { passive: false });
  pl.addEventListener('touchmove', (e) => {
    e.preventDefault(); e.stopPropagation();
    if (!pulling || dragY0 === null) return;
    const d = e.changedTouches[0].clientY - dragY0;
    if (dragPull !== null || Math.abs(d) > 8) dragPull = Math.max(0, Math.min(1, d / 110));
  }, { passive: false });
  pl.addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); plungerUp(); }, { passive: false });
  pl.addEventListener('mousedown', (e) => { e.stopPropagation(); plungerDown(); });
  pl.addEventListener('mouseup', (e) => { e.stopPropagation(); plungerUp(); });
  pl.addEventListener('mouseleave', () => plungerUp());

  const tap = (sel, fn) => { const el = $(sel); el.addEventListener('click', (e) => { e.stopPropagation(); sound.unlock(); sound.play('click'); fn(); }); };
  function camNext() { const m = rig.next(); ui.cameraName(m.name); try { localStorage.setItem(CAM_KEY, String(rig.mode)); } catch { /* ignore */ } }
  tap('#btnCam', camNext);
  const muteBtn = $('#btnMute');
  const syncMute = () => { muteBtn.textContent = sound.muted ? '🔇' : '🔊'; };
  syncMute();
  tap('#btnMute', () => { sound.setMuted(!sound.muted); syncMute(); });
  function togglePause() {
    if (game.state !== 'playing') return;
    paused = !paused;
    releaseAll(); needRender = true;
    $('#pause').classList.toggle('show', paused);
    if (paused) sound.stopMusic(); else sound.startMusic();
  }
  tap('#btnPause', togglePause);
  tap('#btnResume', togglePause);
  tap('#btnQuit', () => { paused = false; $('#pause').classList.remove('show'); game.gameOver(); });

  // ---------------- title screen: players, daily challenge, history, saved game
  const standalone = window.navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
  function refreshTitle() {
    game.profiles = Store.loadProfiles();
    const first = game.profiles.selected[0];
    ui.renderTitle({
      profiles: game.profiles, best: Store.loadBest(first), bestName: Store.profileName(game.profiles, first),
      daily: { challenge: Store.todayChallenge(), ...Store.dailyStatus(first) },
      hist: Store.historySummary(Store.loadHistory(first)), hasSave: (() => { const sv = Store.loadSave(); return !!sv && (sv.table || 'forest') === L.ID; })(), standalone,
      season: Store.currentSeason(), weekly: Store.weeklyRule(),
      champ: Store.loadChamp(), champBest: Store.loadChampBest(), backupDays: Store.daysSinceBackup(), games: Store.loadBest(first).games || 0,
    });
  }
  ui.on.togglePlayer = (id) => {
    const p = game.profiles; const i = p.selected.indexOf(id);
    if (i >= 0) { if (p.selected.length > 1) p.selected.splice(i, 1); } else if (p.selected.length < 4) p.selected.push(id);
    Store.saveProfiles(p); refreshTitle();
  };
  ui.on.pickTable = (id) => { if (id === L.ID) return; Store.saveTableId(id); $('#loading').classList.remove('hide'); $('#loadTxt').textContent = 'מחליפים שולחן…'; setTimeout(() => location.reload(), 60); };
  ui.on.removePlayer = (id) => { Store.removeProfile(game.profiles, id); refreshTitle(); };
  ui.on.refresh = refreshTitle;
  tap('#btnAddP', () => {
    const inp = $('#newName');
    const id = Store.addProfile(game.profiles, inp.value);
    if (id) { if (game.profiles.selected.length < 4) game.profiles.selected.push(id); Store.saveProfiles(game.profiles); inp.value = ''; refreshTitle(); } else inp.focus();
  });
  $('#newName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btnAddP').click(); });

  let hintT = 0;
  function begin(fn) {
    // a new game always starts running: no pause / hand-off card left over from the last one
    paused = false; releaseAll(); $('#pause').classList.remove('show'); ui.showScreen('handoffScr', false);
    ui.hideTitle(); ui.hideOver(); ui.showScreen('practiceScr', false); ui.showScreen('chalScr', false);
    sound.unlock(); sound.startMusic();
    fn();
    const h = $('#hint'); h.classList.add('show'); clearTimeout(hintT); hintT = setTimeout(() => h.classList.remove('show'), 4500);
  }
  function start(rule = null) {
    Store.clearSave();
    ruleOverride = rule; applySettings();
    const p = game.profiles;
    begin(() => game.startGame({ players: p.selected.map((id) => ({ id, name: Store.profileName(p, id) })), rule }));
  }
  tap('#btnStart', () => start());
  tap('#btnAgain', () => (game.practice ? begin(() => game.startGame({ players: game.players, practice: game.practice })) : start(game.rule ? Store.weeklyRule() : null)));
  tap('#btnContinue', () => { const sv = Store.loadSave(); if (sv) { ruleOverride = sv.rule || null; applySettings(); begin(() => game.restore(sv)); } else refreshTitle(); });
  tap('#btnMenu', () => { ui.hideOver(); game.state = 'attract'; game.practice = null; physics.balls.length = 0; ruleOverride = null; applySettings(); refreshTitle(); });

  // profile, weekly challenge
  tap('#btnChal', () => ui.showScreen('chalScr'));
  tap('#btnProfile', () => ui.renderProfile());
  tap('#btnWeekly', () => { const r = Store.weeklyRule(); ui.renderWeekly(r, Store.loadWeek(r.week)); $('#codeMsg').textContent = ''; });
  // ---------------- four-tables championship: one ball on every table, total score
  const CHAMP_RULE = (c) => ({ champ: true, balls: 1, name: `אליפות · לוח ${c.idx + 1}/4: ${L.TEXT.name}` });
  function champGo(c) { Store.saveChamp(c); if (c.order[c.idx] !== L.ID) { Store.saveTableId(c.order[c.idx]); $('#loading').classList.remove('hide'); $('#loadTxt').textContent = `אליפות: ${L.TABLES.find((t) => t.id === c.order[c.idx]).name}…`; setTimeout(() => location.reload(), 60); return; } champPlay(c); }
  function champPlay(c) { Store.clearSave(); ruleOverride = null; applySettings(); begin(() => game.startGame({ players: [c.player], rule: CHAMP_RULE(c) })); }
  tap('#btnChamp', () => {
    const cur = Store.loadChamp();
    if (cur) { champGo(cur); return; }
    const p = game.profiles, id = p.selected[0];
    champGo({ order: L.TABLES.map((t) => t.id), idx: 0, scores: {}, player: { id, name: Store.profileName(p, id) }, t: Date.now() });
  });
  tap('#backupNag', () => { ui.renderSettings(settings); ui.showScreen('settingsScr'); });
  const uiGameOver = ui.gameOver.bind(ui);
  ui.gameOver = (r) => {
    const c = Store.loadChamp();
    if (!r.champ || !c) { uiGameOver(r); return; }
    c.scores[L.ID] = r.score; c.idx++;
    if (c.idx < c.order.length) {
      const next = L.TABLES.find((t) => t.id === c.order[c.idx]);
      ui.message(`${L.TEXT.name}: ${r.score.toLocaleString('en-US')}`, `הלוח הבא: ${next.emoji} ${next.name}`, '#ffe08a', 3);
      Store.saveChamp(c); setTimeout(() => champGo(c), 3200); return;
    }
    Store.clearChamp();
    const total = Object.values(c.scores).reduce((a, b) => a + b, 0);
    const best = Store.loadChampBest(); const rec = total > (best.total || 0);
    if (rec) Store.saveChampBest({ total, per: c.scores });
    uiGameOver({ ...r, score: total, newRecord: rec, prevBest: best.total || 0, best: { ...r.best, score: Math.max(total, best.total || 0) }, name: c.player.name,
      players: c.order.map((id) => { const t = L.TABLES.find((x) => x.id === id); return { name: `${t.emoji} ${t.name}`, score: c.scores[id] || 0 }; }), insights: ['🏆 סך הכל ארבעת הלוחות'], ach: r.ach });
  };

  tap('#btnWeeklyPlay', () => { ui.showScreen('weeklyScr', false); ui.showScreen('chalScr', false); start(Store.weeklyRule()); });
  tap('#btnCodeAdd', () => {
    const r = Store.weeklyRule(), res = Store.parseResultCode($('#codeIn').value);
    const msg = $('#codeMsg');
    if (!res) { msg.textContent = 'הקוד לא תקין. בדקו שהעתקתם אותו במלואו.'; return; }
    if (res.week !== r.week) { msg.textContent = 'הקוד שייך לשבוע אחר.'; return; }
    Store.addWeekResult(res.name, res.score, r.week, true);
    $('#codeIn').value = ''; msg.textContent = `נוספה התוצאה של ${res.name}`;
    ui.renderWeekly(r, Store.loadWeek(r.week));
  });

  // pass the phone between players
  game.onHandoff = (name, ball, last) => { paused = true; releaseAll(); ui.handoff(name, ball, last); };
  tap('#btnReady', () => { ui.showScreen('handoffScr', false); paused = false; });

  // backup / restore
  let lastBackup = '';
  tap('#btnBackup', () => {
    lastBackup = Store.backupToText(Store.exportAll()); Store.markBackup();
    const ta = $('#backupText'); ta.hidden = false; ta.value = lastBackup; ta.readOnly = true;
    $('#backupActs').hidden = false; $('#restoreActs').hidden = true;
    $('#backupMsg').textContent = 'שמרו את הקוד במקום בטוח (פתקים, הודעה לעצמכם).';
  });
  tap('#btnCopyBackup', () => ui.copy(lastBackup, $('#btnCopyBackup')));
  tap('#btnFileBackup', () => {
    // works in the installed app / Safari; inside an embedded preview downloads may be blocked
    try {
      const blob = new Blob([lastBackup], { type: 'text/plain' });
      const file = new File([blob], `pinball-backup-${Store.dayKey()}.txt`, { type: 'text/plain' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      $('#backupMsg').textContent = 'אם הקובץ לא נשמר, השתמשו ב"העתקה".';
    } catch { $('#backupMsg').textContent = 'שמירה כקובץ לא זמינה כאן. השתמשו ב"העתקה".'; }
  });
  tap('#btnRestoreOpen', () => {
    const ta = $('#backupText'); ta.hidden = false; ta.value = ''; ta.readOnly = false; ta.placeholder = 'הדביקו כאן את קוד הגיבוי';
    $('#restoreActs').hidden = false; $('#backupActs').hidden = true; $('#backupMsg').textContent = 'שחזור מחליף את כל הנתונים במכשיר הזה.';
  });
  function doRestore(text) {
    const b = Store.parseBackup(text);
    if (!b) { $('#backupMsg').textContent = 'קוד הגיבוי לא תקין.'; return; }
    const n = Store.importAll(b);
    if (n < 0) { $('#backupMsg').textContent = 'לא ניתן לשמור במכשיר הזה (מצב פרטי?).'; return; }
    settings = Store.loadSettings(); applySettings(); ui.renderSettings(settings); refreshTitle();
    $('#backupMsg').textContent = `שוחזרו ${n} פריטים ✓`;
  }
  tap('#btnRestore', () => doRestore($('#backupText').value));
  $('#restoreFile').addEventListener('change', (e) => { const f = e.target.files[0]; if (!f) return; f.text().then(doRestore); e.target.value = ''; });

  // practice
  tap('#btnPractice', () => { ui.renderPractice(); ui.showScreen('practiceScr'); });
  for (const b of document.querySelectorAll('[data-practice]')) b.addEventListener('click', (e) => { e.stopPropagation(); sound.play('click'); const k = b.dataset.practice; const p = game.profiles; begin(() => game.startGame({ players: [{ id: p.selected[0], name: Store.profileName(p, p.selected[0]) }], practice: k })); });

  // settings
  function openSettings() { ui.renderSettings(settings); ui.showScreen('settingsScr'); }
  tap('#btnSettings', openSettings); tap('#btnSettingsP', openSettings);
  for (const seg of document.querySelectorAll('#settingsScr .seg')) {
    for (const b of seg.querySelectorAll('button')) b.addEventListener('click', (e) => {
      e.stopPropagation(); sound.play('click');
      const v = b.dataset.val;
      settings = { ...settings, [seg.dataset.key]: v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v };
      Store.saveSettings(settings); applySettings(); ui.renderSettings(settings);
    });
  }
  // rules
  function openRules() { ui.renderRulesLive(game); ui.showScreen('rulesScr'); }
  tap('#btnRulesT', openRules); tap('#btnRulesP', openRules);
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', (e) => { e.stopPropagation(); sound.play('click'); ui.showScreen(b.dataset.close, false); });

  // ---------------- auto-save: an interrupted game can be continued later
  function autosave() { const sv = game.serialize(); if (sv) Store.writeSave(sv); }
  setInterval(() => { if (game.state === 'playing' && !game.practice && !paused) autosave(); }, 3000);
  addEventListener('pagehide', () => { releaseAll(); autosave(); });
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAll(); autosave(); if (game.state === 'playing' && !paused) togglePause(); } });

  // ---------------------------------------------------------------- loop
  world.setSeason(Store.currentSeason());
  refreshTitle();
  // the table art must be on screen before the game is shown (up to 30 s on a very slow connection, then go anyway)
  $('#loadTxt').textContent = `טוענים את ${L.TEXT.name}…`;
  await Promise.race([world.ready, new Promise((r) => setTimeout(r, 30000))]);
  { const c = Store.loadChamp(); if (c && c.idx > 0 && c.order[c.idx] === L.ID && sessionStorage.getItem('fcp_champ_auto') !== String(c.idx)) { try { sessionStorage.setItem('fcp_champ_auto', String(c.idx)); } catch { /* ignore */ } setTimeout(() => champPlay(c), 400); } }
  $('#loading').classList.add('hide');
  let last = performance.now();
  let fpsAcc = 0, fpsN = 0, lowT = 0, highT = 0, acc = 0, renderAlpha = 1, tiltWas = false;
  const ballW = new THREE.Vector3();
  let lastW = 0, lastH = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    { const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight; if (cw !== lastW || ch !== lastH) { lastW = cw; lastH = ch; resize(); } }
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.25 || dt < 0) dt = 1 / 60; // the tab was asleep: don't fast-forward
    ui.setPlunger(game.state === 'playing' && game.ballInLane(), physics.plunger.pull);
    if (paused) {
      // frozen frame: the pause / hand-off card covers it, so only redraw when something changed (saves battery)
      ui.update(game);
      if (!needRender) return;
      needRender = false;
      world.update(0, physics, game); rig.cam.updateProjectionMatrix(); composer.render();
      return;
    }
    if (pulling) physics.plunger.pull = dragPull !== null ? dragPull : Math.min(1, (performance.now() - pullStartT) / 1000);
    else if (releaseT > 0) { releaseT -= dt; physics.plunger.pull = Math.max(0, physics.plunger.pull - dt * 14); }
    else physics.plunger.pull = Math.max(0, physics.plunger.pull - dt * 6);
    // fixed-step physics; a big moment (jackpot, multiball) freezes the ball for a few frames (hit-stop)
    let sim = 0;
    if (world.hitStop > 0) { world.hitStop = Math.max(0, world.hitStop - dt); renderAlpha = 1; }
    else {
      let sdt = dt;
      if (world.slowT > 0) { world.slowT = Math.max(0, world.slowT - dt); sdt = dt * SLOW_MO; } // the 'ball is lost' beat
      acc += sdt;
      let n = 0;
      while (acc >= STEP && n < MAX_STEPS) {
        for (const b of physics.balls) { b.ox = b.x; b.oy = b.y; }
        physics.step(STEP); acc -= STEP; sim += STEP; n++;
      }
      if (n === MAX_STEPS) acc = 0;
      renderAlpha = n ? Math.min(1, acc / STEP) : 1;
    }
    world.renderAlpha = renderAlpha; // draw balls between the last two physics steps (smooth at any refresh rate)
    game.update(sim);
    // after a tilt clears, flippers follow the fingers that are still down
    if (tiltWas && !physics.tilted) { physics.setFlipper('L', sideCount.L > 0); physics.setFlipper('R', sideCount.R > 0); }
    tiltWas = physics.tilted;
    if (game.state === 'attract') attractLamps(world, now);
    world.update(dt, physics, game);
    // camera follows the lowest (most dangerous) ball
    let fb = null;
    for (const b of physics.balls) if (b.mode !== 'held' && (!fb || b.y > fb.y)) fb = b;
    if (fb) { ballW.copy(world.ballWorld(fb)).applyMatrix4(tilt); }
    if (world.shake) { rig.shake = Math.max(rig.shake, world.shake); world.shake = 0; }
    rig.update(dt, fb ? ballW : null);
    composer.render();
    ui.update(game);
    // adaptive quality: drop resolution if the device can't keep ~55 fps
    fpsAcc += dt; fpsN++;
    if (fpsAcc > 2) {
      const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
      if (fps < 50 && pixelRatio > 1.1) { highT = 0; lowT++; if (lowT >= 2) { pixelRatio = Math.max(1, pixelRatio - 0.25); resize(); lowT = 0; } }
      else if (fps > 57 && pixelRatio < maxRatio()) { lowT = 0; highT++; if (highT >= 4) { pixelRatio = Math.min(maxRatio(), pixelRatio + 0.25); resize(); highT = 0; } } // smooth again for 8 s: win the sharpness back
      else { lowT = 0; highT = 0; }
    }
  }
  requestAnimationFrame(frame);
  window.__pinball = { game, physics, world, rig, ui, sound, start, version: APP_VERSION };
  const verEl = document.getElementById('appVersion'); if (verEl) verEl.textContent = 'v' + APP_VERSION;
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}

function attractLamps(world, now) {
  const t = now / 1000;
  let i = 0;
  for (const l of world.lamps.values()) { l.set(Math.sin(t * 3 - i * 0.7) > 0.3 ? 1 : 0); i++; }
}

boot().catch((e) => {
  console.error(e);
  $('#loadTxt').textContent = 'שגיאה בטעינה: ' + e.message;
});
