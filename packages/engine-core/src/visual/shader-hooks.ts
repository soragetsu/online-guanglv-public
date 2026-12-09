import * as THREE from 'three';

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
};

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
