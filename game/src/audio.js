// All sound in Verdant Drift is synthesised with WebAudio: no audio files.
// A soft pad holds the ambience; actions get short shaped blips.

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.pad = null;
    this.muted = false;
    this.ready = false;
  }

  /** Browsers require a gesture before audio starts; main calls this on first click. */
  init() {
    if (this.ready) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
      this.ctx = new Ctx();
    } catch {
      return;
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.ready = true;
    this.startPad();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  startPad() {
    if (!this.ctx) return;
    const pad = this.ctx.createGain();
    pad.gain.value = 0.045;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 780;
    pad.connect(filter);
    filter.connect(this.master);
    const freqs = [110, 164.81, 220];
    this.padVoices = [];
    freqs.forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i === 1 ? 'triangle' : 'sine';
      osc.frequency.value = f;
      const lfo = this.ctx.createOscillator();
      lfo.frequency.value = 0.05 + i * 0.023;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 0.6 + i * 0.4;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.detune);
      osc.connect(pad);
      osc.start();
      lfo.start();
      this.padVoices.push(osc);
    });
    this.pad = pad;
  }

  /** Set the pad's brightness: higher as dusk closes in. */
  setTension(t) {
    if (!this.pad || !this.ctx) return;
    this.pad.gain.setTargetAtTime(0.045 + t * 0.03, this.ctx.currentTime, 1.5);
  }

  tone({ freq = 440, type = 'sine', dur = 0.16, gain = 0.2, slide = 0, delay = 0, filter = 0 }) {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + dur);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.exponentialRampToValueAtTime(gain, now + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    let node = osc;
    if (filter) {
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = filter;
      osc.connect(lp);
      node = lp;
    }
    osc.connect(env);
    if (filter) node.connect(env);
    env.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  noise({ dur = 0.12, gain = 0.18, freq = 900, delay = 0 }) {
    if (!this.ready || !this.ctx || this.muted) return;
    const now = this.ctx.currentTime + delay;
    const length = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 1.1;
    const env = this.ctx.createGain();
    env.gain.value = gain;
    src.connect(filter);
    filter.connect(env);
    env.connect(this.master);
    src.start(now);
  }

  dig(kind) {
    this.noise({ dur: 0.14, gain: 0.22, freq: kind === 4 ? 2200 : 620 });
    this.tone({ freq: kind === 4 ? 900 : 180, type: 'square', dur: 0.09, gain: 0.08, slide: -80 });
  }

  place() {
    this.tone({ freq: 300, type: 'triangle', dur: 0.1, gain: 0.16, slide: 90, filter: 1400 });
    this.noise({ dur: 0.07, gain: 0.1, freq: 500 });
  }

  plant() {
    this.tone({ freq: 523.25, type: 'sine', dur: 0.3, gain: 0.16 });
    this.tone({ freq: 783.99, type: 'sine', dur: 0.34, gain: 0.12, delay: 0.07 });
  }

  water() {
    this.noise({ dur: 0.3, gain: 0.14, freq: 1500 });
    this.tone({ freq: 700, type: 'sine', dur: 0.24, gain: 0.1, slide: 500 });
  }

  grow() {
    this.tone({ freq: 880, type: 'sine', dur: 0.22, gain: 0.08, slide: 220 });
    this.tone({ freq: 1320, type: 'triangle', dur: 0.2, gain: 0.05, delay: 0.05 });
  }

  harvest() {
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.28, gain: 0.13, delay: i * 0.06 });
    });
  }

  pickup() {
    this.tone({ freq: 1180, type: 'sine', dur: 0.12, gain: 0.1, slide: 300 });
  }

  hurt() {
    this.tone({ freq: 180, type: 'sawtooth', dur: 0.4, gain: 0.16, slide: -110, filter: 900 });
    this.noise({ dur: 0.3, gain: 0.14, freq: 300 });
  }

  bloom() {
    const notes = [392, 523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.7, gain: 0.14, delay: i * 0.13 });
      this.tone({ freq: f * 2, type: 'sine', dur: 0.6, gain: 0.06, delay: i * 0.13 + 0.02 });
    });
  }

  wither() {
    [330, 277, 220, 165].forEach((f, i) => {
      this.tone({ freq: f, type: 'sine', dur: 0.9, gain: 0.15, delay: i * 0.16, slide: -40 });
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
