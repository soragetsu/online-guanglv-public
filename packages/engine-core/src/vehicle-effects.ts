import * as THREE from 'three';
import type { Vec3Tuple, VehicleSurfaceKind } from '@guanglv/shared-protocol';

interface SmokeParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseScale: number;
  rotY: number;
  rotSpeed: number;
}

const MAX_SMOKE_PARTICLES = 128;
const MAX_SKID_SEGMENTS = 260;

/**
 * Pooled GPU-friendly Tire Smoke + Ground Skidmark FX Layer (strictly 2 Draw Calls total!).
 * Uses zero-allocation InstancedMesh rings and disposes 100% cleanly on world switch.
 */
export class VehicleEffectsLayer {
  public readonly root = new THREE.Group();

  private readonly smokeMesh: THREE.InstancedMesh;
  private readonly smokeGeo: THREE.BufferGeometry;
  private readonly smokeMat: THREE.MeshBasicMaterial;
  private readonly smokePool: SmokeParticle[] = [];
  private smokeCursor = 0;

  private readonly skidMesh: THREE.InstancedMesh;
  private readonly skidGeo: THREE.BufferGeometry;
  private readonly skidMat: THREE.MeshBasicMaterial;
  private skidCursor = 0;
  private activeSkidCount = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private smokeEmitAccum = 0;
  private readonly lastSkidPos: Array<THREE.Vector3 | null> = [null, null];

  constructor() {
    this.root.name = 'vehicle-dynamics-fx-layer';

    // 1. Stylized airy volumetric tire smoke puffs (1 Draw Call via InstancedMesh)
    this.smokeGeo = new THREE.IcosahedronGeometry(0.34, 1);
    this.smokeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(this.smokeGeo, this.smokeMat, MAX_SMOKE_PARTICLES);
    this.smokeMesh.frustumCulled = false;
    this.smokeMesh.castShadow = false;
    this.smokeMesh.receiveShadow = false;
    this.smokeMesh.renderOrder = 12;

    // 2. Ground tire skidmark strips (1 Draw Call via InstancedMesh ring buffer)
    this.skidGeo = new THREE.PlaneGeometry(0.32, 1.0);
    this.skidGeo.rotateX(-Math.PI / 2);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.skidMesh = new THREE.InstancedMesh(this.skidGeo, this.skidMat, MAX_SKID_SEGMENTS);
    this.skidMesh.frustumCulled = false;
    this.skidMesh.castShadow = false;
    this.skidMesh.receiveShadow = false;
    this.skidMesh.renderOrder = 6;

    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    const white = new THREE.Color(0xf1f5f9);
    const dark = new THREE.Color(0x1f2937);

    for (let i = 0; i < MAX_SMOKE_PARTICLES; i++) {
      this.smokePool.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.8,
        baseScale: 0.5,
        rotY: 0,
        rotSpeed: 0,
      });
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
      this.smokeMesh.setColorAt(i, white);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;

    for (let i = 0; i < MAX_SKID_SEGMENTS; i++) {
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
      this.skidMesh.setColorAt(i, dark);
    }
    this.skidMesh.instanceMatrix.needsUpdate = true;
    if (this.skidMesh.instanceColor) this.skidMesh.instanceColor.needsUpdate = true;

    this.smokeMesh.visible = false;
    this.skidMesh.visible = false;
    this.root.add(this.smokeMesh);
    this.root.add(this.skidMesh);
  }

  public attachToScene(scene: THREE.Scene | null): void {
    if (this.root.parent && this.root.parent !== scene) {
      this.root.parent.remove(this.root);
    }
    if (scene && this.root.parent !== scene) {
      scene.add(this.root);
    }
    this.resetMarksAndSmoke();
  }

  public breakSkidRibbon(): void {
    this.lastSkidPos[0] = null;
    this.lastSkidPos[1] = null;
  }

  public resetMarksAndSmoke(): void {
    this.breakSkidRibbon();
    this.activeSkidCount = 0;
    this.skidCursor = 0;
    this.smokeEmitAccum = 0;
    this.dummy.position.set(0, -100, 0);
    this.dummy.scale.setScalar(0.0001);
    this.dummy.updateMatrix();
    for (let i = 0; i < MAX_SMOKE_PARTICLES; i++) {
      this.smokePool[i].active = false;
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
    }
    for (let i = 0; i < MAX_SKID_SEGMENTS; i++) {
      this.skidMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    this.skidMesh.instanceMatrix.needsUpdate = true;
    this.smokeMesh.visible = false;
    this.skidMesh.visible = false;
  }

  public getStats(): { activeSmoke: number; activeSkids: number } {
    let activeSmoke = 0;
    for (let i = 0; i < MAX_SMOKE_PARTICLES; i++) {
      if (this.smokePool[i].active) activeSmoke++;
    }
    return { activeSmoke, activeSkids: this.activeSkidCount };
  }

  /**
   * Emit drift/wheelspin smoke & ground tire skidmarks from rear wheel world contact points.
   */
  public emitWheelSlip(
    dt: number,
    leftWheelPos: Vec3Tuple,
    rightWheelPos: Vec3Tuple,
    slipIntensity: number,
    surface: VehicleSurfaceKind,
    vehicleVel: Vec3Tuple
  ): void {
    if (slipIntensity < 0.16) {
      this.breakSkidRibbon();
      return;
    }

    const intensity = Math.min(1, slipIntensity);
    const isDustSurface =
      surface === 'grass' || surface === 'gravel' || surface === 'offroad-ramp';

    // 1. Emit volumetric smoke / dust puffs
    const emitRateHz = 18 + intensity * 34;
    this.smokeEmitAccum += dt * emitRateHz;
    while (this.smokeEmitAccum >= 1) {
      this.smokeEmitAccum -= 1;
      for (const wp of [leftWheelPos, rightWheelPos]) {
        const p = this.smokePool[this.smokeCursor];
        this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE_PARTICLES;
        p.active = true;
        p.x = wp[0] + (Math.random() - 0.5) * 0.24;
        p.y = wp[1] + 0.18 + Math.random() * 0.1;
        p.z = wp[2] + (Math.random() - 0.5) * 0.24;
        p.vx = vehicleVel[0] * 0.16 + (Math.random() - 0.5) * 1.4;
        p.vy = 0.85 + intensity * 1.15 + Math.random() * 0.45;
        p.vz = vehicleVel[2] * 0.16 + (Math.random() - 0.5) * 1.4;
        p.age = 0;
        p.maxAge = 0.52 + intensity * 0.42 + Math.random() * 0.16;
        p.baseScale = 0.44 + intensity * 0.54;
        p.rotY = Math.random() * Math.PI * 2;
        p.rotSpeed = (Math.random() - 0.5) * 3.2;

        if (isDustSurface) {
          this.tmpColor.setHex(surface === 'grass' ? 0xc2b699 : 0xd4c29e);
        } else {
          this.tmpColor.setHex(0xf8fafc);
        }
        this.smokeMesh.setColorAt(this.smokeCursor === 0 ? MAX_SMOKE_PARTICLES - 1 : this.smokeCursor - 1, this.tmpColor);
      }
      if (this.smokeMesh.instanceColor) {
        this.smokeMesh.instanceColor.needsUpdate = true;
      }
      this.smokeMesh.visible = true;
    }

    // 2. Stamp continuous ground skidmarks from each rear wheel
    const wheels: [Vec3Tuple, Vec3Tuple] = [leftWheelPos, rightWheelPos];
    let skidDirty = false;
    for (let wi = 0; wi < 2; wi++) {
      const wp = wheels[wi];
      const cur = new THREE.Vector3(wp[0], Math.max(0.06, wp[1] + 0.065), wp[2]);
      const prev = this.lastSkidPos[wi];
      if (!prev) {
        this.lastSkidPos[wi] = cur;
        continue;
      }
      const dx = cur.x - prev.x;
      const dz = cur.z - prev.z;
      const segLen = Math.hypot(dx, dz);
      if (segLen < 0.35) continue;
      if (segLen > 4.5) {
        // Teleported or jumped — restart ribbon
        this.lastSkidPos[wi] = cur;
        continue;
      }

      const midX = (prev.x + cur.x) * 0.5;
      const midY = Math.max(prev.y, cur.y);
      const midZ = (prev.z + cur.z) * 0.5;
      const yaw = Math.atan2(dx, dz);

      this.dummy.position.set(midX, midY, midZ);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(0.85 + intensity * 0.45, 1, segLen + 0.08);
      this.dummy.updateMatrix();

      const idx = this.skidCursor;
      this.skidCursor = (this.skidCursor + 1) % MAX_SKID_SEGMENTS;
      this.activeSkidCount = Math.min(MAX_SKID_SEGMENTS, this.activeSkidCount + 1);

      this.skidMesh.setMatrixAt(idx, this.dummy.matrix);
      this.tmpColor.setHex(isDustSurface ? 0x6b563c : 0x161b22);
      this.skidMesh.setColorAt(idx, this.tmpColor);
      skidDirty = true;

      this.lastSkidPos[wi] = cur;
    }

    if (skidDirty) {
      this.skidMesh.instanceMatrix.needsUpdate = true;
      if (this.skidMesh.instanceColor) this.skidMesh.instanceColor.needsUpdate = true;
      this.skidMesh.visible = true;
    }
  }

  public update(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);
    let dirty = false;
    let remainingActive = 0;

    for (let i = 0; i < MAX_SMOKE_PARTICLES; i++) {
      const p = this.smokePool[i];
      if (!p.active) continue;
      dirty = true;
      p.age += clampedDt;
      if (p.age >= p.maxAge) {
        p.active = false;
        this.dummy.position.set(0, -100, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      remainingActive++;
      const u = p.age / p.maxAge;
      const drag = Math.exp(-2.2 * clampedDt);
      p.vx *= drag;
      p.vz *= drag;
      p.vy *= Math.exp(-0.8 * clampedDt);
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      p.z += p.vz * clampedDt;
      p.rotY += p.rotSpeed * clampedDt;

      // Smooth puff expand then dissolve out via scale taper
      const grow = 0.55 + u * 2.15;
      const fade = u > 0.65 ? Math.max(0.001, 1 - (u - 0.65) / 0.35) : 1.0;
      const s = p.baseScale * grow * fade;

      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(u * 1.1, p.rotY, 0);
      this.dummy.scale.set(s, s * 0.78, s);
      this.dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (dirty) {
      this.smokeMesh.instanceMatrix.needsUpdate = true;
      this.smokeMesh.visible = remainingActive > 0;
    }
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    this.smokeMesh.dispose();
    this.skidMesh.dispose();
    this.smokeGeo.dispose();
    this.smokeMat.dispose();
    this.skidGeo.dispose();
    this.skidMat.dispose();
  }
}
