// Light effects drawn over the Dragon & Castle artwork every frame.
// Positions are pixels of assets/dragon-castle.jpg.

import { art } from '../engine/feel.js';

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  const a = ctx.globalAlpha; ctx.globalAlpha = a * art.level;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = a;
}

// ---- Castle drawbridge -------------------------------------------------------------------
// The painted plank is hinged on the doorway sill (H1-H2). Raised, its free edge swings up to
// close the arch (U1-U2). k = 1 raised, 0 down; animated toward the rules' state.
const H1 = [467, 512], H2 = [516, 515];   // hinge (doorway sill)
const D1 = [447, 542], D2 = [500, 552];   // free edge when down (as painted)
const U1 = [463, 468], U2 = [520, 471];   // free edge when raised (top of the arch)
const CH1 = [454, 458], CH2 = [530, 461]; // chain anchors beside the arch
const bridgeAnim = new WeakMap();

function bridgeTarget(g) {
  const s = g.rules;
  return !!s?.bridgeUp && s.stage === 'siege' && !s.mb && !(g.time < (s.bridgeOpenUntil ?? 0)) ? 1 : 0;
}
function bridgeK(g) {
  let a = bridgeAnim.get(g);
  const target = bridgeTarget(g);
  if (!a || g.time < a.t || g.time - a.t > 2) a = { k: target, t: g.time };
  const dt = g.time - a.t; a.t = g.time;
  const step = dt / 0.55;
  a.k = target > a.k ? Math.min(target, a.k + step) : Math.max(target, a.k - step);
  bridgeAnim.set(g, a);
  return a.k;
}
const lerp = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
function swing(H, D, U, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [H[0] + (D[0] - H[0]) * c + (U[0] - H[0]) * s, H[1] + (D[1] - H[1]) * c + (U[1] - H[1]) * s];
}
function quad(ctx, a, b, c, d) { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.lineTo(...d); ctx.closePath(); }

// The painted plank (H1, H2, D1 span it), copied once from the artwork into a small texture so the
// raised bridge is the same painted wood, just swung up on its hinge.
const TEX_W = 72, TEX_H = 48;
let plankTex = null, plankSrc = null;
function plankTexture(img) {
  if (!img) return null;
  if (plankSrc === img) return plankTex;
  plankSrc = img; plankTex = null;
  try {
    const c = document.createElement('canvas'); c.width = TEX_W; c.height = TEX_H;
    const x = c.getContext('2d');
    // texture (u, v) -> artwork: P = H1 + u * (H2 - H1) / W + v * (D1 - H1) / H; draw with the inverse
    const a = (H2[0] - H1[0]) / TEX_W, b = (H2[1] - H1[1]) / TEX_W, cc = (D1[0] - H1[0]) / TEX_H, d = (D1[1] - H1[1]) / TEX_H;
    const det = a * d - b * cc;
    const ia = d / det, ib = -b / det, ic = -cc / det, id = a / det;
    x.setTransform(ia, ib, ic, id, -(ia * H1[0] + ic * H1[1]), -(ib * H1[0] + id * H1[1]));
    x.drawImage(img, 0, 0);
    plankTex = c;
  } catch (e) { plankTex = null; }
  return plankTex;
}

function drawBridge(ctx, g, t, img) {
  const k = bridgeK(g);
  if (k <= 0.001) return;
  const e = k * k * (3 - 2 * k), a = e * Math.PI / 2;
  ctx.save();
  // the moat shows where the plank used to lie
  ctx.globalAlpha = Math.min(1, e * 1.3);
  const m = ctx.createLinearGradient(480, 512, 470, 556);
  m.addColorStop(0, '#0a0604'); m.addColorStop(1, '#1d140c');
  ctx.fillStyle = m; quad(ctx, [H1[0] - 3, H1[1] - 1], [H2[0] + 3, H2[1] - 1], [D2[0] + 4, D2[1] + 3], [D1[0] - 4, D1[1] + 2]); ctx.fill();
  ctx.strokeStyle = 'rgba(70,90,110,0.35)'; ctx.lineWidth = 1;          // a glint of water
  for (let i = 0; i < 3; i++) { const u = 0.35 + i * 0.22, w = Math.sin(t * 1.7 + i) * 3;
    const p = lerp(lerp(H1, D1, u), lerp(H2, D2, u), 0.2), q = lerp(lerp(H1, D1, u), lerp(H2, D2, u), 0.8);
    ctx.beginPath(); ctx.moveTo(p[0] + w, p[1]); ctx.lineTo(q[0] + w, q[1]); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // the plank itself, swung up about its hinge
  const F1 = swing(H1, D1, U1, a), F2 = swing(H2, D2, U2, a);
  const tex = plankTexture(img);
  if (tex) {
    // painted wood, mapped onto the swung plank (H1, H2, F1); the far edge darkens as it turns away
    ctx.save();
    quad(ctx, H1, H2, F2, F1); ctx.clip();
    ctx.transform((H2[0] - H1[0]) / TEX_W, (H2[1] - H1[1]) / TEX_W, (F1[0] - H1[0]) / TEX_H, (F1[1] - H1[1]) / TEX_H, H1[0], H1[1]);
    ctx.drawImage(tex, -1, -1, TEX_W + 2, TEX_H + 2);
    ctx.restore();
    const sh = ctx.createLinearGradient(H1[0], H1[1], F1[0], F1[1]);
    sh.addColorStop(0, `rgba(0,0,0,${0.15 * e})`); sh.addColorStop(1, `rgba(0,0,0,${0.5 * e})`);
    ctx.fillStyle = sh; quad(ctx, H1, H2, F2, F1); ctx.fill();
    ctx.strokeStyle = 'rgba(20,10,4,0.85)'; ctx.lineWidth = 1.4; quad(ctx, H1, H2, F2, F1); ctx.stroke();
    drawChains(ctx, F1, F2, e);
    ctx.restore();
    return;
  }
  const lightUp = 0.55 + 0.45 * (1 - e);                              // its underside faces away from the light
  const wood = ctx.createLinearGradient(H1[0], H1[1], F1[0], F1[1]);
  wood.addColorStop(0, `rgb(${Math.round(120 * lightUp)},${Math.round(72 * lightUp)},${Math.round(38 * lightUp)})`);
  wood.addColorStop(1, `rgb(${Math.round(160 * lightUp)},${Math.round(100 * lightUp)},${Math.round(52 * lightUp)})`);
  ctx.fillStyle = wood; quad(ctx, H1, H2, F2, F1); ctx.fill();
  ctx.strokeStyle = 'rgba(30,16,8,0.75)'; ctx.lineWidth = 1.2;            // planks
  for (let i = 1; i < 6; i++) { const u = i / 6; ctx.beginPath(); ctx.moveTo(...lerp(H1, H2, u)); ctx.lineTo(...lerp(F1, F2, u)); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(40,40,46,0.9)'; ctx.lineWidth = 2.6;            // iron bands
  for (const u of [0.22, 0.78]) { ctx.beginPath(); ctx.moveTo(...lerp(H1, F1, u)); ctx.lineTo(...lerp(H2, F2, u)); ctx.stroke(); }
  ctx.fillStyle = 'rgba(190,190,200,0.8)';
  for (const u of [0.22, 0.78]) for (const v of [0.08, 0.5, 0.92]) { const p = lerp(lerp(H1, F1, u), lerp(H2, F2, u), v); ctx.beginPath(); ctx.arc(p[0], p[1], 1.1, 0, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(20,10,4,0.9)'; ctx.lineWidth = 1.5; quad(ctx, H1, H2, F2, F1); ctx.stroke();
  drawChains(ctx, F1, F2, e);
  ctx.restore();
}
// chains from the wall to the plank's free corners
function drawChains(ctx, F1, F2, e) {
  ctx.strokeStyle = 'rgba(150,150,160,0.95)'; ctx.lineWidth = 1.6; ctx.setLineDash([2.5, 1.5]);
  for (const [A, F] of [[CH1, F1], [CH2, F2]]) { const sag = 6 * (1 - e);
    ctx.beginPath(); ctx.moveTo(...A); ctx.quadraticCurveTo((A[0] + F[0]) / 2, (A[1] + F[1]) / 2 + sag, F[0], F[1]); ctx.stroke(); }
  ctx.setLineDash([]);
}

// ---- Dungeon well -----------------------------------------------------------------------
const WELL = [494, 630];
function drawWell(ctx, g, t) {
  const s = g.rules; if (!s) return;
  const f = Math.max(0, 1 - (g.time - (s.fx.well ?? -9)) / 0.9);          // flash as a ball drops in / bursts out
  const held = s.stage === 'siege' && !s.mb ? s.locks : 0;              // locked balls glow down in the dark
  if (held > 0) {
    glow(ctx, WELL[0], WELL[1], 26 + 4 * Math.sin(t * 3), `rgba(255,90,20,${0.28 + 0.1 * Math.sin(t * 3)})`);
    for (let i = 0; i < held; i++) glow(ctx, WELL[0] - 7 + i * 14, WELL[1] + 2, 7, 'rgba(255,200,120,0.55)');
  }
  if (s.pendingMB) glow(ctx, WELL[0], WELL[1], 34 + 8 * Math.sin(t * 14), `rgba(255,120,40,${0.5 + 0.2 * Math.sin(t * 14)})`);
  if (f > 0) {
    glow(ctx, WELL[0], WELL[1], 30 + 60 * (1 - f), `rgba(255,170,60,${0.8 * f})`);
    ctx.strokeStyle = `rgba(255,220,140,${f})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(WELL[0], WELL[1], 18 + 40 * (1 - f), 14 + 30 * (1 - f), 0, 0, Math.PI * 2); ctx.stroke();
  }
}

const TORCHES = [[80, 553], [623, 543], [66, 962], [589, 961], [47, 1477], [597, 1477]];
const BUMPER_FLAMES = [[262, 662], [302, 720], [362, 666], [315, 630]];

export function drawDynamicArt(ctx, T, g, t, renderer) {
  const fx = g.rules?.fx || { dragon: -9, castle: -9, battle: -9 };
  const age = (k) => g.time - fx[k];
  drawBridge(ctx, g, t, renderer?.skinImage);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  drawWell(ctx, g, t);

  // Dragon: eyes always smoulder, flare and breathe fire on bumper hits / DRAWBRIDGE
  const d = Math.max(0, 1 - age('dragon') / 0.7);
  const pulse = 0.25 + 0.12 * Math.sin(t * 2.3);
  // in the dragon battle the eyes burn red and flash white on every hit
  const battle = g.rules?.stage === 'dragon';
  const hit = Math.max(0, 1 - (g.time - (fx.hit ?? -9)) / 0.35);
  const eye = battle ? (hit > 0 ? '255,240,220' : '255,40,20') : '255,150,30';
  const ep = battle ? 0.5 + 0.25 * Math.sin(t * 6) : pulse;
  glow(ctx, 220, 434, 16 + 22 * Math.max(d, hit), `rgba(${eye},${ep + 0.55 * d})`);
  glow(ctx, 292, 424, 14 + 20 * Math.max(d, hit), `rgba(${eye},${ep + 0.55 * d})`);
  if (d > 0) {
    const fg = ctx.createRadialGradient(282, 548, 4, 290, 600, 70 + 60 * d);
    fg.addColorStop(0, `rgba(255,235,150,${0.85 * d})`);
    fg.addColorStop(0.45, `rgba(255,120,25,${0.55 * d})`);
    fg.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(262, 540); ctx.lineTo(380, 690); ctx.lineTo(220, 700); ctx.closePath(); ctx.fill();
  }

  // Castle gate: blazes on CASTLE / TREASURY, breathes while treasure is lit
  const c = Math.max(0, 1 - age('castle') / 1.4);
  const lit = g.rules?.treasureLit ? 0.35 + 0.25 * Math.sin(t * 5) : 0;
  const k = Math.max(c, lit);
  if (k > 0) glow(ctx, 493, 505, 40 + 45 * k, `rgba(255,175,70,${0.65 * k})`);

  // Battle arena (knight vs dragon): burst on lanes / gates / multiplier
  const b = Math.max(0, 1 - age('battle') / 1.2);
  if (b > 0) {
    glow(ctx, 330, 1150, 90 + 70 * (1 - b), `rgba(255,120,40,${0.5 * b})`);
    glow(ctx, 250, 1110, 50, `rgba(140,120,255,${0.6 * b})`); // knight's lightning
    ctx.strokeStyle = `rgba(255,220,150,${b})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(340, 1150, 50 + 120 * (1 - b), 0, Math.PI * 2); ctx.stroke();
  }

  // Wizard mode: the whole playfield shimmers with gold
  if (g.rules?.stage === 'wizard') {
    const w = 0.18 + 0.1 * Math.sin(t * 5);
    glow(ctx, 352, 760, 420, `rgba(255,190,60,${w})`);
    for (let i = 0; i < 6; i++) glow(ctx, 352 + 260 * Math.cos(t * 1.3 + i), 820 + 360 * Math.sin(t * 0.9 + i * 1.7), 30, 'rgba(255,230,140,0.5)');
  }
  // Multiball: the castle burns
  if (g.rules?.mb) glow(ctx, 493, 505, 70 + 15 * Math.sin(t * 8), `rgba(255,70,30,${0.4 + 0.2 * Math.sin(t * 8)})`);

  // Bumper flames flicker
  for (const [x, y] of BUMPER_FLAMES) glow(ctx, x, y, 16 + 3 * Math.sin(t * 11 + x), `rgba(255,170,60,${0.16 + 0.08 * Math.sin(t * 7 + y)})`);
  // Torches flicker
  for (const [x, y] of TORCHES) glow(ctx, x, y, 22 + 4 * Math.sin(t * 9 + x), `rgba(255,160,50,${0.16 + 0.08 * Math.sin(t * 13 + y)})`);
  // Rune circle at the drain pulses blue
  // ...and blazes while the 15 s ball save is active
  const save = g.ballSave > 0 ? 0.35 + 0.25 * Math.sin(t * 6) : 0;
  glow(ctx, 342, 1365, 60 + 30 * save, `rgba(80,150,255,${0.10 + 0.06 * Math.sin(t * 1.7) + save})`);

  ctx.restore();
}
