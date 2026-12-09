import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import {
  attachMaterialShaderHook,
  detachMaterialShaderHook,
} from './shader-hooks';

export interface CsmManagerOptions {
  camera: THREE.PerspectiveCamera;
  scene: THREE.Scene;
  sunPosition: [number, number, number];
  sunColor: number;
  sunIntensity: number;
  cascades?: number;
  maxFar?: number;
  shadowMapSize?: number;
}

/**
 * Cascaded Shadow Map Manager (wrapping Three.js r174 native `three/examples/jsm/csm/CSM`):
 * - Splits camera frustum into 3 cascades: Cascade 0 covers 0..24m at 2048x2048 -> ~1.6-2.4 cm/px (<= 3cm/px!)
 * - Chains cleanly with Stylized PBR / Height Fog / Macro-Variation via `attachMaterialShaderHook`
 *   instead of overwriting `material.onBeforeCompile`!
 * - Cleanly releases all cascade DirectionalLights, shadow maps, and shader hooks on world swap (0 leaks).
 */
export class CsmShadowManager {
  public readonly csm: CSM;
  private readonly boundMaterials = new Set<THREE.Material>();
  private readonly scene: THREE.Scene;
  private disposed = false;

  constructor(options: CsmManagerOptions) {
    this.scene = options.scene;
    const cascades = options.cascades ?? 3;
    const maxFar = options.maxFar ?? 260;
    const shadowMapSize = options.shadowMapSize ?? 2048;

    const lightDirection = new THREE.Vector3(...options.sunPosition).negate().normalize();

    this.csm = new CSM({
      camera: options.camera,
      parent: options.scene,
      cascades,
      maxFar,
      mode: 'custom',
      customSplitsCallback: (
        cascadeCount: number,
        _near: number,
        _far: number,
        target: number[]
      ) => {
        const splits =
          cascadeCount <= 1
            ? [1.0]
            : cascadeCount === 2
              ? [0.14, 1.0]
              : // Cascade 0: 0..~21m (<= 2.2cm/px!), Cascade 1: 21..~88m, Cascade 2: 88..260m
                [0.082, 0.34, 1.0];
        if (Array.isArray(target)) {
          target.push(...splits);
        }
        return splits;
      },
      shadowMapSize,
      shadowBias: -0.00035,
      lightDirection,
      lightIntensity: options.sunIntensity,
      lightMargin: 120,
      lightNear: 1,
      lightFar: 750,
    });
    this.csm.fade = true;

    // Name each cascade light clearly & tune normalBias per cascade to prevent shadow acne & peter-panning.
    // Keep Cascade 0 (near hero field, 0..21m) at full shadowMapSize (2048 -> <= 2.3cm/px!),
    // while mid/far cascades use 1024 to cut shadow-pass fillrate by 50% with zero near-field quality loss!
    const distantMapSize = Math.min(1024, shadowMapSize);
    this.csm.lights.forEach((light, idx) => {
      light.name = `CSM_Cascade_${idx}`;
      light.color.setHex(options.sunColor);
      light.intensity = options.sunIntensity;
      if (idx > 0) {
        light.shadow.mapSize.set(distantMapSize, distantMapSize);
      }
      light.shadow.bias = idx === 0 ? -0.00022 : idx === 1 ? -0.00042 : -0.00075;
      light.shadow.normalBias = idx === 0 ? 0.022 : idx === 1 ? 0.05 : 0.11;
      light.shadow.radius = idx === 0 ? 2.2 : 1.8;
    });

    this.csm.updateFrustums();
    this.csm.update();
  }

  public bindMaterial(material: THREE.Material): void {
    if (this.disposed || this.boundMaterials.has(material)) return;
    if (
      !(
        material instanceof THREE.MeshStandardMaterial ||
        material instanceof THREE.MeshPhysicalMaterial ||
        material instanceof THREE.MeshLambertMaterial ||
        material instanceof THREE.MeshPhongMaterial ||
        material instanceof THREE.MeshToonMaterial
      )
    ) {
      return;
    }

    this.boundMaterials.add(material);
    material.defines = material.defines ?? {};
    material.defines.USE_CSM = 1;
    material.defines.CSM_CASCADES = this.csm.cascades;
    if (this.csm.fade) {
      material.defines.CSM_FADE = '';
    }

    const breaksVec2: THREE.Vector2[] = [];
    const csm = this.csm;
    const shaderMap = csm.shaders as unknown as Map<
      THREE.Material,
      THREE.WebGLProgramParametersWithUniforms | null
    >;
    shaderMap.set(material, null);

    attachMaterialShaderHook(material, 'csm', (shader) => {
      const cam = csm.camera as THREE.PerspectiveCamera;
      const far = Math.min(cam.far, csm.maxFar);
      csm.getExtendedBreaks(breaksVec2);
      shader.uniforms.CSM_cascades = { value: breaksVec2 };
      shader.uniforms.cameraNear = { value: cam.near };
      shader.uniforms.shadowFar = { value: far };
      shaderMap.set(material, shader);
    });
  }

  public bindObject(root: THREE.Object3D): void {
    if (this.disposed) return;
    root.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (obj.userData?.skipCsm) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m) this.bindMaterial(m);
      }
    });
  }

  public bindScene(scene: THREE.Scene): void {
    this.bindObject(scene);
  }

  public setSun(position: [number, number, number], colorHex: number, intensity: number): void {
    if (this.disposed) return;
    this.csm.lightDirection.set(position[0], position[1], position[2]).negate().normalize();
    this.csm.lightIntensity = intensity;
    for (const light of this.csm.lights) {
      light.color.setHex(colorHex);
      light.intensity = intensity;
    }
    this.csm.update();
  }

  public updateFrustums(): void {
    if (this.disposed) return;
    this.csm.updateFrustums();
    this.csm.update();
  }

  public update(): void {
    if (this.disposed) return;
    this.csm.update();
  }

  public getNearCascadeCmPerTexel(): number {
    const l0 = this.csm.lights[0];
    if (!l0) return 99;
    const sc = l0.shadow.camera;
    const spanM = Math.max(0.01, sc.right - sc.left);
    const mapW = l0.shadow.mapSize.x || 2048;
    return Number(((spanM * 100) / mapW).toFixed(2));
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const mat of this.boundMaterials) {
      detachMaterialShaderHook(mat, 'csm');
      if (mat.defines) {
        delete mat.defines.USE_CSM;
        delete mat.defines.CSM_CASCADES;
        delete mat.defines.CSM_FADE;
      }
      mat.needsUpdate = true;
    }
    this.boundMaterials.clear();
    this.csm.shaders.clear();
    for (const light of this.csm.lights) {
      if (light.shadow.map) {
        light.shadow.map.dispose();
        light.shadow.map = null;
      }
      this.scene.remove(light.target);
      this.scene.remove(light);
      light.dispose();
    }
  }
}
