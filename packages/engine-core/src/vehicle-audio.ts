import type {
  AcousticZoneDef,
  Vec3Tuple,
  VehicleKind,
  VehicleSurfaceKind,
} from '@guanglv/shared-protocol';
import { resolveRoadSurface } from './handling-profiles';
import {
  VEHICLE_AUDIO_WORKLET_CODE,
  VEHICLE_AUDIO_WORKLET_NAME,
  type WorkletEventMessage,
} from './vehicle-audio-worklet';
import { VehicleRegistry } from './vehicle-registry';

export type AudioSurfaceKind = VehicleSurfaceKind;

export interface VehicleAudioFrameState {
  position: Vec3Tuple;
  inTunnel: boolean;
  isDriving: boolean;
  vehicleKind: VehicleKind | null;
  vehicleSpeedMs: number;
  vehicleBoost: boolean;
  vehicleThrottle: number;
  /** Optional M3+ extended driving telemetry (gracefully estimated if omitted) */
  rpm?: number;
  idleRpm?: number;
  redlineRpm?: number;
  gearIndex?: number;
  maxGear?: number;
  isDrifting?: boolean;
  driftAngleDeg?: number;
  slipRatio?: number;
  surfaceKind?: AudioSurfaceKind;
  isBraking?: boolean;
  throttleLoad?: number;
  shiftKick?: number;
  suspensionCompression?: number;
  steerAmount?: number;
}

export interface VehicleAudioDiagnostics {
  usingWorklet: boolean;
  workletState: 'pending' | 'ready' | 'fallback';
  activeKind: VehicleKind | null;
  rpm: number;
  gearIndex: number;
  surfaceKind: AudioSurfaceKind;
  inTunnel: boolean;
  engineLoad: number;
  tireScreechLevel: number;
  windLevel: number;
}

interface GearboxSpec {
  idleRpm: number;
  redlineRpm: number;
  upshiftRpm: number;
  downshiftRpm: number;
  /** Top speed (m/s) covered by each forward gear */
  gearTopSpeedMs: readonly number[];
  /** Per-vehicle calibrated output gain targeting -14.5 ~ -15.5 LUFS */
  engineGain: number;
  /** Aerodynamic wind multiplier (open-top / scooter hear much more wind) */
  windScale: number;
  /** Tire noise multiplier */
  tireScale: number;
  /** Center frequency for fallback formant */
  fallbackFormantHz: number;
}

const VEHICLE_AUDIO_SPECS: Record<VehicleKind, GearboxSpec> = {
  escooter: {
    idleRpm: 0,
    redlineRpm: 4200,
    upshiftRpm: 4200,
    downshiftRpm: 0,
    gearTopSpeedMs: [24],
    engineGain: 0.42,
    windScale: 0.45,
    tireScale: 0.34,
    fallbackFormantHz: 260,
  },
  convertible: {
    idleRpm: 920,
    redlineRpm: 6800,
    upshiftRpm: 6250,
    downshiftRpm: 2600,
    gearTopSpeedMs: [12.5, 20.5, 28.5, 36.5, 44.0, 52.0],
    engineGain: 0.175,
    windScale: 0.52,
    tireScale: 0.38,
    fallbackFormantHz: 240,
  },
  suv: {
    idleRpm: 780,
    redlineRpm: 5600,
    upshiftRpm: 4850,
    downshiftRpm: 2050,
    gearTopSpeedMs: [10.5, 18.0, 26.0, 34.5, 44.0],
    engineGain: 0.19,
    windScale: 0.42,
    tireScale: 0.42,
    fallbackFormantHz: 130,
  },
  taxi: {
    idleRpm: 820,
    redlineRpm: 5800,
    upshiftRpm: 4950,
    downshiftRpm: 2100,
    gearTopSpeedMs: [10.0, 17.5, 25.0, 33.0, 42.0],
    engineGain: 0.40,
    windScale: 0.40,
    tireScale: 0.40,
    fallbackFormantHz: 340,
  },
  bus: {
    idleRpm: 640,
    redlineRpm: 2650,
    upshiftRpm: 2320,
    downshiftRpm: 1080,
    gearTopSpeedMs: [9.0, 16.5, 24.5, 35.0],
    engineGain: 0.18,
    windScale: 0.36,
    tireScale: 0.42,
    fallbackFormantHz: 100,
  },
};

/**
 * Six-Layer Physical Hybrid Vehicle Soundscape Engine:
 *  Layer 1: Per-vehicle AudioWorklet combustion/PWM engine (+ seamless native WebAudio fallback)
 *  Layer 2: Surface-aware tire roll noise (asphalt / granite joint clicks / grass & gravel grit)
 *  Layer 3: Quadratic high-speed wind (>60 km/h) + procedural tunnel early-reflection Convolver IR
 *  Layer 4: Dual-formant tire screech on drift/hard braking (+ gravel skid on unpaved terrain)
 *  Layer 5: Mechanical Foley (starter ignition, bus air-brake hiss, suspension thump, speed-graded collision, multi-harmonic horns)
 *  Layer 6: Highway roadside lamppost/pier whoosh pulses (paired with AudioManager spatial ambience)
 */
export class VehicleAudioEngine {
  private readonly ctx: AudioContext;
  private readonly noiseBuffer: AudioBuffer;
  private readonly gritBuffer: AudioBuffer;

  /** Unified vehicle bus (also tapped by M0/M4 verification scripts as `motorGain`) */
  public readonly outputBus: GainNode;

  // Routing & Tunnel Reverb
  private readonly dryBus: GainNode;
  private readonly tunnelSend: GainNode;
  private readonly tunnelConvolver: ConvolverNode;
  private readonly tunnelReturn: GainNode;
  private readonly tunnelRumbleGain: GainNode;

  // Layer 1: AudioWorklet + Seamless Native Fallback
  private workletNode: AudioWorkletNode | null = null;
  private workletGain: GainNode | null = null;
  private workletState: 'pending' | 'ready' | 'fallback' = 'pending';
  private workletBlobUrl: string | null = null;

  private readonly fallbackBus: GainNode;
  private readonly fallbackOscMain: OscillatorNode;
  private readonly fallbackOscHarm: OscillatorNode;
  private readonly fallbackOscSub: OscillatorNode;
  private readonly fallbackNoiseGain: GainNode;
  private readonly fallbackShaper: WaveShaperNode;
  private readonly fallbackFormant: BiquadFilterNode;
  private readonly fallbackLp: BiquadFilterNode;
  private readonly engineTrimGain: GainNode;

  // Layer 2: Surface Tire Roll
  private readonly tireSmoothFilter: BiquadFilterNode;
  private readonly tireGritFilter: BiquadFilterNode;
  private readonly tireSmoothGain: GainNode;
  private readonly tireGritGain: GainNode;
  private graniteSeamAccumM = 0;

  // Layer 3: High-Speed Aerodynamic Wind
  private readonly windFilter: BiquadFilterNode;
  private readonly windGain: GainNode;

  // Layer 4: Tire Screech (Dual-Formant Asphalt + Unpaved Gravel Skid)
  private readonly screechF1: BiquadFilterNode;
  private readonly screechF2: BiquadFilterNode;
  private readonly screechGravelFilter: BiquadFilterNode;
  private readonly screechAsphaltGain: GainNode;
  private readonly screechGravelGain: GainNode;

  // Internal continuous state & telemetry estimation
  private activeKind: VehicleKind | null = null;
  private estGear = 1;
  private estRpm = 900;
  private ignitionFlare = 0;
  private prevThrottle = 0;
  private prevBoost = false;
  private prevGear = 1;
  private prevSpeedMs = 0;
  private prevBraking = false;
  private prevSuspension = 0;
  private prevSurface: AudioSurfaceKind = 'asphalt';
  private busAirBrakeArmed = false;
  private busAirBrakeCooldown = 0;
  private backfireCooldown = 0;
  private bovCooldown = 0;
  private bumpCooldown = 0;
  private shiftCooldown = 0;
  private whooshAccumM = 0;
  private lastEngineLoad = 0;
  private lastScreechLevel = 0;
  private lastWindLevel = 0;
  private worldAcousticZones: readonly AcousticZoneDef[] = [];

  public setWorldAcousticZones(zones: readonly AcousticZoneDef[]): void {
    this.worldAcousticZones = zones;
  }
  private lastInTunnel = false;
  private disposed = false;

  constructor(ctx: AudioContext, noiseBuffer: AudioBuffer, destination: AudioNode) {
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;
    this.gritBuffer = this.createGritNoiseBuffer(ctx, 2.2);

    this.outputBus = ctx.createGain();
    this.outputBus.gain.value = 1.0;
    this.outputBus.connect(destination);

    this.dryBus = ctx.createGain();
    this.dryBus.gain.value = 1.0;
    this.dryBus.connect(this.outputBus);

    // --- Tunnel Early-Reflection Cavity Reverb ---
    this.tunnelSend = ctx.createGain();
    this.tunnelSend.gain.value = 0.0001;
    this.tunnelConvolver = ctx.createConvolver();
    this.tunnelConvolver.buffer = this.createTunnelImpulseResponse(ctx, 1.05);
    this.tunnelReturn = ctx.createGain();
    this.tunnelReturn.gain.value = 0.72;
    this.tunnelSend.connect(this.tunnelConvolver);
    this.tunnelConvolver.connect(this.tunnelReturn);
    this.tunnelReturn.connect(this.outputBus);

    // Subtle tunnel low-frequency cavity rumble
    const tunnelNoise = ctx.createBufferSource();
    tunnelNoise.buffer = this.noiseBuffer;
    tunnelNoise.loop = true;
    const tunnelLp = ctx.createBiquadFilter();
    tunnelLp.type = 'bandpass';
    tunnelLp.frequency.value = 128;
    tunnelLp.Q.value = 1.4;
    this.tunnelRumbleGain = ctx.createGain();
    this.tunnelRumbleGain.gain.value = 0.0001;
    tunnelNoise.connect(tunnelLp);
    tunnelLp.connect(this.tunnelRumbleGain);
    this.tunnelRumbleGain.connect(this.outputBus);
    tunnelNoise.start();

    // --- Layer 1: Engine Trim & Seamless Native Fallback Chain ---
    this.engineTrimGain = ctx.createGain();
    this.engineTrimGain.gain.value = 0.72;
    this.engineTrimGain.connect(this.dryBus);
    this.engineTrimGain.connect(this.tunnelSend);

    this.fallbackBus = ctx.createGain();
    this.fallbackBus.gain.value = 0.0001;
    this.fallbackBus.connect(this.engineTrimGain);

    this.fallbackOscMain = ctx.createOscillator();
    this.fallbackOscHarm = ctx.createOscillator();
    this.fallbackOscSub = ctx.createOscillator();
    this.fallbackOscMain.type = 'sawtooth';
    this.fallbackOscHarm.type = 'triangle';
    this.fallbackOscSub.type = 'sine';

    const fbMainGain = ctx.createGain();
    fbMainGain.gain.value = 0.48;
    const fbHarmGain = ctx.createGain();
    fbHarmGain.gain.value = 0.3;
    const fbSubGain = ctx.createGain();
    fbSubGain.gain.value = 0.42;

    const fbAirNoise = ctx.createBufferSource();
    fbAirNoise.buffer = this.noiseBuffer;
    fbAirNoise.loop = true;
    this.fallbackNoiseGain = ctx.createGain();
    this.fallbackNoiseGain.gain.value = 0.16;

    this.fallbackShaper = ctx.createWaveShaper();
    this.fallbackShaper.curve = this.createSoftClipCurve(2.4);
    this.fallbackShaper.oversample = '2x';

    this.fallbackFormant = ctx.createBiquadFilter();
    this.fallbackFormant.type = 'peaking';
    this.fallbackFormant.frequency.value = 280;
    this.fallbackFormant.Q.value = 1.8;
    this.fallbackFormant.gain.value = 7.5;

    this.fallbackLp = ctx.createBiquadFilter();
    this.fallbackLp.type = 'lowpass';
    this.fallbackLp.frequency.value = 950;
    this.fallbackLp.Q.value = 0.85;

    this.fallbackOscMain.connect(fbMainGain);
    this.fallbackOscHarm.connect(fbHarmGain);
    this.fallbackOscSub.connect(fbSubGain);
    fbAirNoise.connect(this.fallbackNoiseGain);

    fbMainGain.connect(this.fallbackShaper);
    fbHarmGain.connect(this.fallbackShaper);
    fbSubGain.connect(this.fallbackShaper);
    this.fallbackNoiseGain.connect(this.fallbackShaper);

    this.fallbackShaper.connect(this.fallbackFormant);
    this.fallbackFormant.connect(this.fallbackLp);
    this.fallbackLp.connect(this.fallbackBus);

    this.fallbackOscMain.start();
    this.fallbackOscHarm.start();
    this.fallbackOscSub.start();
    fbAirNoise.start();

    // --- Layer 2: Surface-Aware Tire Roll ---
    const tireSmoothSrc = ctx.createBufferSource();
    tireSmoothSrc.buffer = this.noiseBuffer;
    tireSmoothSrc.loop = true;
    this.tireSmoothFilter = ctx.createBiquadFilter();
    this.tireSmoothFilter.type = 'bandpass';
    this.tireSmoothFilter.frequency.value = 420;
    this.tireSmoothFilter.Q.value = 0.72;
    this.tireSmoothGain = ctx.createGain();
    this.tireSmoothGain.gain.value = 0.0001;
    tireSmoothSrc.connect(this.tireSmoothFilter);
    this.tireSmoothFilter.connect(this.tireSmoothGain);
    this.tireSmoothGain.connect(this.dryBus);
    this.tireSmoothGain.connect(this.tunnelSend);
    tireSmoothSrc.start();

    const tireGritSrc = ctx.createBufferSource();
    tireGritSrc.buffer = this.gritBuffer;
    tireGritSrc.loop = true;
    this.tireGritFilter = ctx.createBiquadFilter();
    this.tireGritFilter.type = 'bandpass';
    this.tireGritFilter.frequency.value = 1450;
    this.tireGritFilter.Q.value = 0.95;
    this.tireGritGain = ctx.createGain();
    this.tireGritGain.gain.value = 0.0001;
    tireGritSrc.connect(this.tireGritFilter);
    this.tireGritFilter.connect(this.tireGritGain);
    this.tireGritGain.connect(this.dryBus);
    tireGritSrc.start();

    // --- Layer 3: High-Speed Aerodynamic Wind ---
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 540;
    this.windFilter.Q.value = 0.65;

    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.42;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 95;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(this.windFilter.frequency);

    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.0001;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.dryBus);
    windSrc.start();
    windLfo.start();

    // --- Layer 4: Dual-Formant Tire Screech + Gravel Skid ---
    const screechSrc = ctx.createBufferSource();
    screechSrc.buffer = this.noiseBuffer;
    screechSrc.loop = true;

    const screechLfo = ctx.createOscillator();
    screechLfo.frequency.value = 14.5;
    const screechLfoDepth = ctx.createGain();
    screechLfoDepth.gain.value = 65;
    screechLfo.connect(screechLfoDepth);

    this.screechF1 = ctx.createBiquadFilter();
    this.screechF1.type = 'bandpass';
    this.screechF1.frequency.value = 1120;
    this.screechF1.Q.value = 7.5;

    this.screechF2 = ctx.createBiquadFilter();
    this.screechF2.type = 'bandpass';
    this.screechF2.frequency.value = 2180;
    this.screechF2.Q.value = 8.5;

    screechLfoDepth.connect(this.screechF1.frequency);
    screechLfoDepth.connect(this.screechF2.frequency);

    this.screechAsphaltGain = ctx.createGain();
    this.screechAsphaltGain.gain.value = 0.0001;

    screechSrc.connect(this.screechF1);
    screechSrc.connect(this.screechF2);
    this.screechF1.connect(this.screechAsphaltGain);
    this.screechF2.connect(this.screechAsphaltGain);
    this.screechAsphaltGain.connect(this.dryBus);
    this.screechAsphaltGain.connect(this.tunnelSend);

    this.screechGravelFilter = ctx.createBiquadFilter();
    this.screechGravelFilter.type = 'bandpass';
    this.screechGravelFilter.frequency.value = 1320;
    this.screechGravelFilter.Q.value = 0.7;
    this.screechGravelGain = ctx.createGain();
    this.screechGravelGain.gain.value = 0.0001;

    tireGritSrc.connect(this.screechGravelFilter);
    this.screechGravelFilter.connect(this.screechGravelGain);
    this.screechGravelGain.connect(this.dryBus);

    screechSrc.start();
    screechLfo.start();

    // Boot AudioWorklet asynchronously (seamless promotion from fallback once ready)
    void this.initAudioWorklet();
  }

  private async initAudioWorklet(): Promise<void> {
    if (
      this.disposed ||
      typeof window === 'undefined' ||
      !this.ctx.audioWorklet ||
      typeof AudioWorkletNode === 'undefined' ||
      typeof Blob === 'undefined' ||
      typeof URL === 'undefined'
    ) {
      this.workletState = 'fallback';
      return;
    }

    try {
      const blob = new Blob([VEHICLE_AUDIO_WORKLET_CODE], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      this.workletBlobUrl = blobUrl;
      await this.ctx.audioWorklet.addModule(blobUrl);
      if (this.disposed) return;

      const node = new AudioWorkletNode(this.ctx, VEHICLE_AUDIO_WORKLET_NAME, {
        numberOfInputs: 0,
        numberOfOutputs: 1,
        outputChannelCount: [1],
      });
      const gain = this.ctx.createGain();
      gain.gain.value = 1.0;
      node.connect(gain);
      gain.connect(this.engineTrimGain);

      this.workletNode = node;
      this.workletGain = gain;
      this.workletState = 'ready';

      // Fade fallback down smoothly so there is zero click
      const now = this.ctx.currentTime;
      this.fallbackBus.gain.setTargetAtTime(0.0001, now, 0.03);
    } catch {
      this.workletState = 'fallback';
    }
  }

  public getEngineLoad(): number {
    return this.lastEngineLoad;
  }

  public getDiagnostics(): VehicleAudioDiagnostics {
    return {
      usingWorklet: this.workletState === 'ready' && this.workletNode !== null,
      workletState: this.workletState,
      activeKind: this.activeKind,
      rpm: Math.round(this.estRpm),
      gearIndex: this.estGear,
      surfaceKind: this.prevSurface,
      inTunnel: this.lastInTunnel,
      engineLoad: Number(this.lastEngineLoad.toFixed(3)),
      tireScreechLevel: Number(this.lastScreechLevel.toFixed(3)),
      windLevel: Number(this.lastWindLevel.toFixed(3)),
    };
  }

  private postWorklet(msg: WorkletEventMessage): void {
    try {
      this.workletNode?.port.postMessage(msg);
    } catch {
      // Ignore closed port
    }
  }

  public update(dt: number, state: VehicleAudioFrameState): void {
    if (this.disposed) return;
    const now = this.ctx.currentTime;
    const clampedDt = Math.min(0.08, Math.max(0.001, dt));

    this.backfireCooldown = Math.max(0, this.backfireCooldown - clampedDt);
    this.bovCooldown = Math.max(0, this.bovCooldown - clampedDt);
    this.bumpCooldown = Math.max(0, this.bumpCooldown - clampedDt);
    this.shiftCooldown = Math.max(0, this.shiftCooldown - clampedDt);
    this.busAirBrakeCooldown = Math.max(0, this.busAirBrakeCooldown - clampedDt);
    this.ignitionFlare = Math.max(0, this.ignitionFlare - clampedDt * 1.9);

    // Tunnel cavity early-reflection send & low-end rumble
    this.lastInTunnel = state.inTunnel;
    const targetTunnelSend = state.inTunnel ? 0.56 : 0.0001;
    const targetTunnelRumble = state.inTunnel
      ? 0.045 + Math.min(0.09, Math.abs(state.vehicleSpeedMs) * 0.0022)
      : 0.0001;
    this.tunnelSend.gain.setTargetAtTime(targetTunnelSend, now, 0.14);
    this.tunnelRumbleGain.gain.setTargetAtTime(targetTunnelRumble, now, 0.16);

    if (!state.isDriving || !state.vehicleKind) {
      this.activeKind = null;
      this.lastEngineLoad = 0;
      this.lastScreechLevel = 0;
      this.lastWindLevel = 0;
      this.silenceAll(now);
      return;
    }

    const kind = state.vehicleKind;
    const vehDef = VehicleRegistry.get(kind);
    const caps = vehDef.descriptor.capabilities;
    const audioSpec = vehDef.audio;
    const spec = VEHICLE_AUDIO_SPECS[kind] ?? {
      idleRpm: vehDef.handling.idleRpm,
      redlineRpm: vehDef.handling.redlineRpm,
      upshiftRpm: Math.round(vehDef.handling.redlineRpm * 0.88),
      downshiftRpm: Math.round(vehDef.handling.idleRpm + (vehDef.handling.redlineRpm - vehDef.handling.idleRpm) * 0.28),
      gearTopSpeedMs: vehDef.handling.gearSpeedTops,
      engineGain: audioSpec.engineGain,
      windScale: audioSpec.windScale,
      tireScale: audioSpec.tireScale,
      fallbackFormantHz: audioSpec.fallbackFormantHz,
    };
    const speedMs = Math.abs(state.vehicleSpeedMs);
    const speedKmh = speedMs * 3.6;
    const throttle = Math.min(1, Math.max(0, state.throttleLoad ?? Math.abs(state.vehicleThrottle)));
    const boostVal = state.vehicleBoost ? 1 : 0;
    const surface = state.surfaceKind ?? this.detectRoadSurface(state.position, state.inTunnel);

    if (this.activeKind !== kind) {
      this.activeKind = kind;
      this.estGear = 1;
      this.prevGear = 1;
      this.estRpm = spec.idleRpm;
      this.busAirBrakeArmed = false;
      this.postWorklet({ type: 'reset' });
    }

    // --- 1. Resolve RPM & Gear (prefer M3 telemetry & map cleanly into M4 DSP calibration range!) ---
    let gearChangedUp = false;
    let gearChangedDown = false;
    let rawRpm: number;
    let rpmNorm: number;
    let dspRpm: number;
    let gearIndex: number;

    if (typeof state.rpm === 'number' && Number.isFinite(state.rpm)) {
      const physIdle = state.idleRpm ?? vehDef.handling.idleRpm;
      const physRedline = state.redlineRpm ?? vehDef.handling.redlineRpm;
      rawRpm = state.rpm + this.ignitionFlare * audioSpec.ignitionFlareRpm;
      rpmNorm = Math.min(1, Math.max(0, (rawRpm - physIdle) / Math.max(1, physRedline - physIdle)));
      // Map physical normalized RPM [0..1] into the Worklet's calibrated DSP RPM span
      dspRpm = spec.idleRpm + rpmNorm * (spec.redlineRpm - spec.idleRpm);
      gearIndex = state.gearIndex ?? this.estGear;
      gearChangedUp = gearIndex > this.prevGear;
      gearChangedDown = gearIndex < this.prevGear;
      this.estGear = gearIndex;
      this.estRpm = rawRpm;
    } else {
      const est = this.estimateRpmAndGear(kind, spec, speedMs, throttle, state.vehicleBoost, clampedDt);
      dspRpm = est.rpm + this.ignitionFlare * audioSpec.ignitionFlareRpm;
      rawRpm = dspRpm;
      rpmNorm = Math.min(1, Math.max(0, (dspRpm - spec.idleRpm) / Math.max(1, spec.redlineRpm - spec.idleRpm)));
      gearIndex = est.gear;
      gearChangedUp = est.upshifted;
      gearChangedDown = est.downshifted;
    }

    const rpm = dspRpm;
    const engineLoad = Math.min(1, throttle * 0.65 + rpmNorm * 0.35 + boostVal * 0.25);
    this.lastEngineLoad = engineLoad;

    // --- 2. Trigger Capability-Driven Dynamic Acoustic Events ---
    const throttleDroppedHard = this.prevThrottle > 0.68 && throttle < 0.16;
    const shiftEvent = gearChangedUp || (state.shiftKick ?? 0) > 0.38;

    // Exhaust overrun burble for sports vehicles (driven by `capabilities.hasExhaustPop`)
    if (
      caps.hasExhaustPop &&
      this.backfireCooldown <= 0 &&
      ((throttleDroppedHard && rpmNorm > 0.62) || (shiftEvent && state.vehicleBoost && gearIndex >= 3 && rpmNorm > 0.72))
    ) {
      const intensity = throttleDroppedHard ? 0.52 : 0.58;
      this.triggerBackfire(intensity);
      this.backfireCooldown = 1.1;
    }

    // Turbo BOV sigh when releasing Shift-Boost (driven by `capabilities.hasBlowOffValve`)
    if (
      caps.hasBlowOffValve &&
      this.bovCooldown <= 0 &&
      this.prevBoost &&
      !state.vehicleBoost &&
      speedKmh > 55
    ) {
      this.triggerBov(0.72);
      this.bovCooldown = 0.85;
    }

    // Heavy pneumatic air-brake hiss (driven by `capabilities.hasAirBrake`)
    const isBraking =
      state.isBraking ??
      ((state.vehicleThrottle < -0.15 && speedMs > 1.2) ||
        (this.prevSpeedMs - speedMs > clampedDt * 8.5 && speedMs > 0.4));
    if (caps.hasAirBrake) {
      if (speedKmh > 22) {
        this.busAirBrakeArmed = true;
      }
      const cameToStop = this.busAirBrakeArmed && this.prevSpeedMs > 1.8 && speedMs <= 1.2;
      const releasedHardBrake = this.prevBraking && !isBraking && this.prevSpeedMs > 7.5;
      if ((cameToStop || releasedHardBrake) && this.busAirBrakeCooldown <= 0) {
        this.playAirBrakeRelease(cameToStop ? 0.95 : 0.72);
        this.busAirBrakeArmed = false;
        this.busAirBrakeCooldown = 1.4;
      }
    }

    // Suspension thump when crossing speedbumps or hitting heavy compression impulses (0..1 normalized!)
    const suspComp = state.suspensionCompression ?? 0;
    const crossedBump = surface === 'speedbump' && this.prevSurface !== 'speedbump' && speedMs > 2.2;
    const heavySuspHit = suspComp - this.prevSuspension > 0.28 && speedMs > 3.0;
    if ((crossedBump || heavySuspHit) && this.bumpCooldown <= 0) {
      this.playSuspensionThump(Math.min(1, 0.48 + speedMs * 0.025 + suspComp * 0.35), kind);
      this.bumpCooldown = 0.22;
    }

    // --- 3. Drive Layer 1 (AudioWorklet or Seamless Native Fallback) ---
    const dynamicGain = audioSpec.engineGain * (0.76 + throttle * 0.28 + boostVal * 0.14);
    this.engineTrimGain.gain.setTargetAtTime(dynamicGain, now, 0.05);

    if (this.workletState === 'ready' && this.workletNode) {
      const p = this.workletNode.parameters;
      p.get('kind')?.setValueAtTime(audioSpec.workletIndex, now);
      p.get('rpm')?.setTargetAtTime(rpm, now, 0.032);
      p.get('throttle')?.setTargetAtTime(throttle, now, 0.04);
      p.get('boost')?.setTargetAtTime(boostVal, now, 0.05);
      p.get('speedKmh')?.setTargetAtTime(speedKmh, now, 0.05);
      p.get('active')?.setTargetAtTime(1.0, now, 0.04);
      this.fallbackBus.gain.setTargetAtTime(0.0001, now, 0.04);
    } else {
      this.updateFallbackSynth(kind, spec, rpm, rpmNorm, throttle, boostVal, speedKmh, now);
    }

    // --- 4. Drive Layer 2: Surface-Aware Tire Roll Noise ---
    const speedNorm = Math.min(1.4, speedKmh / 110);
    const baseTireGain = speedMs > 0.4 ? Math.min(0.32, Math.pow(speedNorm, 1.15) * 0.24 * spec.tireScale) : 0.0001;

    if (surface === 'grass' || surface === 'gravel' || surface === 'offroad-ramp') {
      // Unpaved terrain: darker muffled rumble + crunchy grit particles
      this.tireSmoothFilter.frequency.setTargetAtTime(240 + speedKmh * 2.2, now, 0.08);
      this.tireSmoothFilter.Q.setTargetAtTime(0.65, now, 0.08);
      this.tireSmoothGain.gain.setTargetAtTime(baseTireGain * 0.85, now, 0.08);

      this.tireGritFilter.frequency.setTargetAtTime(surface === 'gravel' ? 1680 + speedKmh * 7 : 1080 + speedKmh * 5, now, 0.08);
      this.tireGritGain.gain.setTargetAtTime(baseTireGain * (surface === 'gravel' ? 1.18 : 0.88), now, 0.08);
    } else if (surface === 'granite') {
      // Granite plaza slabs: crisper mid-high roll + periodic slab seam ticks
      this.tireSmoothFilter.frequency.setTargetAtTime(520 + speedKmh * 3.8, now, 0.08);
      this.tireSmoothFilter.Q.setTargetAtTime(0.95, now, 0.08);
      this.tireSmoothGain.gain.setTargetAtTime(baseTireGain * 0.92, now, 0.08);
      this.tireGritGain.gain.setTargetAtTime(baseTireGain * 0.14, now, 0.08);

      this.graniteSeamAccumM += speedMs * clampedDt;
      if (this.graniteSeamAccumM >= 2.4 && speedMs > 1.8) {
        this.graniteSeamAccumM = 0;
        this.playGraniteSeamClick(Math.min(1, speedMs / 18));
      }
    } else {
      // Smooth asphalt hum
      this.tireSmoothFilter.frequency.setTargetAtTime(340 + speedKmh * 4.4, now, 0.08);
      this.tireSmoothFilter.Q.setTargetAtTime(0.75, now, 0.08);
      this.tireSmoothGain.gain.setTargetAtTime(baseTireGain, now, 0.08);
      this.tireGritGain.gain.setTargetAtTime(0.0001, now, 0.08);
    }

    // --- 5. Drive Layer 3: High-Speed Quadratic Wind (> 60 km/h) ---
    const windExcess = Math.max(0, speedKmh - 60);
    const windQuad = Math.min(1.0, Math.pow(windExcess / 95, 2));
    const windTarget = state.inTunnel
      ? windQuad * 0.08
      : (0.004 + windQuad * 0.28) * spec.windScale;
    this.lastWindLevel = windTarget;
    this.windFilter.frequency.setTargetAtTime(360 + speedKmh * 5.2, now, 0.1);
    this.windGain.gain.setTargetAtTime(Math.max(0.0001, windTarget), now, 0.1);

    // --- 6. Drive Layer 4: Tire Screech / Unpaved Skid ---
    const slip = Math.max(
      state.slipRatio ?? 0,
      state.isDrifting ? 0.72 + Math.min(0.28, Math.abs(state.driftAngleDeg ?? 18) / 45) : 0,
      isBraking && speedKmh > 38 ? Math.min(0.85, (speedKmh - 35) / 65) : 0,
      Math.abs(state.steerAmount ?? 0) > 0.78 && speedKmh > 78 ? 0.42 : 0
    );
    const screechIntensity = speedKmh > 14 && slip > 0.22 ? Math.min(1, (slip - 0.2) * 1.25) : 0;
    this.lastScreechLevel = screechIntensity;

    const unpaved = surface === 'grass' || surface === 'gravel' || surface === 'offroad-ramp';
    if (screechIntensity > 0.01) {
      if (unpaved) {
        this.screechAsphaltGain.gain.setTargetAtTime(0.0001, now, 0.06);
        this.screechGravelGain.gain.setTargetAtTime(screechIntensity * 0.34, now, 0.05);
      } else {
        const pitchShift = 0.92 + Math.min(0.24, speedKmh / 260);
        this.screechF1.frequency.setTargetAtTime(1080 * pitchShift, now, 0.05);
        this.screechF2.frequency.setTargetAtTime(2120 * pitchShift, now, 0.05);
        this.screechAsphaltGain.gain.setTargetAtTime(screechIntensity * 0.15, now, 0.045);
        this.screechGravelGain.gain.setTargetAtTime(0.0001, now, 0.06);
      }
    } else {
      this.screechAsphaltGain.gain.setTargetAtTime(0.0001, now, 0.07);
      this.screechGravelGain.gain.setTargetAtTime(0.0001, now, 0.07);
    }

    // --- 7. Highway Lamppost / Bridge Pier Wind Whoosh ---
    if (speedKmh > 55 && (state.inTunnel || this.isOnHighwayCorridor(state.position))) {
      this.whooshAccumM += speedMs * clampedDt;
      const spacingM = state.inTunnel ? 24 : 32;
      if (this.whooshAccumM >= spacingM) {
        this.whooshAccumM -= spacingM;
        this.playRoadsideWhoosh(speedMs, state.inTunnel);
      }
    } else {
      this.whooshAccumM = 0;
    }

    this.prevThrottle = throttle;
    this.prevBoost = state.vehicleBoost;
    this.prevGear = gearIndex;
    this.prevSpeedMs = speedMs;
    this.prevBraking = isBraking;
    this.prevSuspension = suspComp;
    this.prevSurface = surface;
  }

  private estimateRpmAndGear(
    kind: VehicleKind,
    spec: GearboxSpec,
    speedMs: number,
    throttle: number,
    boost: boolean,
    dt: number
  ): { rpm: number; gear: number; upshifted: boolean; downshifted: boolean } {
    if (kind === 'escooter') {
      const targetRpm = Math.min(spec.redlineRpm, (speedMs / 22) * 3800 + throttle * 450);
      this.estRpm += (targetRpm - this.estRpm) * Math.min(1, dt * 12);
      return { rpm: this.estRpm, gear: 1, upshifted: false, downshifted: false };
    }

    const maxGear = spec.gearTopSpeedMs.length;
    const gearIdx = Math.max(1, Math.min(maxGear, this.estGear));
    const topForGear = spec.gearTopSpeedMs[gearIdx - 1] ?? 35;
    const prevTop = gearIdx > 1 ? (spec.gearTopSpeedMs[gearIdx - 2] ?? 0) * 0.56 : 0;
    const ratio = Math.max(0, (speedMs - prevTop * 0.45) / Math.max(2, topForGear - prevTop * 0.45));

    // Smooth clutch/torque-converter engagement on launch (no abrupt RPM cliff at 0.6 m/s!)
    const launchSlip = Math.max(0, 1 - speedMs / 5.0) * throttle * (spec.redlineRpm - spec.idleRpm) * 0.14;
    let targetRpm =
      spec.idleRpm +
      Math.min(1.04, ratio) * (spec.redlineRpm - spec.idleRpm) * (boost ? 1.03 : 0.97) +
      throttle * 220 +
      launchSlip;

    let upshifted = false;
    let downshifted = false;

    if (this.shiftCooldown <= 0 && targetRpm >= spec.upshiftRpm && gearIdx < maxGear && throttle > 0.12) {
      this.estGear = gearIdx + 1;
      this.shiftCooldown = 0.38;
      upshifted = true;
      // Distinct, smooth realistic RPM drop on shift
      this.estRpm = Math.max(spec.idleRpm + 450, this.estRpm * 0.72);
      targetRpm = this.estRpm;
    } else if (
      this.shiftCooldown <= 0 &&
      (targetRpm <= spec.downshiftRpm || speedMs < prevTop * 0.72) &&
      gearIdx > 1
    ) {
      this.estGear = gearIdx - 1;
      this.shiftCooldown = 0.32;
      downshifted = true;
      this.estRpm = Math.min(spec.redlineRpm * 0.88, this.estRpm * 1.18);
      targetRpm = this.estRpm;
    }

    const slew = targetRpm > this.estRpm ? 6.5 : 4.5;
    this.estRpm += (Math.min(spec.redlineRpm, Math.max(spec.idleRpm, targetRpm)) - this.estRpm) * Math.min(1, dt * slew);
    return { rpm: this.estRpm, gear: this.estGear, upshifted, downshifted };
  }

  private updateFallbackSynth(
    kind: VehicleKind,
    spec: GearboxSpec,
    rpm: number,
    rpmNorm: number,
    throttle: number,
    boost: number,
    speedKmh: number,
    now: number
  ): void {
    if (kind === 'escooter') {
      const spdNorm = Math.min(1.2, speedKmh / 62);
      const moveGate = Math.min(1.0, spdNorm * 1.3 + throttle * 0.45);
      this.fallbackOscMain.type = 'sine';
      this.fallbackOscHarm.type = 'sine';
      this.fallbackOscSub.type = 'triangle';
      this.fallbackOscMain.frequency.setTargetAtTime(92 + spdNorm * 115 + throttle * 18, now, 0.05);
      this.fallbackOscHarm.frequency.setTargetAtTime(184 + spdNorm * 230 + throttle * 36, now, 0.05);
      this.fallbackOscSub.frequency.setTargetAtTime(280 + spdNorm * 185, now, 0.05);
      this.fallbackNoiseGain.gain.setTargetAtTime((0.06 + spdNorm * 0.16) * moveGate, now, 0.05);
      this.fallbackFormant.frequency.setTargetAtTime(280 + spdNorm * 220, now, 0.05);
      this.fallbackLp.frequency.setTargetAtTime(780 + spdNorm * 320, now, 0.05);
      this.fallbackBus.gain.setTargetAtTime((0.1 + spdNorm * 0.22 + throttle * 0.14) * moveGate, now, 0.05);
      return;
    }

    const cylFactor = kind === 'taxi' ? 2 : 3;
    const fireHz = Math.max(24, (rpm / 60) * cylFactor);
    this.fallbackOscMain.type = 'sawtooth';
    this.fallbackOscHarm.type = kind === 'convertible' ? 'sawtooth' : 'triangle';
    this.fallbackOscSub.type = 'sine';

    this.fallbackOscMain.frequency.setTargetAtTime(fireHz, now, 0.04);
    this.fallbackOscHarm.frequency.setTargetAtTime(fireHz * (kind === 'convertible' ? 1.5 : 2.0), now, 0.04);
    this.fallbackOscSub.frequency.setTargetAtTime(fireHz * 0.5, now, 0.04);
    this.fallbackNoiseGain.gain.setTargetAtTime(0.16 + throttle * 0.24, now, 0.05);
    this.fallbackFormant.frequency.setTargetAtTime(spec.fallbackFormantHz * (1 + rpmNorm * 0.9), now, 0.05);
    this.fallbackLp.frequency.setTargetAtTime(
      (kind === 'suv' || kind === 'bus' ? 480 : 950) + rpmNorm * 1200 + throttle * 900 + boost * 600,
      now,
      0.05
    );
    this.fallbackBus.gain.setTargetAtTime(0.32 + rpmNorm * 0.22 + throttle * 0.18, now, 0.05);
  }

  private silenceAll(now: number): void {
    if (this.workletNode) {
      this.workletNode.parameters.get('active')?.setTargetAtTime(0, now, 0.05);
    }
    this.fallbackBus.gain.setTargetAtTime(0.0001, now, 0.05);
    this.tireSmoothGain.gain.setTargetAtTime(0.0001, now, 0.06);
    this.tireGritGain.gain.setTargetAtTime(0.0001, now, 0.06);
    this.windGain.gain.setTargetAtTime(0.0001, now, 0.08);
    this.screechAsphaltGain.gain.setTargetAtTime(0.0001, now, 0.06);
    this.screechGravelGain.gain.setTargetAtTime(0.0001, now, 0.06);
  }

  // =========================================================================
  // Layer 5: Full Vehicle Foley Suite
  // =========================================================================

  /**
   * Realistic engine starter crank + ignition flare for combustion vehicles,
   * or friendly modern electric chime for E-Scooter.
   */
  public playIgnition(kind: VehicleKind, entering: boolean): void {
    const now = this.ctx.currentTime;

    if (kind === 'escooter') {
      const notes = entering ? [523.25, 659.25, 783.99] : [783.99, 523.25];
      notes.forEach((freq, idx) => {
        const t = now + idx * 0.068;
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc2.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        osc2.frequency.setValueAtTime(freq * 2, t);
        const g2 = this.ctx.createGain();
        g2.gain.value = 0.22;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.14, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        osc.connect(g);
        osc2.connect(g2);
        g2.connect(g);
        g.connect(this.dryBus);
        osc.start(t);
        osc2.start(t);
        osc.stop(t + 0.16);
        osc2.stop(t + 0.16);
      });
      return;
    }

    // Solid metallic car door latch thud first
    this.playDoorThud(entering, kind === 'bus');

    const vehDef = VehicleRegistry.get(kind);
    if (!entering) {
      // Heavy vehicles park with signature pneumatic handbrake release puff
      if (vehDef.descriptor.capabilities.hasAirBrake) {
        this.playAirBrakeRelease(0.85);
      }
      return;
    }

    // Combustion starter crank pulses ("哒-哒-哒" -> catch roar -> idle settle)
    const crankCount = kind === 'bus' ? 4 : kind === 'convertible' ? 2 : 3;
    const crankPeriod = kind === 'bus' ? 0.135 : kind === 'convertible' ? 0.095 : 0.11;
    const crankDelay = 0.12;

    this.postWorklet({ type: 'crank', kindIndex: vehDef.audio.workletIndex });
    this.ignitionFlare = kind === 'convertible' ? 1.15 : kind === 'suv' ? 0.95 : 0.8;

    for (let i = 0; i < crankCount; i++) {
      const t = now + crankDelay + i * crankPeriod;
      const osc = this.ctx.createOscillator();
      const filt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const baseHz = kind === 'bus' ? 56 : kind === 'suv' ? 74 : 92;
      osc.frequency.setValueAtTime(baseHz, t);
      osc.frequency.exponentialRampToValueAtTime(baseHz * 1.48, t + crankPeriod * 0.72);
      filt.type = 'bandpass';
      filt.frequency.value = kind === 'bus' ? 220 : 380;
      filt.Q.value = 1.6;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, t + crankPeriod * 0.88);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.dryBus);
      osc.start(t);
      osc.stop(t + crankPeriod);
    }

    // Catch-up combustion flare bark right after last crank
    const catchTime = now + crankDelay + crankCount * crankPeriod;
    const barkSrc = this.ctx.createBufferSource();
    barkSrc.buffer = this.noiseBuffer;
    const barkFilt = this.ctx.createBiquadFilter();
    barkFilt.type = 'bandpass';
    barkFilt.frequency.setValueAtTime(kind === 'convertible' ? 380 : kind === 'suv' ? 160 : kind === 'bus' ? 115 : 260, catchTime);
    barkFilt.Q.value = 1.3;
    const barkGain = this.ctx.createGain();
    barkGain.gain.setValueAtTime(0.0001, catchTime);
    barkGain.gain.linearRampToValueAtTime(kind === 'convertible' ? 0.36 : 0.28, catchTime + 0.035);
    barkGain.gain.exponentialRampToValueAtTime(0.0001, catchTime + 0.38);
    barkSrc.connect(barkFilt);
    barkFilt.connect(barkGain);
    barkGain.connect(this.dryBus);
    barkSrc.start(catchTime, 0.1, 0.42);
  }

  private playDoorThud(entering: boolean, heavy: boolean): void {
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 105 : entering ? 148 : 122, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 44, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(heavy ? 0.26 : 0.2, now + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.14);

    // Subtle latch click
    const click = this.ctx.createBufferSource();
    click.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now + 0.015);
    cg.gain.linearRampToValueAtTime(0.11, now + 0.022);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    click.connect(hp);
    hp.connect(cg);
    cg.connect(this.dryBus);
    click.start(now + 0.015, Math.random() * 1.1, 0.055);
  }

  public triggerBackfire(intensity = 0.85): void {
    if (this.workletState === 'ready' && this.workletNode) {
      this.postWorklet({ type: 'backfire', intensity });
      return;
    }
    // Fallback crackle & pop burst
    const now = this.ctx.currentTime;
    const count = intensity > 0.7 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const t = now + i * (0.055 + Math.random() * 0.035);
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 620 + Math.random() * 480;
      bp.Q.value = 1.1;
      const g = this.ctx.createGain();
      const amp = 0.42 * intensity * (1 - i * 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.dryBus);
      g.connect(this.tunnelSend);
      src.start(t, Math.random() * 1.2, 0.09);
    }
  }

  public triggerBov(intensity = 0.85): void {
    if (this.workletState === 'ready' && this.workletNode) {
      this.postWorklet({ type: 'bov', intensity });
      return;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3800, now);
    bp.frequency.exponentialRampToValueAtTime(1750, now + 0.24);
    bp.Q.value = 2.6;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.28 * intensity, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.dryBus);
    src.start(now, Math.random() * 1.0, 0.28);
  }

  /**
   * Heavy shuttle bus pneumatic air-brake discharge ("嘶——").
   */
  public playAirBrakeRelease(intensity = 0.85): void {
    const now = this.ctx.currentTime;
    const dur = 0.42 + intensity * 0.22;

    // Initial valve metallic pop
    const pop = this.ctx.createOscillator();
    const popG = this.ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(210, now);
    pop.frequency.exponentialRampToValueAtTime(68, now + 0.045);
    popG.gain.setValueAtTime(0.0001, now);
    popG.gain.linearRampToValueAtTime(0.18 * intensity, now + 0.005);
    popG.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    pop.connect(popG);
    popG.connect(this.dryBus);
    pop.start(now);
    pop.stop(now + 0.055);

    // High-pressure air discharge hiss sweeping down from 3.4 kHz -> 1.15 kHz
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3400, now);
    hp.frequency.exponentialRampToValueAtTime(1150, now + dur);
    hp.Q.value = 1.25;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.42 * intensity, now + 0.022);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(this.dryBus);
    g.connect(this.tunnelSend);
    src.start(now, Math.random() * 1.0, dur + 0.04);
  }

  /**
   * Suspension rubber bushing "咚-咚" thump over speedbumps / off-road undulations.
   */
  public playSuspensionThump(intensity = 0.7, kind: VehicleKind = 'suv'): void {
    const now = this.ctx.currentTime;
    const thumpSpec = VehicleRegistry.get(kind).audio.suspensionThump;
    const amp = Math.min(1, Math.max(0.2, intensity)) * 0.29 * thumpSpec.gainScale;
    const axleDelay = thumpSpec.axleDelaySec;
    for (let axle = 0; axle < 2; axle++) {
      const t = now + axle * axleDelay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const startHz = thumpSpec.startHz;
      osc.frequency.setValueAtTime(startHz * (axle === 0 ? 1.05 : 0.94), t);
      osc.frequency.exponentialRampToValueAtTime(34, t + 0.095);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp * (axle === 0 ? 1 : 0.85), t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g);
      g.connect(this.dryBus);
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  /**
   * Speed-graded vehicle collision thud (light scrape / medium bump / heavy impact).
   */
  public playCollisionImpact(impactSpeedMs: number): void {
    if (impactSpeedMs < 1.2) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, (impactSpeedMs - 1.2) / 14);

    // Low-end chassis impact thud
    const bodyOsc = this.ctx.createOscillator();
    const bodyG = this.ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(120 + norm * 55, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(28, now + 0.14 + norm * 0.1);
    bodyG.gain.setValueAtTime(0.0001, now);
    bodyG.gain.linearRampToValueAtTime(0.18 + norm * 0.32, now + 0.007);
    bodyG.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 + norm * 0.12);
    bodyOsc.connect(bodyG);
    bodyG.connect(this.dryBus);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.32);

    // Metallic/bumper transient crunch on medium+ impacts
    if (norm > 0.2) {
      const crunch = this.ctx.createBufferSource();
      crunch.buffer = this.gritBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(780 + norm * 1100, now);
      bp.Q.value = 1.4;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.0001, now);
      cg.gain.linearRampToValueAtTime(0.14 + norm * 0.24, now + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12 + norm * 0.14);
      crunch.connect(bp);
      bp.connect(cg);
      cg.connect(this.dryBus);
      cg.connect(this.tunnelSend);
      crunch.start(now, Math.random() * 1.0, 0.28);
    }
  }

  /**
   * Multi-harmonic, slightly detuned dual-tone vehicle horns:
   *  - Bus: deep brass dual air-horn with air onset
   *  - Convertible: rich snail-horn dual-tone with metallic shimmer
   *  - SUV / Taxi: warm realistic automotive dual-tone
   *  - E-Scooter: iconic Nanning crisp double-beep ("滴滴")
   */
  public playHorn(kind: VehicleKind, freqs: number[]): void {
    const now = this.ctx.currentTime;
    const hornSpec = VehicleRegistry.get(kind).audio.horn;

    if (hornSpec.style === 'escooter-double-beep') {
      const baseFreq = freqs[0] ?? hornSpec.freqs[0];
      for (const offset of [0, 0.125]) {
        const t = now + offset;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = baseFreq * 1.45;
        filt.Q.value = hornSpec.formantQ;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(hornSpec.gainPeak, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.092);
        filt.connect(g);
        g.connect(this.dryBus);
        g.connect(this.tunnelSend);

        for (const [mult, detune] of [
          [1, 0],
          [2, 4],
          [3, -5],
        ]) {
          const osc = this.ctx.createOscillator();
          osc.type = mult === 1 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(baseFreq * mult, t);
          osc.detune.value = detune;
          osc.connect(filt);
          osc.start(t);
          osc.stop(t + 0.11);
        }
      }
      return;
    }

    const dur = hornSpec.durationSec;
    const tonePair = freqs.length >= 2 ? freqs : hornSpec.freqs;

    const hornBus = this.ctx.createGain();
    hornBus.gain.setValueAtTime(0.0001, now);
    hornBus.gain.linearRampToValueAtTime(hornSpec.gainPeak, now + 0.022);
    hornBus.gain.setValueAtTime(hornSpec.gainPeak * 0.92, now + dur * 0.72);
    hornBus.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const hornShaper = this.ctx.createWaveShaper();
    hornShaper.curve = this.createSoftClipCurve(hornSpec.drive);

    const hornFormant = this.ctx.createBiquadFilter();
    hornFormant.type = 'bandpass';
    hornFormant.frequency.value = hornSpec.formantHz;
    hornFormant.Q.value = hornSpec.formantQ;

    hornShaper.connect(hornFormant);
    hornFormant.connect(hornBus);
    hornBus.connect(this.dryBus);
    hornBus.connect(this.tunnelSend);

    for (const f of tonePair) {
      for (const [detuneCents, wave, weight] of [
        [-4.5, 'sawtooth', 0.46],
        [4.5, 'sawtooth', 0.46],
        [0, 'square', 0.18],
      ] as const) {
        const osc = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(f, now);
        osc.detune.value = detuneCents;
        og.gain.value = weight;
        osc.connect(og);
        og.connect(hornShaper);
        osc.start(now);
        osc.stop(now + dur + 0.03);
      }
    }

    if (hornSpec.style === 'bus-air-horn') {
      const air = this.ctx.createBufferSource();
      air.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1450;
      bp.Q.value = 1.4;
      const ag = this.ctx.createGain();
      ag.gain.setValueAtTime(0.0001, now);
      ag.gain.linearRampToValueAtTime(0.14, now + 0.025);
      ag.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      air.connect(bp);
      bp.connect(ag);
      ag.connect(this.dryBus);
      air.start(now, Math.random() * 1.0, 0.26);
    }
  }

  private playGraniteSeamClick(intensity: number): void {
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420 + Math.random() * 160;
    bp.Q.value = 2.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032 * intensity, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.dryBus);
    src.start(now, Math.random() * 1.4, 0.04);
  }

  private playRoadsideWhoosh(speedMs: number, inTunnel: boolean): void {
    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.max(0.15, (speedMs - 15) / 26));
    const dur = Math.max(0.14, 0.32 - norm * 0.14);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(inTunnel ? 980 : 1280, now);
    bp.frequency.exponentialRampToValueAtTime(inTunnel ? 240 : 320, now + dur);
    bp.Q.value = 1.6;

    const g = this.ctx.createGain();
    const peak = (inTunnel ? 0.14 : 0.1) * norm;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + dur * 0.32);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.dryBus);
    src.start(now, Math.random() * 1.2, dur + 0.03);
  }

  // =========================================================================
  // World-Declared Surface & Corridor Helpers (zero hardcoded Hub coordinates!)
  // =========================================================================

  private detectRoadSurface(pos: Vec3Tuple, inTunnel: boolean): AudioSurfaceKind {
    if (inTunnel) return 'asphalt';
    return resolveRoadSurface(pos, 0);
  }

  private isOnHighwayCorridor(pos: Vec3Tuple): boolean {
    const [x, , z] = pos;
    for (const zone of this.worldAcousticZones) {
      if (zone.kind !== 'highway-corridor') continue;
      if (zone.shape === 'box' && zone.halfExtents) {
        if (
          Math.abs(x - zone.center[0]) <= zone.halfExtents[0] &&
          Math.abs(z - zone.center[2]) <= zone.halfExtents[1]
        ) {
          return true;
        }
      } else if (zone.shape === 'axis-x') {
        if (Math.abs(x - zone.center[0]) <= (zone.radiusM ?? 14)) {
          return true;
        }
      } else if (zone.shape === 'sphere') {
        if (Math.hypot(x - zone.center[0], z - zone.center[2]) <= (zone.radiusM ?? 18)) {
          return true;
        }
      }
    }
    return false;
  }

  // =========================================================================
  // Procedural DSP Buffer Generators
  // =========================================================================

  private createSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * drive);
    }
    return curve;
  }

  private createGritNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Impulsive crackling gravel/grass particle texture
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const r = Math.random();
      const impulse = r > 0.975 ? (Math.random() * 2 - 1) * 1.45 : (Math.random() * 2 - 1) * 0.22;
      lp = lp * 0.62 + impulse * 0.38;
      data[i] = Math.max(-1, Math.min(1, lp));
    }
    return buffer;
  }

  /**
   * Procedural stereo metallic/concrete tunnel early-reflection impulse response.
   * Distinct discrete wall reflections in the first 70ms + smooth metallic cavity tail.
   */
  private createTunnelImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * durationSec);
    const ir = ctx.createBuffer(2, len, sr);
    const left = ir.getChannelData(0);
    const right = ir.getChannelData(1);

    // Early wall & ceiling reflections (metallic/concrete flutter)
    const earlyTaps: readonly [number, number, number][] = [
      [0.008, 0.85, 0.72],
      [0.015, 0.68, 0.82],
      [0.024, 0.62, 0.56],
      [0.036, 0.5, 0.6],
      [0.051, 0.44, 0.4],
      [0.068, 0.36, 0.38],
    ];
    for (const [delaySec, lAmp, rAmp] of earlyTaps) {
      const idx = Math.floor(delaySec * sr);
      if (idx < len) {
        left[idx] += lAmp;
        right[idx] += rAmp;
      }
    }

    // Dense decaying tunnel cavity tail with slight low-pass darkening over time
    let lpL = 0;
    let lpR = 0;
    for (let i = Math.floor(0.018 * sr); i < len; i++) {
      const t = i / sr;
      const decay = Math.exp(-t * 4.4);
      const damp = Math.min(0.88, 0.35 + t * 0.52);
      const nL = (Math.random() * 2 - 1) * decay * 0.32;
      const nR = (Math.random() * 2 - 1) * decay * 0.32;
      lpL = lpL * damp + nL * (1 - damp);
      lpR = lpR * damp + nR * (1 - damp);
      left[i] += lpL;
      right[i] += lpR;
    }

    return ir;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    try {
      this.workletNode?.disconnect();
      this.workletGain?.disconnect();
      this.fallbackOscMain.stop();
      this.fallbackOscHarm.stop();
      this.fallbackOscSub.stop();
    } catch {
      // Ignore already stopped nodes
    }
    if (this.workletBlobUrl) {
      try {
        URL.revokeObjectURL(this.workletBlobUrl);
      } catch {
        // Ignore
      }
      this.workletBlobUrl = null;
    }
    this.workletNode = null;
  }
}
