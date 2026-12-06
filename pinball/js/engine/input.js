// Multi-touch + keyboard + mouse input. Left half = left flipper, right half =
// right flipper. A quick upward swipe nudges the table.
export class Input {
  constructor(el, handlers) {
    this.el = el;
    this.h = handlers; // { flipper(side, down), plunger(down), nudge(dirX), any() }
    this.touches = new Map(); // id -> { side, x0, y0, t0, nudged }
    this.counts = { left: 0, right: 0 };
    this.enabled = true;

    this._keys = new Set();        // held flipper keys ('left:z', ...)
    this._plungerKeys = new Set(); // held plunger keys
    const opt = { passive: false };
    this._bindings = [
      [el, 'touchstart', this._start, opt], [el, 'touchmove', this._move, opt],
      [el, 'touchend', this._end, opt], [el, 'touchcancel', this._end, opt],
      [el, 'mousedown', this._mouseDown],
      [window, 'mouseup', this._mouseUp], [window, 'keydown', this._key], [window, 'keyup', this._key],
      [window, 'blur', this._blur],
    ];
    for (const [t, type, fn, o] of this._bindings) t.addEventListener(type, fn, o);
  }

  /** Remove every listener and release anything held. */
  destroy() {
    this.releaseAll();
    for (const [t, type, fn, o] of this._bindings || []) t.removeEventListener(type, fn, o);
    this._bindings = [];
    this.enabled = false;
  }

  _blur = () => this.releaseAll();

  _side(x) {
    const r = this.el.getBoundingClientRect();
    return x - r.left < r.width / 2 ? 'left' : 'right';
  }

  _press(side, delta) {
    const before = this.counts[side];
    this.counts[side] = Math.max(0, before + delta);
    const after = this.counts[side];
    if (before === 0 && after > 0) this.h.flipper(side, true);
    if (before > 0 && after === 0) this.h.flipper(side, false);
  }

  _start = (e) => {
    e.preventDefault();
    this.h.any?.();
    if (!this.enabled) return;
    for (const t of e.changedTouches) {
      const side = this._side(t.clientX);
      this.touches.set(t.identifier, { side, x0: t.clientX, y0: t.clientY, t0: performance.now(), nudged: false });
      this._press(side, 1);
    }
  };

  _move = (e) => {
    e.preventDefault();
    if (!this.enabled) return;
    for (const t of e.changedTouches) {
      const s = this.touches.get(t.identifier);
      if (!s || s.nudged) continue;
      const dy = s.y0 - t.clientY, dx = t.clientX - s.x0, dt = performance.now() - s.t0;
      if (dy > 60 && dt < 250 && dy > Math.abs(dx)) { // fast, long and mostly upward
        s.nudged = true;
        // Bumping from the left side shoves the ball right, and vice versa.
        const dirX = Math.abs(dx) > 20 ? Math.sign(dx) : (s.side === 'left' ? 1 : -1);
        this.h.nudge(dirX);
      }
    }
  };

  _end = (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const s = this.touches.get(t.identifier);
      if (!s) continue;
      this.touches.delete(t.identifier);
      this._press(s.side, -1);
    }
  };

  _mouseDown = (e) => {
    this.h.any?.();
    if (!this.enabled) return;
    this._mouseSide = this._side(e.clientX);
    this._press(this._mouseSide, 1);
  };
  _mouseUp = () => {
    if (this._mouseSide) { this._press(this._mouseSide, -1); this._mouseSide = null; }
  };

  _key = (e) => {
    // Enter/Space on a focused control (an overlay button) activate that control, not the plunger
    const tag = e.target?.tagName;
    if ((e.key === 'Enter' || e.key === ' ') && ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
    if (e.repeat) { if ([' ', 'ArrowLeft', 'ArrowRight', 'ArrowDown'].includes(e.key)) e.preventDefault(); return; }
    const down = e.type === 'keydown';
    if (down) this.h.any?.();
    const k = (e.key || '').toLowerCase();
    // a key released while disabled (overlay opened mid-press) must still let go
    if (!this.enabled && down) return;
    if (['z', 'arrowleft', 'shift'].includes(k) && (k !== 'shift' || e.location === 1)) { e.preventDefault(); this._keySide('left', down, k); }
    else if (['/', 'm', 'arrowright'].includes(k) || (k === 'shift' && e.location === 2)) { e.preventDefault(); this._keySide('right', down, k); }
    else if ([' ', 'enter', 'arrowdown'].includes(k)) {
      e.preventDefault();
      if (down) { this._plungerKeys.add(k); this.h.plunger(true); }
      else if (this._plungerKeys.delete(k) && this._plungerKeys.size === 0) this.h.plunger(false);
    }
    else if (!this.enabled) return;
    else if (down && k === 'n') this.h.nudge(Math.random() < 0.5 ? -1 : 1);
    else if (down && k === 'a') this.h.nudge(1);
    else if (down && k === 'l') this.h.nudge(-1);
  };
  _keySide(side, down, k) {
    const id = side + ':' + k;
    if (down && !this._keys.has(id)) { this._keys.add(id); this._press(side, 1); }
    if (!down && this._keys.has(id)) { this._keys.delete(id); this._press(side, -1); }
  }

  releaseAll() {
    this.touches.clear();
    this._keys.clear();
    this._mouseSide = null;
    if (this._plungerKeys.size) { this._plungerKeys.clear(); this.h.plunger(false); }
    for (const side of ['left', 'right']) if (this.counts[side] > 0) { this.counts[side] = 0; this.h.flipper(side, false); }
  }
}
