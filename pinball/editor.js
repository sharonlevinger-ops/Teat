// Table editor: draw colliders over a table image, test them with a real ball
// on the real engine, and export builder code (or a whole new table file).
import { Game } from './engine/game.js';
import { TABLES } from './tables/index.js';
import { store } from './engine/store.js';
import { VERSION } from './engine/version.js';

const $ = (id) => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const params = new URLSearchParams(location.search);

// ---- tools -----------------------------------------------------------------------
const TOOLS = {
  select: { label: '✋ בחירה', help: 'הקישו על אלמנט כדי לבחור אותו' },
  wall: { label: 'קיר', help: 'הקישו נקודות לאורך הקיר, ואז "סיים צורה"', multi: true, color: '#ffd23c' },
  bumper: { label: 'באמפר', help: 'הקישו מרכז, ואז נקודה על השפה', taps: 2, color: '#5ff6e8' },
  post: { label: 'פוסט', help: 'הקישו מרכז, ואז נקודה על השפה', taps: 2, color: '#b8c0ff' },
  sling: { label: 'סלינג', help: '3 נקודות: קצה עליון, קצה תחתון (הצד הקופץ), פינה חיצונית', taps: 3, color: '#ff8ae6' },
  rollover: { label: 'רול-אובר', help: 'הקישו על מרכז הרול-אובר', taps: 1, color: '#ffa040' },
  hole: { label: 'סקופ/חור', help: 'הקישו שתי פינות מנוגדות', taps: 2, color: '#ff5a5a' },
  ramp: { label: 'מסילה', help: 'נקודה ראשונה = מרכז הכניסה, ואז לאורך המסלול עד היציאה, ואז "סיים צורה"', multi: true, color: '#6aff6a' },
};

// ---- state -----------------------------------------------------------------------
let tableId = TABLES[params.get('table')] ? params.get('table') : Object.keys(TABLES)[0];
let custom = null;            // { img, w, h, name } for a brand-new image
let img = null, y0 = 0, W = 704, H = 1400;
let zoom = 0.8, tool = 'wall', pending = [], selected = -1;
let els = [];                 // drawn elements: { type, pts: [[x,y]...] }
let overlay = null;           // existing colliders of the table (read-only)
let test = null;              // running test game

const draftKey = () => 'pb-editor-' + (custom ? 'custom' : tableId);
const loadDraft = () => { try { els = JSON.parse(store.get(draftKey()) || '[]').filter((e) => TOOLS[e?.type] && Array.isArray(e.pts) && e.pts.length >= (TOOLS[e.type].multi ? 2 : TOOLS[e.type].taps)); } catch { els = []; } };
const saveDraft = () => store.set(draftKey(), JSON.stringify(els));

// stub services so the real Game can run headless inside the editor
const SFX = { play() {}, loops() {}, unlock() {}, setPaused() {}, update() {} };
const INPUT = { left: false, right: false, plunger: false };

// ---- setup -------------------------------------------------------------------------
$('tableSel').innerHTML = Object.values(TABLES).map((t) => `<option value="${t.id}">${t.name}</option>`).join('');
$('tableSel').value = tableId;
$('tools').innerHTML = Object.entries(TOOLS).map(([k, t]) => `<button data-tool="${k}">${t.label}</button>`).join('');
$('tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
function setTool(t) {
  tool = t; pending = [];
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  $('help').textContent = TOOLS[t].help; draw();
}

function loadTable(id) {
  custom = null; tableId = id;
  const T = TABLES[id];
  W = T.width; y0 = T.view?.y0 ?? 0; H = (T.view?.y1 ?? T.height) - y0;
  overlay = new Game(T, { sfx: SFX, input: INPUT, haptics: null });
  img = new Image(); img.onload = () => { resize(); }; img.src = T.assets.playfield;
  loadDraft(); resize();
  history.replaceState(null, '', '?table=' + id);
}
$('tableSel').addEventListener('change', (e) => { stopTest(); loadTable(e.target.value); });
$('imgFile').addEventListener('change', (e) => {
  const f = e.target.files[0]; if (!f) return;
  const url = URL.createObjectURL(f), im = new Image();
  im.onload = () => {
    stopTest();
    custom = { name: f.name.replace(/\.[^.]+$/, ''), w: im.naturalWidth, h: im.naturalHeight, file: f.name };
    img = im; W = im.naturalWidth; H = im.naturalHeight; y0 = 0; overlay = null;
    loadDraft(); resize();
  };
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

// ---- input -------------------------------------------------------------------------
const toImg = (e) => { const r = cv.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / zoom), Math.round((e.clientY - r.top) / zoom + y0)]; };
cv.addEventListener('pointermove', (e) => { const [x, y] = toImg(e); $('pos').innerHTML = `x <b>${x}</b> , y <b>${y}</b>`; });
cv.addEventListener('click', (e) => {
  const p = toImg(e);
  $('pos').innerHTML = `x <b>${p[0]}</b> , y <b>${p[1]}</b>`;
  if (test) { spawnTestBall(p); return; }
  if (tool === 'select') { selected = pick(p); draw(); return; }
  pending.push(p);
  const T = TOOLS[tool];
  if (!T.multi && pending.length >= T.taps) commit();
  draw();
});
function commit() {
  const T = TOOLS[tool];
  if (pending.length < (T.multi ? 2 : T.taps)) return;
  els.push({ type: tool, pts: pending.slice() });
  pending = []; selected = els.length - 1; saveDraft(); draw();
}
$('btnDone').onclick = commit;
$('btnUndo').onclick = () => { if (pending.length) pending.pop(); else if (els.length) els.pop(); saveDraft(); draw(); };
$('btnDel').onclick = () => { if (selected >= 0) { els.splice(selected, 1); selected = -1; saveDraft(); draw(); } };
$('btnClear').onclick = () => { if (confirm('למחוק את כל האלמנטים שציירת?')) { els = []; pending = []; saveDraft(); draw(); } };
addEventListener('keydown', (e) => {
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

// ---- elements -> builder calls ---------------------------------------------------------
const R = (v) => Math.round(v);
function elementCode(el, i) {
  const p = el.pts, id = `${el.type}${i + 1}`, pts = (a) => '[' + a.map(([x, y]) => `[${x}, ${y}]`).join(', ') + ']';
  const rad = () => R(Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]));
  switch (el.type) {
    case 'wall': return `b.wall(${pts(p)}, { style: 'none', e: 0.3 });`;
    case 'bumper': return `b.bumper('${id}', ${p[0][0]}, ${p[0][1]}, ${rad()});`;
    case 'post': return `b.post('${id}', ${p[0][0]}, ${p[0][1]}, ${rad()});`;
    case 'sling': return `b.sling('${id}', [${p[0]}], [${p[1]}], [${p[2]}]);`.replace(/\[(\d+),(\d+)\]/g, '[$1, $2]');
    case 'rollover': return `b.rollover('${id}', ${p[0][0]}, ${p[0][1]}, 13);`;
    case 'hole': return `b.hole('${id}', { x0: ${Math.min(p[0][0], p[1][0])}, x1: ${Math.max(p[0][0], p[1][0])}, y0: ${Math.min(p[0][1], p[1][1])}, y1: ${Math.max(p[0][1], p[1][1])} });`;
    case 'ramp': {
      const dx = p[1][0] - p[0][0], dy = p[1][1] - p[0][1], l = Math.hypot(dx, dy) || 1;
      return `b.ramp('${id}', { lip: { x: ${p[0][0]}, y: ${p[0][1]}, axis: [${(dx / l).toFixed(2)}, ${(dy / l).toFixed(2)}], width: 70 }, path: ${pts(p.slice(1))} });`;
    }
    default: return '';
  }
}
function applyElements(b) {
  els.forEach((el, i) => {
    const code = elementCode(el, i);
    // run each builder call against the live builder (same code that gets exported)
    new Function('b', code)(b);
  });
}

// ---- export --------------------------------------------------------------------------
$('btnExport').onclick = () => {
  const lines = els.map(elementCode).map((l) => '  ' + l).join('\n');
  let text, note;
  if (!custom) {
    text = lines || '  // לא צוירו אלמנטים';
    note = `הדביקו בתוך build(b) של tables/${tableId}.js (או שלחו לי בצ'אט).`;
  } else {
    const id = custom.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'new-table';
    note = `קובץ שולחן מלא: שמרו כ-tables/${id}.js, את התמונה כ-tables/${id}/${custom.file}, ורשמו אותו ב-tables/index.js.`;
    text = tableTemplate(id, lines);
  }
  $('dlgNote').textContent = note; $('dlgText').value = text; $('dlg').showModal();
};
$('dlgClose').onclick = () => $('dlg').close();
$('dlgCopy').onclick = async () => { try { await navigator.clipboard.writeText($('dlgText').value); $('dlgCopy').textContent = 'הועתק ✓'; } catch { $('dlgText').select(); } };

function tableTemplate(id, lines) {
  return `// ${custom.name} — generated by the table editor (v${VERSION}). Coordinates are image pixels.
const W = ${W}, H = ${H};
const ASSET = (f) => new URL('./${id}/' + f, import.meta.url).href;

function build(b) {
${lines}
}

const rules = {
  hit(g, el) { if (el.kind === 'bumper') g.addScore(1000); else if (el.kind === 'sling') g.addScore(100); },
  rollover(g) { g.addScore(500); },
  rampComplete(g) { g.addScore(25000); },
};

function drawStatic(ctx, g) { if (g.assets.playfield) ctx.drawImage(g.assets.playfield, 0, 0, W, H); }

export default {
  id: '${id}', name: '${custom.name}', subtitle: 'New table',
  width: W, height: H, view: { y0: 0, y1: H }, bounds: { x0: 0, x1: W, y0: 0, y1: H },
  ballsPerGame: 3, drainY: H - 30,
  physics: { gravity: 1600, ballRadius: 14, substepHz: 720, maxSpeed: 4000, drag: 0.05 },
  // TODO: shooter lane position (x0/x1 = lane walls, restY = plunger top)
  plunger: { x0: W - 44, x1: W - 8, restY: H - 80, maxPull: 36, minSpeed: 700, maxSpeed: 3000 },
  theme: { led: '#7ff2e0', accent: '#ff8ae6', bg: '#05060d' },
  assets: { playfield: ASSET('${custom.file}') },
  hud: { multLabel: (m) => 'MULTIPLIER ' + m + 'X', ballText: (n) => 'BALL ' + n, drawFrame: (c, w, h) => { c.fillStyle = '#0c0a1c'; c.fillRect(0, 0, w, h); } },
  build, rules,
  art: { drawStatic, drawDynamic() {} },
};
`;
}

// ---- test mode: the real engine with the drawn elements added ----------------------------
function testTable() {
  const base = custom ? {
    id: 'editor-draft', name: 'Draft', width: W, height: H, view: { y0: 0, y1: H }, bounds: { x0: -50, x1: W + 50, y0: -50, y1: H + 200 },
    drainY: H + 40, physics: { gravity: 1600, ballRadius: 14, substepHz: 720, maxSpeed: 4000, drag: 0.05 },
    plunger: { x0: W + 100, x1: W + 140, restY: H, maxPull: 36, minSpeed: 700, maxSpeed: 3000 }, rules: {}, hud: { ballText: () => '' }, build() {},
  } : TABLES[tableId];
  return { ...base, build: (b) => { base.build(b); applyElements(b); } };
}
function startTest() {
  let g;
  try { g = new Game(testTable(), { sfx: SFX, input: INPUT, haptics: null }); }
  catch (err) { alert('שגיאה בבניית השולחן: ' + err.message); return; }
  g.state = 'play';
  g.drain = (b) => g.world.removeBall(b);        // balls just disappear in the editor
  g.world.balls.slice().forEach((b) => g.world.removeBall(b));
  test = g; document.body.classList.add('testing'); $('btnTest').classList.add('on'); $('btnTest').textContent = '■ עצור';
  $('testPad').classList.add('show'); $('help').textContent = 'הקישו בכל מקום כדי להפיל כדור. כפתורי הפליפר למטה (או חצים במקלדת).';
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
  setTool(tool);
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
  for (const f of g.world.flippers) { const [tx, ty] = f.tip(); ctx.moveTo(f.x, f.y); ctx.lineTo(tx, ty); }
  ctx.stroke();
}
function drawEl(el, i) {
  const T = TOOLS[el.type], p = el.pts, sel = i === selected;
  ctx.strokeStyle = sel ? '#ffffff' : T.color; ctx.fillStyle = T.color; ctx.lineWidth = sel ? 4 : 2.5;
  ctx.beginPath();
  if (el.type === 'bumper' || el.type === 'post') { const r = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]); ctx.arc(p[0][0], p[0][1], r, 0, 7); }
  else if (el.type === 'rollover') ctx.arc(p[0][0], p[0][1], 13, 0, 7);
  else if (el.type === 'hole') ctx.rect(p[0][0], p[0][1], p[1][0] - p[0][0], p[1][1] - p[0][1]);
  else { p.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (el.type === 'sling') ctx.closePath(); }
  ctx.stroke();
  for (const [x, y] of p) { ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
  if (el.type === 'ramp' && p.length > 1) { // lip marker
    ctx.fillStyle = '#6aff6a'; ctx.font = 'bold 12px Arial'; ctx.fillText('IN', p[0][0] + 6, p[0][1] - 6);
  }
}
function draw() {
  const dpr = cv.width / (W * zoom);
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, -y0 * dpr * zoom);
  ctx.fillStyle = '#05060d'; ctx.fillRect(0, y0, W, H);
  if (img && img.complete) ctx.drawImage(img, 0, y0, W, H);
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
loadTable(tableId);
window.__editor = { get els() { return els; }, startTest, stopTest, get test() { return test; }, elementCode };
