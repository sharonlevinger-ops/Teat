// Music: one small synth and a song per era. Replaces the engine's music class (same interface: update(level)).
// level 0 = between balls, 1 = playing, 2 = mode running. A step is an eighth note; every song is 8 bars of 8 steps.
class {
  static SONGS = (() => {
    const main = {
      tempo: [.36, .215, .165],
      melody: [[69,0,72,76,0,75,76,0],[81,0,76,72,0,71,69,0],[77,0,74,77,81,0,77,74],[76,0,71,68,0,71,76,0],
        [81,83,84,0,83,81,76,0],[77,0,81,0,79,77,76,74],[76,0,80,0,83,80,76,71],[72,71,69,0,64,0,69,0]],
      bass: [[33,3],[33,3],[38,3],[28,4],[33,3],[29,4],[28,4],[33,3]],
      bassOn: '10010010', kick: '10010000', kick2: '00001001', snare: '00100010', tick: '11111111',
      arp: [12,19,24,'t',19,24,12,19], arpVol: .02, lead: ['triangle', .048, 1.2], lead2: ['square', .008, 1, 2000],
    };
    return {
      main,
      // PARADOX: the main theme, faster and a whole tone up
      paradox: { ...main, tempo: [.36, .15, .145], shift: 2, kick: '10101010', snare: '00100110' },
      // tribal drums and a low horn, E minor pentatonic
      jurassic: { tempo: [.36, .2, .175], swing: .12,
        melody: [[52,0,0,55,57,0,55,0],[52,0,0,0,50,0,47,0],[52,0,0,55,57,0,59,0],[62,0,59,0,57,0,55,0],
          [64,0,62,59,0,57,59,0],[57,0,55,52,0,50,52,0],[55,0,57,0,59,0,62,0],[52,0,0,0,40,0,52,0]],
        bass: [[28,3],[28,3],[28,3],[26,4],[28,3],[33,3],[31,4],[28,3]],
        bassOn: '10000010', kick: '10010010', tom: '01101101', shaker: '10101010', arp: null, lead: ['sawtooth', .05, 1.9, 720], lead2: ['triangle', .05, 1.6] },
      // Hijaz scale on E, frame drum in a maqsum pattern, a reed with vibrato
      egypt: { tempo: [.36, .19, .17],
        melody: [[64,65,68,0,69,68,65,64],[68,0,69,71,0,69,68,65],[71,0,72,71,69,68,69,0],[68,65,64,0,62,0,64,0],
          [76,0,74,72,71,0,72,71],[69,0,71,72,71,69,68,0],[69,68,65,68,65,64,62,65],[64,0,0,65,64,0,0,0]],
        bass: [[28,4],[28,4],[33,3],[28,4],[28,4],[33,3],[29,4],[28,4]],
        bassOn: '10001000', kick: '10001000', tek: '01010010', shaker: '10111011', drone: true, arp: null, lead: ['sawtooth', .046, 1.15, 1700], vibrato: 9, lead2: ['triangle', .03, 1] },
      // a gallop, twang and a whistle in D minor
      west: { tempo: [.36, .165, .15],
        melody: [[74,0,0,77,74,0,69,0],[0,0,72,0,74,0,0,0],[77,0,0,81,79,0,77,0],[76,0,72,0,69,0,0,0],
          [74,0,77,0,81,0,82,81],[79,0,77,0,74,0,0,0],[72,0,74,0,77,0,76,72],[74,0,0,0,69,0,74,0]],
        bass: [[38,3],[38,3],[34,4],[33,3],[38,3],[31,3],[36,4],[38,3]],
        bassOn: '10001000', hoof: '10111011', kick: '10001000', snare: '00100010', arp: [12,0,19,24,12,0,19,24], arpVol: .03, arpWave: 'triangle', lead: ['sine', .06, 1.7], vibrato: 14, lead2: ['triangle', .014, 1.2] },
      // brass band oom-pah in C; the first two bars are the old quarter chimes
      london: { tempo: [.36, .195, .165],
        melody: [[76,0,72,0,74,0,67,0],[67,0,74,0,76,0,72,0],[76,77,79,0,76,0,72,0],[74,0,71,0,67,0,0,0],
          [69,0,72,0,77,0,76,74],[72,0,76,0,79,0,76,0],[74,76,77,74,71,0,74,0],[72,0,67,0,72,0,0,0]],
        bass: [[36,4],[31,4],[36,4],[31,4],[29,4],[36,4],[31,4],[36,4]],
        bassOn: '10001000', stab: '00100010', kick: '10001000', snare: '00100011', tick: '10101010', bell: true, arp: null, lead: ['square', .03, 1.3, 1500], lead2: ['sawtooth', .014, 1.2, 1100] },
      // four on the floor, driving synth bass, A minor
      future: { tempo: [.36, .15, .135],
        melody: [[81,0,0,79,0,76,0,0],[72,0,74,0,76,0,0,0],[77,0,0,76,0,72,0,0],[79,0,77,0,76,0,74,0],
          [84,0,0,83,0,79,0,0],[76,0,79,0,81,0,0,0],[77,0,81,0,84,0,83,81],[79,0,0,76,0,0,74,0]],
        bass: [[33,3],[33,3],[29,4],[31,4],[33,3],[28,3],[29,4],[31,4]],
        bassOn: '11111111', bassWave: 'sawtooth', bassVol: .075, kick: '10101010', snare: '00100010', hat: '01010101', arp: [24,'T',31,36,31,'T',24,31], arpVol: .024, arpWave: 'square', lead: ['sawtooth', .03, 1.5, 2400], lead2: ['square', .012, 1.4, 2600] },
      // the end of time: a whole-tone music box over a heavy clock
      end: { tempo: [.36, .17, .15],
        melody: [[84,0,80,0,76,0,72,0],[82,0,78,0,74,0,70,0],[84,0,80,0,76,0,72,0],[70,72,74,76,78,80,82,84],
          [88,0,84,0,80,0,76,0],[86,0,82,0,78,0,74,0],[84,82,80,78,76,74,72,70],[72,0,0,0,60,0,0,0]],
        bass: [[36,4],[34,4],[36,4],[30,4],[32,4],[34,4],[30,4],[36,4]],
        bassOn: '10000000', kick: '10001000', tick: '11111111', tickVol: 2.4, drone: true, arp: [24,28,32,28,24,28,32,28], arpVol: .014, arpWave: 'sine', lead: ['sine', .06, 2.6], lead2: ['sine', .014, 1.4], bell: true },
    };
  })();

  constructor(sfx) { this.s = sfx; this.next = 0; this.step = 0; this.level = 0; this.song = 'main'; this.now = 'main'; }

  update(level) {
    const s = this.s, c = s.ctx;
    if (!c || c.state !== 'running' || !s._music || level < 0) { this.next = 0; return; }
    this.level = level;
    const songs = this.constructor.SONGS, want = songs[this.song] ? this.song : 'main';
    if (want !== this.now) { this.now = want; this.step = 0; }
    const d = songs[want].tempo[Math.min(2, level)];
    if (!this.next || this.next < c.currentTime) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .2) {
      const late = this.step % 2 ? (songs[want].swing || 0) * d : 0;
      this.play(songs[want], this.step, this.next + late, d);
      this.step = (this.step + 1) % 128; this.next += d;
    }
  }

  tone(type, hz, at, secs, vol, cut = 0, vib = 0) {
    const c = this.s.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = hz;
    g.gain.setValueAtTime(1e-4, at); g.gain.exponentialRampToValueAtTime(vol, at + .015); g.gain.exponentialRampToValueAtTime(1e-4, at + secs);
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); f.connect(g); } else o.connect(g);
    if (vib) { const l = c.createOscillator(), a = c.createGain(); l.frequency.value = 5.6; a.gain.value = vib * hz / 700; l.connect(a); a.connect(o.frequency); l.start(at); l.stop(at + secs + .05); }
    g.connect(this.s.musicBus); o.start(at); o.stop(at + secs + .05);
    return o;
  }

  noise(at, secs, vol, hz, type = 'bandpass') {
    const c = this.s.ctx, b = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    b.buffer = this.s.noiseBuf; f.type = type; f.frequency.value = hz;
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(1e-4, at + secs);
    b.connect(f); f.connect(g); g.connect(this.s.musicBus); b.start(at, Math.random()); b.stop(at + secs + .02);
  }

  drum(at, from, to, secs, vol) { this.tone('sine', from, at, secs, vol).frequency.exponentialRampToValueAtTime(to, at + secs * .75); }

  play(S, step, at, d) {
    const hz = n => 440 * 2 ** ((n + (S.shift || 0) - 69) / 12), on = p => p && p[k] === '1';
    const bar = Math.floor(step / 8) % 8, k = step % 8, hot = this.level >= 2, [root, third] = S.bass[bar];
    if (k === 0) for (const n of S.drone ? [0, 7, 12] : [0, 7]) this.tone('sawtooth', hz(root + 12 + n), at, d * 8, .028, 380);
    if (this.level === 0) { if (k === 0) this.tone('triangle', hz(root + 12), at, d * 7, .1); return; }
    // bass and drums
    if (on(S.bassOn)) this.tone(S.bassWave || 'triangle', hz(root + (k === 3 || k === 4 ? 7 * !S.bassWave : 0) + 12 * (root < 30)), at, d * (S.bassWave ? .8 : 1.8), S.bassVol || .18, S.bassWave ? 620 : 0);
    if (on(S.kick) || hot && on(S.kick2)) this.drum(at, 110, 48, .2, k ? .24 : .36);
    if (on(S.tom)) this.drum(at, k % 3 ? 165 : 120, k % 3 ? 88 : 62, .2, .2);
    if (on(S.snare)) this.noise(at, .06, .075, 2300);
    if (on(S.tek)) { this.noise(at, .05, .11, 3300); this.tone('triangle', 740, at, .05, .05); }
    if (on(S.hoof)) this.noise(at, .035, k % 4 ? .1 : .16, k % 4 === 3 ? 1500 : 1100);
    if (on(S.shaker)) this.noise(at, .045, .03, 6200, 'highpass');
    if (on(S.hat) || hot && on('11111111')) this.noise(at, .03, .04, 6500, 'highpass');
    if (on(S.tick)) this.noise(at, .02, (k % 2 ? .03 : .055) * (S.tickVol || 1), k % 2 ? 5200 : 3900);
    if (on(S.stab)) for (const n of [12, 12 + third, 19]) this.tone('sawtooth', hz(root + 12 + n), at, d * .8, .02, 1300);
    if (S.bell && k === 0 && bar % 4 === 0) for (const [m, v] of [[1, .07], [2.76, .025]]) this.tone('sine', hz(root + 24) * m, at, 2.2, v);
    // harmony
    if (S.arp) { let n = S.arp[k]; n = n === 't' ? 24 + third : n === 'T' ? 24 + third : k === 6 && S.arp.includes('t') ? 12 + third : n; if (n) this.tone(S.arpWave || 'sawtooth', hz(root + 12 + n), at, d * 1.5, S.arpVol, 1700).detune.value = 4; }
    if (hot && k === 0 && !S.stab) for (const n of [24, 24 + third, 31]) this.tone('sawtooth', hz(root + n), at, d * 3, .014, 1100);
    // melody: always inside a mode, every other round while just playing
    const m = S.melody[bar][k];
    if (m && (hot || step < 64)) for (const [type, vol, len, cut] of [S.lead, S.lead2]) this.tone(type, hz(m), at, d * len, vol, cut, S.vibrato);
  }
}
