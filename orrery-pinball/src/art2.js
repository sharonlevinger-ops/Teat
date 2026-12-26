// Richer painted surfaces: noise, nebulae, the turning dial and the illuminated backglass.
function noise2(seed) {
  const R = seeded(seed), P = new Float32Array(65536); for (let i = 0; i < 65536; i++) P[i] = R(); const at = (x, y) => P[((y & 255) << 8) | (x & 255)];
  const n = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
  return (x, y, o = 5) => { let s = 0, a = .5, t = 0; for (let k = 0; k < o; k++) { s += n(x, y) * a; t += a; a *= .5; x = x * 2 + 17; y = y * 2 + 31; } return s / t; };
}
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), clamp1 = v => v < 0 ? 0 : v > 1 ? 1 : v;
// f(x, y) -> [r, g, b] in 0..255 for a small image that is then scaled up smoothly
function pixels(w, h, f) { const [c, g] = canvas(w, h), d = g.createImageData(w, h); for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = f(x, y); d.data[i++] = q[0]; d.data[i++] = q[1]; d.data[i++] = q[2]; d.data[i++] = 255; } g.putImageData(d, 0, 0); return c; }
function nebula(w, h, seed, sx, sy, glow) {
  const A = noise2(seed), B = noise2(seed + 9);
  return pixels(w, h, (x, y) => {
    const u = x / w * sx, v = y / h * sy, q = A(u * 2.2, v * 2.2), r = B(u * 2.2 + q * 3.2, v * 2.2 - q * 2.4, 6), s = A(u * 5 + r * 2, v * 5 + r * 3, 5);
    let c = mixc([4, 26, 40], [12, 92, 104], clamp1(r * 1.9 - .5)); c = mixc(c, [128, 36, 92], clamp1((q - .5) * 3.6) * clamp1(r * 1.5 - .3)); c = mixc(c, [246, 120, 62], clamp1((s * r - .29) * 5) * .75); c = mixc(c, [128, 226, 220], clamp1((s - .66) * 4) * .55);
    const g = glow(x / w, y / h); c = mixc(c, [255, 176, 88], g * .6); const dust = clamp1((.4 - s) * 4) * .55; return mixc(c, [2, 12, 20], dust);
  });
}
function starfield(g, w, h, n, R, max = 9) { for (let i = 0; i < n; i++) { const x = R() * w, y = R() * h, r = Math.min(max, R() ** 5 * 2 + .35); g.fillStyle = `rgba(${R() > .7 ? '190,230,255' : '255,240,210'},${.35 + R() * .65})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); if (r > 1.5) { const q = g.createRadialGradient(x, y, 0, x, y, r * 6); q.addColorStop(0, 'rgba(255,240,215,.5)'); q.addColorStop(1, 'rgba(255,240,215,0)'); g.fillStyle = q; g.fillRect(x - 14, y - 14, 28, 28); g.strokeStyle = 'rgba(255,246,225,.7)'; g.lineWidth = .5; g.beginPath(); g.moveTo(x - r * 5, y); g.lineTo(x + r * 5, y); g.moveTo(x, y - r * 5); g.lineTo(x, y + r * 5); g.stroke(); } } }
function sunRays(g, r0, R1, n, a = 1) {
  for (let i = 0; i < n; i++) { g.save(); g.rotate(i * Math.PI * 2 / n); const L = i % 2 ? R1 * .84 : R1, w = r0 * Math.PI / n * .92, s = g.createLinearGradient(0, -r0, 0, -L); s.addColorStop(0, i % 2 ? `rgba(255,112,50,${a})` : `rgba(255,218,130,${a})`); s.addColorStop(1, i % 2 ? 'rgba(180,30,40,0)' : 'rgba(255,190,90,0)'); g.fillStyle = s; g.beginPath(); g.moveTo(-w, -r0); if (i % 2) { g.bezierCurveTo(-w * 1.9, -r0 - (L - r0) * .3, w, -r0 - (L - r0) * .55, 0, -L); g.bezierCurveTo(w * 2.2, -r0 - (L - r0) * .5, 0, -r0 - (L - r0) * .3, w, -r0); } else { g.lineTo(0, -L); g.lineTo(w, -r0); } g.closePath(); g.fill(); g.strokeStyle = `rgba(80,20,10,${a * .45})`; g.lineWidth = .7; g.beginPath(); g.moveTo(0, -r0); g.lineTo(0, -r0 - (L - r0) * .55); g.stroke(); g.restore(); }
}
function paintDial() {
  const [c, g] = canvas(1024, 1024), S = 1024 / 240; g.translate(512, 512); g.scale(S, S); const TAU = Math.PI * 2, ring = (r1, r0, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r1, 0, TAU); g.arc(0, 0, r0, 0, TAU, true); g.fill(); }, circ = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.stroke(); };
  let q = g.createRadialGradient(0, 0, 5, 0, 0, 120); q.addColorStop(0, '#2a5c86'); q.addColorStop(.45, '#152a5c'); q.addColorStop(.75, '#0a1235'); q.addColorStop(1, '#0a1235'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 120, 0, TAU); g.fill();
  // spiral galaxy on the turning face
  const R = seeded(12); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 2600; i++) { const t = R() ** .7, arm = i % 3, a = arm * TAU / 3 + t * 5.2 + (R() - .5) * (.7 - t * .25), r = 6 + t * 80 + (R() - .5) * 8; g.fillStyle = ['rgba(120,210,255,', 'rgba(255,170,110,', 'rgba(230,140,220,'][i % 7 % 3] + (.12 + R() * .4) * (1.1 - t) + ')'; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, .4 + R() ** 3 * 2.4, 0, 7); g.fill(); }
  q = g.createRadialGradient(0, 0, 0, 0, 0, 34); q.addColorStop(0, 'rgba(255,220,170,.95)'); q.addColorStop(1, 'rgba(255,150,90,0)'); g.fillStyle = q; g.fillRect(-40, -40, 80, 80); g.globalCompositeOperation = 'source-over';
  q = g.createLinearGradient(-100, -100, 100, 100); q.addColorStop(0, '#fff3d6'); q.addColorStop(.5, '#e0c08a'); q.addColorStop(1, '#fbeac4'); ring(117, 92, q); circ(118, 3.4, '#a8752c'); circ(118.8, 1, '#ffe2a0'); circ(91.5, 2.6, '#a8752c'); circ(110, .7, '#4a3214');
  g.strokeStyle = '#3a260e'; for (let i = 0; i < 120; i++) { const a = i * TAU / 120, k = i % 10 ? 113 : 110.5; g.lineWidth = i % 10 ? .5 : 1.4; g.beginPath(); g.moveTo(Math.cos(a) * k, Math.sin(a) * k); g.lineTo(Math.cos(a) * 117, Math.sin(a) * 117); g.stroke(); }
  g.fillStyle = '#2a1808'; g.font = `15px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; 'XII I II III IV V VI VII VIII IX X XI'.split(' ').forEach((t, i) => { g.save(); g.rotate(i * TAU / 12); g.translate(0, -100.5); g.fillText(t, 0, 0); g.rotate(TAU / 24); g.restore(); g.save(); g.rotate((i + .5) * TAU / 12); g.fillStyle = i % 2 ? '#c2391f' : '#1b5a6a'; g.beginPath(); g.moveTo(0, -106); g.lineTo(3, -101); g.lineTo(0, -96); g.lineTo(-3, -101); g.fill(); g.fillStyle = '#2a1808'; g.restore(); });
  return c;
}
function hills(g, w, y, amp, f, col, seed) { const N = noise2(seed); g.fillStyle = col; g.beginPath(); g.moveTo(0, 2000); for (let x = 0; x <= w; x += 3) g.lineTo(x, y - amp * N(x * f, 3, 5)); g.lineTo(w, 2000); g.fill(); }
function townRow(g, x0, x1, base, s, seed, body, edge) {
  const R = seeded(seed); for (let x = x0; x < x1;) { const w = (13 + R() * 17) * s, h = (24 + R() * 54) * s, k = R(); g.fillStyle = body; g.fillRect(x, base - h, w, h + 90); g.fillStyle = edge; g.fillRect(x, base - h, 1.4 * s, h + 20); g.fillStyle = body;
    if (k < .5) { g.beginPath(); g.moveTo(x - 2 * s, base - h); g.lineTo(x + w / 2, base - h - (14 + R() * 24) * s); g.lineTo(x + w + 2 * s, base - h); g.fill(); g.strokeStyle = edge; g.lineWidth = 1.2 * s; g.beginPath(); g.moveTo(x - 2 * s, base - h); g.lineTo(x + w / 2, base - h - 22 * s); g.stroke(); } else if (k < .72) { g.beginPath(); g.arc(x + w / 2, base - h, w / 2, Math.PI, 0); g.fill(); g.fillRect(x + w / 2 - .8, base - h - w / 2 - 9 * s, 1.6, 10 * s); }
    for (let yy = base - h + 6 * s; yy < base + 14; yy += 8 * s) for (let xx = x + 3 * s; xx < x + w - 4 * s; xx += 6 * s) if (R() > .45) { g.fillStyle = R() > .5 ? '#ffd98a' : '#ff9d4d'; g.globalAlpha = .55 + R() * .45; g.fillRect(xx, yy, 2.2 * s, 3.6 * s); g.globalAlpha = 1; } x += w + (R() > .8 ? 3 * s : -1); }
}
function paintBackglass() {
  const W = 656, H = 560, k = 2, [c, g] = canvas(W * k, H * k), R = seeded(404); g.scale(k, k); g.imageSmoothingQuality = 'high';
  g.drawImage(nebula(328, 280, 21, 2.6, 2.2, (x, y) => clamp1(1 - Math.hypot(x - .5, (y - .6) * .9) * 2.6)), 0, 0, W, H); starfield(g, W, H * .8, 620, R);
  g.save(); g.translate(328, 336); g.globalCompositeOperation = 'lighter'; let q = g.createRadialGradient(0, 0, 40, 0, 0, 250); q.addColorStop(0, 'rgba(255,170,80,.75)'); q.addColorStop(1, 'rgba(255,90,40,0)'); g.fillStyle = q; g.fillRect(-328, -336, 656, 560); g.globalCompositeOperation = 'source-over'; sunRays(g, 62, 205, 36, .95);
  g.strokeStyle = '#ffdc8c'; for (const [r, w] of [[118, 1.2], [160, .9], [214, 1.1], [221, .5]]) { g.lineWidth = w; g.globalAlpha = .75; g.beginPath(); g.ellipse(0, 0, r, r * .94, 0, 0, 7); g.stroke(); } g.globalAlpha = 1;
  // engraved sun face
  q = g.createRadialGradient(-18, -22, 6, 0, 0, 66); q.addColorStop(0, '#fff3b8'); q.addColorStop(.6, '#ffc246'); q.addColorStop(1, '#ea6a1c'); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 63, 0, 7); g.fill(); g.strokeStyle = '#8a2f0c'; g.lineWidth = 2.4; g.stroke(); g.lineCap = 'round';
  for (const s of [-1, 1]) { g.lineWidth = 2; g.beginPath(); g.moveTo(s * 8, -17); g.quadraticCurveTo(s * 20, -27, s * 35, -16); g.stroke(); g.fillStyle = '#fff6dc'; g.beginPath(); g.moveTo(s * 10, -7); g.quadraticCurveTo(s * 21, -17, s * 32, -6); g.quadraticCurveTo(s * 21, 1, s * 10, -7); g.fill(); g.lineWidth = 1.5; g.stroke(); g.fillStyle = '#5a1c08'; g.beginPath(); g.arc(s * 21, -7, 4.4, 0, 7); g.fill(); g.fillStyle = 'rgba(232,84,40,.35)'; g.beginPath(); g.arc(s * 31, 14, 11, 0, 7); g.fill(); g.lineWidth = 1; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(s * 14, 4, 34 + i * 4, s > 0 ? -.2 : Math.PI - .5, s > 0 ? .5 : Math.PI + .2); g.stroke(); } }
  g.lineWidth = 2; g.beginPath(); g.moveTo(-3, -12); g.quadraticCurveTo(-6, 6, -8, 11); g.quadraticCurveTo(0, 18, 8, 11); g.stroke(); g.beginPath(); g.moveTo(-17, 26); g.quadraticCurveTo(0, 37, 17, 26); g.quadraticCurveTo(0, 30, -17, 26); g.fillStyle = '#c23a1c'; g.fill(); g.stroke(); g.restore();
  // planets hanging in the sky
  const ball = (x, y, r, a, b) => { const p = g.createRadialGradient(x - r * .3, y - r * .4, 1, x, y, r); p.addColorStop(0, a); p.addColorStop(1, b); g.fillStyle = p; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }; ball(88, 332, 30, '#ffe9b4', '#7a4a1c'); g.save(); g.translate(88, 332); g.scale(.88, .88); g.rotate(-.35); g.strokeStyle = 'rgba(255,226,160,.9)'; g.lineWidth = 6; g.beginPath(); g.ellipse(0, 0, 60, 14, 0, -.35, Math.PI + .35); g.stroke(); g.strokeStyle = 'rgba(160,100,50,.8)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(0, 0, 51, 11, 0, -.35, Math.PI + .35); g.stroke(); g.restore(); ball(612, 372, 13, '#8fe6ff', '#0d3a72'); ball(520, 300, 11, '#ffab7a', '#7a1f10'); ball(166, 290, 8, '#ffe9c0', '#8a6a3a');
  hills(g, W, 505, 120, .011, '#14304a', 5); hills(g, W, 526, 96, .017, '#0c2136', 6); townRow(g, -8, 230, 512, 1, 88, '#0a1a2b', '#c9803f'); townRow(g, 430, 664, 510, 1, 91, '#0a1a2b', '#c9803f'); townRow(g, 60, 600, 548, .8, 95, '#050f1a', '#7a4a2a');
  // observatory on the ridge
  g.save(); g.translate(566, 470); g.fillStyle = '#081625'; g.fillRect(-44, -30, 88, 100); g.beginPath(); g.arc(0, -30, 48, Math.PI, 0); g.fill(); g.strokeStyle = '#ffb765'; g.lineWidth = 1.8; g.beginPath(); g.arc(0, -30, 48, Math.PI, 0); g.stroke(); g.fillStyle = '#ffd98a'; g.beginPath(); g.moveTo(-15, -76); g.lineTo(-32, -66); g.lineTo(-12, -33); g.lineTo(3, -33); g.fill(); g.save(); g.translate(-12, -56); g.rotate(-.75); g.fillStyle = '#d9a04c'; g.fillRect(-7, -48, 14, 60); g.fillRect(-9, -54, 18, 9); g.restore(); for (let i = 0; i < 5; i++) { g.fillStyle = '#ffcf7a'; g.fillRect(-35 + i * 15, -16, 7, 14); } g.restore();
  return c;
}
function paintPlayfield2() {
  const k = 2.6, base = paintPlayfield(true), [c, g] = canvas(base.width, base.height), R = seeded(808); g.scale(k, k); g.imageSmoothingQuality = 'high';
  g.drawImage(nebula(306, 580, 63, 2.2, 4.2, (x, y) => clamp1(1 - Math.hypot((x - .457) * .53, y - .284) * 4.6)), 0, 0, 612, 1160); g.fillStyle = 'rgba(3,12,26,.3)'; g.fillRect(0, 0, 612, 1160); starfield(g, 612, 1160, 700, R, 1.15);
  g.save(); g.translate(280, 330); g.globalCompositeOperation = 'lighter'; const q = g.createRadialGradient(0, 0, 60, 0, 0, 330); q.addColorStop(0, 'rgba(255,170,80,.55)'); q.addColorStop(1, 'rgba(255,80,40,0)'); g.fillStyle = q; g.fillRect(-330, -330, 660, 660); g.globalCompositeOperation = 'source-over'; sunRays(g, 112, 300, 40, .92); const n = g.createRadialGradient(0, 0, 20, 0, 0, 113); n.addColorStop(0, '#5a2412'); n.addColorStop(.5, '#14224a'); n.addColorStop(1, '#070d24'); g.fillStyle = n; g.beginPath(); g.arc(0, 0, 113, 0, 7); g.fill(); g.restore();
  g.drawImage(base, 0, 0, 612, 1160); return c;
}
function planetTexture(kind) {
  const N = noise2(kind.length * 77 + 3), w = 256, h = 128;
  const out = pixels(w, h, (x, y) => { const a = x / w * Math.PI * 2, la = (y / h - .5) * Math.PI, cx = Math.cos(a) * Math.cos(la) * 2 + 9, cz = Math.sin(a) * Math.cos(la) * 2 + 9, sy = Math.sin(la) * 2, n = N(cx + sy * .7, cz + sy * 1.3, 6), m = N(cx * 2.6 + 4, cz * 2.6 + sy * 3, 5);
    if (kind === 'earth') { let c = n > .52 ? mixc([44, 122, 62], [196, 170, 104], clamp1((n - .52) * 7)) : mixc([8, 44, 110], [38, 140, 190], clamp1(n * 2 - .2)); return mixc(c, [255, 255, 255], Math.max(clamp1((m - .56) * 6) * .9, clamp1((Math.abs(la) - 1.15) * 5))); }
    if (kind === 'mars') return mixc(mixc([120, 34, 16], [232, 108, 56], clamp1(n * 2.4 - .7)), [255, 220, 190], clamp1((m - .64) * 6) * .5 + clamp1((Math.abs(la) - 1.25) * 6));
    if (kind === 'saturn') { const b = N(3, la * 9 + n * .7, 4); return mixc(mixc([164, 112, 58], [250, 222, 160], clamp1(b * 2.4 - .7)), [255, 246, 220], clamp1((m - .6) * 3) * .4); }
    const cr = clamp1((m - .5) * 5); return mixc(mixc([92, 94, 100], [226, 224, 214], clamp1(n * 2.6 - .75)), [120, 120, 124], cr * .5); });
  if (kind === 'moon') { const g = out.getContext('2d'), R = seeded(9); for (let i = 0; i < 46; i++) { const x = R() * w, y = 14 + R() * 100, r = 1.5 + R() ** 2 * 9; g.fillStyle = 'rgba(70,72,82,.45)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = 'rgba(255,252,240,.55)'; g.lineWidth = .9; g.beginPath(); g.arc(x, y, r, .4, 3.4); g.stroke(); } } return out;
}
