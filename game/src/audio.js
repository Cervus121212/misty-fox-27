export class AudioSys {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this._ensure();
  }
  _ensure() {
    if (this.ctx) return;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
  }
  _tone(freq, dur, type='sine', gain=0.2) {
    if (!this.ctx || !this.enabled) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g); g.connect(this.ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    o.stop(this.ctx.currentTime + dur);
  }
  dig() { this._tone(180, 0.12, 'square', 0.15); }
  place() { this._tone(320, 0.1, 'triangle', 0.12); }
  plant() { this._tone(520, 0.18, 'sine', 0.18); this._tone(780, 0.18, 'sine', 0.12); }
  water() { this._tone(440, 0.15, 'sine', 0.12); }
  growth() { this._tone(660, 0.2, 'sine', 0.1); }
  jump() { this._tone(260, 0.08, 'square', 0.08); }
  hit() { this._tone(120, 0.2, 'sawtooth', 0.15); }
  win() { [523,659,784,1046].forEach((f,i)=>setTimeout(()=>this._tone(f,0.25,'sine',0.18), i*120)); }
  lose() { [392,330,262].forEach((f,i)=>setTimeout(()=>this._tone(f,0.3,'sawtooth',0.18), i*150)); }
  ambient() {}
}
