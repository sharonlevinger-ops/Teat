// Table editor.
//  * Built-in tables: draw extra colliders over the art, test them with a real
//    ball, export builder code.
//  * No-code tables: upload any image, add a ready-made layout (flippers,
//    slings, shooter lane), add bumpers/ramps/targets/holes, set points and
//    simple rules per element, test, then "save & play" - the table appears in
//    the game's table list. Tables travel between phones as .json files.
import { Game } from './engine/game.js';
import { TABLES } from './tables/index.js';
import { store } from './engine/store.js';
import { VERSION } from './engine/version.js';
import { makeCustomTable, customStore, imageStore, templateEls, validDef, missingParts, slugify, SAFE_ID, LIMITS, DEFAULT_POINTS, GROUPS, CUSTOM_VERSION } from './engine/custom.js';

const $ = (id) => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const params = new URLSearchParams(location.search);
const IMG_W = 704;                       // every uploaded image is scaled to this width (same physics scale as the built-in tables)

// ---- tools -----------------------------------------------------------------------
const TOOLS = {
  select: { label: '✋ בחירה / גרירה', help: 'הקישו על אלמנט כדי לבחור · גררו נקודה כדי להזיז' },
  wall: { label: 'קיר', help: 'הקישו נקודות לאורך הקיר, ואז "סיים צורה"', multi: true, color: '#ffd23c' },
  bumper: { label: 'באמפר', help: 'הקישו מרכז, ואז נקודה על השפה', taps: 2, color: '#5ff6e8' },
  post: { label: 'פוסט', help: 'הקישו מרכז, ואז נקודה על השפה', taps: 2, color: '#b8c0ff' },
  sling: { label: 'סלינג', help: '3 נקודות: קצה עליון, קצה תחתון (הצד הקופץ), פינה חיצונית', taps: 3, color: '#ff8ae6' },
  rollover: { label: 'רול-אובר', help: 'הקישו על מרכז הרול-אובר', taps: 1, color: '#ffa040' },
  target: { label: 'מטרה', help: 'הקישו שני קצוות של המטרה', taps: 2, color: '#9dff4a' },
  hole: { label: 'סקופ/חור', help: 'הקישו שתי פינות מנוגדות', taps: 2, color: '#ff5a5a' },
  ramp: { label: 'רמפה', help: 'נקודה ראשונה = מרכז הכניסה, ואז לאורך המסלול עד היציאה, ואז "סיים צורה"', multi: true, color: '#6aff6a' },
  flipper: { label: 'פליפר', help: 'הקישו על הציר, ואז על הקצה (במצב מנוחה)', taps: 2, color: '#ffffff' },
  plunger: { label: 'שיגור', help: 'הקישו על הקיר השמאלי ואז הימני של מסלול השיגור, בגובה ראש הקפיץ', taps: 2, color: '#c9ccd6', customOnly: true },
};
const needPts = (t) => (TOOLS[t].multi ? 2 : TOOLS[t].taps);

// ---- state -----------------------------------------------------------------------
let tableId = TABLES[params.get('table')] ? params.get('table') : Object.keys(TABLES)[0];
let custom = null;            // no-code table: { id, name, w, h, image, accent }
let img = null, y0 = 0, W = 704, H = 1400;
let zoom = 0.8, tool = 'wall', pending = [], selected = -1;
let els = [];                 // elements: { id, type, pts: [[x,y]...], points?, group?, mode?, lockN? }
let overlay = null;           // existing colliders of a built-in table (read-only)
let test = null;              // running test game

// ---- drafts ---------------------------------------------------------------------------
const draftKey = () => 'pb-editor-' + (custom ? 'custom' : tableId);
const cleanEls = (list) => (Array.isArray(list) ? list : []).filter((e) => TOOLS[e?.type] && Array.isArray(e.pts) && e.pts.length >= needPts(e.type));
function loadDraft() {
  try {
    const d = JSON.parse(store.get(draftKey()) || 'null');
    els = cleanEls(custom ? d?.els : d);
  } catch { els = []; }
  ensureIds();
}
let draftImgSaved = null, warnedFull = false;
function warnFull(what) {
  if (warnedFull) return; warnedFull = true;
  $('help').textContent = `⚠️ אין מקום במכשיר: ${what} לא נשמר/ה. שמרו קובץ ("⤴ שתף כקובץ") או מחקו שולחן ישן.`;
}
function saveDraft() {
  let rec = custom ? { custom, els } : els;
  // the draft's image lives in IndexedDB (big), the rest in localStorage (small)
  if (custom?.image && imageStore.ok) {
    rec = { custom: { ...custom, image: 'idb' }, els };
    if (draftImgSaved !== custom.image) {
      const img = custom.image; draftImgSaved = img;
      imageStore.put('draft', img).then((ok) => { if (!ok) { draftImgSaved = null; warnFull('התמונה'); } });
    }
  }
  try { localStorage.setItem(draftKey(), JSON.stringify(rec)); warnedFull = false; }
  catch {
    if (custom) try { localStorage.setItem(draftKey(), JSON.stringify({ custom: { ...custom, image: null }, els })); warnFull('התמונה'); return; } catch { /* full */ }
    warnFull('הטיוטה');
  }
}
function ensureIds() {
  const used = new Set();
  for (const e of els) { if (!e.id || !SAFE_ID.test(e.id) || used.has(e.id)) e.id = nextId(e.type, used); used.add(e.id); }
}
function nextId(type, used = new Set(els.map((e) => e.id))) { let n = 1; while (used.has(type + n)) n++; return type + n; }

// stub services so the real Game can run headless inside the editor
const SFX = { play() {}, loops() {}, unlock() {}, setPaused() {}, update() {} };
const INPUT = { left: false, right: false, plunger: false };

// ---- table picker ------------------------------------------------------------------
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function renderTableSel(value) {
  const mine = customStore.list();
  $('tableSel').innerHTML = `<optgroup label="שולחנות מובנים">${Object.values(TABLES).map((t) => `<option value="${t.id}">${t.name}</option>`).join('')}</optgroup>`
    + (mine.length ? `<optgroup label="השולחנות שלי">${mine.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')}</optgroup>` : '')
    + '<option value="__draft">✏️ טיוטה (תמונה חדשה)</option>';
  $('tableSel').value = value;
}
$('tools').innerHTML = Object.entries(TOOLS).map(([k, t]) => `<button data-tool="${k}" class="${t.customOnly ? 'customOnly' : ''}">${t.label}</button>`).join('');
$('tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
function setTool(t) {
  tool = t; pending = [];
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $('help').textContent = TOOLS[t].help; draw();
}
function setMode() {
  document.body.classList.toggle('custom', !!custom);
  if (!custom && TOOLS[tool].customOnly) setTool('wall');
  $('btnDeleteTable').classList.toggle('hidden', !(custom && custom.id && customStore.get(custom.id)));
  renderProps();
}

// built-in table: its art + its colliders as a read-only overlay
function loadTable(id) {
  custom = null; tableId = id;
  const T = TABLES[id];
  W = T.width; y0 = T.view?.y0 ?? 0; H = (T.view?.y1 ?? T.height) - y0;
  overlay = new Game(T, { sfx: SFX, input: INPUT, haptics: null });
  img = new Image(); img.onload = () => { resize(); }; img.src = T.assets.playfield;
  selected = -1; loadDraft(); setMode(); resize();
  renderTableSel(id);
  history.replaceState(null, '', '?table=' + encodeURIComponent(id));
}
// no-code table (a saved one, an imported file, or the draft)
function openCustom(def, { fromDraft = false } = {}) {
  custom = { id: def.id || null, name: def.name || 'השולחן שלי', w: def.w, h: def.h, image: def.image, accent: def.accent };
  W = def.w; H = def.h; y0 = 0; overlay = null; selected = -1;
  els = cleanEls(def.els); ensureIds();
  img = null;
  if (def.image) { img = new Image(); img.onload = () => draw(); img.src = def.image; }
  if (!fromDraft) saveDraft();
  setMode(); resize();
  const saved = !!(custom.id && customStore.get(custom.id));
  renderTableSel(saved ? custom.id : '__draft');
  history.replaceState(null, '', saved ? '?table=' + encodeURIComponent(custom.id) : '?new=1');
  $('help').textContent = def.image ? TOOLS[tool].help : 'העלו תמונה ("🖼 תמונה חדשה") כדי להתחיל';
}
function openDraft() {
  let d = null;
  try { d = JSON.parse(store.get('pb-editor-custom') || 'null'); } catch { d = null; }
  if (d?.custom?.image === 'idb') { d.custom.image = imageStore.get('draft'); draftImgSaved = d.custom.image; }
  if (d?.custom) openCustom({ ...d.custom, els: d.els }, { fromDraft: true });
  else openCustom({ name: 'השולחן שלי', w: IMG_W, h: 1130, image: null, els: [] }, { fromDraft: true });
}
$('tableSel').addEventListener('change', (e) => {
  stopTest();
  const v = e.target.value;
  if (v === '__draft') openDraft();
  else if (TABLES[v]) loadTable(v);
  else { const d = customStore.get(v); if (d) openCustom(d); }
});

// upload: scale to the standard width and keep it as a JPEG data URL (fits on the device)
function imageToDataURL(im) {
  const k = IMG_W / im.naturalWidth, w = IMG_W, h = Math.min(2400, Math.round(im.naturalHeight * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(im, 0, 0, w, h);
  return { url: c.toDataURL('image/jpeg', 0.85), w, h };
}
$('imgFile').addEventListener('change', (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => {
    stopTest();
    const { url: data, w, h } = imageToDataURL(im);
    URL.revokeObjectURL(url);
    const keep = custom && !custom.image ? els : [];   // elements drawn before the image are kept
    openCustom({ name: f.name.replace(/\.[^.]+$/, '').slice(0, 30) || 'השולחן שלי', w, h, image: data, els: keep });
    if (!els.length) $('help').textContent = 'טיפ: "✨ פריסה בסיסית" מוסיף פליפרים, סלינגים ומסלול שיגור. גררו נקודות כדי להתאים לתמונה.';
  };
  im.onerror = () => alert('לא ניתן לקרוא את התמונה');
  im.src = url;
});

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.style.width = W * zoom + 'px'; cv.style.height = H * zoom + 'px';
  cv.width = Math.round(W * zoom * dpr); cv.height = Math.round(H * zoom * dpr);
  draw();
}
$('zIn').onclick = () => { zoom = Math.min(3, zoom * 1.25); resize(); };
$('zOut').onclick = () => { zoom = Math.max(0.3, zoom / 1.25); resize(); };

// ---- input: taps add points, select mode picks + drags points --------------------------
// image coordinates, kept inside the image so a saved/exported table always passes validDef
const toImg = (e) => { const r = cv.getBoundingClientRect(); return [Math.max(0, Math.min(W, Math.round((e.clientX - r.left) / zoom))), Math.max(0, Math.min(H, Math.round((e.clientY - r.top) / zoom + y0)))]; };
let drag = null, dragged = false;
function vertexAt([x, y]) {
  let best = null, bd = 18 / zoom;
  const order = selected >= 0 ? [selected, ...els.keys()] : [...els.keys()];
  for (const i of order) {
    els[i].pts.forEach((p, k) => { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = { i, k }; } });
    if (best && i === selected) break;   // prefer the selected element's points
  }
  return best;
}
// a finger on a point must drag the point, not scroll the page
cv.addEventListener('touchstart', (e) => {
  if (test || tool !== 'select' || e.touches.length > 1) return;
  if (vertexAt(toImg(e.touches[0]))) e.preventDefault();
}, { passive: false });
cv.addEventListener('pointerdown', (e) => {
  dragged = false;
  if (test || tool !== 'select') return;
  const v = vertexAt(toImg(e));
  if (v) { drag = v; selected = v.i; cv.setPointerCapture?.(e.pointerId); renderProps(); draw(); }
});
cv.addEventListener('pointermove', (e) => {
  const p = toImg(e);
  $('pos').innerHTML = `x <b>${p[0]}</b> , y <b>${p[1]}</b>`;
  if (!drag) return;
  els[drag.i].pts[drag.k] = p; dragged = true; draw();
});
const endDrag = () => { if (drag && dragged) saveDraft(); drag = null; };
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);
cv.addEventListener('click', (e) => {
  if (dragged) { dragged = false; return; }
  const p = toImg(e);
  if (test) { spawnTestBall(p); return; }
  if (tool === 'select') { selected = pick(p); renderProps(); draw(); return; }
  if (custom && !custom.image) { $('help').textContent = 'קודם העלו תמונה ("🖼 תמונה חדשה")'; return; }
  pending.push(p);
  const T = TOOLS[tool];
  if (!T.multi && pending.length >= T.taps) commit();
  draw();
});
function commit() {
  if (pending.length < needPts(tool)) return;
  els.push({ id: nextId(tool), type: tool, pts: pending.slice() });
  pending = []; selected = els.length - 1; saveDraft(); renderProps(); draw();
}
$('btnDone').onclick = commit;
$('btnUndo').onclick = () => { if (pending.length) pending.pop(); else if (els.length) { els.pop(); selected = -1; } saveDraft(); renderProps(); draw(); };
$('btnDel').onclick = () => { if (selected >= 0) { els.splice(selected, 1); selected = -1; saveDraft(); renderProps(); draw(); } };
$('btnClear').onclick = () => { if (confirm('למחוק את כל האלמנטים שציירת?')) { els = []; pending = []; selected = -1; saveDraft(); renderProps(); draw(); } };
addEventListener('keydown', (e) => {
  if (e.target.closest?.('input, select')) return;
  if (e.key === 'Enter') commit();
  if (e.key === 'Escape') { pending = []; draw(); }
  if (test && (e.key === 'ArrowLeft' || e.key === 'z')) INPUT.left = true;
  if (test && (e.key === 'ArrowRight' || e.key === '/')) INPUT.right = true;
});
addEventListener('keyup', (e) => { if (e.key === 'ArrowLeft' || e.key === 'z') INPUT.left = false; if (e.key === 'ArrowRight' || e.key === '/') INPUT.right = false; });

function pick([x, y]) {
  let best = -1, bd = 14 / zoom;
  els.forEach((el, i) => {
    for (let k = 0; k < el.pts.length; k++) {
      const a = el.pts[k], b = el.pts[k + 1] || a;
      const d = distSeg(x, y, a, b);
      if (d < bd) { bd = d; best = i; }
    }
  });
  return best;
}
function distSeg(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}

// ---- no-code rules: per-element properties ------------------------------------------
function renderProps() {
  const el = els[selected], box = $('props');
  if (!custom || !el || test) { box.classList.add('hidden'); return; }
  const scoring = !['wall', 'post', 'flipper', 'plunger'].includes(el.type);
  let h = `<b>${TOOLS[el.type].label}</b> <small dir="ltr">${esc(el.id)}</small>`;
  if (scoring) h += `<label>נקודות <input type="number" inputmode="numeric" min="0" step="100" data-p="points" value="${el.points ?? DEFAULT_POINTS[el.type]}"></label>`;
  if (el.type === 'rollover' || el.type === 'target') h += `<label>קבוצה <select data-p="group"><option value="">ללא</option>${GROUPS.map((g) => `<option ${el.group === g ? 'selected' : ''}>${g}</option>`).join('')}</select></label>`;
  if (el.type === 'hole') {
    h += `<label>סוג <select data-p="mode"><option value="lock" ${(el.mode || 'lock') === 'lock' ? 'selected' : ''}>נעילה → Multiball</option><option value="score" ${el.mode === 'score' ? 'selected' : ''}>נקודות בלבד</option></select></label>`;
    if ((el.mode || 'lock') === 'lock') h += `<label>נעילות <input type="number" min="1" max="5" data-p="lockN" value="${el.lockN || 3}"></label>`;
  }
  if (el.type === 'wall') h += `<label><input type="checkbox" data-p="metal" ${el.metal ? 'checked' : ''}> מסילת מתכת חלקה</label>`;
  box.innerHTML = h; box.classList.remove('hidden');
}
$('props').addEventListener('change', (e) => {
  const k = e.target.dataset.p, el = els[selected]; if (!k || !el) return;
  if (e.target.type === 'checkbox') el[k] = e.target.checked;
  else if (e.target.type === 'number') { const v = Math.max(0, Math.round(+e.target.value || 0)); el[k] = k === 'lockN' ? Math.min(5, Math.max(1, v)) : Math.min(1e7, v); }
  else el[k] = e.target.value || undefined;
  saveDraft(); renderProps(); draw();
});

// ready-made bottom layout for a new image
$('btnTemplate').onclick = () => {
  if (!custom) return;
  if (!custom.image) { alert('קודם העלו תמונה'); return; }
  if (els.some((e) => e.type === 'flipper') && !confirm('כבר יש פליפרים. להוסיף פריסה נוספת?')) return;
  for (const e of templateEls(H)) els.push({ ...e, id: nextId(e.type) });
  saveDraft(); setTool('select');
  $('help').textContent = 'נוספה פריסה בסיסית. גררו נקודות כדי להתאים לציור, ואז "▶ בדיקה".';
};

// ---- elements -> builder calls (built-in tables: code export) -------------------------
const R = (v) => Math.round(v);
function elementCode(el, i) {
  const p = el.pts, id = JSON.stringify(SAFE_ID.test(el.id || '') ? el.id : `${el.type}${i + 1}`).slice(1, -1), pts = (a) => '[' + a.map(([x, y]) => `[${x}, ${y}]`).join(', ') + ']';
  const rad = () => R(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]));
  switch (el.type) {
    case 'wall': return `b.wall(${pts(p)}, { style: 'none', e: 0.3 });`;
    case 'bumper': return `b.bumper('${id}', ${p[0][0]}, ${p[0][1]}, ${rad()});`;
    case 'post': return `b.post('${id}', ${p[0][0]}, ${p[0][1]}, ${rad()});`;
    case 'sling': return `b.sling('${id}', [${p[0]}], [${p[1]}], [${p[2]}]);`.replace(/\[(\d+),(\d+)\]/g, '[$1, $2]');
    case 'rollover': return `b.rollover('${id}', ${p[0][0]}, ${p[0][1]}, 13);`;
    case 'target': return `b.target('${id}', ${p[0][0]}, ${p[0][1]}, ${p[1][0]}, ${p[1][1]});`;
    case 'hole': return `b.hole('${id}', { x0: ${Math.min(p[0][0], p[1][0])}, x1: ${Math.max(p[0][0], p[1][0])}, y0: ${Math.min(p[0][1], p[1][1])}, y1: ${Math.max(p[0][1], p[1][1])} });`;
    case 'ramp': {
      const dx = p[1][0] - p[0][0], dy = p[1][1] - p[0][1], l = Math.hypot(dx, dy) || 1;
      return `b.ramp('${id}', { lip: { x: ${p[0][0]}, y: ${p[0][1]}, axis: [${(dx / l).toFixed(2)}, ${(dy / l).toFixed(2)}], width: 70 }, path: ${pts(p.slice(1))} });`;
    }
    case 'flipper': {
      const side = p[1][0] >= p[0][0] ? 'L' : 'R', rest = Math.atan2(p[1][1] - p[0][1], Math.abs(p[1][0] - p[0][0]));
      return `b.flipper('${id}', { x: ${p[0][0]}, y: ${p[0][1]}, side: '${side}', len: ${rad()}, r0: 12, r1: 8, rest: ${rest.toFixed(2)}, up: ${(rest - 0.96).toFixed(2)}, upSpeed: 33, downSpeed: 21, e: 0.4, aim: [0.95, 1.95] });`;
    }
    default: return `// ${el.type}: set in the table's plunger settings`;
  }
}

// ---- export / save / share / import -----------------------------------------------------
const currentDef = () => ({ v: CUSTOM_VERSION, app: 'pinball', version: VERSION, id: custom.id, name: custom.name, w: W, h: H, image: custom.image, accent: custom.accent, els });
$('btnExport').onclick = () => {
  const lines = els.map(elementCode).map((l) => '  ' + l).join('\n');
  $('dlgNote').textContent = `הדביקו בתוך build(b) של tables/${tableId}.js (או שלחו לי בצ'אט).`;
  $('dlgText').value = lines || '  // לא צוירו אלמנטים';
  $('dlg').showModal();
};
$('dlgClose').onclick = () => $('dlg').close();
$('dlgCopy').onclick = async () => { try { await navigator.clipboard.writeText($('dlgText').value); $('dlgCopy').textContent = 'הועתק ✓'; } catch { $('dlgText').select(); } };

function checkPlayable() {
  if (!custom?.image) { alert('קודם העלו תמונה'); return false; }
  const miss = missingParts(currentDef());
  if (miss.length) { alert('חסר כדי לשחק: ' + miss.join(', ') + '.\nאפשר להוסיף "✨ פריסה בסיסית".'); return false; }
  return true;
}
$('btnSave').onclick = async () => {
  stopTest();
  if (!checkPlayable()) return;
  const name = (prompt('שם השולחן', custom.name) ?? '').trim().slice(0, 30);
  if (!name) return;
  custom.name = name;
  if (!custom.id) custom.id = slugify(name);
  try { await customStore.save(currentDef()); }
  catch { alert('אין מספיק מקום במכשיר. מחקו שולחן ישן (בחרו אותו ולחצו "🗑 מחק שולחן") ונסו שוב.'); return; }
  saveDraft();
  location.href = 'index.html?table=' + encodeURIComponent(custom.id);
};
const fileName = () => (custom.name || 'table').replace(/[^\w֐-׿-]+/g, '-') + '.pinball.json';
$('btnShareFile').onclick = async () => {
  if (!checkPlayable()) return;
  if (!custom.id) custom.id = slugify(custom.name);
  const blob = new Blob([JSON.stringify(currentDef())], { type: 'application/json' });
  const file = new File([blob], fileName(), { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: custom.name }); return; } catch { return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};
$('importFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let def;
  if (f.size > LIMITS.fileBytes) { alert('הקובץ גדול מדי (עד 8MB)'); return; }
  try { def = JSON.parse(await f.text()); } catch { alert('הקובץ לא תקין'); return; }
  if (!validDef(def)) { alert(`זה לא קובץ שולחן תקין (עד ${LIMITS.els} אלמנטים, בתוך גבולות התמונה)`); return; }
  stopTest(); def.id = null;   // an import becomes a new table on this device when saved
  openCustom(def);
});
$('btnDeleteTable').onclick = () => {
  if (!custom?.id || !confirm(`למחוק את "${custom.name}" מהמכשיר?`)) return;
  customStore.remove(custom.id); custom.id = null; saveDraft(); setMode(); renderTableSel('__draft');
};

// ---- test mode: the real engine with the drawn elements --------------------------------
function applyElements(b) { els.forEach((el, i) => new Function('b', elementCode(el, i))(b)); }
function testTable() {
  if (custom) return makeCustomTable({ ...currentDef(), id: 'editor-test' });
  const base = TABLES[tableId];
  return { ...base, build: (b) => { base.build(b); applyElements(b); } };
}
function startTest() {
  if (custom && !custom.image) { alert('קודם העלו תמונה'); return; }
  let g;
  try { g = new Game(testTable(), { sfx: SFX, input: INPUT, haptics: null }); }
  catch (err) { alert('שגיאה בבניית השולחן: ' + err.message); return; }
  g.state = 'play';
  g.drain = (b) => g.world.removeBall(b);        // balls just disappear in the editor
  g.world.balls.slice().forEach((b) => g.world.removeBall(b));
  test = g; document.body.classList.add('testing'); $('btnTest').classList.add('on'); $('btnTest').textContent = '■ עצור';
  $('testPad').classList.add('show'); $('help').textContent = 'הקישו בכל מקום כדי להפיל כדור. כפתורי הפליפר למטה (או חצים במקלדת).';
  renderProps();
  let prev = performance.now();
  const loop = (now) => {
    if (!test) return;
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    test.update(dt); draw(); requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function stopTest() {
  if (!test) return;
  test = null; INPUT.left = INPUT.right = false;
  document.body.classList.remove('testing'); $('btnTest').classList.remove('on'); $('btnTest').textContent = '▶ בדיקה'; $('testPad').classList.remove('show');
  setTool(tool); renderProps();
}
$('btnTest').onclick = () => (test ? stopTest() : startTest());
function spawnTestBall([x, y]) { if (test.balls.length < 6) test.addBall(x, y, 0, 0); }
for (const [id, side] of [['tL', 'left'], ['tR', 'right']]) {
  const b = $(id);
  const on = (e) => { e.preventDefault(); INPUT[side] = true; }, off = (e) => { e.preventDefault(); INPUT[side] = false; };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
}

// ---- drawing -------------------------------------------------------------------------
function drawWorld(g, col, lw) {
  const w = g.world;
  ctx.strokeStyle = col; ctx.lineWidth = lw;
  ctx.beginPath();
  for (const s of w.segments) if (s.active && s.kind !== 'plunger') { ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); }
  for (const c of w.circles) { ctx.moveTo(c.x + c.r, c.y); ctx.arc(c.x, c.y, c.r, 0, 7); }
  for (const s of w.sensors) {
    if (s.shape === 'circle') { ctx.moveTo(s.x + s.r, s.y); ctx.arc(s.x, s.y, s.r, 0, 7); }
    else if (s.shape === 'rect') ctx.rect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
    else { ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); }
  }
  for (const r of g.builder.ramps) r.path.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  // flippers as thick bars so their movement is visible
  ctx.lineCap = 'round';
  for (const f of w.flippers) { const [tx, ty] = f.tip(); ctx.lineWidth = f.r0 * 1.6; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(tx, ty); ctx.stroke(); }
  ctx.lineCap = 'butt';
}
function drawEl(el, i) {
  const T = TOOLS[el.type], p = el.pts, sel = i === selected;
  ctx.strokeStyle = sel ? '#ffffff' : T.color; ctx.fillStyle = T.color; ctx.lineWidth = sel ? 4 : 2.5;
  ctx.beginPath();
  if (el.type === 'bumper' || el.type === 'post') { const r = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]); ctx.arc(p[0][0], p[0][1], r, 0, 7); }
  else if (el.type === 'rollover') ctx.arc(p[0][0], p[0][1], 13, 0, 7);
  else if (el.type === 'hole') ctx.rect(p[0][0], p[0][1], p[1][0] - p[0][0], p[1][1] - p[0][1]);
  else if (el.type === 'plunger') ctx.rect(Math.min(p[0][0], p[1][0]), (p[0][1] + p[1][1]) / 2, Math.abs(p[1][0] - p[0][0]), 10);
  else { p.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (el.type === 'sling') ctx.closePath(); }
  ctx.stroke();
  if (el.type === 'flipper' && p.length > 1) { ctx.lineWidth = 16; ctx.lineCap = 'round'; ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); ctx.lineTo(p[1][0], p[1][1]); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineCap = 'butt'; }
  for (const [x, y] of p) { ctx.beginPath(); ctx.arc(x, y, sel ? 6 : 3.5, 0, 7); ctx.fill(); if (sel) { ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke(); } }
  ctx.font = 'bold 12px Arial'; ctx.fillStyle = T.color;
  if (el.type === 'ramp' && p.length > 1) ctx.fillText('IN', p[0][0] + 6, p[0][1] - 6);
  if (el.group) { ctx.fillStyle = '#fff'; ctx.fillText(el.group, p[0][0] + 10, p[0][1] + 4); }
}
function draw() {
  const dpr = cv.width / (W * zoom);
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, -y0 * dpr * zoom);
  ctx.fillStyle = '#05060d'; ctx.fillRect(0, y0, W, H);
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, 0, y0, W, H);
  if (test) {
    drawWorld(test, 'rgba(127,242,224,.55)', 2);
    for (const b of test.balls) {
      ctx.fillStyle = '#e8eef4'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1 + (b.z || 0) * 0.28), 0, 7); ctx.fill();
    }
    return;
  }
  if (overlay) { ctx.setLineDash([5, 4]); drawWorld(overlay, 'rgba(255,255,255,.45)', 1.5); ctx.setLineDash([]); }
  els.forEach(drawEl);
  if (pending.length) drawEl({ type: tool, pts: pending.length === 1 && TOOLS[tool].taps === 2 ? [pending[0], pending[0]] : pending }, -2);
}

// ---- go ------------------------------------------------------------------------------
setTool('wall');
{
  const t = params.get('table');
  if (params.get('new')) openDraft();
  else if (t && !TABLES[t] && customStore.get(t)) openCustom(customStore.get(t));
  else loadTable(tableId);
}
window.__editor = { get els() { return els; }, get custom() { return custom; }, startTest, stopTest, get test() { return test; }, elementCode, currentDef };
