export type LegacyTimeOfDayPreset = 'day' | 'golden' | 'sunset';

export type TimePhaseId = 'dawn' | 'day' | 'golden' | 'sunset' | 'dusk' | 'night';

export type WeatherKind = 'clear' | 'cloudy' | 'misty' | 'light-rain' | 'storm';

export type TimeFlowMode = 'server' | 'auto' | 'paused' | 'realtime';

export type WeatherControlMode = 'server' | 'auto' | 'manual';

export type EnvironmentAuthority = 'server' | 'local-override' | 'offline-fallback';

/** Default full 24h in-game day cycle duration in real seconds (24 real min = 1 game day). */
export const DEFAULT_GAME_DAY_CYCLE_SEC = 1440;

export interface TimePhaseSpec {
  readonly id: TimePhaseId;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: string;
  readonly defaultHour: number;
  readonly legacyPreset: LegacyTimeOfDayPreset;
}

export interface WeatherKindSpec {
  readonly kind: WeatherKind;
  readonly label: string;
  readonly shortLabel: string;
  readonly icon: string;
  /** Target precipitation intensity (0..1). */
  readonly rainIntensity: number;
  /** Sky cloud coverage factor (0..1). */
  readonly cloudCoverage: number;
  /** Multiplier applied to atmospheric height/distance fog density. */
  readonly fogMultiplier: number;
  /** Multiplier applied to global wind sway & breeze. */
  readonly windMultiplier: number;
  /** Direct sun/moon intensity multiplier (lower under thick overcast/storm). */
  readonly sunAttenuation: number;
  /** Hemisphere/IBL ambient multiplier. */
  readonly ambientAttenuation: number;
  /** Target ground/road surface wetness (0..1). */
  readonly targetWetness: number;
  /** Mean lightning flashes per second (only > 0 for storm). */
  readonly lightningChancePerSec: number;
  /** Cloud base darkening tint multiplier (1 = bright white, < 1 = storm slate). */
  readonly cloudTintMultiplier: number;
}

export interface WorldClimateProfile {
  readonly defaultStartHour?: number;
  readonly cycleDurationSec?: number;
  readonly weatherWeights?: Partial<Record<WeatherKind, number>>;
  readonly allowRain?: boolean;
  readonly allowStorm?: boolean;
  readonly allowNight?: boolean;
}

/**
 * Canonical server-authoritative environment state transmitted via REST & WebSocket.
 */
export interface ServerEnvironmentState {
  readonly serverNowMs: number;
  /** Reference epoch (ms) when in-game time was 00:00 under current cycle parameters. */
  readonly epochMs: number;
  /** Real-world seconds for a full 24h in-game cycle (default 1440s = 24 min). */
  readonly cycleDurationSec: number;
  /** Computed current in-game hour [0, 24) at `serverNowMs`. */
  readonly timeHours: number;
  readonly timeScale: number;
  readonly paused: boolean;
  /** Source weather being blended from. */
  readonly weather: WeatherKind;
  /** Destination weather being blended toward (equals `weather` when settled). */
  readonly targetWeather: WeatherKind;
  readonly weatherStartedAtMs: number;
  readonly weatherTransitionSec: number;
  /** Normalized blend progress [0, 1] from `weather` to `targetWeather`. */
  readonly weatherTransitionProgress: number;
  readonly nextWeatherAtMs: number;
  readonly seed: number;
  readonly revision: number;
}

/**
 * Canonical unified environment snapshot consumed by Engine, Worlds, Audio, Physics, and HUD.
 */
export interface WorldEnvironmentSnapshot {
  readonly timeHours: number;
  readonly timeFormatted: string;
  readonly phaseId: TimePhaseId;
  readonly phaseLabel: string;
  readonly phaseIcon: string;
  readonly legacyTimeOfDay: LegacyTimeOfDayPreset;
  readonly sunElevationDeg: number;
  readonly isNight: boolean;
  readonly nightFactor: number;
  readonly warmGlowFactor: number;
  readonly headlightsRecommended: boolean;
  readonly weather: WeatherKind;
  readonly targetWeather: WeatherKind;
  readonly weatherLabel: string;
  readonly weatherIcon: string;
  readonly weatherTransition: number;
  readonly rainIntensity: number;
  readonly wetness: number;
  readonly cloudCoverage: number;
  readonly fogDensityFactor: number;
  readonly windStrength: number;
  readonly lightningPulse: number;
  readonly timeMode: TimeFlowMode;
  readonly timeScale: number;
  readonly weatherMode: WeatherControlMode;
  readonly authority: EnvironmentAuthority;
  readonly cycleDurationSec: number;
  readonly serverSynced: boolean;
  readonly serverNowMs: number;
}

/**
 * Unified control patch for HUD, Photo Mode, Engine API, and Server Admin endpoints.
 */
export interface WorldEnvironmentControlPatch {
  timeMode?: TimeFlowMode;
  timeHours?: number;
  phaseId?: TimePhaseId;
  timeScale?: number;
  weatherMode?: WeatherControlMode;
  weather?: WeatherKind;
  /** Convenience flag: snaps both timeMode & weatherMode back to server-authoritative sync. */
  syncToServer?: boolean;
}

/**
 * Unified runtime controller contract implemented by the engine environment subsystem.
 */
export interface IEnvironmentStateController {
  getSnapshot(): WorldEnvironmentSnapshot;
  applyServerState(state: ServerEnvironmentState): void;
  applyControlPatch(patch: WorldEnvironmentControlPatch): WorldEnvironmentSnapshot;
  setLegacyTimeOfDay(preset: LegacyTimeOfDayPreset): WorldEnvironmentSnapshot;
  subscribe(listener: (snapshot: WorldEnvironmentSnapshot) => void): () => void;
}

export const TIME_PHASE_ORDER: readonly TimePhaseId[] = [
  'dawn',
  'day',
  'golden',
  'sunset',
  'dusk',
  'night',
] as const;

export const TIME_PHASE_SPECS: Record<TimePhaseId, TimePhaseSpec> = {
  dawn: {
    id: 'dawn',
    label: '邕江晨曦',
    shortLabel: '晨曦',
    icon: '🌅',
    defaultHour: 6.0,
    legacyPreset: 'golden',
  },
  day: {
    id: 'day',
    label: '清透晴昼',
    shortLabel: '晴昼',
    icon: '☀️',
    defaultHour: 11.0,
    legacyPreset: 'day',
  },
  golden: {
    id: 'golden',
    label: '暖金午后',
    shortLabel: '暖金',
    icon: '🌤️',
    defaultHour: 15.75,
    legacyPreset: 'golden',
  },
  sunset: {
    id: 'sunset',
    label: '邕江日落',
    shortLabel: '日落',
    icon: '🌇',
    defaultHour: 18.25,
    legacyPreset: 'sunset',
  },
  dusk: {
    id: 'dusk',
    label: '蓝调暮色',
    shortLabel: '暮色',
    icon: '🌆',
    defaultHour: 19.5,
    legacyPreset: 'sunset',
  },
  night: {
    id: 'night',
    label: '绿城星夜',
    shortLabel: '星夜',
    icon: '🌙',
    defaultHour: 22.0,
    legacyPreset: 'sunset',
  },
};

export const WEATHER_KIND_ORDER: readonly WeatherKind[] = [
  'clear',
  'cloudy',
  'misty',
  'light-rain',
  'storm',
] as const;

export const WEATHER_KIND_SPECS: Record<WeatherKind, WeatherKindSpec> = {
  clear: {
    kind: 'clear',
    label: '晴朗',
    shortLabel: '晴朗',
    icon: '☀️',
    rainIntensity: 0,
    cloudCoverage: 0.24,
    fogMultiplier: 1.0,
    windMultiplier: 1.0,
    sunAttenuation: 1.0,
    ambientAttenuation: 1.0,
    targetWetness: 0.0,
    lightningChancePerSec: 0,
    cloudTintMultiplier: 1.0,
  },
  cloudy: {
    kind: 'cloudy',
    label: '多云',
    shortLabel: '多云',
    icon: '⛅',
    rainIntensity: 0,
    cloudCoverage: 0.62,
    fogMultiplier: 1.18,
    windMultiplier: 1.28,
    sunAttenuation: 0.72,
    ambientAttenuation: 0.96,
    targetWetness: 0.0,
    lightningChancePerSec: 0,
    cloudTintMultiplier: 0.88,
  },
  misty: {
    kind: 'misty',
    label: '邕江晨雾',
    shortLabel: '晨雾',
    icon: '🌫️',
    rainIntensity: 0,
    cloudCoverage: 0.48,
    fogMultiplier: 2.15,
    windMultiplier: 0.72,
    sunAttenuation: 0.62,
    ambientAttenuation: 1.02,
    targetWetness: 0.22,
    lightningChancePerSec: 0,
    cloudTintMultiplier: 0.92,
  },
  'light-rain': {
    kind: 'light-rain',
    label: '绿城细雨',
    shortLabel: '细雨',
    icon: '🌦️',
    rainIntensity: 0.52,
    cloudCoverage: 0.82,
    fogMultiplier: 1.55,
    windMultiplier: 1.55,
    sunAttenuation: 0.42,
    ambientAttenuation: 0.84,
    targetWetness: 0.72,
    lightningChancePerSec: 0,
    cloudTintMultiplier: 0.66,
  },
  storm: {
    kind: 'storm',
    label: '雷阵雨',
    shortLabel: '暴雨',
    icon: '⛈️',
    rainIntensity: 1.0,
    cloudCoverage: 0.96,
    fogMultiplier: 1.95,
    windMultiplier: 2.35,
    sunAttenuation: 0.24,
    ambientAttenuation: 0.68,
    targetWetness: 1.0,
    lightningChancePerSec: 0.075,
    cloudTintMultiplier: 0.46,
  },
};

export function normalizeTimeHours(hours: number): number {
  if (!Number.isFinite(hours)) return 10.0;
  return ((hours % 24) + 24) % 24;
}

export function formatGameClock(timeHours: number): string {
  const hNorm = normalizeTimeHours(timeHours);
  const totalMinutes = Math.floor(hNorm * 60 + 0.0001) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function resolveTimePhase(timeHours: number): TimePhaseSpec {
  const h = normalizeTimeHours(timeHours);
  if (h >= 5.0 && h < 7.5) return TIME_PHASE_SPECS.dawn;
  if (h >= 7.5 && h < 14.5) return TIME_PHASE_SPECS.day;
  if (h >= 14.5 && h < 17.5) return TIME_PHASE_SPECS.golden;
  if (h >= 17.5 && h < 19.0) return TIME_PHASE_SPECS.sunset;
  if (h >= 19.0 && h < 20.5) return TIME_PHASE_SPECS.dusk;
  return TIME_PHASE_SPECS.night;
}

export function computeClockHoursFromServerState(
  state: Pick<
    ServerEnvironmentState,
    'epochMs' | 'cycleDurationSec' | 'timeScale' | 'paused' | 'timeHours'
  >,
  nowMs: number
): number {
  if (state.paused || state.cycleDurationSec <= 0 || state.timeScale <= 0) {
    return normalizeTimeHours(state.timeHours);
  }
  const elapsedSec = (nowMs - state.epochMs) / 1000;
  const dayFraction = (elapsedSec * state.timeScale) / state.cycleDurationSec;
  return normalizeTimeHours(dayFraction * 24);
}

// 持续时间按现实秒计。长晴短雨，权重按累计时长校准，不能直接按抽取次数分配。
export const WEATHER_MINUTES: Record<WeatherKind, [number, number]> = {
  clear: [15, 30], cloudy: [8, 15], misty: [5, 10], 'light-rain': [3, 6], storm: [2, 4],
};

export function weatherDurationSec(kind: WeatherKind, random: number): number {
  const [min, max] = WEATHER_MINUTES[kind];
  return Math.round(60 * (min + (max - min) * random));
}

export function isRain(kind: WeatherKind): boolean {
  return kind === 'light-rain' || kind === 'storm';
}

// 仅多云允许转雨。冷却从雨丝完全淡出后开始，时钟倍速不影响间隔。
export function nextWeather(
  current: WeatherKind, hour: number, canRain: boolean, random: number
): WeatherKind {
  if (isRain(current)) return 'clear';
  if (current === 'clear') {
    const dawn = hour >= 4.5 && hour < 8.5;
    return random < (dawn ? 0.72 : 0.34) ? 'misty' : 'cloudy';
  }
  if (current === 'misty') return random < 0.46 ? 'clear' : 'cloudy';
  if (!canRain || random >= 0.85) return 'clear';
  const afternoon = hour >= 13 && hour < 19;
  return random < 0.85 * (afternoon ? 0.35 : 0.16) ? 'storm' : 'light-rain';
}
