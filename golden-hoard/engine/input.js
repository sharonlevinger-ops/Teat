// Touch + keyboard input. Left half = left flipper, right half = right flipper.
// Right half also pulls the plunger while a ball waits in the shooter lane.
// Quick upward swipe = nudge (direction from the side of the screen).
export class Input {
  constructor(target, { onNudge, onFirstTouch, onPress, onPause } = {}) {
    this.left = false; this.right = false; this.plunger = false;
    this.onNudge = onNudge; this.onFirstTouch = onFirstTouch; this.onPress = onPress; this.onPause = onPause;
    this.touches = new Map();
    this.enabled = true;
    const opt = { passive: false };
    target.addEventListener('touchstart', (e) => this.tStart(e), opt);
    target.addEventListener('touchmove', (e) => this.tMove(e), opt);
    target.addEventListener('touchend', (e) => this.tEnd(e), opt);
    target.addEventListener('touchcancel', (e) => this.tEnd(e), opt);
    // mouse (desktop testing)
    target.addEventListener('mousedown', (e) => {
      this.onFirstTouch?.(); if (!this.enabled) return;
      const side = this.onLaunch(e.clientX, e.clientY) ? 'P' : e.clientX < innerWidth / 2 ? 'L' : 'R';
      this.setSide(side, true); this._mouse = side;
    });
    window.addEventListener('mouseup', () => { if (this._mouse) this.setSide(this._mouse, false); this._mouse = null; });
    window.addEventListener('keydown', (e) => this.key(e, true));
    window.addEventListener('keyup', (e) => this.key(e, false));
    // keys or touches held while the window loses focus never send their "up": release them
    window.addEventListener('blur', () => this.reset());
    this.motion = false;
  }
  reset() { this.touches.clear(); this.left = this.right = this.plunger = false; }
  // the on-screen LAUNCH button (set by the shell); touches on it pull only the plunger
  onLaunch(x, y) {
    if (!this.launchEl || !this.launchActive) return false;
    const r = this.launchEl.getBoundingClientRect(), pad = 14;
    return x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
  }
  setSide(side, down) {
    if (side === 'L') this.left = down; else if (side === 'P') this.plunger = down; else { this.right = down; this.plunger = down; }
  }
  recompute() {
    let l = false, r = false, p = false;
    for (const t of this.touches.values()) { if (t.side === 'L') l = true; else if (t.side === 'P') p = true; else r = true; }
    this.left = l; this.right = r; this.plunger = r || p;
  }
  tStart(e) {
    e.preventDefault();
    this.onFirstTouch?.();
    if (!this.enabled) return;
    for (const t of e.changedTouches) {
      const side = this.onLaunch(t.clientX, t.clientY) ? 'P' : t.clientX < innerWidth / 2 ? 'L' : 'R';
      this.touches.set(t.identifier, { side, x: t.clientX, y: t.clientY, t: performance.now(), nudged: false });
      if (side !== 'P') this.onPress?.(side);   // called inside the touch event: iOS only allows haptics here
    }
    this.recompute();
  }
  tMove(e) {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const s = this.touches.get(t.identifier); if (!s || s.nudged) continue;
      const dy = t.clientY - s.y, dt = performance.now() - s.t;
      // a deliberate upward swipe (not the small flick of an excited flipper tap)
      if (dy < -70 && dt < 220) { s.nudged = true; this.onNudge?.(s.side === 'L' ? -1 : 1); }
    }
  }
  tEnd(e) {
    e.preventDefault();
    for (const t of e.changedTouches) this.touches.delete(t.identifier);
    this.recompute();
  }
  key(e, down) {
    // the physical key counts too, so a Hebrew keyboard layout works the same
    const k = e.key, c = e.code;
    if (k === 'Escape' || (c === 'KeyP' && !/^(INPUT|TEXTAREA)$/.test(e.target?.tagName))) { if (down && !e.repeat) this.onPause?.(); return; }
    if (!this.enabled && down) return;
    if ((c === 'KeyZ' || ['z', 'Z', 'ArrowLeft', 'Shift'].includes(k)) && e.location !== 2) { if (down && !e.repeat) this.onPress?.('L'); this.left = down; e.preventDefault(); }
    else if (c === 'Slash' || c === 'KeyM' || ['/', 'm', 'M', 'ArrowRight'].includes(k) || (k === 'Shift' && e.location === 2)) { if (down && !e.repeat) this.onPress?.('R'); this.right = down; e.preventDefault(); }
    else if (k === ' ' || k === 'Enter' || k === 'ArrowDown') { this.plunger = down; e.preventDefault(); }
    else if (down && !e.repeat && (c === 'KeyN' || k === 'n' || k === 'N' || k === 'ArrowUp')) this.onNudge?.(0);
    if (down) this.onFirstTouch?.();
  }
  // optional device shake → nudge (iOS asks permission)
  async enableMotion() {
    try {
      if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
        const p = await DeviceMotionEvent.requestPermission(); if (p !== 'granted') return false;
      }
      if (!this._motionBound) {
        this._motionBound = true; let last = 0;
        window.addEventListener('devicemotion', (ev) => {
          if (!this.motion) return;
          const a = ev.acceleration || {}; const mag = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
          const now = performance.now();
          if (mag > 13 && now - last > 350) { last = now; this.onNudge?.(Math.sign(-(a.x || 0)) || 0); }
        });
      }
      this.motion = true; return true;
    } catch { return false; }
  }
}
