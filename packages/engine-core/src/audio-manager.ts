import type { Vec3Tuple, VehicleKind } from '@guanglv/shared-protocol';

export type FootstepSurface = 'stone' | 'asphalt' | 'grass';

export interface BgmTrackSpec {
  id: string;
  name: string;
  url: string;
}

export const BGM_TRACKS: readonly BgmTrackSpec[] = [
  {
    id: 'qinglv-stroll',
    name: '青绿漫步',
    url: '/assets/audio/bgm-qinglv-stroll.mp3',
  },
  {
    id: 'nanning-breeze',
    name: '绿城微风',
    url: '/assets/audio/bgm-nanning-breeze.mp3',
  },
];

export interface BgmStateSnapshot {
  trackIndex: number;
  trackName: string;
  trackUrl: string;
  bgmMuted: boolean;
  bgmVolume: number;
  duckingActive: boolean;
  effectiveGain: number;
}

/**
 * Three-Layer Procedural Web Audio Soundscape Manager (zero external audio dependencies):
 * - Layer 1 (Ambient): Subtropical city breeze, periodic distant birdsong, and distance-faded Yongjiang river flow.
 * - Layer 2 (Physics Foley): Surface-aware footsteps (stone/asphalt/grass), jump/land, vehicle door/ignition,
 *   real-time speed/throttle-modulated E-Scooter electric hum & Car/SUV/Bus engine growl, and vehicle horns.
 * - Layer 3 (UI & Feedback): Cultural confirm chime, Guanglv passport stamp ceremony, camera shutter click.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Layer 1: Continuous Ambient Nodes
  private windGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private birdCooldownSec = 3.5;

  // Layer 2: Continuous Vehicle Engine / E-Motor Nodes
  private motorOscMain: OscillatorNode | null = null;
  private motorOscSub: OscillatorNode | null = null;
  private motorFilter: BiquadFilterNode | null = null;
  private motorGain: GainNode | null = null;
  private activeMotorKind: VehicleKind | null = null;
  private stepAccumSec = 0;

  private muted = false;
  private unlocked = false;
  private disposed = false;

  // Layer 4: Multi-Track Adaptive BGM + Ducking
  private bgmElement: HTMLAudioElement | null = null;
  private bgmSource: MediaElementAudioSourceNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTrackIndex = 0;
  private bgmMuted = false;
  private bgmVolume = 0.38;
  private bgmDucking = false;
  private bgmTunnelMode = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public isUnlocked(): boolean {
    return this.unlocked && this.ctx !== null && this.ctx.state === 'running';
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.82, now, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Lazily create & unlock Web Audio graph on first user gesture (click / key / touch).
   */
  public unlock(): void {
    if (this.disposed || typeof window === 'undefined') return;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtor();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.82;
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.5);
        this.setupAmbientLayer(this.ctx);
        this.setupMotorLayer(this.ctx);
        this.setupBgmLayer(this.ctx);
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().then(() => {
          this.unlocked = true;
          this.startBgmPlaybackIfReady();
        });
      } else {
        this.unlocked = true;
        this.startBgmPlaybackIfReady();
      }
    } catch {
      // Gracefully ignore restricted audio contexts
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-ish noise via simple 3-tap IIR filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.16));
    }
    return buffer;
  }

  private setupAmbientLayer(ctx: AudioContext): void {
    if (!this.noiseBuffer || !this.masterGain) return;

    // 1A. Subtropical City Breeze (gentle modulated low-pass pink noise)
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;

    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 320;
    windFilter.Q.value = 0.8;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.13;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 110;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.045;

    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();
    windLfo.start();

    // 1B. Yongjiang River Water Flow (fades in smoothly when approaching West Riverbank x = -195!)
    const riverSrc = ctx.createBufferSource();
    riverSrc.buffer = this.noiseBuffer;
    riverSrc.loop = true;

    const riverFilter = ctx.createBiquadFilter();
    riverFilter.type = 'bandpass';
    riverFilter.frequency.value = 780;
    riverFilter.Q.value = 0.65;

    this.riverGain = ctx.createGain();
    this.riverGain.gain.value = 0.0001;

    riverSrc.connect(riverFilter);
    riverFilter.connect(this.riverGain);
    this.riverGain.connect(this.masterGain);
    riverSrc.start();
  }

  private setupMotorLayer(ctx: AudioContext): void {
    if (!this.masterGain) return;

    this.motorOscMain = ctx.createOscillator();
    this.motorOscSub = ctx.createOscillator();
    this.motorFilter = ctx.createBiquadFilter();
    this.motorGain = ctx.createGain();

    this.motorOscMain.type = 'sine';
    this.motorOscSub.type = 'triangle';
    this.motorOscMain.frequency.value = 120;
    this.motorOscSub.frequency.value = 60;

    this.motorFilter.type = 'lowpass';
    this.motorFilter.frequency.value = 420;
    this.motorFilter.Q.value = 1.2;

    this.motorGain.gain.value = 0.0001;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.45;

    this.motorOscMain.connect(this.motorFilter);
    this.motorOscSub.connect(subGain);
    subGain.connect(this.motorFilter);
    this.motorFilter.connect(this.motorGain);
    this.motorGain.connect(this.masterGain);

    this.motorOscMain.start();
    this.motorOscSub.start();
  }

  private setupBgmLayer(ctx: AudioContext): void {
    if (!this.masterGain || typeof Audio === 'undefined') return;
    if (this.bgmElement) return;

    const track = BGM_TRACKS[this.bgmTrackIndex] ?? BGM_TRACKS[0];
    const audio = new Audio(track.url);
    audio.loop = true;
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    audio.volume = 1.0;

    this.bgmElement = audio;
    this.bgmSource = ctx.createMediaElementSource(audio);
    this.bgmFilter = ctx.createBiquadFilter();
    this.bgmFilter.type = 'lowpass';
    this.bgmFilter.frequency.value = 18000;
    this.bgmFilter.Q.value = 0.7;

    this.bgmGain = ctx.createGain();
    this.bgmGain.gain.value = this.computeEffectiveBgmGain();

    this.bgmSource.connect(this.bgmFilter);
    this.bgmFilter.connect(this.bgmGain);
    this.bgmGain.connect(this.masterGain);
  }

  private computeEffectiveBgmGain(): number {
    if (this.muted || this.bgmMuted) return 0;
    const duckFactor = this.bgmDucking ? 0.18 : 1.0;
    const tunnelFactor = this.bgmTunnelMode ? 1.12 : 1.0;
    return Math.min(1, this.bgmVolume * duckFactor * tunnelFactor);
  }

  private syncBgmGainSmooth(timeConst = 0.14): void {
    if (!this.ctx || !this.bgmGain) return;
    const now = this.ctx.currentTime;
    const target = this.computeEffectiveBgmGain();
    this.bgmGain.gain.cancelScheduledValues(now);
    this.bgmGain.gain.setTargetAtTime(target, now, timeConst);
  }

  private startBgmPlaybackIfReady(): void {
    if (!this.bgmElement || this.disposed) return;
    if (this.bgmElement.paused) {
      void this.bgmElement.play().catch(() => {
        // Ignore browser autoplay guards gracefully until next user gesture
      });
    }
  }

  public setBgmMuted(muted: boolean): void {
    this.bgmMuted = muted;
    this.syncBgmGainSmooth(0.06);
  }

  public toggleBgmMute(): boolean {
    this.setBgmMuted(!this.bgmMuted);
    return this.bgmMuted;
  }

  public setBgmVolume(volume: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, volume));
    this.syncBgmGainSmooth(0.08);
  }

  public setBgmTrack(index: number): BgmTrackSpec {
    this.bgmTrackIndex = ((index % BGM_TRACKS.length) + BGM_TRACKS.length) % BGM_TRACKS.length;
    const track = BGM_TRACKS[this.bgmTrackIndex];
    if (this.bgmElement) {
      const wasPlaying = !this.bgmElement.paused || this.unlocked;
      this.bgmElement.src = track.url;
      this.bgmElement.load();
      if (wasPlaying) {
        void this.bgmElement.play().catch(() => {});
      }
    }
    return track;
  }

  public nextBgmTrack(): BgmTrackSpec {
    this.unlock();
    return this.setBgmTrack(this.bgmTrackIndex + 1);
  }

  /**
   * Smoothly duck BGM when Exhibition Hall aerial video modal is open, and restore on close.
   */
  public setExhibitionDucking(active: boolean): void {
    this.bgmDucking = active;
    this.syncBgmGainSmooth(0.16);
  }

  public getBgmState(): BgmStateSnapshot {
    const track = BGM_TRACKS[this.bgmTrackIndex] ?? BGM_TRACKS[0];
    return {
      trackIndex: this.bgmTrackIndex,
      trackName: track.name,
      trackUrl: track.url,
      bgmMuted: this.bgmMuted,
      bgmVolume: this.bgmVolume,
      duckingActive: this.bgmDucking,
      effectiveGain: Number(this.computeEffectiveBgmGain().toFixed(4)),
    };
  }

  /**
   * Per-frame continuous update for ambient river proximity, distant birds, footsteps, and vehicle motors.
   */
  public update(
    dt: number,
    state: {
      position: Vec3Tuple;
      inTunnel: boolean;
      isDriving: boolean;
      vehicleKind: VehicleKind | null;
      vehicleSpeedMs: number;
      vehicleBoost: boolean;
      vehicleThrottle: number;
      onFootSpeedMs: number;
      onFootGrounded: boolean;
      onFootSprinting: boolean;
    }
  ): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.disposed) return;
    const now = this.ctx.currentTime;

    // --- Layer 4: Adaptive BGM Tunnel Transition ---
    if (this.bgmTunnelMode !== state.inTunnel) {
      this.bgmTunnelMode = state.inTunnel;
      this.syncBgmGainSmooth(0.25);
      if (this.bgmFilter) {
        this.bgmFilter.frequency.setTargetAtTime(state.inTunnel ? 1650 : 18000, now, 0.28);
      }
    }

    // --- Layer 1: Ambient Environment ---
    if (this.windGain) {
      const targetWind = state.inTunnel ? 0.015 : 0.042 + Math.min(0.055, state.vehicleSpeedMs * 0.0014);
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.15);
    }

    if (this.riverGain) {
      // West Yongjiang River center runs along x = -195 (banks at -152..-238)
      const distToRiver = Math.max(0, Math.abs(state.position[0] + 195) - 42);
      const proximity = state.inTunnel ? 0 : Math.max(0, 1 - distToRiver / 95);
      const targetRiver = proximity * proximity * 0.16;
      this.riverGain.gain.setTargetAtTime(targetRiver, now, 0.2);
    }

    // Periodic gentle subtropical birdsong (only outdoors & not at highway top speed)
    if (!state.inTunnel && state.vehicleSpeedMs < 22) {
      this.birdCooldownSec -= dt;
      if (this.birdCooldownSec <= 0) {
        this.birdCooldownSec = 4.8 + Math.random() * 5.2;
        this.playDistantBirdChirp();
      }
    }

    // --- Layer 2A: On-Foot Surface-Aware Footsteps ---
    if (!state.isDriving && !state.inTunnel && state.onFootGrounded && state.onFootSpeedMs > 0.8) {
      const interval = state.onFootSprinting ? 0.27 : 0.42;
      this.stepAccumSec += dt;
      if (this.stepAccumSec >= interval) {
        this.stepAccumSec = 0;
        const surface = this.detectSurface(state.position);
        this.playFootstep(surface, state.onFootSprinting);
      }
    } else {
      this.stepAccumSec = 0.28; // Prompt first step when starting to walk
    }

    // --- Layer 2B: Dynamic Vehicle Motor / Engine Pitch & Timbre ---
    if (this.motorOscMain && this.motorOscSub && this.motorFilter && this.motorGain) {
      if (state.isDriving && state.vehicleKind) {
        const speedAbs = Math.abs(state.vehicleSpeedMs);
        const throttleAmt = Math.abs(state.vehicleThrottle);

        if (this.activeMotorKind !== state.vehicleKind) {
          this.activeMotorKind = state.vehicleKind;
          if (state.vehicleKind === 'escooter') {
            this.motorOscMain.type = 'sine';
            this.motorOscSub.type = 'triangle';
          } else if (state.vehicleKind === 'bus') {
            this.motorOscMain.type = 'sawtooth';
            this.motorOscSub.type = 'triangle';
          } else {
            this.motorOscMain.type = 'sawtooth';
            this.motorOscSub.type = 'sine';
          }
        }

        if (state.vehicleKind === 'escooter') {
          // Light crisp electric motor whirr that rises smoothly with scooter speed!
          const freq = 175 + speedAbs * 22 + (state.vehicleBoost ? 48 : 0);
          const gain = speedAbs > 0.25 ? Math.min(0.068, 0.015 + speedAbs * 0.0028) : 0.004;
          this.motorOscMain.frequency.setTargetAtTime(freq, now, 0.06);
          this.motorOscSub.frequency.setTargetAtTime(freq * 2.0, now, 0.06);
          this.motorFilter.frequency.setTargetAtTime(950 + speedAbs * 45, now, 0.08);
          this.motorGain.gain.setTargetAtTime(gain, now, 0.07);
        } else {
          // Sports / SUV / Taxi / Bus dynamic combustion engine note
          const baseHz =
            state.vehicleKind === 'convertible'
              ? 72
              : state.vehicleKind === 'bus'
                ? 46
                : 58;
          const speedHz = speedAbs * (state.vehicleKind === 'convertible' ? 4.4 : 3.2);
          const revBump = throttleAmt * 18 + (state.vehicleBoost ? 28 : 0);
          const mainFreq = baseHz + speedHz + revBump;
          const cutoff = 260 + speedAbs * 22 + throttleAmt * 240 + (state.vehicleBoost ? 340 : 0);
          const gain = 0.026 + Math.min(0.055, speedAbs * 0.0014 + throttleAmt * 0.016);

          this.motorOscMain.frequency.setTargetAtTime(mainFreq, now, 0.07);
          this.motorOscSub.frequency.setTargetAtTime(mainFreq * 0.5, now, 0.07);
          this.motorFilter.frequency.setTargetAtTime(cutoff, now, 0.08);
          this.motorGain.gain.setTargetAtTime(gain, now, 0.08);
        }
      } else {
        this.activeMotorKind = null;
        this.motorGain.gain.setTargetAtTime(0.0001, now, 0.08);
      }
    }
  }

  private detectSurface(pos: Vec3Tuple): FootstepSurface {
    const [x, , z] = pos;
    // HQ Granite Plaza core
    if (Math.abs(x) <= 68 && z >= -135 && z <= 54) return 'stone';
    // Main E-W & N-S asphalt roads
    if (
      Math.abs(z - 66) <= 11 ||
      Math.abs(z + 148) <= 10 ||
      Math.abs(x - 156) <= 9 ||
      Math.abs(x) <= 10
    ) {
      return 'asphalt';
    }
    return 'stone';
  }

  private playDistantBirdChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = Math.random() > 0.45 ? 2 : 3;
    const baseFreq = 2500 + Math.random() * 900;

    for (let i = 0; i < notes; i++) {
      const start = now + i * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (1.22 + Math.random() * 0.14), start + 0.055);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, start + 0.11);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.018, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.13);
    }
  }

  public playFootstep(surface: FootstepSurface, sprinting: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value =
      surface === 'stone' ? 1450 + Math.random() * 280 : surface === 'asphalt' ? 920 + Math.random() * 180 : 620;
    filter.Q.value = surface === 'stone' ? 2.4 : 1.4;

    const gain = this.ctx.createGain();
    const peak = sprinting ? 0.085 : 0.055;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.08);
  }

  public playJump(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLand(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.09);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playVehicleDoor(kind: VehicleKind, entering: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (kind === 'escooter') {
      // Friendly e-scooter power-on / lock chime ("叮咚")
      const freqs = entering ? [587.33, 880] : [880, 587.33];
      freqs.forEach((f, idx) => {
        if (!this.ctx || !this.masterGain) return;
        const t = now + idx * 0.075;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.065, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.14);
      });
      return;
    }

    // Solid metallic car door latch thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(entering ? 155 : 125, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playHorn(kind: VehicleKind, freqs: number[]): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (kind === 'escooter') {
      // Iconic Nanning e-scooter crisp double-beep ("滴滴")
      for (const offset of [0, 0.13]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freqs[0] ?? 740, now + offset);
        g.gain.setValueAtTime(0.0001, now + offset);
        g.gain.linearRampToValueAtTime(0.08, now + offset + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.095);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.11);
      }
      return;
    }

    for (const freq of freqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = kind === 'bus' ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(kind === 'bus' ? 0.065 : 0.08, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  }

  // --- Layer 3: UI & Positive-Feedback SFX ---
  public playUiConfirm(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.09);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.065, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playStampCeremony(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    // Cushioned physical stamp thud
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(160, now);
    thud.frequency.exponentialRampToValueAtTime(55, now + 0.1);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.14, now + 0.01);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.13);

    // Bright Qinglv celebratory triad chime (C5 -> E5 -> G5 -> C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const t = now + 0.08 + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playCameraShutter(): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    // Crisp two-stage mechanical shutter click-clack
    for (const [offset, freq] of [
      [0, 2600],
      [0.045, 1900],
    ]) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = freq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(0.15, now + offset + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.042);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start(now + offset, Math.random() * 1.0, 0.05);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.bgmElement) {
      this.bgmElement.pause();
      this.bgmElement.removeAttribute('src');
      this.bgmElement.load();
      this.bgmElement = null;
    }
    try {
      this.motorOscMain?.stop();
      this.motorOscSub?.stop();
    } catch {
      // Ignore already stopped
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
