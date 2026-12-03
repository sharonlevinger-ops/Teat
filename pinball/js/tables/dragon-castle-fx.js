// Light effects drawn over the Dragon & Castle artwork every frame.
// Positions are pixels of assets/dragon-castle.jpg.

function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

const TORCHES = [[80, 553], [623, 543], [66, 962], [589, 961], [47, 1477], [597, 1477]];
const BUMPER_FLAMES = [[262, 662], [302, 720], [362, 666], [315, 630]];

export function drawDynamicArt(ctx, T, g, t) {
  const fx = g.rules?.fx || { dragon: -9, castle: -9, battle: -9 };
  const age = (k) => g.time - fx[k];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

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
