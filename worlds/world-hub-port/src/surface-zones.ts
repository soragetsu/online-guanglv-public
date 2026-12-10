import type {
  AcousticZoneDef,
  Vec3Tuple,
  VehicleSurfaceKind,
  WetShoreLine,
} from '@guanglv/shared-protocol';

/**
 * Hub Port Spatial Surface Map (Single Source of Truth):
 * Shared by M3 vehicle dynamics, M4 tire noise, and on-foot footsteps via `IWorldModule.querySurface`.
 * Zero Hub Port coordinates remain hardcoded inside `packages/engine-core`!
 */
export function queryHubPortSurface(pos: Vec3Tuple, groundSlopeRad = 0): VehicleSurfaceKind {
  const [x, y, z] = pos;

  // 1. M2 Westbank Speed-Bump Rumble Test Lane (x ∈ [-299, -289], 6 strips at z = 108..144 step 7.2m)
  if (x >= -299.2 && x <= -288.8 && z >= 106.5 && z <= 145.5) {
    const stripIndex = Math.round((z - 108) / 7.2);
    if (stripIndex >= 0 && stripIndex <= 5) {
      const stripCenter = 108 + stripIndex * 7.2;
      if (Math.abs(z - stripCenter) <= 0.85) {
        return 'speedbump';
      }
    }
  }

  // 2. M2 Westbank Undulating Dirt Hills OR significant slope/elevation
  if (
    (x >= -264.5 && x <= -251.5 && z >= 106 && z <= 174) ||
    Math.abs(groundSlopeRad) > 0.065 ||
    y > 0.45
  ) {
    return 'offroad-ramp';
  }

  // 3. M2 Westbank Drift Skidpad (asphalt circle centered at (-276, 214), r = 20.6m)
  if (Math.hypot(x + 276, z - 214) <= 20.6) {
    return 'asphalt';
  }

  // 4. Hub Port Main Asphalt Road Network
  const onAsphaltRoad =
    (Math.abs(z - 66) <= 10.2 && x >= -330 && x <= 330) || // minzu-blvd (incl. bridge deck)
    (Math.abs(z + 148) <= 9.2 && x >= -330 && x <= 330) || // north-ring
    (Math.abs(z - 265) <= 9.2 && x >= -330 && x <= 330) || // south-ring
    (Math.abs(z - 165) <= 7.2 && x >= 79 && x <= 321) || // qilou-cross
    (Math.abs(x) <= 10.2 && z >= 64 && z <= 266) || // south-axis
    (Math.abs(x) <= 9.2 && z >= -350 && z <= -144) || // north-express
    (Math.abs(x + 76) <= 7.2 && z >= -151 && z <= 69) || // hq-west-lane
    (Math.abs(x - 76) <= 7.2 && z >= -151 && z <= 69) || // hq-east-lane
    (Math.abs(x - 156) <= 8.2 && z >= -152 && z <= 268) || // qilou-ave
    (Math.abs(x + 320) <= 9.2 && z >= -158 && z <= 274) || // west-ring
    (Math.abs(x - 320) <= 9.2 && z >= -158 && z <= 274); // east-ring

  if (onAsphaltRoad) {
    return 'asphalt';
  }

  // 5. HQ Granite Plaza & Qilou Stone Arcades
  if (
    (Math.abs(x) <= 67 && z >= -135 && z <= 55) ||
    (x >= 130 && x <= 182 && z >= -120 && z <= 148)
  ) {
    return 'granite';
  }

  // 6. M2 Westbank Non-Paved Offroad / Gravel Test Track & Camp Gravel Spine
  if (
    (x >= -304.5 && x <= -247.5 && z >= 88 && z <= 243) ||
    (x >= -293 && x <= -259 && z >= -124 && z <= 36)
  ) {
    return 'gravel';
  }

  // 7. Open Subtropical Grass Meadows
  return 'grass';
}

/**
 * Hub Port Spatial Acoustic Zones consumed by `AudioManager` & `VehicleAudioEngine`.
 */
export const HUB_PORT_ACOUSTIC_ZONES: readonly AcousticZoneDef[] = [
  {
    id: 'hub-yongjiang-river',
    kind: 'river',
    shape: 'axis-x',
    center: [-195, 0, 0],
    radiusM: 42,
    falloffM: 105,
    intensity: 1.0,
  },
  {
    id: 'hub-qilou-market',
    kind: 'market',
    shape: 'box',
    center: [156, 0, -24],
    halfExtents: [48, 82],
    falloffM: 65,
    intensity: 1.0,
  },
  {
    id: 'hub-north-expressway',
    kind: 'highway-corridor',
    shape: 'box',
    center: [0, 0, -240],
    halfExtents: [14, 125],
    falloffM: 10,
  },
  {
    id: 'hub-minzu-boulevard',
    kind: 'highway-corridor',
    shape: 'box',
    center: [0, 0, 66],
    halfExtents: [330, 14],
    falloffM: 10,
  },
];

/**
 * Hub Port Yongjiang shoreline wetness lines for Stylized PBR terrain & timber boardwalk shaders.
 */
export const HUB_PORT_WET_SHORE_LINES: readonly WetShoreLine[] = [
  { axis: 'x', coord: -153, target: 'grass' },
  { axis: 'x', coord: -237, target: 'grass' },
  { axis: 'x', coord: -150, target: 'wood' },
];
