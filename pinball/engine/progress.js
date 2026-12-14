// Per-table progress kept on the device: missions, score history, first-hit
// explanations already shown, and a resumable saved game.
import { store } from './store.js';

const J = (k, d) => { try { return JSON.parse(store.get(k) || '') ?? d; } catch { return d; } };

export class Progress {
  constructor(table) {
    this.table = table; this.id = table.id;
    this.done = new Set(J('pb-missions-' + this.id, []));
    this.seen = new Set(J('pb-seen-' + this.id, []));
    this.count = { ball: {}, game: {} };
    this.onMission = null;
  }
  // ---- missions --------------------------------------------------------------
  get missions() { return this.table.missions || []; }
  resetGame() { this.count = { ball: {}, game: {} }; }
  resetBall() { this.count.ball = {}; }
  event(name) {
    for (const s of ['ball', 'game']) this.count[s][name] = (this.count[s][name] || 0) + 1;
    for (const m of this.missions) {
      if (this.done.has(m.id) || !m.event || m.event !== name) continue;
      if ((this.count[m.scope || 'game'][name] || 0) >= (m.count || 1)) this.complete(m);
    }
  }
  score(points) {
    for (const m of this.missions) if (m.score && !this.done.has(m.id) && points >= m.score) this.complete(m);
  }
  complete(m) {
    this.done.add(m.id);
    store.set('pb-missions-' + this.id, JSON.stringify([...this.done]));
    this.onMission?.(m);
  }
  // ---- first-hit explanations --------------------------------------------------
  firstTime(key) {
    if (this.seen.has(key)) return false;
    this.seen.add(key); store.set('pb-seen-' + this.id, JSON.stringify([...this.seen]));
    return true;
  }
  resetExplain() { this.seen.clear(); store.set('pb-seen-' + this.id, '[]'); }
  // ---- score history -----------------------------------------------------------
  get history() { return J('pb-hist-' + this.id, []); }
  addHistory(score) {
    const h = this.history; h.push({ s: score, d: Date.now() });
    store.set('pb-hist-' + this.id, JSON.stringify(h.slice(-50)));
  }
  // ---- saved game --------------------------------------------------------------
  get saved() { return J('pb-save-' + this.id, null); }
  save(snap) { store.set('pb-save-' + this.id, JSON.stringify(snap)); }
  clearSave() { store.set('pb-save-' + this.id, ''); }
}
