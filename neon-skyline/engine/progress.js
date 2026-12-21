// Per-table progress kept on the device: missions (with levels that renew the
// set once it is complete), a daily challenge + day streak, score history,
// first-hit explanations already shown, and a resumable saved game.
import { store } from './store.js';

// read JSON; a value of the wrong shape (corrupted / edited storage) falls back to the default
const shapeOk = (v, d) => (Array.isArray(d) ? Array.isArray(v) : d && typeof d === 'object' ? !!v && typeof v === 'object' && !Array.isArray(v) : v != null);
const J = (k, d) => { try { const v = JSON.parse(store.get(k) || ''); return shapeOk(v, d) ? v : d; } catch { return d; } };
const fmt = (n) => n.toLocaleString('en-US');
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayKey(d); };
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

export class Progress {
  constructor(table) {
    this.table = table; this.id = table.id;
    this.done = new Set(J('pb-missions-' + this.id, []));
    this.seen = new Set(J('pb-seen-' + this.id, []));
    this.level = +(store.get('pb-mlevel-' + this.id) || 0);
    this.count = { ball: {}, game: {} };
    this.onMission = null;   // (view) => void
    this.onLevel = null;     // (level) => void
    this.onDaily = null;     // (view, streak) => void
  }

  // ---- missions --------------------------------------------------------------
  get missions() { return this.table.missions || []; }
  // what a mission asks for at a level: counts and score goals grow every level
  view(m, level = this.level) {
    const v = { id: m.id, event: m.event, scope: m.scope || 'game' };
    if (m.score) { v.score = m.score * (level + 1); v.need = 1; }
    else v.need = (m.count || 1) * (v.scope === 'ball' ? 1 : level + 1) + (v.scope === 'ball' ? level : 0);
    let t = m.text.replace('{n}', v.need).replace('{s}', fmt(v.score || 0));
    if (!m.text.includes('{n}') && !m.score && v.need > 1) t += ' ×' + v.need;
    v.text = t;
    return v;
  }
  get views() { return this.missions.map((m) => this.view(m)); }
  nextMission() { return this.views.find((v) => !this.done.has(v.id)) || null; }
  resetGame() { this.count = { ball: {}, game: {} }; }
  resetBall() { this.count.ball = {}; }
  event(name) {
    for (const s of ['ball', 'game']) this.count[s][name] = (this.count[s][name] || 0) + 1;
    for (const v of this.views) {
      if (this.done.has(v.id) || !v.event || v.event !== name) continue;
      if ((this.count[v.scope][name] || 0) >= v.need) this.complete(v);
    }
    this.checkDaily(name);
  }
  score(points) {
    for (const v of this.views) if (v.score && !this.done.has(v.id) && points >= v.score) this.complete(v);
    const d = this.daily;
    if (d && d.score && !this.dailyDone && points >= d.score) this.completeDaily(d);
  }
  complete(v) {
    this.done.add(v.id);
    store.set('pb-missions-' + this.id, JSON.stringify([...this.done]));
    this.onMission?.(v);
    if (this.missions.length && this.missions.every((m) => this.done.has(m.id))) {
      // the whole set is done: a new, harder round of the same missions
      this.level++; this.done.clear();
      store.set('pb-mlevel-' + this.id, String(this.level));
      store.set('pb-missions-' + this.id, '[]');
      this.onLevel?.(this.level);
    }
  }

  // ---- daily challenge + streak (the same challenge for everyone on a date) ------
  get dailyPool() { return this.table.daily || this.missions; }
  get daily() {
    const pool = this.dailyPool; if (!pool.length) return null;
    const m = pool[hash(dayKey() + '|' + this.id) % pool.length];
    return Object.assign(this.view(m, 0), { id: 'daily:' + m.id });
  }
  get dailyDone() { const s = J('pb-daily-' + this.id, {}); return s.date === dayKey() && !!s.done; }
  checkDaily(name) {
    const d = this.daily;
    if (!d || this.dailyDone || d.event !== name) return;
    if ((this.count[d.scope][name] || 0) >= d.need) this.completeDaily(d);
  }
  completeDaily(d) {
    const today = dayKey();
    store.set('pb-daily-' + this.id, JSON.stringify({ date: today, done: true }));
    const s = J('pb-streak', { last: '', n: 0 });
    if (s.last !== today) { s.n = s.last === yesterday() ? s.n + 1 : 1; s.last = today; store.set('pb-streak', JSON.stringify(s)); }
    this.onDaily?.(d, s.n);
  }
  // consecutive days with a completed daily challenge (any table); 0 once broken
  get streak() { const s = J('pb-streak', { last: '', n: 0 }); return s.last === dayKey() || s.last === yesterday() ? s.n : 0; }

  // ---- first-hit explanations --------------------------------------------------
  firstTime(key) {
    if (this.seen.has(key)) return false;
    this.seen.add(key); store.set('pb-seen-' + this.id, JSON.stringify([...this.seen]));
    return true;
  }
  resetExplain() { this.seen.clear(); store.set('pb-seen-' + this.id, '[]'); }
  // ---- score history -----------------------------------------------------------
  get history() { return J('pb-hist-' + this.id, []).filter((e) => e && Number.isFinite(e.s)); }
  addHistory(score) {
    const h = this.history; h.push({ s: score, d: Date.now() });
    store.set('pb-hist-' + this.id, JSON.stringify(h.slice(-50)));
  }
  // ---- saved game --------------------------------------------------------------
  get saved() {
    const s = J('pb-save-' + this.id, {});
    return Number.isFinite(s.score) && Number.isInteger(s.ballNo) && s.ballNo >= 1 ? s : null;
  }
  save(snap) { store.set('pb-save-' + this.id, JSON.stringify(snap)); }
  clearSave() { store.set('pb-save-' + this.id, ''); }
}
