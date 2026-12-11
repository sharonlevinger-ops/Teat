// Live light effects drawn over the Music Stage artwork: the records glow and spin, the spotlights
// sweep with the crowd, the amp shows the locked balls, light runs along the chrome rail after a WAH-WAH,
// the keys flash and a trail of notes follows a fast ball.

import { samplePath } from '../engine/geometry.js';

const trails = new WeakMap();      // ball -> recent positions
const SPOTS = [[133, 316], [204, 300], [304, 300], [400, 300], [507, 300], [576, 307]];
const AMP_LEDS = [[538, 628], [552, 626], [566, 624]];
const REC_COLOR = { rock: '#ff9a3c', jazz: '#3ff0ff', pop: '#ff3fd0' };

function glow(ctx, x, y, r, color, a) {
  if (a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = Math.min(1, a);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
const since = (g, t0) => g.time - (t0 ?? -99);

export function drawMusicFx(ctx, T, g, t) {
  const s = g.rules || {}, fx = s.fx || {};
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // records: a soft glow (brighter while lit for the gold record), a flash and a spinning highlight on a hit
  const breathe = 0.5 + 0.5 * Math.sin(t * 2.2);
  for (const b of T.bumpers) {
    const c = REC_COLOR[b.id] || '#ffd76a', hit = Math.max(0, 1 - since(g, fx.rec?.[b.id]) / 0.5);
    const lit = s.recLit?.[b.id];
    glow(ctx, b.x, b.y - 8, 52, c, (s.mb ? 0.26 : 0.12) + (lit ? 0.18 : 0) + 0.08 * breathe + 0.5 * hit);
    // the skill-shot record blinks while the ball is on its way
    if (s.skillArmed && T.bumpers[s.skillRec] === b && (g.plungerBall || g.time < (s.skillUntil ?? 0) || g.ball?.mode === 'ramp') && Math.sin(t * 10) > 0) glow(ctx, b.x, b.y - 8, 46, '#ffffff', 0.35);
    const spin = t * (2 + 10 * hit) + b.x;
    ctx.globalAlpha = 0.18 + 0.4 * hit;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(b.x, b.y - 8, 34, 26, 0, spin, spin + 0.9); ctx.stroke();
  }
  // gold record: all three flash gold
  const gold = Math.max(0, 1 - since(g, fx.gold) / 1.2);
  if (gold > 0) for (const b of T.bumpers) glow(ctx, b.x, b.y - 8, 70, '#ffd76a', 0.7 * gold);

  // spotlights: steady while exploring, sweeping with the crowd (hype, multiball, World Tour)
  const party = s.mb || s.stage === 'wizard' || s.stage === 'boss';
  const crowd = Math.max(0, 1 - since(g, fx.crowd) / 1.0);
  SPOTS.forEach(([x, y], i) => {
    const a = party ? 0.25 + 0.25 * Math.max(0, Math.sin(t * 5 + i * 1.3)) : 0.1;
    const c = s.stage === 'wizard' ? ['#ffd76a', '#ff4fd8', '#3ff0ff'][i % 3] : '#fff1c8';
    glow(ctx, x, y, 34, c, a + 0.5 * crowd);
    if (party || crowd > 0) {
      // a beam down onto the stage
      const sw = Math.sin(t * 1.6 + i) * 60;
      ctx.globalAlpha = (party ? 0.07 : 0) + 0.12 * crowd;
      const gr = ctx.createLinearGradient(x, y, x + sw, y + 260);
      gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y); ctx.lineTo(x + sw + 50, y + 260); ctx.lineTo(x + sw - 50, y + 260); ctx.closePath(); ctx.fill();
    }
  });

  // the amp: one light per locked ball; amber blink while the lock is lit; magenta in multiball; flash on activity
  const ampA = Math.max(0, 1 - since(g, fx.amp) / 0.8);
  if (ampA > 0) glow(ctx, 558, 640, 60, '#ffb347', 0.55 * ampA);
  AMP_LEDS.forEach(([x, y], i) => {
    let c = null, a = 0;
    if (s.mb || s.stage === 'wizard') { c = '#ff4fd8'; a = 0.7 + 0.3 * Math.sin(t * 9 + i); }
    else if (i < (s.locks || 0)) { c = '#ffb347'; a = 0.9; }
    else if (s.lockLit && Math.sin(t * 6) > 0) { c = '#ff7a2a'; a = 0.7; }
    else if (s.extraLit && Math.sin(t * 4) > 0) { c = '#4dff7a'; a = 0.6; }
    if (c) { glow(ctx, x, y, 10, c, a); glow(ctx, x, y, 3, '#ffffff', a * 0.8); }
  });

  // light running down the chrome rail after a WAH-WAH (and while the super jackpot is lit)
  if (since(g, fx.wah) < 1.2 || (s.mb && s.superLit)) {
    const r = g.ramps.find((x) => x.def.id === 'pedal');
    if (r) {
      const pts = r.points, n = pts.length, k = (t * 0.9) % 1;
      for (let j = 0; j < 5; j++) {
        const i = Math.floor(((k + j / 5) % 1) * (n - 1)), p = pts[i];
        glow(ctx, p[0], p[1], 15, s.mb ? '#ff4fd8' : '#ffd76a', 0.75);
        glow(ctx, p[0], p[1], 4, '#ffffff', 0.7);
      }
    }
  }

  // keyboard: a warm wash on a full chord
  const keys = Math.max(0, 1 - since(g, fx.keys) / 0.35);
  if (keys > 0) glow(ctx, 345, 885, 120, '#ffd76a', 0.25 * keys);
  // band: the sax and the drums light up when hit
  const band = Math.max(0, 1 - since(g, fx.band) / 0.6);
  if (band > 0) { glow(ctx, 258, 700, 60, '#ffd76a', 0.4 * band); glow(ctx, 160, 780, 60, '#ff9a3c', 0.3 * band); }
  ctx.restore();

  drawTrails(ctx, g);
  drawSaveLamp(ctx, g, t);
}

// BALL SAVE lamp in the drain gap between the flippers: glows while the save runs, blinks fast in its
// last 3 seconds (the countdown pauses on the ramps, so the lamp is the only honest clock)
const SAVE_LAMP = { x: 346, y: 1292, w: 92, h: 22 };
function drawSaveLamp(ctx, g, t) {
  const left = g.ballSave || 0;
  if (left <= 0 || g.state !== 'playing') return;
  const ending = left < 3;
  const on = ending ? Math.sin(t * 22) > -0.2 : true;
  const a = ending ? (on ? 1 : 0.22) : 0.72 + 0.28 * Math.sin(t * 4);
  const { x, y, w, h } = SAVE_LAMP;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, y, 66, ending ? '#ff7a3c' : '#ffc24a', 0.38 * a);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.55 + 0.45 * a;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  else { const r = h / 2; ctx.arc(x - w / 2 + r, y, r, Math.PI / 2, Math.PI * 1.5); ctx.arc(x + w / 2 - r, y, r, -Math.PI / 2, Math.PI / 2); ctx.closePath(); } // older Safari
  ctx.fillStyle = 'rgba(20,8,6,0.78)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = ending ? '#ff9a5a' : '#ffd27a'; ctx.stroke();
  ctx.fillStyle = ending ? '#ffe2c8' : '#fff1d6';
  ctx.font = '700 13px Righteous, "Righteous Fallback", Arial, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('BALL SAVE', x, y + 1);
  ctx.restore();
}

function drawTrails(ctx, g) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const b of g.balls) {
    let tr = trails.get(b);
    if (!tr) { tr = []; trails.set(b, tr); }
    if ((b.mode !== 'free' && b.mode !== 'ramp') || b.hidden) { tr.length = 0; continue; }
    const last = tr[tr.length - 1];
    if (!last || Math.hypot(b.x - last[0], b.y - last[1]) > 1.5) tr.push([b.x, b.y, g.time]);
    while (tr.length && g.time - tr[0][2] > 0.07) tr.shift();
    if (tr.length > 16) tr.shift();
    const sp = b.mode === 'ramp' ? (b.rampSpeed || 0) : Math.hypot(b.vx, b.vy);
    const a = Math.min(1, Math.max(0, (sp - 800) / 1000));
    if (a <= 0 || tr.length < 3) continue;
    for (let i = 1; i < tr.length; i++) {
      const k = i / tr.length;
      ctx.globalAlpha = a * k * 0.45;
      ctx.strokeStyle = i % 2 ? '#ffd76a' : '#ff7a2a';
      ctx.lineWidth = g.ballRadius * 1.4 * k;
      ctx.beginPath(); ctx.moveTo(tr[i - 1][0], tr[i - 1][1]); ctx.lineTo(tr[i][0], tr[i][1]); ctx.stroke();
    }
  }
  ctx.restore();
}

// metallic shine on the wires: while a ball rides a rail, a bright glint travels with it and a fading
// streak of light trails behind it along the rail (drawn above the raised art)
const SHINE_RAMPS = new Set(['guitar', 'pedal', 'launch', 'encore']);
export function drawRailShine(ctx, T, g, t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const b of g.balls) {
    const st = b.ramp;
    if (b.mode !== 'ramp' || b.hidden || !st || !SHINE_RAMPS.has(st.r.def.id)) continue;
    const path = st.r.path, dir = st.back ? 1 : -1;
    ctx.lineCap = 'round';
    let prev = samplePath(path, st.s);
    for (let j = 1; j <= 16; j++) {
      const s = st.s + dir * j * 8;
      if (s < 0 || s > path.length) break;
      const p = samplePath(path, s), a = 1 - j / 17;
      glow(ctx, p.x, p.y, 16, '#ffd98a', 0.45 * a);
      // a bright streak of light running along the wire behind the ball
      ctx.globalAlpha = 0.55 * a; ctx.strokeStyle = '#ffe9b8'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.globalAlpha = a; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      prev = p;
    }
    // a glint just ahead of the ball, where it is about to roll
    const ahead = samplePath(path, Math.max(0, Math.min(path.length, st.s - dir * 16)));
    const flick = 0.8 + 0.2 * Math.sin(t * 40 + b.x * 0.1);
    const bp = g.drawPos?.(b) ?? b; // where the renderer draws the ball this frame
    glow(ctx, bp.x, bp.y, 34, '#ffe2a0', 0.6 * flick);
    glow(ctx, ahead.x, ahead.y, 9, '#ffffff', 0.9 * flick);
  }
  ctx.restore();
}
