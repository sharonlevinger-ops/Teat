// Canvas renderer + camera. Draws generic pieces (balls, flippers, particles)
// and delegates all table artwork to table.art.
export class Renderer {
  constructor(canvas, stage, game) {
    this.canvas = canvas; this.stage = stage; this.game = game;
    this.ctx = canvas.getContext('2d');
    this.mode = 'full';
    this.cam = { x: 0, y: 0 };
    this.ballSprite = null;
    this.staticLayer = null;
  }
  get table() { return this.game.table; }
  get view() { return this.table.view || { y0: 0, y1: this.table.height }; }

  setMode(mode) { this.mode = mode; this.resize(); }

  resize() {
    const T = this.table;
    const vw = this.stage.clientWidth, vh = this.stage.clientHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const V = this.view, Hh = V.y1 - V.y0;
    const fit = Math.min(vw / T.width, vh / Hh);
    const c = this.canvas;
    c.style.transform = ''; c.style.left = '0px'; c.style.top = '0px';
    let cw = vw, ch = vh;
    this.sy = null;
    if (this.mode === 'full') this.scale = fit;
    else if (this.mode === 'follow') this.scale = Math.max(fit * 1.5, Math.min(vw / T.width * 1.05, fit * 2));
    else {
      // 3d: draw the table pre-stretched vertically, then tilt it back with a CSS
      // perspective so the far end recedes and the whole screen is used.
      const theta = 24 * Math.PI / 180;
      this.scale = vw / T.width * 0.98;
      cw = T.width * this.scale;
      const p = cw * 1.9;
      const proj = (h) => h * Math.cos(theta) * p / (p + h * Math.sin(theta));
      let lo = 10, hi = vh * 6;
      for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (proj(m) < vh * 0.985) lo = m; else hi = m; }
      ch = lo; this.sy = ch / Hh;
      c.style.left = (vw - cw) / 2 + 'px'; c.style.top = (vh - ch) + 'px';
      c.style.transformOrigin = '50% 100%';
      c.style.transform = `perspective(${Math.round(p)}px) rotateX(${theta}rad)`;
    }
    c.style.width = cw + 'px'; c.style.height = ch + 'px';
    c.width = Math.round(cw * this.dpr); c.height = Math.round(ch * this.dpr);
    this.vw = cw; this.vh = ch;
    this.buildStatic();
    this.buildBall();
  }

  buildStatic() {
    const T = this.table, V = this.view, s = this.scale * this.dpr, sy = (this.sy || this.scale) * this.dpr;
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(T.width * s); cv.height = Math.ceil((V.y1 - V.y0) * sy);
    const ctx = cv.getContext('2d');
    ctx.scale(s, sy); ctx.translate(0, -V.y0);
    T.art.drawStatic(ctx, this.game);
    this.staticLayer = cv;
  }

  buildBall() {
    const r = this.table.physics.ballRadius, s = this.scale * this.dpr * 1.6, size = Math.ceil(r * 2 * s) + 4;
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const c = cv.getContext('2d'), m = size / 2, R = r * s;
    const g = c.createRadialGradient(m - R * 0.35, m - R * 0.4, R * 0.05, m, m, R);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.18, '#e9eef2'); g.addColorStop(0.5, '#8a949c');
    g.addColorStop(0.78, '#3a3f44'); g.addColorStop(0.92, '#9aa3aa'); g.addColorStop(1, '#2a2d30');
    c.fillStyle = g; c.beginPath(); c.arc(m, m, R, 0, 7); c.fill();
    // reflected wasteland (orange horizon)
    c.globalAlpha = 0.35; c.fillStyle = '#ff8a2a';
    c.beginPath(); c.ellipse(m + R * 0.1, m + R * 0.45, R * 0.75, R * 0.25, 0, 0, 7); c.fill();
    c.globalAlpha = 1;
    this.ballSprite = { cv, k: s };
  }

  // camera follows the most "urgent" ball (lowest on the table)
  updateCamera(dt) {
    const T = this.table;
    let tx = T.width / 2, ty = this.view.y0 + (this.view.y1 - this.view.y0) * 0.62;
    const balls = this.game.balls;
    if (balls.length) {
      let best = balls[0];
      for (const b of balls) if (b.y > best.y && !b.ride) best = b;
      tx = best.x; ty = best.y - 80;
    }
    const k = 1 - Math.exp(-dt * 6);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
  }

  transform() {
    const T = this.table, s = this.scale, V = this.view, sY = this.sy || s;
    let ox, oy;
    if (this.mode === 'follow') {
      const vwU = this.vw / s, vhU = this.vh / s;
      const cx = Math.max(vwU / 2, Math.min(T.width - vwU / 2, this.cam.x));
      const cy = Math.max(V.y0 + vhU / 2, Math.min(V.y1 - vhU / 2, this.cam.y));
      ox = this.vw / 2 - cx * s; oy = this.vh / 2 - cy * s;
      if (vwU >= T.width) ox = (this.vw - T.width * s) / 2;
    } else {
      ox = (this.vw - T.width * s) / 2; oy = (this.vh - (V.y1 - V.y0) * sY) / 2 - V.y0 * sY;
    }
    return { ox, oy, s };
  }

  draw(dt) {
    const g = this.game, T = this.table, ctx = this.ctx, dpr = this.dpr;
    this.updateCamera(dt);
    const { ox, oy, s } = this.transform();
    const sh = g.shakeAmt > 0.3 ? g.shakeAmt : 0;
    const sx = sh ? (Math.random() - 0.5) * sh : 0, sy = sh ? (Math.random() - 0.5) * sh : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050405'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, (ox + sx * s) * dpr, (oy + sy * (this.sy || s)) * dpr);
    const sY = this.sy || s;
    ctx.drawImage(this.staticLayer, 0, this.view.y0 * sY, T.width * s, (this.view.y1 - this.view.y0) * sY);
    ctx.scale(s, sY);
    const t = g.time;

    T.art.drawDynamic(ctx, g, t);

    // balls on the playfield (under the ramps)
    for (const b of g.balls) if (!b.ride) this.drawBall(ctx, b, 1);
    T.art.drawFlippers ? T.art.drawFlippers(ctx, g, t) : this.drawFlippers(ctx, g);
    T.art.drawOverlay?.(ctx, g, t);
    for (const b of g.balls) if (b.ride) this.drawBall(ctx, b, 1 + b.z * 0.28);

    // particles
    ctx.globalCompositeOperation = 'lighter';
    for (const p of g.fx) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

    if (g.flashT > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = Math.max(0, g.flashT / g.flashMax) * 0.45;
      ctx.fillStyle = g.flashColor; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
  }

  drawBall(ctx, b, scale) {
    const r = b.r * scale, sp = this.ballSprite;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(b.x + 3 + b.z * 10, b.y + 4 + b.z * 12, r * 0.95, r * 0.8, 0, 0, 7); ctx.fill();
    const d = sp.cv.width / sp.k * scale / 1.6 * 1.6;
    ctx.drawImage(sp.cv, b.x - d / 2, b.y - d / 2, d, d);
    // rolling scratch marks to show spin
    ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = 0.8;
    const a = b.roll;
    ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.62, a, a + 0.9); ctx.stroke();
  }

  drawFlippers(ctx, g) {
    for (const f of g.flippers) {
      const [tx, ty] = f.tip();
      ctx.strokeStyle = '#ddd'; ctx.lineCap = 'round'; ctx.lineWidth = f.r0 * 2;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
  }
}
