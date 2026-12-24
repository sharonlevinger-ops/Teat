// WebAudio synth: sound effects, rolling / wire-ramp loops and a generated
// background score. No audio files, works offline. Unlocked on first touch (iOS).
// Effects and music have separate switches (and gain buses).
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);   // MIDI -> Hz
// "data:audio/mpeg;base64,..." -> ArrayBuffer (no fetch: some viewers block fetch of data: URLs)
function dataToBuffer(u) {
  const s = atob(u.slice(u.indexOf(',') + 1)), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b.buffer;
}

export class Sfx {
  constructor() {
    this.ctx = null; this.master = null; this.sfxBus = null; this.musicBus = null;
    this.noiseBuf = null; this.last = {};
    this._sfx = true; this._music = true; this._voice = true; this.paused = false;
    this.voiceBus = null; this._clipRaw = {}; this._clipBuf = {}; this._voiceSrc = null;
    this.music = new Music(this);
  }
  get enabled() { return this._sfx; }
  set enabled(v) { this._sfx = !!v; this._applyGains(); }
  get musicOn() { return this._music; }
  set musicOn(v) { this._music = !!v; this._applyGains(); }
  get voiceOn() { return this._voice; }
  set voiceOn(v) { this._voice = !!v; if (!v) this.stopVoice(); this._applyGains(); }

  // ---- recorded announcer (v1.6.0) -------------------------------------------------
  // map: { key: url }. The bytes are read at once (data: URLs in the single-file build are decoded here,
  // without fetch); they are turned into audio once the first touch has unlocked audio.
  loadClips(map) {
    for (const [k, u] of Object.entries(map || {})) {
      const p = String(u).startsWith('data:') ? Promise.resolve(dataToBuffer(u)) : fetch(u).then((r) => (r.ok ? r.arrayBuffer() : null));
      p.then((b) => { if (b) { this._clipRaw[k] = b; this._decodeClips(); } }).catch(() => {});
    }
  }
  _decodeClips() {
    if (!this.ctx) return;
    for (const k of Object.keys(this._clipRaw)) {
      const raw = this._clipRaw[k]; delete this._clipRaw[k];
      try { this.ctx.decodeAudioData(raw, (buf) => { this._clipBuf[k] = buf; }, () => {}); } catch (e) { /* unsupported clip */ }
    }
  }
  /** Play one announcer line; a newer line cuts the one still talking. Returns false when it cannot play. */
  say(key, vol = 1) {
    if (!this.ctx || !this._sfx || !this._voice) return false;
    const buf = this._clipBuf[key]; if (!buf) return false;
    this.stopVoice();
    const s = this.ctx.createBufferSource(); s.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = vol;
    s.connect(g); g.connect(this.voiceBus); s.start();
    s.onended = () => { if (this._voiceSrc === s) this._voiceSrc = null; };
    this._voiceSrc = s;
    return true;
  }
  stopVoice() { const s = this._voiceSrc; this._voiceSrc = null; if (s) { try { s.stop(); } catch (e) { /* already ended */ } } }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = 0.6;
      // gentle limiter so stacked hits never clip
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(c.destination);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.connect(this.master);
      this.voiceBus = c.createGain(); this.voiceBus.connect(this.master);
      const n = c.sampleRate * 2, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this.roll = this._loop('lowpass', 420, 0.8);
      this.rail = this._loop('bandpass', 2600, 2.5);
      this._applyGains(true);
      this._decodeClips();
    }
    // iOS Safari leaves the context 'interrupted' (not 'suspended') after another app played audio
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    // iOS: play a silent buffer inside the gesture
    const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, 22050); s.connect(this.master); s.start(0);
  }
  _applyGains(now) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = now ? 0.001 : 0.08;
    this.sfxBus.gain.setTargetAtTime(this._sfx ? 1 : 0, t, k);
    this.musicBus.gain.setTargetAtTime(this._music ? (this.paused ? 0.12 : 0.42) : 0, t, k);
    this.voiceBus.gain.setTargetAtTime(this._sfx && this._voice ? 1.1 : 0, t, k);
  }
  setPaused(p) { this.paused = p; this._applyGains(); if (p) this.loops(0, false); }

  _loop(type, freq, q) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(this.sfxBus); s.start();
    return { f, g };
  }
  // continuous sounds: ball rolling on wood (speed 0..1) and riding a metal wire ramp
  loops(roll, onRail) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    this.roll.g.gain.setTargetAtTime(Math.min(0.1, roll * 0.1), t, 0.06);
    this.roll.f.frequency.setTargetAtTime(260 + roll * 520, t, 0.08);
    this.rail.g.gain.setTargetAtTime(onRail ? 0.11 : 0, t, onRail ? 0.03 : 0.08);
    if (onRail) this.rail.f.frequency.setTargetAtTime(2200 + Math.random() * 900, t, 0.05);
  }

  _ok(name, gap = 0.03) {
    if (!this._sfx || !this.ctx || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime;
    if (this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t; return true;
  }
  tone(type, f0, f1, dur, vol = 0.3, delay = 0, bus = this.sfxBus) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
  }
  noise(dur, vol = 0.3, freq = 1800, q = 1, delay = 0, type = 'bandpass', bus = this.sfxBus) {
    const c = this.ctx, t = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.02);
  }
  play(name, k = 1) {
    if (!this._ok(name, name === 'spin' ? 0.05 : name === 'bonusTick' ? 0.06 : 0.03)) return;
    const r = 0.94 + Math.random() * 0.12;   // slight pitch variation keeps repeats natural
    switch (name) {
      // mechanical: solenoid thunk + metal clack
      case 'flip': this.noise(0.05, 0.4, 900 * r, 2); this.tone('square', 150 * r, 55, 0.06, 0.14); this.noise(0.02, 0.2, 4200, 4, 0.01); break;
      case 'flipDown': this.noise(0.04, 0.13, 600 * r, 2); break;
      // flipper hits the ball: a short crack, brighter and louder for a stronger shot (k 0..1)
      case 'flipHit': this.noise(0.025, 0.1 + 0.2 * k, (2600 + 1600 * k) * r, 3); this.tone('triangle', (420 + 380 * k) * r, 160, 0.05, 0.05 + 0.09 * k); break;
      // ball caught on a held flipper: soft low thud
      case 'thud': this.noise(0.06, 0.08 + 0.12 * k, 320 * r, 1, 0, 'lowpass'); this.tone('sine', 95 * r, 50, 0.08, 0.06 + 0.08 * k); break;
      // the rails reopen: two soft chimes
      // the rails close for their rest: two soft falling notes
      case 'railClose': this.tone('sine', 880, 880, 0.08, 0.045 * k); this.tone('sine', 587, 587, 0.12, 0.045 * k, 0.08); break;
      case 'railOpen': this.tone('sine', 1320, 1320, 0.09, 0.05 * k); this.tone('sine', 1760, 1760, 0.12, 0.05 * k, 0.07); break;
      case 'wall': this.noise(0.03, Math.min(0.28, 0.05 + k * 0.1), 2400 * r, 3); break;
      case 'metal': this.tone('triangle', 1900 * r, 1500, 0.08, 0.06 + Math.min(0.1, k * 0.08)); this.noise(0.03, 0.1, 5000, 5); break;
      case 'bumper': this.tone('sawtooth', 330 * r, 90, 0.14, 0.22); this.noise(0.08, 0.28, 1200, 1.5); this.tone('sine', 60, 40, 0.12, 0.25); break;
      case 'sling': this.tone('square', 230 * r, 70, 0.1, 0.18); this.noise(0.06, 0.28, 2000 * r, 2); break;
      case 'target': this.tone('triangle', 880 * r, 660, 0.12, 0.25); this.noise(0.03, 0.15, 3000, 3); break;
      case 'targetLit': this.tone('triangle', 988, 988, 0.08, 0.2); this.tone('triangle', 1318, 1318, 0.14, 0.2, 0.07); break;
      case 'drop': this.noise(0.1, 0.32, 500, 1.2); this.tone('square', 180 * r, 50, 0.12, 0.15); break;
      case 'spin': this.tone('square', 1200 + Math.random() * 300, 900, 0.03, 0.06); break;
      case 'ramp': this.tone('sawtooth', 200, 900, 0.45, 0.13); this.noise(0.45, 0.12, 3000, 0.8); break;
      case 'rampDone': this.tone('square', 660, 660, 0.07, 0.14); this.tone('square', 990, 990, 0.12, 0.14, 0.07); break;
      case 'rampFail': this.tone('sawtooth', 400, 120, 0.3, 0.12); break;
      case 'launch': this.noise(0.25, 0.38, 700, 0.7); this.tone('sawtooth', 90, 300, 0.25, 0.15); this.noise(0.05, 0.3, 300, 1, 0, 'lowpass'); break;
      case 'lock': [220, 165, 110].forEach((f, i) => this.tone('sawtooth', f, f * 0.5, 0.35, 0.18, i * 0.18)); break;
      case 'jackpot': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.16, 0.14, i * 0.09)); this.noise(0.8, 0.15, 4000, 0.5, 0.4); this.tone('sine', 55, 30, 0.6, 0.35); break;
      case 'multiball': for (let i = 0; i < 8; i++) this.tone('sawtooth', 110 * (1 + (i % 4) * 0.25), 55, 0.3, 0.12, i * 0.14); this.noise(1.4, 0.25, 300, 0.6, 0, 'lowpass'); break;
      case 'drain': this.tone('sawtooth', 300, 40, 0.9, 0.2); this.noise(0.9, 0.2, 400, 0.5, 0, 'lowpass'); break;
      case 'save': this.tone('triangle', 660, 1320, 0.25, 0.2); break;
      case 'kickback': this.noise(0.2, 0.42, 300, 0.8); this.tone('square', 80, 300, 0.2, 0.2); this.tone('sine', 50, 30, 0.3, 0.35); break;
      case 'ready': [784, 988, 1175].forEach((f, i) => this.tone('triangle', f, f, 0.1, 0.16, i * 0.06)); break;
      case 'mult': [392, 523, 659].forEach((f, i) => this.tone('triangle', f, f, 0.14, 0.2, i * 0.08)); break;
      case 'combo': [440, 554, 659, 880].forEach((f, i) => this.tone('square', f, f * 1.01, 0.1, 0.13, i * 0.06)); break;
      // treasure hunt: a dig (higher with every find, k = 1..4), the last seconds, time up
      case 'dig': { const u = Math.pow(2, (k - 1) * 2 / 12); [523, 659, 880].forEach((f, i) => this.tone('square', f * u, f * u, 0.13, 0.14, i * 0.08)); this.noise(0.12, 0.25, 500, 0.8); break; }
      case 'tick': this.tone('square', 1250, 1100, 0.035, 0.1); this.noise(0.02, 0.12, 3500, 4); break;
      case 'huntEnd': [659, 523, 392].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.18, i * 0.12)); break;
      case 'nudge': this.noise(0.12, 0.32, 200, 0.7, 0, 'lowpass'); this.tone('sine', 70, 40, 0.12, 0.25); break;
      case 'tiltWarn': this.tone('square', 1500, 1500, 0.08, 0.12); this.tone('square', 1500, 1500, 0.08, 0.12, 0.12); break;
      case 'tilt': this.tone('sawtooth', 120, 40, 1.2, 0.25); this.tone('square', 1200, 1200, 0.5, 0.06); break;
      case 'rollover': this.tone('sine', 1500 * r, 1900, 0.06, 0.12); break;
      case 'bonusTick': this.tone('square', 1046 + k * 40, 1046 + k * 40, 0.05, 0.1); break;
      case 'bonusTotal': [523, 659, 784].forEach((f, i) => this.tone('square', f, f, 0.2, 0.13, i * 0.1)); break;
      case 'highscore': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.18, 0.13, i * 0.12)); break;
      case 'start': [196, 262, 330, 392].forEach((f, i) => this.tone('sawtooth', f, f * 1.01, 0.22, 0.14, i * 0.12)); break;
      case 'gameover': [392, 330, 262, 196, 131].forEach((f, i) => this.tone('sawtooth', f, f * 0.98, 0.35, 0.14, i * 0.22)); break;
      case 'ui': this.tone('triangle', 880, 1100, 0.05, 0.1); break;
      default: break;
    }
  }
  update(level) { this.music.update(level); }
}

// Generated background score: an original sea shanty in 6/8, D minor. `level`
// 0 = slow swell (menus), 1 = play, 2 = multiball (faster, with drums), -1 = off.
const SHANTY = [   // 8 bars x 6 eighths, MIDI notes (0 = rest)
  [74, 0, 74, 77, 76, 74], [81, 0, 77, 74, 0, 69], [72, 0, 72, 76, 74, 72], [79, 0, 76, 72, 0, 67],
  [74, 0, 74, 77, 76, 74], [81, 82, 81, 77, 0, 74], [76, 0, 77, 76, 73, 69], [74, 0, 0, 74, 0, 0]];
const SHANTY_CH = [[38, 3], [38, 3], [36, 4], [36, 4], [38, 3], [34, 4], [33, 4], [38, 3]];   // root, third
class Music {
  constructor(sfx) { this.s = sfx; this.next = 0; this.step = 0; this.level = 0; }
  update(level) {
    const s = this.s, c = s.ctx;
    if (!c || c.state !== 'running' || !s._music || level < 0) { this.next = 0; return; }
    this.level = level;
    const dur = level >= 2 ? 0.145 : level === 1 ? 0.185 : 0.3;   // one eighth
    if (!this.next || this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.2) { this.play(this.step, this.next, dur); this.step = (this.step + 1) % 96; this.next += dur; }
  }
  play(step, t, d) {
    const s = this.s, c = s.ctx, bus = s.musicBus, L = this.level, bar = Math.floor(step / 6) % 8, st = step % 6, second = step >= 48;
    const [root, third] = SHANTY_CH[bar];
    const osc = (type, f, dur, vol, cut = 0) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (cut) { const q = c.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = cut; o.connect(q); q.connect(g); } else o.connect(g);
      g.connect(bus); o.start(t); o.stop(t + dur + 0.05); return o;
    };
    const hit = (dur, vol, freq, type) => {
      const n = c.createBufferSource(); n.buffer = s.noiseBuf; const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq;
      const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(f); f.connect(g); g.connect(bus); n.start(t, Math.random()); n.stop(t + dur + 0.02);
    };
    // low swell under every bar
    if (st === 0) for (const iv of [0, 7]) osc('sawtooth', NOTE(root + 12 + iv), d * 6, 0.03, 420);
    if (L === 0) { if (st === 0) osc('triangle', NOTE(root), d * 5, 0.12); return; }
    // oom-pah: bass on 1 and 4, squeeze-box chord between
    if (st === 0) osc('triangle', NOTE(root), d * 2.2, 0.2); if (st === 3) osc('triangle', NOTE(root + 7 - 12 * (root > 36)), d * 2.2, 0.16);
    if (st === 2 || st === 5) for (const iv of [12, 12 + third, 19]) osc('sawtooth', NOTE(root + 12 + iv), d * 0.8, 0.013, 1400);
    // stomp and clap
    if (st === 0) { const k = osc('sine', 95, 0.18, 0.4); k.frequency.exponentialRampToValueAtTime(40, t + 0.16); }
    if (st === 3) hit(0.09, 0.13, 1500, 'bandpass');
    if (L >= 2) { hit(0.03, 0.05, 6500, 'highpass'); if (st === 3 || st === 5) osc('sine', 70, 0.14, 0.25); }
    // whistle tune: rests on the second pass during normal play so it does not wear out
    const n = SHANTY[bar][st];
    if (n && (L >= 2 || !second)) { osc('triangle', NOTE(n), d * 1.1, 0.05); osc('square', NOTE(n), d * 0.9, 0.009, 2200); }
  }
}
