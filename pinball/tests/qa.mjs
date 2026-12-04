import { Game } from '../js/engine/game.js';
import { closestOnSegment } from '../js/engine/geometry.js';
const tableName = process.argv[2] || 'dragon-castle';
const table = (await import(`../js/tables/${tableName}.js`)).default;
const GAMES = Number(process.argv[3] || 40);
const V = table.viewport || { x: 0, y: 0, w: table.width, h: table.height };
const agg = { events: {}, stuck: [], escapes: [], tunnels: [], scores: [], durations: [], longBalls: 0, rampFail: 0, maxSpeed: 0 };
let rngS = 7; const rnd = () => ((rngS = (rngS * 16807) % 2147483647) / 2147483647);
Math.random = rnd;
for (let n = 0; n < GAMES; n++) {
  const g = new Game(table);
  g.on((t, d) => {
    agg.events[t] = (agg.events[t] || 0) + 1;
    if (t === 'ballSearch') agg.stuck.push([Math.round(d.x), Math.round(d.y), Math.round(d.vx), Math.round(d.vy)]);
    if (t === 'ramp' || t === 'orbit') agg.events[t + ':' + d.id] = (agg.events[t + ':' + d.id] || 0) + 1;
  });
  g.start(1 + (n % 2));
  let t = 0, ballT = 0, lastBall = '';
  const R = g.ballRadius;
  const segs = g.world.segments;
  while (g.state === 'playing' && t < 900) {
    const b = g.ball || { mode: 'gone' };
    if (b.mode === 'plunger') { g.setPlunger(true); const hold = 0.5 + rnd() * 0.5; for (let i = 0; i < hold * 60; i++) g.update(1 / 60); g.setPlunger(false); }
    for (const side of ['left', 'right']) {
      const f = g.flippers[side];
      const mx = (f.x + f.tipX) / 2, my = (f.y + f.tipY) / 2;
      const near = b.mode === 'free' && Math.hypot(b.x - mx, b.y - my) < 55 && (b.vy > -50 || f.pressed);
      g.setFlipper(side, near && rnd() > 0.04);
    }
    if (rnd() < 0.001) g.nudge(rnd() < 0.5 ? -1 : 1);
    g.update(1 / 60); t += 1 / 60;
    const key = g.current + ':' + g.ballNumber;
    if (key !== lastBall) { lastBall = key; ballT = 0; } else ballT += 1 / 60;
    if (ballT > 240) { agg.longBalls++; ballT = -1e9; }
    if (b.mode === 'free') {
      agg.maxSpeed = Math.max(agg.maxSpeed, Math.hypot(b.vx, b.vy));
      if (b.x < V.x || b.x > V.x + V.w || b.y < V.y) agg.escapes.push([Math.round(b.x), Math.round(b.y)]);
      for (const s of segs) {
        if (!s.active || s.oneWay) continue;
        const [cx, cy] = closestOnSegment(b.x, b.y, s.ax, s.ay, s.bx, s.by);
        const d = Math.hypot(b.x - cx, b.y - cy);
        if (d < (R + s.r) * 0.45) { agg.tunnels.push([Math.round(b.x), Math.round(b.y), s.ax, s.ay, s.bx, s.by]); break; }
      }
    }
  }
  agg.scores.push(Math.max(...g.players.map(p => p.score)));
  agg.durations.push(Math.round(t));
}
const uniq = (a) => [...new Map(a.map(x => [x.slice(0, 2).map(v => Math.round(v / 10) * 10).join(','), x])).values()];
console.log(JSON.stringify({
  table: tableName, games: GAMES,
  avgScore: Math.round(agg.scores.reduce((a, b) => a + b, 0) / GAMES),
  avgDuration: Math.round(agg.durations.reduce((a, b) => a + b, 0) / GAMES), maxDuration: Math.max(...agg.durations),
  maxSpeed: Math.round(agg.maxSpeed), longBalls: agg.longBalls,
  stuck: agg.stuck.length, stuckAt: uniq(agg.stuck).slice(0, 12),
  escapes: agg.escapes.length, escapeAt: uniq(agg.escapes).slice(0, 8),
  tunnels: agg.tunnels.length, tunnelAt: uniq(agg.tunnels).slice(0, 8),
  events: agg.events,
}, null, 1));
