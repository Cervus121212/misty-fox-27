// All sound is synthesised with WebAudio — no audio files anywhere.
// The context is created on the first click, as browsers require.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.ambient = null;
    this.muted = false;
    this.ready = false;
  }

  ensure() {
    if (this.ready) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
      this.ready = true;
      this.startAmbient();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return true;
    } catch {
      this.ready = false;
      return false;
    }
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  tone({
    freq = 440, type = 'sine', dur = 0.2, gain = 0.2,
    attack = 0.01, slide = 0, delay = 0, detune = 0,
  } = {}) {
    if (!this.ensure()) return;
    const t0 = this.now + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    if (detune) osc.detune.value = detune;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur = 0.12, gain = 0.22, filterFreq = 900) {
    if (!this.ensure()) return;
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.max(1, Math.floor(rate * dur)), rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter).connect(g).connect(this.master);
    src.start();
  }

  dig(kind = 'loam') {
    const base = kind === 'bloomstone' ? 220 : kind === 'glowcap' ? 520 : 150;
    this.noise(0.1, 0.22, 700);
    this.tone({ freq: base, type: 'triangle', dur: 0.13, gain: 0.16, slide: -60 });
    if (kind === 'glowcap') {
      this.tone({ freq: 1040, type: 'sine', dur: 0.28, gain: 0.09, delay: 0.04 });
    }
  }

  place() {
    this.noise(0.07, 0.14, 420);
    this.tone({ freq: 180, type: 'sine', dur: 0.1, gain: 0.13, slide: -40 });
  }

  plant() {
    this.tone({ freq: 523, type: 'sine', dur: 0.18, gain: 0.13 });
    this.tone({ freq: 784, type: 'sine', dur: 0.3, gain: 0.08, delay: 0.07 });
  }

  water() {
    this.noise(0.28, 0.1, 1800);
    this.tone({ freq: 900, type: 'sine', dur: 0.22, gain: 0.07, slide: -420 });
  }

  grow() {
    [659, 880, 1174].forEach((f, i) => {
      this.tone({ freq: f, type: 'sine', dur: 0.5, gain: 0.06, delay: i * 0.06 });
    });
  }

  collect() {
    this.tone({ freq: 1174, type: 'sine', dur: 0.16, gain: 0.12 });
    this.tone({ freq: 1568, type: 'sine', dur: 0.3, gain: 0.08, delay: 0.06 });
  }

  harvest() {
    this.noise(0.12, 0.16, 900);
    [392, 523, 659].forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.2, gain: 0.09, delay: i * 0.045 });
    });
  }

  deny() {
    this.tone({ freq: 150, type: 'square', dur: 0.14, gain: 0.06, slide: -30 });
  }

  jump() {
    this.tone({ freq: 300, type: 'sine', dur: 0.1, gain: 0.05, slide: 120 });
  }

  fall() {
    this.tone({ freq: 420, type: 'sawtooth', dur: 0.7, gain: 0.08, slide: -380 });
  }

  heart() {
    [523, 659, 784, 1046].forEach((f, i) => {
      this.tone({ freq: f, type: 'sine', dur: 1.4, gain: 0.09, delay: i * 0.12 });
    });
  }

  win() {
    const notes = [523, 659, 784, 1046, 1318, 1568];
    notes.forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.6, gain: 0.12, delay: i * 0.11 });
      this.tone({ freq: f / 2, type: 'sine', dur: 0.8, gain: 0.06, delay: i * 0.11 });
    });
  }

  lose() {
    [392, 330, 262, 196].forEach((f, i) => {
      this.tone({ freq: f, type: 'triangle', dur: 0.8, gain: 0.1, delay: i * 0.18 });
    });
  }

  startAmbient() {
    if (this.ambient || !this.ctx) return;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.035;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 640;
    const a = this.ctx.createOscillator();
    const b = this.ctx.createOscillator();
    const c = this.ctx.createOscillator();
    a.type = 'sine';
    b.type = 'sine';
    c.type = 'triangle';
    a.frequency.value = 110;
    b.frequency.value = 164.81;
    c.frequency.value = 220.3;
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 0.018;
    lfo.connect(lfoGain).connect(gain.gain);
    a.connect(filter);
    b.connect(filter);
    c.connect(filter);
    filter.connect(gain).connect(this.master);
    a.start();
    b.start();
    c.start();
    lfo.start();
    this.ambient = { gain, nodes: [a, b, c, lfo] };
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.now, 0.05);
    }
  }

  dispose() {
    if (this.ambient) {
      for (const node of this.ambient.nodes) {
        try { node.stop(); } catch { /* already stopped */ }
      }
      this.ambient = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.ready = false;
    }
  }
}
