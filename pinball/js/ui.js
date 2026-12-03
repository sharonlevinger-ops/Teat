// DOM overlay: HUD, messages, popups, title / game-over screens, plunger button.
import { ACHIEVEMENTS, PRACTICE } from './game.js';
import * as L from './layout.js';

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class UI {
  constructor() {
    this.root = $('#ui');
    this.scoreEl = $('#score'); this.ballsEl = $('#balls'); this.multEl = $('#mult'); this.comboEl = $('#combo');
    this.msgEl = $('#msg'); this.toastEl = $('#toast'); this.popLayer = $('#pops');
    this.plungerBtn = $('#plunger'); this.plungerFill = $('#plungerFill');
    this.camName = $('#camName');
    this.goalEl = $('#goal'); this.goalSubEl = $('#goalSub'); this.frameEl = $('#frameFlash');
    this.td = { root: $('#topDisp'), score: $('#tdScore'), line: $('#tdLine'), msg: $('#tdMsg'), ball: $('#tdBall'), mult: $('#tdMult'), bonus: $('#tdBonus') };
    this.showcase = false;
    this.on = {}; // callbacks set by main: togglePlayer(id), removePlayer(id), addPlayer(name)
    this.popups = [];
    this.msgQueue = []; this.msgUntil = 0;
    this.shownScore = 0;
    this.project = null; // (x,y,h) -> {x,y} screen
  }

  // centre messages: big moments always get through; minor ones are dropped first, or skipped when the queue is busy
  message(title, sub = '', color = '#ffe08a', dur = 1.5, { minor = false } = {}) {
    if (minor && this.msgQueue.length) return;
    this.msgQueue.push({ title, sub, color, dur: minor ? Math.min(dur, 1) : dur, minor });
    while (this.msgQueue.length > 3) {
      const i = this.msgQueue.findIndex((m) => m.minor);
      this.msgQueue.splice(i >= 0 ? i : 0, 1);
    }
  }
  // red flash around the screen edge (nudge warning / tilt): seen without looking away from the ball
  flashFrame(strong = false) {
    const el = this.frameEl; if (!el) return;
    el.classList.remove('on', 'strong'); void el.offsetWidth; el.classList.add('on'); if (strong) el.classList.add('strong');
  }
  showNext(now) {
    const m = this.msgQueue.shift(); if (!m) return;
    this.msgEl.innerHTML = `<div class="t">${m.title}</div>${m.sub ? `<div class="s">${m.sub}</div>` : ''}`;
    this.msgEl.style.setProperty('--c', m.color);
    this.msgEl.classList.remove('show'); void this.msgEl.offsetWidth; this.msgEl.classList.add('show');
    if (this.showcase) { this.td.msg.innerHTML = this.msgEl.innerHTML; this.td.msg.style.setProperty('--c', m.color); this.td.root.classList.remove('msg'); void this.td.root.offsetWidth; this.td.root.classList.add('msg'); }
    this.msgUntil = now + m.dur * 1000;
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.remove('show'); void this.toastEl.offsetWidth; this.toastEl.classList.add('show');
  }

  popup(value, x, y) {
    if (!this.project) return;
    const now = performance.now();
    const sp = this.project(x, y, 40);
    // merge with a recent popup close by, so rapid hits show one growing number
    const near = this.popups.find((p) => now - p.t0 < 700 && Math.hypot(p.sx - sp.x, p.sy - sp.y) < 80);
    if (near) {
      near.value += value; near.el.textContent = '+' + fmt(near.value); near.t0 = now;
      near.el.classList.remove('bump'); void near.el.offsetWidth; near.el.classList.add('bump');
      return;
    }
    const el = document.createElement('div'); el.className = 'pop'; el.textContent = '+' + fmt(value);
    this.popLayer.appendChild(el);
    this.popups.push({ el, x, y, sx: sp.x, sy: sp.y, value, t0: now });
    while (this.popups.length > 4) { const p = this.popups.shift(); p.el.remove(); }
  }

  bonus(v, x) { this.message('בונוס סוף כדור', `${fmt(v)}${x > 1 ? ` (x${x})` : ''}`, '#ffd27a', 2.4); }

  cameraName(n) {
    this.camName.textContent = '🎥 ' + n;
    this.camName.classList.remove('show'); void this.camName.offsetWidth; this.camName.classList.add('show');
  }

  // showcase tables: themed top display replaces the floating score / goal / message
  setShowcase(on) { this.showcase = !!on; document.body.classList.toggle('showcase', this.showcase); }
  updateTop(game) {
    const set = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    set(this.td.score, this.scoreEl.textContent);
    const playing = game.state === 'playing';
    set(this.td.line, playing ? (game.tilt ? '⛔ TILT' : game.nextGoal()) : 'בחרו שולחן ולחצו שחק');
    set(this.td.ball, playing ? `כדור ${game.ballNum}/${game.maxBalls}` : '');
    set(this.td.mult, playing ? `מכפיל x${game.mult}` : '');
    set(this.td.bonus, playing ? `בונוס x${game.bonusX}` : '');
  }

  setPlunger(visible, pull) {
    this.plungerBtn.classList.toggle('on', visible);
    this.plungerFill.style.transform = `scaleY(${pull})`;
  }

  update(game) {
    const now = performance.now();
    if (now > this.msgUntil) { if (this.msgQueue.length) this.showNext(now); else { this.msgEl.classList.remove('show'); this.td.root.classList.remove('msg'); } }
    // rolling score counter
    const target = game.score;
    if (this.shownScore !== target) {
      const d = target - this.shownScore;
      this.shownScore += Math.abs(d) < 10 ? d : d * 0.18;
      this.scoreEl.textContent = fmt(this.shownScore);
    }
    const nb = game.practice ? 0 : game.maxBalls;
    const bl = `${game.ballNum}/${nb}`;
    if (this.ballsEl.dataset.v !== bl) { this.ballsEl.dataset.v = bl; this.ballsEl.innerHTML = Array.from({ length: nb }, (_, k) => k + 1).map((i) => `<i class="${i < game.ballNum ? 'used' : i === game.ballNum ? 'cur' : ''}"></i>`).join(''); }
    const who = game.players && game.players.length > 1 ? `${game.player.name} · ` : '';
    const mt = game.practice ? 'אימון' : `${who}x${game.mult}${game.bonusX > 1 ? ` · בונוס x${game.bonusX}` : ''}`;
    if (this.multEl.textContent !== mt) this.multEl.textContent = mt;
    const saveLeft = game.state === 'playing' && game.ballSave > 0 ? Math.ceil(game.ballSave) : 0;
    // combo and ball save side by side: the save countdown must stay visible while a combo runs
    const combo = game.combo >= 2 && game.time - game.lastShotT < 5 ? `קומבו x${game.combo}` : '';
    const ct = game.state === 'playing' && game.tilt ? '⛔ TILT' : [combo, saveLeft ? `🛡 ${combo ? '' : 'הצלת כדור '}${saveLeft}` : ''].filter(Boolean).join(' · ');
    if (this.comboEl.textContent !== ct) this.comboEl.textContent = ct;
    const goal = game.state === 'playing' ? game.nextGoal() : '';
    if (this.goalEl.textContent !== goal) this.goalEl.textContent = goal;
    this.goalEl.classList.toggle('on', !!goal && !this.msgEl.classList.contains('show'));
    const sub = game.goalSub ? game.goalSub() : '';
    if (this.goalSubEl) { if (this.goalSubEl.textContent !== sub) this.goalSubEl.textContent = sub; this.goalSubEl.classList.toggle('on', !!sub && !this.msgEl.classList.contains('show')); }
    if (this.showcase) this.updateTop(game);
    // popups follow their world position
    const msgBox = this.msgEl.classList.contains('show') ? this.msgEl.getBoundingClientRect() : null;
    this.popups = this.popups.filter((p) => {
      const age = (now - p.t0) / 1000;
      if (age > 1.1) { p.el.remove(); return false; }
      const s = this.project(p.x, p.y, 40);
      p.sx = s.x; p.sy = s.y;
      let py = s.y - age * 60;
      // never draw a score number on top of the message banner
      if (msgBox && py > msgBox.top - 12 && py < msgBox.bottom + 12 && s.x > msgBox.left - 40 && s.x < msgBox.right + 40) py = msgBox.bottom + 22;
      p.el.style.transform = `translate(${s.x}px, ${py}px) translate(-50%,-50%) scale(${1 + Math.min(age * 4, 0.3)})`;
      p.el.style.opacity = String(1 - Math.max(0, age - 0.6) * 2);
      return true;
    });
  }

  // ---------------------------------------------------------------- screens
  // model: { profiles, best, bestName, daily, hist, hasSave, standalone, season, weekly }
  renderTitle(m) {
    this.lastTitle = m;
    const best = m.best;
    $('#seasonLbl').textContent = m.season ? `✨ עונת ${m.season.name}` : '';
    // table picker + this table's name and art
    document.querySelector('#title h1').innerHTML = `<span>פינבול</span>${esc(L.TEXT.name)}`;
    document.querySelector('#title .bg').style.backgroundImage = `url(${L.ART.playfield})`;
    const tb = $('#tables');
    if (!tb.childElementCount) for (const t of L.TABLES) {
      const b = document.createElement('button');
      b.className = 'tbl'; b.dataset.id = t.id;
      b.style.backgroundImage = `url(${t.id === 'forest' ? 'assets/thumb.jpg' : `assets/tables/${t.id}/thumb.jpg`})`; // small thumbnails: the full art (~3 MB) would slow the real table's load
      b.innerHTML = `<span>${t.emoji} ${esc(t.name)}</span>`;
      b.addEventListener('click', (e) => { e.stopPropagation(); this.on.pickTable?.(t.id); });
      tb.appendChild(b);
    }
    for (const b of tb.children) b.classList.toggle('on', b.dataset.id === L.ID);
    const sel = m.profiles.selected;
    const box = $('#players'); box.innerHTML = '';
    for (const p of m.profiles.list) {
      const i = sel.indexOf(p.id);
      const b = document.createElement('button');
      b.className = 'chip' + (i >= 0 ? ' on' : '');
      b.innerHTML = `${esc(p.name)}${i >= 0 && sel.length > 1 ? `<span class="ord">${i + 1}</span>` : ''}${m.profiles.list.length > 1 ? '<span class="x" data-x="1" aria-label="מחיקה">✕</span>' : ''}`;
      b.addEventListener('click', (e) => { e.stopPropagation(); if (e.target.dataset.x) { this.confirmRemove(p, b); return; } this.on.togglePlayer?.(p.id); });
      box.appendChild(b);
    }
    const d = m.daily;
    $('#quickBest').innerHTML = `🏆 שיא של ${esc(m.bestName)}: <b>${fmt(best.score || 0)}</b>${d.streak ? ` · 🔥 רצף ${d.streak}` : ''}${d.doneToday ? ' · ✅ אתגר היום' : ''}`;
    $('#weeklyLbl').textContent = m.weekly ? `🗓 אתגר השבוע: ${m.weekly.name}` : '';
    $('#chalDaily').innerHTML = `<div class="dl">🎯 האתגר של היום${d.streak ? ` · רצף ${d.streak} 🔥` : ''}</div>${d.doneToday ? '✅ ' : ''}${esc(d.challenge.text)}`;
    $('#chalLbl').textContent = d.doneToday ? '· ✅ היום' : m.champ ? `· אליפות ${m.champ.idx + 1}/4` : '· יומי, שבועי ואליפות';
    $('#btnContinue').hidden = !m.hasSave;
    $('#champLbl').textContent = m.champ ? `· בתהליך: לוח ${m.champ.idx + 1}/4` : m.champBest && m.champBest.total ? `· שיא ${fmt(m.champBest.total)}` : '';
    const nag = $('#backupNag');
    nag.hidden = !(m.backupDays === null ? m.games >= 3 : m.backupDays >= 30);
    nag.textContent = m.backupDays === null ? '💾 עוד לא גיביתם את השיאים · להגדרות' : `💾 עברו ${m.backupDays} ימים מהגיבוי האחרון · לגיבוי`;
    $('#btnStart').textContent = sel.length > 1 ? `שחק (${sel.length} שחקנים)` : 'שחק';
    $('#installHint').hidden = !!m.standalone;
    $('#title').classList.add('show');
  }
  renderProfile(m = this.lastTitle) {
    const best = m.best;
    $('#profName').textContent = `👤 ${m.bestName}`;
    $('#bestScore').textContent = fmt(best.score || 0);
    $('#bestCombo').textContent = best.combo ? `x${best.combo}` : '—';
    $('#bestGames').textContent = String(best.games || 0);
    $('#achList').innerHTML = Object.entries(ACHIEVEMENTS).map(([id, name]) => `<li class="${best.achievements.includes(id) ? 'got' : ''}">${best.achievements.includes(id) ? '🏆' : '🔒'} ${name}</li>`).join('');
    const d = m.daily;
    const dl = $('#daily');
    dl.classList.toggle('done', d.doneToday);
    dl.innerHTML = `<div class="dl">🎯 האתגר של היום${d.streak ? ` · רצף ${d.streak} ${d.streak === 1 ? 'יום' : 'ימים'} 🔥` : ''}</div>${d.doneToday ? '✅ ' : ''}${esc(d.challenge.text)}`;
    const h = m.hist;
    $('#hist').innerHTML = h ? `ממוצע 10 אחרונים <b>${fmt(h.avg)}</b>${h.trend !== null ? ` ${h.trend >= 0 ? '▲' : '▼'}${Math.abs(Math.round(h.trend * 100))}%` : ''}<br>אחרונים: ${h.recent.map((v) => `<b>${fmt(v)}</b>`).join(' · ')}` : 'עוד אין משחקים';
    this.showScreen('profileScr');
  }
  renderWeekly(rule, table) {
    $('#weeklyRule').textContent = `${rule.name} · ${rule.text}`;
    $('#weeklyTable').innerHTML = table.length ? table.map((r, i) => `<li>${i === 0 ? '👑 ' : ''}${esc(r.name)}${r.remote ? ' 📨' : ''}<b>${fmt(r.score)}</b></li>`).join('') : '<li style="list-style:none">עוד אין תוצאות השבוע. תהיו הראשונים!</li>';
    this.showScreen('weeklyScr');
  }
  handoff(name, ball, last) {
    $('#handName').textContent = `תור של ${name}`;
    $('#handSub').textContent = `כדור ${ball}${last ? ' · ' + last : ''} · העבירו את הטלפון`;
    this.showScreen('handoffScr');
  }
  confirmRemove(p, chip) {
    if (chip.dataset.confirm) { this.on.removePlayer?.(p.id); return; }
    chip.dataset.confirm = '1';
    chip.innerHTML = `למחוק את ${esc(p.name)}? <span class="x" data-x="1">✓</span>`;
    setTimeout(() => { if (chip.isConnected && chip.dataset.confirm) this.on.refresh?.(); }, 2500);
  }
  showScreen(id, on = true) { $('#' + id).classList.toggle('show', on); }

  renderSettings(st) {
    for (const seg of document.querySelectorAll('#settingsScr .seg')) {
      const k = seg.dataset.key;
      for (const b of seg.querySelectorAll('button')) b.classList.toggle('on', String(st[k]) === b.dataset.val);
    }
  }

  renderPractice() {
    for (const b of document.querySelectorAll('[data-practice]')) { const p = PRACTICE[b.dataset.practice]; b.innerHTML = `${esc(p.name)}<small>${esc(p.flipper)}</small>`; }
  }

  renderRules(game) {
    const t = L.TEXT, gh = L.ART.gateHits || 3;
    const save = game ? ((game.rule && game.rule.ballSave !== undefined) ? game.rule.ballSave : (game.settings.ballSave ?? 10)) : 10;
    const one = (w) => w.replace(/ים$/, '');
    document.querySelector('#rulesScr .rl').innerHTML = [
      ['🔥 ' + t.towerHole, `3 כניסות ← ${t.mb1} (3 כדורים). במולטיבול: 2 מכות טוענות את הג׳קפוט, והרמפה הבאה או ${t.towerHole} אוספות אותו.`],
      ['🏰 ' + t.gate, `${gh} פגיעות ← ${t.gateOpen.replace('!', '')} (כל פתיחה נוספת דורשת עוד 2). כדור פנימה ← ${t.mb2.replace('!', '')}: 2 רמפות או הקפות טוענות את הג׳קפוט, ו${t.crystal} אוספת אותו. 3 ג׳קפוטים = ${t.saved.replace('!', '')}.`],
      ['⛏️ ' + t.mine, `כל רמפה, הקפה או כניסה ל${t.mine} מדליקה ${one(t.helpers)}. 7 ${t.helpers} ← ${t.treasure}.`],
      ['⚔️ ' + t.final, `${t.mb1} + ${t.mb2.replace('!', '')} + ${t.treasure} באותו משחק ← ${t.towerHole} פותח 45 שניות שבהן כל מכה היא ג׳קפוט.`],
      ['🎯 מכת פתיחה', 'כשהכדור על הקפיץ הפגוש הדולק מתחלף. שחררו את הקפיץ כשהפגוש הרצוי דולק, ופגיעה בו תוך 5 שניות = 50,000.'],
      ['💰 ג׳קפוט מתגבר', `גדל כל שנייה (עד 120,000) ונאסף ב${t.towerRamp}. הערך מופיע בשורה השנייה למעלה.`],
      ['⚡ ' + (t.streak || 'מצב כפול'), `5 × ${t.crystal} ← 20 שניות של ניקוד כפול. ההתקדמות מופיעה בשורה השנייה למעלה.`],
      ['🌀 ' + (t.poolJackpot || 'ג׳קפוט הבריכה'), 'כל מעבר שלישי בבריכה מדליק את הג׳קפוט, והמעבר הבא אוסף אותו.'],
      ['🛡 מטרות', `3 המטרות הנופלות ← ${t.mystery} דולק. 3 המגינים ← הצלת כדור 15 שניות (פעם אחת בכל כדור).`],
      ['✨ M-A-G-E', 'עברו בכל ארבע התעלות (הפליפרים מזיזים את האותיות) ← בונוס x+1. אם הצלות הצד עוד דולקות, הן מוחלפות בבונוס x+2.'],
      ['💥 ' + t.bumpers, 'כל 12 פגיעות בפגושים ← מכפיל x+1 (עד x5) עד סוף הכדור.'],
      ['💫 קומבו', 'מכות חשובות ברצף, תוך 5 שניות זו מזו, שוות בונוס הולך וגדל. רמפה מצד אחד ומיד מהצד השני (3 שניות) = קומבו צד לצד.'],
      ['🛟 הצלות', `${save ? `${save} השניות הראשונות של כל כדור · ` : ''}הצלה אחת בכל צד (שמאל וימין) לכל כדור: הכדור עולה וחוזר לפליפר. נורה ירוקה מהבהבת בתעלה = ההצלה בצד הזה עוד זמינה.`],
      ...(L.MISSIONS ? [['🎯 משימות', `היכנסו ל${t.mine} כדי להתחיל את המשימה הבאה (${L.MISSIONS.length} משימות: ${L.MISSIONS.map((m) => m.name).join(', ')}). לכל משימה זמן משלה; הצלחה = נקודות ובונוס x+1 (עד x${L.ART.bonusMax || 5}). כל המשימות ← ${(L.MISSION_FINAL || {}).name || 'מצב סיום'}.`]] : []),
      ...(L.flippers.some((f) => f.deck) ? [['⬆️ קומה עליונה', 'בקרחת הפגושים יש זוג פליפרים קטן שזז עם אותם כפתורים. השאירו את הכדור למעלה לעוד פגיעות בפגושים, או תנו לו לרדת באמצע.']] : []),
      ['⇡ ניעור', 'החלקה מהירה למעלה בצד שמאל דוחפת את הכדור ימינה, ובצד ימין שמאלה. 2 ניעורים תוך 5 שניות = אזהרה, 3 = TILT: הפליפרים מתים, ועד שהכדור נופל אין ניקוד, הצלה ובונוס. במקלדת: חץ למעלה או N.'],
    ].map(([h, d]) => `<li><b>${esc(h)}</b> ${esc(d)}</li>`).join('');
  }

  renderRulesLive(game) {
    this.renderRules(game);
    const el = $('#rulesLive');
    if (game.state !== 'playing' || game.practice) { el.textContent = ''; return; }
    el.innerHTML = `<b>עכשיו:</b> ${esc(game.nextGoal())}<br>${esc(L.TEXT.lock)} ${game.towerLocks}/3 · ${esc(L.TEXT.gate)} ${game.gateOpen ? 'פתוח' : game.castleHits + '/' + game.gateNeed()} · ${esc(L.TEXT.helpers)} ${game.dwarfs}/7 · M-A-G-E ${game.mage.filter(Boolean).length}/4${game.finalReady ? ' · ⚔️ הקרב האחרון מוכן' : ''}`;
  }

  practiceOver(key, st) {
    $('#overScore').textContent = `${st.hits}/${st.tries}`;
    $('#overRecord').innerHTML = `אימון ${esc(PRACTICE[key].name)} · ${st.tries ? Math.round((st.hits / st.tries) * 100) : 0}% הצלחה`;
    $('#overStats').innerHTML = '';
    $('#overPlayers').hidden = true; $('#overWeek').hidden = true;
    $('#overInsights').innerHTML = st.hits / Math.max(1, st.tries) < 0.3 ? `<li>${esc(PRACTICE[key].flipper)}: נסו ללחוץ כשהכדור קרוב יותר לקצה הפליפר</li>` : '<li>יפה! נסו עכשיו במשחק אמיתי</li>';
    $('#overAch').innerHTML = '';
    setTimeout(() => $('#over').classList.add('show'), 300);
  }

  hideTitle() { $('#title').classList.remove('show'); }

  gameOver(r) {
    $('#overScore').textContent = fmt(r.score);
    $('#overRecord').innerHTML = r.newRecord
      ? `🎉 שיא אישי חדש, ${esc(r.name)}! <small>(הקודם: ${fmt(r.prevBest)})</small>`
      : `השיא של ${esc(r.name)}: ${fmt(r.best.score)} · עוד ${fmt(Math.max(0, r.best.score - r.score))} לשיא`;
    $('#overRecord').classList.toggle('rec', r.newRecord);
    $('#overStats').innerHTML = `<span>קומבו שיא במשחק: <b>${r.combo ? 'x' + r.combo : '—'}</b></span><span>קומבו שיא כללי: <b>${r.best.combo ? 'x' + r.best.combo : '—'}</b></span>`;
    const rank = $('#overPlayers');
    rank.hidden = !r.players;
    if (r.players) rank.innerHTML = r.players.map((p, i) => `<li>${i === 0 ? '👑 ' : ''}${esc(p.name)}<b>${fmt(p.score)}</b>${p.newRecord ? ' 🎉' : ''}</li>`).join('');
    $('#overInsights').innerHTML = (r.insights || []).map((t) => `<li>${esc(t)}</li>`).join('');
    const ow = $('#overWeek');
    ow.hidden = !r.rule;
    if (r.rule) {
      ow.innerHTML = `<b>🗓 אתגר השבוע: ${esc(r.rule.name)}</b><br>${r.week.slice(0, 5).map((x, i) => `${i + 1}. ${esc(x.name)} ${fmt(x.score)}`).join(' · ')}`
        + r.codes.map((c) => `<div class="code"><code>${esc(c.code)}</code><button class="mini" data-copy="${esc(c.code)}">העתקה</button></div>`).join('')
        + '<div class="sd">שלחו את הקוד למשפחה כדי שיוסיפו את התוצאה לטבלה שלהם</div>';
      for (const b of ow.querySelectorAll('[data-copy]')) b.addEventListener('click', (e) => { e.stopPropagation(); this.copy(b.dataset.copy, b); });
    }
    $('#overAch').innerHTML = r.ach.length ? r.ach.map((a) => `<li class="got">🏆 ${ACHIEVEMENTS[a]}</li>`).join('') : '<li>נסו להשיג הישגים: מולטיבול, הצלת הנסיכה, מטמון…</li>';
    setTimeout(() => { $('#over').classList.add('show'); if (r.newRecord || (r.players && r.players.some((p) => p.newRecord))) this.confetti(); }, 1200);
  }
  hideOver() { $('#over').classList.remove('show'); }

  // copy text; falls back to selecting it when the clipboard is refused
  copy(text, btn) {
    const done = () => { if (btn) { const t = btn.textContent; btn.textContent = 'הועתק ✓'; setTimeout(() => { btn.textContent = t; }, 1500); } };
    const fallback = () => { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch { /* ignore */ } ta.remove(); };
    try { navigator.clipboard.writeText(text).then(done, fallback); } catch { fallback(); }
  }

  confetti() {
    const box = $('#confetti'); box.innerHTML = '';
    const cols = ['#ffd24a', '#7fe6ff', '#ff9ad0', '#b7ff8a', '#c39bff'];
    for (let i = 0; i < 90; i++) {
      const s = document.createElement('i');
      s.style.left = Math.random() * 100 + '%'; s.style.background = cols[i % cols.length];
      s.style.animationDelay = Math.random() * 1.2 + 's'; s.style.animationDuration = 2.2 + Math.random() * 1.8 + 's';
      s.style.transform = `rotate(${Math.random() * 360}deg)`;
      box.appendChild(s);
    }
  }
}
