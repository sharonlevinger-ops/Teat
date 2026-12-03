// Tiny synthesized sound effects (no audio files). Unlocked on first touch.
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const b = this.ctx.createBuffer(1, 1, 22050); // iOS unlock
      const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.master); s.start(0);
    } catch (e) { this.ctx = null; }
  }
  _tone(type, f0, f1, dur, vol = 0.3, delay = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }
  _noise(dur, vol = 0.2, freq = 1800) {
    if (!this.ctx || !this.enabled) return;
    const n = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }
  play(name) {
    switch (name) {
      case 'flipper': this._noise(0.05, 0.35, 900); this._tone('square', 120, 60, 0.05, 0.08); break;
      case 'bumper': this._tone('triangle', 520, 180, 0.12, 0.35); this._noise(0.04, 0.2, 2500); break;
      case 'sling': this._tone('square', 300, 140, 0.07, 0.15); break;
      case 'drop': this._tone('sawtooth', 220, 90, 0.1, 0.18); break;
      case 'standup': this._tone('square', 880, 660, 0.08, 0.12); break;
      case 'lane': this._tone('sine', 1200, 1500, 0.08, 0.15); break;
      case 'launch': this._noise(0.12, 0.35, 600); break;
      case 'ramp': [0, 0.07, 0.14].forEach((d, i) => this._tone('triangle', 500 + i * 200, 700 + i * 200, 0.1, 0.2, d)); break;
      case 'saucer': this._tone('sine', 140, 70, 0.3, 0.35); break;
      case 'big': [0, 0.1, 0.2, 0.3].forEach((d, i) => this._tone('square', 400 * Math.pow(1.26, i), 420 * Math.pow(1.26, i), 0.12, 0.12, d)); break;
      case 'drain': this._tone('sawtooth', 300, 50, 0.7, 0.2); break;
      case 'nudge': this._noise(0.08, 0.3, 200); break;
      case 'tilt': this._tone('square', 110, 100, 0.8, 0.25); break;
      case 'wall': this._noise(0.03, 0.08, 1200); break;
    }
  }
}
