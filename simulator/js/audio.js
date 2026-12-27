// Procedural WebAudio Engine, Horn & Violation Chime Synthesizer (no external mp3 dependencies).

export class SimulatorAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
    this.osc = null;
    this.gain = null;
  }

  enable() {
    if (this.enabled) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.osc = this.ctx.createOscillator();
      this.osc.type = 'sawtooth';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 180;
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.0;
      this.osc.connect(filter);
      filter.connect(this.gain);
      this.gain.connect(this.ctx.destination);
      this.osc.start();
      this.enabled = true;
    } catch {
      this.enabled = false;
    }
  }

  toggle() {
    if (this.enabled) {
      if (this.gain) this.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.enabled = false;
    } else {
      if (this.ctx) {
        this.ctx.resume().catch(() => {});
        this.enabled = true;
      } else {
        this.enable();
      }
    }
    return this.enabled;
  }

  update(speedMs) {
    if (!this.enabled || !this.osc || !this.gain || !this.ctx) return;
    const t = this.ctx.currentTime;
    const abs = Math.min(12, Math.abs(speedMs));
    this.osc.frequency.setTargetAtTime(52 + abs * 12, t, 0.08);
    this.gain.gain.setTargetAtTime(0.015 + Math.min(0.03, abs * 0.0025), t, 0.1);
  }

  horn() {
    if (!this.ctx) this.enable();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    const now = this.ctx.currentTime;
    for (const freq of [392, 494]) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(now);
      o.stop(now + 0.36);
    }
  }

  chime(kind = 'warn') {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = kind === 'ok' ? 'sine' : 'triangle';
    o.frequency.setValueAtTime(kind === 'ok' ? 580 : 280, now);
    if (kind === 'ok') o.frequency.exponentialRampToValueAtTime(860, now + 0.16);
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start(now);
    o.stop(now + 0.25);
  }

  dispose() {
    try {
      this.osc?.stop();
      this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
