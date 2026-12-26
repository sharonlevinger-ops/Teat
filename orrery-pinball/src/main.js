// Glue: DOM, input, HUD, saved data and the frame loop.
const $ = id => document.getElementById(id);
const store = (() => { const K = 'orrery-v1', def = { top: [], set: { sfx: true, music: true, calm: false }, seen: false, games: 0 }; let d = def; try { const r = JSON.parse(localStorage.getItem(K)); if (r && Array.isArray(r.top)) d = { ...def, ...r, top: r.top.filter(t => Number.isFinite(t?.s)).slice(0, 5), set: { ...def.set, ...r.set } }; } catch {} return { d, save() { try { localStorage.setItem(K, JSON.stringify(d)); } catch {} } }; })();

function boot() {
  const snd = new Sound(), fxq = []; let view = null, paused = false, slow = 0, run = 0, msg = null, count = 0, panel = 'menu';
  const g = new Game((e, d = {}) => fxq.push(e, d));
  try { view = new View($('stage'), g); } catch (err) { $('load').textContent = 'המכשיר לא הצליח להפעיל גרפיקה תלת־ממדית (WebGL).'; console.error(err); return; }
  const S = store.d.set; const applySet = () => { snd.sfx = S.sfx; snd.music = S.music; view.reduce = S.calm; for (const k of ['sfx', 'music', 'calm']) $('set-' + k).setAttribute('aria-pressed', S[k]); }; applySet();

  // --- layout ---
  const size = () => { const w = innerWidth, h = innerHeight, hud = $('hud').getBoundingClientRect().bottom, sb = parseFloat(getComputedStyle($('safe')).paddingBottom) || 0; view.resize(w, h, hud + 2, Math.max(2, sb * .5)); if (paused) view.render(0); };
  addEventListener('resize', size); addEventListener('orientationchange', () => setTimeout(size, 250)); size();

  // --- score drums ---
  const drums = []; let shown = 0;
  const setDrums = n => { const s = Math.round(n).toString().padStart(7, '0'); while (drums.length < s.length) { const d = document.createElement('i'), r = document.createElement('b'); r.textContent = '0123456789'.split('').join('\n'); d.append(r); $('drums').prepend(d); drums.unshift({ d, r, v: -1 }); } drums.forEach((q, i) => { const v = +s[i]; if (q.v !== v) { q.v = v; q.r.style.transform = `translateY(${-v * 10}%)`; } q.d.classList.toggle('sep', (s.length - i) % 3 === 0 && i > 0); }); };
  const resetDrums = () => { $('drums').textContent = ''; drums.length = 0; shown = 0; setDrums(0); }; resetDrums();

  // --- messages ---
  const say = (t, sub = '', secs = 2) => { msg = { t, sub, until: performance.now() + secs * 1000 }; };
  let bigT = 0; const big = (t, sub = '', cls = '', secs = 1.7) => { const b = $('big'); b.className = ''; void b.offsetWidth; $('bigT').textContent = t; $('bigS').textContent = sub; b.className = 'show ' + cls; clearTimeout(bigT); bigT = setTimeout(() => b.className = '', secs * 1000); };
  const pops = Array.from({ length: 8 }, () => { const s = document.createElement('span'); $('pops').append(s); return s; }); let popI = 0;
  const pop = (x, y, t, cls = '') => { const s = pops[popI++ % 8], [px, py] = view.project(x, y, 40); s.className = ''; void s.offsetWidth; s.textContent = t; s.style.left = Math.max(48, Math.min(innerWidth - 48, px)) + 'px'; s.style.top = py + 'px'; s.className = 'up ' + cls; };
  const status = () => {
    if (g.tilted) return ['TILT', 'השולחן ננעל עד הכדור הבא']; if (msg && performance.now() < msg.until) return [msg.t, msg.sub];
    const m = g.mission; if (g.wiz) return ['יישור הכוכבים', `${g.wiz.n}/6 יעדים · ${Math.ceil(g.wiz.t)} שנ׳`, g.wiz.t / CFG.rules.wizSecs]; if (g.multi) return g.multi.super ? ['סופר ג׳קפוט בשמש', fmt(CFG.score.superJackpot * g.multi.superN)] : ['ליקוי מלא', `ג׳קפוט ברמפות: ${fmt(g.multi.value)}`];
    if (m) return [`${MISSIONS[m.i].he}: ${MISSIONS[m.i].task} ${m.n}/${m.need}`, `${Math.ceil(m.t)} שנ׳`, m.t / MISSIONS[m.i].secs]; if (g.laneBall()) return ['שיגור', 'החזיקו ושחררו, או לחיצה קצרה'];
    if (g.eclipseReady) return ['הירח במקומו', 'פגעו בשמש להתחלת הליקוי']; if (g.done.length === 5) return ['כל הכוכבים נצפו', 'היכנסו למצפה ליישור הגדול']; if (g.missionOn) return ['המצפה פתוח', `התצפית הבאה: ${MISSIONS[g.sel].he}`]; return ['המצפה סגור', `עוד ${Math.max(1, 2 - g.relight)} מטרות פותחות אותו`];
  };

  // --- game events -> sound, light, text ---
  const on = {
    planet: d => { view.planets[d.i].f = 1; view.burst(d.x, d.y, 7, [0x8fd8ff, 0xff8a5a, 0xffe2a0][d.i]); view.light(d.x, d.y, [0x6fc0ff, 0xff6a3a, 0xffd88a][d.i]); view.kick(1.4); },
    sun: d => { view.sunF = d.soft ? .3 : 1; if (!d.soft) { view.burst(d.x, d.y, 12, 0xffa030, 220); view.light(d.x, d.y, 0xffa030, 40000); view.kick(2.2); } },
    sling: d => { view.burst(d.x, d.y, 5, 0xff7048); view.light(d.x, d.y, 0xff5530, 16000); view.kick(1); }, polaris: d => { view.burst(d.x, d.y, 9, 0xffffff); say('ניצלתם!', 'כוכב הצפון החזיר את הכדור', 1.2); },
    drop: d => { view.burst(d.x, d.y, 8, 0xcfeaff); view.lampFlash(/^luna/); }, target: d => { view.burst(d.x, d.y, 8, 0x7dffb0); view.lampFlash(/^st/); }, spot: () => say('השמש האירה אות', 'LUNA', 1.4),
    moon: d => { big('הירח מתקדם', `עוד ${d.left} עד לליקוי`, 'cool'); view.lampFlash(/^moon/, 1.4); }, eclipseReady: () => { big('השמש מתכסה', 'פגעו בשמש!', 'cool', 2); view.lampFlash(/./, 1); },
    eclipse: d => { big('ליקוי מלא', '3 כדורים · ג׳קפוט ברמפות', 'hot', 2.6); flash(); slow = .5; view.kick(8); view.burst(280, 330, 60, 0xff6a4a, 330); }, eclipseEnd: () => say('האור חוזר', '', 1.6),
    jackpot: d => { big('ג׳קפוט', fmt(d.v), 'hot', 1.3); view.burst(d.x, d.y, 34, 0xffd070, 300); view.kick(5); view.lampFlash(/./, .8); slow = .08; }, jackpotUp: d => say('הג׳קפוט גדל', fmt(d.v)), superLit: () => say('סופר ג׳קפוט!', 'פגעו בשמש', 2), super: d => { big('סופר ג׳קפוט', fmt(d.v), 'hot', 2.2); flash(); view.burst(280, 330, 80, 0xffd070, 380); view.kick(9); view.lampFlash(/./, 1.5); slow = .25; },
    shot: d => { pop(d.x, d.y, '+' + fmt(d.v)); view.lampFlash(new RegExp('^a_' + d.id), 1); view.burst(d.x, d.y, 8, 0x9fe8ff); }, combo: d => { say(`קומבו ×${d.n}`, '+' + fmt(d.v), 1.6); pop(d.x, d.y - 40, `×${d.n}`, 'gold'); if (d.n > 2) view.lampFlash(/^a_/, .8); },
    mission: d => { const M = MISSIONS[d.m.i]; big(M.he, `${d.m.need} ${M.task} ב־${d.m.t} שניות`, 'gold', 2.1); view.lampFlash(/^p/, 1); }, missionStep: d => { pop(280, 640, '+' + fmt(d.v), 'gold'); view.lampFlash(/^p/, .5); }, missionDone: d => { big('תצפית הושלמה', fmt(d.v), 'gold', 2.2); view.burst(280, 715, 60, 0xffe08a, 300); view.lampFlash(/^p|core/, 2); view.kick(4); slow = .12; }, missionFail: () => say('התצפית נגמרה', 'אפשר לנסות שוב'),
    wizReady: () => { big('כל הכוכבים נצפו', 'היכנסו למצפה', 'gold', 2.4); }, wiz: () => { big('יישור הכוכבים', '60 שניות · 6 יעדים · מיליון לכל אחד', 'gold', 2.6); flash(); view.lampFlash(/./, 2); }, wizHit: d => { big(`${d.n}/6`, fmt(d.v), 'gold', 1.1); view.burst(d.x, d.y, 40, 0xffe08a, 300); view.kick(4); }, wizAll: d => { big('יישור מושלם', fmt(d.v), 'hot', 3); flash(); view.kick(9); slow = .3; }, wizEnd: () => say('הכוכבים ממשיכים', 'סבב חדש וקשה יותר', 2.4),
    wellLit: () => { say('באר הכבידה פתוחה', 'גלגלו את הכדור אל הדיסק', 2); view.lampFlash(/^core/, 1); }, wellIn: d => { big('באר כבידה', '', 'cool', 1.4); }, wellOut: d => { pop(280, 660, '+' + fmt(d.v), 'gold'); view.burst(280, 715, 46, 0x8fd8ff, 330); view.light(280, 715, 0x8fd8ff, 60000); view.kick(5); },
    wormOpen: () => say('חור תולעת נפתח', 'מאחורי LUNA, ל־7 שניות', 2.4), worm: d => { big('חור תולעת', fmt(d.v), 'cool', 1.7); view.burst(50, 672, 44, 0xb890ff, 280); view.lampFlash(/^luna|^lane/, 1.4); view.kick(3); },
    skill: d => { big('שיגור מדויק', fmt(d.v), 'gold', 1.5); view.lampFlash(/^lane/, 1.4); }, lanes: d => { say(`מכפיל ×${d.mult}`, '+' + fmt(d.v)); view.lampFlash(/^x|^lane/, 1.2); }, saved: () => { say('הכדור ניצל', 'משגרים שוב', 1.8); view.lampFlash(/^save/, 1.4); }, kickback: d => { say('הוחזר!', '', 1.2); view.burst(40, 880, 18, 0x7dffb0, 240); view.kick(3); }, kickLit: () => say('ההחזרה נטענה', 'המסלול השמאלי מוגן'), obsLit: () => say('המצפה נפתח', '', 1.6),
    extraBall: () => { big('כדור נוסף', '', 'gold', 1.8); view.lampFlash(/./, 1); }, danger: () => say('זהירות', 'עוד ניעור והשולחן יינעל', 1.4), nudge: d => view.kick(4), tilt: () => { big('TILT', '', 'hot', 1.6); }, launch: () => view.kick(1.5), outlane: () => view.lampFlash(/^kick/, .6),
    bonus: d => { if (d.tilted) return; $('bonusS').textContent = `${d.shots} מסלולים · ${d.planets} כוכבים · ×${d.mult}`; $('bonusV').textContent = '+' + fmt(d.total); $('bonus').classList.add('show'); }, nextBall: d => { $('bonus').classList.remove('show'); say(d.again ? 'שחקו שוב' : `כדור ${g.ball} מתוך ${CFG.rules.balls}`, '', 1.6); }, gameOver: () => { $('bonus').classList.remove('show'); setTimeout(over, 500); }, mode: () => { snd.mode = g.multi ? 'eclipse' : g.wiz ? 'wiz' : g.mission ? 'mission' : 'calm'; },
  };
  const flash = () => { if (S.calm) return; const f = $('flash'); f.className = ''; void f.offsetWidth; f.className = 'go'; };

  // --- panels ---
  const show = id => { panel = id; for (const p of document.querySelectorAll('.panel')) p.hidden = p.id !== id; document.body.classList.toggle('inmenu', !!id); snd.paused = !!id && id !== 'menu' && id !== 'over'; if (id) { const s = $(id); s.scrollTop = 0; } };
  const topHtml = me => store.d.top.length ? store.d.top.map((t, i) => `<li${i === me ? ' class="me"' : ''}><span>${i + 1}</span><b>${fmt(t.s)}</b><time>${new Date(t.d).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric' })}</time></li>`).join('') : '<li class="none">עוד אין שיאים. המשחק הראשון קובע.</li>';
  const menu = () => { g.newState(); g.raiseLuna(); g.state = 'MENU'; g.world.balls.length = 0; fxq.length = 0; snd.mode = 'calm'; $('best').textContent = store.d.top[0] ? 'השיא שלך: ' + fmt(store.d.top[0].s) : 'שולחן אחד. שלושה כדורים. ליקוי אחד.'; show('menu'); };
  const play = () => { snd.unlock(); g.world.flippers.forEach(f => f.pressed = false); keys.clear(); touches.clear(); fxq.length = 0; msg = null; paused = false; count = 0; $('count').textContent = ''; $('bonus').classList.remove('show'); resetDrums(); snd.mode = 'calm'; g.start(); show(null); wake(); if (!store.d.seen) { $('hint').classList.add('show'); store.d.seen = true; store.save(); } };
  function over() {
    const s = Math.round(g.score), rec = { s, d: Date.now() }; const old = store.d.top[0]?.s || 0; store.d.top.push(rec); store.d.top.sort((a, b) => b.s - a.s); store.d.top.length = Math.min(5, store.d.top.length); store.d.games++; store.save(); const me = store.d.top.indexOf(rec), q = g.stats;
    $('overS').textContent = fmt(s); $('overB').textContent = me === 0 && s > 0 ? 'שיא חדש!' : `השיא שלך: ${fmt(old)}`; $('overB').classList.toggle('new', me === 0 && s > 0);
    $('stats').innerHTML = [['תצפיות', q.missions], ['ליקויים', q.eclipses], ['ג׳קפוטים', q.jackpots], ['רמפות', q.ramps], ['מסלולים', q.orbits], ['קומבו שיא', '×' + Math.max(1, q.combo)]].map(([a, b]) => `<div><b>${b}</b>${a}</div>`).join(''); $('top').innerHTML = topHtml(me); show('over');
  }
  const pause = () => { if (g.state !== 'PLAYING' && g.state !== 'BONUS') return; paused = true; count = 0; $('count').textContent = ''; release(); show('pause'); };
  const resume = () => { show(null); $('confirm').hidden = true; if (g.laneBall()) { paused = false; return; } count = 3; const id = ++run, tick = () => { $('count').textContent = count; setTimeout(() => { if (!count || id !== run) return; if (--count) tick(); else { $('count').textContent = ''; paused = false; } }, 420); }; tick(); };
  const tap = (id, f) => $(id).addEventListener('click', e => { snd.unlock(); snd.play('ui'); f(e); });
  tap('go', play); tap('again', play); tap('btnPause', pause); tap('resume', resume); tap('home', menu); tap('quit', () => { $('confirm').hidden = !$('confirm').hidden; }); tap('quitYes', () => { $('confirm').hidden = true; paused = false; $('bonus').classList.remove('show'); menu(); });
  let from = 'menu'; for (const [b, p] of [['toRules', 'rules'], ['toSet', 'settings'], ['toTop', 'scores'], ['pRules', 'rules'], ['pSet', 'settings']]) tap(b, () => { from = panel; if (p === 'scores') $('top2').innerHTML = topHtml(-1); show(p); }); document.querySelectorAll('.back').forEach(b => b.addEventListener('click', () => { snd.play('ui'); show(from); }));
  for (const k of ['sfx', 'music', 'calm']) tap('set-' + k, () => { S[k] = !S[k]; applySet(); store.save(); });
  let lock = null; const wake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); snd.ctx?.suspend().catch(() => {}); } else { snd.ctx?.resume().catch(() => {}); if (!panel) wake(); } }); addEventListener('blur', () => release()); $('stage').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); }); $('stage').addEventListener('webglcontextrestored', () => location.reload());

  // --- input: each half of the screen is a flipper, a quick swipe nudges ---
  const touches = new Map(), keys = new Set(); const sides = () => { let L = keys.has('L'), R = keys.has('R'); for (const t of touches.values()) t.side === 'L' ? L = true : R = true; g.flip('L', L); g.flip('R', R); }; function release() { touches.clear(); keys.clear(); g.chargeEnd(); sides(); }
  const field = $('field'), live = () => !paused && !panel;
  field.addEventListener('pointerdown', e => { snd.unlock(); e.preventDefault(); if (!live()) return; $('hint').classList.remove('show'); touches.set(e.pointerId, { side: e.clientX < innerWidth / 2 ? 'L' : 'R', x: e.clientX, y: e.clientY, t: performance.now(), n: false }); sides(); });
  field.addEventListener('pointermove', e => { const t = touches.get(e.pointerId); if (!t || t.n || !live()) return; const N = CFG.nudge, dx = e.clientX - t.x, dy = e.clientY - t.y; if (performance.now() - t.t > N.swipeMs) return; if (-dy > N.swipePx || Math.abs(dx) > N.swipePx * 1.2) { t.n = true; g.nudge(-dy > N.swipePx ? 0 : Math.sign(dx), 1); } });
  const up = e => { if (touches.delete(e.pointerId)) sides(); }; for (const t of ['pointerup', 'pointercancel']) addEventListener(t, up);
  const L = $('launch'); L.addEventListener('pointerdown', e => { e.preventDefault(); snd.unlock(); if (live()) { try { L.setPointerCapture(e.pointerId); } catch {} g.chargeStart(); $('hint').classList.remove('show'); } }); for (const t of ['pointerup', 'pointercancel']) L.addEventListener(t, () => g.chargeEnd());
  for (const el of [field, L]) for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, e => e.preventDefault(), { passive: false }); for (const t of ['contextmenu', 'gesturestart', 'selectstart']) document.addEventListener(t, e => e.preventDefault());
  const K = { ArrowLeft: 'L', KeyZ: 'L', ArrowRight: 'R', KeyM: 'R', Slash: 'R' }; addEventListener('keydown', e => { if (e.repeat || panel && e.code !== 'Escape') return; snd.unlock(); if (K[e.code]) { keys.add(K[e.code]); if (live()) sides(); } else if (e.code === 'Space' && live()) { e.preventDefault(); g.chargeStart(); } else if (e.code === 'ArrowUp' && live()) g.nudge(0, 1); else if (e.code === 'KeyP' || e.code === 'Escape') paused ? panel === 'pause' && resume() : pause(); }); addEventListener('keyup', e => { if (K[e.code]) { keys.delete(K[e.code]); sides(); } else if (e.code === 'Space') g.chargeEnd(); });

  // --- frame loop ---
  let prev = performance.now(), txt = ''; const put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
  function frame(now) {
    requestAnimationFrame(frame); let dt = Math.min(.05, Math.max(0, (now - prev) / 1000)); prev = now; if (panel === 'pause' || (paused && panel)) { return; }
    slow = Math.max(0, slow - dt); const gd = paused ? 0 : dt * (slow > 0 && !S.calm ? .35 : 1); if (gd) g.update(gd);
    for (let i = 0; i < fxq.length; i += 2) { snd.play(fxq[i], fxq[i + 1]); on[fxq[i]]?.(fxq[i + 1]); } fxq.length = 0;
    if (shown !== g.score) { const d = g.score - shown; shown = Math.abs(d) < 12 ? g.score : shown + d * Math.min(1, dt * 11); setDrums(shown); }
    if (g.state !== 'MENU') { const [a, b, p] = status(); const k = a + b; if (k !== txt) { txt = k; put($('stA'), a); put($('stB'), b); } $('bar').style.transform = `scaleX(${p === undefined ? 0 : Math.max(0, Math.min(1, p))})`; put($('ballN'), g.extra ? `${Math.min(3, g.ball)}/3 +${g.extra}` : `${Math.min(3, g.ball)}/3`); put($('multN'), '×' + g.mult); $('tiltM').style.transform = `scaleX(${Math.min(1, g.tilt)})`; }
    const lb = !!g.laneBall() && !paused; L.classList.toggle('show', lb); if (lb) L.style.setProperty('--p', g.charge); document.body.classList.toggle('dark', !!g.multi); snd.tick(); view.render(dt);
  }
  if (location.hash === '#debug') window.__pb = { g, view, snd, play, over, big };
  $('ver').textContent = 'גרסה ' + GAME_VERSION; menu(); $('load').remove(); requestAnimationFrame(frame);
}
(async () => { try { await Promise.race([Promise.all(['Marcellus', 'Marcellus SC'].map(f => document.fonts.load(`20px "${f}"`))), new Promise(r => setTimeout(r, 2500))]); } catch {} setTimeout(boot, 30); })();
