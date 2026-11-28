// Every sound in the game is synthesised here with WebAudio — no audio files.
// Digs are filtered noise thocks, growth is a rising shimmer, the win is an arpeggio.
export class AudioDeck {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.ambient = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    this.noise = this.makeNoise(1.4);
    this.startAmbient();
  }

  makeNoise(seconds) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.floor(rate * seconds), rate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = last * 0.7 + white * 0.3;
      data[i] = last;
    }
    return buffer;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.03);
  }

  tone({ freq = 440, endFreq = freq, type = "sine", dur = 0.2, gain = 0.2, delay = 0, attack = 0.01 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  burst({ dur = 0.18, gain = 0.3, freq = 700, q = 1.2, type = "bandpass", delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.35), t0 + dur);
    filter.Q.value = q;
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(amp).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  dig(kind = "loam") {
    this.burst({ dur: 0.16, freq: kind === "glowcap" ? 1700 : 640, gain: 0.35 });
    this.tone({ freq: kind === "skystone" ? 180 : 120, endFreq: 60, type: "triangle", dur: 0.13, gain: 0.22 });
  }

  place() {
    this.burst({ dur: 0.09, freq: 420, gain: 0.2 });
    this.tone({ freq: 160, endFreq: 90, type: "triangle", dur: 0.1, gain: 0.16 });
  }

  plant() {
    this.tone({ freq: 523, type: "sine", dur: 0.22, gain: 0.15 });
    this.tone({ freq: 784, type: "sine", dur: 0.32, gain: 0.11, delay: 0.08 });
  }

  water() {
    this.burst({ dur: 0.38, freq: 2600, q: 0.8, gain: 0.18 });
    this.tone({ freq: 920, endFreq: 1480, type: "sine", dur: 0.28, gain: 0.08 });
  }

  growth(stage = 1) {
    this.tone({ freq: 880 * (1 + stage * 0.12), endFreq: 1500, type: "sine", dur: 0.4, gain: 0.075 });
    this.tone({ freq: 1320, type: "triangle", dur: 0.3, gain: 0.035, delay: 0.05 });
  }

  harvest() {
    this.tone({ freq: 660, endFreq: 990, type: "triangle", dur: 0.16, gain: 0.13 });
  }

  spore() {
    this.tone({ freq: 1180, endFreq: 1760, type: "sine", dur: 0.22, gain: 0.09 });
  }

  fall() {
    this.tone({ freq: 420, endFreq: 55, type: "sawtooth", dur: 0.7, gain: 0.13 });
    this.burst({ dur: 0.5, freq: 300, gain: 0.18 });
  }

  heartbeat() {
    this.tone({ freq: 68, endFreq: 44, type: "sine", dur: 0.5, gain: 0.22 });
  }

  win() {
    const notes = [392, 494, 587, 784, 988, 1175];
    notes.forEach((freq, i) => {
      this.tone({ freq, type: "triangle", dur: 0.75, gain: 0.13, delay: i * 0.13, attack: 0.02 });
      this.tone({ freq: freq * 2, type: "sine", dur: 0.55, gain: 0.045, delay: i * 0.13 + 0.02 });
    });
  }

  lose() {
    [330, 277, 220, 165].forEach((freq, i) => {
      this.tone({ freq, type: "sine", dur: 0.7, gain: 0.12, delay: i * 0.2 });
    });
  }

  startAmbient() {
    if (!this.ctx || this.ambient) return;
    const t = this.ctx.currentTime;
    const padGain = this.ctx.createGain();
    padGain.gain.value = 0.0001;
    padGain.gain.setTargetAtTime(0.035, t, 2.5);
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 0.6;
    padGain.connect(this.master);
    filter.connect(padGain);

    const freqs = [110, 164.81, 220.4];
    const oscs = freqs.map((freq, i) => {
      const osc = this.ctx.createOscillator();
      osc.type = i === 2 ? "triangle" : "sine";
      osc.frequency.value = freq;
      osc.detune.value = i === 0 ? -6 : i === 1 ? 5 : 0;
      const g = this.ctx.createGain();
      g.gain.value = i === 2 ? 0.15 : 0.4;
      osc.connect(g).connect(filter);
      osc.start(t);
      return osc;
    });

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 150;
    lfo.connect(lfoGain).connect(filter.frequency);
    lfo.start(t);

    this.ambient = { oscs, lfo, padGain, filter };
  }

  setDusk(ratio) {
    if (!this.ambient) return;
    const age = 1 - ratio;
    this.ambient.filter.frequency.setTargetAtTime(420 - age * 190, this.ctx.currentTime, 1.2);
    this.ambient.padGain.gain.setTargetAtTime(0.035 + age * 0.02, this.ctx.currentTime, 1.2);
  }
}
