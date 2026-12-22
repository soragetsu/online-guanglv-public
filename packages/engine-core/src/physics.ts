import RAPIER from '@dimforge/rapier3d-compat';
import type {
  BeveledPlatformOptions,
  GroundStepProbeResult,
  Vec3Tuple,
  VehicleColliderSpec,
} from '@guanglv/shared-protocol';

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
  // 峡谷码头、地下步道允许角色进入零标高以下。
  public characterFloorY = 0;
  // 车辆独立设置，其他世界仍使用原有地表下限。
  public vehicleFloorY = 0;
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

  /** 静态山面直接复用渲染网格的世界坐标，随物理世界统一销毁。 */
  public addTerrain(vertices:Float32Array,indices:Uint32Array):void {
    this.raw.createCollider(RAPIER.ColliderDesc.trimesh(vertices,indices).setFriction(.85));
  }

  public addStaticBox(
    position: Vec3Tuple,
    halfExtents: Vec3Tuple,
    yaw = 0,
    pitch = 0,
    friction = 0.6
  ): RAPIER.Collider {
    const rbDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(position[0], position[1], position[2])
      .setRotation(this.eulerToQuat(yaw, pitch));
    const body = this.raw.createRigidBody(rbDesc);
    const colDesc = RAPIER.ColliderDesc.cuboid(
      halfExtents[0],
      halfExtents[1],
      halfExtents[2]
    ).setFriction(friction);
    return this.raw.createCollider(colDesc, body);
  }

  /**
   * Creates a raised walkable/drivable platform (plaza, terrace, sidewalk) with smooth
   * perimeter bevel ramps so vehicles and characters glide onto it from any angle with
   * zero sudden horizontal wall stops.
   */
  public addBeveledPlatform(options: BeveledPlatformOptions): RAPIER.Collider[] {
    const {
      position,
      halfExtents,
      baseY = 0,
      yaw = 0,
      friction = 0.6,
    } = options;
    const sides = {
      north: options.sides?.north ?? true,
      south: options.sides?.south ?? true,
      east: options.sides?.east ?? true,
      west: options.sides?.west ?? true,
    };

    const colliders: RAPIER.Collider[] = [];
    colliders.push(this.addStaticBox(position, halfExtents, yaw, 0, friction));

    const topY = position[1] + halfExtents[1];
    const rise = topY - baseY;
    if (rise <= 0.015) return colliders;

    const autoRun = Math.max(0.95, Math.min(2.4, rise / Math.tan((8.5 * Math.PI) / 180)));
    const rampRun = Math.max(0.55, options.rampRunM ?? autoRun);
    const slopeAngle = Math.atan2(rise, rampRun);
    const rampHyp = Math.hypot(rampRun, rise);
    const rampHalfT = 0.04;
    const rampCenterY = baseY + rise * 0.5 - rampHalfT * Math.cos(slopeAngle);
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const overlap = 0.08;
    const cornerOverlap = rampRun * 0.45;

    const toWorld = (lx: number, ly: number, lz: number): Vec3Tuple => [
      position[0] + lx * cosY + lz * sinY,
      ly,
      position[2] - lx * sinY + lz * cosY,
    ];

    // Local -Z slopes UP, local +Z slopes DOWN when pitch = +slopeAngle > 0.
    if (sides.south) {
      colliders.push(
        this.addStaticBox(
          toWorld(0, rampCenterY, halfExtents[2] + rampRun * 0.5 - overlap),
          [halfExtents[0] + cornerOverlap, rampHalfT, rampHyp * 0.5],
          yaw,
          slopeAngle,
          friction
        )
      );
    }
    if (sides.north) {
      colliders.push(
        this.addStaticBox(
          toWorld(0, rampCenterY, -(halfExtents[2] + rampRun * 0.5 - overlap)),
          [halfExtents[0] + cornerOverlap, rampHalfT, rampHyp * 0.5],
          yaw + Math.PI,
          slopeAngle,
          friction
        )
      );
    }
    if (sides.east) {
      colliders.push(
        this.addStaticBox(
          toWorld(halfExtents[0] + rampRun * 0.5 - overlap, rampCenterY, 0),
          [halfExtents[2] + cornerOverlap, rampHalfT, rampHyp * 0.5],
          yaw + Math.PI * 0.5,
          slopeAngle,
          friction
        )
      );
    }
    if (sides.west) {
      colliders.push(
        this.addStaticBox(
          toWorld(-(halfExtents[0] + rampRun * 0.5 - overlap), rampCenterY, 0),
          [halfExtents[2] + cornerOverlap, rampHalfT, rampHyp * 0.5],
          yaw - Math.PI * 0.5,
          slopeAngle,
          friction
        )
      );
    }

    return colliders;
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
    halfExtents: Vec3Tuple = [1.05, 0.55, 2.15],
    spec?: Partial<VehicleColliderSpec>
  ): RAPIER.RigidBody {
    const rbDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position[0], position[1], position[2])
      .setRotation(this.yawToQuat(yaw))
      .setLinearDamping(0.35)
      .setAngularDamping(6.0)
      .enabledRotations(false, true, false)
      .setCcdEnabled(true);

    const body = this.raw.createRigidBody(rbDesc);
    // Use a beveled roundCuboid preserving exact outer halfExtents so low seams/curbs
    // deflect upward instead of snagging like a 90-degree vertical wall.
    const bevel = Math.max(
      0.04,
      Math.min(
        spec?.bevelRadius ?? 0.22,
        halfExtents[0] * 0.42,
        halfExtents[1] * 0.48,
        halfExtents[2] * 0.25
      )
    );
    const colDesc = RAPIER.ColliderDesc.roundCuboid(
      Math.max(0.05, halfExtents[0] - bevel),
      Math.max(0.05, halfExtents[1] - bevel),
      Math.max(0.05, halfExtents[2] - bevel),
      bevel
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

  /** 脱离步行胶囊后，用实际碰撞体检测船身及乘员的安全空间。 */
  public overlapsColumn(x: number, z: number, bottom: number, top: number, radius: number): boolean {
    return this.raw.intersectionWithShape(
      { x, y: (bottom + top) * 0.5, z },
      { x: 0, y: 0, z: 0, w: 1 },
      new RAPIER.Cylinder((top - bottom) * 0.5, radius),
      RAPIER.QueryFilterFlags.EXCLUDE_SENSORS
    ) !== null;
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
   * Multi-point ground slope + ahead curb step-up probe for vehicles.
   * Detects low walkable curbs/plaza lips (<= maxClimbableStepM) while rejecting tall walls.
   */
  public probeVehicleGroundStep(
    bodyCenter: Vec3Tuple,
    yaw: number,
    halfExtents: Vec3Tuple,
    wheelbaseM: number,
    forwardSpeed: number,
    excludeBody?: RAPIER.RigidBody | null,
    maxClimbableStepM = 0.28,
    hardWallMinHeightM = 0.42
  ): GroundStepProbeResult {
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const currentGroundY = Math.max(this.vehicleFloorY, bodyCenter[1] - halfExtents[1]);
    const probeHalf = Math.min(2.0, wheelbaseM * 0.45);
    const rayStartY = bodyCenter[1] + 0.65;
    const maxRayDist = halfExtents[1] + 2.2;

    const frontHit = this.castGroundRay(
      [bodyCenter[0] + fwdX * probeHalf, rayStartY, bodyCenter[2] + fwdZ * probeHalf],
      maxRayDist,
      excludeBody
    );
    const rearHit = this.castGroundRay(
      [bodyCenter[0] - fwdX * probeHalf, rayStartY, bodyCenter[2] - fwdZ * probeHalf],
      maxRayDist,
      excludeBody
    );

    const frontGroundY = frontHit !== null ? rayStartY - frontHit : null;
    const rearGroundY = rearHit !== null ? rayStartY - rearHit : null;
    const slopeRad =
      frontGroundY !== null && rearGroundY !== null
        ? Math.max(-0.36, Math.min(0.36, Math.atan2(frontGroundY - rearGroundY, probeHalf * 2)))
        : 0;

    // Cast 3 ahead probes across the leading bumper width to catch angled curb entries too
    const dirSign = forwardSpeed < -0.25 ? -1 : 1;
    const leadDist =
      halfExtents[2] + Math.max(0.24, Math.min(0.85, Math.abs(forwardSpeed) * 0.065));
    const aheadStartY = currentGroundY + hardWallMinHeightM + 0.35;
    const aheadMaxDist = hardWallMinHeightM + 0.85;
    const lateralSpan = Math.max(0.2, halfExtents[0] * 0.72);
    const latOffsets = [0, -lateralSpan, lateralSpan];

    let maxClimbCandidateY: number | null = null;
    let blockedByWall = false;

    for (const lat of latOffsets) {
      const px = bodyCenter[0] + fwdX * dirSign * leadDist + rightX * lat;
      const pz = bodyCenter[2] + fwdZ * dirSign * leadDist + rightZ * lat;
      const hit = this.castGroundRay([px, aheadStartY, pz], aheadMaxDist, excludeBody);
      if (hit === null) continue;
      const hitY = aheadStartY - hit;
      const delta = hitY - currentGroundY;
      if (delta >= hardWallMinHeightM) {
        blockedByWall = true;
      } else if (delta > 0.02 && delta <= maxClimbableStepM) {
        if (maxClimbCandidateY === null || hitY > maxClimbCandidateY) {
          maxClimbCandidateY = hitY;
        }
      }
    }

    const stepDeltaM =
      !blockedByWall && maxClimbCandidateY !== null
        ? Math.max(0, maxClimbCandidateY - currentGroundY)
        : 0;

    return {
      frontGroundY,
      rearGroundY,
      aheadGroundY: maxClimbCandidateY,
      slopeRad,
      stepDeltaM,
      climbableStep: !blockedByWall && stepDeltaM > 0.02 && stepDeltaM <= maxClimbableStepM,
    };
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
