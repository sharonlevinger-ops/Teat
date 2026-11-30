// v3.1: backup round trip, weekly challenge rules & result codes, seasons, player handoff.
import test from 'node:test';
import assert from 'node:assert';

const mem = {};
globalThis.localStorage = {
  getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; },
  key: (i) => Object.keys(mem)[i] ?? null, get length() { return Object.keys(mem).length; },
};
globalThis.btoa ??= (s) => Buffer.from(s, 'binary').toString('base64');
globalThis.atob ??= (s) => Buffer.from(s, 'base64').toString('binary');
const reset = () => { for (const k of Object.keys(mem)) delete mem[k]; };

const Store = await import('../js/store.js');
const { Physics } = await import('../js/physics.js');
const { Game } = await import('../js/game.js');
const L = await import('../js/layout.js');
const world = { lamps: new Map(), fx() {}, setMood() {} };
const sound = { play() {}, setRoll() {}, intensity: 0 };
const ui = { message() {}, popup() {}, toast() {}, bonus() {}, gameOver: (r) => { ui.result = r; } };
const mk = () => { const p = new Physics(); const g = new Game(p, world, sound, ui, { ...Store.DEFAULT_SETTINGS }); return { p, g }; };
const drainNow = (p, g) => { g.ballSave = 0; for (const b of [...p.balls]) { b.mode = 'field'; b.x = L.CX; b.y = L.DRAIN_Y + 4; } g.update(0.016); for (let t = 0; t < 3; t += 1 / 60) { p.step(1 / 60); g.update(1 / 60); } };

test('backup: export -> text -> restore brings back records and profiles (Hebrew names included)', () => {
  reset();
  const pr = Store.loadProfiles(); Store.addProfile(pr, 'נועה');
  Store.saveBest('sharon', { score: 987654, combo: 4, games: 12, achievements: ['wizard'] });
  Store.pushHistory('sharon', { t: 1, score: 500000 });
  const text = Store.backupToText(Store.exportAll());
  assert.ok(text.startsWith('FCP1:'));
  reset();
  assert.equal(Store.loadBest('sharon').score, 0);
  const b = Store.parseBackup(text);
  assert.ok(b);
  assert.ok(Store.importAll(b) > 0);
  assert.equal(Store.loadBest('sharon').score, 987654);
  assert.ok(Store.loadProfiles().list.some((x) => x.name === 'נועה'));
  assert.equal(Store.loadHistory('sharon').length, 1);
  assert.equal(Store.parseBackup('garbage'), null);
  assert.equal(Store.parseBackup('FCP1:' + btoa('{"app":"other","v":1,"data":{}}')), null, 'foreign data rejected');
});

test('weekly: rule changes once a week, result codes round-trip and catch typos', () => {
  reset();
  const a = Store.weeklyRule(new Date(2026, 10, 30)), b = Store.weeklyRule(new Date(2026, 11, 1)), c = Store.weeklyRule(new Date(2026, 11, 8));
  assert.equal(a.week, b.week); assert.notEqual(a.week, c.week);
  const code = Store.resultCode('נועה', 432100, a.week);
  const r = Store.parseResultCode(code);
  assert.deepEqual(r, { week: a.week, score: 432100, name: 'נועה' });
  assert.equal(Store.parseResultCode(code.replace(/\.(\w+)\./, '.zzz.')), null, 'tampered score rejected');
  Store.addWeekResult('שרון', 100, a.week); Store.addWeekResult('נועה', 300, a.week, true); Store.addWeekResult('שרון', 50, a.week);
  const t = Store.loadWeek(a.week);
  assert.equal(t[0].name, 'נועה'); assert.equal(t[1].score, 100, 'keeps the best per player');
});

test('weekly rules apply in the game: 2 balls, double jackpot, results saved', () => {
  reset();
  const { p, g } = mk();
  const rule = { week: '2026W48', id: 'two', name: 'x', balls: 2, jackpotX: 2 };
  g.startGame({ players: [{ id: 'sharon', name: 'שרון' }], rule });
  assert.equal(g.maxBalls, 2);
  assert.equal(g.jackpot(1000), 2000);
  drainNow(p, g); drainNow(p, g);
  assert.equal(g.state, 'over');
  assert.equal(Store.loadWeek('2026W48')[0].name, 'שרון');
  assert.ok(ui.result.codes[0].code.startsWith('2026W48.'));
});

test('handoff: a full-screen hand-over is requested when the turn passes to another player', () => {
  reset();
  const { p, g } = mk();
  const calls = [];
  g.onHandoff = (name, ball) => calls.push(name + ball);
  g.startGame({ players: [{ id: 'a', name: 'א' }, { id: 'b', name: 'ב' }] });
  drainNow(p, g); drainNow(p, g);
  assert.deepEqual(calls, ['ב1', 'א2']);
});

test('seasons: one per month', () => {
  assert.equal(Store.SEASONS.length, 12);
  assert.equal(Store.currentSeason(new Date(2026, 8, 5)).name, 'סתיו ביער');
});
