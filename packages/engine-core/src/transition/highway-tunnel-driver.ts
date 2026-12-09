import * as THREE from 'three';
import type {
  ITransitionDriver,
  TransitionConfig,
  TransitionDriverStepResult,
} from '@guanglv/shared-protocol';

export interface TunnelDriverContext {
  vehicleRoot: THREE.Object3D;
}

/**
 * Diegetic Highway Tunnel Driver (真实感“开车钻隧道”无缝异步加载微场景).
 *
 * Geometry budget: ~340 triangles total (well under ARCHITECTURE.md's < 500 faces / 200KB limit).
 * Uses treadmill-recycled arched segments, overhead sodium LED strips, glowing curb chevrons,
 * and a bright expanding daylight aperture at the tunnel exit.
 */
export class HighwayTunnelDriver implements ITransitionDriver<TunnelDriverContext> {
  public readonly type = 'highway-tunnel' as const;
  public readonly scene = new THREE.Scene();

  private readonly segments: THREE.Group[] = [];
  private readonly segmentLength = 20;
  private readonly segmentCount = 7; // 140m visible corridor
  private readonly totalLength = this.segmentLength * this.segmentCount;

  private readonly exitLightGroup = new THREE.Group();
  private readonly exitCoreMesh: THREE.Mesh;
  private readonly exitHaloMesh: THREE.Mesh;
  private readonly exitPointLight: THREE.PointLight;

  private cruiseSpeed = 36; // m/s (~130 km/h)
  private exitSpawned = false;
  private exitZ = -135;

  constructor() {
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.Fog(0x070b14, 24, 130);

    // Subtle cool ambient fill so car silhouette always reads crisply
    const ambient = new THREE.AmbientLight(0x334155, 0.85);
    this.scene.add(ambient);

    const overheadFill = new THREE.DirectionalLight(0xfef3c7, 0.45);
    overheadFill.position.set(0, 8, 2);
    this.scene.add(overheadFill);

    // Shared low-poly tunnel geometries & materials (< 350 triangles total!)
    const wallMat = new THREE.MeshLambertMaterial({
      color: 0x475569,
      side: THREE.BackSide,
    });
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x263244 });
    const laneMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const chevronMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    // 7-sided half-arch cylinder shell = 14 triangles per segment
    const archGeo = new THREE.CylinderGeometry(
      7.2,
      7.2,
      this.segmentLength + 0.1,
      7,
      1,
      true,
      0,
      Math.PI
    );
    archGeo.rotateZ(Math.PI / 2);
    archGeo.rotateY(Math.PI / 2);

    const roadGeo = new THREE.PlaneGeometry(14.4, this.segmentLength + 0.1);
    roadGeo.rotateX(-Math.PI / 2);

    const dashGeo = new THREE.PlaneGeometry(0.28, 7.5);
    dashGeo.rotateX(-Math.PI / 2);

    const lampGeo = new THREE.PlaneGeometry(2.6, 0.55);
    lampGeo.rotateX(Math.PI / 2);

    const curbGeo = new THREE.BoxGeometry(0.18, 0.25, 2.2);

    for (let i = 0; i < this.segmentCount; i++) {
      const seg = new THREE.Group();

      const arch = new THREE.Mesh(archGeo, wallMat);
      arch.position.set(0, 0.3, 0);
      seg.add(arch);

      const road = new THREE.Mesh(roadGeo, roadMat);
      road.position.set(0, 0, 0);
      seg.add(road);

      const dash = new THREE.Mesh(dashGeo, laneMat);
      dash.position.set(0, 0.03, 0);
      seg.add(dash);

      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(0, 6.75, 0);
      seg.add(lamp);

      for (const sx of [-6.1, 6.1]) {
        const curb = new THREE.Mesh(curbGeo, chevronMat);
        curb.position.set(sx, 0.45, 0);
        seg.add(curb);
      }

      seg.position.z = 20 - i * this.segmentLength;
      this.scene.add(seg);
      this.segments.push(seg);
    }

    // Tunnel exit daylight aperture (hidden until target world is mounted & ready)
    this.exitCoreMesh = new THREE.Mesh(
      new THREE.CircleGeometry(6.8, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.exitCoreMesh.position.set(0, 3.2, 0);

    this.exitHaloMesh = new THREE.Mesh(
      new THREE.RingGeometry(6.6, 10.2, 16),
      new THREE.MeshBasicMaterial({
        color: 0xe0f7ff,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
      })
    );
    this.exitHaloMesh.position.set(0, 3.2, 0.2);

    this.exitPointLight = new THREE.PointLight(0xffffff, 90, 95, 1.4);
    this.exitPointLight.position.set(0, 3.5, 4);

    this.exitLightGroup.add(this.exitCoreMesh, this.exitHaloMesh, this.exitPointLight);
    this.exitLightGroup.visible = false;
    this.scene.add(this.exitLightGroup);
  }

  public enter(_config: TransitionConfig, ctx: TunnelDriverContext): void {
    this.exitSpawned = false;
    this.exitZ = -130;
    this.exitLightGroup.visible = false;
    this.exitLightGroup.position.set(0, 0, this.exitZ);

    // Reparent player vehicle into the tunnel micro-scene
    this.scene.add(ctx.vehicleRoot);
    ctx.vehicleRoot.position.set(0, 0, 0);
    ctx.vehicleRoot.rotation.set(0, 0, 0);
  }

  public update(
    dt: number,
    elapsedMs: number,
    loadProgress: number,
    readyToExit: boolean,
    _ctx: TunnelDriverContext
  ): TransitionDriverStepResult {
    const clampedDt = Math.min(dt, 0.05);
    const travelStep = this.cruiseSpeed * clampedDt;

    // Treadmill-recycle tunnel segments smoothly behind the vehicle
    for (const seg of this.segments) {
      seg.position.z += travelStep;
      if (seg.position.z > this.segmentLength * 1.5) {
        seg.position.z -= this.totalLength;
      }
    }

    if (readyToExit && !this.exitSpawned) {
      this.exitSpawned = true;
      this.exitZ = -115;
      this.exitLightGroup.visible = true;
    }

    if (this.exitSpawned) {
      // Rush toward the daylight exit opening
      this.exitZ += travelStep * 2.15;
      this.exitLightGroup.position.set(0, 0, this.exitZ);

      const dist = Math.max(0, -this.exitZ);
      // Scale up brightness feel as we burst out
      const prox = Math.max(0, Math.min(1, 1 - dist / 115));
      this.exitPointLight.intensity = 70 + prox * 220;

      return {
        distanceRemainingM: Math.round(dist),
        exitCompleted: this.exitZ >= -4,
      };
    }

    // While loading/cruising, show realistic countdown toward tunnel exit
    const virtualRemaining = Math.max(
      120,
      Math.round(480 * (1 - Math.min(0.75, loadProgress * 0.65 + (elapsedMs / 3500) * 0.3)))
    );

    return {
      distanceRemainingM: virtualRemaining,
      exitCompleted: false,
    };
  }

  public exit(ctx: TunnelDriverContext): void {
    this.scene.remove(ctx.vehicleRoot);
    this.exitLightGroup.visible = false;
    this.exitSpawned = false;
  }

  public dispose(): void {
    this.segments.forEach((seg) => {
      seg.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => m.dispose());
        }
      });
    });
    this.exitCoreMesh.geometry.dispose();
    (this.exitCoreMesh.material as THREE.Material).dispose();
    this.exitHaloMesh.geometry.dispose();
    (this.exitHaloMesh.material as THREE.Material).dispose();
  }
}
