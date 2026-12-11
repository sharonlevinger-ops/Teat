// Music Stage rules smoke tests: quest flow, band, BACKSTAGE locks, Encore multiball, super jackpot,
// crowd hype, World Tour, keys, gold record, skill shot, voice lines.
import { Game } from '../js/engine/game.js';
import fs from 'fs';
const table = (await import('../js/tables/music-stage.js')).default;
let seed = 5; Math.random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // repeatable runs
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } };
const step = (g, sec) => { for (let i = 0; i < sec * 120; i++) g.update(1 / 120); };
const park = (b) => { b.mode = 'free'; b.x = 330; b.y = 720; b.vx = b.vy = 0; };
function fresh() { // no flippers in these tests: plenty of extra balls keep the game going
  const g = new Game(table); g.start(1); g.player.extraBalls = 30; park(g.balls[0]); return g;
}
function ballFor(g) {
  for (let i = 0; i < 2000; i++) {
    const b = g.balls.find((x) => x.mode === 'free') || g.balls.find((x) => x.mode === 'plunger');
    if (b) { if (b.mode === 'plunger') park(b); return b; }
    g.update(1 / 120);
  }
  throw new Error('no ball ' + JSON.stringify(g.balls.map((x) => [x.mode, x.x | 0, x.y | 0])));
}
const shoot = (g, id) => g.rideRamp(ballFor(g), id, { speed: 1000 });
const ride = (g, id, sec = 4) => { shoot(g, id); step(g, sec); };
// ride and catch the ball when it comes off (no flippers here: it would drain and end a multiball)
const rideCatch = (g, id) => { const b = ballFor(g); g.rideRamp(b, id, { speed: 1000 }); for (let i = 0; i < 9 * 120 && (b.mode === 'ramp' || b.mode === 'held'); i++) g.update(1 / 120); if (b.mode === 'free') park(b); step(g, 0.2); };
const hit = (g, id) => g._onHit('standup', { owner: g.standups.find((t) => t.def.id === id) }, 999);
const chord = (g) => { for (const l of g.lanes) g._laneRollover(l); };

let g = fresh(), s = g.rules;
ride(g, 'pedal'); ride(g, 'guitar'); ride(g, 'pedal');
ok(s.stage === 'band', 'three ramps: soundcheck complete -> band');
hit(g, 'sax'); hit(g, 'drums'); ok(s.band.sax && s.band.drums && s.stage === 'band', 'sax and drums join the band');
chord(g); ok(s.band.keys && g.multiplier === 2, 'full chord: keys join, multiplier 2X');
ride(g, 'guitar', 6); ok(s.stage === 'lock' && s.lockLit, 'guitar joins: full band -> lock lit');
{ let launched = 0; g.on((t) => { if (t === 'launch') launched++; });
  ride(g, 'guitar', 6); ok(s.locks === 1, 'GUITAR drops BACKSTAGE into the amp and locks');
  ok(launched >= 1, 'a new ball is served (and auto-launched) after the lock'); }
step(g, 3); ride(g, 'guitar', 6); ok(s.locks === 2, 'second lock');
step(g, 3); shoot(g, 'guitar');
{ let most = 0; for (let i = 0; i < 10 * 120; i++) { g.update(1 / 120); most = Math.max(most, g.balls.filter((b) => b.mode !== 'gone' && b.mode !== 'plunger').length); }
  ok(s.stats.mb === 1, 'third GUITAR starts Encore multiball'); ok(most >= 3, '...3 balls in play at once'); }

g = fresh(); s = g.rules;
rideCatch(g, 'pedal'); { const before = g.score; rideCatch(g, 'guitar');
  ok(s.stats.railCombos === 1 && g.score - before >= 15000, 'RAIL COMBO: GUITAR right after a WAH-WAH ride pays extra'); }
rideCatch(g, 'guitar'); ok(s.stats.railCombos === 1, '...GUITAR after GUITAR is no RAIL COMBO');
rideCatch(g, 'pedal'); step(g, 4.5); rideCatch(g, 'guitar'); ok(s.stats.railCombos === 1, '...and none after the 4 s window');

g = fresh(); s = g.rules; s.mb = true; s.stage = 'lock'; s.jackpot = 25000;
{ const extra = g.addBall(330, 720); extra.mode = 'held'; extra.hold = { t: 99 };
  rideCatch(g, 'pedal'); rideCatch(g, 'guitar'); rideCatch(g, 'pedal');
  ok(s.jackpots === 3 && s.superLit, 'three jackpots light the super jackpot');
  const before = g.score; rideCatch(g, 'pedal');
  ok(g.score - before >= 3 * 40000 && !s.superLit, 'WAH-WAH scores the super jackpot'); }

g = fresh(); s = g.rules; s.mb = true; s.stage = 'lock';
{ const extra = g.addBall(330, 720); extra.mode = 'held'; extra.hold = { t: 99 };
  chord(g); ok(s.addLit, 'full chord in multiball lights add-a-ball');
  let added = 0; g.on((t) => { if (t === 'ballAdded') added++; });
  rideCatch(g, 'guitar'); { const b = g.balls.find((x) => x.mode === 'free'); if (b) { b.mode = 'held'; b.hold = { t: 99 }; } } step(g, 1.5);
  ok(s.addUsed && added === 1, 'GUITAR jackpot adds a ball'); }

g = fresh(); s = g.rules; s.stage = 'boss'; s.hype = 95;
ride(g, 'pedal'); ok(s.stage === 'soundcheck' && s.level === 2 && s.extraLit && s.stats.ovations === 1, 'standing ovation: next level, extra ball lit');
s.stage = 'boss'; s.hype = s.hypeMax - 5; s.extraLit = false; rideCatch(g, 'pedal'); ok(s.stage === 'victory', 'second ovation: World Tour incoming');
{ const keep = g.balls.find((x) => x.mode !== 'gone'); keep.mode = 'held'; keep.hold = { t: 99 }; }
step(g, 4); ok(s.stage === 'wizard', 'World Tour starts');
{ const sc = g.score; hit(g, 'sax'); ok(g.score - sc >= 25000, 'World Tour: every target scores big'); }

g = fresh(); s = g.rules; s.extraLit = true;
{ let out = 0; g.on((t, d) => { if (t === 'ramp' && d.id === 'encore') out++; });
  ride(g, 'guitar', 7); ok(s.extraGiven === 1 && g.player.extraBalls === 31, 'extra ball collected BACKSTAGE');
  ok(out === 1, '...and the amp lets the ball back out'); }

g = fresh(); s = g.rules; s.stage = 'lock'; s.lockLit = true; g.tilted = true;
ride(g, 'guitar', 7); ok(s.locks === 0, 'tilted: nothing locks');
g = fresh(); s = g.rules; g.tilted = true;
ride(g, 'pedal', 2); ok(s.checks === 0 && s.stats.ramps === 0, 'tilted: a ramp ride advances nothing');

// records: all three = GOLD RECORD, relights the used kickback
g = fresh(); s = g.rules;
{ const k = g.kickbacks[0]; k.lit = false;
  for (const id of ['rock', 'jazz', 'pop']) g.emit('bumper', { id });
  ok(k.lit && s.stats.golds === 1, 'GOLD RECORD relights the kickback');
  const sc = g.score; for (const id of ['rock', 'jazz', 'pop']) g.emit('bumper', { id });
  ok(s.stats.golds === 2 && g.score - sc >= 5000, '...or pays a bonus when it is lit'); }

// skill shot: plunger strength picks the record; the lit one scores
for (const [charge, rec] of [[0.72, 1], [0.92, 2]]) {
  g = fresh(); s = g.rules; g.balls = []; g.serveBall(); s.skillRec = rec; s.skillArmed = true;
  g.setPlunger(true); for (let i = 0; i < Math.round(charge * 0.9 * 120); i++) g.update(1 / 120); g.setPlunger(false);
  step(g, 5); ok(s.stats.skill === 1, `skill shot: power ${charge} hits ${['ROCK', 'JAZZ', 'POP'][rec]}`);
}

// keys: a ball rolling over the keyboard lights keys; the flippers move the lit keys
g = fresh(); s = g.rules;
{ const b = ballFor(g); b.x = 240; b.y = 892; b.vx = 1100; b.vy = -140;
  let lit = 0; for (let i = 0; i < 50; i++) { g.update(1 / 120); lit = Math.max(lit, g.lanes.filter((l) => l.lit).length); }
  ok(lit >= 3, 'a ball rolling across the keyboard lights the keys');
  g.lanes.forEach((l, i) => (l.lit = i === 0)); g.rotateLanes('keys', 1); ok(g.lanes[1].lit && !g.lanes[0].lit, 'flipper moves the lit key'); }

// every announcer line the rules use has a recorded clip
{ const src = fs.readFileSync(new URL('../js/tables/music-stage-rules.js', import.meta.url), 'utf8');
  const says = [...src.matchAll(/say: '([^']+)'/g)].map((m) => m[1]);
  const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const missing = says.filter((t) => !table.theme.voice.lines.includes(t) || !fs.existsSync(new URL(`../${table.theme.voice.dir}/${slug(t)}.mp3`, import.meta.url)));
  ok(missing.length === 0, 'every voice line has a clip' + (missing.length ? ': missing ' + missing.join(', ') : ''));
  const smp = Object.values(table.theme.samples).filter((u) => !fs.existsSync(new URL('../' + u, import.meta.url)));
  ok(smp.length === 0, 'every sample file exists'); }

{ // juice: hit strength reaches the sound and the shake; only this table asks for the shake
  const g = fresh(); const got = [];
  g.on((t, d) => { if (t === 'bumper' || t === 'sling') got.push(d); });
  const b = ballFor(g); const r = table.bumpers[0]; b.x = r.x; b.y = r.y - r.r - g.ballRadius - 20; b.vx = 0; b.vy = 900;
  step(g, 0.3);
  ok(got.length && got.every((d) => Number.isFinite(d.impact) && d.impact >= 0) && got.some((d) => d.impact > 300), 'bumper / sling events carry the hit strength (0 for a touch with no inbound speed)');
  ok(table.theme.juice?.shakeAt?.bumper > 0 && table.theme.juice?.shakeAt?.sling > 0, 'Music Stage asks for a light shake on hard hits');
  for (const id of ['dragon-castle', 'dragon-castle-classic', 'neon-grid']) {
    const other = (await import(`../js/tables/${id}.js`)).default;
    ok(!other.theme.juice, `${id}: no hit shake (unchanged)`);
  }
  const css = fs.readFileSync(new URL('../css/music.css', import.meta.url), 'utf8');
  ok(/#coach\.at-flip\s*\{\s*bottom:\s*27%/.test(css), 'tutorial bubble moved above the flippers on this page only');
}

{ // release fixes: corrupted high score reads as 0 and is replaced by a real one
  for (const bad of ['abc', 'NaN', '1e999', '{"x":1}', '-50']) {
    const m = new Map([['pinball.hs.music-stage', bad]]);
    const st = { get: (k) => m.get(k) ?? null, set: (k, v) => m.set(k, String(v)) };
    const g = new Game(table, { storage: st }); g.start(1);
    const ok0 = g.highScore === 0;
    g.award(1234); g._gameOver();
    ok(ok0 && g.highScore === 1234 && m.get('pinball.hs.music-stage') === '1234', `corrupted high score ${JSON.stringify(bad)} reads as 0, then saves 1,234`);
  }
}
{ // release fixes: a sling fires once per hit (no double trigger on the top corner)
  let s2 = 5; const rnd = () => ((s2 = (s2 * 16807) % 2147483647) / 2147483647);
  let dup = 0, slings = 0;
  for (let n = 0; n < 12; n++) {
    const g = new Game(table, { rng: rnd, storage: { get: () => null, set() {} } }); const last = {};
    g.on((t, d) => { if (t !== 'sling') return; slings++; if (g.time - (last[d.id] ?? -9) < 0.03) dup++; last[d.id] = g.time; });
    g.start(1); let t = 0;
    while (g.state === 'playing' && t < 300) {
      const b = g.ball || { mode: 'gone' };
      if (b.mode === 'plunger') { g.setPlunger(true); for (let i = 0; i < 40; i++) g.update(1 / 60); g.setPlunger(false); }
      for (const side of ['left', 'right']) { const f = g.flippers[side]; const mx = (f.x + f.tipX) / 2, my = (f.y + f.tipY) / 2; g.setFlipper(side, g.balls.some((q) => q.mode === 'free' && Math.hypot(q.x - mx, q.y - my) < 55)); }
      g.update(1 / 60); t += 1 / 60;
    }
  }
  ok(slings > 50 && dup === 0, `no sling fires twice within 30 ms (${slings} sling hits, ${dup} doubles)`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
