// All sound is synthesised here: effects are short recipes, music is composed as it plays.
const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);
const SCALES = {
  fern: { root: 50, notes: [0, 2, 3, 7, 9], bpm: 76, wave: 'triangle' }, salt: { root: 52, notes: [0, 2, 4, 6, 9], bpm: 66, wave: 'sine' },
  rime: { root: 57, notes: [0, 2, 3, 7, 10], bpm: 60, wave: 'sine' }, ember: { root: 48, notes: [0, 1, 5, 7, 8], bpm: 80, wave: 'triangle' },
  night: { root: 45, notes: [0, 2, 3, 5, 10], bpm: 56, wave: 'sine' }, cave: { root: 41, notes: [0, 3, 5, 6, 10], bpm: 52, wave: 'sine' },
  fen: { root: 53, notes: [0, 2, 5, 7, 11], bpm: 58, wave: 'sine' }, archive: { root: 47, notes: [0, 1, 3, 6, 8], bpm: 70, wave: 'triangle' },
  kiln: { root: 38, notes: [0, 1, 4, 5, 8], bpm: 92, wave: 'sawtooth' }, sky: { root: 60, notes: [0, 2, 4, 7, 11], bpm: 64, wave: 'sine' },
  boss: { root: 40, notes: [0, 2, 3, 7, 8], bpm: 138, wave: 'sawtooth', drive: true }, title: { root: 50, notes: [0, 2, 3, 7, 9], bpm: 62, wave: 'triangle' },
};
export class Audio {
  constructor(settings) { this.set = settings; this.ctx = null; this.mode = 'title'; this.step = 0; this.next = 0; this.last = {}; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    try {
      const c = (this.ctx = new C());
      this.master = c.createDynamicsCompressor(); this.master.connect(c.destination);
      this.sfx = c.createGain(); this.sfx.connect(this.master);
      this.mus = c.createGain(); this.mus.connect(this.master);
      const d = c.createDelay(1); d.delayTime.value = 0.38; const f = c.createGain(); f.gain.value = 0.34; const w = c.createGain(); w.gain.value = 0.5;
      this.echo = d; d.connect(f); f.connect(d); d.connect(w); w.connect(this.mus);
      const b = c.createBuffer(1, c.sampleRate, c.sampleRate), q = b.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1; this.noiseBuf = b;
      this.volume();
      this.timer = setInterval(() => this.compose(), 120);
    } catch { this.ctx = null; }
  }
  volume() { if (!this.ctx) return; this.sfx.gain.value = this.set.sound * 0.5; this.mus.gain.value = this.set.music * 0.34; }
  tone(f0, f1, t, type = 'square', vol = 0.3, when = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), at = c.currentTime + when;
    o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + t);
    g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + t); o.connect(g); g.connect(this.sfx); o.start(at); o.stop(at + t + 0.02);
  }
  noise(freq, t, vol = 0.3, type = 'lowpass', q = 1, when = 0) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), at = c.currentTime + when;
    s.buffer = this.noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(0.001, at + t);
    s.connect(f); f.connect(g); g.connect(this.sfx); s.start(at, Math.random() * 0.5); s.stop(at + t + 0.02);
  }
  play(name, gap = 40) {
    if (!this.ctx || !this.set.sound) return;
    const now = performance.now();
    if (now - (this.last[name] || 0) < gap) return;
    this.last[name] = now;
    const r = 0.94 + Math.random() * 0.12, S = {
      dig: () => this.noise(700 * r, 0.07, 0.35), rock: () => { this.noise(1900 * r, 0.06, 0.28, 'bandpass', 2); this.tone(240 * r, 120, 0.05, 'triangle', 0.2); },
      ore: () => { this.tone(900 * r, 700, 0.09, 'triangle', 0.22); this.noise(2400, 0.05, 0.2, 'bandpass', 3); }, wood: () => this.tone(190 * r, 90, 0.09, 'triangle', 0.4), break: () => this.noise(480 * r, 0.14, 0.45),
      place: () => this.tone(260 * r, 180, 0.06, 'triangle', 0.35), swing: () => this.noise(1300 * r, 0.1, 0.14, 'bandpass', 1.4), shoot: () => { this.tone(620 * r, 210, 0.1, 'triangle', 0.25); this.noise(2600, 0.05, 0.12, 'highpass'); },
      cast: () => { this.tone(520 * r, 980, 0.16, 'sine', 0.25); this.tone(780 * r, 1470, 0.16, 'sine', 0.1); }, hit: () => { this.noise(900 * r, 0.08, 0.34); this.tone(170 * r, 70, 0.1, 'square', 0.16); }, crit: () => { this.tone(1200, 420, 0.13, 'square', 0.18); this.noise(1600, 0.1, 0.4); },
      hurt: () => { this.tone(300 * r, 95, 0.2, 'sawtooth', 0.25); this.noise(600, 0.1, 0.25); }, kill: () => { this.tone(420 * r, 50, 0.24, 'square', 0.18); this.noise(500, 0.18, 0.3); }, block: () => { this.tone(1500 * r, 1100, 0.1, 'triangle', 0.3); this.tone(2250 * r, 1700, 0.07, 'sine', 0.15); },
      jump: () => this.tone(230 * r, 420, 0.1, 'triangle', 0.16), pick: () => this.tone(680 * r, 1020, 0.06, 'sine', 0.18), coin: () => { this.tone(1180, 1180, 0.05, 'square', 0.08); this.tone(1570, 1570, 0.1, 'square', 0.08, 0.05); },
      snuff: () => this.noise(3400, 0.35, 0.22, 'highpass'), light: () => { this.noise(1800, 0.14, 0.12, 'bandpass'); this.tone(330, 660, 0.2, 'sine', 0.16); }, boom: () => { this.tone(110, 28, 0.55, 'sine', 0.8); this.noise(420, 0.5, 0.7); }, zap: () => { this.tone(1800, 200, 0.12, 'sawtooth', 0.16); this.noise(5000, 0.09, 0.2, 'highpass'); },
      roar: () => { this.tone(130, 46, 0.9, 'sawtooth', 0.45); this.tone(97, 38, 1, 'square', 0.25); this.noise(300, 0.8, 0.3); }, splash: () => this.noise(1100 * r, 0.24, 0.25, 'bandpass', 0.7), click: () => this.tone(520, 480, 0.03, 'square', 0.08), craft: () => { this.tone(420, 420, 0.05, 'triangle', 0.25); this.tone(630, 630, 0.09, 'triangle', 0.25, 0.06); },
      eat: () => { this.noise(900, 0.06, 0.25); this.noise(700, 0.06, 0.25, 'lowpass', 1, 0.1); }, flare: () => { this.tone(220, 1320, 0.4, 'sine', 0.3); this.noise(2400, 0.4, 0.25, 'bandpass'); }, dash: () => this.noise(1900, 0.13, 0.25, 'bandpass'), warp: () => { this.tone(300, 1200, 0.5, 'sine', 0.25); this.tone(1200, 300, 0.5, 'sine', 0.18, 0.2); },
      goal: () => [0, 4, 7, 12].forEach((n, i) => this.tone(NOTE(69 + n), NOTE(69 + n), 0.22, 'triangle', 0.22, i * 0.09)), shard: () => [0, 5, 7, 12, 16, 19, 24].forEach((n, i) => this.tone(NOTE(57 + n), NOTE(57 + n), 0.8, 'sine', 0.2, i * 0.12)), dead: () => [0, -2, -5, -9, -12].forEach((n, i) => this.tone(NOTE(62 + n), NOTE(60 + n), 0.4, 'triangle', 0.24, i * 0.15)),
      bell: () => { this.tone(880, 878, 0.9, 'sine', 0.26); this.tone(1320, 1316, 0.6, 'sine', 0.13); }, tick: () => this.tone(1000, 900, 0.025, 'square', 0.1), low: () => this.tone(140, 80, 0.14, 'square', 0.18),
    };
    if (S[name]) S[name]();
  }
  /** Look-ahead composer: a wandering melody over a slow pad, new every time. */
  compose() {
    const c = this.ctx;
    if (!c || c.state !== 'running' || !this.set.music || document.hidden) return;
    if (this.next < c.currentTime) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.4) {
      const m = SCALES[this.mode] || SCALES.fern, beat = 30 / m.bpm, k = this.step++, bar = Math.floor(k / 16);
      const deg = (d) => m.root + 12 * Math.floor(d / 5) + m.notes[((d % 5) + 5) % 5];
      const chord = [0, 3, 1, 2][bar % 4];
      if (k % 16 === 0) for (const q of [0, 2, 4]) this.voice(deg(chord + q), beat * 15, 'sine', 0.1, 1.2, 700);
      if (m.drive ? k % 2 === 0 : k % 8 === 0) this.voice(deg(chord) - 12, beat * (m.drive ? 1.5 : 5), m.drive ? 'sawtooth' : 'triangle', m.drive ? 0.11 : 0.15, 0.01, m.drive ? 420 : 500);
      if (Math.random() < (m.drive ? 0.72 : k % 4 === 0 ? 0.62 : 0.2)) {
        this.deg = Math.max(3, Math.min(13, (this.deg ?? 7) + [-2, -1, -1, 0, 1, 1, 2][(Math.random() * 7) | 0]));
        this.voice(deg(this.deg) + 12, beat * (m.drive ? 1.2 : 3), m.wave, m.drive ? 0.05 : 0.1, 0.01, m.drive ? 1500 : 2200, true);
      }
      if (m.drive) { if (k % 8 === 0) this.drum(130, 0.16, 0.4); if (k % 8 === 4) this.hat(1800, 0.12, 0.18); if (k % 2) this.hat(7000, 0.03, 0.07); }
      this.next += beat;
    }
  }
  voice(n, t, type, vol, attack, cut, echo) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), at = this.next;
    o.type = type; o.frequency.value = NOTE(n); f.type = 'lowpass'; f.frequency.value = cut;
    g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.exponentialRampToValueAtTime(0.0008, at + t + attack);
    o.connect(f); f.connect(g); g.connect(this.mus); if (echo) g.connect(this.echo); o.start(at); o.stop(at + t + attack + 0.05);
  }
  drum(f, t, v) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), at = this.next; o.frequency.setValueAtTime(f, at); o.frequency.exponentialRampToValueAtTime(36, at + t); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.001, at + t); o.connect(g); g.connect(this.mus); o.start(at); o.stop(at + t + 0.02); }
  hat(f, t, v) { const c = this.ctx, s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(), at = this.next; s.buffer = this.noiseBuf; q.type = 'highpass'; q.frequency.value = f; g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.001, at + t); s.connect(q); q.connect(g); g.connect(this.mus); s.start(at); s.stop(at + t + 0.02); }
}
