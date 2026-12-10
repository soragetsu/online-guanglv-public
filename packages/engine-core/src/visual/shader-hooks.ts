import * as THREE from 'three';
import type { WetShoreLine } from '@guanglv/shared-protocol';

export interface GlobalVisualUniforms {
  uTime: { value: number };
  uFogColor: { value: THREE.Color };
  uFogHorizonColor: { value: THREE.Color };
  uFogSunColor: { value: THREE.Color };
  uFogStart: { value: number };
  uFogFar: { value: number };
  uFogHeightFalloff: { value: number };
  uFogBaseHeight: { value: number };
  uFogHeightDensity: { value: number };
  uSunDir: { value: THREE.Vector3 };
  uShadowTint: { value: THREE.Color };
  uWarmLift: { value: THREE.Color };
  uSunsetFactor: { value: number };
  uWindStrength: { value: number };
  /** Global weather-driven surface wetness (0 = dry, 1 = soaked reflective rain pavement). */
  uWetness: { value: number };
  /** World-declared grass wet shoreline X coordinates (1e6 = disabled). */
  uWetShoreGrassX: { value: THREE.Vector2 };
  /** World-declared wood boardwalk wet shoreline X coordinate (1e6 = disabled). */
  uWetShoreWoodX: { value: number };
  /** Shader LOD switch: 0.0 = full desktop fidelity, 1.0 = lightweight mobile-60 shaders. */
  uShaderLod: { value: number };
  /** Subtle saturation lift applied in-shader when bypassing postprocessing EffectComposer. */
  uDirectColorBoost: { value: number };
}

/**
 * Shared live uniforms mutated once per frame / time-of-day switch and bound into
 * every Stylized PBR, Macro-Variation, Wind-Sway, and Height-Fog material.
 */
export const GLOBAL_VISUAL_UNIFORMS: GlobalVisualUniforms = {
  uTime: { value: 0 },
  uFogColor: { value: new THREE.Color(0xcce6ef) },
  uFogHorizonColor: { value: new THREE.Color(0xe5f4f8) },
  uFogSunColor: { value: new THREE.Color(0xfff1d0) },
  uFogStart: { value: 120 },
  uFogFar: { value: 660 },
  uFogHeightFalloff: { value: 0.022 },
  uFogBaseHeight: { value: 2.0 },
  uFogHeightDensity: { value: 0.42 },
  uSunDir: { value: new THREE.Vector3(145, 220, 125).normalize() },
  uShadowTint: { value: new THREE.Color(0x3a648c) },
  uWarmLift: { value: new THREE.Color(0xfff1d6) },
  uSunsetFactor: { value: 0.15 },
  uWindStrength: { value: 1.0 },
  uWetness: { value: 0.0 },
  uWetShoreGrassX: { value: new THREE.Vector2(1e6, 1e6) },
  uWetShoreWoodX: { value: 1e6 },
  uShaderLod: { value: 0.0 },
  uDirectColorBoost: { value: 0.0 },
};

/**
 * Updates global shoreline wetness shader uniforms from the active world's `getWetShoreLines()`.
 * Pass an empty list (default for new worlds) to disable shoreline darkening completely.
 */
export function setWorldWetShoreLines(lines?: readonly WetShoreLine[]): void {
  const grassX: number[] = [];
  let woodX = 1e6;
  if (lines) {
    for (const line of lines) {
      if (line.axis !== 'x') continue;
      if (line.target === 'wood') {
        woodX = line.coord;
      } else if (line.target === 'both') {
        if (grassX.length < 2) grassX.push(line.coord);
        woodX = line.coord;
      } else {
        if (grassX.length < 2) grassX.push(line.coord);
      }
    }
  }
  GLOBAL_VISUAL_UNIFORMS.uWetShoreGrassX.value.set(
    grassX[0] ?? 1e6,
    grassX[1] ?? grassX[0] ?? 1e6
  );
  GLOBAL_VISUAL_UNIFORMS.uWetShoreWoodX.value = woodX;
}

export type MaterialShaderHookFn = (
  shader: THREE.WebGLProgramParametersWithUniforms,
  renderer: THREE.WebGLRenderer
) => void;

interface HookRegistry {
  hooks: Map<string, MaterialShaderHookFn>;
  baseOnBeforeCompile: THREE.Material['onBeforeCompile'];
  baseCacheKey: () => string;
}

/**
 * Stored in a WeakMap (NOT material.userData) so Three.js Material.clone() JSON serialization
 * never corrupts Map instances and GC cleans up disposed materials automatically!
 */
const REGISTRY_MAP = new WeakMap<THREE.Material, HookRegistry>();

function ensureRegistry(material: THREE.Material): HookRegistry {
  let reg = REGISTRY_MAP.get(material);
  if (!reg) {
    const baseOnBeforeCompile = material.onBeforeCompile;
    const baseCacheKey = material.customProgramCacheKey.bind(material);
    reg = {
      hooks: new Map<string, MaterialShaderHookFn>(),
      baseOnBeforeCompile,
      baseCacheKey,
    };
    REGISTRY_MAP.set(material, reg);

    const capturedReg = reg;
    material.onBeforeCompile = (shader, renderer) => {
      if (capturedReg.baseOnBeforeCompile) {
        capturedReg.baseOnBeforeCompile.call(material, shader, renderer);
      }
      for (const fn of capturedReg.hooks.values()) {
        fn(shader, renderer);
      }
    };
    material.customProgramCacheKey = () => {
      const base = capturedReg.baseCacheKey();
      if (capturedReg.hooks.size === 0) return base;
      const keys = Array.from(capturedReg.hooks.keys()).sort().join('+');
      return `${base}|glv:${keys}`;
    };
  }
  return reg;
}

/**
 * Composes multiple `onBeforeCompile` shader injections safely on a single Three.js material
 * (e.g., Stylized PBR Hue Shifting + Height Fog + Macro-Variation + Wind Sway + CSM)
 * without ever overwriting earlier hooks or breaking program cache keys.
 */
export function attachMaterialShaderHook(
  material: THREE.Material,
  hookId: string,
  fn: MaterialShaderHookFn
): void {
  const reg = ensureRegistry(material);
  const existed = reg.hooks.has(hookId);
  reg.hooks.set(hookId, fn);
  if (!existed) {
    material.needsUpdate = true;
  }
}

export function detachMaterialShaderHook(material: THREE.Material, hookId: string): void {
  const reg = REGISTRY_MAP.get(material);
  if (!reg || !reg.hooks.has(hookId)) return;
  reg.hooks.delete(hookId);
  material.needsUpdate = true;
}

export function hasMaterialShaderHook(material: THREE.Material, hookId: string): boolean {
  const reg = REGISTRY_MAP.get(material);
  return Boolean(reg?.hooks.has(hookId));
}

export function hasAnyMaterialShaderHook(material: THREE.Material): boolean {
  const reg = REGISTRY_MAP.get(material);
  return Boolean(reg && reg.hooks.size > 0);
}

/**
 * Safely clones a Three.js material that may already have CSM defines and Stylized PBR shader hooks:
 * 1. Strips dangling `USE_CSM` / `CSM_CASCADES` / `CSM_FADE` defines copied by `Material.clone()`
 *    (without stripping them, a cloned material lacks `CSM_cascades` uniforms & renders black/shadowless!).
 * 2. Re-attaches all non-CSM shader hooks (e.g. Stylized PBR + Height Fog) from the source material.
 * Call `styleUnifier.registerDynamicSubtree(root)` afterwards to re-bind active CSM shadows!
 */
export function cloneMaterialSafely<T extends THREE.Material>(source: T): T {
  const cloned = source.clone() as T;
  if (cloned.defines) {
    delete cloned.defines.USE_CSM;
    delete cloned.defines.CSM_CASCADES;
    delete cloned.defines.CSM_FADE;
  }
  const srcReg = REGISTRY_MAP.get(source);
  if (srcReg) {
    for (const [hookId, fn] of srcReg.hooks.entries()) {
      if (hookId === 'csm') continue;
      attachMaterialShaderHook(cloned, hookId, fn);
    }
  }
  cloned.needsUpdate = true;
  return cloned;
}
