// All sound is synthesized with Web Audio: a mechanical orrery, celesta and gongs.
class Sound {
  constructor() { this.ctx = null; this.sfx = true; this.music = true; this.mode = 'calm'; this.step = 0; this.next = 0; this.paused = true; this.last = {}; }
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const c = this.ctx = new A({ latencyHint: 'interactive' }), g = v => { const n = c.createGain(); n.gain.value = v; return n; }; this.master = g(CFG.audio.master); const cp = c.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 5; this.master.connect(cp); cp.connect(c.destination);
    this.out = g(CFG.audio.sfx); this.mus = g(CFG.audio.music); this.out.connect(this.master); this.mus.connect(this.master);
    const L = c.sampleRate * 2.2 | 0, ir = c.createBuffer(2, L, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3.2; } const rv = c.createConvolver(); rv.buffer = ir; this.rev = g(.3); this.rev.connect(rv); rv.connect(this.master);
    const N = c.sampleRate, nb = this.noise = c.createBuffer(1, N, N), d = nb.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; c.resume().catch(() => {});
  }
  get on() { return this.ctx && this.sfx && this.ctx.state === 'running'; }
  env(v, t, a, d, to, wet) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(to || this.out); if (wet) { const s = this.ctx.createGain(); s.gain.value = wet; g.connect(s); s.connect(this.rev); } return g; }
  osc(f, t, d, v, type = 'sine', f2 = 0, to, wet = 0, a = .002) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); o.connect(this.env(v, t, a, d, to, wet)); o.start(t); o.stop(t + a + d + .02); }
  bell(f, t, v, d = .9, to, wet = .5) { const c = this.ctx, o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(); o.frequency.value = f; m.frequency.value = f * 3.5; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(1, t + d * .5); m.connect(mg); mg.connect(o.frequency); o.connect(this.env(v, t, .002, d, to, wet)); o.start(t); m.start(t); o.stop(t + d + .05); m.stop(t + d + .05); }
  hiss(t, d, v, f, q = 1, type = 'bandpass', f2 = 0) { const s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(); s.buffer = this.noise; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q; s.connect(b); b.connect(this.env(v, t, .001, d)); s.start(t, Math.random() * .5); s.stop(t + d + .05); }
  arp(ns, gap, v, d = .7) { const t = this.ctx.currentTime; ns.forEach((n, i) => this.bell(hz(n), t + i * gap, v, d)); }
  play(e, p = {}) {
    if (!this.on) return; const t = this.ctx.currentTime, k = this.last[e] || 0, gap = { wall: .05, sling: .05, planet: .04, spin: .025, flipHit: .05 }[e] || 0; if (t - k < gap) return; this.last[e] = t;
    const v = Math.min(1, (p.imp || 500) / 900), S = {
      flip: () => { this.hiss(t, .035, .5, 1900, .8); this.osc(150, t, .06, .55, 'triangle', 62); }, unflip: () => this.hiss(t, .025, .16, 1100), flipHit: () => this.osc(230, t, .05, .28 * v, 'triangle', 120),
      wall: () => { this.hiss(t, .03, .28 * v, 2600, 2); this.osc(420, t, .035, .14 * v, 'triangle', 240); }, polaris: () => { this.osc(190, t, .16, .5, 'triangle', 420); this.bell(hz(74), t, .2); },
      planet: () => { const s = [62, 65, 69, 72, 74, 77, 81]; this.bell(hz(s[Math.random() * 7 | 0] + 12), t, .34, .8); this.osc(120, t, .08, .5, 'sine', 55); this.hiss(t, .02, .3, 3400); }, sling: () => { this.osc(210, t, .09, .5, 'triangle', 80); this.hiss(t, .04, .4, 2400); },
      sun: () => { if (p.soft) return; for (const [f, a] of [[110, .5], [163, .3], [277, .2], [440, .1]]) this.osc(f, t, 1.5, a * .8, 'sine', f * .985, null, .6); this.hiss(t, .05, .3, 900); }, spin: () => { this.hiss(t, .018, .3, 4200, 5); this.osc(1500, t, .02, .08, 'square'); }, spinHit: () => {},
      drop: () => { this.hiss(t, .06, .5, 1300, 1.5); this.osc(180, t, .07, .4, 'square', 90); this.bell(hz(74 + p.i * 3), t + .03, .3); }, target: () => { this.hiss(t, .04, .4, 1700); this.bell(hz(81), t, .25, .4); }, raise: () => this.hiss(t, .12, .22, 700, 1, 'bandpass', 1900),
      wellLit: () => this.arp([57, 64, 69, 76], .09, .28), wellIn: () => { this.osc(70, t, 1.5, .55, 'sine', 620, null, .5); this.hiss(t, 1.45, .3, 300, 2, 'bandpass', 4200); for (let i = 0; i < 9; i++) this.bell(hz(62 + i * 2), t + 1.4 * (1 - (1 - i / 9) ** 1.7), .16, .3); }, wellOut: () => { this.osc(60, t, .35, .9, 'triangle', 240); this.hiss(t, .3, .6, 700, .8, 'bandpass', 4200); this.arp([74, 81, 86], .05, .34); },
      wormOpen: () => { this.osc(330, t, .9, .22, 'sine', 90, null, .7); this.osc(333, t, .9, .22, 'sine', 700, null, .7); }, worm: () => { this.hiss(t, 1.3, .4, 500, 3, 'bandpass', 3800); this.osc(120, t, 1.2, .35, 'sine', 900, null, .7); this.arp([62, 69, 74, 81, 86, 93], .12, .24, 1); },
      lane: () => this.bell(hz(86), t, .24, .5), lanes: () => this.arp([74, 78, 81, 86], .07, .3), launch: () => { this.hiss(t, .28, .55, 500, .7, 'bandpass', 3200); this.osc(90, t, .14, .7, 'sine', 45); }, spawn: () => this.hiss(t, .08, .15, 900),
      shot: () => { const b = 69 + Math.min(12, (p.combo || 1) * 2); this.arp([b, b + 4, b + 7], .055, .28); }, combo: () => {}, rampIn: () => this.hiss(t, .45, .2, 700, 1.4, 'bandpass', 2600), rampOut: () => this.hiss(t, .06, .3, 1500, 2),
      scoop: () => { this.osc(300, t, .22, .5, 'sine', 70); this.hiss(t, .1, .3, 600); }, eject: () => { this.osc(80, t, .1, .7, 'triangle', 200); this.hiss(t, .06, .5, 1500); }, kickback: () => { this.osc(70, t, .2, .8, 'triangle', 300); this.hiss(t, .15, .5, 1200, 1, 'bandpass', 3500); },
      mission: () => this.arp([62, 69, 74, 77, 81], .1, .32, 1), missionStep: () => this.arp([81, 86], .08, .32), missionTick: () => {}, missionDone: () => this.arp([62, 66, 69, 74, 78, 81, 86, 90], .08, .36, 1.3), missionFail: () => { this.osc(220, t, .7, .3, 'triangle', 110, null, .4); this.osc(208, t + .15, .8, .3, 'triangle', 98, null, .4); },
      moon: () => this.arp([69, 76, 81, 88], .13, .3, 1.4), spot: () => this.bell(hz(88), t, .2), eclipseReady: () => { this.arp([62, 65, 68, 71, 74, 77, 80, 83], .09, .3, 1.4); this.osc(55, t, 2.4, .5, 'sawtooth', 82, null, .3, .6); },
      eclipse: () => { this.osc(36, t, 3.2, .95, 'sine', 30, null, .4, .02); this.hiss(t, 2.4, .5, 200, .7, 'lowpass', 2600); this.arp([50, 57, 62, 65, 69, 74, 77, 81, 86], .11, .3, 1.8); }, jackpot: () => { this.arp([74, 78, 81, 86, 90, 93], .06, .4, 1.1); this.osc(73, t, .5, .6, 'triangle', 146); },
      super: () => { this.arp([62, 69, 74, 78, 81, 86, 90, 93, 98], .06, .42, 1.8); this.osc(36, t, 1.6, .9, 'sine', 73); }, superLit: () => this.arp([86, 90, 86, 90, 93], .08, .3), wizReady: () => this.arp([62, 66, 69, 74, 78, 81, 86], .1, .35, 1.6), wiz: () => this.play('super'), wizHit: () => this.play('jackpot'), wizAll: () => this.play('super'),
      skill: () => this.arp([81, 85, 88, 93], .06, .4), saved: () => this.arp([69, 74, 78], .08, .32), drain: () => this.osc(260, t, .55, .4, 'triangle', 60, null, .3), bonus: () => this.arp([74, 69, 65, 62], .14, .3, 1), danger: () => this.osc(140, t, .25, .4, 'square', 120), tilt: () => this.osc(200, t, 1.3, .5, 'sawtooth', 38), nudge: () => this.osc(70, t, .1, .7, 'sine', 45),
      extraBall: () => this.arp([74, 74, 78, 81, 86], .1, .4), kickLit: () => this.arp([78, 83], .08, .28), obsLit: () => this.arp([74, 81], .1, .28), select: () => this.bell(hz(69), t, .1, .3), gameOver: () => this.arp([74, 72, 69, 65, 62, 57, 50], .2, .3, 1.8), ui: () => this.bell(hz(81), t, .16, .25), start: () => this.arp([62, 69, 74, 81], .09, .3),
    }[e]; if (S) S();
  }
  // A small generative music box. Called every frame; schedules a little ahead of time.
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return; this.mus.gain.setTargetAtTime(this.music && !this.paused ? CFG.audio.music : 0, c.currentTime, .15); if (!this.music || this.paused) { this.next = 0; return; }
    const M = { calm: [.2, [[50, 53, 57, 62], [46, 53, 58, 62], [41, 53, 57, 60], [48, 52, 55, 60]]], mission: [.155, [[50, 57, 62, 65], [48, 55, 60, 64], [46, 53, 58, 62], [45, 52, 57, 61]]], eclipse: [.125, [[38, 50, 57, 62], [39, 51, 58, 63], [38, 50, 56, 62], [36, 48, 55, 60]]], wiz: [.13, [[50, 57, 62, 66], [55, 59, 62, 67], [52, 59, 64, 67], [45, 57, 61, 64]]] }[this.mode];
    if (this.next < c.currentTime) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .18) {
      const s = this.step++, t = this.next, ch = M[1][(s >> 4) % 4], b = s & 15, hot = this.mode === 'eclipse' || this.mode === 'wiz', pat = [0, 2, 1, 3, 2, 1, 3, 2, 0, 3, 1, 2, 3, 1, 2, 1]; this.next += M[0];
      if (b % 2 === 0 || Math.random() < (hot ? .8 : .45)) this.bell(hz(ch[pat[b]] + 24 + (s >> 6 & 1 && b > 11 ? 12 : 0)), t, b % 4 ? .13 : .2, .75, this.mus, .35);
      if (b === 0 || b === 10 || hot && b % 4 === 0) this.osc(hz(ch[0] - 12), t, .5, .5, 'triangle', 0, this.mus, 0, .008); if (b === 0) for (const n of ch.slice(1)) this.osc(hz(n), t, M[0] * 17, .085, 'triangle', 0, this.mus, .3, .5);
      if (this.mode !== 'calm') { if (b % 8 === 0) this.osc(110, t, .16, .7, 'sine', 40, this.mus); if (hot && b % 8 === 4) this.osc(260, t, .1, .3, 'triangle', 130, this.mus); this.osc(5200, t, .02, b % 2 ? .02 : .045, 'square', 0, this.mus); }
    }
  }
}
const hz = n => 440 * 2 ** ((n - 69) / 12);
