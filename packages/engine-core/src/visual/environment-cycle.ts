import * as THREE from 'three';
import {
  DEFAULT_GAME_DAY_CYCLE_SEC,
  TIME_PHASE_SPECS,
  WEATHER_KIND_ORDER,
  WEATHER_KIND_SPECS,
  computeClockHoursFromServerState,
  formatGameClock,
  normalizeTimeHours,
  resolveTimePhase,
  type EnvironmentAuthority,
  type IEnvironmentStateController,
  type LegacyTimeOfDayPreset,
  type ServerEnvironmentState,
  type TimeFlowMode,
  type WeatherControlMode,
  type WeatherKind,
  type WorldEnvironmentControlPatch,
  type WorldEnvironmentSnapshot,
} from '@guanglv/shared-protocol';

/**
 * Fully resolved per-frame atmosphere & lighting parameters fed into StyleUnifier,
 * Sky Dome shader, CSM/ShadowController, RenderPipeline, and WeatherFX.
 */
export interface ResolvedAtmosphereState {
  readonly zenithColor: number;
  readonly midColor: number;
  readonly horizonColor: number;
  readonly sunGlowColor: number;
  readonly cloudColor: number;
  readonly cloudShadowColor: number;
  readonly fogColor: number;
  readonly fogHorizonColor: number;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly fogHeightFalloff: number;
  readonly fogHeightDensity: number;
  /** Active directional light position (sun during day, moon during night). */
  readonly lightPosition: [number, number, number];
  readonly lightColor: number;
  readonly lightIntensity: number;
  /** Physical sun direction (even below horizon) for sky disc/scattering. */
  readonly sunDirection: [number, number, number];
  /** Physical moon direction for night sky disc/halo. */
  readonly moonDirection: [number, number, number];
  readonly hemiSkyColor: number;
  readonly hemiGroundColor: number;
  readonly hemiIntensity: number;
  readonly shadowTint: number;
  readonly warmLift: number;
  readonly envIntensity: number;
  readonly envPreset: LegacyTimeOfDayPreset | 'night';
  readonly warmGlowFactor: number;
  readonly exposure: number;
  readonly bloomIntensity: number;
  readonly cloudCoverage: number;
  readonly starVisibility: number;
  readonly moonVisibility: number;
  readonly windStrength: number;
  readonly wetness: number;
  readonly rainIntensity: number;
  readonly lightningPulse: number;
  readonly nightFactor: number;
}

interface DayKeyframe {
  readonly hour: number;
  readonly zenithColor: number;
  readonly midColor: number;
  readonly horizonColor: number;
  readonly sunGlowColor: number;
  readonly cloudColor: number;
  readonly cloudShadowColor: number;
  readonly fogColor: number;
  readonly fogHorizonColor: number;
  readonly fogNear: number;
  readonly fogFar: number;
  readonly fogHeightFalloff: number;
  readonly fogHeightDensity: number;
  readonly lightColor: number;
  readonly lightIntensity: number;
  readonly hemiSkyColor: number;
  readonly hemiGroundColor: number;
  readonly hemiIntensity: number;
  readonly shadowTint: number;
  readonly warmLift: number;
  readonly envIntensity: number;
  readonly warmGlowFactor: number;
  readonly exposure: number;
  readonly bloomIntensity: number;
  readonly starVisibility: number;
  readonly nightFactor: number;
}

const DAY_KEYFRAMES: readonly DayKeyframe[] = [
  {
    hour: 2.0,
    zenithColor: 0x050b1d,
    midColor: 0x0b1936,
    horizonColor: 0x16294a,
    sunGlowColor: 0x9ec5ff,
    cloudColor: 0x2a3e5e,
    cloudShadowColor: 0x0e182b,
    fogColor: 0x10203a,
    fogHorizonColor: 0x1a2e4d,
    fogNear: 115,
    fogFar: 590,
    fogHeightFalloff: 0.032,
    fogHeightDensity: 0.32,
    lightColor: 0xa2c6ff,
    lightIntensity: 0.92,
    hemiSkyColor: 0x355385,
    hemiGroundColor: 0x101e30,
    hemiIntensity: 0.44,
    shadowTint: 0x122447,
    warmLift: 0x8fb8ff,
    envIntensity: 0.46,
    warmGlowFactor: 1.0,
    exposure: 0.98,
    bloomIntensity: 0.62,
    starVisibility: 1.0,
    nightFactor: 1.0,
  },
  {
    hour: 5.5,
    zenithColor: 0x1b3266,
    midColor: 0x806a92,
    horizonColor: 0xf4b68c,
    sunGlowColor: 0xffa66b,
    cloudColor: 0xffd7ba,
    cloudShadowColor: 0x524c70,
    fogColor: 0xb6959c,
    fogHorizonColor: 0xebb796,
    fogNear: 128,
    fogFar: 660,
    fogHeightFalloff: 0.03,
    fogHeightDensity: 0.34,
    lightColor: 0xffae73,
    lightIntensity: 1.48,
    hemiSkyColor: 0xc29cb8,
    hemiGroundColor: 0x20323c,
    hemiIntensity: 0.42,
    shadowTint: 0x243b69,
    warmLift: 0xffc794,
    envIntensity: 0.56,
    warmGlowFactor: 0.65,
    exposure: 0.97,
    bloomIntensity: 0.48,
    starVisibility: 0.2,
    nightFactor: 0.38,
  },
  {
    hour: 9.5,
    zenithColor: 0x175eb0,
    midColor: 0x56ace0,
    horizonColor: 0xd9eef5,
    sunGlowColor: 0xfff3d4,
    cloudColor: 0xffffff,
    cloudShadowColor: 0x7ea5c4,
    fogColor: 0xbcdde9,
    fogHorizonColor: 0xd9eef5,
    fogNear: 155,
    fogFar: 760,
    fogHeightFalloff: 0.034,
    fogHeightDensity: 0.22,
    lightColor: 0xfff0cc,
    lightIntensity: 2.55,
    hemiSkyColor: 0xa2d6ff,
    hemiGroundColor: 0x2f5242,
    hemiIntensity: 0.56,
    shadowTint: 0x245280,
    warmLift: 0xfff0c8,
    envIntensity: 0.76,
    warmGlowFactor: 0.14,
    exposure: 0.98,
    bloomIntensity: 0.36,
    starVisibility: 0.0,
    nightFactor: 0.0,
  },
  {
    hour: 13.5,
    zenithColor: 0x1559aa,
    midColor: 0x58afe2,
    horizonColor: 0xdcf0f6,
    sunGlowColor: 0xfff6dc,
    cloudColor: 0xffffff,
    cloudShadowColor: 0x82a8c8,
    fogColor: 0xc0e0ec,
    fogHorizonColor: 0xdcf0f6,
    fogNear: 158,
    fogFar: 770,
    fogHeightFalloff: 0.034,
    fogHeightDensity: 0.21,
    lightColor: 0xfff3d4,
    lightIntensity: 2.65,
    hemiSkyColor: 0xa8d9ff,
    hemiGroundColor: 0x315644,
    hemiIntensity: 0.58,
    shadowTint: 0x255382,
    warmLift: 0xfff2cc,
    envIntensity: 0.78,
    warmGlowFactor: 0.12,
    exposure: 0.98,
    bloomIntensity: 0.36,
    starVisibility: 0.0,
    nightFactor: 0.0,
  },
  {
    hour: 15.75,
    zenithColor: 0x1c4b85,
    midColor: 0x76a0ba,
    horizonColor: 0xf8c882,
    sunGlowColor: 0xffb84d,
    cloudColor: 0xffebd0,
    cloudShadowColor: 0x627794,
    fogColor: 0xd1b696,
    fogHorizonColor: 0xf2c68e,
    fogNear: 138,
    fogFar: 700,
    fogHeightFalloff: 0.03,
    fogHeightDensity: 0.28,
    lightColor: 0xffb85e,
    lightIntensity: 2.75,
    hemiSkyColor: 0xffcf94,
    hemiGroundColor: 0x2c423c,
    hemiIntensity: 0.46,
    shadowTint: 0x213f6b,
    warmLift: 0xffcf82,
    envIntensity: 0.72,
    warmGlowFactor: 0.62,
    exposure: 0.98,
    bloomIntensity: 0.46,
    starVisibility: 0.0,
    nightFactor: 0.0,
  },
  {
    hour: 18.25,
    zenithColor: 0x101d47,
    midColor: 0x663163,
    horizonColor: 0xee7438,
    sunGlowColor: 0xff6626,
    cloudColor: 0xffb280,
    cloudShadowColor: 0x33294d,
    fogColor: 0x8c5256,
    fogHorizonColor: 0xe07644,
    fogNear: 125,
    fogFar: 640,
    fogHeightFalloff: 0.028,
    fogHeightDensity: 0.32,
    lightColor: 0xff7230,
    lightIntensity: 2.45,
    hemiSkyColor: 0xa06d96,
    hemiGroundColor: 0x162433,
    hemiIntensity: 0.38,
    shadowTint: 0x1a2e58,
    warmLift: 0xff944d,
    envIntensity: 0.6,
    warmGlowFactor: 0.96,
    exposure: 1.0,
    bloomIntensity: 0.56,
    starVisibility: 0.12,
    nightFactor: 0.28,
  },
  {
    hour: 19.5,
    zenithColor: 0x0a1638,
    midColor: 0x1e3566,
    horizonColor: 0x5c4c70,
    sunGlowColor: 0xb08ec4,
    cloudColor: 0x455378,
    cloudShadowColor: 0x17223a,
    fogColor: 0x253554,
    fogHorizonColor: 0x4b4668,
    fogNear: 118,
    fogFar: 600,
    fogHeightFalloff: 0.03,
    fogHeightDensity: 0.34,
    lightColor: 0x99bef5,
    lightIntensity: 0.95,
    hemiSkyColor: 0x3b5485,
    hemiGroundColor: 0x101d2d,
    hemiIntensity: 0.36,
    shadowTint: 0x122242,
    warmLift: 0x9ec0f5,
    envIntensity: 0.42,
    warmGlowFactor: 1.0,
    exposure: 0.96,
    bloomIntensity: 0.62,
    starVisibility: 0.62,
    nightFactor: 0.82,
  },
  {
    hour: 22.0,
    zenithColor: 0x060d24,
    midColor: 0x0f1f40,
    horizonColor: 0x1b2e4d,
    sunGlowColor: 0xa8ccff,
    cloudColor: 0x2d4366,
    cloudShadowColor: 0x101a2e,
    fogColor: 0x132440,
    fogHorizonColor: 0x1e3354,
    fogNear: 115,
    fogFar: 590,
    fogHeightFalloff: 0.032,
    fogHeightDensity: 0.32,
    lightColor: 0xa4c8ff,
    lightIntensity: 0.94,
    hemiSkyColor: 0x38588c,
    hemiGroundColor: 0x122236,
    hemiIntensity: 0.45,
    shadowTint: 0x13264a,
    warmLift: 0x95bcff,
    envIntensity: 0.48,
    warmGlowFactor: 1.0,
    exposure: 0.98,
    bloomIntensity: 0.62,
    starVisibility: 1.0,
    nightFactor: 1.0,
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export interface EnvironmentCycleCallbacks {
  onThunderStrike?: (delaySec: number, intensity: number) => void;
}

/**
 * Unified 24h continuous clock, solar/lunar arc, and subtropical weather controller.
 * Supports authoritative server sync with instant local override and offline fallback.
 */
export class EnvironmentCycleController implements IEnvironmentStateController {
  private timeMode: TimeFlowMode = 'server';
  private weatherMode: WeatherControlMode = 'server';
  private timeScale = 1.0;
  private cycleDurationSec = DEFAULT_GAME_DAY_CYCLE_SEC;

  // Current live clock & weather blend state
  private timeHours = 10.5;
  private weather: WeatherKind = 'clear';
  private targetWeather: WeatherKind = 'clear';
  private weatherTransition = 1.0;
  private weatherTransitionSec = 28;
  private wetness = 0.0;

  // Server synchronization state
  private serverState: ServerEnvironmentState | null = null;
  private serverClockOffsetMs = 0;

  // Offline local weather scheduler (used only when server is absent or weatherMode === 'auto')
  private localNextWeatherSec = 220;
  private localRngSeed = 20260711;

  // Lightning flash state
  private lightningPulse = 0;
  private lightningCooldownSec = 4;

  // Subscriber broadcast throttling
  private readonly listeners = new Set<(snapshot: WorldEnvironmentSnapshot) => void>();
  private notifyAccumSec = 0;
  private lastNotifiedMinute = -1;
  private lastNotifiedWeatherKey = '';

  // Scratch THREE.Color instances (zero GC churn per frame)
  private readonly cA = new THREE.Color();
  private readonly cB = new THREE.Color();
  private readonly cOvercast = new THREE.Color();

  private currentSnapshot: WorldEnvironmentSnapshot;
  private currentAtmosphere: ResolvedAtmosphereState;

  constructor(private readonly callbacks: EnvironmentCycleCallbacks = {}) {
    this.currentAtmosphere = this.computeAtmosphere();
    this.currentSnapshot = this.buildSnapshot(Date.now());
  }

  public getSnapshot(): WorldEnvironmentSnapshot {
    return this.currentSnapshot;
  }

  public getAtmosphere(): ResolvedAtmosphereState {
    return this.currentAtmosphere;
  }

  public subscribe(listener: (snapshot: WorldEnvironmentSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public applyServerState(state: ServerEnvironmentState): void {
    const now = Date.now();
    this.serverState = state;
    this.serverClockOffsetMs = state.serverNowMs - now;

    if (this.timeMode === 'server') {
      this.cycleDurationSec = state.cycleDurationSec;
      this.timeScale = state.timeScale;
      this.timeHours = computeClockHoursFromServerState(state, now + this.serverClockOffsetMs);
    }

    if (this.weatherMode === 'server') {
      this.weather = state.weather;
      this.targetWeather = state.targetWeather;
      this.weatherTransitionSec = Math.max(4, state.weatherTransitionSec);
      this.weatherTransition = clamp(state.weatherTransitionProgress, 0, 1);
      // Pre-seed wetness on first connect if joining mid-rain
      if (this.wetness === 0) {
        const wFrom = WEATHER_KIND_SPECS[this.weather].targetWetness;
        const wTo = WEATHER_KIND_SPECS[this.targetWeather].targetWetness;
        this.wetness = lerp(wFrom, wTo, this.weatherTransition);
      }
    }

    this.recomputeAndNotify(now, true);
  }

  public applyControlPatch(patch: WorldEnvironmentControlPatch): WorldEnvironmentSnapshot {
    const now = Date.now();

    if (patch.syncToServer) {
      this.timeMode = 'server';
      this.weatherMode = 'server';
      if (this.serverState) {
        this.applyServerState(this.serverState);
        return this.currentSnapshot;
      }
      this.timeScale = 1;
      this.cycleDurationSec = DEFAULT_GAME_DAY_CYCLE_SEC;
      this.recomputeAndNotify(now, true);
      return this.currentSnapshot;
    }

    if (patch.timeMode !== undefined) {
      this.timeMode = patch.timeMode;
      if (patch.timeMode === 'server' && this.serverState) {
        this.cycleDurationSec = this.serverState.cycleDurationSec;
        this.timeScale = this.serverState.timeScale;
        this.timeHours = computeClockHoursFromServerState(
          this.serverState,
          now + this.serverClockOffsetMs
        );
      } else if (patch.timeMode === 'realtime') {
        this.timeHours = this.computeBeijingRealtimeHours(now);
      } else if (patch.timeMode === 'auto') {
        this.cycleDurationSec = DEFAULT_GAME_DAY_CYCLE_SEC;
      }
    }

    if (typeof patch.timeScale === 'number' && Number.isFinite(patch.timeScale)) {
      this.timeScale = clamp(patch.timeScale, 0.25, 24);
      if (this.timeMode === 'server') {
        this.timeMode = 'auto';
      }
    }

    if (patch.phaseId && TIME_PHASE_SPECS[patch.phaseId]) {
      this.timeHours = TIME_PHASE_SPECS[patch.phaseId].defaultHour;
      if (patch.timeMode === undefined && this.timeMode === 'server') {
        this.timeMode = 'auto';
      }
    }

    if (typeof patch.timeHours === 'number' && Number.isFinite(patch.timeHours)) {
      this.timeHours = normalizeTimeHours(patch.timeHours);
      if (patch.timeMode === undefined && (this.timeMode === 'server' || this.timeMode === 'realtime')) {
        this.timeMode = 'paused';
      }
    }

    if (patch.weatherMode !== undefined) {
      this.weatherMode = patch.weatherMode;
      if (patch.weatherMode === 'server' && this.serverState) {
        this.weather = this.serverState.weather;
        this.targetWeather = this.serverState.targetWeather;
        this.weatherTransition = clamp(this.serverState.weatherTransitionProgress, 0, 1);
      } else if (patch.weatherMode === 'auto') {
        this.localNextWeatherSec = 180;
      }
    }

    if (patch.weather && WEATHER_KIND_ORDER.includes(patch.weather)) {
      this.weatherMode = patch.weatherMode ?? 'manual';
      if (this.targetWeather !== patch.weather) {
        this.weather = this.weatherTransition >= 0.99 ? this.targetWeather : this.weather;
        this.targetWeather = patch.weather;
        this.weatherTransition = 0;
        this.weatherTransitionSec = 6.5; // Crisp responsive manual transition
      } else {
        this.weather = patch.weather;
        this.weatherTransition = 1;
      }
    }

    this.recomputeAndNotify(now, true);
    return this.currentSnapshot;
  }

  public setLegacyTimeOfDay(preset: LegacyTimeOfDayPreset): WorldEnvironmentSnapshot {
    const phaseId = preset === 'day' ? 'day' : preset === 'golden' ? 'golden' : 'sunset';
    return this.applyControlPatch({
      phaseId,
      timeMode: 'paused',
    });
  }

  /**
   * Advances continuous clock, smooth weather blend, ground wetness, and storm lightning.
   */
  public update(dt: number): {
    snapshot: WorldEnvironmentSnapshot;
    atmosphere: ResolvedAtmosphereState;
  } {
    const safeDt = clamp(dt, 0, 0.1);
    const now = Date.now();
    const serverNow = now + this.serverClockOffsetMs;

    // 1. Advance time-of-day
    if (this.timeMode === 'server' && this.serverState) {
      this.timeHours = computeClockHoursFromServerState(this.serverState, serverNow);
    } else if (this.timeMode === 'realtime') {
      this.timeHours = this.computeBeijingRealtimeHours(now);
    } else if (this.timeMode === 'auto' || (this.timeMode === 'server' && !this.serverState)) {
      const hoursPerSec = (24 / Math.max(60, this.cycleDurationSec)) * this.timeScale;
      this.timeHours = normalizeTimeHours(this.timeHours + hoursPerSec * safeDt);
    }

    // 2. Advance weather transition
    if (this.weatherMode === 'server' && this.serverState) {
      const elapsedSec = Math.max(0, (serverNow - this.serverState.weatherStartedAtMs) / 1000);
      this.weatherTransition =
        this.serverState.weather === this.serverState.targetWeather
          ? 1
          : clamp(elapsedSec / Math.max(4, this.serverState.weatherTransitionSec), 0, 1);
      if (this.weatherTransition >= 1) {
        this.weather = this.serverState.targetWeather;
        this.targetWeather = this.serverState.targetWeather;
      }
    } else {
      if (this.weatherTransition < 1) {
        this.weatherTransition = Math.min(
          1,
          this.weatherTransition + safeDt / Math.max(2, this.weatherTransitionSec)
        );
        if (this.weatherTransition >= 1) {
          this.weather = this.targetWeather;
        }
      }
      if (this.weatherMode === 'auto' || (this.weatherMode === 'server' && !this.serverState)) {
        this.localNextWeatherSec -= safeDt;
        if (this.localNextWeatherSec <= 0) {
          const next = this.pickOfflineWeather(this.targetWeather, this.timeHours);
          this.weather = this.targetWeather;
          this.targetWeather = next;
          this.weatherTransition = 0;
          this.weatherTransitionSec = 28;
          this.localNextWeatherSec = 200 + this.nextLocalRng() * 120;
        }
      }
    }

    // 3. Accumulate or dry ground wetness smoothly
    const blendedRain = this.getBlendedWeatherScalar('rainIntensity');
    const targetWet = this.getBlendedWeatherScalar('targetWetness');
    if (this.wetness < targetWet) {
      const rate = blendedRain > 0.05 ? 0.08 + blendedRain * 0.14 : 0.04;
      this.wetness = Math.min(targetWet, this.wetness + rate * safeDt);
    } else if (this.wetness > targetWet) {
      const dryRate = this.timeHours >= 9 && this.timeHours <= 17 ? 0.045 : 0.025;
      this.wetness = Math.max(targetWet, this.wetness - dryRate * safeDt);
    }

    // 4. Storm lightning pulse + thunder audio hook
    const lightningChance = this.getBlendedWeatherScalar('lightningChancePerSec');
    if (this.lightningPulse > 0.001) {
      this.lightningPulse = Math.max(0, this.lightningPulse - safeDt * 4.8);
    } else {
      this.lightningPulse = 0;
    }
    if (lightningChance > 0.005) {
      this.lightningCooldownSec -= safeDt;
      if (this.lightningCooldownSec <= 0 && Math.random() < lightningChance * safeDt * 4.0) {
        const intensity = 0.65 + Math.random() * 0.35;
        this.lightningPulse = intensity;
        this.lightningCooldownSec = 6 + Math.random() * 11;
        const thunderDelaySec = 0.7 + Math.random() * 2.1;
        this.callbacks.onThunderStrike?.(thunderDelaySec, intensity);
      }
    } else {
      this.lightningCooldownSec = 3;
    }

    // 5. Recompute atmosphere & throttled HUD snapshot emission
    this.currentAtmosphere = this.computeAtmosphere();
    this.currentSnapshot = this.buildSnapshot(serverNow);

    this.notifyAccumSec += safeDt;
    const currentMinute = Math.floor(this.timeHours * 60);
    const weatherKey = `${this.weather}->${this.targetWeather}:${Math.round(this.weatherTransition * 10)}`;
    if (
      this.notifyAccumSec >= 0.4 ||
      currentMinute !== this.lastNotifiedMinute ||
      weatherKey !== this.lastNotifiedWeatherKey
    ) {
      this.notifyAccumSec = 0;
      this.lastNotifiedMinute = currentMinute;
      this.lastNotifiedWeatherKey = weatherKey;
      this.emitSnapshot();
    }

    return {
      snapshot: this.currentSnapshot,
      atmosphere: this.currentAtmosphere,
    };
  }

  private recomputeAndNotify(nowMs: number, forceEmit: boolean): void {
    this.currentAtmosphere = this.computeAtmosphere();
    this.currentSnapshot = this.buildSnapshot(nowMs + this.serverClockOffsetMs);
    if (forceEmit) {
      this.notifyAccumSec = 0;
      this.lastNotifiedMinute = Math.floor(this.timeHours * 60);
      this.lastNotifiedWeatherKey = `${this.weather}->${this.targetWeather}:${Math.round(this.weatherTransition * 10)}`;
      this.emitSnapshot();
    }
  }

  private emitSnapshot(): void {
    for (const listener of this.listeners) {
      listener(this.currentSnapshot);
    }
  }

  private computeBeijingRealtimeHours(nowMs: number): number {
    const bj = new Date(nowMs + 8 * 3600 * 1000);
    return normalizeTimeHours(
      bj.getUTCHours() + bj.getUTCMinutes() / 60 + bj.getUTCSeconds() / 3600
    );
  }

  private getBlendedWeatherScalar(
    key:
      | 'rainIntensity'
      | 'cloudCoverage'
      | 'fogMultiplier'
      | 'windMultiplier'
      | 'sunAttenuation'
      | 'ambientAttenuation'
      | 'targetWetness'
      | 'lightningChancePerSec'
      | 'cloudTintMultiplier'
  ): number {
    const a = WEATHER_KIND_SPECS[this.weather][key];
    const b = WEATHER_KIND_SPECS[this.targetWeather][key];
    return lerp(a, b, smoothstep(0, 1, this.weatherTransition));
  }

  private lerpHex(hexA: number, hexB: number, t: number): number {
    this.cA.setHex(hexA);
    this.cB.setHex(hexB);
    this.cA.lerp(this.cB, t);
    return this.cA.getHex();
  }

  private tintTowards(hex: number, targetHex: number, amount: number): number {
    if (amount <= 0.001) return hex;
    this.cA.setHex(hex);
    this.cOvercast.setHex(targetHex);
    this.cA.lerp(this.cOvercast, clamp(amount, 0, 1));
    return this.cA.getHex();
  }

  private scaleHex(hex: number, factor: number): number {
    this.cA.setHex(hex).multiplyScalar(clamp(factor, 0.1, 2.5));
    return this.cA.getHex();
  }

  private sampleDayKeyframes(hour: number): { a: DayKeyframe; b: DayKeyframe; t: number } {
    const h = normalizeTimeHours(hour);
    const n = DAY_KEYFRAMES.length;
    for (let i = 0; i < n; i++) {
      const cur = DAY_KEYFRAMES[i];
      const next = DAY_KEYFRAMES[(i + 1) % n];
      const span = next.hour > cur.hour ? next.hour - cur.hour : 24 - cur.hour + next.hour;
      const delta = h >= cur.hour ? h - cur.hour : 24 - cur.hour + h;
      if (delta <= span + 1e-4) {
        return { a: cur, b: next, t: smoothstep(0, 1, delta / Math.max(1e-4, span)) };
      }
    }
    return { a: DAY_KEYFRAMES[2], b: DAY_KEYFRAMES[2], t: 0 };
  }

  private computeSolarAndLunarPositions(hour: number): {
    sunPos: [number, number, number];
    moonPos: [number, number, number];
    sunElevationDeg: number;
  } {
    // 06:00 sunrise (+X East), 12:00 zenith (+Y high, +Z south-tilt), 18:00 sunset (-X West)
    const angle = ((hour - 6.0) / 24.0) * Math.PI * 2;
    const radius = 260;
    const elevRad = Math.sin(angle);
    const sunX = Math.cos(angle) * radius;
    const sunY = elevRad * radius * 0.88;
    const sunZ = 115 + Math.cos(angle * 0.5) * 28;

    // Moon travels roughly opposite the sun with a gentle high arc at night
    const moonAngle = angle + Math.PI;
    const moonX = Math.cos(moonAngle) * radius;
    const moonY = Math.sin(moonAngle) * radius * 0.82;
    const moonZ = 95;

    const sunElevationDeg = (Math.asin(clamp(elevRad, -1, 1)) * 180) / Math.PI;
    return {
      sunPos: [sunX, sunY, sunZ],
      moonPos: [moonX, moonY, moonZ],
      sunElevationDeg,
    };
  }

  private computeAtmosphere(): ResolvedAtmosphereState {
    const { a, b, t } = this.sampleDayKeyframes(this.timeHours);
    const { sunPos, moonPos, sunElevationDeg } = this.computeSolarAndLunarPositions(this.timeHours);

    const rainIntensity = this.getBlendedWeatherScalar('rainIntensity');
    const cloudCoverage = this.getBlendedWeatherScalar('cloudCoverage');
    const fogMultiplier = this.getBlendedWeatherScalar('fogMultiplier');
    const windStrength = this.getBlendedWeatherScalar('windMultiplier');
    const sunAttenuation = this.getBlendedWeatherScalar('sunAttenuation');
    const ambientAttenuation = this.getBlendedWeatherScalar('ambientAttenuation');
    const cloudTintMult = this.getBlendedWeatherScalar('cloudTintMultiplier');

    const nightFactor = lerp(a.nightFactor, b.nightFactor, t);
    const starVisibility =
      lerp(a.starVisibility, b.starVisibility, t) * clamp(1 - cloudCoverage * 0.92, 0.05, 1);
    const moonVisibility = smoothstep(0.25, 0.85, nightFactor) * clamp(1 - rainIntensity * 0.85, 0.15, 1);

    // Choose active directional shadow caster: Sun above horizon, Moon below horizon
    // Maintain safe minimum elevation Y >= 32m so CSM shadow frustums stay razor-sharp!
    const useMoonLight = sunElevationDeg < -4;
    const rawLight = useMoonLight ? moonPos : sunPos;
    const lightPosition: [number, number, number] = [
      rawLight[0],
      Math.max(36, rawLight[1]),
      rawLight[2],
    ];

    const overcastTintDay = 0x7e94a8;
    const overcastTintNight = 0x182538;
    const overcastRef = this.lerpHex(overcastTintDay, overcastTintNight, nightFactor);
    const stormDesat = clamp((cloudCoverage - 0.3) * 0.75 + rainIntensity * 0.35, 0, 0.78);
    const mistDesat = fogMultiplier > 1.7 ? clamp((fogMultiplier - 1.5) * 0.35, 0, 0.45) : 0;

    let zenithColor = this.tintTowards(
      this.lerpHex(a.zenithColor, b.zenithColor, t),
      overcastRef,
      stormDesat * 0.85
    );
    let midColor = this.tintTowards(
      this.lerpHex(a.midColor, b.midColor, t),
      overcastRef,
      stormDesat * 0.8
    );
    let horizonColor = this.tintTowards(
      this.lerpHex(a.horizonColor, b.horizonColor, t),
      overcastRef,
      Math.max(stormDesat * 0.72, mistDesat * 0.65)
    );
    const sunGlowColor = this.lerpHex(a.sunGlowColor, b.sunGlowColor, t);
    const cloudColor = this.scaleHex(this.lerpHex(a.cloudColor, b.cloudColor, t), cloudTintMult);
    const cloudShadowColor = this.scaleHex(
      this.lerpHex(a.cloudShadowColor, b.cloudShadowColor, t),
      lerp(1.0, 0.68, rainIntensity)
    );

    const fogColor = this.tintTowards(
      this.lerpHex(a.fogColor, b.fogColor, t),
      overcastRef,
      Math.max(stormDesat * 0.65, mistDesat * 0.5)
    );
    const fogHorizonColor = this.tintTowards(
      this.lerpHex(a.fogHorizonColor, b.fogHorizonColor, t),
      overcastRef,
      Math.max(stormDesat * 0.65, mistDesat * 0.5)
    );

    const fogNear = Math.max(42, lerp(a.fogNear, b.fogNear, t) / Math.pow(fogMultiplier, 0.62));
    const fogFar = Math.max(210, lerp(a.fogFar, b.fogFar, t) / Math.pow(fogMultiplier, 0.48));
    const fogHeightFalloff = lerp(a.fogHeightFalloff, b.fogHeightFalloff, t);
    const fogHeightDensity = clamp(
      lerp(a.fogHeightDensity, b.fogHeightDensity, t) * fogMultiplier,
      0.16,
      0.82
    );

    // Lightning flash pulse temporarily lifts sky & directional key light!
    const flash = this.lightningPulse;
    if (flash > 0.01) {
      zenithColor = this.tintTowards(zenithColor, 0xcce4ff, flash * 0.55);
      midColor = this.tintTowards(midColor, 0xdbeeff, flash * 0.5);
      horizonColor = this.tintTowards(horizonColor, 0xe8f4ff, flash * 0.42);
    }

    const baseLightIntensity = lerp(a.lightIntensity, b.lightIntensity, t);
    const lightIntensity = baseLightIntensity * sunAttenuation + flash * 2.8;
    const lightColor =
      flash > 0.05
        ? this.tintTowards(this.lerpHex(a.lightColor, b.lightColor, t), 0xdbeeff, flash * 0.75)
        : this.lerpHex(a.lightColor, b.lightColor, t);

    const hemiSkyColor = this.tintTowards(
      this.lerpHex(a.hemiSkyColor, b.hemiSkyColor, t),
      overcastRef,
      stormDesat * 0.55
    );
    const hemiGroundColor = this.lerpHex(a.hemiGroundColor, b.hemiGroundColor, t);
    const hemiIntensity =
      lerp(a.hemiIntensity, b.hemiIntensity, t) * ambientAttenuation + flash * 0.45;

    const shadowTint = this.lerpHex(a.shadowTint, b.shadowTint, t);
    const warmLift = this.lerpHex(a.warmLift, b.warmLift, t);
    const envIntensity =
      lerp(a.envIntensity, b.envIntensity, t) * lerp(1.0, 0.82, rainIntensity) +
      this.wetness * 0.08;

    // Warm city lights & lanterns glow brightly at sunset/dusk/night AND during dark storms
    const warmGlowFactor = clamp(
      Math.max(lerp(a.warmGlowFactor, b.warmGlowFactor, t), rainIntensity * 0.65),
      0,
      1
    );

    const exposure = clamp(
      lerp(a.exposure, b.exposure, t) * lerp(1.0, 0.94, rainIntensity * (1 - nightFactor)) +
        flash * 0.24,
      0.82,
      1.35
    );
    const bloomIntensity = clamp(
      lerp(a.bloomIntensity, b.bloomIntensity, t) + this.wetness * 0.08 + flash * 0.25,
      0.28,
      0.95
    );

    let envPreset: LegacyTimeOfDayPreset | 'night' = 'day';
    if (nightFactor >= 0.62) envPreset = 'night';
    else if (this.timeHours >= 17.4 || this.timeHours < 5.2) envPreset = 'sunset';
    else if (this.timeHours >= 14.5 || this.timeHours < 7.5) envPreset = 'golden';

    const sunLen = Math.hypot(sunPos[0], sunPos[1], sunPos[2]) || 1;
    const moonLen = Math.hypot(moonPos[0], moonPos[1], moonPos[2]) || 1;

    return {
      zenithColor,
      midColor,
      horizonColor,
      sunGlowColor,
      cloudColor,
      cloudShadowColor,
      fogColor,
      fogHorizonColor,
      fogNear,
      fogFar,
      fogHeightFalloff,
      fogHeightDensity,
      lightPosition,
      lightColor,
      lightIntensity,
      sunDirection: [sunPos[0] / sunLen, sunPos[1] / sunLen, sunPos[2] / sunLen],
      moonDirection: [moonPos[0] / moonLen, moonPos[1] / moonLen, moonPos[2] / moonLen],
      hemiSkyColor,
      hemiGroundColor,
      hemiIntensity,
      shadowTint,
      warmLift,
      envIntensity,
      envPreset,
      warmGlowFactor,
      exposure,
      bloomIntensity,
      cloudCoverage,
      starVisibility,
      moonVisibility,
      windStrength,
      wetness: this.wetness,
      rainIntensity,
      lightningPulse: flash,
      nightFactor,
    };
  }

  private buildSnapshot(serverNowMs: number): WorldEnvironmentSnapshot {
    const phase = resolveTimePhase(this.timeHours);
    const activeWeather = this.weatherTransition >= 0.5 ? this.targetWeather : this.weather;
    const weatherSpec = WEATHER_KIND_SPECS[activeWeather];
    const atmo = this.currentAtmosphere;
    const { sunElevationDeg } = this.computeSolarAndLunarPositions(this.timeHours);

    let authority: EnvironmentAuthority = 'offline-fallback';
    const isUsingServer = this.timeMode === 'server' && this.weatherMode === 'server';
    if (this.serverState && isUsingServer) {
      authority = 'server';
    } else if (!isUsingServer) {
      authority = 'local-override';
    }

    const isNight = atmo.nightFactor >= 0.55;
    const headlightsRecommended = atmo.nightFactor >= 0.35 || atmo.rainIntensity >= 0.45;

    return {
      timeHours: Number(this.timeHours.toFixed(3)),
      timeFormatted: formatGameClock(this.timeHours),
      phaseId: phase.id,
      phaseLabel: phase.label,
      phaseIcon: phase.icon,
      legacyTimeOfDay: phase.legacyPreset,
      sunElevationDeg: Number(sunElevationDeg.toFixed(1)),
      isNight,
      nightFactor: Number(atmo.nightFactor.toFixed(3)),
      warmGlowFactor: Number(atmo.warmGlowFactor.toFixed(3)),
      headlightsRecommended,
      weather: activeWeather,
      targetWeather: this.targetWeather,
      weatherLabel: weatherSpec.label,
      weatherIcon: isNight && activeWeather === 'clear' ? '🌙' : weatherSpec.icon,
      weatherTransition: Number(this.weatherTransition.toFixed(3)),
      rainIntensity: Number(atmo.rainIntensity.toFixed(3)),
      wetness: Number(this.wetness.toFixed(3)),
      cloudCoverage: Number(atmo.cloudCoverage.toFixed(3)),
      fogDensityFactor: Number(this.getBlendedWeatherScalar('fogMultiplier').toFixed(2)),
      windStrength: Number(atmo.windStrength.toFixed(2)),
      lightningPulse: Number(atmo.lightningPulse.toFixed(3)),
      timeMode: this.timeMode,
      timeScale: this.timeScale,
      weatherMode: this.weatherMode,
      authority,
      cycleDurationSec: this.cycleDurationSec,
      serverSynced: authority === 'server',
      serverNowMs,
    };
  }

  private nextLocalRng(): number {
    this.localRngSeed = (this.localRngSeed * 1664525 + 1013904223) >>> 0;
    return this.localRngSeed / 4294967296;
  }

  private pickOfflineWeather(current: WeatherKind, timeHours: number): WeatherKind {
    const isDawn = timeHours >= 4.5 && timeHours <= 8.5;
    const weights: Record<WeatherKind, number> = {
      clear: 0.42,
      cloudy: 0.26,
      misty: isDawn ? 0.22 : 0.08,
      'light-rain': 0.15,
      storm: 0.09,
    };
    weights[current] *= 0.25;
    let total = 0;
    for (const k of WEATHER_KIND_ORDER) total += weights[k];
    let r = this.nextLocalRng() * total;
    for (const k of WEATHER_KIND_ORDER) {
      r -= weights[k];
      if (r <= 0) return k;
    }
    return 'clear';
  }
}
