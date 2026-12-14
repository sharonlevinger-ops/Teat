// Dot-matrix / LED score display. Text is rasterised into a small buffer,
// then every lit pixel is drawn as a glowing dot.
export class DotMatrix {
  constructor(canvas, { cols = 150, rows = 30, color = '#5ff6e8' } = {}) {
    this.canvas = canvas; this.cols = cols; this.rows = rows; this.color = color;
    this.buf = document.createElement('canvas'); this.buf.width = cols; this.buf.height = rows;
    this.bctx = this.buf.getContext('2d', { willReadFrequently: true });
    this.key = '';
  }
  resize() {
    const r = this.canvas.getBoundingClientRect(), dpr = Math.min(3, devicePixelRatio || 1);
    this.canvas.width = Math.round(r.width * dpr); this.canvas.height = Math.round(r.height * dpr);
    this.key = '';
  }
  // lines: [{ text, size, y, bold }]
  render(lines, { color = this.color, blink = false } = {}) {
    const key = JSON.stringify(lines) + color + blink;
    if (key === this.key) return;
    this.key = key;
    const b = this.bctx, W = this.cols, H = this.rows;
    b.clearRect(0, 0, W, H);
    if (!blink) {
      b.fillStyle = '#fff'; b.textAlign = 'center'; b.textBaseline = 'middle';
      for (const l of lines) {
        b.font = `${l.bold === false ? '' : 'bold '}${l.size}px "Arial Narrow", "Helvetica Neue", Arial, sans-serif`;
        const w = b.measureText(l.text).width, max = W - 4;
        b.save(); b.translate(W / 2, l.y);
        if (w > max) b.scale(max / w, 1);
        b.fillText(l.text, 0, 0); b.restore();
      }
    }
    const data = b.getImageData(0, 0, W, H).data;
    const c = this.canvas.getContext('2d'), cw = this.canvas.width, ch = this.canvas.height;
    const px = cw / W, py = ch / H, rad = Math.min(px, py) * 0.42;
    c.clearRect(0, 0, cw, ch);
    // unlit dots
    c.fillStyle = 'rgba(70,255,240,0.07)';
    c.beginPath();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { c.moveTo(x * px + px / 2 + rad, y * py + py / 2); c.arc(x * px + px / 2, y * py + py / 2, rad, 0, 6.283); }
    c.fill();
    // lit dots with glow
    c.save(); c.shadowColor = color; c.shadowBlur = rad * 4; c.fillStyle = color;
    c.beginPath();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (data[(y * W + x) * 4 + 3] > 110) { c.moveTo(x * px + px / 2 + rad * 1.15, y * py + py / 2); c.arc(x * px + px / 2, y * py + py / 2, rad * 1.15, 0, 6.283); }
    }
    c.fill(); c.restore();
  }
}
