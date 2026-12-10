/**
 * Lightweight zero-dependency Web Audio procedural sound effects for mini-games & 3D fishing.
 * 100% original synthesis — 0 external audio files, 0 copyright risk.
 */
class MiniGameSfxEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public playTone(
    freq: number,
    durationSec = 0.12,
    type: OscillatorType = 'sine',
    gainPeak = 0.12,
    endFreq?: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playPop(combo = 1): void {
    const base = 360 * Math.pow(1.075, Math.min(12, combo - 1));
    this.playTone(base, 0.13, 'triangle', 0.13, base * 1.42);
  }

  public playMatch(combo = 1): void {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
    const f = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))];
    this.playTone(f, 0.15, 'sine', 0.12, f * 1.15);
    window.setTimeout(() => this.playTone(f * 1.25, 0.16, 'triangle', 0.1), 55);
  }

  public playStackDrop(streak = 0, perfect = false): void {
    const pentatonic = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
    const f = pentatonic[streak % pentatonic.length];
    if (perfect) {
      this.playTone(f, 0.18, 'triangle', 0.14, f * 1.02);
      window.setTimeout(() => this.playTone(f * 1.5, 0.22, 'sine', 0.11), 40);
    } else {
      this.playTone(f * 0.78, 0.11, 'sine', 0.1, f * 0.62);
    }
  }

  public playFail(): void {
    this.playTone(260, 0.22, 'sawtooth', 0.08, 120);
  }

  public playWin(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      window.setTimeout(() => this.playTone(f, 0.24, 'triangle', 0.12), idx * 75);
    });
  }

  /** Fishing: rod whoosh */
  public playCast(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const bufferSize = Math.floor(ctx.sampleRate * 0.24);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.14);
    filter.frequency.exponentialRampToValueAtTime(450, now + 0.24);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  /** Fishing: bobber plop / splash */
  public playSplash(big = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.playTone(big ? 280 : 420, big ? 0.16 : 0.1, 'sine', big ? 0.15 : 0.11, big ? 130 : 680);
    const now = ctx.currentTime;
    const dur = big ? 0.34 : 0.16;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(big ? 1150 : 1500, now);
    bp.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(big ? 0.2 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(bp).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  public playBiteAlert(): void {
    this.playSplash(true);
    this.playTone(740, 0.09, 'triangle', 0.13);
    window.setTimeout(() => this.playTone(987.77, 0.14, 'triangle', 0.14), 85);
  }

  public playReelTick(): void {
    this.playTone(920, 0.028, 'square', 0.035, 640);
  }
}

export const miniGameSfx = new MiniGameSfxEngine();
