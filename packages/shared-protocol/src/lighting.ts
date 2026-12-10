import type { Vec3Tuple } from './world';

/**
 * Six canonical semantic light source categories across all Guanglv worlds.
 * Any vehicle, streetlamp, building, lantern, neon sign, or landmark registers under one
 * of these categories to automatically inherit physically coherent schedules, optical behavior,
 * weather reactivity, and quality-tier performance pooling.
 */
export type LightSourceCategory =
  | 'vehicle-headlight'
  | 'streetlamp'
  | 'building-window'
  | 'lantern-warm'
  | 'neon-signage'
  | 'landmark-beacon';

export const LIGHT_SOURCE_CATEGORIES: readonly LightSourceCategory[] = [
  'vehicle-headlight',
  'streetlamp',
  'building-window',
  'lantern-warm',
  'neon-signage',
  'landmark-beacon',
] as const;

/**
 * Declarative 24-hour activation & weather boost schedule for a light source category or instance.
 */
export interface LightTriggerSchedule {
  /** In-game hour [0, 24) when the light source begins ramping on (e.g. 18.17 = 18:10). */
  readonly turnOnHour: number;
  /** In-game hour [0, 24) when the light source finishes ramping off (e.g. 6.0 = 06:00). */
  readonly turnOffHour: number;
  /** Smooth ramp duration in in-game hours at dusk/dawn transitions. */
  readonly fadeDurationHours: number;
  /** Additional activation strength [0..1] triggered by heavy clouds, mist, rain, or storm. */
  readonly stormBoost?: number;
  /** Optional late-night dimming start hour (e.g. 23.0 for office/residential windows). */
  readonly lateNightDimHour?: number;
  /** Minimum fraction [0..1] retained during deep late night (e.g. 0.58 for sparse overtime windows). */
  readonly lateNightResidual?: number;
  /** Optional gentle organic breathing amplitude [0..0.35] (e.g. lanterns / beacons). */
  readonly pulseAmplitude?: number;
  /** Optional breathing frequency in Hz. */
  readonly pulseSpeedHz?: number;
}

/**
 * Default semantic schedules per category — shared across all worlds for cohesive night aesthetics.
 */
export const DEFAULT_LIGHT_SCHEDULES: Record<LightSourceCategory, LightTriggerSchedule> = {
  'vehicle-headlight': {
    turnOnHour: 17.85,
    turnOffHour: 6.1,
    fadeDurationHours: 0.45,
    stormBoost: 0.9,
  },
  streetlamp: {
    // 18:10 smooth turn-on -> 06:00 crisp turn-off; storms turn on earlier near twilight, never at bright noon
    turnOnHour: 18 + 10 / 60,
    turnOffHour: 6.0,
    fadeDurationHours: 0.45,
    stormBoost: 0.78,
  },
  'building-window': {
    turnOnHour: 18.0,
    turnOffHour: 6.0,
    fadeDurationHours: 0.65,
    stormBoost: 0.35,
    lateNightDimHour: 23.0,
    lateNightResidual: 0.58,
  },
  'lantern-warm': {
    turnOnHour: 17.75,
    turnOffHour: 6.1,
    fadeDurationHours: 0.55,
    stormBoost: 0.3,
    pulseAmplitude: 0.08,
    pulseSpeedHz: 0.42,
  },
  'neon-signage': {
    turnOnHour: 17.6,
    turnOffHour: 6.15,
    fadeDurationHours: 0.55,
    stormBoost: 0.42,
  },
  'landmark-beacon': {
    turnOnHour: 17.8,
    turnOffHour: 6.1,
    fadeDurationHours: 0.55,
    stormBoost: 0.25,
    pulseAmplitude: 0.06,
    pulseSpeedHz: 0.35,
  },
};

/**
 * Emissive material light source binding (windows, lanterns, neon signage, landmark accents).
 * Generic `TMaterial` keeps `@guanglv/shared-protocol` free of runtime Three.js dependencies.
 */
export interface MaterialLightSourceSpec<TMaterial = unknown> {
  readonly id?: string;
  readonly category: LightSourceCategory;
  readonly material?: TMaterial;
  readonly dayColor?: number;
  readonly nightColor?: number;
  readonly dayIntensity?: number;
  readonly nightIntensity?: number;
  /** Optional per-instance schedule overrides merged onto the category default. */
  readonly schedule?: Partial<LightTriggerSchedule>;
  /** Optional normalized phase stagger [0..1] for batch window turn-on or lantern breathing. */
  readonly phaseOffset?: number;
  /** Optional shader uniform (`{ value: number }`) updated with live [0..1] activation factor. */
  readonly activationUniform?: { value: number };
  /** Optional callback for custom shader/material updates when lighting evaluates each frame. */
  readonly onFactorUpdate?: (factor: number, intensity: number, elapsedSec: number) => void;
}

/**
 * Road / plaza streetlamp descriptor.
 * All streetlamps in a world are automatically batched into low-DC InstancedMeshes (emitter head,
 * soft halo, ground warm pool) and share a quality-scaled pool of nearby dynamic PointLights.
 */
export interface StreetlampSourceSpec {
  readonly id?: string;
  /** World-space position of the luminaire emitter head (directly underneath the curved arm). */
  readonly emitterPosition: Vec3Tuple;
  /** World-space center of the warm ground light pool (defaults to [emitterX, 0.24, emitterZ]). */
  readonly groundPosition?: Vec3Tuple;
  /** Warm tint hex color for head, halo, ground pool, and pooled PointLight (default 0xffcf82). */
  readonly color?: number;
  /** Soft ground pool radius in meters (default 7.0). */
  readonly poolRadius?: number;
  /** Relative intensity scale (default 1.0). */
  readonly intensity?: number;
  /** Relative luminaire head visual scale (default 1.0). */
  readonly headScale?: number;
  /** Dynamic PointLight effective reach in meters (default 20). */
  readonly pointLightDistance?: number;
  /** Lamp arm yaw in radians for orienting elongated luminaire heads. */
  readonly yaw?: number;
  /** Optional per-lamp schedule override. */
  readonly schedule?: Partial<LightTriggerSchedule>;
}

/**
 * Dynamic real-light binding (vehicle SpotLights, hero beacons, interactive spotlights).
 */
export interface DynamicLightSourceSpec<TLight = unknown> {
  readonly id?: string;
  readonly category: LightSourceCategory;
  readonly lights: readonly TLight[];
  readonly maxIntensity: number;
  /** Minimum intensity when active during twilight/rain (default maxIntensity * 0.55). */
  readonly minActiveIntensity?: number;
  /** Returns false when inactive (e.g. parked vehicles keep headlights OFF). */
  readonly isEnabled?: () => boolean;
  /** Returns true when forced ON regardless of clock (e.g. inside highway tunnel). */
  readonly isForcedOn?: () => boolean;
  /** Optional per-frame hook receiving resolved active boolean, intensity, and [0..1] factor. */
  readonly onUpdate?: (active: boolean, intensity: number, factor: number) => void;
  readonly schedule?: Partial<LightTriggerSchedule>;
}

export interface ILightSourceHandle {
  readonly id: string;
  readonly category: LightSourceCategory;
  setEnabled(enabled: boolean): void;
  setIntensityScale(scale: number): void;
  dispose(): void;
}

export interface LightManagerDiagnostics {
  readonly materialSourceCount: number;
  readonly streetlampCount: number;
  readonly dynamicSourceCount: number;
  readonly activeStreetlampPointLights: number;
  readonly streetlampPoolCapacity: number;
  readonly streetlampDrawCalls: number;
  readonly categoryFactors: Record<LightSourceCategory, number>;
}

/**
 * Unified lighting & night-emissive orchestration contract exposed on `WorldRuntimeContext.lighting`.
 */
export interface ILightSourceManager<TMaterial = unknown, TLight = unknown> {
  registerMaterialLight(spec: MaterialLightSourceSpec<TMaterial>): ILightSourceHandle;
  registerStreetlamp(spec: StreetlampSourceSpec): ILightSourceHandle;
  registerDynamicLight(spec: DynamicLightSourceSpec<TLight>): ILightSourceHandle;
  getCategoryFactor(category: LightSourceCategory): number;
  getDiagnostics(): LightManagerDiagnostics;
  clearWorldSources(): void;
}
