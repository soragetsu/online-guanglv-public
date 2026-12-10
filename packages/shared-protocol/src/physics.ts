import type { Vec3Tuple } from './world';

/**
 * Unified declarative specification for raised walkable/drivable platforms
 * (plazas, terraces, sidewalks) with smooth perimeter ramps so vehicles never
 * snag on vertical collider lips.
 */
export interface BeveledPlatformSides {
  readonly north?: boolean;
  readonly south?: boolean;
  readonly east?: boolean;
  readonly west?: boolean;
}

export interface BeveledPlatformOptions {
  /** World center of the raised box collider (top surface = position[1] + halfExtents[1]). */
  readonly position: Vec3Tuple;
  /** Half-extents [hx, hy, hz] of the raised slab. */
  readonly halfExtents: Vec3Tuple;
  /** Base ground elevation where the perimeter ramps meet (meters). Default 0. */
  readonly baseY?: number;
  /** Horizontal run length of each perimeter bevel ramp (meters). Default auto from height (~8°..12°). */
  readonly rampRunM?: number;
  /** Which edges receive beveled entry ramps (defaults to all 4 sides true). */
  readonly sides?: BeveledPlatformSides;
  /** Optional Y-axis rotation in radians. Default 0. */
  readonly yaw?: number;
  /** Collider surface friction. Default 0.6. */
  readonly friction?: number;
}

/**
 * Unified vehicle physics collider & curb step-climbing contract.
 */
export interface VehicleColliderSpec {
  readonly halfExtents: Vec3Tuple;
  /** Round-cuboid corner bevel radius (meters) so bottom edges glide over low seams/curbs. */
  readonly bevelRadius: number;
  /** Maximum vertical step height (meters) eligible for smooth curb step-up assist. */
  readonly maxClimbableStepM: number;
  /** Minimum obstacle height (meters) treated as a hard wall/barrier. */
  readonly hardWallMinHeightM: number;
}

/**
 * Structured result of a multi-point ground slope & curb step probe ahead of a vehicle.
 */
export interface GroundStepProbeResult {
  readonly frontGroundY: number | null;
  readonly rearGroundY: number | null;
  readonly aheadGroundY: number | null;
  readonly slopeRad: number;
  /** Positive height delta detected just ahead of the front bumper (meters). */
  readonly stepDeltaM: number;
  /** True when `stepDeltaM` is within climbable curb range and clear of tall obstacles above. */
  readonly climbableStep: boolean;
}
