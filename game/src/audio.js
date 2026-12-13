// Synthesised WebAudio: marimba-ish plucks, current whooshes, bubble blips.
// No audio files, nothing loaded over the network. M toggles mute.

const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

export class ReefAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.step = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  pluck(freq, { type = 'sine', dur = 0.35, gain = 0.22, delay = 0, slide = 0 } = {}) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    // A quiet harmonic gives the pluck its marimba body.
    const osc2 = this.ctx.createOscillator();
    const g2 = this.ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 3.01;
    g2.gain.setValueAtTime(gain * 0.25, t);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.4);
    osc2.connect(g2).connect(this.master);
    osc2.start(t);
    osc2.stop(t + dur * 0.4 + 0.02);
  }

  whoosh(dur = 0.4, gain = 0.16) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.1;
    filter.frequency.setValueAtTime(500, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + dur * 0.6);
    filter.frequency.exponentialRampToValueAtTime(600, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master);
    src.start(t);
  }

  swim() { this.pluck(SCALE[this.step++ % SCALE.length] / 2, { dur: 0.16, gain: 0.07 }); }
  bump() { this.pluck(110, { type: 'triangle', dur: 0.12, gain: 0.12 }); }
  current() { this.whoosh(0.45, 0.18); this.pluck(392, { dur: 0.4, gain: 0.1, slide: 392 }); }
  pearl(n) {
    [523.25, 659.25, 783.99].slice(0, n + 1).forEach((f, i) =>
      this.pluck(f, { dur: 0.5, gain: 0.2, delay: i * 0.09 }));
  }
  clamOpen() { [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
    this.pluck(f, { dur: 0.7, gain: 0.2, delay: i * 0.1 })); }
  pickup() { this.pluck(880, { dur: 0.3, gain: 0.16, slide: 440 }); }
  shieldPop() { this.pluck(1200, { dur: 0.25, gain: 0.18, slide: -800 }); this.whoosh(0.2, 0.1); }
  hurt() { this.pluck(196, { type: 'sawtooth', dur: 0.35, gain: 0.14, slide: -110 }); }
  gate() { this.pluck(329.63, { type: 'triangle', dur: 0.3, gain: 0.1 }); }
  bubble() { this.pluck(600 + Math.random() * 700, { dur: 0.12, gain: 0.035, slide: 300 }); }
  clear() { [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) =>
    this.pluck(f, { dur: 0.8, gain: 0.2, delay: i * 0.12 })); }
  victory() {
    [392, 523.25, 659.25, 783.99, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      this.pluck(f, { dur: 0.9, gain: 0.2, delay: i * 0.14 }));
  }
  gameOver() { [392, 329.63, 261.63, 196].forEach((f, i) =>
    this.pluck(f, { type: 'triangle', dur: 0.7, gain: 0.16, delay: i * 0.22 })); }
}
