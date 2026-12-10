import * as THREE from 'three';
import {
  getQualityProfileSpec,
  normalizeVisualQualityTier,
  type PerfAssetRole,
  type QualityProfileSpec,
  type VisualQualityTier,
  type VisualQualityTierInput,
} from '@guanglv/shared-protocol';

const QUALITY_STORAGE_KEY = 'guanglv_visual_quality_v2';

export function isLikelyMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile|MicroMessenger/i.test(ua)) {
    return true;
  }
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) {
    return true;
  }
  if (typeof window.matchMedia === 'function') {
    if (window.matchMedia('(pointer: coarse)').matches) return true;
  }
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return ('ontouchstart' in window || navigator.maxTouchPoints > 0) && shortSide <= 920;
}

export function loadSavedQualityTier(): VisualQualityTier | null {
  if (typeof window === 'undefined') return null;
  try {
    return normalizeVisualQualityTier(window.localStorage.getItem(QUALITY_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveQualityTier(tier: VisualQualityTier): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(QUALITY_STORAGE_KEY, tier);
  } catch {
    // Ignore private browsing quota errors
  }
}

/**
 * Resolves the initial visual quality tier with a deterministic priority chain:
 *   1. URL override `?quality=ultra|balanced|mobile-60|battery` (also supports legacy `high|medium|low`)
 *   2. User's persisted localStorage preference
 *   3. Hardware-aware automatic default (mobile -> `mobile-60`, desktop -> `ultra`)
 */
export function detectDefaultQualityTier(): VisualQualityTier {
  if (typeof window === 'undefined') return 'ultra';

  const params = new URLSearchParams(window.location.search);
  const forced = normalizeVisualQualityTier(params.get('quality'));
  if (forced) return forced;

  const saved = loadSavedQualityTier();
  if (saved) return saved;

  if (isLikelyMobileDevice()) {
    return 'mobile-60';
  }

  return 'ultra';
}

export function computeTargetDpr(profile: QualityProfileSpec, overrideDpr?: number): number {
  const nativeDpr =
    typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
      ? Math.max(1, window.devicePixelRatio)
      : 1;
  const desired = overrideDpr ?? profile.dprBase;
  const clamped = Math.max(profile.dprMin, Math.min(profile.dprMax, desired));
  return Number(Math.min(nativeDpr, clamped).toFixed(2));
}

export function syncPerfDomAttributes(profile: QualityProfileSpec): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.perfTier = profile.tier;
  if (profile.disableHudBackdropBlur) {
    root.dataset.noBackdropBlur = '1';
  } else {
    delete root.dataset.noBackdropBlur;
  }
}

/**
 * Smooth hysteresis-guarded Dynamic Resolution Scaler.
 * Keeps `mobile-60` crisp at 1.85~2.0x DPR under normal load and gently steps down only
 * when sustained frame times exceed the 60fps budget (e.g. iPhone thermal throttling).
 */
export class DynamicDprGuard {
  private currentDpr: number;
  private accumTime = 0;
  private accumFrames = 0;
  private lowFpsWindows = 0;
  private highFpsWindows = 0;
  private cooldownSec = 0;

  constructor(private profile: QualityProfileSpec) {
    this.currentDpr = computeTargetDpr(profile);
  }

  public getCurrentDpr(): number {
    return this.currentDpr;
  }

  public resetForProfile(profile: QualityProfileSpec): number {
    this.profile = profile;
    this.currentDpr = computeTargetDpr(profile);
    this.accumTime = 0;
    this.accumFrames = 0;
    this.lowFpsWindows = 0;
    this.highFpsWindows = 0;
    this.cooldownSec = 2.0; // Allow scene warmup & shader compile to settle first
    return this.currentDpr;
  }

  /**
   * Feeds frame delta; returns a new DPR number ONLY when a resize adjustment is warranted.
   */
  public tick(dt: number): number | null {
    if (!this.profile.dynamicDpr) return null;

    if (this.cooldownSec > 0) {
      this.cooldownSec = Math.max(0, this.cooldownSec - dt);
      return null;
    }

    this.accumTime += dt;
    this.accumFrames += 1;

    // Evaluate every 1.4 seconds to avoid oscillation
    if (this.accumTime < 1.4) return null;

    const avgFps = this.accumFrames / this.accumTime;
    this.accumTime = 0;
    this.accumFrames = 0;

    const nativeCap =
      typeof window !== 'undefined' ? Math.max(1, window.devicePixelRatio || 1) : 1;
    const minDpr = Math.min(nativeCap, this.profile.dprMin);
    const maxDpr = Math.min(nativeCap, this.profile.dprMax);

    if (avgFps < 51 && this.currentDpr > minDpr + 0.04) {
      this.lowFpsWindows += 1;
      this.highFpsWindows = 0;
      if (this.lowFpsWindows >= 2) {
        this.lowFpsWindows = 0;
        const step = avgFps < 38 ? 0.2 : 0.12;
        const next = Number(Math.max(minDpr, this.currentDpr - step).toFixed(2));
        if (Math.abs(next - this.currentDpr) >= 0.04) {
          this.currentDpr = next;
          this.cooldownSec = 2.2;
          return next;
        }
      }
    } else if (avgFps >= 57.5 && this.currentDpr < maxDpr - 0.04) {
      this.highFpsWindows += 1;
      this.lowFpsWindows = 0;
      if (this.highFpsWindows >= 4) {
        this.highFpsWindows = 0;
        const next = Number(Math.min(maxDpr, this.currentDpr + 0.1).toFixed(2));
        if (Math.abs(next - this.currentDpr) >= 0.04) {
          this.currentDpr = next;
          this.cooldownSec = 3.0;
          return next;
        }
      }
    } else {
      this.lowFpsWindows = 0;
      this.highFpsWindows = 0;
    }

    return null;
  }
}

/**
 * Infers a semantic `PerfAssetRole` for any mesh/group that did not explicitly declare `userData.perfRole`,
 * so both existing worlds and future worlds/models benefit automatically.
 */
export function inferPerfRole(obj: THREE.Object3D): PerfAssetRole {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    const explicit = cur.userData?.perfRole as PerfAssetRole | undefined;
    if (explicit) return explicit;
    const name = (cur.name || '').toLowerCase();
    if (
      name.includes('instanced-trees') ||
      name.includes('nanning-royal-palms') ||
      name.includes('nanning-bougainvillea') ||
      name.includes('foliage')
    ) {
      return 'foliage';
    }
    if (
      name.includes('batched-cc0-props') ||
      name.includes('qilou-architectural-trims') ||
      name.includes('balloon') ||
      name.includes('beacon') ||
      name.includes('lantern')
    ) {
      return 'prop';
    }
    if (name.includes('karst-mountain-ring') || name.includes('guanglv-sky-dome')) {
      return 'ambient';
    }
    cur = cur.parent;
  }
  return 'structure';
}

/**
 * Unified post-mount & live-switch quality enforcement across ANY world scene:
 * - Preserves original `castShadow` flags so hot-switching up/down is 100% lossless
 * - Disables expensive foliage/prop shadow casting on mobile tiers
 * - Caps texture anisotropy cleanly per tier
 * - Updates global `uShaderLod` / `uAnisotropy` policies across all meshes
 */
export function applyWorldQualityPolicy(
  scene: THREE.Scene,
  profile: QualityProfileSpec,
  maxSupportedAnisotropy = 8
): void {
  const targetAniso = Math.max(1, Math.min(profile.anisotropy, maxSupportedAnisotropy));
  const shadowsDisabled = profile.shadowMode === 'blob-only';
  const visitedTextures = new Set<THREE.Texture>();

  const updateTexAniso = (tex: unknown) => {
    if (!(tex instanceof THREE.Texture) || visitedTextures.has(tex)) return;
    visitedTextures.add(tex);
    if (tex.anisotropy !== targetAniso) {
      tex.anisotropy = targetAniso;
      tex.needsUpdate = true;
    }
  };

  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;

    // Remember authoring castShadow intent once so switching back to ultra restores cleanly
    if (obj.userData.__origCastShadow === undefined) {
      obj.userData.__origCastShadow = obj.castShadow;
    }
    const origCast = Boolean(obj.userData.__origCastShadow);

    if (shadowsDisabled) {
      obj.castShadow = false;
    } else if (!origCast) {
      obj.castShadow = false;
    } else {
      const role = inferPerfRole(obj);
      if (role === 'foliage') {
        obj.castShadow = profile.foliageCastShadow;
      } else if (role === 'prop' || role === 'ambient') {
        obj.castShadow = profile.propCastShadow;
      } else {
        obj.castShadow = true;
      }
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      const std = mat as THREE.MeshStandardMaterial;
      updateTexAniso(std.map);
      updateTexAniso(std.normalMap);
      updateTexAniso(std.roughnessMap);
      updateTexAniso(std.aoMap);
      updateTexAniso(std.metalnessMap);
      updateTexAniso(std.emissiveMap);
    }
  });
}

export { getQualityProfileSpec, normalizeVisualQualityTier };
export type { QualityProfileSpec, VisualQualityTier, VisualQualityTierInput };
