// Canvas renderer. Draws any table from its definition + theme; static art is
// cached in two layers (under the ball / over the ball for ramps).
import { offsetPolyline } from './geometry.js';

const FONT = '"Cinzel", "Cinzel Fallback", "Times New Roman", serif';

export class Renderer {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.game = game;
    this.T = game.table;
    this.mode = 'flat'; // flat | tilt | follow
    this.cam = { x: this.T.width / 2, y: this.T.height / 2 };
    this.shake = 0;
    this.t = 0;
  }

  resize(cssW, cssH, dpr) {
    this.cssW = cssW; this.cssH = cssH;
    this.dpr = Math.min(dpr || 1, 3);
    this.canvas.width = Math.round(cssW * this.dpr);
    this.canvas.height = Math.round(cssH * this.dpr);
    this.canvas.style.width = cssW + 'px';
    this.canvas.style.height = cssH + 'px';
    const V = this.V = this.T.viewport || { x: 0, y: 0, w: this.T.width, h: this.T.height };
    this.fit = Math.min(cssW / V.w, cssH / V.h);
    const k = Math.min(this.fit * this.dpr * 1.5, 2400 / this.T.width);
    if (!this.layers || Math.abs(this.layers.k - k) > 0.01) this._buildLayers(k);
  }

  rebuild() { if (this.layers) this._buildLayers(this.layers.k); }

  _layer(k) {
    const c = document.createElement('canvas');
    c.width = Math.ceil(this.T.width * k);
    c.height = Math.ceil(this.T.height * k);
    const ctx = c.getContext('2d');
    ctx.scale(k, k);
    return { c, ctx };
  }

  _buildLayers(k) {
    const T = this.T, th = T.theme;
    const under = this._layer(k), over = this._layer(k);
    let ctx = under.ctx;
    this.hide = new Set(th.skin?.hide || []);

    if (th.skin) {
      // Artwork edition: the painted table is the playfield; only effects are drawn on top.
      if (this.skinImage) ctx.drawImage(this.skinImage, 0, 0, T.width, T.height);
      // a skinned table may still paint things that pass over the ball (e.g. a ramp cover)
      if (th.drawOverlay) th.drawOverlay(over.ctx, T, this.game);
      // cut-outs of the art that stand above the playfield (wireforms, buildings): drawn over the balls below them
      const ovs = (th.skin.overlays || []).filter((o, i) => this.overlayImages?.[i]);
      // optional drop shadow of a raised cut-out, cast on the playfield (under the balls) so it reads as standing above it
      for (const o of ovs) if (o.shadow) this._castShadow(ctx, this.overlayImages[th.skin.overlays.indexOf(o)], o, k);
      for (const o of ovs) over.ctx.drawImage(this.overlayImages[th.skin.overlays.indexOf(o)], o.x, o.y, o.w, o.h);
      this.layers = { k, under: under.c, over: th.drawOverlay || ovs.length ? over.c : null };
      return;
    }

    // Cabinet frame
    ctx.fillStyle = '#1d1a17';
    ctx.fillRect(0, 0, T.width, T.height);
    // Playfield clipped to the outer wall shape
    const outer = T.walls[0].points;
    ctx.save();
    ctx.beginPath();
    outer.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.lineTo(580, T.height); ctx.closePath();
    ctx.clip();
    th.drawPlayfield?.(ctx, T);
    // plunger lane floor
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(545, 280, 35, T.height - 280);
    ctx.restore();

    // Walls
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const w of T.walls) this._drawWall(ctx, w);
    for (const g of T.gates || []) {
      ctx.strokeStyle = th.rail.light; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(g.a[0], g.a[1]); ctx.lineTo(g.b[0], g.b[1]); ctx.stroke();
    }
    // Slingshot bodies
    for (const s of T.slingshots || []) {
      ctx.beginPath();
      s.points.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      const g = ctx.createLinearGradient(s.points[0][0], s.points[0][1], s.points[1][0], s.points[1][1]);
      g.addColorStop(0, th.sling.plastic); g.addColorStop(1, '#2a0606');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 3; ctx.stroke();
    }
    // Saucer holes
    for (const s of T.saucers || []) {
      const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, s.r + 4);
      g.addColorStop(0, '#000'); g.addColorStop(0.75, '#1a0f08'); g.addColorStop(1, th.saucer.ring);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 4, 0, Math.PI * 2); ctx.fill();
    }
    // Flipper pivot bases & plunger lane label
    ctx.save();
    ctx.translate(565, 1080); ctx.rotate(-Math.PI / 2);
    ctx.font = `900 11px ${FONT}`; ctx.fillStyle = '#e8c78a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('LAUNCH', 0, 0);
    ctx.restore();

    // ---- over-the-ball layer: ramps ----
    ctx = over.ctx;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const r of this.game.ramps) this._drawRamp(ctx, r.points, th.rampRails);
    th.drawOverlay?.(ctx, T, this.game);

    this.layers = { k, under: under.c, over: over.c };
  }

  _stroke(ctx, pts, width, color) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.stroke();
  }

  _drawWall(ctx, w) {
    const th = this.T.theme, r = w.r ?? 4;
    if (w.style === 'hidden') return;
    if (w.style === 'stone') {
      this._stroke(ctx, w.points, r * 2 + 10, '#0c0a09');
      this._stroke(ctx, w.points, r * 2 + 4, '#5b4a3a');
      this._stroke(ctx, w.points, 2, '#c99a55');
      return;
    }
    if (w.style === 'post') {
      this._stroke(ctx, w.points, r * 2 + 2, '#1a1410');
      this._stroke(ctx, w.points, r * 2, '#d9a441');
      this._stroke(ctx, w.points, 2, '#fff0c0');
      return;
    }
    // metal rail
    this._stroke(ctx, w.points.map(p => [p[0] + 2, p[1] + 3]), r * 2 + 2, 'rgba(0,0,0,0.45)');
    this._stroke(ctx, w.points, r * 2 + 2, th.rail.dark);
    this._stroke(ctx, w.points, r * 2 - 1, th.rail.mid);
    this._stroke(ctx, w.points.map(p => [p[0] - 1, p[1] - 1]), 1.5, th.rail.light);
  }

  _drawRamp(ctx, pts, c) {
    const L = offsetPolyline(pts, 15), R = offsetPolyline(pts, -15);
    this._stroke(ctx, pts.map(p => [p[0] + 7, p[1] + 10]), 34, c.shadow);
    this._stroke(ctx, pts, 30, c.base);
    // cross ties
    ctx.strokeStyle = c.tie; ctx.lineWidth = 2;
    for (let i = 4; i < pts.length - 2; i += 4) {
      ctx.beginPath(); ctx.moveTo(L[i][0], L[i][1]); ctx.lineTo(R[i][0], R[i][1]); ctx.stroke();
    }
    for (const side of [L, R]) {
      this._stroke(ctx, side, 4.5, '#3d434b');
      this._stroke(ctx, side, 3, c.rail);
      this._stroke(ctx, side.map(p => [p[0] - 0.8, p[1] - 0.8]), 1, '#ffffff');
    }
    // entry flap
    const a = pts[0], b = pts[3];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    ctx.save(); ctx.translate(a[0], a[1]); ctx.rotate(ang);
    const g = ctx.createLinearGradient(0, -18, 0, 18);
    g.addColorStop(0, '#59616b'); g.addColorStop(0.5, '#c5ccd4'); g.addColorStop(1, '#59616b');
    ctx.fillStyle = g;
    ctx.fillRect(-10, -18, 26, 36);
    ctx.restore();
    // exit end: rounded wire cap with a dark drop hole
    const e = pts[pts.length - 1], f = pts[pts.length - 4];
    ctx.save(); ctx.translate(e[0], e[1]); ctx.rotate(Math.atan2(e[1] - f[1], e[0] - f[0]));
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.arc(0, 0, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = c.rail; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 15, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.restore();
  }

  // ---------- frame ----------
  /**
   * Compute the camera transform (this.view = {s, ox, oy} in CSS px) for this frame without drawing.
   * dt = 0 doesn't move the follow camera; shake = false leaves the screen shake out (used to
   * place DOM buttons on resize, which must not consume shake or jitter).
   */
  updateView(dt = 0, { shake = true } = {}) {
    const g = this.game, V = this.V;
    if (!V || !this.cssW) return this.view;
    const b = g.balls.find(x => x.mode === 'free' || x.mode === 'ramp') || g.ball || { mode: 'gone' };
    let s = this.fit, ox, oy;
    if (this.mode === 'follow') {
      s = this.fit * 1.5;
      const tx = b.mode === 'gone' ? V.x + V.w / 2 : b.x, ty = b.mode === 'gone' ? V.y + V.h * 0.8 : b.y - 60;
      const k = Math.min(1, Math.max(0, dt) * 6);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
      // clamp the camera inside the table; if the table is narrower/shorter than the screen on an
      // axis, center it on that axis instead (the min/max clamp would invert)
      const halfW = this.cssW / s / 2, halfH = this.cssH / s / 2;
      const cx = V.w <= 2 * halfW ? V.x + V.w / 2 : Math.max(V.x + halfW, Math.min(V.x + V.w - halfW, this.cam.x));
      const cy = V.h <= 2 * halfH ? V.y + V.h / 2 : Math.max(V.y + halfH, Math.min(V.y + V.h - halfH, this.cam.y));
      ox = this.cssW / 2 - cx * s; oy = this.cssH / 2 - cy * s;
    } else {
      ox = (this.cssW - V.w * s) / 2 - V.x * s;
      oy = (this.cssH - V.h * s) / 2 - V.y * s;
    }
    if (shake && this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 3);
      ox += (Math.random() - 0.5) * 14 * this.shake;
      oy += (Math.random() - 0.5) * 8 * this.shake;
    }
    return (this.view = { s, ox, oy });
  }

  render(dt) {
    if (!this.layers || !this.V || !this.cssW) return; // resize() hasn't built the layers yet
    this.t += dt;
    const ctx = this.ctx, g = this.game, T = this.T, th = T.theme;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = th.background;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const { s, ox, oy } = this.updateView(dt);
    const d = this.dpr;
    ctx.setTransform(s * d, 0, 0, s * d, ox * d, oy * d);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.layers.under, 0, 0, T.width, T.height);

    th.drawDynamic?.(ctx, T, g, this.t, this);
    this._drawLamps(ctx);
    this._drawKickbacks(ctx);
    this._drawLanes(ctx);
    this._drawSaucers(ctx);
    this._drawDropTargets(ctx);
    this._drawStandups(ctx);
    this._drawSlingFlash(ctx);
    this._drawBumpers(ctx);
    this._drawPlunger(ctx);
    for (const f of Object.values(g.flippers)) this._drawFlipper(ctx, f);
    const at = (x) => g.drawPos?.(x) ?? x; // interpolated draw position
    for (const x of g.balls) if (x.mode === 'free' || x.mode === 'plunger') { const p = at(x); this._drawBall(ctx, p.x, p.y, 1, 0); }
    // balls up on a ramp (or stopped in the castle): their shadow falls on the playfield below the ramp art
    for (const x of g.balls) if ((x.mode === 'ramp' || x.mode === 'held') && !x.hidden && (x.z || 0) >= 0) { const p = at(x); this._drawShadow(ctx, p.x, p.y, x.z || 0); }
    const raisedBall = (x) => { const p = at(x); this._drawBall(ctx, p.x, p.y, Math.max(0.35, 1 + 0.26 * (x.z || 0)), Math.max(0, x.z || 0), true); };
    for (const x of g.balls) if ((x.mode === 'ramp' || x.mode === 'held') && !x.hidden && x.under) raisedBall(x); // passing under the overlay art
    if (this.layers.over) ctx.drawImage(this.layers.over, 0, 0, T.width, T.height);
    this._drawRampFlash(ctx);
    this.T.theme.drawAbove?.(ctx, this.T, g, this.t, this); // table effects that sit on top of the raised art
    for (const x of g.balls) if ((x.mode === 'ramp' || x.mode === 'held') && !x.hidden && !x.under) raisedBall(x); // z < 0: sinking into a hole
  }

  // dark silhouette of an overlay, offset and softened by stacking shifted copies (no ctx.filter: older Safari lacks it)
  _castShadow(ctx, img, o, k) {
    const sh = o.shadow, pad = sh.blur || 6;
    const w = Math.ceil((o.w + pad * 2) * k), h = Math.ceil((o.h + pad * 2) * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d');
    const n = 3, step = (pad * k) / n;
    x.globalAlpha = 1 / ((n * 2 + 1) ** 2) * 2.2;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) x.drawImage(img, pad * k + i * step, pad * k + j * step, o.w * k, o.h * k);
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    ctx.save(); ctx.globalAlpha = sh.alpha ?? 0.55;
    ctx.drawImage(c, o.x - pad + (sh.dx || 0), o.y - pad + (sh.dy || 0), o.w + pad * 2, o.h + pad * 2);
    ctx.restore();
  }

  _glow(ctx, x, y, r, color, alpha = 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /** Table coordinates -> CSS pixels inside the canvas (flat camera). */
  toScreen(x, y) {
    const v = this.view;
    return v ? [v.ox + x * v.s, v.oy + y * v.s, v.s] : [0, 0, 1];
  }

  _drawKickbacks(ctx) {
    for (const k of this.game.kickbacks) {
      const { x1, x2, y1, y2 } = k.def, cx = (x1 + x2) / 2;
      if (k.flash > 0) this._glow(ctx, cx, (y1 + y2) / 2, 60, '#ffd27a', k.flash);
      if (k.lit) this._glow(ctx, k.def.lamp?.[0] ?? cx, k.def.lamp?.[1] ?? y1, 20, '#7fd4ff', this._blink(1.5) ? 0.9 : 0.45);
    }
  }

  _blink(rate = 3) { return Math.sin(this.t * Math.PI * 2 * rate) > 0; }

  _drawLamps(ctx) {
    const g = this.game;
    for (const L of this.T.lamps || []) {
      const lit = L.lit ? L.lit(g, g.rules || {}) : false;
      const on = lit && (!L.blink || this._blink(2));
      if (L.style === 'glow') {
        if (on) this._glow(ctx, L.x, L.y, 26, L.color, 0.75);
        continue;
      }
      ctx.save();
      ctx.translate(L.x, L.y); ctx.rotate(L.angle);
      if (on) {
        ctx.shadowColor = L.color; ctx.shadowBlur = 16;
      }
      ctx.fillStyle = on ? L.color : 'rgba(60,40,25,0.9)';
      ctx.strokeStyle = on ? '#fff3d0' : '#7a5a30';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -11); ctx.lineTo(-5, 0); ctx.lineTo(-10, 11); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  _drawLanes(ctx) {
    const th = this.T.theme;
    for (const l of this.game.lanes) {
      const { x, y, label } = l.def;
      if (this.hide.has('lanes')) { if (l.lit) this._glow(ctx, x, y, l.def.glow ?? 22, l.def.color || th.lane.on, 0.8); continue; }
      ctx.save();
      if (l.lit) { ctx.shadowColor = th.lane.on; ctx.shadowBlur = 18; }
      ctx.fillStyle = l.lit ? th.lane.on : th.lane.off;
      ctx.beginPath(); ctx.arc(x, y + 30, 11, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.font = `900 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = l.lit ? '#2a1400' : '#c9a36a';
      ctx.fillText(label, x, y + 31);
      // rollover wire
      ctx.strokeStyle = 'rgba(220,225,230,0.7)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 8); ctx.stroke();
    }
  }

  _drawSaucers(ctx) {
    for (const s of this.game.saucers) {
      if (s.flash <= 0 && !this.game.balls.some(b => b.hold?.saucer === s)) continue;
      ctx.save();
      ctx.shadowColor = '#ffb34a'; ctx.shadowBlur = 25;
      ctx.strokeStyle = `rgba(255,190,90,${0.5 + 0.5 * Math.abs(Math.sin(this.t * 10))})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.def.x, s.def.y, s.def.r + 6, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }

  _drawDropTargets(ctx) {
    const th = this.T.theme.drop;
    if (this.hide.has('drops')) return; // the table's own art draws them
    for (const bank of this.game.dropBanks) {
      for (const t of bank.targets) {
        const [ax, ay] = t.def.a, [bx, by] = t.def.b;
        const mx = (ax + bx) / 2, my = (ay + by) / 2, w = Math.hypot(bx - ax, by - ay);
        ctx.save();
        ctx.translate(mx, my); ctx.rotate(Math.atan2(by - ay, bx - ax));
        if (t.down) {
          ctx.fillStyle = 'rgba(0,0,0,0.55)';
          ctx.fillRect(-w / 2, -3, w, 6);
          ctx.strokeStyle = 'rgba(226,176,74,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(-w / 2, -3, w, 6);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.fillRect(-w / 2 + 2, -2, w, 12);
          const gr = ctx.createLinearGradient(0, -7, 0, 7);
          gr.addColorStop(0, '#e2483a'); gr.addColorStop(1, th.face);
          ctx.fillStyle = gr;
          ctx.fillRect(-w / 2, -7, w, 14);
          ctx.strokeStyle = th.edge; ctx.lineWidth = 2; ctx.strokeRect(-w / 2, -7, w, 14);
          ctx.font = `900 9px ${FONT}`; ctx.fillStyle = th.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(t.def.label, 0, 0.5);
        }
        ctx.restore();
      }
    }
  }

  _drawStandups(ctx) {
    const th = this.T.theme.standup;
    for (const st of this.game.standups) {
      const [ax, ay] = st.def.a, [bx, by] = st.def.b;
      if (this.hide.has('standups')) { if (st.flash > 0) this._glow(ctx, (ax + bx) / 2, ay - 8, 34, th.edge, st.flash / 0.35); continue; }
      ctx.save();
      if (st.flash > 0) { ctx.shadowColor = th.edge; ctx.shadowBlur = 20; }
      ctx.lineCap = 'round';
      this._stroke(ctx, [[ax, ay], [bx, by]], 12, st.flash > 0 ? th.edge : th.face);
      this._stroke(ctx, [[ax, ay], [bx, by]], 3, 'rgba(255,255,255,0.6)');
      ctx.restore();
    }
  }

  _drawSlingFlash(ctx) {
    const th = this.T.theme.sling;
    for (const s of this.game.slings) {
      const p = s.def.points, i = s.def.kickEdge;
      const a = p[i], b = p[(i + 1) % p.length];
      if (this.hide.has('slings')) {
        if (s.flash > 0) { ctx.save(); ctx.globalAlpha = s.flash / 0.12; ctx.shadowColor = th.flash?.[0] ?? '#ffd27a'; ctx.shadowBlur = 18; ctx.lineCap = 'round'; this._stroke(ctx, [a, b], 5, th.flash?.[1] ?? '#fff3d0'); ctx.restore(); }
        continue;
      }
      ctx.save();
      ctx.lineCap = 'round';
      if (s.flash > 0) { ctx.shadowColor = '#ffd27a'; ctx.shadowBlur = 22; }
      // bow the rubber slightly when kicking
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const nx = -(b[1] - a[1]), ny = b[0] - a[0], nl = Math.hypot(nx, ny) || 1;
      const bow = s.flash > 0 ? 6 : 0;
      ctx.strokeStyle = s.flash > 0 ? '#fff6dc' : th.rubber;
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo(mx + (nx / nl) * bow * (i === 0 ? 1 : 1), my + (ny / nl) * bow, b[0], b[1]);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawBumpers(ctx) {
    const th = this.T.theme.bumper;
    for (const st of this.game.bumpers) {
      const { x, y, r } = st.def;
      const f = st.flash > 0 ? st.flash / 0.14 : 0;
      if (this.hide.has('bumpers')) {
        if (f > 0) { this._glow(ctx, x, y - 6, r * 2.6, (st.def.flash || th.flash)?.[0] ?? '#ffb040', 0.9 * f); this._glow(ctx, x, y - 10, r, (st.def.flash || th.flash)?.[1] ?? '#fff4c0', 0.8 * f); }
        continue;
      }
      ctx.save();
      // glow
      const gg = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 2.4);
      gg.addColorStop(0, th.glow + (0.35 + 0.5 * f) + ')');
      gg.addColorStop(1, th.glow + '0)');
      ctx.fillStyle = gg;
      ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, Math.PI * 2); ctx.fill();
      // base skirt
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.beginPath(); ctx.arc(x + 3, y + 5, r + 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = th.base;
      ctx.beginPath(); ctx.arc(x, y, r + 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d9a441'; ctx.lineWidth = 2; ctx.stroke();
      // cap
      const cr = r * (f > 0 ? 0.86 : 0.92);
      const cg = ctx.createRadialGradient(x - 6, y - 8, 2, x, y, cr);
      cg.addColorStop(0, f > 0 ? '#fff8d0' : '#ffd28a');
      cg.addColorStop(0.5, th.cap);
      cg.addColorStop(1, th.ring);
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(x, y, cr, 0, Math.PI * 2); ctx.fill();
      // flame emblem
      ctx.fillStyle = f > 0 ? '#ffffff' : 'rgba(255,240,200,0.85)';
      ctx.beginPath();
      ctx.moveTo(x, y - 11);
      ctx.quadraticCurveTo(x + 9, y - 1, x + 4, y + 8);
      ctx.quadraticCurveTo(x, y + 3, x - 4, y + 8);
      ctx.quadraticCurveTo(x - 9, y - 1, x, y - 11);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawPlunger(ctx) {
    const g = this.game, P = this.T.plunger;
    const pb = g.plungerBall;
    const pull = pb ? g.plungerCharge * (P.pull ?? 30) : 0;
    const x = P.rest[0], y = P.rest[1], R = this.game.ballRadius;
    if (!this.hide.has('plunger')) {
      const top = y + R + pull;
      ctx.fillStyle = '#9aa2ac';
      ctx.fillRect(x - 3, top, 6, 40);
      ctx.fillStyle = '#c0262a';
      ctx.fillRect(x - 12, top, 24, 7);
    }
    if (pb && (g.plungerCharge > 0 || (P.marks && !pb.auto))) {
      // power meter beside the plunger lane
      const mx = x + R + 14, H = 160, bottom = y + R;
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(mx, bottom - H, 8, H);
      for (const m of P.marks || []) {       // e.g. skill-shot lanes: hold until the bar reaches the lit mark
        const my = bottom - H * m.at, on = m.lit?.(g, g.rules || {});
        ctx.fillStyle = on ? '#7fd4ff' : 'rgba(255,240,210,0.75)';
        ctx.fillRect(mx - 3, my - 1, 14, 2);
        ctx.font = `900 ${on ? 12 : 10}px ${FONT}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(m.label, mx + 12, my);
      }
      const h = H * g.plungerCharge;
      const gr = ctx.createLinearGradient(0, bottom, 0, bottom - H);
      gr.addColorStop(0, '#ffd34a'); gr.addColorStop(1, '#ff3a1a');
      ctx.fillStyle = gr;
      ctx.fillRect(mx, bottom - h, 8, h);
    }
  }

  _drawFlipper(ctx, f) {
    const th = this.T.theme.flipper;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.angle);
    const L = f.length, r0 = f.r0, r1 = f.r1;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(0, -r0);
      ctx.lineTo(L, -r1);
      ctx.arc(L, 0, r1, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(0, r0);
      ctx.arc(0, 0, r0, Math.PI / 2, Math.PI * 1.5);
      ctx.closePath();
    };
    // shadow
    ctx.save(); ctx.translate(3, 5); path(); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill(); ctx.restore();
    path();
    const g = ctx.createLinearGradient(0, -r0, 0, r0);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, th.body); g.addColorStop(1, '#b9b2a6');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = th.rubber; ctx.lineWidth = 3.5; ctx.stroke();
    // center stripe
    ctx.strokeStyle = th.trim; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(L - 8, 0); ctx.stroke();
    // pivot cap
    ctx.fillStyle = th.trim;
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Shadow of a raised ball: drifts away, grows softer and fainter the higher the ball is.
  _drawShadow(ctx, x, y, z) {
    const r = this.game.ballRadius * (1 + 0.35 * z);
    const sx = x + 3 + 16 * z, sy = y + 5 + 26 * z;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 1.25);
    g.addColorStop(0, `rgba(0,0,0,${0.78 - 0.18 * z})`);
    g.addColorStop(0.65, `rgba(0,0,0,${0.5 - 0.12 * z})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, r * 1.25, 0, Math.PI * 2); ctx.fill();
  }

  _drawBall(ctx, x, y, scale, z = 0, raised = false) {
    const th = this.T.theme.ball, r = this.game.ballRadius * scale;
    if (!raised) {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath(); ctx.arc(x + 3, y + 5, r, 0, Math.PI * 2); ctx.fill();
    } else {
      // contact shadow on the ramp itself
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(x + 2, y + 3, r * 0.95, 0, Math.PI * 2); ctx.fill();
    }
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, th.light); g.addColorStop(0.45, th.mid); g.addColorStop(1, th.dark);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = th.tint ?? 'rgba(255,170,80,0.25)'; // reflection of the table's light (warm torches by default)
    ctx.beginPath(); ctx.arc(x + r * 0.35, y + r * 0.4, r * 0.35, 0, Math.PI * 2); ctx.fill();
  }

  _drawRampFlash(ctx) {
    for (const r of this.game.ramps) {
      if (r.flash <= 0 || r.def.silent) continue;
      ctx.save();
      // a soft wide stroke under a bright thin one (shadowBlur on a long path is slow on iOS)
      const a = Math.min(1, r.flash * 2);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const c = this.T.theme.rampFlash || ['#ffb340', '#ffc060', '#ffd27a'];
      ctx.globalAlpha = a * 0.25; this._stroke(ctx, r.points, 22, c[0]);
      ctx.globalAlpha = a * 0.45; this._stroke(ctx, r.points, 12, c[1]);
      ctx.globalAlpha = a; this._stroke(ctx, r.points, 6, c[2]);
      ctx.restore();
    }
  }
}
