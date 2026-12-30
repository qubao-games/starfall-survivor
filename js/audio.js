// Procedural soundscape: filtered-noise waves, sparse plucked notes and
// soft interaction sounds. No audio files, everything is synthesised.
export class Soundscape {
  constructor() {
    this.ctx = null; this.masterVol = 1; this.musicVol = 0.7; this.sfxVol = 0.8;
    this.musicOn = true; this.sfxOn = true; this.muted = false;
    this.noteTimer = null;
    this.noise = new Map();
    this.last = {};
  }
  // rate-limit frequent effects so big waves don't pile up audio nodes
  ready(key, gap) {
    if (!this.ctx) return false;
    const t = this.ctx.currentTime;
    if (t - (this.last[key] ?? -1) < gap) return false;
    this.last[key] = t;
    return true;
  }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.musicGain = ctx.createGain(); this.musicGain.connect(this.master);
    this.sfxGain = ctx.createGain(); this.sfxGain.connect(this.master);
    this.applyVolumes();
    this.startWaves();
    this.scheduleNotes();
  }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.1);
    this.musicGain.gain.setTargetAtTime(this.musicOn ? this.musicVol * 0.5 : 0, t, 0.1);
    this.sfxGain.gain.setTargetAtTime(this.sfxOn ? this.sfxVol * 0.9 : 0, t, 0.1);
  }
  setVolumes(opts) {
    Object.assign(this, {
      masterVol: opts.master ?? this.masterVol,
      musicVol: opts.music ?? this.musicVol,
      sfxVol: opts.sfx ?? this.sfxVol,
      musicOn: opts.musicOn ?? this.musicOn,
      sfxOn: opts.sfxOn ?? this.sfxOn,
      muted: opts.muted ?? this.muted,
    });
    this.applyVolumes();
  }
  startWaves() {
    const ctx = this.ctx;
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { // pinkish noise
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.2;
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = ctx.createGain(); gain.gain.value = 0.16;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.09;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.045;
    const lfo2Gain = ctx.createGain(); lfo2Gain.gain.value = 160;
    lfo2.connect(lfo2Gain); lfo2Gain.connect(filter.frequency);
    src.connect(filter); filter.connect(gain); gain.connect(this.musicGain);
    src.start(); lfo.start(); lfo2.start();
  }
  pluck(freq, when, vol = 0.12, dest = null) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = 'sine'; osc.frequency.value = freq;
    const osc2 = ctx.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = freq * 2;
    const g = ctx.createGain(); const g2 = ctx.createGain(); g2.gain.value = 0.25;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 2.4);
    osc.connect(g); osc2.connect(g2); g2.connect(g); g.connect(dest || this.musicGain);
    osc.start(when); osc2.start(when); osc.stop(when + 2.6); osc2.stop(when + 2.6);
  }
  scheduleNotes() {
    const scale = [220, 261.63, 293.66, 329.63, 392, 440, 523.25]; // A minor pentatonic-ish
    const tick = () => {
      if (!this.ctx) return;
      if (!this.muted && Math.random() < 0.85) {
        const base = scale[Math.floor(Math.random() * scale.length)];
        this.pluck(base, this.ctx.currentTime + 0.05, 0.07);
        if (Math.random() < 0.35) this.pluck(base * 1.5, this.ctx.currentTime + 0.45, 0.045);
      }
      this.noteTimer = setTimeout(tick, 3400 + Math.random() * 4200);
    };
    this.noteTimer = setTimeout(tick, 1200);
  }
  noiseBurst(dur, freq, vol, type = 'bandpass') {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const len = Math.max(1, ctx.sampleRate * dur);
    let buf = this.noise.get(dur);
    if (!buf) {
      buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      this.noise.set(dur, buf);
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxGain); src.start();
  }
  gem() {
    if (!this.ready('gem', 0.07)) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.frequency.value = 880 + Math.random() * 220;
    g.gain.setValueAtTime(0.06, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(t); osc.stop(t + 0.13);
  }
  step(wet) { if (this.ready(wet ? 'shot' : 'kill', 0.06)) this.noiseBurst(wet ? 0.22 : 0.09, wet ? 700 : 320, wet ? 0.10 : 0.05, wet ? 'bandpass' : 'lowpass'); }
  bump() { if (this.ready('bump', 0.08)) this.noiseBurst(0.08, 180, 0.06, 'lowpass'); }
  page() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [659.25, 880, 1318.5].forEach((f, i) => this.pluck(f, t + i * 0.09, 0.10, this.sfxGain));
    this.noiseBurst(0.3, 2400, 0.03, 'highpass');
  }
  tide(up) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const len = ctx.sampleRate * 1.6;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.03 * white) / 1.03;
      d[i] = last * 3 * Math.sin(Math.PI * i / len);
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(up ? 300 : 900, t);
    f.frequency.exponentialRampToValueAtTime(up ? 950 : 280, t + 1.4);
    const g = ctx.createGain(); g.gain.value = 0.5;
    src.connect(f); f.connect(g); g.connect(this.sfxGain); src.start();
    this.pluck(up ? 329.63 : 261.63, t + 0.1, 0.08, this.sfxGain);
  }
  door() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [220, 329.63, 440, 659.25].forEach((f, i) => this.pluck(f, t + i * 0.14, 0.11, this.sfxGain));
    this.noiseBurst(0.8, 240, 0.08, 'lowpass');
  }
  ui() { if (this.ctx) this.pluck(523.25, this.ctx.currentTime, 0.05, this.sfxGain); }
}
