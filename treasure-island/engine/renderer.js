import { DEBUG } from './config.js';

// Canvas renderer + camera. Draws generic pieces (balls, trails, flippers,
// particles, score popups) and delegates all table artwork to table.art.
// Camera modes:
//   full    – whole table, fixed (most stable for control)
//   3d      – whole table tilted back with a CSS perspective
//   dynamic – smooth pan + zoom that follows the ball upward and settles back
//             on the flippers when the ball comes down
export class Renderer {
  constructor(canvas, stage, game) {
    this.canvas = canvas; this.stage = stage; this.game = game;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.mode = 'full';
    this.cam = { x: 0, y: 0, z: 1, init: false };
    this.ballSprite = null;
    this.staticLayer = null;
    this.trails = new Map();
  }
  get table() { return this.game.table; }
  get view() { return this.table.view || { y0: 0, y1: this.table.height }; }

  setMode(mode) { this.mode = mode; this.cam.init = false; this.resize(); }

  resize() {
    const T = this.table;
    const vw = this.stage.clientWidth, vh = this.stage.clientHeight;
    if (!vw || !vh) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);   // 3x screens: 2x is sharp enough and runs cooler
    const V = this.view, Hh = V.y1 - V.y0;
    const fit = Math.min(vw / T.width, vh / Hh);
    this.fit = fit;
    const c = this.canvas;
    c.style.transform = ''; c.style.left = '0px'; c.style.top = '0px';
    let cw = vw, ch = vh;
    this.sy = null;
    if (this.mode === 'full') this.scale = fit;
    else if (this.mode === 'dynamic') {
      this.zIn = Math.min(fit * 1.75, Math.max(fit * 1.3, vw / (T.width * 0.8)));
      this.zLow = Math.max(fit * 1.08, Math.min(this.zIn, vw / (T.width * 0.92)));
      this.scale = this.zIn;            // static layer resolution = max zoom
    } else {
      // 3d: draw the table pre-stretched vertically, then tilt it back with a CSS
      // perspective so the far end recedes and the whole screen is used.
      const theta = 24 * Math.PI / 180;
      this.scale = Math.min(vw, vh * 0.85) / T.width * 0.98;   // wide screens: the table keeps its shape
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
    const ctx = cv.getContext('2d', { alpha: false });
    ctx.direction = 'ltr';
    ctx.scale(s, sy); ctx.translate(0, -V.y0);
    T.art.drawStatic(ctx, this.game);
    this.staticLayer = cv;
  }

  buildBall() {
    const r = this.table.physics.ballRadius, k = this.scale * this.dpr * 1.6, size = Math.ceil(r * 2 * k) + 4;
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const c = cv.getContext('2d'), m = size / 2, R = r * k;
    const g = c.createRadialGradient(m - R * 0.35, m - R * 0.4, R * 0.05, m, m, R);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.18, '#e9eef2'); g.addColorStop(0.5, '#8a949c');
    g.addColorStop(0.78, '#3a3f44'); g.addColorStop(0.92, '#9aa3aa'); g.addColorStop(1, '#2a2d30');
    c.fillStyle = g; c.beginPath(); c.arc(m, m, R, 0, 7); c.fill();
    // reflected playfield colour (table theme)
    c.globalAlpha = 0.35; c.fillStyle = this.table.theme?.ballTint || '#ff8a2a';
    c.beginPath(); c.ellipse(m + R * 0.1, m + R * 0.45, R * 0.75, R * 0.25, 0, 0, 7); c.fill();
    c.globalAlpha = 1;
    this.ballSprite = { cv, k };
  }

  // the ball the player must care about most: the lowest one still in play
  focusBall() {
    let best = null;
    for (const b of this.game.balls) if (!b.held && (!best || b.y > best.y)) best = b;
    return best;
  }

  updateCamera(dt) {
    const T = this.table, V = this.view, cam = this.cam;
    const b = this.focusBall();
    let tx = T.width / 2, ty = V.y1, tz = this.zLow || this.scale;
    if (this.mode === 'dynamic') {
      if (b) {
        // look ahead along the ball's fall so a fast drop never outruns the camera
        const vy = b.ride ? 0 : Math.max(-400, Math.min(900, b.vy));
        const by = b.y + vy * 0.22;
        const k = smooth(720, 1060, by);           // 0 = upper table, 1 = flipper zone
        tz = this.zIn + (this.zLow - this.zIn) * k;
        ty = by + 40 + 160 * k;
        tx = T.width / 2 + (b.x - T.width / 2) * 0.75;
        // multiball: zoom out so every ball fits
        const bs = this.game.balls;
        if (bs.length > 1) {
          let y0 = Infinity, y1 = -Infinity;
          for (const o of bs) { y0 = Math.min(y0, o.y); y1 = Math.max(y1, o.y); }
          tz = Math.max(this.fit, Math.min(tz, this.vh / (y1 - y0 + 420)));
          ty = Math.max(ty, (y0 + y1) / 2 + 60);
        }
      }
    } else if (b) { tx = b.x; ty = b.y - 80; }
    if (!cam.init) { cam.x = tx; cam.y = ty; cam.z = tz; cam.init = true; }
    const kp = 1 - Math.exp(-dt * 4.2), kz = 1 - Math.exp(-dt * 2.6);
    cam.x += (tx - cam.x) * kp; cam.y += (ty - cam.y) * kp; cam.z += (tz - cam.z) * kz;
  }

  transform() {
    const T = this.table, V = this.view;
    if (this.mode === 'dynamic') {
      const s = this.cam.z, vwU = this.vw / s, vhU = this.vh / s;
      const cx = vwU >= T.width ? T.width / 2 : Math.max(vwU / 2, Math.min(T.width - vwU / 2, this.cam.x));
      const cy = vhU >= V.y1 - V.y0 ? (V.y0 + V.y1) / 2 : Math.max(V.y0 + vhU / 2, Math.min(V.y1 - vhU / 2, this.cam.y));
      return { ox: this.vw / 2 - cx * s, oy: this.vh / 2 - cy * s, s, sY: s };
    }
    const s = this.scale, sY = this.sy || s;
    // full view hugs the HUD; spare height ends up under the table (room for the LAUNCH button)
    const spare = this.vh - (V.y1 - V.y0) * sY;
    const oy = (this.mode === 'full' ? Math.min(spare / 2, 4) : spare / 2) - V.y0 * sY;
    return { ox: (this.vw - T.width * s) / 2, oy, s, sY };
  }

  // DEBUG overlay (engine/config.js): ramp mouths with axis + entry cone, ball velocity
  // vectors, and a text box with FPS, state, balls and the last ramp entry angle
  drawDebug(ctx, g, dt) {
    this._fps = (this._fps || 60) * 0.95 + (dt > 0 ? 1 / dt : 60) * 0.05;
    ctx.save(); ctx.lineWidth = 2; ctx.font = '14px monospace'; ctx.textAlign = 'center';
    for (const r of g.builder.ramps) {
      const s = r.sensor, mx = (s.ax + s.bx) / 2, my = (s.ay + s.by) / 2, L = 90;
      ctx.strokeStyle = '#00ff88'; ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(s.bx, s.by); ctx.stroke();
      ctx.strokeStyle = '#ffee00'; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - r.dir[0] * L, my - r.dir[1] * L); ctx.stroke();
      if (r.entryCone) {
        ctx.strokeStyle = 'rgba(255,238,0,0.5)'; ctx.setLineDash([6, 6]);
        for (const sg of [1, -1]) {
          const a = Math.atan2(r.dir[1], r.dir[0]) + sg * r.entryCone;
          ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - Math.cos(a) * L, my - Math.sin(a) * L); ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      ctx.fillStyle = '#00ff88'; ctx.fillText(r.id + (r.entryCone ? ' ±' + Math.round(r.entryCone * 180 / Math.PI) + '°' : ''), mx, my + 22);
    }
    ctx.strokeStyle = '#ff3b6b';
    for (const b of g.balls) { ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.vx * 0.08, b.y + b.vy * 0.08); ctx.stroke(); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const e = g.dbgEntry, lines = [
      'FPS ' + Math.round(this._fps) + '  state ' + g.state + (g.paused ? ' (paused)' : ''),
      'balls ' + g.balls.length + '  t ' + g.time.toFixed(1),
      e ? 'ramp ' + e.id + ' ' + e.deg + '° ' + (e.ok ? 'IN' : 'REJECTED') + ' (' + (g.time - e.t).toFixed(1) + 's ago)' : 'ramp -',
    ];
    const fs = 13 * this.dpr; ctx.font = fs + 'px monospace'; ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, this.canvas.height - fs * 4.2, fs * 22, fs * 4.2);
    ctx.fillStyle = '#00ff88'; lines.forEach((l, i) => ctx.fillText(l, fs * 0.5, this.canvas.height - fs * (3.1 - i * 1.25)));
    ctx.restore();
  }
  draw(dt) {
    const g = this.game, T = this.table, ctx = this.ctx, dpr = this.dpr;
    if (!this.staticLayer) return;
    this.updateCamera(dt);
    const { ox, oy, s, sY } = this.transform();
    // smooth, decaying shake (sum of sines instead of per-frame noise)
    const sh = g.shakeAmt > 0.3 ? g.shakeAmt : 0, tt = g.time;
    const shx = sh ? Math.sin(tt * 71) * sh * 0.6 + Math.sin(tt * 43) * sh * 0.4 : 0;
    const shy = sh ? Math.cos(tt * 59) * sh * 0.6 + Math.sin(tt * 37) * sh * 0.4 : 0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.direction = 'ltr';   // the page is RTL (Hebrew); numbers like "+5,000" must not flip
    ctx.fillStyle = '#050405'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, (ox + shx * s) * dpr, (oy + shy * sY) * dpr);
    const V = this.view;
    ctx.drawImage(this.staticLayer, 0, V.y0 * sY, T.width * s, (V.y1 - V.y0) * sY);
    ctx.scale(s, sY);
    const t = g.time;
    g.pxPerUnit = Math.min(s, sY);   // for texts that must stay readable

    T.art.drawDynamic(ctx, g, t);

    // Replay mode: balls and flipper angles come from a recorded frame
    const rp = this.replay, rf = rp ? rp.frames[Math.min(rp.frames.length - 1, Math.floor(rp.pos))] : null;
    const balls = rf ? rf.balls : g.balls;
    let savedAngles = null;
    if (rf) { savedAngles = g.flippers.map((f) => f.angle); g.flippers.forEach((f, i) => (f.angle = rf.fl[i] ?? f.angle)); }

    // trails, then balls on the playfield (under the ramps)
    if (!rf) this.drawTrails(ctx, g, dt);
    for (const b of balls) if (!b.ride && !b.held?.hole?.hidden) this.drawBall(ctx, b, 1);
    T.art.drawFlippers ? T.art.drawFlippers(ctx, g, t) : this.drawFlippers(ctx, g);
    T.art.drawOverlay?.(ctx, g, t);
    for (const b of balls) if (b.ride && !inTunnel(b)) this.drawBall(ctx, b, 1 + b.z * 0.28);
    if (savedAngles) g.flippers.forEach((f, i) => (f.angle = savedAngles[i]));
    if (this.marker) this.drawMarker(ctx, this.marker, performance.now());

    // particles
    if (g.fx.length) {
      ctx.globalCompositeOperation = 'lighter';
      for (const p of g.fx) {
        ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
        ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    this.drawPopups(ctx, g);
    if (DEBUG && this.debugOn !== false) this.drawDebug(ctx, g, dt);

    if (g.flashT > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = Math.max(0, g.flashT / g.flashMax) * (g.reduceFx ? 0.12 : 0.4);
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g.flashColor; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    // title strip burned into a recorded clip
    if (this.caption) {
      const w = this.canvas.width, h = this.canvas.height, fs = Math.round(w * 0.045);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, h - fs * 2.2, w, fs * 2.2);
      ctx.font = `900 ${fs}px Impact, "Arial Black", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = this.table.theme?.led || '#fff'; ctx.fillText(this.caption, w / 2, h - fs * 1.1);
    }
  }

  // motion trail behind fast balls (ramp exits, multiball, hard flips)
  drawTrails(ctx, g, dt) {
    const multi = g.balls.length > 1;
    for (const b of g.balls) {
      let tr = this.trails.get(b.id);
      if (!tr) { tr = []; this.trails.set(b.id, tr); }
      if (inTunnel(b) || b.held?.hole?.hidden) { tr.length = 0; continue; }
      if (dt > 0) { tr.push(b.x, b.y); if (tr.length > 16) tr.splice(0, 2); }
      const sp = b.ride ? Math.abs(b.ride.v) : Math.hypot(b.vx, b.vy);
      let a = b.held ? 0 : Math.min(1, Math.max(0, (sp - (multi ? 900 : 1300)) / 900));
      if (!b.held && g.time < (b.trailUntil || 0)) a = Math.max(a, 0.8);   // FEEL.flipperHit.trail: a huge flipper shot
      if (a <= 0.02 || tr.length < 4) continue;
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = multi ? '#ffb347' : '#ffd9a0';
      const n = tr.length / 2;
      for (let i = 0; i < n - 1; i++) {
        const k = (i + 1) / n;
        ctx.globalAlpha = a * k * 0.45;
        ctx.beginPath(); ctx.arc(tr[i * 2], tr[i * 2 + 1], b.r * (0.35 + 0.55 * k), 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (this.trails.size > g.balls.length) {
      const alive = new Set(g.balls.map((b) => b.id));
      for (const id of this.trails.keys()) if (!alive.has(id)) this.trails.delete(id);
    }
  }

  drawPopups(ctx, g) {
    if (!g.popups.length) return;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const p of g.popups) {
      const k = p.age / p.life;
      const pop = p.age < 0.12 ? 1.35 - p.age / 0.12 * 0.35 : 1;
      const a = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      const y = p.y - p.age * 55;
      ctx.globalAlpha = a;
      ctx.font = `900 ${Math.round(p.size * pop)}px Impact, "Arial Black", sans-serif`;
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, y);
    }
    ctx.globalAlpha = 1;
  }

  drawBall(ctx, b, scale) {
    const r = b.r * scale, sp = this.ballSprite;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(b.x + 3 + b.z * 10, b.y + 4 + b.z * 12, r * 0.95, r * 0.8, 0, 0, 7); ctx.fill();
    const d = sp.cv.width / sp.k * scale;
    ctx.drawImage(sp.cv, b.x - d / 2, b.y - d / 2, d, d);
    // rolling scratch marks to show spin
    ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = 0.8;
    const a = b.roll;
    ctx.beginPath(); ctx.arc(b.x, b.y, r * 0.62, a, a + 0.9); ctx.stroke();
  }

  // pulsing crosshair on a spot the player reported
  drawMarker(ctx, m, now) {
    const k = (now - m.t0) / 1000;
    if (k > 4) { this.marker = null; return; }
    const r = 18 + 6 * Math.sin(k * 8);
    ctx.save(); ctx.strokeStyle = '#ff3b6b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(m.x, m.y, r, 0, 7); ctx.moveTo(m.x - r - 8, m.y); ctx.lineTo(m.x + r + 8, m.y); ctx.moveTo(m.x, m.y - r - 8); ctx.lineTo(m.x, m.y + r + 8); ctx.stroke();
    ctx.restore();
  }

  // screen point (client px) -> table coordinates; valid in 'full' and 'dynamic'
  toTable(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect(), { ox, oy, s, sY } = this.transform();
    return { x: (clientX - r.left - ox) / s, y: (clientY - r.top - oy) / sY };
  }

  drawFlippers(ctx, g) {
    for (const f of g.flippers) {
      const [tx, ty] = f.tip();
      ctx.strokeStyle = '#ddd'; ctx.lineCap = 'round'; ctx.lineWidth = f.r0 * 2;
      ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(tx, ty); ctx.stroke();
    }
  }
}

// a ride can pass behind the scenery: ramp.tunnel = [from, to], distances along its path
function inTunnel(b) { const w = b.ride?.ramp?.tunnel; return !!w && b.ride.s > w[0] && b.ride.s < w[1]; }

function smooth(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
