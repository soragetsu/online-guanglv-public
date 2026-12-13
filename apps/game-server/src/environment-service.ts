import {
  DEFAULT_GAME_DAY_CYCLE_SEC,
  nextWeather, isRain, weatherDurationSec,
  computeClockHoursFromServerState,
  normalizeTimeHours,
  type ServerEnvironmentState,
  type WeatherKind,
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

  private rainAllowedAtMs = 0;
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

  private tick(nowMs: number): void {
    // Finalize completed weather transitions
    if (
      this.weather !== this.targetWeather &&
      nowMs - this.weatherStartedAtMs >= this.weatherTransitionSec * 1000
    ) {
      this.weather = this.targetWeather;
    }

    if (nowMs >= this.nextWeatherAtMs) {
      const snap = this.getSnapshot(nowMs);
      const next = nextWeather(
        this.targetWeather, snap.timeHours, nowMs >= this.rainAllowedAtMs, this.nextRng()
      );
      if (isRain(this.targetWeather)) this.rainAllowedAtMs = nowMs + (1800 + 32) * 1000;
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
    return weatherDurationSec(this.targetWeather, this.nextRng()) * 1000;
  }

  public dispose(): void {
    clearInterval(this.tickTimer);
    this.listeners.clear();
  }
}
