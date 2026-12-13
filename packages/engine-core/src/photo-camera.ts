import * as THREE from 'three';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { PhysicsWorld } from './physics';

const MIN_FOV = 30;
const MAX_FOV = 80;
const DEFAULT_FOV = 54;
const MAX_PITCH = (75 * Math.PI) / 180;
const MIN_PITCH = (-75 * Math.PI) / 180;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export interface PhotoCameraStatus {
  active: boolean;
  fov: number;
  distanceFromAnchor: number;
  position: Vec3Tuple;
}

/**
 * Independent Free-Fly Photo Mode Camera Controller (Ghost of Tsushima / Genshin style):
 * - Freezes actor/vehicle physics while letting the camera fly freely within 45m radius
 * - WASD horizontal strafe/fly, E/Space ascend, Q/C descend, Shift boost
 * - Mouse drag 360° look + scroll wheel smooth FOV zoom (30°–80°)
 * - Rapier3D raycast collision anti-wall-clipping & ground clearance enforcement
 */
export class PhotoCameraController {
  private active = false;
  private readonly anchor = new THREE.Vector3();
  private readonly position = new THREE.Vector3();
  private readonly lookDir = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();

  public rollDegrees = 0;
  private yaw = 0;
  private pitch = 0;
  private fov = DEFAULT_FOV;
  private targetFov = DEFAULT_FOV;

  public readonly maxRadiusM = 45;
  private readonly moveSpeed = 12;
  private readonly boostSpeed = 22;

  public isActive(): boolean {
    return this.active;
  }

  public getFov(): number {
    return Math.round(this.fov);
  }

  public getStatus(): PhotoCameraStatus {
    return {
      active: this.active,
      fov: Math.round(this.fov),
      distanceFromAnchor: Number(this.position.distanceTo(this.anchor).toFixed(2)),
      position: [this.position.x, this.position.y, this.position.z],
    };
  }

  public enter(camera: THREE.PerspectiveCamera, anchorPos: Vec3Tuple): void {
    this.anchor.set(anchorPos[0], anchorPos[1], anchorPos[2]);
    this.position.copy(camera.position);

    camera.getWorldDirection(this.lookDir);
    this.yaw = Math.atan2(-this.lookDir.x, -this.lookDir.z);
    this.pitch = clamp(Math.asin(clamp(this.lookDir.y, -0.99, 0.99)), MIN_PITCH, MAX_PITCH);

    this.fov = clamp(camera.fov, MIN_FOV, MAX_FOV);
    this.targetFov = this.fov;
    camera.userData.travelPhotography = true;
    this.active = true;
  }

  public exit(camera: THREE.PerspectiveCamera, restoreFov = 58): void {
    delete camera.userData.travelPhotography;
    this.rollDegrees = 0;
    this.active = false;
    camera.fov = restoreFov;
    camera.updateProjectionMatrix();
  }

  public applyLookDelta(dx: number, dy: number): void {
    if (!this.active) return;
    const clampedDx = clamp(dx, -200, 200);
    const clampedDy = clamp(dy, -200, 200);
    this.yaw -= clampedDx * 0.0042;
    this.pitch = clamp(this.pitch - clampedDy * 0.0036, MIN_PITCH, MAX_PITCH);
  }

  public applyWheelZoom(deltaY: number): void {
    if (!this.active) return;
    const clamped = clamp(deltaY, -180, 180);
    this.targetFov = clamp(this.targetFov + clamped * 0.035, MIN_FOV, MAX_FOV);
  }

  public setFov(fov: number): void {
    this.targetFov = clamp(fov, MIN_FOV, MAX_FOV);
    this.fov = this.targetFov;
  }

  public update(
    dt: number,
    camera: THREE.PerspectiveCamera,
    keys: ReadonlySet<string>,
    physics?: PhysicsWorld | null,
    touchInput?: { forward: number; strafe: number; vertical: number }
  ): void {
    if (!this.active) return;
    const clampedDt = Math.min(dt, 0.05);

    const kbForward =
      (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) -
      (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
    const kbStrafe =
      (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) -
      (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
    const kbVertical =
      (keys.has('KeyE') || keys.has('Space') ? 1 : 0) -
      (keys.has('KeyQ') || keys.has('KeyC') ? 1 : 0);

    const forwardInput = clamp(kbForward + (touchInput?.forward ?? 0), -1, 1);
    const strafeInput = clamp(kbStrafe + (touchInput?.strafe ?? 0), -1, 1);
    const verticalInput = clamp(kbVertical + (touchInput?.vertical ?? 0), -1, 1);

    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    let vx = fwdX * forwardInput + rightX * strafeInput;
    let vy = verticalInput;
    let vz = fwdZ * forwardInput + rightZ * strafeInput;

    const mag = Math.hypot(vx, vy, vz);
    if (mag > 0.01) {
      const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? this.boostSpeed : this.moveSpeed;
      const scale = (speed * Math.min(1, mag)) / mag;
      vx *= scale;
      vy *= scale;
      vz *= scale;

      const candidate = new THREE.Vector3(
        this.position.x + vx * clampedDt,
        this.position.y + vy * clampedDt,
        this.position.z + vz * clampedDt
      );

      // Sphere radius clamp (45m around frozen anchor)
      const offset = candidate.clone().sub(this.anchor);
      if (offset.length() > this.maxRadiusM) {
        offset.setLength(this.maxRadiusM);
        candidate.copy(this.anchor).add(offset);
      }

      // 只在下降时检查脚下净空。高处向下投射会把桥面、洞顶或墙体误作地面。
      if (candidate.y < this.position.y) {
        const floor = (physics?.characterFloorY ?? 0) + 0.4;
        const drop = physics?.castGroundRay([candidate.x, this.position.y, candidate.z], 2);
        const limit = drop == null ? floor : Math.max(floor, this.position.y - drop + 0.4);
        candidate.y = Math.max(candidate.y, Math.min(this.position.y, limit));
      }

      // 探测距离包含镜头安全边距，即使高帧率下单步不足 5 厘米也可命中墙面。
      if (physics) {
        const step = candidate.clone().sub(this.position);
        const distance = step.length();
        if (distance > 1e-6) {
          const probe = this.position.clone().addScaledVector(step, 1 + 0.35 / distance);
          const hit = physics.castCameraRay(
            [this.position.x, this.position.y, this.position.z],
            [probe.x, probe.y, probe.z]
          );
          if (hit !== null && hit > 0) {
            candidate.copy(this.position).addScaledVector(step, clamp((hit - 0.35) / distance, 0, 1));
          }
        }
      }

      this.position.copy(candidate);
    }

    // Smooth FOV interpolation
    if (Math.abs(camera.fov - this.targetFov) > 0.04) {
      this.fov += (this.targetFov - this.fov) * Math.min(1, clampedDt * 12);
      camera.fov = this.fov;
      camera.updateProjectionMatrix();
    }

    const cosP = Math.cos(this.pitch);
    this.lookDir.set(
      -Math.sin(this.yaw) * cosP,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cosP
    );
    this.lookTarget.copy(this.position).add(this.lookDir);
    camera.position.copy(this.position);
    camera.lookAt(this.lookTarget);
    camera.rotateZ(THREE.MathUtils.degToRad(this.rollDegrees));
  }
}
