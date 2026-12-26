// Live light effects drawn over the Neon Grid artwork: breathing bumpers, the firewall targets,
// the CORE's lock lights, the AI glitching the mainframe tower, light running along an open wire,
// and a neon trail behind a fast ball.

const trails = new WeakMap();      // ball -> recent positions
const CORE_LEDS = [[494, 520], [495, 533], [496, 546]];
const TOWER = [316, 236, 424, 436];  // the mainframe tower (x1, y1, x2, y2)

import { art } from '../engine/feel.js';

function glow(ctx, x, y, r, color, a) {
  if (a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = Math.min(1, a) * art.level;
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
const since = (g, t0) => g.time - (t0 ?? -99);

export function drawNeonFx(ctx, T, g, t, renderer) {
  const s = g.rules || {}, fx = s.fx || {};
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // bumpers breathe (cyan / pink), a little brighter in multiball
  const breathe = 0.5 + 0.5 * Math.sin(t * 2.2);
  for (const b of T.bumpers) glow(ctx, b.x, b.y, b.r * 2.1, b.id === 'pink' ? '#ff3fd0' : '#3ff0ff', (s.mb ? 0.32 : 0.16) + 0.12 * breathe);

  // the CORE: one light per locked ball; blue blink while the lock is lit; magenta in multiball; flash on activity
  const coreA = Math.max(0, 1 - since(g, fx.core) / 0.8);
  if (coreA > 0) glow(ctx, 495, 525, 70, '#7ff6ff', 0.55 * coreA);
  CORE_LEDS.forEach(([x, y], i) => {
    let c = null, a = 0;
    if (s.mb || s.stage === 'wizard') { c = '#ff4fd8'; a = 0.7 + 0.3 * Math.sin(t * 9 + i); }
    else if (i < (s.locks || 0)) { c = '#5ff3ff'; a = 0.9; }
    else if (s.lockLit && Math.sin(t * 6) > 0) { c = '#3a8cff'; a = 0.7; }
    else if (s.extraLit && Math.sin(t * 4) > 0) { c = '#4dff7a'; a = 0.6; }
    if (c) { glow(ctx, x, y, 12, c, a); glow(ctx, x, y, 4, '#ffffff', a * 0.8); }
  });

  // light running along the open wire
  const wireA = since(g, fx.wire) < 1.2 ? 1 : 0;
  const open = s.mb ? s.superLit : (s.side === 'loop-r' && g.time < (s.sideUntil ?? 0) && s.stage !== 'wizard');
  if (open || wireA) {
    const r = g.ramps.find((x) => x.def.id === (s.mb && s.superLit ? 'wire-x' : 'wire-l'));
    if (r) {
      const pts = r.points, n = pts.length, k = (t * 0.9) % 1;
      for (let j = 0; j < 4; j++) {
        const i = Math.floor(((k + j / 4) % 1) * (n - 1)), p = pts[i];
        glow(ctx, p[0], p[1], 16, s.mb ? '#ff4fd8' : '#5ff3ff', 0.75);
        glow(ctx, p[0], p[1], 5, '#ffffff', 0.7);
      }
    }
  }

  // firewall stage: the console burns red-violet
  if (s.stage === 'firewall') glow(ctx, 305, 520, 70, '#ff2a6a', 0.18 + 0.1 * breathe);
  ctx.restore();

  drawFirewall(ctx, g, t);
  drawTower(ctx, g, s, fx, t, renderer);
  drawTrails(ctx, g);
}

function drawFirewall(ctx, g, t) {
  for (const bank of g.dropBanks) {
    for (const tg of bank.targets) {
      const [ax, ay] = tg.def.a, [bx, by] = tg.def.b;
      const mx = (ax + bx) / 2, my = (ay + by) / 2, w = Math.hypot(bx - ax, by - ay);
      ctx.save();
      ctx.translate(mx, my); ctx.rotate(Math.atan2(by - ay, bx - ax));
      if (tg.down) {
        ctx.strokeStyle = 'rgba(95,243,255,0.35)'; ctx.lineWidth = 1;
        ctx.strokeRect(-w / 2, -2, w, 4);
      } else {
        const f = tg.flash > 0 ? tg.flash / 0.3 : 0;
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(-w / 2 + 2, 0, w, 9);
        const gr = ctx.createLinearGradient(0, -6, 0, 6);
        gr.addColorStop(0, '#2a3a7a'); gr.addColorStop(1, '#0c1030');
        ctx.fillStyle = gr; ctx.fillRect(-w / 2, -6, w, 11);
        ctx.shadowColor = '#5ff3ff'; ctx.shadowBlur = 8;
        ctx.strokeStyle = f > 0 ? '#ffffff' : '#5ff3ff'; ctx.lineWidth = 1.6;
        ctx.strokeRect(-w / 2, -6, w, 11);
        ctx.shadowBlur = 0;
        // a scanning bar
        const sx = -w / 2 + ((t * 30 + mx) % w);
        ctx.fillStyle = 'rgba(255,79,216,0.8)'; ctx.fillRect(sx, -5, 2, 9);
      }
      ctx.restore();
    }
  }
}

// The AI lives in the mainframe tower: while it is awake the tower flickers red, and every hit
// tears the picture into glitching slices for a moment.
function drawTower(ctx, g, s, fx, t, renderer) {
  const img = renderer?.skinImage, [x1, y1, x2, y2] = TOWER;
  const hit = Math.max(0, 1 - since(g, fx.hit) / 0.45);
  const awake = s.stage === 'boss';
  if (img && hit > 0) {
    const kx = img.width / 572, ky = img.height / 1024, rows = 7;
    for (let i = 0; i < rows; i++) {
      const sy = y1 + ((i * 37 + Math.floor(t * 40) * 13) % (y2 - y1 - 10)), h = 4 + ((i * 7) % 9);
      const dx = (((i * 53 + Math.floor(t * 60)) % 17) - 8) * hit * 1.6;
      ctx.drawImage(img, x1 * kx, sy * ky, (x2 - x1) * kx, h * ky, x1 + dx, sy, x2 - x1, h);
    }
  }
  if (awake || hit > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const flick = awake ? (0.12 + 0.1 * Math.sin(t * 13) * Math.sin(t * 5.3)) : 0;
    ctx.globalAlpha = Math.max(0, flick + hit * 0.5);
    const gr = ctx.createLinearGradient(0, y1, 0, y2);
    gr.addColorStop(0, 'rgba(255,40,90,0)'); gr.addColorStop(0.5, hit > 0 ? 'rgba(200,255,255,0.9)' : 'rgba(255,40,90,0.9)'); gr.addColorStop(1, 'rgba(255,40,90,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x1 + 8, y1, x2 - x1 - 16, y2 - y1);
    // scanlines
    ctx.globalAlpha = awake ? 0.25 : hit * 0.3;
    ctx.fillStyle = '#ff3a6a';
    for (let y = y1 + ((t * 40) % 6); y < y2; y += 6) ctx.fillRect(x1 + 10, y, x2 - x1 - 20, 1);
    ctx.restore();
    // the AI's health as a bar of light on the tower
    if (awake && s.bossMax) {
      const w = 64, x = 338, y = 238, k = s.bossHP / s.bossMax;
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(x - 1, y - 1, w + 2, 6);
      ctx.shadowColor = '#ff3a6a'; ctx.shadowBlur = 8;
      ctx.fillStyle = '#ff3a6a'; ctx.fillRect(x, y, w * k, 4);
      ctx.restore();
    }
  }
}

function drawTrails(ctx, g) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const b of g.balls) {
    let tr = trails.get(b);
    if (!tr) { tr = []; trails.set(b, tr); }
    if (b.mode !== 'free' && b.mode !== 'ramp') { tr.length = 0; continue; }
    if (b.hidden) { tr.length = 0; continue; }
    // the trail covers the last 70 ms of travel (same length at 60 and 120 Hz)
    const last = tr[tr.length - 1];
    if (!last || Math.hypot(b.x - last[0], b.y - last[1]) > 1.5) tr.push([b.x, b.y, g.time]);
    while (tr.length && g.time - tr[0][2] > 0.07) tr.shift();
    if (tr.length > 16) tr.shift();
    const sp = b.mode === 'ramp' ? (b.rampSpeed || 0) : Math.hypot(b.vx, b.vy);
    const a = Math.min(1, Math.max(0, (sp - 700) / 900));
    if (a <= 0 || tr.length < 3) continue;
    for (let i = 1; i < tr.length; i++) {
      const k = i / tr.length;
      ctx.globalAlpha = a * k * 0.55;
      ctx.strokeStyle = i % 2 ? '#3ff0ff' : '#ff4fd8';
      ctx.lineWidth = g.ballRadius * 1.5 * k;
      ctx.beginPath(); ctx.moveTo(tr[i - 1][0], tr[i - 1][1]); ctx.lineTo(tr[i][0], tr[i][1]); ctx.stroke();
    }
  }
  ctx.restore();
}
