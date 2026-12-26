// Code-drawn textures: the enamel star chart, planets, wood, labels.
const INK = { teal: '#0d3d45', deep: '#062227', brass: '#d9ab55', ivory: '#f3e6c9', red: '#e2452b' };
const LATIN = '"Marcellus SC", "Marcellus", Georgia, serif';
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function seeded(s) { return () => (s = (s * 16807) % 2147483647) / 2147483647; }

// Lamp layout is shared by the painted rims and the instanced inserts.
const PLANET_LAMPS = MISSIONS.map((m, i) => { const a = -Math.PI / 2 + i * Math.PI * 2 / 5; return { id: 'p' + i, x: 280 + 62 * Math.cos(a), y: 715 + 62 * Math.sin(a), r: 14, c: m.color }; });
const LAMPS = [
  ...PLANET_LAMPS,
  { id: 'core', x: 280, y: 715, r: 19, c: 0xfff0b8 },
  ...[0, 1, 2, 3].map(i => ({ id: 'luna' + i, x: 66, y: 627 + i * 30, r: 10, c: 0xbfe6ff })),
  ...[0, 1, 2].map(i => ({ id: 'moon' + i, x: 246 + i * 34, y: 560 - (i === 1 ? 5 : 0), r: 10, c: 0xdff2ff })),
  ...[220, 280, 340].map((x, i) => ({ id: 'lane' + i, x, y: 182, r: 10, c: 0xffc861 })),
  ...[2, 3, 4, 5].map((n, i) => ({ id: 'x' + n, x: 226 + i * 36, y: 868, r: 10, c: 0xffb347 })),
  { id: 'kick', x: 40, y: 856, r: 10, c: 0x7dffb0 }, { id: 'save', x: 280, y: 960, r: 13, c: 0xff6a4a },
  { id: 'obs', x: 478, y: 706, r: 13, c: 0xffd277 },
  { id: 'st0', x: 84, y: 540, r: 7, c: 0x7dffb0 }, { id: 'st1', x: 476, y: 540, r: 7, c: 0x7dffb0 },
  { id: 'a_orbitL', arrow: 1, x: 48, y: 575, rot: 0.05, c: 0x86e0ff }, { id: 'a_rampL', arrow: 1, x: 140, y: 562, rot: -.12, c: 0x86e0ff },
  { id: 'a_sun', arrow: 1, x: 280, y: 612, rot: 0, c: 0xffc861 }, { id: 'a_rampR', arrow: 1, x: 420, y: 562, rot: .12, c: 0x86e0ff },
  { id: 'a_orbitR', arrow: 1, x: 508, y: 552, rot: -.05, c: 0x86e0ff }, { id: 'a_scoop', arrow: 1, x: 470, y: 672, rot: .95, c: 0xffd277 },
];
function arrowPath(g, s) { g.beginPath(); g.moveTo(0, -20 * s); g.lineTo(12 * s, 2 * s); g.lineTo(5.5 * s, 2 * s); g.lineTo(5.5 * s, 18 * s); g.lineTo(-5.5 * s, 18 * s); g.lineTo(-5.5 * s, 2 * s); g.lineTo(-12 * s, 2 * s); g.closePath(); }

function paintPlayfield(overlay) {
  const k = 2.6, [c, g] = canvas(612 * k | 0, 1160 * k | 0), R = seeded(77); g.scale(k, k);
  const circ = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); };
  const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  let q;
  g.save(); g.translate(280, 330);
  for (const [r, w, a] of [[110, 2.4, 1], [103, .8, .8], [70, 1, .55], [48, 1, .5]]) { g.strokeStyle = `rgba(240,205,130,${a})`; g.lineWidth = w; circ(0, 0, r); g.stroke(); }
  g.strokeStyle = 'rgba(243,230,201,.85)'; for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, r = i % 6 ? 106 : 100; g.lineWidth = i % 6 ? .6 : 1.4; line(Math.cos(a) * r, Math.sin(a) * r, Math.cos(a) * 110, Math.sin(a) * 110); }
  g.restore();
  // large faint orbits crossing the whole chart
  g.strokeStyle = 'rgba(217,171,85,.34)'; g.lineWidth = 1; for (const r of [300, 330, 336, 410, 470, 476]) { circ(280, 330, r); g.stroke(); }
  const star = (x, y, r, n = 4, col = INK.ivory) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, d = i % 2 ? r * .26 : r; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill(); };
  // constellations
  const con = (pts, links) => { g.strokeStyle = 'rgba(243,230,201,.5)'; g.lineWidth = .9; for (const [a, b] of links) line(...pts[a], ...pts[b]); pts.forEach((p, i) => star(p[0], p[1], i % 3 ? 4.5 : 7)); };
  con([[128, 650], [158, 622], [190, 640], [214, 612], [178, 690], [140, 712]], [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 0]]);
  con([[352, 618], [384, 600], [412, 628], [440, 612], [402, 676], [434, 742], [462, 770]], [[0, 1], [1, 2], [2, 3], [2, 4], [4, 5], [5, 6]]);
  con([[120, 770], [152, 792], [178, 770], [196, 806]], [[0, 1], [1, 2], [2, 3]]);
  con([[366, 808], [388, 780], [414, 800], [404, 838]], [[0, 1], [1, 2], [2, 3], [3, 0]]);
  // comet
  g.save(); g.translate(388, 560); g.rotate(-.55); q = g.createLinearGradient(0, 0, -150, 0); q.addColorStop(0, 'rgba(243,230,201,.95)'); q.addColorStop(1, 'rgba(243,230,201,0)'); g.fillStyle = q;
  for (const o of [-5, 0, 5]) { g.beginPath(); g.moveTo(0, o * .6 - 2.4); g.quadraticCurveTo(-60, o * 2.2 - 3, -140 + Math.abs(o) * 6, o * 3.4); g.quadraticCurveTo(-60, o * 2.2 + 2, 0, o * .6 + 2.4); g.fill(); } g.restore();
  star(389, 559, 14, 8, INK.ivory); star(389, 559, 7, 8, INK.red);
  // moon phases around the turning dial
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + Math.PI / 12, x = 280 + 137 * Math.cos(a), y = 715 + 137 * Math.sin(a), p = i / 12; if (Math.abs(Math.sin(a) + .99) < .06) continue; g.fillStyle = '#0a1226'; circ(x, y, 7); g.fill(); g.fillStyle = INK.ivory; g.beginPath(); g.arc(x, y, 6.2, -Math.PI / 2, Math.PI / 2, p > .5); g.ellipse(x, y, Math.abs(Math.cos(p * Math.PI * 2)) * 6.2, 6.2, 0, Math.PI / 2, -Math.PI / 2, p < .25 || p > .5 && p < .75 ? !(p > .5) : p > .5); g.fill(); g.strokeStyle = INK.brass; g.lineWidth = 1; circ(x, y, 7); g.stroke(); }
  g.strokeStyle = 'rgba(240,200,120,.8)'; g.lineWidth = 1.4; circ(280, 715, 125); g.stroke(); g.lineWidth = .7; circ(280, 715, 149); g.stroke();
  // moon face beside the LUNA bank
  g.save(); g.translate(112, 604); g.fillStyle = INK.ivory; g.beginPath(); g.arc(0, 0, 20, .9, 5.4); g.arc(9, -2, 16, 5.1, 1.2, true); g.fill(); g.restore();
  // scalloped cloud bank around the flippers
  const cloud = (y, n, r, col, edge) => { for (let i = -1; i <= n; i++) { const x = i * 612 / n + (y % 2 ? 0 : 306 / n); g.fillStyle = col; circ(x, y, r); g.fill(); g.strokeStyle = edge; g.lineWidth = 1.6; circ(x, y, r - 1); g.stroke(); g.lineWidth = .8; circ(x, y, r * .72); g.stroke(); circ(x, y, r * .45); g.stroke(); } };
  cloud(1048, 8, 50, '#9a3d57', 'rgba(255,214,140,.6)'); cloud(1072, 9, 46, '#1c5f86', 'rgba(255,214,140,.65)'); cloud(1101, 8, 50, '#5a2a66', 'rgba(243,230,201,.4)'); cloud(1136, 9, 50, '#10233f', 'rgba(217,171,85,.5)');
  // lane guides and borders
  g.strokeStyle = 'rgba(217,171,85,.7)'; g.lineWidth = 1.2; for (const x of [34, 54, 502, 530]) line(x, 330, x, 505); g.setLineDash([2, 5]); for (const x of [38, 84, 476, 522]) line(x, 810, x, 910); g.setLineDash([]);
  // lamp rims
  for (const l of LAMPS) { g.save(); g.translate(l.x, l.y); g.rotate(l.rot || 0); if (l.arrow) { arrowPath(g, 1.22); g.fillStyle = INK.brass; g.fill(); arrowPath(g, 1.08); g.fillStyle = '#0a2024'; g.fill(); } else if (Math.hypot(l.x - 280, l.y - 715) > 90) { circ(0, 0, l.r + 3.2); g.fillStyle = INK.brass; g.fill(); circ(0, 0, l.r + 1.4); g.fillStyle = '#0a2024'; g.fill(); } g.restore(); }
  // lettering
  const txt = (t, x, y, s, col = INK.ivory, rot = 0) => { g.save(); g.translate(x, y); g.rotate(rot); g.font = `${s}px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, 0, 0); g.restore(); };
  [...'LUNA'].forEach((t, i) => txt(t, 87, 628 + i * 30, 17)); txt('Eclipse', 280, 585, 13, INK.ivory); [2, 3, 4, 5].forEach((n, i) => txt(n + '×', 226 + i * 36, 888, 12, INK.brass));
  txt('Observatory', 452, 728, 12); txt('Comet', 44, 470, 13, INK.ivory, -Math.PI / 2); txt('Saturn', 524, 470, 13, INK.ivory, Math.PI / 2); txt('Save', 280, 983, 11, INK.brass); txt('Return', 40, 836, 10, INK.brass);
  ['Hermes', 'Venus', 'Mars', 'Zeus', 'Saturn'].forEach((t, i) => 0);
  return c;
}
function paintPlanet(kind) {
  const [c, g] = canvas(256, 128), R = seeded(kind.length * 991 + 7);
  const pal = { earth: ['#1f6fa8', '#5fae6a', '#f4f4ea'], mars: ['#c8492a', '#7d2417', '#f0b58a'], saturn: ['#e4c27c', '#b98a45', '#f7e7bd'], moon: ['#cfd2cf', '#8f9594', '#eceeea'], sun: ['#ffb52e', '#ff7a18', '#fff0a8'] }[kind];
  g.fillStyle = pal[0]; g.fillRect(0, 0, 256, 128);
  if (kind === 'saturn') for (let y = 0; y < 128; y += 4) { g.fillStyle = pal[1 + (R() * 2 | 0)]; g.globalAlpha = .15 + R() * .5; g.fillRect(0, y, 256, 2 + R() * 5); }
  else for (let i = 0; i < (kind === 'sun' ? 420 : 90); i++) { g.globalAlpha = .25 + R() * .5; g.fillStyle = pal[1 + (R() > .7)]; g.beginPath(); g.ellipse(R() * 256, 12 + R() * 104, 3 + R() * (kind === 'moon' ? 9 : 16), 2 + R() * 7, R() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 1; if (kind === 'earth' || kind === 'mars') { g.fillStyle = '#f7f7f0'; g.fillRect(0, 0, 256, 9); g.fillRect(0, 119, 256, 9); } return c;
}
function paintGlow() { const [c, g] = canvas(128, 128), q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.18, 'rgba(255,255,255,.55)'); q.addColorStop(.5, 'rgba(255,255,255,.13)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return c; }
function paintCorona() {
  const [c, g] = canvas(512, 512), R = seeded(31); g.translate(256, 256); g.globalCompositeOperation = 'lighter';
  let q = g.createRadialGradient(0, 0, 50, 0, 0, 250); q.addColorStop(0, 'rgba(255,235,215,.95)'); q.addColorStop(.18, 'rgba(255,170,130,.4)'); q.addColorStop(1, 'rgba(120,20,20,0)'); g.fillStyle = q; g.fillRect(-256, -256, 512, 512);
  for (let i = 0; i < 90; i++) { g.save(); g.rotate(R() * 7); const l = 110 + R() * 140, w = 3 + R() * 9; q = g.createLinearGradient(0, 40, 0, l); q.addColorStop(0, 'rgba(255,225,205,.4)'); q.addColorStop(1, 'rgba(255,120,90,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(-w, 40); g.lineTo(0, l); g.lineTo(w, 40); g.fill(); g.restore(); } return c;
}
function paintWood() {
  const [c, g] = canvas(256, 512), R = seeded(5); g.fillStyle = '#4a2416'; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 170; i++) { g.strokeStyle = R() > .5 ? `rgba(25,8,4,${R() * .4})` : `rgba(160,84,44,${R() * .28})`; g.lineWidth = .6 + R() * 2.4; const x = R() * 256; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + R() * 26 - 13, 170, x + R() * 26 - 13, 340, x + R() * 10 - 5, 512); g.stroke(); } return c;
}
function paintPlate(text, w, h, size) {
  const [c, g] = canvas(w, h), q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#0f4a53'); q.addColorStop(1, '#07272d'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  g.strokeStyle = INK.brass; g.lineWidth = h * .035; g.strokeRect(h * .08, h * .08, w - h * .16, h - h * .16); g.lineWidth = h * .012; g.strokeRect(h * .15, h * .15, w - h * .3, h - h * .3);
  g.fillStyle = INK.ivory; g.font = `${size}px ${LATIN}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + size * .05); return c;
}
