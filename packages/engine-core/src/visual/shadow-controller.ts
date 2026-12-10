import * as THREE from 'three';
import type { ShadowMode } from '@guanglv/shared-protocol';
import { CsmShadowManager } from './csm-shadows';

export interface ShadowControllerOptions {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera | null;
  mode: ShadowMode;
  shadowMapSize: number;
  shadowDistance: number;
  sunPosition: [number, number, number];
  sunColor: number;
  sunIntensity: number;
}

/**
 * Unified Shadow Controller abstracting all 4 quality shadow strategies:
 *   - `csm-3` / `csm-2`: Multi-cascade CSM (PC ultra / balanced)
 *   - `follow-single`: Single crisp focus-following DirectionalLight (mobile-60: 0 CSM shader branches!)
 *   - `blob-only`: Non-shadow DirectionalLight relying on lightweight ground contact blobs (battery)
 *
 * Cleanly disposes lights, shadow maps, and CSM shader hooks on world swap or live quality hot-switch.
 */
export class ShadowController {
  public readonly mode: ShadowMode;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera | null;
  private readonly shadowDistance: number;
  private readonly shadowMapSize: number;

  private csm: CsmShadowManager | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private readonly sunDir = new THREE.Vector3(148, 195, 128).normalize();
  private readonly tmpFocus = new THREE.Vector3();
  private readonly tmpForward = new THREE.Vector3();
  private disposed = false;

  constructor(options: ShadowControllerOptions) {
    this.mode = options.mode;
    this.scene = options.scene;
    this.camera = options.camera;
    this.shadowDistance = Math.max(18, options.shadowDistance);
    this.shadowMapSize = Math.max(512, options.shadowMapSize);
    this.sunDir.set(...options.sunPosition).normalize();

    if ((options.mode === 'csm-3' || options.mode === 'csm-2') && options.camera) {
      this.csm = new CsmShadowManager({
        camera: options.camera,
        scene: options.scene,
        sunPosition: options.sunPosition,
        sunColor: options.sunColor,
        sunIntensity: options.sunIntensity,
        cascades: options.mode === 'csm-3' ? 3 : 2,
        maxFar: Math.max(160, options.shadowDistance),
        shadowMapSize: options.shadowMapSize,
      });
      return;
    }

    // Single DirectionalLight for `follow-single` (crisp mobile-60 real-time shadows) or `blob-only`
    const sun = new THREE.DirectionalLight(options.sunColor, options.sunIntensity);
    sun.name = options.mode === 'follow-single' ? 'Mobile_Follow_Sun' : 'Battery_Unshadowed_Sun';
    sun.position.set(...options.sunPosition);

    if (options.mode === 'follow-single') {
      const halfSpan = Math.min(34, Math.max(20, options.shadowDistance * 0.72));
      sun.castShadow = true;
      sun.shadow.mapSize.set(options.shadowMapSize, options.shadowMapSize);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 210;
      sun.shadow.camera.left = -halfSpan;
      sun.shadow.camera.right = halfSpan;
      sun.shadow.camera.top = halfSpan;
      sun.shadow.camera.bottom = -halfSpan;
      sun.shadow.bias = -0.00045;
      sun.shadow.normalBias = 0.038;
      sun.shadow.radius = 1.6;
      sun.shadow.camera.updateProjectionMatrix();
    } else {
      sun.castShadow = false;
    }

    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;
  }

  public getCsm(): CsmShadowManager | null {
    return this.csm;
  }

  public bindScene(scene: THREE.Scene): void {
    if (this.disposed) return;
    this.csm?.bindScene(scene);
  }

  public bindObject(root: THREE.Object3D): void {
    if (this.disposed) return;
    this.csm?.bindObject(root);
  }

  public bindMaterial(material: THREE.Material): void {
    if (this.disposed) return;
    this.csm?.bindMaterial(material);
  }

  public setSun(position: [number, number, number], colorHex: number, intensity: number): void {
    if (this.disposed) return;
    this.sunDir.set(position[0], position[1], position[2]).normalize();
    if (this.csm) {
      this.csm.setSun(position, colorHex, intensity);
      return;
    }
    if (this.sunLight) {
      this.sunLight.color.setHex(colorHex);
      this.sunLight.intensity = intensity;
      if (this.mode === 'blob-only') {
        this.sunLight.position.set(...position);
      } else {
        this.updateFollowShadow();
      }
    }
  }

  public updateFrustums(): void {
    if (this.disposed) return;
    this.csm?.updateFrustums();
  }

  public update(focusWorldPos?: [number, number, number]): void {
    if (this.disposed) return;
    if (this.csm) {
      this.csm.update();
      return;
    }
    if (this.mode === 'follow-single' && this.sunLight) {
      this.updateFollowShadow(focusWorldPos);
    }
  }

  private updateFollowShadow(focusWorldPos?: [number, number, number]): void {
    if (!this.sunLight) return;

    if (focusWorldPos) {
      this.tmpFocus.set(focusWorldPos[0], focusWorldPos[1], focusWorldPos[2]);
    } else if (this.camera) {
      this.tmpFocus.copy(this.camera.position);
    } else {
      this.tmpFocus.set(0, 0, 0);
    }

    // Bias shadow frustum gently ahead of the camera look direction so foreground & mid-ground stay sharp
    if (this.camera) {
      this.camera.getWorldDirection(this.tmpForward);
      this.tmpForward.y = 0;
      if (this.tmpForward.lengthSq() > 0.001) {
        this.tmpForward.normalize();
        const leadDist = Math.min(14, this.shadowDistance * 0.34);
        this.tmpFocus.addScaledVector(this.tmpForward, leadDist);
      }
    }
    this.tmpFocus.y = Math.max(0, Math.min(18, this.tmpFocus.y));

    // Texel snapping eliminates shadow-edge swimming when moving on mobile
    const sc = this.sunLight.shadow.camera;
    const span = Math.max(1, sc.right - sc.left);
    const texelWorld = span / this.shadowMapSize;
    const snapX = Math.round(this.tmpFocus.x / texelWorld) * texelWorld;
    const snapZ = Math.round(this.tmpFocus.z / texelWorld) * texelWorld;
    const snapY = Math.round(this.tmpFocus.y / texelWorld) * texelWorld;

    this.sunLight.target.position.set(snapX, snapY, snapZ);
    this.sunLight.position.set(
      snapX + this.sunDir.x * 92,
      snapY + Math.max(36, this.sunDir.y * 92),
      snapZ + this.sunDir.z * 92
    );
    this.sunLight.target.updateMatrixWorld();
  }

  public getNearCascadeCmPerTexel(): number {
    if (this.csm) {
      return this.csm.getNearCascadeCmPerTexel();
    }
    if (this.mode === 'follow-single' && this.sunLight) {
      const sc = this.sunLight.shadow.camera;
      const spanM = Math.max(0.01, sc.right - sc.left);
      const mapW = this.sunLight.shadow.mapSize.x || this.shadowMapSize;
      return Number(((spanM * 100) / mapW).toFixed(2));
    }
    return 0;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.csm) {
      this.csm.dispose();
      this.csm = null;
    }
    if (this.sunLight) {
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      this.scene.remove(this.sunLight.target);
      this.scene.remove(this.sunLight);
      this.sunLight.dispose();
      this.sunLight = null;
    }
  }
}
