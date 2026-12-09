import RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3Tuple } from '@guanglv/shared-protocol';

export interface TriggerZone {
  id: string;
  position: Vec3Tuple;
  halfExtents: Vec3Tuple;
  yaw: number;
  metadata?: Record<string, unknown>;
}

let rapierInitPromise: Promise<void> | null = null;

/**
 * Isolated Rapier3D physics world instance.
 * Every World gets its own PhysicsWorld so switching worlds guarantees 100% clean memory teardown.
 */
export class PhysicsWorld {
  private world: RAPIER.World | null = null;
  private readonly triggers = new Map<string, TriggerZone>();
  private accumulator = 0;
  private readonly fixedStep = 1 / 60;
  private disposed = false;

  public static ensureInitialized(): Promise<void> {
    if (!rapierInitPromise) {
      rapierInitPromise = RAPIER.init();
    }
    return rapierInitPromise;
  }

  public static async create(gravity: Vec3Tuple = [0, -24, 0]): Promise<PhysicsWorld> {
    await PhysicsWorld.ensureInitialized();
    const instance = new PhysicsWorld();
    instance.world = new RAPIER.World({
      x: gravity[0],
      y: gravity[1],
      z: gravity[2],
    });
    return instance;
  }

  private get raw(): RAPIER.World {
    if (!this.world || this.disposed) {
      throw new Error('PhysicsWorld has been disposed or is not initialized.');
    }
    return this.world;
  }

  public addStaticBox(
    position: Vec3Tuple,
    halfExtents: Vec3Tuple,
    yaw = 0,
    pitch = 0
  ): RAPIER.Collider {
    const rbDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(position[0], position[1], position[2])
      .setRotation(this.eulerToQuat(yaw, pitch));
    const body = this.raw.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents[0],
      halfExtents[1],
      halfExtents[2]
    ).setFriction(0.6);
    return this.raw.createCollider(colDesc, body);
  }

  public addStaticBoxBody(
    position: Vec3Tuple,
    halfExtents: Vec3Tuple,
    yaw = 0
  ): RAPIER.RigidBody {
    const rbDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(position[0], position[1], position[2])
      .setRotation(this.yawToQuat(yaw));
    const body = this.raw.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents[0],
      halfExtents[1],
      halfExtents[2]
    ).setFriction(0.6);
    this.raw.createCollider(colDesc, body);
    return body;
  }

  public addStaticCylinder(
    position: Vec3Tuple,
    halfHeight: number,
    radius: number
  ): RAPIER.Collider {
    const rbDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(
      position[0],
      position[1],
      position[2]
    );
    const body = this.raw.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cylinder(halfHeight, radius).setFriction(0.5);
    return this.raw.createCollider(colDesc, body);
  }

  public createCharacterBody(
    position: Vec3Tuple,
    radius = 0.38,
    halfHeight = 0.52
  ): RAPIER.RigidBody {
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position[0], position[1], position[2])
      .lockRotations()
      .setLinearDamping(0.2)
      .setCcdEnabled(true);

    const body = this.raw.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.capsule(halfHeight, radius)
      .setFriction(0.02)
      .setRestitution(0.0)
      .setDensity(1.2);

    this.raw.createCollider(colDesc, body);
    return body;
  }

  public createVehicleBody(
    position: Vec3Tuple,
    yaw: number,
    halfExtents: Vec3Tuple = [1.05, 0.55, 2.15]
  ): RAPIER.RigidBody {
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position[0], position[1], position[2])
      .setRotation(this.yawToQuat(yaw))
      .setLinearDamping(0.35)
      .setAngularDamping(6.0)
      .enabledRotations(false, true, false)
      .setCcdEnabled(true);

    const body = this.raw.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents[0],
      halfExtents[1],
      halfExtents[2]
    )
      .setFriction(0.05)
      .setRestitution(0.05)
      .setDensity(1.5);

    this.raw.createCollider(colDesc, body);
    return body;
  }

  public removeBody(body: RAPIER.RigidBody | null): void {
    if (!body || this.disposed || !this.world) return;
    try {
      this.world.removeRigidBody(body);
    } catch {
      // Ignore if already removed
    }
  }

  public addTriggerZone(zone: TriggerZone): void {
    this.triggers.set(zone.id, zone);
  }

  public removeTriggerZone(id: string): void {
    this.triggers.delete(id);
  }

  /**
   * Oriented bounding-box containment check for reliable portal / event triggering.
   */
  public queryTriggersAt(point: Vec3Tuple): TriggerZone[] {
    const hits: TriggerZone[] = [];
    for (const zone of this.triggers.values()) {
      const dx = point[0] - zone.position[0];
      const dy = point[1] - zone.position[1];
      const dz = point[2] - zone.position[2];

      const cos = Math.cos(-zone.yaw);
      const sin = Math.sin(-zone.yaw);
      const localX = dx * cos - dz * sin;
      const localZ = dx * sin + dz * cos;

      if (
        Math.abs(localX) <= zone.halfExtents[0] &&
        Math.abs(dy) <= zone.halfExtents[1] &&
        Math.abs(localZ) <= zone.halfExtents[2]
      ) {
        hits.push(zone);
      }
    }
    return hits;
  }

  /**
   * Cast a camera collision ray from pivot origin toward desired camera position.
   * Returns the distance to the closest static/world obstacle (in meters), or null if clear.
   */
  public castCameraRay(
    origin: Vec3Tuple,
    target: Vec3Tuple,
    excludeBody?: RAPIER.RigidBody | null
  ): number | null {
    if (this.disposed || !this.world) return null;
    const dx = target[0] - origin[0];
    const dy = target[1] - origin[1];
    const dz = target[2] - origin[2];
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 0.05) return null;

    const inv = 1 / dist;
    const ray = new RAPIER.Ray(
      { x: origin[0], y: origin[1], z: origin[2] },
      { x: dx * inv, y: dy * inv, z: dz * inv }
    );
    const hit = this.world.castRay(
      ray,
      dist,
      true,
      undefined,
      undefined,
      undefined,
      excludeBody ?? undefined
    );
    if (!hit) return null;
    return hit.timeOfImpact;
  }

  public getFixedStep(): number {
    return this.fixedStep;
  }

  public getInterpolationAlpha(): number {
    return Math.max(0, Math.min(1, this.accumulator / this.fixedStep));
  }

  public getDebugRenderBuffers(): { vertices: Float32Array; colors: Float32Array } | null {
    if (this.disposed || !this.world) return null;
    return this.world.debugRender();
  }

  /**
   * Cast a downward ray from `origin` to detect ground surfaces cleanly.
   */
  public castGroundRay(
    origin: Vec3Tuple,
    maxDist: number,
    excludeBody?: RAPIER.RigidBody | null
  ): number | null {
    if (this.disposed || !this.world) return null;
    const ray = new RAPIER.Ray(
      { x: origin[0], y: origin[1], z: origin[2] },
      { x: 0, y: -1, z: 0 }
    );
    const hit = this.world.castRay(
      ray,
      maxDist,
      true,
      undefined,
      undefined,
      undefined,
      excludeBody ?? undefined
    );
    if (!hit) return null;
    return hit.timeOfImpact;
  }

  /**
   * Multi-sample foot ground check from inside the lower character capsule downward.
   * Accurately detects flat ground, stairs/terraces, ramps, and bridges while never
   * false-triggering in mid-air.
   */
  public checkFootGrounded(
    bodyCenter: Vec3Tuple,
    footOffsetFromCenter = 0.9,
    excludeBody?: RAPIER.RigidBody | null
  ): boolean {
    const startY = bodyCenter[1] - footOffsetFromCenter + 0.24;
    const maxDist = 0.36;
    const threshold = 0.33;
    const offsets: Array<[number, number]> = [
      [0, 0],
      [0.2, 0],
      [-0.2, 0],
      [0, 0.2],
      [0, -0.2],
    ];
    for (const [ox, oz] of offsets) {
      const toi = this.castGroundRay(
        [bodyCenter[0] + ox, startY, bodyCenter[2] + oz],
        maxDist,
        excludeBody
      );
      if (toi !== null && toi <= threshold) {
        return true;
      }
    }
    return false;
  }

  public step(
    dt: number,
    onBeforeStep?: (fixedDt: number) => void,
    onAfterStep?: (fixedDt: number) => void
  ): number {
    if (this.disposed || !this.world) return 0;
    const clampedDt = Math.min(dt, 0.05);
    this.accumulator += clampedDt;
    let maxSubsteps = 4;
    let substeps = 0;
    while (this.accumulator >= this.fixedStep && maxSubsteps > 0) {
      onBeforeStep?.(this.fixedStep);
      this.world.step();
      onAfterStep?.(this.fixedStep);
      this.accumulator -= this.fixedStep;
      maxSubsteps--;
      substeps++;
    }
    if (this.accumulator >= this.fixedStep) {
      this.accumulator = this.fixedStep * 0.999;
    }
    return substeps;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.triggers.clear();
    if (this.world) {
      this.world.free();
      this.world = null;
    }
  }

  private yawToQuat(yaw: number): RAPIER.Quaternion {
    const half = yaw * 0.5;
    return { x: 0, y: Math.sin(half), z: 0, w: Math.cos(half) };
  }

  /** Convert yaw + pitch (radians) to a Rapier quaternion for sloped ramps/boxes. */
  private eulerToQuat(yaw: number, pitch: number): RAPIER.Quaternion {
    if (Math.abs(pitch) < 1e-6) return this.yawToQuat(yaw);
    const cy = Math.cos(yaw * 0.5);
    const sy = Math.sin(yaw * 0.5);
    const cp = Math.cos(pitch * 0.5);
    const sp = Math.sin(pitch * 0.5);
    return {
      x: cy * sp,
      y: sy * cp,
      z: -sy * sp,
      w: cy * cp,
    };
  }
}
