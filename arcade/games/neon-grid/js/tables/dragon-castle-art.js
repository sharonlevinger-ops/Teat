// Procedural art for the Dragon & Castle table (drawn once into cached layers).
import { rng } from '../engine/geometry.js';

const FONT = '"Cinzel", "Times New Roman", serif';

export function drawPlayfieldArt(ctx, T) {
  const rand = rng(1337);

  // Base: warm torch-lit flagstones.
  const g = ctx.createRadialGradient(282, 640, 40, 282, 600, 700);
  g.addColorStop(0, '#6b4322');
  g.addColorStop(0.45, '#3b2616');
  g.addColorStop(1, '#140d09');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, T.width, T.height);

  // Flagstone texture
  ctx.save();
  let y = 0;
  while (y < T.height) {
    const h = 34 + rand() * 22;
    let x = -rand() * 60;
    while (x < T.width) {
      const w = 46 + rand() * 46;
      const j = () => (rand() - 0.5) * 6;
      ctx.beginPath();
      ctx.moveTo(x + j(), y + j());
      ctx.lineTo(x + w + j(), y + j());
      ctx.lineTo(x + w + j(), y + h + j());
      ctx.lineTo(x + j(), y + h + j());
      ctx.closePath();
      const l = rand();
      ctx.fillStyle = l > 0.5 ? `rgba(255,210,150,${0.02 + rand() * 0.05})` : `rgba(0,0,0,${0.05 + rand() * 0.12})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,6,4,0.55)';
      ctx.lineWidth = 2;
      ctx.stroke();
      x += w;
    }
    y += h;
  }
  ctx.restore();

  // Moss patches near the walls
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 30 + rand() * 40 : 515 + rand() * 40;
    const yy = 300 + rand() * 750;
    const r = 14 + rand() * 26;
    const mg = ctx.createRadialGradient(side, yy, 0, side, yy, r);
    mg.addColorStop(0, 'rgba(70,96,40,0.35)');
    mg.addColorStop(1, 'rgba(70,96,40,0)');
    ctx.fillStyle = mg;
    ctx.beginPath(); ctx.arc(side, yy, r, 0, Math.PI * 2); ctx.fill();
  }

  // Lava cracks through the middle
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ff7a1a';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = 'rgba(255,140,40,0.55)';
  for (let k = 0; k < 7; k++) {
    let x = 160 + rand() * 250, yy = 470 + rand() * 330;
    ctx.lineWidth = 1.5 + rand() * 1.5;
    ctx.beginPath(); ctx.moveTo(x, yy);
    for (let s = 0; s < 6; s++) { x += (rand() - 0.5) * 50; yy += (rand() - 0.3) * 30; ctx.lineTo(x, yy); }
    ctx.stroke();
  }
  ctx.restore();

  drawDragon(ctx);
  drawCastle(ctx);
  drawCrest(ctx);
  drawRuneCircle(ctx, 282.5, 1046, 48);

  // Bumper pit glow + label
  glow(ctx, 195, 360, 120, 'rgba(255,110,30,0.22)');
  label(ctx, 'DRAGON FIRE', 195, 478, 15, '#ffcf7a', 0);

  // Lane & area labels
  label(ctx, 'CASTLE', 425, 270, 13, '#ffd9a0', 0);
  label(ctx, 'BUMPERS', 214, 622, 11, '#ffb070', 0);
  label(ctx, 'ORBIT', 46, 560, 12, '#bfe8ff', -Math.PI / 2);
  label(ctx, 'ORBIT', 519, 560, 12, '#bfe8ff', Math.PI / 2);

  // Inlane / outlane markings
  for (const [x, txt] of [[37, 'OUT'], [528, 'OUT'], [78, 'IN'], [487, 'IN']]) label(ctx, txt, x, 860, 10, 'rgba(255,230,190,0.6)', -Math.PI / 2);

  // Torch sconces on the walls
  for (const [x, yy] of [[26, 420], [26, 760], [539, 420], [539, 760], [120, 70], [480, 90]]) torch(ctx, x, yy);
}

export function drawOverlayArt(ctx, T, game) {
  // Ramp labels (drawn on the wireforms)
  label(ctx, 'DRAWBRIDGE', 128, 440, 13, '#ffe2a8', -Math.PI / 2 + 0.2, true);
  label(ctx, 'TREASURY', 436, 440, 13, '#ffe2a8', Math.PI / 2 - 0.08 + Math.PI, true);
}

/** Per-frame reactions: dragon breathes fire, castle gate blazes, battle crest bursts. */
export function drawDynamicArt(ctx, T, g, t) {
  const fx = g.rules?.fx || { dragon: -9, castle: -9, battle: -9 };
  const age = (k) => g.time - fx[k];
  // dragon eye: slow idle pulse, flares on bumper hits
  const d = Math.max(0, 1 - age('dragon') / 0.6);
  const pulse = 0.35 + 0.15 * Math.sin(t * 2.2);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 172, 193, 18 + 26 * d, `rgba(255,150,30,${pulse + 0.5 * d})`);
  if (d > 0) {
    // fire breath from the jaws toward the bumpers
    const fg = ctx.createRadialGradient(230, 240, 4, 250, 260, 90 * d + 20);
    fg.addColorStop(0, `rgba(255,230,140,${0.8 * d})`);
    fg.addColorStop(0.5, `rgba(255,110,20,${0.5 * d})`);
    fg.addColorStop(1, 'rgba(255,60,0,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.moveTo(182, 233); ctx.lineTo(300 + 40 * d, 230); ctx.lineTo(300 + 40 * d, 300); ctx.closePath(); ctx.fill();
  }
  // castle gate
  const c = Math.max(0, 1 - age('castle') / 1.4);
  if (c > 0 || g.rules?.treasureLit) {
    const k = Math.max(c, g.rules?.treasureLit ? 0.35 + 0.25 * Math.sin(t * 5) : 0);
    glow(ctx, 425, 212, 40 + 40 * k, `rgba(255,170,60,${0.6 * k})`);
  }
  // battle arena crest
  const b = Math.max(0, 1 - age('battle') / 1.2);
  if (b > 0) {
    glow(ctx, 282.5, 790, 60 + 60 * (1 - b), `rgba(255,120,40,${0.6 * b})`);
    ctx.strokeStyle = `rgba(255,220,150,${b})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(282.5, 790, 40 + 90 * (1 - b), 0, Math.PI * 2); ctx.stroke();
  }
  // torch flicker
  for (const [x, y] of [[26, 420], [26, 760], [539, 420], [539, 760], [120, 70], [480, 90]]) {
    glow(ctx, x, y - 4, 22 + 4 * Math.sin(t * 9 + x), `rgba(255,170,60,${0.18 + 0.08 * Math.sin(t * 13 + y)})`);
  }
  ctx.restore();
}

// ---------- helpers ----------
function glow(ctx, x, y, r, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function label(ctx, text, x, y, size, color, rot = 0, plate = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (plate) {
    const w = ctx.measureText(text).width + 16;
    ctx.fillStyle = 'rgba(30,20,12,0.85)';
    ctx.strokeStyle = '#a07a3a';
    ctx.lineWidth = 1.5;
    roundRect(ctx, -w / 2, -size * 0.85, w, size * 1.7, 4);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillText(text, 1, 1.5);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function torch(ctx, x, y) {
  glow(ctx, x, y, 46, 'rgba(255,150,50,0.35)');
  ctx.fillStyle = '#2a1d14';
  ctx.fillRect(x - 3, y, 6, 12);
  ctx.fillStyle = '#ffcc55';
  ctx.beginPath();
  ctx.moveTo(x, y - 12);
  ctx.quadraticCurveTo(x + 6, y - 2, x, y + 2);
  ctx.quadraticCurveTo(x - 6, y - 2, x, y - 12);
  ctx.fill();
}

function drawDragon(ctx) {
  ctx.save();
  ctx.translate(150, 205);
  glow(ctx, 0, 0, 120, 'rgba(255,90,20,0.18)');
  // horns
  ctx.fillStyle = '#4a4440';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-20 * s - 10, -30);
    ctx.quadraticCurveTo(-60 * s - 10, -80, -40 * s - 20, -110);
    ctx.quadraticCurveTo(-40 * s, -70, -5 * s, -40);
    ctx.closePath();
    ctx.fill();
  }
  // head
  const hg = ctx.createLinearGradient(-60, -50, 60, 60);
  hg.addColorStop(0, '#6d655e');
  hg.addColorStop(1, '#2b2724');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.moveTo(-55, -30);
  ctx.quadraticCurveTo(-10, -62, 40, -30);
  ctx.lineTo(95, 10);                 // snout top
  ctx.quadraticCurveTo(102, 22, 88, 28);
  ctx.lineTo(30, 30);
  ctx.lineTo(80, 52);                 // lower jaw
  ctx.quadraticCurveTo(60, 70, 20, 62);
  ctx.quadraticCurveTo(-40, 50, -60, 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  // mouth fire
  const fg = ctx.createLinearGradient(30, 30, 110, 45);
  fg.addColorStop(0, 'rgba(255,220,120,0.95)');
  fg.addColorStop(1, 'rgba(255,90,20,0)');
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(30, 31); ctx.lineTo(120, 30); ctx.lineTo(118, 50); ctx.lineTo(32, 46); ctx.closePath(); ctx.fill();
  // teeth
  ctx.fillStyle = '#efe6d2';
  for (let i = 0; i < 5; i++) {
    const tx = 38 + i * 11;
    ctx.beginPath(); ctx.moveTo(tx, 29); ctx.lineTo(tx + 4, 38); ctx.lineTo(tx + 8, 29); ctx.fill();
  }
  // brow ridges / scales
  ctx.strokeStyle = 'rgba(20,16,14,0.7)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-30, -18); ctx.quadraticCurveTo(10, -36, 40, -16); ctx.stroke();
  // eye
  glow(ctx, 22, -12, 22, 'rgba(255,170,30,0.9)');
  ctx.fillStyle = '#ffdc6a';
  ctx.beginPath(); ctx.ellipse(22, -12, 10, 6, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1a0a00';
  ctx.beginPath(); ctx.ellipse(22, -12, 2.4, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  // nostril smoke
  ctx.fillStyle = '#1b1715';
  ctx.beginPath(); ctx.arc(84, 12, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawCastle(ctx) {
  ctx.save();
  glow(ctx, 425, 200, 90, 'rgba(255,170,60,0.25)');
  const stone = (x, y, w, h) => {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, '#5d5550'); g.addColorStop(0.5, '#7a706a'); g.addColorStop(1, '#3f3935');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    for (let yy = y + 10; yy < y + h; yy += 10) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
  };
  const crenel = (x, y, w) => { ctx.fillStyle = '#6a615b'; for (let cx = x; cx < x + w - 4; cx += 10) ctx.fillRect(cx, y - 7, 6, 7); };
  const roof = (x, y, w) => {
    ctx.fillStyle = '#3c2a22';
    ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + w / 2, y - w * 1.1); ctx.lineTo(x + w + 4, y); ctx.closePath(); ctx.fill();
  };
  // keep
  stone(392, 150, 66, 90); crenel(392, 150, 66);
  // towers
  stone(368, 120, 26, 120); roof(368, 120, 26);
  stone(456, 128, 26, 112); roof(456, 128, 26);
  // windows
  ctx.fillStyle = '#ffcf6a';
  for (const [x, y] of [[378, 150], [466, 158], [410, 170], [434, 170]]) ctx.fillRect(x, y, 5, 9);
  // gate arch (the saucer sits here)
  ctx.fillStyle = '#ffb547';
  ctx.beginPath(); ctx.moveTo(405, 240); ctx.lineTo(405, 205); ctx.arc(425, 205, 20, Math.PI, 0); ctx.lineTo(445, 240); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2b1a10'; ctx.lineWidth = 2;
  for (let x = 410; x <= 440; x += 7.5) { ctx.beginPath(); ctx.moveTo(x, 190); ctx.lineTo(x, 240); ctx.stroke(); }
  ctx.restore();
}

function drawCrest(ctx) {
  ctx.save();
  ctx.translate(282.5, 790);
  glow(ctx, 0, 0, 110, 'rgba(255,120,40,0.2)');
  // crossed swords
  ctx.strokeStyle = '#c8ccd2'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-55 * s, 55); ctx.lineTo(48 * s, -60); ctx.stroke(); }
  ctx.strokeStyle = '#c9a040'; ctx.lineWidth = 6;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-50 * s - 9, 38); ctx.lineTo(-50 * s + 13, 52); ctx.stroke(); }
  // shield
  const sg = ctx.createLinearGradient(0, -48, 0, 52);
  sg.addColorStop(0, '#8e1c16'); sg.addColorStop(1, '#3e0a08');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.moveTo(-36, -44); ctx.lineTo(36, -44); ctx.lineTo(36, 0);
  ctx.quadraticCurveTo(30, 34, 0, 52); ctx.quadraticCurveTo(-30, 34, -36, 0); ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 4; ctx.stroke();
  ctx.font = `900 20px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f6d58a';
  ctx.fillText('D&C', 0, -2);
  ctx.restore();
}

function drawRuneCircle(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = '#4aa8ff'; ctx.shadowBlur = 14;
  ctx.strokeStyle = 'rgba(110,190,255,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(r * 0.76, -3); ctx.lineTo(r * 0.94, 0); ctx.lineTo(r * 0.76, 3); ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; const px = Math.cos(a) * r * 0.65, py = Math.sin(a) * r * 0.65; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.closePath(); ctx.stroke();
  ctx.restore();
}
