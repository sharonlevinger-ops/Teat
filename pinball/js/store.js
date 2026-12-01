// Local-first storage (localStorage): player profiles, per-player records & history,
// daily challenge, settings and the auto-saved game. Every access is guarded: private mode
// or blocked storage simply falls back to defaults.
import * as L from './layout.js';

// records, history and the weekly table are kept per table; the forest keeps its original keys
let TBL = '';
export function setTable(id) { TBL = id && id !== 'forest' ? '@' + id : ''; }
export const TABLE_KEY = 'fcp_table';
export function loadTableId() { try { return localStorage.getItem(TABLE_KEY) || 'forest'; } catch { return 'forest'; } }
export function saveTableId(id) { try { localStorage.setItem(TABLE_KEY, id); } catch { /* ignore */ } }

const K = {
  profiles: 'fcp_profiles_v1',
  best: (id) => `fcp_best_v1:${id}${TBL}`,
  legacyBest: 'fcp_best_v1',
  history: (id) => `fcp_hist_v1:${id}${TBL}`,
  daily: (id) => `fcp_daily_v1:${id}`,
  settings: 'fcp_settings_v1',
  save: 'fcp_save_v1',
};

function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
function remove(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } }

// ------------------------------------------------------------------ profiles
export function loadProfiles() {
  let p = read(K.profiles, null);
  if (!p || !Array.isArray(p.list) || !p.list.length) {
    p = { list: [{ id: 'sharon', name: 'שרון' }], selected: ['sharon'] };
    // first run after this update: the old single record belongs to Sharon
    const legacy = read(K.legacyBest, null);
    if (legacy && !read('fcp_best_v1:sharon', null)) write('fcp_best_v1:sharon', legacy);
    write(K.profiles, p);
  }
  if (!Array.isArray(p.selected) || !p.selected.length) p.selected = [p.list[0].id];
  p.selected = p.selected.filter((id) => p.list.some((x) => x.id === id));
  if (!p.selected.length) p.selected = [p.list[0].id];
  return p;
}
export function saveProfiles(p) { write(K.profiles, p); }
export function addProfile(p, name) {
  const clean = String(name || '').trim().slice(0, 14);
  if (!clean || p.list.length >= 8 || p.list.some((x) => x.name === clean)) return null;
  const id = 'p' + Date.now().toString(36);
  p.list.push({ id, name: clean });
  saveProfiles(p);
  return id;
}
export function removeProfile(p, id) {
  if (p.list.length <= 1) return false;
  p.list = p.list.filter((x) => x.id !== id);
  p.selected = p.selected.filter((x) => x !== id);
  if (!p.selected.length) p.selected = [p.list[0].id];
  saveProfiles(p);
  remove(K.best(id)); remove(K.history(id)); remove(K.daily(id));
  for (const t of ['@ice', '@dragon', '@ocean']) { remove(`fcp_best_v1:${id}${t}`); remove(`fcp_hist_v1:${id}${t}`); }
  return true;
}
export const profileName = (p, id) => (p.list.find((x) => x.id === id) || {}).name || '';

// ------------------------------------------------------------------ records
export function loadBest(id) {
  return { score: 0, combo: 0, games: 0, achievements: [], ...read(K.best(id), {}) };
}
export function saveBest(id, best) { write(K.best(id), best); }

// ------------------------------------------------------------------ history (last 50 games)
export function loadHistory(id) { const h = read(K.history(id), []); return Array.isArray(h) ? h : []; }
export function pushHistory(id, rec) {
  const h = loadHistory(id); h.push(rec);
  while (h.length > 50) h.shift();
  write(K.history(id), h);
  return h;
}
export function historySummary(h) {
  if (!h.length) return null;
  const last = h.slice(-10);
  const avg = last.reduce((s, r) => s + r.score, 0) / last.length;
  const prev = h.slice(-20, -10);
  const prevAvg = prev.length ? prev.reduce((s, r) => s + r.score, 0) / prev.length : null;
  return { games: h.length, avg, trend: prevAvg ? (avg - prevAvg) / Math.max(1, prevAvg) : null, recent: h.slice(-5).map((r) => r.score) };
}

// ------------------------------------------------------------------ daily challenge
export const CHALLENGES = [
  // texts use the active table's names (getters), so the ice table says 'ice ramp', not 'crystal ramp'
  { id: 'crystal3', get text() { return `3 × ${L.TEXT.crystal} במשחק אחד`; }, done: (s) => s.shots.crystal >= 3 },
  { id: 'wizard', get text() { return `להפעיל את ${L.TEXT.mb1}`; }, done: (s) => s.flags.wizard },
  { id: 'score500', text: 'לצבור 500,000 נקודות', done: (s) => s.score >= 500000 },
  { id: 'orbit4', get text() { return `4 × ${L.TEXT.orbit} במשחק אחד`; }, done: (s) => s.shots.orbit >= 4 },
  { id: 'treasure', get text() { return `לאסוף את ${L.TEXT.treasure}`; }, done: (s) => s.flags.treasure },
  { id: 'mage2', text: 'להשלים M-A-G-E פעמיים', done: (s) => s.mageDone >= 2 },
  { id: 'combo4', text: 'קומבו x4', done: (s) => s.bestCombo >= 4 },
  { id: 'gate', get text() { return `לפתוח את ${L.TEXT.gate}`; }, done: (s) => s.flags.gate },
  { id: 'tower3', get text() { return `3 × ${L.TEXT.towerRamp} במשחק אחד`; }, done: (s) => s.shots.towerRamp >= 3 },
];
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function todayChallenge(d = new Date()) {
  const day = Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
  return CHALLENGES[((day % CHALLENGES.length) + CHALLENGES.length) % CHALLENGES.length];
}
export function loadDaily(id) { return { streak: 0, last: null, done: {}, ...read(K.daily(id), {}) }; }
export function completeDaily(id, d = new Date()) {
  const s = loadDaily(id);
  const today = dayKey(d);
  if (s.done[today]) return { ...s, already: true };
  const y = new Date(d); y.setDate(y.getDate() - 1);
  s.streak = s.last === dayKey(y) ? s.streak + 1 : 1;
  s.last = today; s.done[today] = true;
  const keys = Object.keys(s.done).sort(); while (keys.length > 60) delete s.done[keys.shift()];
  write(K.daily(id), s);
  return s;
}
export function dailyStatus(id, d = new Date()) {
  const s = loadDaily(id);
  const y = new Date(d); y.setDate(y.getDate() - 1);
  const alive = s.last === dayKey(d) || s.last === dayKey(y);
  return { doneToday: !!s.done[dayKey(d)], streak: alive ? s.streak : 0 };
}

// ------------------------------------------------------------------ settings
export const DEFAULT_SETTINGS = { difficulty: 'easy', ballSave: 10, balls: 3, speed: 1, controls: 'halves', glow: true, battery: false };
export function loadSettings() { return { ...DEFAULT_SETTINGS, ...read(K.settings, {}) }; }
export function saveSettings(s) { write(K.settings, s); }

// ------------------------------------------------------------------ auto-saved game
export function loadSave() { const s = read(K.save, null); return s && s.v === 1 ? s : null; }
export function writeSave(s) { return write(K.save, s); }
export function clearSave() { remove(K.save); }

// ------------------------------------------------------------------ backup / restore (all local data)
const BACKUP_PREFIX = 'fcp_';
export function exportAll() {
  const data = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(BACKUP_PREFIX) && k !== K.save) data[k] = localStorage.getItem(k);
    }
  } catch { /* storage unavailable */ }
  return { app: 'forest-castle-pinball', v: 1, t: Date.now(), data };
}
// short text form for copy / paste (base64 of UTF-8 JSON)
export function backupToText(b) { return 'FCP1:' + btoa(unescape(encodeURIComponent(JSON.stringify(b)))); }
export function parseBackup(text) {
  let s = String(text || '').trim();
  try {
    if (s.startsWith('FCP1:')) s = decodeURIComponent(escape(atob(s.slice(5).replace(/\s+/g, ''))));
    const b = JSON.parse(s);
    if (!b || b.app !== 'forest-castle-pinball' || b.v !== 1 || typeof b.data !== 'object') return null;
    for (const [k, v] of Object.entries(b.data)) if (!k.startsWith(BACKUP_PREFIX) || typeof v !== 'string') return null;
    return b;
  } catch { return null; }
}
// replaces all game data with the backup; returns the number of restored entries
export function importAll(b) {
  try {
    const old = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(BACKUP_PREFIX)) old.push(k); }
    for (const k of old) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(b.data)) localStorage.setItem(k, v);
    return Object.keys(b.data).length;
  } catch { return -1; }
}

// ------------------------------------------------------------------ four-tables championship
const CHAMP = 'fcp_champ_v1';
export function loadChamp() { const c = read(CHAMP, null); return c && Array.isArray(c.order) ? c : null; }
export function saveChamp(c) { write(CHAMP, c); }
export function clearChamp() { remove(CHAMP); }
export function loadChampBest() { return read('fcp_champ_best', { total: 0, per: {} }); }
export function saveChampBest(b) { write('fcp_champ_best', b); }

// ------------------------------------------------------------------ backup reminder
export function markBackup() { write('fcp_last_backup', Date.now()); }
export function daysSinceBackup() { const t = read('fcp_last_backup', 0); return t ? Math.floor((Date.now() - t) / 86400000) : null; }

// ------------------------------------------------------------------ seasons (change every month)
export const SEASONS = [
  { name: 'חורף כחול', tint: 0xe2ecff, sparkle: 0xcfe8ff },        // Jan
  { name: 'ערפל קסום', tint: 0xeee6ff, sparkle: 0xd9c4ff },        // Feb
  { name: 'פריחת היער', tint: 0xfff0f6, sparkle: 0xffb8dc },       // Mar
  { name: 'אביב ירוק', tint: 0xf0ffe8, sparkle: 0xc8ff9a },        // Apr
  { name: 'גחליליות', tint: 0xfffbe6, sparkle: 0xfff27a },         // May
  { name: 'שמש הקיץ', tint: 0xfff4e0, sparkle: 0xffd27a },         // Jun
  { name: 'לילות כוכבים', tint: 0xe8eeff, sparkle: 0xe0ecff },     // Jul
  { name: 'זהב הגמדים', tint: 0xfff2d8, sparkle: 0xffc84a },       // Aug
  { name: 'סתיו ביער', tint: 0xfff0e0, sparkle: 0xffa060 },        // Sep
  { name: 'ירח המכשף', tint: 0xeae8ff, sparkle: 0x9fb8ff },        // Oct
  { name: 'עלים נושרים', tint: 0xfff0e4, sparkle: 0xff8a4a },      // Nov
  { name: 'אורות החורף', tint: 0xf2f6ff, sparkle: 0xffffff },      // Dec
];
export const currentSeason = (d = new Date()) => SEASONS[d.getMonth()];

// ------------------------------------------------------------------ weekly family challenge
// Everyone plays the same rule twist all week; results are kept per week. A friend on another phone
// sends a short result code that is added to the local table (the check digit only catches typos).
export const WEEKLY_RULES = [
  { id: 'two', name: '2 כדורים בלבד', text: 'רק 2 כדורים למשחק', balls: 2 },
  { id: 'fast', name: 'רוח סוערת', text: 'מהירות גבוהה כל השבוע', speed: 1.15 },
  { id: 'jackpot', name: 'ג׳קפוט כפול', text: 'כל ג׳קפוט שווה כפול', jackpotX: 2 },
  { id: 'nosave', name: 'בלי רשת ביטחון', text: 'בלי הצלת כדור בהתחלה', ballSave: 0 },
  { id: 'mushroom', name: 'נבגי קסם', text: 'מכפיל הפטריות מתחיל ב-x2', mult: 2 },
  { id: 'hard', name: 'אתגר הגיבורים', text: 'פליפרים קצרים כל השבוע', difficulty: 'hard' },
];
export function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}W${String(Math.ceil(((t - y0) / 86400000 + 1) / 7)).padStart(2, '0')}`;
}
export function weeklyRule(d = new Date()) {
  const k = weekKey(d); const n = +k.slice(0, 4) * 53 + +k.slice(5);
  return { week: k, ...WEEKLY_RULES[n % WEEKLY_RULES.length] };
}
const WK = (w) => `fcp_week_v1:${w}${TBL}`;
export function loadWeek(w = weekKey()) { const t = read(WK(w), []); return Array.isArray(t) ? t : []; }
export function addWeekResult(name, score, w = weekKey(), remote = false) {
  const t = loadWeek(w);
  const i = t.findIndex((r) => r.name === name);
  if (i >= 0) { if (score <= t[i].score) return t; t[i] = { name, score, remote }; } else t.push({ name, score, remote });
  t.sort((a, b) => b.score - a.score);
  write(WK(w), t.slice(0, 20));
  return t;
}
const check = (s) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 97; return h.toString(36).padStart(2, '0'); };
export function resultCode(name, score, w = weekKey()) {
  const body = `${w}.${Math.round(score).toString(36)}.${encodeURIComponent(name)}`;
  return `${body}.${check(body)}`;
}
export function parseResultCode(code) {
  const parts = String(code || '').trim().split('.');
  if (parts.length !== 4) return null;
  const [w, sc, nm, ck] = parts;
  if (check(`${w}.${sc}.${nm}`) !== ck || !/^\d{4}W\d{2}$/.test(w)) return null;
  const score = parseInt(sc, 36);
  let name; try { name = decodeURIComponent(nm).slice(0, 14); } catch { return null; }
  if (!name || !Number.isFinite(score) || score < 0) return null;
  return { week: w, score, name };
}
