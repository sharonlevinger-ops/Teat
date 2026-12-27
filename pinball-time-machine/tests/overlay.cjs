// draws the physics shapes over the art: node tests/overlay.cjs <out.png>
const { open } = require('./lib.cjs');
(async () => { const { b, p } = await open(); const d = await p.evaluate(() => { const { game: g } = window.__pinball, c = document.createElement('canvas'); c.width = 1080; c.height = 1830; const x = c.getContext('2d'); x.scale(1.5, 1.5);
  g.table.art.drawStatic(x, g); x.lineWidth = 2;
  for (const s of g.world.segments) { x.strokeStyle = s.kind === 'target' ? '#f0f' : s.kind === 'sling' ? '#ff0' : '#0f0'; x.beginPath(); x.moveTo(s.ax, s.ay); x.lineTo(s.bx, s.by); x.stroke(); }
  x.strokeStyle = '#f33'; for (const s of g.world.circles) { x.beginPath(); x.arc(s.x, s.y, s.r, 0, 7); x.stroke(); }
  const col = ['#0ff', '#f80', '#fff', '#8f8', '#f8f', '#88f', '#ff8']; g.builder.ramps.forEach((r, i) => { x.strokeStyle = col[i % 7]; x.beginPath(); r.path.pts.forEach(q => x.lineTo(q[0], q[1])); x.stroke(); x.beginPath(); x.lineWidth = 5; x.moveTo(r.sensor.ax, r.sensor.ay); x.lineTo(r.sensor.bx, r.sensor.by); x.stroke(); x.lineWidth = 2; });
  x.strokeStyle = '#ff0'; for (const r of [...g.builder.kinds.rollover]) { x.beginPath(); x.arc(r.x, r.y, r.r, 0, 7); x.stroke(); }
  g.table.art.drawFlippers(x, g); return c.toDataURL('image/png'); });
  require('fs').writeFileSync(process.argv[2], Buffer.from(d.split(',')[1], 'base64')); await b.close(); })();
