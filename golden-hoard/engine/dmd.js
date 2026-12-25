// Dot-matrix / LED score display. Text is rasterised into a tiny buffer, scaled
// up with nearest-neighbour and masked by a pre-rendered dot pattern, so one
// update is a handful of drawImage calls (no per-dot paths, no shadowBlur).
export class DotMatrix {
  constructor(canvas, { cols = 150, rows = 30, color = '#5ff6e8' } = {}) {
    this.canvas = canvas; this.cols = cols; this.rows = rows; this.color = color;
    this.buf = document.createElement('canvas'); this.buf.width = cols; this.buf.height = rows;
    this.bctx = this.buf.getContext('2d'); this.bctx.direction = 'ltr';
    this.dots = document.createElement('canvas');
    this.key = '';
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    const cw = this.canvas.width = Math.max(1, Math.round(r.width * dpr)), ch = this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.dots.width = cw; this.dots.height = ch;
    // masks: lit dot shape, and the unlit grid
    const W = this.cols, H = this.rows, px = cw / W, py = ch / H, rad = Math.min(px, py) * 0.48;
    const mk = (fill, rr) => {
      const m = document.createElement('canvas'); m.width = cw; m.height = ch;
      const c = m.getContext('2d'); c.fillStyle = fill; c.beginPath();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { c.moveTo(x * px + px / 2 + rr, y * py + py / 2); c.arc(x * px + px / 2, y * py + py / 2, rr, 0, 6.283); }
      c.fill(); return m;
    };
    this.mask = mk('#fff', rad);
    this.grid = mk('rgba(255,170,60,0.08)', rad * 0.9);
    this.key = '';
  }
  // lines: [{ text, size, y, bold }]
  render(lines, { color = this.color, blink = false } = {}) {
    const key = JSON.stringify(lines) + color + blink;
    if (key === this.key || !this.mask) return;
    this.key = key;
    const b = this.bctx, W = this.cols, H = this.rows;
    b.clearRect(0, 0, W, H);
    if (!blink) {
      b.fillStyle = color; b.textAlign = 'center'; b.textBaseline = 'middle';
      for (const l of lines) {
        b.font = `${l.bold === false ? '' : 'bold '}${l.size}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
        const w = b.measureText(l.text).width, max = W - 4;
        b.save(); b.translate(W / 2, l.y);
        if (w > max) b.scale(max / w, 1);
        b.fillText(l.text, 0, 0); b.restore();
      }
    }
    const c = this.canvas.getContext('2d'), cw = this.canvas.width, ch = this.canvas.height;
    c.clearRect(0, 0, cw, ch);
    c.drawImage(this.grid, 0, 0);
    // soft glow: the buffer scaled with smoothing acts as a cheap blur
    c.imageSmoothingEnabled = true;
    c.globalAlpha = 0.55; c.globalCompositeOperation = 'lighter';
    c.drawImage(this.buf, -cw / W, -ch / H, cw + 2 * cw / W, ch + 2 * ch / H);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    // crisp dots: nearest-neighbour upscale, then keep only the dot shapes
    const d = this.dots.getContext('2d');
    d.globalCompositeOperation = 'copy'; d.imageSmoothingEnabled = false;
    d.drawImage(this.buf, 0, 0, cw, ch);
    d.globalCompositeOperation = 'destination-in'; d.drawImage(this.mask, 0, 0);
    d.globalCompositeOperation = 'source-over';
    c.drawImage(this.dots, 0, 0);
    c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.35; c.drawImage(this.dots, 0, 0);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
}
