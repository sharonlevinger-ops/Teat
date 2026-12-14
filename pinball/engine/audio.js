// Tiny WebAudio synth: no audio files, works offline. Unlocked on first touch (iOS).
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; this.master = null; this.noiseBuf = null; this.last = {}; }
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 0.5, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    // iOS: play a silent buffer inside the gesture
    const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.master); s.start(0);
  }
  _ok(name, gap = 0.03) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime;
    if (this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t; return true;
  }
  tone(type, f0, f1, dur, vol = 0.3, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.3, freq = 1800, q = 1, delay = 0, type = 'bandpass') {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.02);
  }
  play(name, k = 1) {
    if (!this._ok(name, name === 'spin' ? 0.05 : 0.03)) return;
    switch (name) {
      case 'flip': this.noise(0.06, 0.35, 900, 2); this.tone('square', 140, 60, 0.05, 0.12); break;
      case 'flipDown': this.noise(0.04, 0.12, 600, 2); break;
      case 'wall': this.noise(0.03, Math.min(0.25, 0.05 + k * 0.08), 2400, 3); break;
      case 'bumper': this.tone('sawtooth', 320, 90, 0.14, 0.22); this.noise(0.08, 0.25, 1200, 1.5); break;
      case 'sling': this.tone('square', 220, 70, 0.1, 0.18); this.noise(0.06, 0.25, 2000, 2); break;
      case 'target': this.tone('triangle', 880, 660, 0.12, 0.25); break;
      case 'drop': this.noise(0.1, 0.3, 500, 1.2); this.tone('square', 180, 50, 0.12, 0.15); break;
      case 'spin': this.tone('square', 1200 + Math.random() * 300, 900, 0.03, 0.06); break;
      case 'ramp': this.tone('sawtooth', 200, 900, 0.45, 0.13); this.noise(0.45, 0.12, 3000, 0.8); break;
      case 'rampFail': this.tone('sawtooth', 400, 120, 0.3, 0.12); break;
      case 'launch': this.noise(0.25, 0.35, 700, 0.7); this.tone('sawtooth', 90, 300, 0.25, 0.15); break;
      case 'lock': [220, 165, 110].forEach((f, i) => this.tone('sawtooth', f, f * 0.5, 0.35, 0.18, i * 0.18)); break;
      case 'jackpot': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.16, 0.14, i * 0.09)); this.noise(0.8, 0.15, 4000, 0.5, 0.4); break;
      case 'multiball': for (let i = 0; i < 8; i++) this.tone('sawtooth', 110 * (1 + (i % 4) * 0.25), 55, 0.3, 0.12, i * 0.14); this.noise(1.4, 0.25, 300, 0.6, 0, 'lowpass'); break;
      case 'drain': this.tone('sawtooth', 300, 40, 0.9, 0.2); this.noise(0.9, 0.2, 400, 0.5, 0, 'lowpass'); break;
      case 'save': this.tone('triangle', 660, 1320, 0.25, 0.2); break;
      case 'kickback': this.noise(0.2, 0.4, 300, 0.8); this.tone('square', 80, 300, 0.2, 0.2); break;
      case 'mult': [392, 523, 659].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.2, i * 0.08)); break;
      case 'nudge': this.noise(0.12, 0.3, 200, 0.7, 0, 'lowpass'); break;
      case 'tiltWarn': this.tone('square', 1500, 1500, 0.08, 0.1); this.tone('square', 1500, 1500, 0.08, 0.1, 0.12); break;
      case 'tilt': this.tone('sawtooth', 120, 40, 1.2, 0.25); break;
      case 'rollover': this.tone('sine', 1500, 1900, 0.06, 0.12); break;
      case 'skull': this.tone('sawtooth', 70, 45, 0.7, 0.3); this.noise(0.6, 0.2, 250, 0.7, 0, 'lowpass'); break;
      case 'start': [196, 262, 330, 392].forEach((f, i) => this.tone('sawtooth', f, f * 1.01, 0.22, 0.14, i * 0.12)); break;
      case 'gameover': [392, 330, 262, 196, 131].forEach((f, i) => this.tone('sawtooth', f, f * 0.98, 0.35, 0.14, i * 0.22)); break;
      default: break;
    }
  }
}
