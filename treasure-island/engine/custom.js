// No-code tables: a table made in the editor is plain data
//   { v, id, name, w, h, image (data URL), els: [{ id, type, pts, ...props }] }
// and makeCustomTable() turns it into a full table definition (geometry, generic
// rules, missions, art) that the normal engine runs like any hand-written table.
// Definitions live on this device and travel as .json files. The (large) image is kept in
// IndexedDB when it is available, the rest in localStorage; without IndexedDB all of it
// stays in localStorage as before. Older definitions (image inside) keep loading.

const fmt = (n) => n.toLocaleString('en-US');
export const CUSTOM_PREFIX = 'custom-';
export const CUSTOM_VERSION = 1;

// default points per element type (each element can override with `points`)
export const DEFAULT_POINTS = { bumper: 1000, sling: 100, post: 0, wall: 0, rollover: 1000, target: 5000, hole: 25000, ramp: 50000, flipper: 0, plunger: 0 };
export const GROUPS = ['A', 'B', 'C'];
const MAX_MULT = 5;

// ---- storage ---------------------------------------------------------------------
const LIST_KEY = 'pb-custom-list';
const IDB_MARK = 'idb';                         // def.image value meaning "the image is in IndexedDB"
function readJSON(k, d) { try { return JSON.parse(localStorage.getItem(k) || '') ?? d; } catch { return d; } }

// tiny IndexedDB key/value store for images; every call resolves (never throws)
const IMG = new Map();                          // id -> data URL, loaded once at start
let idb = null;
function idbOpen() {
  return new Promise((res) => {
    try {
      const r = indexedDB.open('pinball', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('images');
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    } catch { res(null); }
  });
}
function idbDo(mode, fn) {
  return new Promise((res) => {
    if (!idb) { res(false); return; }
    try { const tx = idb.transaction('images', mode); const r = fn(tx.objectStore('images')); tx.oncomplete = () => res(r?.result ?? true); tx.onerror = tx.onabort = () => res(false); }
    catch { res(false); }
  });
}
export const imageStore = {
  get ok() { return !!idb; },
  get: (key) => IMG.get(key) || null,
  async put(key, dataUrl) { const ok = await idbDo('readwrite', (st) => st.put(dataUrl, key)); if (ok) IMG.set(key, dataUrl); return !!ok; },
  async del(key) { IMG.delete(key); await idbDo('readwrite', (st) => st.delete(key)); },
};
// load every stored image before any module that reads tables runs (top-level await)
await Promise.race([
  (async () => {
    if (typeof indexedDB === 'undefined') return;
    idb = await idbOpen(); if (!idb) return;
    await new Promise((res) => {
      try {
        const tx = idb.transaction('images', 'readonly'), st = tx.objectStore('images'), req = st.openCursor();
        req.onsuccess = () => { const c = req.result; if (c) { IMG.set(c.key, c.value); c.continue(); } else res(); };
        req.onerror = () => res();
      } catch { res(); }
    });
  })(),
  new Promise((res) => setTimeout(res, 2500)),   // never hold the game hostage to storage
]);

export const customStore = {
  list() { return readJSON(LIST_KEY, []); },                       // [{ id, name, at }]
  get(id) {
    const d = readJSON('pb-custom-' + id, null);
    if (d && d.image === IDB_MARK) { d.image = imageStore.get('table:' + id); if (!d.image) return null; }
    return d;
  },
  // Resolves when stored; throws when the device storage is full, so callers can tell the user.
  async save(def) {
    let rec = def;
    if (imageStore.ok && typeof def.image === 'string' && def.image.startsWith('data:')) {
      if (await imageStore.put('table:' + def.id, def.image)) rec = { ...def, image: IDB_MARK };
    }
    localStorage.setItem('pb-custom-' + def.id, JSON.stringify(rec));
    const l = this.list().filter((e) => e.id !== def.id);
    l.unshift({ id: def.id, name: def.name, at: Date.now() });
    localStorage.setItem(LIST_KEY, JSON.stringify(l));
  },
  remove(id) {
    try { localStorage.removeItem('pb-custom-' + id); localStorage.setItem(LIST_KEY, JSON.stringify(this.list().filter((e) => e.id !== id))); } catch { /* ignore */ }
    imageStore.del('table:' + id);
  },
};
export const slugify = (name) => CUSTOM_PREFIX + ((name || 'table').toLowerCase().replace(/[^a-z0-9א-ת]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'table') + '-' + Date.now().toString(36).slice(-4);

// limits for a definition that came from a file (a hostile or broken file must not freeze the phone)
export const LIMITS = { fileBytes: 8 * 1024 * 1024, els: 500, pts: 200, nameLen: 40, margin: 60 };
export const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const COLOR = /^#[0-9a-fA-F]{3,8}$/;
// minimal shape check for a definition that came from a file
export function validDef(d) {
  if (!(d && typeof d === 'object' && typeof d.name === 'string' && d.name.length <= LIMITS.nameLen && typeof d.image === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(d.image)
    && d.w > 100 && d.w < 3000 && d.h > 100 && d.h < 6000 && Array.isArray(d.els) && d.els.length <= LIMITS.els)) return false;
  if (d.accent != null && !(typeof d.accent === 'string' && COLOR.test(d.accent))) return false;
  if (d.id != null && !(typeof d.id === 'string' && d.id.startsWith(CUSTOM_PREFIX) && d.id.length <= 64 && /^[\w֐-׿-]+$/.test(d.id))) return false;
  const m = LIMITS.margin, inX = (x) => x >= -m && x <= d.w + m, inY = (y) => y >= -m && y <= d.h + m;
  return d.els.every((e) => e && typeof e === 'object' && typeof e.type === 'string' && e.type.length < 20
    && (e.id == null || (typeof e.id === 'string' && SAFE_ID.test(e.id)))
    && (e.points == null || (Number.isFinite(e.points) && e.points >= 0 && e.points <= 1e7))
    && (e.lockN == null || (Number.isInteger(e.lockN) && e.lockN >= 1 && e.lockN <= 9))
    && (e.group == null || GROUPS.includes(e.group))
    && Array.isArray(e.pts) && e.pts.length <= LIMITS.pts
    && e.pts.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && inX(p[0]) && inY(p[1])));
}
// what a definition still needs before it can be played
export function missingParts(d) {
  const out = [];
  if (!d.els.some((e) => e.type === 'flipper')) out.push('לפחות פליפר אחד');
  if (!d.els.some((e) => e.type === 'plunger')) out.push('מסלול שיגור (Plunger)');
  return out;
}

// ---- a ready-made bottom layout (flippers, slings, inlanes, shooter lane) ------------
// Coordinates for a 704-wide image; the bottom cluster is anchored to the image bottom.
export function templateEls(H) {
  const B = (y) => H - (1392 - y);     // Time Garden bottom geometry, re-anchored
  const top = 100;
  const arc = (cx, cy, r, a0, a1, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)]; });
  const fTop = (x, side) => { const n = side === 'L' ? [0.479, -0.878] : [-0.479, -0.878]; return [Math.round(x + n[0] * 13), Math.round(B(1203) + n[1] * 13)]; };
  return [
    { type: 'wall', pts: [[60, B(1335)], [62, B(1150)], [66, B(1000)], [98, top + 30], ...arc(190, top + 30, 92, Math.PI, Math.PI * 1.5), [545, top - 62], ...arc(545, top + 31, 93, Math.PI * 1.5, Math.PI * 2), [640, B(1335)]], e: 0.32 },
    { type: 'wall', pts: [[604, B(1335)], [604, top + 66]], e: 0.3 },
    { type: 'wall', pts: [[604, B(1335)], [640, B(1335)]], e: 0.3 },
    { type: 'plunger', pts: [[604, B(1290)], [640, B(1290)]] },
    { type: 'wall', pts: [[107, B(990)], [107, B(1122)], fTop(238, 'L')], e: 0.2, metal: true },
    { type: 'wall', pts: [[569, B(990)], [569, B(1122)], fTop(458, 'R')], e: 0.2, metal: true },
    { type: 'post', pts: [[107, B(990)], [112, B(990)]] },
    { type: 'post', pts: [[569, B(990)], [574, B(990)]] },
    { type: 'flipper', pts: [[238, B(1203)], [296, B(1235)]] },
    { type: 'flipper', pts: [[458, B(1203)], [400, B(1235)]] },
    { type: 'sling', pts: [[182, B(990)], [230, B(1112)], [172, B(1088)]] },
    { type: 'sling', pts: [[513, B(990)], [463, B(1112)], [522, B(1088)]] },
  ];
}

// ---- definition -> table ----------------------------------------------------------
const elId = (e, i) => e.id || e.type + (i + 1);
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

export function makeCustomTable(def) {
  const W = def.w, H = def.h, els = def.els.map((e, i) => ({ ...e, id: elId(e, i) }));
  const byId = Object.fromEntries(els.map((e) => [e.id, e]));
  const pl = els.find((e) => e.type === 'plunger');
  const plunger = pl ? { x0: Math.min(pl.pts[0][0], pl.pts[1][0]), x1: Math.max(pl.pts[0][0], pl.pts[1][0]), restY: (pl.pts[0][1] + pl.pts[1][1]) / 2 }
    : { x0: W - 44, x1: W - 8, restY: H - 90 };
  Object.assign(plunger, { maxPull: 36, minSpeed: 700, maxSpeed: 3000 });
  const flips = els.filter((e) => e.type === 'flipper');
  const lowest = flips.length ? Math.max(...flips.map((f) => Math.max(f.pts[0][1], f.pts[1][1]))) : H - 150;
  const drainY = Math.min(H + 20, lowest + 110);
  const ramps = els.filter((e) => e.type === 'ramp'), holes = els.filter((e) => e.type === 'hole');
  const groupIds = (g) => els.filter((e) => e.group === g && (e.type === 'rollover' || e.type === 'target')).map((e) => e.id);
  const usedGroups = GROUPS.filter((g) => groupIds(g).length >= 2);
  const pts = (el) => (byId[el.id]?.points ?? DEFAULT_POINTS[byId[el.id]?.type] ?? 0);

  function build(b) {
    for (const e of els) {
      const p = e.pts;
      switch (e.type) {
        case 'wall': b.wall(p, { style: 'none', e: e.e ?? 0.3, f: e.metal ? 0.005 : 0.015, metal: !!e.metal }); break;
        case 'bumper': b.bumper(e.id, p[0][0], p[0][1], Math.max(8, dist(p[0], p[1])), 1000); break;
        case 'post': b.post(e.id, p[0][0], p[0][1], Math.max(3, dist(p[0], p[1]))); break;
        case 'sling': b.sling(e.id, p[0], p[1], p[2]); break;
        case 'rollover': b.rollover(e.id, p[0][0], p[0][1], 14); break;
        case 'target': b.target(e.id, p[0][0], p[0][1], p[1][0], p[1][1]); break;
        case 'hole': b.hole(e.id, { x0: Math.min(p[0][0], p[1][0]), x1: Math.max(p[0][0], p[1][0]), y0: Math.min(p[0][1], p[1][1]), y1: Math.max(p[0][1], p[1][1]), open: true }); break;
        case 'ramp': {
          const dx = p[1][0] - p[0][0], dy = p[1][1] - p[0][1], l = Math.hypot(dx, dy) || 1;
          b.ramp(e.id, { lip: { x: p[0][0], y: p[0][1], axis: [dx / l, dy / l], width: 70 }, assist: { range: 170, cone: 0.32, rate: 2.2 }, path: p.slice(1), climb: 0.3, minSpeed: 600, speed: 1500, exitSpeed: 500 });
          break;
        }
        case 'flipper': {
          const [a, t] = p, side = t[0] >= a[0] ? 'L' : 'R';
          const rest = Math.atan2(t[1] - a[1], Math.abs(t[0] - a[0]));
          b.flipper(e.id, { x: a[0], y: a[1], side, len: Math.max(30, dist(a, t)), r0: 12, r1: 8, rest, up: rest - 0.96, upSpeed: 33, downSpeed: 21, e: 0.4, aim: [0.95, 1.95] });
          break;
        }
        default: break;   // plunger: handled by the table's plunger settings
      }
    }
    // one-way gate at the top of the shooter lane (like a real machine): a ball that
    // comes back down the right side can't fall back into the lane
    if (pl) {
      const tops = els.filter((e) => e.type === 'wall').flatMap((e) => e.pts).filter((q) => Math.abs(q[0] - plunger.x0) < 4 && q[1] < plunger.restY - 100);
      if (tops.length) {
        const gy = Math.min(...tops.map((q) => q[1]));
        b.gate('laneGate', plunger.x0, gy, plunger.x1, gy - 32, [-0.62, -0.785]);
      }
    }
  }

  // ---- generic rules: points, groups -> multiplier, ramp combos, lock -> multiball ----
  const holdAt = (h) => ({ x: (h.x0 + h.x1) / 2, y: (h.y0 + h.y1) / 2 });
  const ejectFrom = (h) => () => ({ x: (h.x0 + h.x1) / 2, y: h.y1 + 16, vx: (Math.random() - 0.5) * 300, vy: 380 });
  function groupHit(g, el) {
    const gr = byId[el.id]?.group; if (!gr || !usedGroups.includes(gr)) return;
    el.lit = true;
    const ids = groupIds(gr);
    if (!ids.every((id) => g.el[id]?.lit)) return;
    ids.forEach((id) => (g.el[id].lit = false));
    g.vars.stats.groups++;
    g.addScore(100000 * ids.length);
    if (g.mult < MAX_MULT) g.mult++;
    g.sfx.play('mult'); g.flash('#7ff2e0', 0.3); g.haptic('medium');
    g.message(['GROUP ' + gr + ' COMPLETE', 'MULTIPLIER ' + g.mult + 'X'], 2, { prio: 5 });
    g.event('group');
  }
  function startMultiball(g, b, hole) {
    const v = g.vars;
    v.multiball = true; v.jackpot = 1_000_000;
    g.stat('multiballs'); g.event('multiball');
    g.sfx.play('multiball'); g.shake(14); g.flash('#ffd27a', 0.6); g.hitStop(0.1); g.haptic('heavy');
    g.message(['MULTIBALL'], 3, { blink: true, prio: 8, color: '#ffd27a' });
    g.holdBall(b, hole, 1.6, ejectFrom(hole));
    for (let i = 0; i < 2; i++) g.scheduleBall(1.2 + i * 1.4, () => { if (v.multiball) g.serveBall(true); });
    g.ballSaveUntil = g.time + 12;
  }
  const rules = {
    ballSaveSecs: 10,
    tiltPerNudge: 34,
    init(g) { g.vars = { locks: 0, multiball: false, jackpot: 1_000_000, combo: { last: null, t: -99 }, stats: { ramps: 0, targets: 0, groups: 0 } }; },
    ballStart(g) { g.vars.stats = { ramps: 0, targets: 0, groups: 0 }; g.vars.combo = { last: null, t: -99 }; },
    restore(g) { g.vars.multiball = false; },
    hit(g, el) {
      const p = pts(el); if (p) g.addScore(p);
      if (el.kind === 'target') { g.vars.stats.targets++; groupHit(g, el); }
    },
    rollover(g, s) { const p = pts(s); if (p) g.addScore(p); groupHit(g, s); },
    rampComplete(g, r, b) {
      const v = g.vars;
      v.stats.ramps++; g.stat('ramps');
      const p = g.addScore(pts(r), b);
      g.sfx.play('rampDone'); g.event('ramp');
      if (v.combo.last && v.combo.last !== r.id && g.time - v.combo.t < 5) {
        g.addScore(150000); g.sfx.play('combo'); g.flash('#ffb020', 0.25); g.event('combo');
        g.message(['COMBO', fmt(150000 * g.mult)], 2, { prio: 5, color: '#ffc240' });
      } else g.message(['RAMP', fmt(p)], 1.2, { prio: 2 });
      v.combo.last = r.id; v.combo.t = g.time;
    },
    hole(g, hole, b) {
      const v = g.vars, d = byId[hole.id] || {};
      g.shake(6); g.haptic('medium');
      if (v.multiball) {
        const p = g.addScore(v.jackpot, holdAt(hole)); v.jackpot += 250000;
        g.stat('jackpots'); g.event('jackpot');
        g.sfx.play('jackpot'); g.flash('#ffd27a', 0.4);
        g.message(['JACKPOT', fmt(p)], 2.2, { blink: true, prio: 7, color: '#ffd27a' });
        g.holdBall(b, hole, 0.7, ejectFrom(hole));
        return true;
      }
      g.addScore(pts(hole), holdAt(hole));
      if ((d.mode || 'lock') === 'lock') {
        v.locks++; g.event('lock');
        const need = d.lockN || 3;
        if (v.locks >= need) { v.locks = 0; startMultiball(g, b, hole); return true; }
        g.sfx.play('lock');
        g.message(['BALL LOCKED', v.locks + ' / ' + need], 1.8, { prio: 5 });
      } else g.sfx.play('rampDone');
      g.holdBall(b, hole, 1, ejectFrom(hole));
      return true;
    },
    multiballEnd(g) { if (!g.vars.multiball) return; g.vars.multiball = false; g.message(['MULTIBALL OVER'], 1.6, { prio: 4 }); },
    bonus(g) {
      const s = g.vars.stats;
      return [
        { label: 'Ramps', n: s.ramps, value: s.ramps * 25000 },
        { label: 'Targets', n: s.targets, value: s.targets * 5000 },
        { label: 'Groups', n: s.groups, value: s.groups * 50000 },
      ].filter((i) => i.value > 0);
    },
    summary(g) {
      const s = g.stats;
      return [['רמפות', s.ramps || 0], ['ג׳קפוטים', s.jackpots || 0], ['Multiball', s.multiballs || 0], ['מכפיל מקסימלי', (s.maxMult || 1) + 'X']];
    },
  };

  // ---- missions, daily pool, explanations: generated from what the table has ----------
  const missions = [];
  if (ramps.length) missions.push({ id: 'ramp3', text: '{n} רמפות בכדור אחד', event: 'ramp', count: 3, scope: 'ball' });
  if (ramps.length > 1) missions.push({ id: 'combo', text: 'קומבו רמפות', event: 'combo' });
  if (usedGroups.length) missions.push({ id: 'group', text: 'להשלים קבוצת מטרות', event: 'group' });
  if (holes.some((h) => (h.mode || 'lock') === 'lock')) missions.push({ id: 'lock', text: 'לנעול כדור', event: 'lock' }, { id: 'mb', text: 'להפעיל Multiball', event: 'multiball' }, { id: 'jackpot', text: 'Jackpot', event: 'jackpot' });
  missions.push({ id: 's1', text: '{s} נקודות במשחק', score: 1_000_000 }, { id: 's5', text: '{s} נקודות במשחק', score: 5_000_000 });
  const daily = [{ id: 's2', text: '{s} נקודות במשחק אחד', score: 2_000_000 }, ...missions.filter((m) => m.event).map((m) => ({ ...m, scope: 'game', count: m.count ? m.count * 2 : 1, text: m.text.replace('בכדור אחד', 'במשחק אחד') }))];

  function explainFor(el) {
    const d = byId[el.id]; if (!d) return null;
    const p = pts(el), ptxt = p ? fmt(p) + ' נקודות' : '';
    if (d.group && usedGroups.includes(d.group)) return { key: 'group' + d.group, title: 'קבוצה ' + d.group, text: `הדליקו את כל ${groupIds(d.group).length} המטרות בקבוצה: +1X למכפיל` };
    const M = {
      bumper: ['באמפר', ptxt + ' בכל פגיעה'], sling: ['סלינגשוט', 'הודף את הכדור'],
      ramp: ['רמפה', ptxt + (ramps.length > 1 ? '. שתי רמפות שונות תוך 5 שניות = קומבו' : '')],
      hole: ['חור', (d.mode || 'lock') === 'lock' ? `נעילת כדור. ${d.lockN || 3} נעילות = MULTIBALL` : ptxt],
      target: ['מטרה', ptxt], rollover: ['רול-אובר', ptxt],
    };
    const m = M[d.type]; if (!m) return null;
    return { key: d.type, title: m[0], text: m[1] };
  }

  // ---- art: the image, light overlays, plunger and flippers --------------------------------
  function drawStatic(ctx, g) {
    ctx.fillStyle = '#05060d'; ctx.fillRect(0, 0, W, H);
    if (g.assets.playfield) ctx.drawImage(g.assets.playfield, 0, 0, W, H);
    if (def.outlines === false) return;
    // light outlines so a table drawn over any picture shows where its parts are
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const e of els) {
      const p = e.pts;
      ctx.beginPath();
      switch (e.type) {
        case 'wall':
          p.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 6; ctx.stroke();
          ctx.strokeStyle = e.metal ? 'rgba(225,235,255,.85)' : 'rgba(210,220,255,.55)'; ctx.lineWidth = 3; ctx.stroke();
          break;
        case 'sling':
          ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(...p[2]); ctx.closePath();
          ctx.fillStyle = 'rgba(255,138,230,.28)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,190,240,.85)'; ctx.lineWidth = 3; ctx.stroke();
          break;
        case 'bumper': case 'post': {
          const r = Math.max(e.type === 'post' ? 3 : 8, dist(p[0], p[1]));
          ctx.arc(p[0][0], p[0][1], r, 0, 7);
          ctx.fillStyle = e.type === 'bumper' ? 'rgba(95,246,232,.3)' : 'rgba(220,225,255,.6)'; ctx.fill();
          ctx.strokeStyle = 'rgba(200,255,250,.9)'; ctx.lineWidth = 2.5; ctx.stroke();
          break;
        }
        case 'target':
          ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.strokeStyle = 'rgba(157,255,74,.9)'; ctx.lineWidth = 7; ctx.stroke();
          break;
        case 'rollover':
          ctx.arc(p[0][0], p[0][1], 12, 0, 7); ctx.strokeStyle = 'rgba(255,170,80,.75)'; ctx.lineWidth = 2; ctx.stroke();
          break;
        case 'hole':
          ctx.rect(Math.min(p[0][0], p[1][0]), Math.min(p[0][1], p[1][1]), Math.abs(p[1][0] - p[0][0]), Math.abs(p[1][1] - p[0][1]));
          ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,90,90,.8)'; ctx.lineWidth = 2; ctx.stroke();
          break;
        case 'ramp':
          p.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(120,255,140,.6)'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
          break;
        default: break;
      }
    }
    ctx.restore();
  }
  function drawDynamic(ctx, g, t) {
    ctx.save();
    for (const e of els) {
      const o = g.el[e.id]; if (!o) continue;
      if (e.type === 'rollover' || e.type === 'target') {
        const [x, y] = e.type === 'rollover' ? e.pts[0] : [(e.pts[0][0] + e.pts[1][0]) / 2, (e.pts[0][1] + e.pts[1][1]) / 2];
        const a = o.lit ? 0.75 : (o.flash || 0) * 0.8 + (e.group ? 0.12 + 0.08 * Math.sin(t * 3) : 0);
        if (a > 0.02) { ctx.globalAlpha = a; ctx.fillStyle = o.lit ? '#ffd27a' : '#7ff2e0'; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill(); }
      } else if (e.type === 'bumper' && o.flash > 0) {
        ctx.globalAlpha = o.flash * 0.7; ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(o.x, o.y, o.r + 3, 0, 7); ctx.stroke();
      } else if (e.type === 'hole' && g.state === 'play') {
        const h = o, label = g.vars.multiball ? 'JACKPOT' : (e.mode || 'lock') === 'lock' ? 'LOCK ' + (g.vars.locks + 1) : '';
        if (label) {
          ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 6); ctx.fillStyle = '#ffd27a'; ctx.font = '900 13px Impact, "Arial Black", sans-serif';
          ctx.textAlign = 'center'; ctx.fillText(label, (h.x0 + h.x1) / 2, h.y0 - 8);
        }
      }
    }
    // plunger
    const P = plunger, py = P.restY + g.plunger.pull * P.maxPull;
    ctx.globalAlpha = 1; ctx.fillStyle = '#c9ccd6'; ctx.fillRect(P.x0 + 6, py, P.x1 - P.x0 - 12, 8);
    ctx.fillStyle = '#6a6f7c'; ctx.fillRect((P.x0 + P.x1) / 2 - 3, py + 8, 6, 40);
    ctx.restore();
  }
  function drawFlippers(ctx, g) {
    for (const f of g.flippers) {
      const [tx, ty] = f.tip(), ang = Math.atan2(ty - f.y, tx - f.x), len = f.len;
      ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(0,0,0,.35)'; shape(ctx, 3, 4, len, f.r0, f.r1); ctx.fill();
      const gr = ctx.createLinearGradient(0, -f.r0, 0, f.r0); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b9bfcc');
      ctx.fillStyle = gr; shape(ctx, 0, 0, len, f.r0, f.r1); ctx.fill();
      ctx.strokeStyle = def.accent || '#ff8ae6'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.restore();
    }
  }
  function shape(ctx, ox, oy, len, r0, r1) {
    ctx.beginPath();
    ctx.arc(ox, oy, r0, Math.PI / 2, Math.PI * 1.5);
    ctx.lineTo(ox + len, oy - r1); ctx.arc(ox + len, oy, r1, -Math.PI / 2, Math.PI / 2); ctx.closePath();
  }
  function drawHudFrame(c, w, h) {
    const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a1838'); gr.addColorStop(1, '#07071a');
    c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.strokeStyle = def.accent || '#ff8ae6'; c.lineWidth = 2; c.strokeRect(4, 4, w - 8, h - 8);
  }

  return {
    id: def.id, name: def.name, subtitle: 'השולחן שלי', custom: true,
    brand: { line1: def.name.toUpperCase(), line2: '', tag: 'נבנה בעורך השולחנות' },
    width: W, height: H, view: { y0: 0, y1: H },
    bounds: { x0: -20, x1: W + 20, y0: -40, y1: H + 80 },
    ballsPerGame: 3, drainY,
    physics: { gravity: 1600, ballRadius: 14, substepHz: 720, maxSpeed: 4000, drag: 0.05 },
    plunger,
    theme: { led: '#7ff2e0', accent: def.accent || '#ff8ae6', bg: '#05060d', ballTint: '#9fb8ff' },
    assets: { playfield: def.image },
    hud: { multLabel: (m) => 'MULTIPLIER ' + m + 'X', multName: 'MULTIPLIER', ballText: (n) => 'BALL ' + n, drawFrame: drawHudFrame, frame: { w: 704, h: 180, display: [40, 36, 660, 160] } },
    help: ['צד שמאל של המסך = פליפר שמאלי · צד ימין = פליפר ימני', 'כפתור LAUNCH: החזיקו לטעינה ושחררו לשיגור', 'החלקה מהירה כלפי מעלה = Nudge'],
    rulesSheet: [
      ['נקודות', 'כל אלמנט נותן נקודות לפי מה שהוגדר בעורך.'],
      ...(usedGroups.length ? [['קבוצות מטרות', 'הדליקו את כל המטרות בקבוצה (A/B/C): +1X למכפיל, עד 5X.']] : []),
      ...(ramps.length > 1 ? [['קומבו', 'שתי רמפות שונות תוך 5 שניות = 150,000.']] : []),
      ...(holes.length ? [['Lock / Multiball', 'כדור בחור = נעילה. אחרי מספר הנעילות שהוגדר: MULTIBALL, ואז כל כדור בחור = JACKPOT.']] : []),
    ],
    explainFor, missions, daily,
    build, rules,
    art: { drawStatic, drawDynamic, drawFlippers },
  };
}
