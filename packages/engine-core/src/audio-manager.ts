import type { AcousticZoneDef, Vec3Tuple, VehicleKind } from '@guanglv/shared-protocol';
import { resolveRoadSurface } from './handling-profiles';
import {
  VehicleAudioEngine,
  type AudioSurfaceKind,
  type VehicleAudioDiagnostics,
  type VehicleAudioFrameState,
} from './vehicle-audio';

function evaluateAcousticZoneProximity(pos: Vec3Tuple, zone: AcousticZoneDef): number {
  const [x, , z] = pos;
  const falloff = Math.max(1, zone.falloffM ?? 45);
  let dist = 0;
  if (zone.shape === 'axis-x') {
    dist = Math.max(0, Math.abs(x - zone.center[0]) - (zone.radiusM ?? 35));
  } else if (zone.shape === 'box') {
    const [hx, hz] = zone.halfExtents ?? [40, 40];
    const dx = Math.max(0, Math.abs(x - zone.center[0]) - hx);
    const dz = Math.max(0, Math.abs(z - zone.center[2]) - hz);
    dist = Math.hypot(dx, dz);
  } else {
    dist = Math.max(0, Math.hypot(x - zone.center[0], z - zone.center[2]) - (zone.radiusM ?? 35));
  }
  const raw = Math.max(0, 1 - dist / falloff);
  return Math.min(1, raw * (zone.intensity ?? 1.0));
}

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

export interface AudioFrameState extends VehicleAudioFrameState {
  onFootSpeedMs: number;
  onFootGrounded: boolean;
  onFootSprinting: boolean;
  /** Optional weather precipitation intensity (0..1) for dynamic rain ambience. */
  rainIntensity?: number;
  /** Optional night factor (0 = day, 1 = night) for birdsong <-> cricket crossfade. */
  nightFactor?: number;
  /** Optional global wind strength multiplier (1.0 = calm breeze, > 2.0 = storm gust). */
  windStrength?: number;
}

export interface AudioManagerDiagnostics {
  unlocked: boolean;
  muted: boolean;
  sampleRate: number;
  compressorReductionDb: number;
  qilouProximity: number;
  riverProximity: number;
  engineDuckDb: number;
  vehicle: VehicleAudioDiagnostics | null;
}

/**
 * M4 Cinematic Six-Layer Vehicle & Spatial Soundscape AudioManager:
 * - Master Bus: DynamicsCompressorNode + gentle soft-clip safety limiter calibrated to -14 ~ -16 LUFS (0 clipping).
 * - Smart Frequency Ducking: Automatically attenuates BGM low-mid band (190 Hz) when engine load rises.
 * - Spatial Ambience Zones:
 *   - Subtropical Nanning city breeze + distant birdsong
 *   - Yongjiang River two-layer water waves + periodic distant cruise ferry horn
 *   - Sanjie Liangxiang Qilou market warm chatter + periodic Laoyoufen wok sizzle
 * - Vehicle Soundscape (delegated to VehicleAudioEngine):
 *   - 5 distinct AudioWorklet engines/motors + fallback, tire roll, quadratic wind, tunnel IR reverb,
 *     dual-formant tire screech, ignition crank, bus air-brake hiss, suspension thump, speed-graded collision,
 *     multi-harmonic dual-tone horns, and highway lamppost whooshes.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterCompressor: DynamicsCompressorNode | null = null;
  private masterLimiter: WaveShaperNode | null = null;
  private sfxBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // Exposed vehicle bus tap (kept as `motorGain` for M0/M4 verification compatibility)
  private motorGain: GainNode | null = null;
  private vehicleAudio: VehicleAudioEngine | null = null;

  // Layer 1 & 6: Continuous Spatial Ambient Zones + Weather Soundscape
  private windGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private riverLowGain: GainNode | null = null;
  private riverHighGain: GainNode | null = null;
  private waterfallLowGain: GainNode | null = null;
  private waterfallSprayGain: GainNode | null = null;
  private caveAmbGain: GainNode | null = null;
  private qilouChatterGain: GainNode | null = null;
  private birdCooldownSec = 3.5;
  private cricketCooldownSec = 2.6;
  private wokCooldownSec = 4.2;
  private boatHornCooldownSec = 9.5;
  private caveDripCooldownSec = 1.8;
  private lastQilouProx = 0;
  private lastRiverProx = 0;
  private lastWaterfallProx = 0;
  private lastCaveProx = 0;
  private worldAcousticZones: readonly AcousticZoneDef[] = [];

  public setWorldAcousticZones(zones: readonly AcousticZoneDef[]): void {
    this.worldAcousticZones = zones;
    this.vehicleAudio?.setWorldAcousticZones(zones);
  }

  private stepAccumSec = 0;
  private muted = false;
  private unlocked = false;
  private disposed = false;

  // Adaptive BGM + Exhibition & Engine Frequency-Selective Ducking
  private static readonly DEFAULT_MASTER_GAIN = 0.38;
  private bgmElement: HTMLAudioElement | null = null;
  private bgmSource: MediaElementAudioSourceNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmDuckEq: BiquadFilterNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTrackIndex = 0;
  private bgmMuted = false;
  private bgmVolume = 0.34;
  private bgmDucking = false;
  private bgmTunnelMode = false;
  private engineDuckFactor = 1.0;
  private lastEngineDuckDb = 0;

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
      this.masterGain.gain.setTargetAtTime(muted ? 0 : AudioManager.DEFAULT_MASTER_GAIN, now, 0.04);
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

        // Mastering Chain: sfxBus / motorGain / bgmGain -> DynamicsCompressor -> Soft Limiter -> MasterGain -> Destination
        this.masterCompressor = this.ctx.createDynamicsCompressor();
        this.masterCompressor.threshold.value = -16;
        this.masterCompressor.knee.value = 14;
        this.masterCompressor.ratio.value = 3.5;
        this.masterCompressor.attack.value = 0.005;
        this.masterCompressor.release.value = 0.16;

        this.masterLimiter = this.ctx.createWaveShaper();
        this.masterLimiter.curve = this.createMasterLimiterCurve();
        this.masterLimiter.oversample = '2x';

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : AudioManager.DEFAULT_MASTER_GAIN;

        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 1.0;

        this.motorGain = this.ctx.createGain();
        this.motorGain.gain.value = 1.0;

        this.sfxBus.connect(this.masterCompressor);
        this.motorGain.connect(this.masterCompressor);
        this.masterCompressor.connect(this.masterLimiter);
        this.masterLimiter.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.8);
        this.setupAmbientLayer(this.ctx);
        this.vehicleAudio = new VehicleAudioEngine(this.ctx, this.noiseBuffer, this.motorGain);
        this.vehicleAudio.setWorldAcousticZones(this.worldAcousticZones);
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

  private createMasterLimiterCurve(): Float32Array<ArrayBuffer> {
    // Linear up to ~0.78 (-2.1 dBFS), then smooth knee ceiling at 0.93 (-0.63 dBFS) -> 0 hard digital clipping
    const n = 2048;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    const knee = 0.78;
    const ceiling = 0.93;
    const headroom = ceiling - knee;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      const absX = Math.abs(x);
      if (absX <= knee) {
        curve[i] = x;
      } else {
        const excess = absX - knee;
        const shaped = knee + headroom * Math.tanh(excess / headroom);
        curve[i] = Math.sign(x) * shaped;
      }
    }
    return curve;
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Warm pink-ish noise via 3-tap Paul Kellet IIR filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.96300 * b1 + white * 0.2965164;
      b2 = 0.57000 * b2 + white * 1.0526913;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.1848) * 0.17));
    }
    return buffer;
  }

  private setupAmbientLayer(ctx: AudioContext): void {
    if (!this.noiseBuffer || !this.sfxBus) return;

    // 1A. Subtropical City Breeze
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
    this.windGain.gain.value = 0.042;

    windSrc.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.sfxBus);
    windSrc.start();
    windLfo.start();

    // 1B. Yongjiang River Two-Layer Water Waves (deep swell + shoreline shimmer)
    const riverLowSrc = ctx.createBufferSource();
    riverLowSrc.buffer = this.noiseBuffer;
    riverLowSrc.loop = true;
    const riverLowFilter = ctx.createBiquadFilter();
    riverLowFilter.type = 'bandpass';
    riverLowFilter.frequency.value = 260;
    riverLowFilter.Q.value = 0.7;

    const waveLfo = ctx.createOscillator();
    waveLfo.frequency.value = 0.19;
    const waveLfoDepth = ctx.createGain();
    waveLfoDepth.gain.value = 95;
    waveLfo.connect(waveLfoDepth);
    waveLfoDepth.connect(riverLowFilter.frequency);

    this.riverLowGain = ctx.createGain();
    this.riverLowGain.gain.value = 0.0001;
    riverLowSrc.connect(riverLowFilter);
    riverLowFilter.connect(this.riverLowGain);
    this.riverLowGain.connect(this.sfxBus);
    riverLowSrc.start();
    waveLfo.start();

    const riverHighSrc = ctx.createBufferSource();
    riverHighSrc.buffer = this.noiseBuffer;
    riverHighSrc.loop = true;
    const riverHighFilter = ctx.createBiquadFilter();
    riverHighFilter.type = 'bandpass';
    riverHighFilter.frequency.value = 1040;
    riverHighFilter.Q.value = 0.65;
    this.riverHighGain = ctx.createGain();
    this.riverHighGain.gain.value = 0.0001;
    riverHighSrc.connect(riverHighFilter);
    riverHighFilter.connect(this.riverHighGain);
    this.riverHighGain.connect(this.sfxBus);
    riverHighSrc.start();

    // 1C. Sanjie Liangxiang Qilou Warm Market Chatter Ambience
    const chatterSrc = ctx.createBufferSource();
    chatterSrc.buffer = this.noiseBuffer;
    chatterSrc.loop = true;

    const chatterF1 = ctx.createBiquadFilter();
    chatterF1.type = 'bandpass';
    chatterF1.frequency.value = 460;
    chatterF1.Q.value = 1.8;

    const chatterF2 = ctx.createBiquadFilter();
    chatterF2.type = 'bandpass';
    chatterF2.frequency.value = 1120;
    chatterF2.Q.value = 2.1;

    const chatterLfo = ctx.createOscillator();
    chatterLfo.frequency.value = 0.31;
    const chatterLfoDepth = ctx.createGain();
    chatterLfoDepth.gain.value = 120;
    chatterLfo.connect(chatterLfoDepth);
    chatterLfoDepth.connect(chatterF1.frequency);

    this.qilouChatterGain = ctx.createGain();
    this.qilouChatterGain.gain.value = 0.0001;

    chatterSrc.connect(chatterF1);
    chatterSrc.connect(chatterF2);
    chatterF1.connect(this.qilouChatterGain);
    chatterF2.connect(this.qilouChatterGain);
    this.qilouChatterGain.connect(this.sfxBus);
    chatterSrc.start();
    chatterLfo.start();

    // Continuous subtropical rain ambience bed (lowpass muffled inside tunnels!)
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;

    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 420;

    this.rainFilter = ctx.createBiquadFilter();
    this.rainFilter.type = 'lowpass';
    this.rainFilter.frequency.value = 3400;
    this.rainFilter.Q.value = 0.65;

    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0.0001;

    rainSrc.connect(rainHp);
    rainHp.connect(this.rainFilter);
    this.rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.sfxBus);
    rainSrc.start();

    // 1D. Canyon Waterfall Roar (deep plunging low-end + airy mist spray)
    const wfLowSrc = ctx.createBufferSource();
    wfLowSrc.buffer = this.noiseBuffer;
    wfLowSrc.loop = true;
    const wfLowFilter = ctx.createBiquadFilter();
    wfLowFilter.type = 'lowpass';
    wfLowFilter.frequency.value = 340;
    wfLowFilter.Q.value = 0.85;
    this.waterfallLowGain = ctx.createGain();
    this.waterfallLowGain.gain.value = 0.0001;
    wfLowSrc.connect(wfLowFilter);
    wfLowFilter.connect(this.waterfallLowGain);
    this.waterfallLowGain.connect(this.sfxBus);
    wfLowSrc.start();

    const wfSpraySrc = ctx.createBufferSource();
    wfSpraySrc.buffer = this.noiseBuffer;
    wfSpraySrc.loop = true;
    const wfSprayFilter = ctx.createBiquadFilter();
    wfSprayFilter.type = 'bandpass';
    wfSprayFilter.frequency.value = 1850;
    wfSprayFilter.Q.value = 0.55;
    this.waterfallSprayGain = ctx.createGain();
    this.waterfallSprayGain.gain.value = 0.0001;
    wfSpraySrc.connect(wfSprayFilter);
    wfSprayFilter.connect(this.waterfallSprayGain);
    this.waterfallSprayGain.connect(this.sfxBus);
    wfSpraySrc.start();

    // 1E. Subterranean Karst Cave Resonance Bed
    const caveSrc = ctx.createBufferSource();
    caveSrc.buffer = this.noiseBuffer;
    caveSrc.loop = true;
    const caveFilter = ctx.createBiquadFilter();
    caveFilter.type = 'bandpass';
    caveFilter.frequency.value = 115;
    caveFilter.Q.value = 2.6;
    this.caveAmbGain = ctx.createGain();
    this.caveAmbGain.gain.value = 0.0001;
    caveSrc.connect(caveFilter);
    caveFilter.connect(this.caveAmbGain);
    this.caveAmbGain.connect(this.sfxBus);
    caveSrc.start();
  }

  private setupBgmLayer(ctx: AudioContext): void {
    if (!this.masterCompressor || typeof Audio === 'undefined') return;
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

    // Frequency-selective engine ducking notch (carves 190 Hz low-mid out of BGM when revving!)
    this.bgmDuckEq = ctx.createBiquadFilter();
    this.bgmDuckEq.type = 'peaking';
    this.bgmDuckEq.frequency.value = 190;
    this.bgmDuckEq.Q.value = 0.85;
    this.bgmDuckEq.gain.value = 0;

    this.bgmGain = ctx.createGain();
    this.bgmGain.gain.value = this.computeEffectiveBgmGain();

    this.bgmSource.connect(this.bgmFilter);
    this.bgmFilter.connect(this.bgmDuckEq);
    this.bgmDuckEq.connect(this.bgmGain);
    this.bgmGain.connect(this.masterCompressor);
  }

  private computeEffectiveBgmGain(): number {
    if (this.muted || this.bgmMuted) return 0;
    const exhibitionFactor = this.bgmDucking ? 0.18 : 1.0;
    const tunnelFactor = this.bgmTunnelMode ? 1.06 : 1.0;
    return Math.min(1, this.bgmVolume * exhibitionFactor * tunnelFactor * this.engineDuckFactor);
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

  public getDiagnostics(): AudioManagerDiagnostics {
    return {
      unlocked: this.isUnlocked(),
      muted: this.muted,
      sampleRate: this.ctx?.sampleRate ?? 0,
      compressorReductionDb: Number((this.masterCompressor?.reduction ?? 0).toFixed(2)),
      qilouProximity: Number(this.lastQilouProx.toFixed(3)),
      riverProximity: Number(this.lastRiverProx.toFixed(3)),
      engineDuckDb: Number(this.lastEngineDuckDb.toFixed(2)),
      vehicle: this.vehicleAudio?.getDiagnostics() ?? null,
    };
  }

  /**
   * Per-frame continuous update for spatial ambience zones, footsteps,
   * six-layer vehicle soundscape, and engine-triggered BGM frequency ducking.
   */
  public update(dt: number, state: AudioFrameState): void {
    if (!this.ctx || this.ctx.state !== 'running' || this.disposed) return;
    const now = this.ctx.currentTime;
    const clampedDt = Math.min(0.08, Math.max(0.001, dt));

    // --- Adaptive BGM Tunnel Transition ---
    if (this.bgmTunnelMode !== state.inTunnel) {
      this.bgmTunnelMode = state.inTunnel;
      this.syncBgmGainSmooth(0.25);
      if (this.bgmFilter) {
        this.bgmFilter.frequency.setTargetAtTime(state.inTunnel ? 1650 : 18000, now, 0.28);
      }
    }

    // --- Six-Layer Vehicle Soundscape ---
    this.vehicleAudio?.update(clampedDt, state);

    // --- Smart Frequency-Selective BGM Ducking when engine is revving ---
    const engineLoad = state.isDriving ? (this.vehicleAudio?.getEngineLoad() ?? 0) : 0;
    const targetDuckDb = state.isDriving ? -Math.max(0, engineLoad - 0.15) * 7.8 : 0;
    const targetDuckFactor = state.isDriving ? 1 - Math.max(0, engineLoad - 0.15) * 0.34 : 1.0;
    this.lastEngineDuckDb = targetDuckDb;
    if (this.bgmDuckEq) {
      this.bgmDuckEq.gain.setTargetAtTime(targetDuckDb, now, 0.12);
    }
    if (Math.abs(targetDuckFactor - this.engineDuckFactor) > 0.015) {
      this.engineDuckFactor = targetDuckFactor;
      this.syncBgmGainSmooth(0.14);
    }

    // --- Spatial Ambience Zones + Weather Soundscape ---
    const rainInt = Math.max(0, Math.min(1, state.rainIntensity ?? 0));
    const nightFac = Math.max(0, Math.min(1, state.nightFactor ?? 0));
    const windMult = Math.max(0.5, Math.min(3.5, state.windStrength ?? 1.0));

    if (this.windGain) {
      const targetWind = state.inTunnel
        ? 0.012
        : (state.isDriving
            ? 0.025
            : 0.042 + Math.min(0.025, state.onFootSpeedMs * 0.003)) *
          (0.75 + 0.45 * windMult);
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.18);
    }

    if (this.rainGain && this.rainFilter) {
      const tunnelAtten = state.inTunnel ? 0.16 : state.isDriving ? 0.68 : 1.0;
      const targetRainGain = rainInt > 0.02 ? (0.04 + rainInt * 0.19) * tunnelAtten : 0.0001;
      const targetRainCutoff = state.inTunnel ? 620 : 2100 + rainInt * 2400;
      this.rainGain.gain.setTargetAtTime(targetRainGain, now, 0.25);
      this.rainFilter.frequency.setTargetAtTime(targetRainCutoff, now, 0.25);
    }

    // World-declared water/river/waterfall/cave acoustic zones (0 when world declares none!)
    let riverProx = 0;
    let waterfallProx = 0;
    let caveProx = 0;
    let qilouProx = 0;
    let hasCityRiverZone = false;
    if (!state.inTunnel) {
      for (const zone of this.worldAcousticZones) {
        if (zone.kind === 'river') {
          const p = evaluateAcousticZoneProximity(state.position, zone);
          riverProx = Math.max(riverProx, p);
          if (zone.id.includes('yongjiang')) hasCityRiverZone = true;
        } else if (zone.kind === 'waterfall') {
          waterfallProx = Math.max(
            waterfallProx,
            evaluateAcousticZoneProximity(state.position, zone)
          );
        } else if (zone.kind === 'cave') {
          caveProx = Math.max(caveProx, evaluateAcousticZoneProximity(state.position, zone));
        } else if (zone.kind === 'market') {
          qilouProx = Math.max(qilouProx, evaluateAcousticZoneProximity(state.position, zone));
        }
      }
    }
    this.lastRiverProx = riverProx;
    this.lastWaterfallProx = waterfallProx;
    this.lastCaveProx = caveProx;
    if (this.riverLowGain && this.riverHighGain) {
      const atten = state.isDriving ? 0.65 : 1.0;
      const rSq = riverProx * riverProx * atten;
      this.riverLowGain.gain.setTargetAtTime(Math.max(0.0001, rSq * 0.2), now, 0.22);
      this.riverHighGain.gain.setTargetAtTime(Math.max(0.0001, rSq * 0.11), now, 0.22);
    }
    if (this.waterfallLowGain && this.waterfallSprayGain) {
      const atten = state.isDriving ? 0.58 : 1.0;
      const wSq = waterfallProx * waterfallProx * atten;
      this.waterfallLowGain.gain.setTargetAtTime(Math.max(0.0001, wSq * 0.26), now, 0.2);
      this.waterfallSprayGain.gain.setTargetAtTime(Math.max(0.0001, wSq * 0.14), now, 0.2);
    }
    if (this.caveAmbGain) {
      const cSq = caveProx * caveProx;
      this.caveAmbGain.gain.setTargetAtTime(Math.max(0.0001, cSq * 0.22), now, 0.25);
    }

    // Echoing stalactite water drips inside karst caves
    if (!state.inTunnel && caveProx > 0.35) {
      this.caveDripCooldownSec -= clampedDt;
      if (this.caveDripCooldownSec <= 0) {
        this.caveDripCooldownSec = 1.1 + Math.random() * 2.2;
        this.playCaveWaterDrip(caveProx);
      }
    }

    // Distant ferry horn only on urban riverfronts (never inside mountain canyons/caves)
    if (
      !state.inTunnel &&
      hasCityRiverZone &&
      riverProx > 0.25 &&
      waterfallProx < 0.2 &&
      caveProx < 0.2 &&
      Math.abs(state.vehicleSpeedMs) < 25
    ) {
      this.boatHornCooldownSec -= clampedDt;
      if (this.boatHornCooldownSec <= 0) {
        this.boatHornCooldownSec = 14 + Math.random() * 11;
        this.playDistantRiverBoatHorn(riverProx);
      }
    }

    // World-declared market/arcade acoustic zone
    this.lastQilouProx = qilouProx;
    if (this.qilouChatterGain) {
      const atten = state.isDriving ? 0.42 : 1.0;
      const targetChatter = qilouProx * qilouProx * 0.14 * atten;
      this.qilouChatterGain.gain.setTargetAtTime(Math.max(0.0001, targetChatter), now, 0.25);
    }

    // Periodic market wok sizzle near declared market zones
    if (!state.inTunnel && qilouProx > 0.35 && Math.abs(state.vehicleSpeedMs) < 16) {
      this.wokCooldownSec -= clampedDt;
      if (this.wokCooldownSec <= 0) {
        this.wokCooldownSec = 4.2 + Math.random() * 5.0;
        this.playLaoyoufenWokSizzle(qilouProx * (state.isDriving ? 0.45 : 1.0));
      }
    }

    // Daytime subtropical birdsong <-> Nighttime summer cricket chorus (outdoors, calm weather)
    if (!state.inTunnel && Math.abs(state.vehicleSpeedMs) < 22) {
      if (nightFac < 0.45 && rainInt < 0.45) {
        this.birdCooldownSec -= clampedDt;
        if (this.birdCooldownSec <= 0) {
          this.birdCooldownSec = 4.8 + Math.random() * 5.2;
          this.playDistantBirdChirp();
        }
      } else if (nightFac >= 0.45 && rainInt < 0.55) {
        this.cricketCooldownSec -= clampedDt;
        if (this.cricketCooldownSec <= 0) {
          this.cricketCooldownSec = 2.8 + Math.random() * 4.4;
          this.playNightCricketChirp(Math.min(1, (nightFac - 0.35) * 1.4));
        }
      }
    }

    // --- On-Foot Surface-Aware Footsteps (shared world querySurface) ---
    if (!state.isDriving && !state.inTunnel && state.onFootGrounded && state.onFootSpeedMs > 0.8) {
      const interval = state.onFootSprinting ? 0.27 : 0.42;
      this.stepAccumSec += clampedDt;
      if (this.stepAccumSec >= interval) {
        this.stepAccumSec = 0;
        const surface = this.detectSurface(state.position);
        this.playFootstep(surface, state.onFootSprinting);
      }
    } else {
      this.stepAccumSec = 0.28;
    }
  }

  /**
   * Procedural delayed rolling thunder rumble paired with storm lightning flashes.
   */
  public playThunder(delaySec = 1.0, intensity = 0.85): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.muted || this.disposed) return;
    const now = this.ctx.currentTime + Math.max(0.05, delaySec);
    const clampedInt = Math.max(0.25, Math.min(1.0, intensity));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(240 + clampedInt * 140, now);
    lp.frequency.exponentialRampToValueAtTime(62, now + 2.9);
    lp.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.32 * clampedInt, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.14 * clampedInt, now + 0.85);
    gain.gain.linearRampToValueAtTime(0.22 * clampedInt, now + 1.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxBus);
    src.start(now);
    src.stop(now + 3.5);
  }

  private playNightCricketChirp(intensity: number): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.disposed) return;
    const now = this.ctx.currentTime;
    const pulses = 3 + Math.floor(Math.random() * 3);
    const baseFreq = 4150 + Math.random() * 520;
    for (let i = 0; i < pulses; i++) {
      const t0 = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, t0);
      osc.frequency.linearRampToValueAtTime(baseFreq + 95, t0 + 0.045);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.018 * intensity, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.068);

      osc.connect(gain);
      gain.connect(this.sfxBus);
      osc.start(t0);
      osc.stop(t0 + 0.072);
    }
  }

  private detectSurface(pos: Vec3Tuple): FootstepSurface {
    const surface = resolveRoadSurface(pos, 0);
    if (surface === 'grass' || surface === 'gravel' || surface === 'offroad-ramp') {
      return 'grass';
    }
    if (surface === 'asphalt' || surface === 'speedbump') {
      return 'asphalt';
    }
    return 'stone';
  }

  // =========================================================================
  // Spatial Ambient One-Shots (Qilou Wok Sizzle, Yongjiang Ferry Horn, Birds)
  // =========================================================================

  private playLaoyoufenWokSizzle(proximity: number): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const dur = 0.9 + Math.random() * 0.65;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3400 + Math.random() * 800, now);
    hp.frequency.exponentialRampToValueAtTime(2100, now + dur);
    hp.Q.value = 0.9;

    const g = this.ctx.createGain();
    const peak = 0.085 * Math.min(1, proximity);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.09);
    g.gain.setValueAtTime(peak * 0.78, now + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxBus);
    src.start(now, Math.random() * 1.0, dur + 0.05);
  }

  private playDistantRiverBoatHorn(proximity: number): void {
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const dur = 1.65;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 390;
    lp.Q.value = 0.8;

    const g = this.ctx.createGain();
    const peak = 0.052 * Math.min(1, proximity);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.24);
    g.gain.setValueAtTime(peak * 0.88, now + 1.1);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    lp.connect(g);
    g.connect(this.sfxBus);

    for (const freq of [130.81, 164.81]) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.connect(lp);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    }
  }

  private playDistantBirdChirp(): void {
    if (!this.ctx || !this.sfxBus) return;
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
      gain.connect(this.sfxBus);
      osc.start(start);
      osc.stop(start + 0.13);
    }
  }

  // =========================================================================
  // On-Foot & Vehicle Foley Public Methods
  // =========================================================================

  public playFootstep(surface: FootstepSurface, sprinting: boolean): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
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
    gain.connect(this.sfxBus);
    src.start(now, Math.random() * 1.4, 0.08);
  }

  public playJump(): void {
    if (!this.ctx || !this.sfxBus) return;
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
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLand(): void {
    if (!this.ctx || !this.sfxBus) return;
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
    gain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playVehicleDoor(kind: VehicleKind, entering: boolean): void {
    this.unlock();
    if (!this.ctx || !this.vehicleAudio) return;
    this.vehicleAudio.playIgnition(kind, entering);
  }

  public playHorn(kind: VehicleKind, freqs: number[]): void {
    this.unlock();
    if (!this.ctx || !this.vehicleAudio) return;
    this.vehicleAudio.playHorn(kind, freqs);
  }

  public playVehicleCollision(impactSpeedMs: number): void {
    if (!this.ctx || !this.vehicleAudio || this.ctx.state !== 'running') return;
    this.vehicleAudio.playCollisionImpact(impactSpeedMs);
  }

  public playSuspensionThump(intensity = 0.7, kind: VehicleKind = 'suv'): void {
    if (!this.ctx || !this.vehicleAudio || this.ctx.state !== 'running') return;
    this.vehicleAudio.playSuspensionThump(intensity, kind);
  }

  public playAirBrakeRelease(intensity = 0.85): void {
    if (!this.ctx || !this.vehicleAudio || this.ctx.state !== 'running') return;
    this.vehicleAudio.playAirBrakeRelease(intensity);
  }

  public triggerBackfire(intensity = 0.85): void {
    if (!this.ctx || !this.vehicleAudio || this.ctx.state !== 'running') return;
    this.vehicleAudio.triggerBackfire(intensity);
  }

  public triggerBov(intensity = 0.85): void {
    if (!this.ctx || !this.vehicleAudio || this.ctx.state !== 'running') return;
    this.vehicleAudio.triggerBov(intensity);
  }

  // --- UI & Positive-Feedback SFX ---
  public playUiConfirm(): void {
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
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
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playStampCeremony(): void {
    this.unlock();
    if (!this.ctx || !this.sfxBus) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    const tg = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(160, now);
    thud.frequency.exponentialRampToValueAtTime(55, now + 0.1);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.linearRampToValueAtTime(0.14, now + 0.01);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    thud.connect(tg);
    tg.connect(this.sfxBus);
    thud.start(now);
    thud.stop(now + 0.13);

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxBus) return;
      const t = now + 0.08 + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.075, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playCameraShutter(): void {
    this.unlock();
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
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
      g.connect(this.sfxBus);
      src.start(now + offset, Math.random() * 1.0, 0.05);
    }
  }

  private playCaveWaterDrip(proximity: number): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.disposed) return;
    const now = this.ctx.currentTime;
    const baseFreq = 980 + Math.random() * 720;
    const peak = 0.055 * Math.min(1, proximity);
    // Primary drop + 2 cavernous echoes
    for (const [delay, amp] of [
      [0, 1.0],
      [0.24, 0.42],
      [0.52, 0.18],
    ]) {
      const t = now + delay;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq * 0.72, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.48, t + 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak * amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  public playPaddleSplash(intensity = 0.75): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.muted || this.disposed) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.2, Math.min(1.2, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1100 + Math.random() * 350, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.24);
    bp.Q.value = 1.1;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.11 * amp, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now, Math.random() * 0.9, 0.28);
  }

  public playRapidWhoosh(intensity = 0.85): void {
    if (!this.ctx || !this.sfxBus || !this.noiseBuffer || this.muted || this.disposed) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.2, Math.min(1.2, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520, now);
    bp.frequency.exponentialRampToValueAtTime(1650, now + 0.22);
    bp.frequency.exponentialRampToValueAtTime(640, now + 0.56);
    bp.Q.value = 0.75;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.16 * amp, now + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(now, Math.random() * 0.6, 0.62);
  }

  public playRockBump(intensity = 0.7): void {
    if (!this.ctx || !this.sfxBus || this.muted || this.disposed) return;
    const now = this.ctx.currentTime;
    const amp = Math.max(0.2, Math.min(1.1, intensity));
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.14);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.18 * amp, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playBadgeChime(): void {
    this.unlock();
    if (!this.ctx || !this.sfxBus || this.muted || this.disposed) return;
    const now = this.ctx.currentTime;
    [587.33, 880.0, 1174.66].forEach((f, i) => {
      if (!this.ctx || !this.sfxBus) return;
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.08, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(g);
      g.connect(this.sfxBus);
      osc.start(t);
      osc.stop(t + 0.26);
    });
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
    this.vehicleAudio?.dispose();
    this.vehicleAudio = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export type { AudioSurfaceKind, VehicleAudioDiagnostics, VehicleAudioFrameState };
