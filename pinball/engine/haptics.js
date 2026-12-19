// Haptic feedback. Android/Chrome: navigator.vibrate. iOS Safari has no
// Vibration API; since iOS 18 toggling an <input switch> gives a light system
// haptic, which works when triggered from a touch handler (flipper presses).
export class Haptics {
  constructor() {
    this.enabled = true;
    this.vib = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    this.ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    this.last = 0;
    if (!this.vib && this.ios) {
      const lab = document.createElement('label');
      lab.setAttribute('aria-hidden', 'true');
      lab.style.cssText = 'position:fixed;left:-200px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      const inp = document.createElement('input');
      inp.type = 'checkbox'; inp.setAttribute('switch', ''); inp.tabIndex = -1;
      lab.appendChild(inp); document.body.appendChild(lab);
      this.label = lab;
    }
  }
  // kind: 'light' | 'medium' | 'heavy' | 'alarm'
  pulse(kind = 'light') {
    if (!this.enabled) return;
    const now = performance.now();
    if (now - this.last < (kind === 'light' ? 45 : 90)) return;
    this.last = now;
    if (this.vib) {
      const p = { light: 8, medium: 18, heavy: [28, 30, 38], alarm: [60, 40, 60, 40, 90] }[kind] || 10;
      try { navigator.vibrate(p); } catch { /* ignore */ }
    } else if (this.label) {
      try { this.label.click(); if (kind === 'heavy' || kind === 'alarm') setTimeout(() => this.label.click(), 70); } catch { /* ignore */ }
    }
  }
}
