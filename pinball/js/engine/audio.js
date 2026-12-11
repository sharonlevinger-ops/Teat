// Tiny synthesized sound effects (no audio files). Unlocked on first touch.
// profile: 'classic' (Dragon & Castle), 'cyber' (Neon Grid) or 'band' (Music Stage) picks the effect set and the music.
export class Sfx {
  constructor() { this.ctx = null; this.enabled = true; this.musicOn = true; }

  /** Master sound switch: mutes effects, music, the ramp rumble and any voice line right away. */
  setEnabled(val) {
    this.enabled = !!val;
    this._fadeMusic();
    if (!this.enabled) {
      this.stopVoice();
      if (this._roll && this.ctx) {
        const g = this._roll.g.gain, t = this.ctx.currentTime;
        g.cancelScheduledValues(t); g.setValueAtTime(0, t);
      }
    }
  }
  stopVoice() {
    if (this._voiceSrc) { try { this._voiceSrc.stop(); } catch (e) { /* ignore */ } this._voiceSrc = null; }
  }
  unlock() {
    // iOS reports 'interrupted' (not 'suspended') after a call, Siri or the app going to the background
    if (this.ctx) { if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume().catch?.(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      if (this.profile === 'band' && this.ctx.createDynamicsCompressor) {
        // band set: a limiter before the speakers, so a burst of record hits over the music never clips
        const L = this.limiter = this.ctx.createDynamicsCompressor();
        L.threshold.value = -10; L.knee.value = 0; L.ratio.value = 12; L.attack.value = 0.003; L.release.value = 0.15;
        this.master.connect(L); L.connect(this.ctx.destination);
      } else this.master.connect(this.ctx.destination);
      const b = this.ctx.createBuffer(1, 1, 22050); // iOS unlock
      const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.master); s.start(0);
    } catch (e) { this.ctx = null; }
    this._decodeClips();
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
    // noise bursts are cached per length (a bumper storm used to allocate a new buffer per hit)
    const cache = this._noiseBufs || (this._noiseBufs = new Map()), key = Math.round(dur * 1000);
    let buf = cache.get(key);
    if (!buf) {
      const n = Math.floor(this.ctx.sampleRate * dur);
      buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      cache.set(key, buf);
    }
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start();
  }
  play(name, d) {
    if (this.profile === 'cyber') { this._playCyber(name); return; }
    if (this.profile === 'band') { this._playBand(name, d); return; }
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
      case 'clack': this._noise(0.04, 0.25, 3200); this._tone('square', 900, 500, 0.03, 0.06); break; // ball onto a ramp
      case 'land': this._tone('sine', 120, 60, 0.12, 0.3, 0.02); this._noise(0.05, 0.18, 700); break;  // ball drops back onto the playfield
    }
  }

  // A filtered note on the effects bus (guitar plucks, brass, keys for the 'band' set).
  _fx(type, f, dur, vol, { delay = 0, cutoff = 2000, q = 1, f1 = null, attack = 0.004 } = {}) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), fl = this.ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    fl.type = 'lowpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(cutoff, t); fl.frequency.exponentialRampToValueAtTime(Math.max(200, cutoff * 0.3), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // Music set (Music Stage): every hit is an instrument. The records play a chord stab each,
  // the keys play a pentatonic note by position, slings are snares, the band targets are sax and drums.
  _playBand(name, d = {}) {
    const id = d?.id || '';
    // records and slings: each hit a little different (±4% pitch), harder hits louder (0.75x .. 1.25x)
    const hit = (name === 'bumper' || name === 'sling') && Number.isFinite(d?.impact);
    const pk = hit ? 0.96 + Math.random() * 0.08 : 1;
    const vk = hit ? 0.75 + 0.5 * Math.min(1, Math.max(0, (d.impact - 150) / 1200)) : 1;
    const fx = (type, f, dur, vol, o) => this._fx(type, f * pk, dur, vol * vk, o && o.f1 ? { ...o, f1: o.f1 * pk } : o);
    switch (name) {
      case 'flipper': this._noise(0.03, 0.28, 1300); this._fx('sawtooth', 82.4, 0.05, 0.07, { cutoff: 600 }); break; // muted chuck
      case 'bumper': {
        // rock: power chord stab | jazz: vibraphone | pop: synth pluck
        if (id === 'rock') { for (const f of [164.8, 246.9, 329.6]) fx('sawtooth', f, 0.22, 0.07, { cutoff: 1800, q: 2 }); this._noise(0.03, 0.1, 2500); }
        else if (id === 'jazz') { fx('sine', 880, 0.5, 0.16); fx('sine', 2640, 0.25, 0.05); fx('sine', 1318.5, 0.4, 0.06, { delay: 0.02 }); }
        else { fx('square', 1046.5, 0.12, 0.08, { cutoff: 3500 }); fx('square', 1568, 0.1, 0.05, { delay: 0.06, cutoff: 3500 }); }
        break;
      }
      case 'sling': this._noise(0.09, 0.32, 1900); fx('triangle', 220, 0.06, 0.1, { f1: 140 }); break; // snare
      case 'drop': this._fx('sine', 160, 0.2, 0.3, { f1: 70 }); break;
      case 'standup':
        if (id === 'drums') { this._fx('sine', 170, 0.25, 0.4, { f1: 80 }); this._fx('sine', 120, 0.3, 0.3, { f1: 60, delay: 0.09 }); this._noise(0.05, 0.15, 900); }
        else { this._fx('sawtooth', 311, 0.28, 0.12, { cutoff: 1400, q: 3, attack: 0.03 }); this._fx('sawtooth', 392, 0.24, 0.1, { cutoff: 1600, q: 3, attack: 0.03, delay: 0.12 }); } // sax blip
        break;
      case 'lane': {
        // keys: C D E G A (pentatonic) by key; the bonus rows (no id) climb the same scale
        const scale = [523.3, 587.3, 659.3, 784, 880], i = /^K(\d)$/.test(id) ? +id[1] - 1 : (this._laneStep = ((this._laneStep ?? -1) + 1) % 5);
        this._fx('triangle', scale[i], 0.45, 0.16, { cutoff: 4000 }); this._fx('sine', scale[i] * 2, 0.25, 0.05);
        break;
      }
      case 'launch': this._fx('sawtooth', 82.4, 0.35, 0.12, { f1: 330, cutoff: 1500, q: 3 }); this._noise(0.15, 0.15, 900); break; // guitar slide
      case 'ramp': [329.6, 392, 493.9, 659.3].forEach((f, i) => this._fx('sawtooth', f, 0.16, 0.08, { delay: i * 0.06, cutoff: 2600, q: 2 })); break;
      case 'saucer': this._fx('sine', 82.4, 0.4, 0.4, { f1: 60 }); break;
      case 'big': [[261.6, 329.6, 392], [349.2, 440, 523.3]].forEach((ch, k) => ch.forEach((f) => this._fx('sawtooth', f, 0.3, 0.06, { delay: k * 0.16, cutoff: 2200, q: 2, attack: 0.02 }))); break; // brass hit
      case 'drain': [[311, 293.7], [293.7, 277.2], [277.2, 207.7]].forEach(([a, b], i) => this._fx('sawtooth', a, i === 2 ? 0.8 : 0.3, 0.12, { f1: b, delay: i * 0.34, cutoff: 900, q: 4, attack: 0.04 })); break; // sad trombone
      case 'nudge': this._noise(0.08, 0.3, 200); break;
      case 'tilt': this._fx('sawtooth', 110, 0.9, 0.18, { cutoff: 3000, q: 8 }); this._fx('square', 116.5, 0.9, 0.08); break; // feedback
      case 'wall': this._noise(0.025, 0.07, 1500); break;
      case 'clack': this._noise(0.03, 0.22, 4200); this._fx('square', 1800, 0.03, 0.04); break; // rim click
      case 'land': this._fx('sine', 130, 0.14, 0.32, { f1: 45, delay: 0.02 }); break; // kick
    }
  }

  // Futuristic set (Neon Grid): electric clicks, zaps, lasers and power-downs.
  _playCyber(name) {
    switch (name) {
      case 'flipper': this._noise(0.035, 0.3, 1600); this._tone('sine', 190, 80, 0.06, 0.14); break;
      case 'bumper': this._tone('square', 900, 220, 0.09, 0.16); this._tone('triangle', 1800, 450, 0.07, 0.12); this._noise(0.03, 0.12, 4000); break;
      case 'sling': this._tone('sawtooth', 1300, 280, 0.07, 0.12); break;
      case 'drop': this._tone('square', 620, 140, 0.13, 0.14); this._noise(0.05, 0.12, 900); break;
      case 'standup': this._tone('square', 1320, 1320, 0.05, 0.1); this._tone('square', 1760, 1760, 0.06, 0.1, 0.05); break;
      case 'lane': this._tone('sine', 1046, 1046, 0.05, 0.14); this._tone('sine', 1568, 1568, 0.07, 0.14, 0.05); break;
      case 'launch': this._tone('sawtooth', 110, 880, 0.28, 0.12); this._noise(0.2, 0.22, 1400); break;
      case 'ramp': [0, 0.06, 0.12].forEach((d, i) => this._tone('square', [1046, 1318, 1568][i], [1046, 1318, 1568][i] * 1.02, 0.08, 0.1, d)); break;
      case 'saucer': this._tone('sine', 110, 45, 0.35, 0.35); break;
      case 'big': [0, 0.08, 0.16, 0.24].forEach((d, i) => { const f = [440, 554, 659, 880][i]; this._tone('sawtooth', f, f, 0.14, 0.08, d); this._tone('square', f * 2, f * 2, 0.1, 0.05, d); }); break;
      case 'drain': this._tone('sawtooth', 900, 50, 0.9, 0.18); this._tone('square', 450, 30, 0.9, 0.06); break;
      case 'nudge': this._noise(0.08, 0.3, 180); break;
      case 'tilt': this._tone('square', 92, 88, 0.9, 0.22); this._tone('square', 138, 130, 0.9, 0.12); break;
      case 'wall': this._noise(0.025, 0.07, 2600); break;
      case 'clack': this._noise(0.03, 0.22, 5000); this._tone('square', 2400, 1200, 0.03, 0.05); break;
      case 'land': this._tone('sine', 140, 50, 0.12, 0.3, 0.02); this._noise(0.04, 0.14, 1200); break;
    }
  }

  // ---------- background music: a small generative loop (no files) ----------
  // intensity 0 = exploring, 1 = battle / multiball, 2 = wizard mode
  startMusic() {
    if (!this.ctx || this._musicTimer) return;
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = 0.0;
    this.musicBus.connect(this.master);
    this.intensity = this.intensity || 0;
    this._step = 0;
    this._next = this.ctx.currentTime + 0.1;
    this._musicTimer = setInterval(() => this._schedule(), 30);
    this._fadeMusic();
  }
  stopMusic() {
    clearInterval(this._musicTimer); this._musicTimer = null;
    if (this.musicBus) { try { this.musicBus.disconnect(); } catch (e) { /* ignore */ } this.musicBus = null; }
  }
  setIntensity(n) { this.intensity = n; }
  /** Pause menu: the music fades out and stops scheduling notes, then picks up again on resume. */
  setMusicPaused(p) {
    p = !!p; if (p === !!this.musicPaused) return;
    this.musicPaused = p;
    if (!p && this.ctx) this._next = this.ctx.currentTime + 0.1;
    this._fadeMusic();
  }
  _fadeMusic() {
    if (!this.musicBus) return;
    const v = this.musicOn && this.enabled && !this.musicPaused ? 0.55 : 0, t = this.ctx.currentTime;
    this.musicBus.gain.cancelScheduledValues(t); // drop a pending un-duck that would bring it back
    this.musicBus.gain.setTargetAtTime(v, t, v ? 0.4 : 0.08);
  }
  set musicEnabled(v) { this.musicOn = v; this._fadeMusic(); }
  get musicEnabled() { return !!this.musicOn; }
  _note(type, f, t, dur, vol) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  _hat(t, vol) {
    const n = Math.floor(this.ctx.sampleRate * 0.04);
    if (!this._hatBuf) {
      this._hatBuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this._hatBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    }
    const src = this.ctx.createBufferSource(); src.buffer = this._hatBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.musicBus); src.start(t);
  }
  // a note through a low-pass filter (synth bass / arps)
  _synth(type, f, t, dur, vol, cutoff = 1200, q = 4) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(), fl = this.ctx.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(f, t);
    fl.type = 'lowpass'; fl.Q.value = q;
    fl.frequency.setValueAtTime(cutoff * 2.2, t); fl.frequency.exponentialRampToValueAtTime(cutoff * 0.5, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(fl); fl.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  _kick(t, vol) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    o.connect(g); g.connect(this.musicBus); o.start(t); o.stop(t + 0.3);
  }
  _snare(t, vol) {
    if (!this._snareBuf) {
      const n = Math.floor(this.ctx.sampleRate * 0.18);
      this._snareBuf = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      const d = this._snareBuf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.2);
    }
    const src = this.ctx.createBufferSource(); src.buffer = this._snareBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1900; f.Q.value = 0.8;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.musicBus); src.start(t);
  }
  // Synthwave loop in A minor (Am - F - C - G): pulsing bass, drums from intensity 1, arpeggios, a pad.
  _scheduleCyber() {
    const I = this.intensity || 0;
    const bpm = [100, 118, 132][I], step = 60 / bpm / 4; // sixteenth notes
    const roots = [55.0, 43.65, 65.41, 49.0];
    const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [261.6, 329.6, 392], [196, 246.9, 293.7]];
    while (this._next < this.ctx.currentTime + 0.15) {
      const t = this._next, i = this._step % 16, bar = Math.floor(this._step / 16) % 4;
      if (i % 2 === 0) this._synth('sawtooth', roots[bar] * (i % 4 === 2 ? 2 : 1), t, step * 1.8, 0.11, 380 + I * 160, 6);
      if (i % 4 === 0) this._kick(t, I > 0 ? 0.42 : (i === 0 ? 0.3 : 0));
      if (I > 0 && (i === 4 || i === 12)) this._snare(t, 0.16);
      if (I > 0 && i % 2 === 1) this._hat(t, 0.07);
      if (I === 0 && i % 4 === 2) this._hat(t, 0.04);
      if (i === 0) for (const f of chords[bar]) this._synth('sawtooth', f, t, step * 15.5, 0.022, 900, 1);
      if (I > 0) { const c = chords[bar]; this._synth('square', c[[0, 1, 2, 1][i % 4]] * (I === 2 ? 4 : 2), t, step * 0.9, I === 2 ? 0.035 : 0.025, 2400, 2); }
      else if (i % 4 === 0) { const c = chords[bar]; this._synth('triangle', c[(i >> 2) % 3] * 2, t, step * 3, 0.03, 2000, 1); }
      this._next += step;
      this._step++;
    }
  }
  // Funk-rock groove in E minor (Em7 - A7 - Cmaj7 - B7): syncopated bass, drums, electric piano;
  // a guitar lick on top in multiball and a faster, brighter band in World Tour.
  _scheduleBand() {
    const I = this.intensity || 0;
    const bpm = [96, 112, 126][I], step = 60 / bpm / 4; // sixteenth notes
    const roots = [82.41, 110, 65.41, 61.74];
    const chords = [[329.6, 392, 493.9, 587.3], [277.2, 329.6, 392, 554.4], [329.6, 392, 493.9, 523.3], [311.1, 370, 440, 493.9]];
    const bass = [0, -1, -1, 1, -1, -1, 0, -1, 2, -1, 0, -1, -1, 1, -1, 3]; // 0 root, 1 octave, 2 fifth, 3 seventh
    const lick = [659.3, 587.3, 493.9, 587.3, 440, 493.9, 392, 329.6];
    while (this._next < this.ctx.currentTime + 0.15) {
      const t = this._next, i = this._step % 16, bar = Math.floor(this._step / 16) % 4;
      const bn = bass[i];
      if (bn >= 0) this._synth('sawtooth', roots[bar] * [1, 2, 1.5, 1.782][bn], t, step * 1.6, 0.12, 500 + I * 150, 5);
      if (i === 0 || i === 10 || (I > 0 && i === 7)) this._kick(t, 0.36);
      if (i === 4 || i === 12) this._snare(t, I > 0 ? 0.18 : 0.12);
      if (i % 2 === 0) this._hat(t, i % 4 === 2 ? 0.07 : 0.04);
      if (I > 0 && i % 2 === 1) this._hat(t, 0.03);
      // electric piano: chord on the off-beats (stabs)
      if (i === 2 || i === 6 || i === 11 || (I === 0 && i === 14)) for (const f of chords[bar]) this._synth('triangle', f, t, step * 1.8, 0.02, 2600, 1);
      if (i === 0) for (const f of chords[bar]) this._synth('sine', f / 2, t, step * 15, 0.02, 1200, 1); // pad
      if (I > 0 && i % 2 === 0) { const k = (this._step >> 1) % 8; if (I === 2 || bar % 2 === 1) this._synth('square', lick[k] * (I === 2 ? 2 : 1), t, step * 1.6, 0.022, 3000, 2); }
      this._next += step;
      this._step++;
    }
  }
  _schedule() {
    if (!this.musicBus || this.ctx.state !== 'running' || this.musicPaused) return;
    if (this.profile === 'cyber') { this._scheduleCyber(); return; }
    if (this.profile === 'band') { this._scheduleBand(); return; }
    const I = this.intensity || 0;
    const bpm = [92, 124, 140][I], step = 60 / bpm / 2; // eighth notes
    // D minor: Dm - Bb - C - A
    const roots = [73.42, 58.27, 65.41, 55.0];
    const chords = [[293.7, 349.2, 440], [233.1, 293.7, 349.2], [261.6, 329.6, 392], [220, 277.2, 329.6]];
    while (this._next < this.ctx.currentTime + 0.15) {
      const t = this._next, i = this._step % 16, bar = Math.floor(this._step / 16) % 4;
      if (i % 2 === 0 || I > 0) this._note('triangle', roots[bar] * (i % 4 === 2 && I > 0 ? 2 : 1), t, step * 1.6, 0.16);
      if (i % 8 === 0) this._note('sine', 55, t, 0.25, 0.32); // drum
      if (I > 0 && i % 8 === 4) this._hat(t, 0.25);
      if (I > 0 && i % 2 === 1) this._hat(t, 0.08);
      if (i === 0) for (const f of chords[bar]) this._note('sine', f / 2, t, step * 15, 0.035); // pad
      if (I === 2 || (I === 1 && i % 2 === 0)) this._note('square', chords[bar][(i >> (I === 2 ? 0 : 1)) % 3] * 2, t, step * 0.9, 0.025);
      this._next += step;
      this._step++;
    }
  }

  // ---------- recorded clips (voice callouts) ----------
  /** Fetch clips now; they are decoded once the audio context exists. */
  preloadClips(map) {
    this._clipData = this._clipData || {};
    this.clips = this.clips || {};
    for (const [key, url] of Object.entries(map)) {
      fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((buf) => { if (buf) { this._clipData[key] = buf; this._decodeClips(); } }).catch(() => {});
    }
  }
  _decodeClips() {
    if (!this.ctx || !this._clipData) return;
    for (const [key, buf] of Object.entries(this._clipData)) {
      delete this._clipData[key];
      const done = (audio) => { this.clips[key] = audio; };
      try {
        const p = this.ctx.decodeAudioData(buf, done, () => {});
        if (p && p.catch) p.catch(() => {});
      } catch (e) { /* ignore */ }
    }
  }
  hasClip(key) { return !!this.clips?.[key]; }
  /** A recorded effect (preloaded as 'sfx:<name>'): unlike voice clips it never cuts the announcer or ducks the music. */
  sample(name, vol = 0.8, delay = 0) {
    const buf = this.clips?.['sfx:' + name];
    if (!this.ctx || !this.enabled || !buf) return false;
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buf; g.gain.value = vol;
    src.connect(g); g.connect(this.master);
    src.start(this.ctx.currentTime + delay);
    return true;
  }
  playClip(key, vol = 1) {
    const buf = this.clips?.[key];
    if (!this.ctx || !this.enabled || !buf) return false;
    this.stopVoice();
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buf; g.gain.value = vol;
    src.connect(g); g.connect(this.master);
    src.start();
    this._voiceSrc = src;
    src.onended = () => { if (this._voiceSrc === src) this._voiceSrc = null; };
    // duck the music under the announcer
    if (this.musicBus && this.musicOn && !this.musicPaused) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      this.musicBus.gain.setTargetAtTime(0.18, t, 0.05);
      this.musicBus.gain.setTargetAtTime(0.55, t + buf.duration, 0.3);
    }
    return true;
  }

  // ---------- rolling rumble while a ball rides a ramp ----------
  roll(speed) {
    if (!this.ctx) return;
    if (!this._roll) {
      const n = this.ctx.sampleRate * 1.5, buf = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < n; i++) { last = last * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = last * 6; }
      const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 400;
      const g = this.ctx.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
      this._roll = { f, g };
    }
    // called every frame: only schedule automation when the target really changes (Safari keeps
    // every scheduled event on the timeline, 60 a second added up)
    const on = speed > 0 && this.enabled, gain = on ? Math.min(0.5, 0.15 + speed / 3000) : 0;
    const last = this._rollLast;
    if (last && Math.abs(last.gain - gain) < 0.01 && Math.abs(last.speed - speed) < 25) return;
    this._rollLast = { gain, speed };
    const t = this.ctx.currentTime;
    this._roll.g.gain.cancelScheduledValues(t);
    this._roll.g.gain.setTargetAtTime(gain, t, on ? 0.03 : 0.08);
    if (on) { this._roll.f.frequency.cancelScheduledValues(t); this._roll.f.frequency.setTargetAtTime(220 + speed * 0.55, t, 0.05); }
  }
}
