import {
  DEFAULT_GAME_DAY_CYCLE_SEC,
  TIME_PHASE_SPECS,
  WEATHER_KIND_ORDER,
  computeClockHoursFromServerState,
  normalizeTimeHours,
  type ServerEnvironmentState,
  type WeatherKind,
  type WorldEnvironmentControlPatch,
} from '@guanglv/shared-protocol';

export interface ServerEnvironmentServiceOptions {
  /** Real seconds for a full 24h game day. Default 1440 (24 real minutes). */
  cycleDurationSec?: number;
  /** Initial game clock hour on boot. Default 10.5 (10:30 bright Nanning morning). */
  initialHour?: number;
  /** Initial weather on boot. Default 'clear'. */
  initialWeather?: WeatherKind;
  /** Weather transition duration in seconds. Default 32s. */
  weatherTransitionSec?: number;
}

/**
 * Authoritative global game clock & Nanning subtropical weather state machine
 * hosted inside `apps/game-server` and synced to all connected players via REST + WebSocket.
 */
export class ServerEnvironmentService {
  private epochMs: number;
  private cycleDurationSec: number;
  private timeScale = 1;
  private paused = false;
  private pausedHours: number;

  private weather: WeatherKind;
  private targetWeather: WeatherKind;
  private weatherStartedAtMs: number;
  private weatherTransitionSec: number;
  private nextWeatherAtMs: number;
  private weatherAuto = true;

  private seed: number;
  private revision = 1;
  private readonly tickTimer: NodeJS.Timeout;
  private readonly listeners = new Set<(state: ServerEnvironmentState) => void>();

  constructor(options: ServerEnvironmentServiceOptions = {}) {
    const now = Date.now();
    this.cycleDurationSec = Math.max(60, options.cycleDurationSec ?? DEFAULT_GAME_DAY_CYCLE_SEC);
    const startHour = normalizeTimeHours(options.initialHour ?? 10.5);
    this.pausedHours = startHour;
    this.epochMs = now - (startHour / 24) * this.cycleDurationSec * 1000;

    this.weather = options.initialWeather ?? 'clear';
    this.targetWeather = this.weather;
    this.weatherStartedAtMs = now;
    this.weatherTransitionSec = Math.max(6, options.weatherTransitionSec ?? 32);
    this.seed = Math.floor(now % 2147483647) || 202607;
    this.nextWeatherAtMs = now + this.nextWeatherHoldMs();

    this.tickTimer = setInterval(() => {
      this.tick(Date.now());
    }, 5000);
  }

  public subscribe(listener: (state: ServerEnvironmentState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(nowMs = Date.now()): ServerEnvironmentState {
    const timeHours = this.paused
      ? this.pausedHours
      : computeClockHoursFromServerState(
          {
            epochMs: this.epochMs,
            cycleDurationSec: this.cycleDurationSec,
            timeScale: this.timeScale,
            paused: this.paused,
            timeHours: this.pausedHours,
          },
          nowMs
        );

    const elapsedTransSec = Math.max(0, (nowMs - this.weatherStartedAtMs) / 1000);
    const progress =
      this.weather === this.targetWeather
        ? 1
        : Math.max(0, Math.min(1, elapsedTransSec / this.weatherTransitionSec));

    if (progress >= 1 && this.weather !== this.targetWeather) {
      this.weather = this.targetWeather;
    }

    return {
      serverNowMs: nowMs,
      epochMs: this.epochMs,
      cycleDurationSec: this.cycleDurationSec,
      timeHours: Number(timeHours.toFixed(4)),
      timeScale: this.timeScale,
      paused: this.paused,
      weather: this.weather,
      targetWeather: this.targetWeather,
      weatherStartedAtMs: this.weatherStartedAtMs,
      weatherTransitionSec: this.weatherTransitionSec,
      weatherTransitionProgress: Number(progress.toFixed(4)),
      nextWeatherAtMs: this.nextWeatherAtMs,
      seed: this.seed,
      revision: this.revision,
    };
  }

  public applyPatch(patch: WorldEnvironmentControlPatch, nowMs = Date.now()): ServerEnvironmentState {
    const currentHours = this.getSnapshot(nowMs).timeHours;
    let nextHours = currentHours;

    if (patch.phaseId && TIME_PHASE_SPECS[patch.phaseId]) {
      nextHours = TIME_PHASE_SPECS[patch.phaseId].defaultHour;
    }
    if (typeof patch.timeHours === 'number' && Number.isFinite(patch.timeHours)) {
      nextHours = normalizeTimeHours(patch.timeHours);
    }

    if (typeof patch.timeScale === 'number' && Number.isFinite(patch.timeScale)) {
      this.timeScale = Math.max(0.25, Math.min(24, patch.timeScale));
    }

    if (patch.timeMode === 'paused') {
      this.paused = true;
      this.pausedHours = nextHours;
    } else if (patch.timeMode === 'realtime') {
      const bjDate = new Date(nowMs + 8 * 3600 * 1000);
      nextHours =
        bjDate.getUTCHours() + bjDate.getUTCMinutes() / 60 + bjDate.getUTCSeconds() / 3600;
      this.paused = false;
      this.cycleDurationSec = 86400;
      this.timeScale = 1;
    } else if (patch.timeMode === 'auto' || patch.timeMode === 'server') {
      this.paused = false;
      this.cycleDurationSec = DEFAULT_GAME_DAY_CYCLE_SEC;
    }

    // Re-anchor epochMs so the clock continues seamlessly from nextHours
    this.pausedHours = nextHours;
    this.epochMs = nowMs - ((nextHours / 24) * this.cycleDurationSec * 1000) / Math.max(0.01, this.timeScale);

    if (patch.weatherMode === 'manual') {
      this.weatherAuto = false;
    } else if (patch.weatherMode === 'auto' || patch.weatherMode === 'server') {
      this.weatherAuto = true;
      this.nextWeatherAtMs = nowMs + this.nextWeatherHoldMs();
    }

    if (patch.weather && WEATHER_KIND_ORDER.includes(patch.weather)) {
      this.weather = this.targetWeather;
      this.targetWeather = patch.weather;
      this.weatherStartedAtMs = nowMs;
      this.weatherTransitionSec = 14;
    }

    this.revision++;
    const snap = this.getSnapshot(nowMs);
    this.emit(snap);
    return snap;
  }

  private tick(nowMs: number): void {
    // Finalize completed weather transitions
    if (
      this.weather !== this.targetWeather &&
      nowMs - this.weatherStartedAtMs >= this.weatherTransitionSec * 1000
    ) {
      this.weather = this.targetWeather;
    }

    if (this.weatherAuto && nowMs >= this.nextWeatherAtMs) {
      const snap = this.getSnapshot(nowMs);
      const next = this.pickNextSubtropicalWeather(this.targetWeather, snap.timeHours);
      this.weather = this.targetWeather;
      this.targetWeather = next;
      this.weatherStartedAtMs = nowMs;
      this.weatherTransitionSec = 32;
      this.nextWeatherAtMs = nowMs + this.nextWeatherHoldMs();
      this.revision++;
      this.emit(this.getSnapshot(nowMs));
    }
  }

  private emit(snap: ServerEnvironmentState): void {
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private nextRng(): number {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  private nextWeatherHoldMs(): number {
    // 3.5 to 5.5 real minutes per weather phase for natural subtropical pacing
    return Math.round((210 + this.nextRng() * 120) * 1000);
  }

  private pickNextSubtropicalWeather(current: WeatherKind, timeHours: number): WeatherKind {
    const isDawnOrEarly = timeHours >= 4.5 && timeHours <= 8.5;
    const isAfternoon = timeHours >= 13.0 && timeHours <= 19.0;

    const weights: Record<WeatherKind, number> = {
      clear: current === 'storm' ? 0.34 : 0.42,
      cloudy: current === 'clear' ? 0.32 : 0.24,
      misty: isDawnOrEarly ? 0.24 : 0.07,
      'light-rain': current === 'cloudy' ? 0.24 : 0.14,
      storm: isAfternoon ? 0.12 : 0.06,
    };

    // Reduce consecutive repetition so weather feels genuinely alive
    weights[current] *= 0.22;

    let total = 0;
    for (const k of WEATHER_KIND_ORDER) total += weights[k];
    let r = this.nextRng() * total;
    for (const k of WEATHER_KIND_ORDER) {
      r -= weights[k];
      if (r <= 0) return k;
    }
    return 'clear';
  }

  public dispose(): void {
    clearInterval(this.tickTimer);
    this.listeners.clear();
  }
}
