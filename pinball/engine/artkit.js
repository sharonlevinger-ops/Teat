// Shared drawing helpers for table artwork. Glows are pre-rendered sprites
// (one per colour) so a frame never builds gradients: much cheaper on Safari.
const glowCache = new Map();
const SPR = 64;

function glowSprite(rgb) {
  let c = glowCache.get(rgb);
  if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = SPR;
  const x = c.getContext('2d'), g = x.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
  g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.45, `rgba(${rgb},0.45)`); g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g; x.fillRect(0, 0, SPR, SPR);
  glowCache.set(rgb, c);
  return c;
}

// additive-friendly radial glow; rgb = 'r,g,b'
export function glow(ctx, x, y, r, rgb, a) {
  if (a <= 0.01) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * Math.min(1, a);
  ctx.drawImage(glowSprite(rgb), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prev;
}

// pinball insert arrow (chevron) pointing along `ang` (radians, 0 = right)
export function arrow(ctx, x, y, ang, size, rgb, a, label) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(ang);
  const s = size;
  ctx.beginPath();
  ctx.moveTo(s, 0); ctx.lineTo(-s * 0.4, -s * 0.75); ctx.lineTo(-s * 0.1, 0); ctx.lineTo(-s * 0.4, s * 0.75); ctx.closePath();
  ctx.fillStyle = `rgba(20,10,6,${0.55 + 0.25 * Math.min(1, a)})`; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = `rgba(${rgb},${0.25 + 0.75 * a})`; ctx.stroke();
  if (a > 0.05) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${rgb},${0.8 * a})`; ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  if (a > 0.05) glow(ctx, x, y, size * 2.2, rgb, a * 0.6);
  if (label && a > 0.05) {
    ctx.save();
    ctx.font = 'bold 17px Impact, "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    const ly = y + size * 1.25;
    ctx.globalAlpha = Math.min(1, a * 1.2);
    ctx.strokeText(label, x, ly); ctx.fillStyle = `rgb(${rgb})`; ctx.fillText(label, x, ly);
    ctx.restore();
  }
}

// vertical status pill (e.g. KICKBACK / BALL SAVE indicators in the outlanes)
export function pill(ctx, x, y, w, h, text, rgb, on, t) {
  ctx.save();
  const a = on ? 0.75 + 0.25 * Math.sin(t * 6) : 0.18;
  ctx.beginPath();
  const r = w / 2;
  ctx.moveTo(x - r, y - h / 2 + r); ctx.arc(x, y - h / 2 + r, r, Math.PI, 0); ctx.lineTo(x + r, y + h / 2 - r); ctx.arc(x, y + h / 2 - r, r, 0, Math.PI); ctx.closePath();
  ctx.fillStyle = on ? `rgba(${rgb},${0.25 * a})` : 'rgba(10,6,4,0.55)'; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = on ? `rgba(${rgb},${a})` : 'rgba(120,90,70,0.5)'; ctx.stroke();
  ctx.translate(x, y); ctx.rotate(-Math.PI / 2);
  ctx.font = `bold ${Math.round(w * 0.62)}px Impact, "Arial Black", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = on ? `rgba(255,255,235,${a})` : 'rgba(150,120,100,0.55)';
  ctx.fillText(text, 0, 1);
  ctx.restore();
  if (on) glow(ctx, x, y, h * 0.7, rgb, a * 0.35);
}

export function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
export const centroid = (pts) => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
