// Tiny synthesized sound kit: no audio files, every tone is built
// from an oscillator and a short gain envelope at play time.

export class SoundKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  wake() {
    // Browsers only allow audio after a gesture, so the context is
    // created lazily on the first key press or click.
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) this.ctx = new AC();
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, seconds, kind, volume, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = kind;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  step() {
    this.tone(190 + Math.random() * 40, 0.05, 'triangle', 0.015);
  }

  bump() {
    this.tone(95, 0.09, 'square', 0.03, 70);
  }

  shard() {
    this.tone(880, 0.16, 'sine', 0.06);
    setTimeout(() => this.tone(1318, 0.22, 'sine', 0.05), 70);
  }

  gateOpen() {
    [392, 523, 659, 784].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.28, 'triangle', 0.055), i * 95);
    });
  }

  clear() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.34, 'sine', 0.06), i * 120);
    });
  }

  locked() {
    this.tone(220, 0.14, 'square', 0.035, 165);
  }
}
