import * as THREE from 'three';
import {
  DEFAULT_LIGHT_SCHEDULES,
  LIGHT_SOURCE_CATEGORIES,
  QUALITY_PROFILE_SPECS,
  normalizeTimeHours,
  type DynamicLightSourceSpec,
  type ILightSourceHandle,
  type ILightSourceManager,
  type LightManagerDiagnostics,
  type LightSourceCategory,
  type LightTriggerSchedule,
  type MaterialLightSourceSpec,
  type QualityProfileSpec,
  type StreetlampSourceSpec,
  type Vec3Tuple,
  type VisualQualityTier,
  type WorldEnvironmentSnapshot,
} from '@guanglv/shared-protocol';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ResolvedAtmosphereState } from './environment-cycle';
import { attachMaterialShaderHook } from './shader-hooks';

export type EmissiveCapableMaterial =
  | THREE.MeshStandardMaterial
  | THREE.MeshPhysicalMaterial
  | THREE.MeshLambertMaterial;

interface MaterialLightEntry {
  readonly id: string;
  readonly category: LightSourceCategory;
  readonly material?: EmissiveCapableMaterial;
  readonly dayColor: THREE.Color;
  readonly nightColor: THREE.Color;
  readonly dayIntensity: number;
  readonly nightIntensity: number;
  readonly schedule: LightTriggerSchedule;
  readonly phaseOffset: number;
  readonly activationUniform?: { value: number };
  readonly onFactorUpdate?: (factor: number, intensity: number, elapsedSec: number) => void;
  enabled: boolean;
  intensityScale: number;
}

interface StreetlampEntry {
  readonly id: string;
  readonly emitterPos: THREE.Vector3;
  readonly groundPos: THREE.Vector3;
  readonly color: THREE.Color;
  readonly poolRadius: number;
  readonly intensity: number;
  readonly headScale: number;
  readonly pointLightDistance: number;
  readonly yaw: number;
  readonly schedule: LightTriggerSchedule;
  enabled: boolean;
  intensityScale: number;
}

interface DynamicLightEntry {
  readonly id: string;
  readonly category: LightSourceCategory;
  readonly lights: readonly THREE.Light[];
  readonly maxIntensity: number;
  readonly minActiveIntensity: number;
  readonly isEnabled?: () => boolean;
  readonly isForcedOn?: () => boolean;
  readonly onUpdate?: (active: boolean, intensity: number, factor: number) => void;
  readonly schedule: LightTriggerSchedule;
  enabled: boolean;
  intensityScale: number;
}

interface PooledPointLightSlot {
  readonly light: THREE.PointLight;
  assignedLampId: string | null;
  currentIntensity: number;
  currentPos: THREE.Vector3;
  currentColor: THREE.Color;
}

export interface VehicleHeadlightBeamAnchor {
  readonly origin: Vec3Tuple;
  readonly target: Vec3Tuple;
  readonly distance: number;
  readonly angle: number;
  readonly penumbra: number;
  readonly decay: number;
  readonly maxIntensity: number;
  readonly minActiveIntensity: number;
}

interface PooledSpotLightSlot {
  readonly light: THREE.SpotLight;
  readonly target: THREE.Object3D;
}

const MAX_STREET_POOL_RANGE_M = 46;
const FULL_STREET_POOL_RANGE_M = 20;
const BASE_STREET_POINT_INTENSITY = 36;
const PARKED_LIGHT_Y = -9999;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hoursSince(hour: number, startHour: number): number {
  return (((hour - startHour) % 24) + 24) % 24;
}

export function getStreetlampPoolCapacity(tier: VisualQualityTier): number {
  switch (tier) {
    case 'ultra':
      return 3;
    case 'balanced':
      return 2;
    case 'mobile-60':
      return 1;
    case 'battery':
    default:
      return 0;
  }
}

export function resolveMergedSchedule(
  category: LightSourceCategory,
  override?: Partial<LightTriggerSchedule>
): LightTriggerSchedule {
  const base = DEFAULT_LIGHT_SCHEDULES[category];
  if (!override) return base;
  return {
    turnOnHour: override.turnOnHour ?? base.turnOnHour,
    turnOffHour: override.turnOffHour ?? base.turnOffHour,
    fadeDurationHours: override.fadeDurationHours ?? base.fadeDurationHours,
    stormBoost: override.stormBoost ?? base.stormBoost,
    lateNightDimHour: override.lateNightDimHour ?? base.lateNightDimHour,
    lateNightResidual: override.lateNightResidual ?? base.lateNightResidual,
    pulseAmplitude: override.pulseAmplitude ?? base.pulseAmplitude,
    pulseSpeedHz: override.pulseSpeedHz ?? base.pulseSpeedHz,
  };
}

/**
 * Evaluates a normalized activation factor [0..1] (plus optional organic pulse multiplier)
 * from the canonical 24h game clock + solar elevation + weather state.
 *
 * Daylight discipline:
 * - Once sunrise completes (~06:00–06:15) and the sun is up, city streetlamps, building windows,
 *   lanterns, and neon signs stay strictly OFF during daytime (even under clear/cloudy/misty/light-rain).
 * - Heavy storm overcast only brings city lights on earlier near twilight (low solar elevation < 20°).
 * - Vehicle headlights additionally activate during real rainfall (`rainIntensity >= 0.45`) for road safety.
 */
export function evaluateLightSchedule(
  snapshot: Pick<
    WorldEnvironmentSnapshot,
    'timeHours' | 'sunElevationDeg' | 'rainIntensity' | 'cloudCoverage' | 'fogDensityFactor'
  >,
  schedule: LightTriggerSchedule,
  elapsedSec: number,
  phaseOffset = 0,
  category?: LightSourceCategory
): { factor: number; modulated: number } {
  const h = normalizeTimeHours(snapshot.timeHours);
  const fade = Math.max(0.08, schedule.fadeDurationHours);

  // Staggered phase shifts turn-on slightly (up to +-10 in-game minutes) for natural city boot-up
  const staggerHours = (phaseOffset - 0.5) * 0.32;
  const effTurnOn = normalizeTimeHours(schedule.turnOnHour + staggerHours);
  const effTurnOff = normalizeTimeHours(schedule.turnOffHour);

  const nightSpan = hoursSince(effTurnOff, effTurnOn);
  const elapsedSinceOn = hoursSince(h, effTurnOn);

  let timeFactor = 0;
  if (nightSpan > 0.01 && elapsedSinceOn <= nightSpan) {
    const rampIn = smoothstep(0, fade, elapsedSinceOn);
    const rampOut = smoothstep(0, fade, nightSpan - elapsedSinceOn);
    timeFactor = Math.min(rampIn, rampOut);

    if (
      schedule.lateNightDimHour !== undefined &&
      schedule.lateNightResidual !== undefined &&
      schedule.lateNightResidual < 0.99
    ) {
      const lateSpan = hoursSince(effTurnOff, schedule.lateNightDimHour);
      const elapsedLate = hoursSince(h, schedule.lateNightDimHour);
      if (elapsedLate <= lateSpan) {
        const dimT = smoothstep(0, 1.5, elapsedLate);
        timeFactor *= 1 - dimT * (1 - clamp(schedule.lateNightResidual, 0.1, 1));
      }
    }
  }

  let stormFactor = 0;
  if (category === 'vehicle-headlight') {
    // Vehicle safety rule: headlights turn on in genuine rain/storm even in daytime, OFF in clear/cloudy/mist
    const rainFactor = smoothstep(0.4, 0.85, snapshot.rainIntensity);
    stormFactor = rainFactor * clamp(schedule.stormBoost ?? 0, 0, 1);
  } else {
    // City lights only turn on early in heavy storm/rain when the sun is already low (twilight), NEVER at bright noon!
    const lowSunGate = 1 - smoothstep(4, 20, snapshot.sunElevationDeg);
    const heavyStormDarkness = clamp(
      smoothstep(0.45, 0.95, snapshot.rainIntensity) * 0.95 +
        smoothstep(0.82, 0.98, snapshot.cloudCoverage) * 0.35,
      0,
      1
    );
    stormFactor = heavyStormDarkness * lowSunGate * clamp(schedule.stormBoost ?? 0, 0, 1);
  }

  const factor = clamp(1 - (1 - timeFactor) * (1 - stormFactor), 0, 1);

  let modulated = factor;
  if (
    factor > 0.02 &&
    schedule.pulseAmplitude &&
    schedule.pulseAmplitude > 0 &&
    schedule.pulseSpeedHz &&
    schedule.pulseSpeedHz > 0
  ) {
    const wave = Math.sin(
      elapsedSec * Math.PI * 2 * schedule.pulseSpeedHz + phaseOffset * Math.PI * 2
    );
    modulated = Math.max(0, factor * (1 + wave * schedule.pulseAmplitude));
  }

  return { factor, modulated };
}

function createSoftHaloTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size * 0.5;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0.0, 'rgba(255, 248, 226, 0.95)');
    grad.addColorStop(0.18, 'rgba(255, 224, 154, 0.62)');
    grad.addColorStop(0.46, 'rgba(255, 188, 96, 0.22)');
    grad.addColorStop(0.78, 'rgba(255, 152, 56, 0.05)');
    grad.addColorStop(1.0, 'rgba(255, 140, 40, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__guanglvSharedTex = true;
  tex.needsUpdate = true;
  return tex;
}

function createGroundPoolTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size * 0.5;
    const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
    grad.addColorStop(0.0, 'rgba(255, 220, 148, 0.58)');
    grad.addColorStop(0.24, 'rgba(255, 196, 108, 0.36)');
    grad.addColorStop(0.55, 'rgba(255, 168, 76, 0.13)');
    grad.addColorStop(0.82, 'rgba(255, 148, 56, 0.03)');
    grad.addColorStop(1.0, 'rgba(255, 140, 40, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__guanglvSharedTex = true;
  tex.needsUpdate = true;
  return tex;
}

function createCrossedHaloGeometry(): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(2.35, 2.35);
  const p2 = new THREE.PlaneGeometry(2.35, 2.35);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(1.9, 1.9);
  p3.rotateX(-Math.PI * 0.5);
  p3.translate(0, -0.05, 0);
  const merged = mergeGeometries([p1, p2, p3], false);
  p1.dispose();
  p2.dispose();
  p3.dispose();
  if (!merged) {
    return new THREE.PlaneGeometry(2.35, 2.35);
  }
  merged.userData.__guanglvSharedGeo = true;
  return merged;
}

/**
 * Unified Night & Emissive Light Source Manager:
 * - Drives all 6 semantic light categories from a single authoritative 24h + weather model
 * - Batches ALL world streetlamps into <= 3 Draw Calls (luminaire heads + halos + ground pools)
 * - Dynamically assigns a quality-scaled pool of real PointLights (ultra:3 / balanced:2 / mobile-60:1 / battery:0)
 *   to the nearest streetlamps around the active player or vehicle
 * - Guarantees 100% GPU resource & PointLight release on world unmount/swap (zero VRAM leaks)
 */
export class LightSourceManager
  implements ILightSourceManager<EmissiveCapableMaterial, THREE.Light>
{
  private activeScene: THREE.Scene | null = null;
  private qualityProfile: QualityProfileSpec = QUALITY_PROFILE_SPECS.ultra;
  private nextId = 1;
  private elapsedSec = 0;

  private readonly materialSources = new Map<string, MaterialLightEntry>();
  private readonly streetlamps = new Map<string, StreetlampEntry>();
  private readonly dynamicSources = new Map<string, DynamicLightEntry>();

  private readonly categoryFactors: Record<LightSourceCategory, number> = {
    'vehicle-headlight': 0,
    streetlamp: 0,
    'building-window': 0,
    'lantern-warm': 0,
    'neon-signage': 0,
    'landmark-beacon': 0,
  };

  // Shared reusable streetlamp assets (allocated lazily once, disposed in dispose())
  private haloTex: THREE.CanvasTexture | null = null;
  private poolTex: THREE.CanvasTexture | null = null;
  private headGeo: THREE.BufferGeometry | null = null;
  private haloGeo: THREE.BufferGeometry | null = null;
  private poolGeo: THREE.BufferGeometry | null = null;

  // Per-world batched streetlamp visuals (<= 3 DC total)
  private streetlampGroup: THREE.Group | null = null;
  private headInstMesh: THREE.InstancedMesh | null = null;
  private haloInstMesh: THREE.InstancedMesh | null = null;
  private poolInstMesh: THREE.InstancedMesh | null = null;
  private headMat: THREE.MeshBasicMaterial | null = null;
  private haloMat: THREE.MeshBasicMaterial | null = null;
  private poolMat: THREE.MeshBasicMaterial | null = null;
  private streetlampsDirty = false;

  // Dynamic nearby streetlamp PointLight pool (CONSTANT `visible = true` -> 0 runtime shader recompiles!)
  private pointLightPool: PooledPointLightSlot[] = [];
  private activePoolCount = 0;

  // World-level vehicle headlight SpotLight pool (CONSTANT 2 `visible = true` slots -> 0 runtime shader recompiles!)
  private headlightSpotPool: PooledSpotLightSlot[] = [];

  // Last known environment snapshot for immediate application on late registrations
  private lastSnapshot: WorldEnvironmentSnapshot | null = null;
  private lastAtmosphere: ResolvedAtmosphereState | null = null;

  // Scratch math objects (zero per-frame GC allocations)
  private readonly tmpColor = new THREE.Color();
  private readonly tmpDummy = new THREE.Object3D();
  private readonly tmpFocus = new THREE.Vector3();
  private readonly nearestScratch: Array<{ lamp: StreetlampEntry; distSq: number }> = [];

  public attachToScene(scene: THREE.Scene, profile: QualityProfileSpec): void {
    if (this.activeScene === scene) {
      this.applyQualityProfile(profile);
      if (this.streetlampsDirty) {
        this.rebuildStreetlampBatches();
      }
      return;
    }
    if (this.activeScene && this.activeScene !== scene) {
      this.detachSceneObjects();
    }
    this.activeScene = scene;
    this.qualityProfile = profile;
    this.rebuildPointLightPool();
    this.rebuildHeadlightSpotPool();
    if (this.streetlamps.size > 0) {
      this.streetlampsDirty = true;
      this.rebuildStreetlampBatches();
    }
  }

  public applyQualityProfile(profile: QualityProfileSpec): void {
    const prevCap = getStreetlampPoolCapacity(this.qualityProfile.tier);
    const nextCap = getStreetlampPoolCapacity(profile.tier);
    this.qualityProfile = profile;
    if (prevCap !== nextCap && this.activeScene) {
      this.rebuildPointLightPool();
    }
  }

  public registerMaterialLight(
    spec: MaterialLightSourceSpec<EmissiveCapableMaterial>
  ): ILightSourceHandle {
    const id = spec.id ?? `mat-light-${this.nextId++}`;
    const entry: MaterialLightEntry = {
      id,
      category: spec.category,
      material: spec.material,
      dayColor: new THREE.Color(spec.dayColor ?? 0x000000),
      nightColor: new THREE.Color(spec.nightColor ?? 0xffffff),
      dayIntensity: spec.dayIntensity ?? 0,
      nightIntensity: spec.nightIntensity ?? 1,
      schedule: resolveMergedSchedule(spec.category, spec.schedule),
      phaseOffset: clamp(spec.phaseOffset ?? 0.5, 0, 1),
      activationUniform: spec.activationUniform,
      onFactorUpdate: spec.onFactorUpdate,
      enabled: true,
      intensityScale: 1,
    };
    this.materialSources.set(id, entry);

    if (this.lastSnapshot) {
      this.applyMaterialEntry(entry, this.lastSnapshot);
    }

    return {
      id,
      category: spec.category,
      setEnabled: (enabled) => {
        entry.enabled = enabled;
        if (this.lastSnapshot) this.applyMaterialEntry(entry, this.lastSnapshot);
      },
      setIntensityScale: (scale) => {
        entry.intensityScale = Math.max(0, scale);
        if (this.lastSnapshot) this.applyMaterialEntry(entry, this.lastSnapshot);
      },
      dispose: () => {
        this.materialSources.delete(id);
      },
    };
  }

  public registerStreetlamp(spec: StreetlampSourceSpec): ILightSourceHandle {
    const id = spec.id ?? `streetlamp-${this.nextId++}`;
    const [ex, ey, ez] = spec.emitterPosition;
    const [gx, gy, gz] = spec.groundPosition ?? [ex, 0.24, ez];
    const entry: StreetlampEntry = {
      id,
      emitterPos: new THREE.Vector3(ex, ey, ez),
      groundPos: new THREE.Vector3(gx, gy, gz),
      color: new THREE.Color(spec.color ?? 0xffcf82),
      poolRadius: spec.poolRadius ?? 7.0,
      intensity: spec.intensity ?? 1.0,
      headScale: spec.headScale ?? 1.0,
      pointLightDistance: spec.pointLightDistance ?? 20,
      yaw: spec.yaw ?? 0,
      schedule: resolveMergedSchedule('streetlamp', spec.schedule),
      enabled: true,
      intensityScale: 1,
    };
    this.streetlamps.set(id, entry);
    this.streetlampsDirty = true;

    return {
      id,
      category: 'streetlamp',
      setEnabled: (enabled) => {
        if (entry.enabled !== enabled) {
          entry.enabled = enabled;
          this.streetlampsDirty = true;
        }
      },
      setIntensityScale: (scale) => {
        entry.intensityScale = Math.max(0, scale);
      },
      dispose: () => {
        if (this.streetlamps.delete(id)) {
          this.streetlampsDirty = true;
        }
      },
    };
  }

  public registerDynamicLight(spec: DynamicLightSourceSpec<THREE.Light>): ILightSourceHandle {
    const id = spec.id ?? `dyn-light-${this.nextId++}`;
    const entry: DynamicLightEntry = {
      id,
      category: spec.category,
      lights: spec.lights,
      maxIntensity: spec.maxIntensity,
      minActiveIntensity: spec.minActiveIntensity ?? spec.maxIntensity * 0.55,
      isEnabled: spec.isEnabled,
      isForcedOn: spec.isForcedOn,
      onUpdate: spec.onUpdate,
      schedule: resolveMergedSchedule(spec.category, spec.schedule),
      enabled: true,
      intensityScale: 1,
    };
    this.dynamicSources.set(id, entry);

    if (this.lastSnapshot) {
      this.applyDynamicEntry(entry, this.lastSnapshot);
    }

    return {
      id,
      category: spec.category,
      setEnabled: (enabled) => {
        entry.enabled = enabled;
        if (this.lastSnapshot) this.applyDynamicEntry(entry, this.lastSnapshot);
      },
      setIntensityScale: (scale) => {
        entry.intensityScale = Math.max(0, scale);
        if (this.lastSnapshot) this.applyDynamicEntry(entry, this.lastSnapshot);
      },
      dispose: () => {
        this.dynamicSources.delete(id);
      },
    };
  }

  public getCategoryFactor(category: LightSourceCategory): number {
    return this.categoryFactors[category];
  }

  public getDiagnostics(): LightManagerDiagnostics {
    let streetlampDrawCalls = 0;
    if (this.streetlampGroup && this.streetlampGroup.visible) {
      if (this.headInstMesh?.visible) streetlampDrawCalls += 1;
      if (this.haloInstMesh?.visible) streetlampDrawCalls += 1;
      if (this.poolInstMesh?.visible) streetlampDrawCalls += 1;
    }
    return {
      materialSourceCount: this.materialSources.size,
      streetlampCount: this.streetlamps.size,
      dynamicSourceCount: this.dynamicSources.size,
      activeStreetlampPointLights: this.activePoolCount,
      streetlampPoolCapacity: this.pointLightPool.length,
      streetlampDrawCalls,
      categoryFactors: { ...this.categoryFactors },
    };
  }

  /**
   * Main per-frame update fed by `GuanglvEngine` with canonical 24h clock, weather,
   * resolved atmosphere, active player/vehicle focus position, and quality profile.
   */
  public update(
    dt: number,
    snapshot: WorldEnvironmentSnapshot,
    atmosphere: ResolvedAtmosphereState,
    focusPos: Vec3Tuple,
    profile?: QualityProfileSpec
  ): void {
    const safeDt = clamp(dt, 0, 0.1);
    this.elapsedSec += safeDt;
    this.lastSnapshot = snapshot;
    this.lastAtmosphere = atmosphere;

    if (profile && profile.tier !== this.qualityProfile.tier) {
      this.applyQualityProfile(profile);
    }

    // 1. Evaluate canonical category factors once per frame
    for (const cat of LIGHT_SOURCE_CATEGORIES) {
      const { factor } = evaluateLightSchedule(
        snapshot,
        DEFAULT_LIGHT_SCHEDULES[cat],
        this.elapsedSec,
        0.5,
        cat
      );
      this.categoryFactors[cat] = factor;
    }

    // 2. Update all registered emissive materials & procedural shader uniforms
    for (const entry of this.materialSources.values()) {
      this.applyMaterialEntry(entry, snapshot);
    }

    // 3. Update all registered dynamic light sources (e.g., vehicle headlights, beacons)
    for (const entry of this.dynamicSources.values()) {
      this.applyDynamicEntry(entry, snapshot);
    }

    // 4. Rebuild batched streetlamp InstancedMeshes lazily if lamps were added/removed
    if (this.streetlampsDirty && this.activeScene) {
      this.rebuildStreetlampBatches();
    }

    // 5. Update batched streetlamp visuals (<= 3 DC) & nearby real PointLight pool
    const streetFactor = this.categoryFactors.streetlamp;
    const wetness = atmosphere.wetness;
    this.updateStreetlampVisuals(streetFactor, wetness);
    this.updateStreetlampPointLightPool(safeDt, focusPos, streetFactor);
  }

  private applyMaterialEntry(
    entry: MaterialLightEntry,
    snapshot: WorldEnvironmentSnapshot
  ): void {
    if (!entry.enabled) {
      if (entry.material) {
        entry.material.emissive.copy(entry.dayColor);
        entry.material.emissiveIntensity = 0;
      }
      if (entry.activationUniform) {
        entry.activationUniform.value = 0;
      }
      entry.onFactorUpdate?.(0, 0, this.elapsedSec);
      return;
    }

    const { factor, modulated } = evaluateLightSchedule(
      snapshot,
      entry.schedule,
      this.elapsedSec,
      entry.phaseOffset,
      entry.category
    );

    const intensity =
      (entry.dayIntensity + (entry.nightIntensity - entry.dayIntensity) * modulated) *
      entry.intensityScale;

    if (entry.material) {
      this.tmpColor.copy(entry.dayColor).lerp(entry.nightColor, factor);
      entry.material.emissive.copy(this.tmpColor);
      entry.material.emissiveIntensity = intensity;
    }

    if (entry.activationUniform) {
      entry.activationUniform.value = clamp(modulated * entry.intensityScale, 0, 2);
    }

    entry.onFactorUpdate?.(factor, intensity, this.elapsedSec);
  }

  private applyDynamicEntry(
    entry: DynamicLightEntry,
    snapshot: WorldEnvironmentSnapshot
  ): void {
    const forcedOn = entry.isForcedOn ? entry.isForcedOn() : false;
    const allowed = entry.enabled && (entry.isEnabled ? entry.isEnabled() : true);
    if (!allowed) {
      for (const l of entry.lights) {
        l.intensity = 0;
      }
      entry.onUpdate?.(false, 0, 0);
      return;
    }

    const { factor } = evaluateLightSchedule(
      snapshot,
      entry.schedule,
      this.elapsedSec,
      0.5,
      entry.category
    );
    const active = forcedOn || factor > 0.14;
    let intensity = 0;
    if (active) {
      const effectiveFactor = forcedOn ? Math.max(factor, 0.82) : factor;
      const ramp = smoothstep(0.14, 0.92, effectiveFactor);
      intensity =
        (entry.minActiveIntensity + (entry.maxIntensity - entry.minActiveIntensity) * ramp) *
        entry.intensityScale;
    }

    for (const l of entry.lights) {
      l.intensity = active ? intensity : 0;
    }
    entry.onUpdate?.(active, intensity, forcedOn ? 1 : factor);
  }

  private ensureSharedStreetlampAssets(): void {
    if (!this.haloTex) this.haloTex = createSoftHaloTexture();
    if (!this.poolTex) this.poolTex = createGroundPoolTexture();
    if (!this.headGeo) {
      const g = new THREE.SphereGeometry(0.24, 10, 8);
      g.scale(1.05, 0.42, 1.52);
      g.userData.__guanglvSharedGeo = true;
      this.headGeo = g;
    }
    if (!this.haloGeo) {
      this.haloGeo = createCrossedHaloGeometry();
    }
    if (!this.poolGeo) {
      const g = new THREE.PlaneGeometry(1, 1);
      g.rotateX(-Math.PI * 0.5);
      g.userData.__guanglvSharedGeo = true;
      this.poolGeo = g;
    }
  }

  private disposeStreetlampBatchMeshes(): void {
    if (this.streetlampGroup) {
      this.streetlampGroup.parent?.remove(this.streetlampGroup);
      this.streetlampGroup.clear();
      this.streetlampGroup = null;
    }
    this.headInstMesh?.dispose();
    this.haloInstMesh?.dispose();
    this.poolInstMesh?.dispose();
    this.headMat?.dispose();
    this.haloMat?.dispose();
    this.poolMat?.dispose();
    this.headInstMesh = null;
    this.haloInstMesh = null;
    this.poolInstMesh = null;
    this.headMat = null;
    this.haloMat = null;
    this.poolMat = null;
  }

  private rebuildStreetlampBatches(): void {
    this.streetlampsDirty = false;
    this.disposeStreetlampBatchMeshes();

    if (!this.activeScene) return;
    const enabledLamps: StreetlampEntry[] = [];
    for (const lamp of this.streetlamps.values()) {
      if (lamp.enabled) enabledLamps.push(lamp);
    }
    if (enabledLamps.length === 0) return;

    this.ensureSharedStreetlampAssets();

    const count = enabledLamps.length;
    const group = new THREE.Group();
    group.name = 'guanglv-batched-streetlamps';
    group.userData.visualRole = 'skip-enhancer';
    group.userData.perfRole = 'prop';

    // 1 DC: Glowing luminaire head lenses (HDR color > 1.0 drives Selective Bloom cleanly)
    const headMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    const headInst = new THREE.InstancedMesh(this.headGeo!, headMat, count);
    headInst.name = 'streetlamp-heads-instanced';
    headInst.castShadow = false;
    headInst.receiveShadow = false;
    headInst.frustumCulled = false;
    headInst.userData.visualRole = 'skip-enhancer';
    headInst.userData.skipCsm = true;

    // 1 DC: Soft crossed additive halos around every luminaire head (looks great even without Bloom!)
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.haloTex!,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const haloInst = new THREE.InstancedMesh(this.haloGeo!, haloMat, count);
    haloInst.name = 'streetlamp-halos-instanced';
    haloInst.castShadow = false;
    haloInst.receiveShadow = false;
    haloInst.frustumCulled = false;
    haloInst.renderOrder = 6;
    haloInst.userData.visualRole = 'skip-enhancer';
    haloInst.userData.skipCsm = true;

    // 1 DC: Soft ground warm light pools under every lamp (blends naturally on wet rain asphalt)
    const poolMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: this.poolTex!,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const poolInst = new THREE.InstancedMesh(this.poolGeo!, poolMat, count);
    poolInst.name = 'streetlamp-ground-pools-instanced';
    poolInst.castShadow = false;
    poolInst.receiveShadow = false;
    poolInst.frustumCulled = false;
    poolInst.renderOrder = 3;
    poolInst.userData.visualRole = 'skip-enhancer';
    poolInst.userData.skipCsm = true;

    for (let i = 0; i < count; i++) {
      const lamp = enabledLamps[i];

      // Head lens directly underneath luminaire tip
      this.tmpDummy.position.copy(lamp.emitterPos);
      this.tmpDummy.rotation.set(0, lamp.yaw, 0);
      this.tmpDummy.scale.setScalar(lamp.headScale);
      this.tmpDummy.updateMatrix();
      headInst.setMatrixAt(i, this.tmpDummy.matrix);
      headInst.setColorAt(i, lamp.color);

      // Soft halo centered slightly below emitter head
      this.tmpDummy.position.set(
        lamp.emitterPos.x,
        lamp.emitterPos.y - 0.14,
        lamp.emitterPos.z
      );
      this.tmpDummy.rotation.set(0, lamp.yaw, 0);
      this.tmpDummy.scale.setScalar(lamp.headScale);
      this.tmpDummy.updateMatrix();
      haloInst.setMatrixAt(i, this.tmpDummy.matrix);
      haloInst.setColorAt(i, lamp.color);

      // Ground warm light pool
      const diam = lamp.poolRadius * 2;
      this.tmpDummy.position.copy(lamp.groundPos);
      this.tmpDummy.rotation.set(0, 0, 0);
      this.tmpDummy.scale.set(diam, 1, diam);
      this.tmpDummy.updateMatrix();
      poolInst.setMatrixAt(i, this.tmpDummy.matrix);
      poolInst.setColorAt(i, lamp.color);
    }

    headInst.instanceMatrix.needsUpdate = true;
    haloInst.instanceMatrix.needsUpdate = true;
    poolInst.instanceMatrix.needsUpdate = true;
    if (headInst.instanceColor) headInst.instanceColor.needsUpdate = true;
    if (haloInst.instanceColor) haloInst.instanceColor.needsUpdate = true;
    if (poolInst.instanceColor) poolInst.instanceColor.needsUpdate = true;

    group.add(headInst, haloInst, poolInst);
    group.visible = false;

    this.streetlampGroup = group;
    this.headInstMesh = headInst;
    this.haloInstMesh = haloInst;
    this.poolInstMesh = poolInst;
    this.headMat = headMat;
    this.haloMat = haloMat;
    this.poolMat = poolMat;

    this.activeScene.add(group);
    this.updateStreetlampVisuals(
      this.categoryFactors.streetlamp,
      this.lastAtmosphere?.wetness ?? 0
    );
  }

  private updateStreetlampVisuals(factor: number, wetness: number): void {
    if (!this.streetlampGroup || !this.headMat || !this.haloMat || !this.poolMat) return;

    const visible = factor > 0.015;
    this.streetlampGroup.visible = visible;
    if (!visible) return;

    // HDR gain > 1.0 triggers tasteful Selective Bloom on ultra/balanced while staying crisp on mobile-60
    const hdrGain = 0.65 + factor * 1.95;
    this.headMat.color.setRGB(hdrGain, hdrGain * 0.96, hdrGain * 0.86);

    this.haloMat.opacity = clamp(factor * 0.72, 0, 0.78);
    // Wet rain asphalt catches warmer ground pool shimmer
    const wetBoost = 1 + clamp(wetness, 0, 1) * 0.32;
    this.poolMat.opacity = clamp(factor * 0.56 * wetBoost, 0, 0.76);
  }

  private disposePointLightPool(): void {
    for (const slot of this.pointLightPool) {
      slot.light.parent?.remove(slot.light);
      slot.light.dispose();
    }
    this.pointLightPool = [];
    this.activePoolCount = 0;
  }

  private rebuildPointLightPool(): void {
    this.disposePointLightPool();
    if (!this.activeScene) return;

    const capacity = getStreetlampPoolCapacity(this.qualityProfile.tier);
    for (let i = 0; i < capacity; i++) {
      const light = new THREE.PointLight(0xffcf82, 0, 22, 1.55);
      light.name = `streetlamp-pool-light-${i}`;
      light.castShadow = false;
      // CRITICAL PERF: Keep `visible = true` permanently so `NUM_POINT_LIGHTS` NEVER changes
      // at runtime (changing NUM_POINT_LIGHTS forces synchronous 4-7s D3D11/ANGLE shader recompiles!).
      light.visible = true;
      light.position.set(0, PARKED_LIGHT_Y, 0);
      this.activeScene.add(light);
      this.pointLightPool.push({
        light,
        assignedLampId: null,
        currentIntensity: 0,
        currentPos: new THREE.Vector3(0, PARKED_LIGHT_Y, 0),
        currentColor: new THREE.Color(0xffcf82),
      });
    }
  }

  private disposeHeadlightSpotPool(): void {
    for (const slot of this.headlightSpotPool) {
      slot.light.parent?.remove(slot.light);
      slot.target.parent?.remove(slot.target);
      slot.light.dispose();
    }
    this.headlightSpotPool = [];
  }

  private rebuildHeadlightSpotPool(): void {
    this.disposeHeadlightSpotPool();
    if (!this.activeScene) return;

    // Fixed 2-slot world SpotLight rig (always `visible = true`, `intensity = 0` when parked/daytime)
    // so boarding/exiting vehicles or switching 1-lamp escooter <-> 2-lamp cars NEVER triggers shader recompiles!
    for (let i = 0; i < 2; i++) {
      const light = new THREE.SpotLight(0xfff4da, 0, 56, Math.PI * 0.24, 0.84, 1.24);
      light.name = `vehicle-headlight-pool-${i}`;
      light.castShadow = false;
      light.visible = true;
      light.position.set(0, PARKED_LIGHT_Y, 0);
      const target = new THREE.Object3D();
      target.name = `vehicle-headlight-pool-target-${i}`;
      target.position.set(0, PARKED_LIGHT_Y - 10, 0);
      light.target = target;
      this.activeScene.add(target);
      this.activeScene.add(light);
      this.headlightSpotPool.push({ light, target });
    }
  }

  /**
   * Syncs the active driven vehicle's world-space headlight beam anchors onto the constant 2-slot
   * world SpotLight rig without ever toggling `light.visible` (0 shader recompiles!).
   * Pass `null` when on foot or parked to cleanly zero both slots.
   */
  public syncActiveVehicleHeadlights(
    anchors: readonly VehicleHeadlightBeamAnchor[] | null,
    forcedOn = false
  ): { active: boolean; intensity: number; factor: number } {
    const factor = forcedOn ? 1 : this.categoryFactors['vehicle-headlight'];
    const active = Boolean(anchors && anchors.length > 0 && (forcedOn || factor > 0.14));
    const ramp = active ? smoothstep(0.14, 0.92, forcedOn ? Math.max(factor, 0.85) : factor) : 0;

    let leadIntensity = 0;
    for (let i = 0; i < this.headlightSpotPool.length; i++) {
      const slot = this.headlightSpotPool[i];
      const anchor = active && anchors && i < anchors.length ? anchors[i] : null;
      if (!anchor) {
        slot.light.intensity = 0;
        slot.light.position.set(0, PARKED_LIGHT_Y, 0);
        slot.target.position.set(0, PARKED_LIGHT_Y - 10, 0);
        continue;
      }
      const intensity =
        anchor.minActiveIntensity + (anchor.maxIntensity - anchor.minActiveIntensity) * ramp;
      if (i === 0) leadIntensity = intensity;
      slot.light.position.set(anchor.origin[0], anchor.origin[1], anchor.origin[2]);
      slot.target.position.set(anchor.target[0], anchor.target[1], anchor.target[2]);
      slot.light.distance = anchor.distance;
      slot.light.angle = anchor.angle;
      slot.light.penumbra = anchor.penumbra;
      slot.light.decay = anchor.decay;
      slot.light.intensity = intensity;
    }

    return { active, intensity: leadIntensity, factor };
  }

  private updateStreetlampPointLightPool(
    dt: number,
    focusPos: Vec3Tuple,
    streetFactor: number
  ): void {
    const cap = this.pointLightPool.length;
    if (cap === 0 || streetFactor <= 0.015 || this.streetlamps.size === 0) {
      this.activePoolCount = 0;
      for (const slot of this.pointLightPool) {
        slot.assignedLampId = null;
        slot.currentIntensity = 0;
        slot.light.intensity = 0;
        slot.light.position.set(0, PARKED_LIGHT_Y, 0);
      }
      return;
    }

    this.tmpFocus.set(focusPos[0], focusPos[1], focusPos[2]);
    const maxRangeSq = MAX_STREET_POOL_RANGE_M * MAX_STREET_POOL_RANGE_M;

    // Collect enabled lamps within activation radius
    this.nearestScratch.length = 0;
    for (const lamp of this.streetlamps.values()) {
      if (!lamp.enabled) continue;
      const dx = lamp.emitterPos.x - this.tmpFocus.x;
      const dz = lamp.emitterPos.z - this.tmpFocus.z;
      const dSq = dx * dx + dz * dz;
      if (dSq <= maxRangeSq) {
        this.nearestScratch.push({ lamp, distSq: dSq });
      }
    }

    this.nearestScratch.sort((a, b) => a.distSq - b.distSq);
    const desiredCount = Math.min(cap, this.nearestScratch.length);

    // Stable slot matching: keep lamps already assigned to a slot so lighting never pops
    const matchedLamps = new Set<string>();
    const slotAssigned: Array<{ lamp: StreetlampEntry; distSq: number } | null> = new Array(
      cap
    ).fill(null);

    for (let s = 0; s < cap; s++) {
      const prevId = this.pointLightPool[s].assignedLampId;
      if (!prevId) continue;
      for (let k = 0; k < desiredCount; k++) {
        if (this.nearestScratch[k].lamp.id === prevId) {
          slotAssigned[s] = this.nearestScratch[k];
          matchedLamps.add(prevId);
          break;
        }
      }
    }

    let nextCand = 0;
    for (let s = 0; s < cap; s++) {
      if (slotAssigned[s]) continue;
      while (nextCand < desiredCount && matchedLamps.has(this.nearestScratch[nextCand].lamp.id)) {
        nextCand++;
      }
      if (nextCand < desiredCount) {
        slotAssigned[s] = this.nearestScratch[nextCand];
        matchedLamps.add(this.nearestScratch[nextCand].lamp.id);
        nextCand++;
      }
    }

    const smoothRate = 1 - Math.exp(-8.5 * Math.max(0.001, dt));
    let activeCount = 0;

    for (let s = 0; s < cap; s++) {
      const slot = this.pointLightPool[s];
      const target = slotAssigned[s];
      if (!target) {
        slot.assignedLampId = null;
        slot.currentIntensity += (0 - slot.currentIntensity) * smoothRate;
        if (slot.currentIntensity < 0.05) {
          slot.currentIntensity = 0;
          slot.light.intensity = 0;
          slot.light.position.set(0, PARKED_LIGHT_Y, 0);
        } else {
          slot.light.intensity = slot.currentIntensity;
          activeCount++;
        }
        continue;
      }

      const { lamp, distSq } = target;
      const dist = Math.sqrt(distSq);
      const distFade = 1 - smoothstep(FULL_STREET_POOL_RANGE_M, MAX_STREET_POOL_RANGE_M, dist);
      const targetIntensity =
        BASE_STREET_POINT_INTENSITY *
        streetFactor *
        lamp.intensity *
        lamp.intensityScale *
        distFade;

      const targetX = lamp.emitterPos.x;
      const targetY = Math.max(2.6, lamp.emitterPos.y - 0.52);
      const targetZ = lamp.emitterPos.z;

      const switchedLamp = slot.assignedLampId !== lamp.id;
      slot.assignedLampId = lamp.id;

      if (switchedLamp && slot.currentIntensity < 0.25) {
        // Snap cleanly while dark so the pooled light fades in right at the new lamp
        slot.currentPos.set(targetX, targetY, targetZ);
        slot.currentColor.copy(lamp.color);
      } else {
        slot.currentPos.x += (targetX - slot.currentPos.x) * smoothRate;
        slot.currentPos.y += (targetY - slot.currentPos.y) * smoothRate;
        slot.currentPos.z += (targetZ - slot.currentPos.z) * smoothRate;
        slot.currentColor.lerp(lamp.color, smoothRate);
      }

      slot.currentIntensity += (targetIntensity - slot.currentIntensity) * smoothRate;
      slot.light.position.copy(slot.currentPos);
      slot.light.color.copy(slot.currentColor);
      slot.light.distance = lamp.pointLightDistance;
      slot.light.intensity = slot.currentIntensity;
      if (slot.currentIntensity > 0.05) {
        activeCount++;
      }
    }

    this.activePoolCount = activeCount;
  }

  private detachSceneObjects(): void {
    this.disposeStreetlampBatchMeshes();
    this.disposePointLightPool();
    this.disposeHeadlightSpotPool();
    this.activeScene = null;
  }

  /**
   * Releases all per-world streetlamps, batched InstancedMeshes, dynamic PointLights,
   * and material/dynamic light bindings during world swap or unmount (zero VRAM leaks).
   */
  public clearWorldSources(): void {
    this.materialSources.clear();
    this.streetlamps.clear();
    this.dynamicSources.clear();
    this.streetlampsDirty = false;
    this.detachSceneObjects();
  }

  /**
   * Final engine shutdown cleanup: releases all shared procedural textures & geometries.
   */
  public dispose(): void {
    this.clearWorldSources();
    this.haloTex?.dispose();
    this.poolTex?.dispose();
    this.headGeo?.dispose();
    this.haloGeo?.dispose();
    this.poolGeo?.dispose();
    this.haloTex = null;
    this.poolTex = null;
    this.headGeo = null;
    this.haloGeo = null;
    this.poolGeo = null;
  }
}

export interface ProceduralBuildingWindowOptions {
  readonly id?: string;
  /** Floor-to-floor vertical spacing in meters (default 3.1). */
  readonly floorHeightM?: number;
  /** Horizontal window bay spacing in meters (default 2.35). */
  readonly bayWidthM?: number;
  /** Fraction of windows lit at peak night [0.1..0.75] (default 0.34). */
  readonly litRatio?: number;
  /** Emissive intensity at full night (default 1.55). */
  readonly nightIntensity?: number;
  /** Optional UV bounding box `[uMin, uMax, vMin, vMax]` to restrict glow strictly to glass palette swatches. */
  readonly glassUvBounds?: readonly [number, number, number, number];
  /** Optional phase offset [0..1] for staggered city-wide evening light-up. */
  readonly phaseOffset?: number;
}

/**
 * Reusable zero-Draw-Call shader helper that adds sparse procedural night windows
 * (warm amber residential/office + cool-white office mix, crisp dark mullions, staggered activation)
 * onto any palette-textured CC0 building/skyscraper material (e.g. Kenney City Kit `skyscraperA-D`).
 */
export function attachProceduralBuildingWindowLight(
  material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
  lighting: ILightSourceManager<EmissiveCapableMaterial, THREE.Light>,
  options: ProceduralBuildingWindowOptions = {}
): ILightSourceHandle {
  const floorH = (options.floorHeightM ?? 3.1).toFixed(3);
  const bayW = (options.bayWidthM ?? 2.35).toFixed(3);
  const litRatio = clamp(options.litRatio ?? 0.34, 0.1, 0.75);
  const peakThreshold = (1.0 - litRatio).toFixed(3);
  const nightGain = (options.nightIntensity ?? 1.55).toFixed(3);
  const uvBounds = options.glassUvBounds;

  const activationUniform = { value: 0 };

  const hookId = uvBounds
    ? `glv_proc_win_uv_${uvBounds.map((v) => v.toFixed(2)).join('_')}`
    : 'glv_proc_win_all';

  attachMaterialShaderHook(material, hookId, (shader) => {
    shader.uniforms.uGlvWinFactor = activationUniform;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      /* glsl */ `
      #include <common>
      uniform float uGlvWinFactor;
      float glvWinHash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      `
    );

    const uvMaskGlsl = uvBounds
      ? /* glsl */ `
          #ifdef USE_MAP
            float glvGlassUvMask =
              step(${uvBounds[0].toFixed(4)}, vMapUv.x) *
              step(vMapUv.x, ${uvBounds[1].toFixed(4)}) *
              step(${uvBounds[2].toFixed(4)}, vMapUv.y) *
              step(vMapUv.y, ${uvBounds[3].toFixed(4)});
          #else
            float glvGlassUvMask = 1.0;
          #endif
        `
      : 'float glvGlassUvMask = 1.0;';

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      /* glsl */ `
      #include <emissivemap_fragment>
      if (uGlvWinFactor > 0.01) {
        ${uvMaskGlsl}
        float glvVertMask = 1.0 - smoothstep(0.32, 0.55, abs(vGlvWorldNormal.y));
        float glvAboveGround = smoothstep(1.8, 3.0, vGlvWorldPos.y);
        float glvMask = glvGlassUvMask * glvVertMask * glvAboveGround;
        if (glvMask > 0.01) {
          float glvHoriz = abs(vGlvWorldNormal.x) > 0.5 ? vGlvWorldPos.z : vGlvWorldPos.x;
          float glvFloor = (vGlvWorldPos.y - 2.0) / ${floorH};
          float glvBay = glvHoriz / ${bayW};
          vec2 glvCell = vec2(floor(glvBay), floor(glvFloor));
          vec2 glvCellUv = fract(vec2(glvBay, glvFloor));

          // Crisp architectural mullion & floor-slab dark framing
          float glvPane =
            step(0.14, glvCellUv.x) * step(glvCellUv.x, 0.86) *
            step(0.20, glvCellUv.y) * step(glvCellUv.y, 0.84);

          // Organic office suite clusters + independent late-night rooms
          vec2 glvBlockSeed = floor(vGlvWorldPos.xz * 0.055);
          float glvSuiteRng = glvWinHash21(vec2(floor(glvCell.x * 0.35), glvCell.y) + glvBlockSeed * 13.7);
          float glvPaneRng = glvWinHash21(glvCell + glvBlockSeed * 7.31);
          float glvLitScore = mix(glvPaneRng, glvSuiteRng, 0.42);

          // Progressive batch turn-on as night factor rises
          float glvThreshold = mix(0.985, ${peakThreshold}, clamp(uGlvWinFactor, 0.0, 1.0));
          float glvIsLit = smoothstep(glvThreshold - 0.025, glvThreshold + 0.02, glvLitScore);

          // Mixed color temperatures: warm amber gold, warm ivory, crisp cool-white office LED
          float glvTempRng = glvWinHash21(glvCell * 1.73 + vec2(3.1, 9.7));
          vec3 glvWinCol = glvTempRng < 0.46
            ? vec3(1.0, 0.77, 0.43)
            : (glvTempRng < 0.74 ? vec3(1.0, 0.90, 0.72) : vec3(0.80, 0.92, 1.0));

          // Subtle interior ceiling-to-floor brightness gradient
          float glvInteriorGrad = mix(0.60, 1.15, glvCellUv.y);
          totalEmissiveRadiance += glvWinCol * glvIsLit * glvPane * glvMask * glvInteriorGrad * clamp(uGlvWinFactor, 0.0, 1.2) * ${nightGain};
        }
      }
      `
    );
  });

  return lighting.registerMaterialLight({
    id: options.id,
    category: 'building-window',
    activationUniform,
    phaseOffset: options.phaseOffset ?? 0.5,
  });
}
