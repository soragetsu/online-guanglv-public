import type {
  Vec3Tuple,
  VehicleKind,
  VehicleSurfaceKind,
} from '@guanglv/shared-protocol';

export interface SurfaceModifier {
  /** Multiplier applied to normal top speed on this surface (1.0 = no penalty) */
  topSpeedMult: number;
  /** Multiplier applied to forward drive acceleration */
  accelMult: number;
  /** Multiplier applied to lateral tire grip (lower = more slip/drift) */
  gripMult: number;
  /** Multiplier applied to braking grip */
  brakeMult: number;
  /** Procedural micro-bump vertical impulse strength (0 = glass smooth) */
  bumpStrength: number;
  /** Spatial frequency of surface undulations (cycles per meter) */
  bumpFreq: number;
}

export interface VehicleHandlingProfile {
  kind: VehicleKind;
  /** Short Chinese personality tag shown on HUD */
  handlingTag: string;
  /** Drive layout label */
  driveLayout: 'EV' | 'RWD' | 'AWD' | 'FWD' | 'HEAVY';
  /** Simulated vehicle mass in kg (affects inertia & bump absorption) */
  massKg: number;
  /** Wheelbase in meters (governs Ackermann minimum turning radius) */
  wheelbaseM: number;
  /** Maximum front wheel steering lock in degrees at low speed */
  maxSteerDeg: number;
  /** Steering lock reduction factor at top speed (0..0.75) */
  highSpeedSteerDamp: number;
  /** Steering input rise rate (rad-norm/s, eliminates keyboard tap twitch) */
  steerAttackRate: number;
  /** Steering self-centering return rate (rad-norm/s) */
  steerReturnRate: number;

  // Powertrain & Gearbox
  maxForwardSpeed: number; // m/s on asphalt
  boostSpeed: number; // m/s on asphalt with boost
  maxReverseSpeed: number; // m/s
  /** Base drive acceleration (m/s^2) in 1st gear / peak torque band */
  driveAccel: number;
  /** Extra low-speed torque punch multiplier (e.g. EV instant launch 0-30 km/h) */
  lowSpeedTorqueBoost: number;
  /** Speed threshold (m/s) below which lowSpeedTorqueBoost tapers */
  lowSpeedTorqueCeiling: number;
  /** Boost acceleration multiplier */
  boostAccelMult: number;
  /** Braking deceleration on asphalt (m/s^2) */
  brakeDecel: number;
  /** Coasting rolling drag rate (1/s) - lower = longer coasting (heavy bus) */
  coastDrag: number;
  /** Aerodynamic quadratic drag coefficient */
  aeroDrag: number;
  /** Number of forward gears (0 = electric single-speed 'E') */
  gearCount: number;
  /** Top speed (m/s) of each gear at redline (normal driving) */
  gearSpeedTops: readonly number[];
  /** Torque multiplier per gear (1st highest -> top gear cruising) */
  gearTorqueMults: readonly number[];
  /** Idle RPM */
  idleRpm: number;
  /** Redline RPM */
  redlineRpm: number;
  /** Shift duration in seconds (brief torque cut + RPM drop + shift kick) */
  shiftDurationSec: number;
  /** Shift kick impulse injected into pitch & camera */
  shiftKickStrength: number;

  // Tire Grip & Controllable Drift
  /** Normal lateral grip decay rate (1/s, higher = crisper rails) */
  lateralGrip: number;
  /** Lateral grip decay rate while drifting / handbraking */
  driftLateralGrip: number;
  /** Whether this vehicle supports full RWD controllable drift with smoke & skidmarks */
  driftCapable: boolean;
  /** Target sweet-spot slip angle in degrees for anti-spin assist */
  driftTargetSlipDeg: number;
  /** Anti-spin yaw damping strength during drift */
  driftStabilizer: number;
  /** Extra yaw turn-in authority when initiating drift with handbrake */
  driftYawBoost: number;
  /** Minimum speed (m/s) to enter drift state */
  driftMinSpeedMs: number;

  // 2nd-Order Spring-Damper Independent Suspension (pitch, roll, heave)
  /** Negative leanDir = leans INTO turn (e-scooter); Positive = rolls OUTWARD (cars) */
  rollDirection: -1 | 1;
  /** Max steady-state roll/lean angle in degrees */
  maxRollDeg: number;
  /** Lateral-G to roll angle sensitivity (deg per m/s^2) */
  rollPerLatG: number;
  /** Roll spring stiffness (rad/s^2 per rad) */
  rollStiffness: number;
  /** Roll damper coefficient */
  rollDamping: number;
  /** Max pitch angle in degrees (squat/dive) */
  maxPitchDeg: number;
  /** Longitudinal accel/brake to pitch sensitivity (deg per m/s^2) */
  pitchPerLongG: number;
  /** Pitch spring stiffness */
  pitchStiffness: number;
  /** Pitch damper coefficient */
  pitchDamping: number;
  /** Heave (vertical bounce) spring stiffness */
  heaveStiffness: number;
  /** Heave damper coefficient */
  heaveDamping: number;
  /** Max vertical suspension travel in meters */
  heaveMaxTravelM: number;
  /** How strongly bumps excite this chassis (SUV soft long-travel vs sports stiff) */
  bumpCompliance: number;

  // Camera Juice
  cameraPosLag: number; // exponential chase smoothing rate (lower = more launch lag)
  cameraLookLag: number;
  cameraBaseFov: number;
  cameraSpeedFovGain: number;
  cameraBoostFovBonus: number;
  cameraLaunchPullbackM: number;
  cameraShiftShake: number;
  cameraDriftLookOffset: number;

  // Surface Physics Coupling
  surfaces: Record<VehicleSurfaceKind, SurfaceModifier>;
}

const ASPHALT_BASE: SurfaceModifier = {
  topSpeedMult: 1.0,
  accelMult: 1.0,
  gripMult: 1.0,
  brakeMult: 1.0,
  bumpStrength: 0.015,
  bumpFreq: 0.22,
};

const GRANITE_BASE: SurfaceModifier = {
  topSpeedMult: 0.98,
  accelMult: 0.98,
  gripMult: 0.94,
  brakeMult: 0.96,
  bumpStrength: 0.045,
  bumpFreq: 0.65,
};

export const DEFAULT_HANDLING_PROFILES: Record<VehicleKind, VehicleHandlingProfile> = {
  // 1. 南宁灵魂小电驴 — 瞬时电驱窜出、极小转弯半径、急刹极短、过弯 -24° 内倾压弯
  escooter: {
    kind: 'escooter',
    handlingTag: '电驱灵动 · 压弯钻巷',
    driveLayout: 'EV',
    massKg: 135,
    wheelbaseM: 1.24,
    maxSteerDeg: 35,
    highSpeedSteerDamp: 0.28,
    steerAttackRate: 8.5,
    steerReturnRate: 11.5,

    maxForwardSpeed: 15.6, // ~56.2 km/h
    boostSpeed: 21.0, // ~75.6 km/h
    maxReverseSpeed: 4.5,
    driveAccel: 13.5,
    lowSpeedTorqueBoost: 0.75, // 0-30 km/h instant punch!
    lowSpeedTorqueCeiling: 8.8,
    boostAccelMult: 1.4,
    brakeDecel: 26.5, // ultra-short stop ~4.5m from peak
    coastDrag: 1.35,
    aeroDrag: 0.014,
    gearCount: 0, // single-speed electric 'E'
    gearSpeedTops: [15.6],
    gearTorqueMults: [1.0],
    idleRpm: 0,
    redlineRpm: 9200,
    shiftDurationSec: 0,
    shiftKickStrength: 0,

    lateralGrip: 11.5,
    driftLateralGrip: 6.5,
    driftCapable: false,
    driftTargetSlipDeg: 10,
    driftStabilizer: 7.0,
    driftYawBoost: 1.05,
    driftMinSpeedMs: 99,

    rollDirection: -1, // Leans INWARD into corners!
    maxRollDeg: 23.0,
    rollPerLatG: 2.25,
    rollStiffness: 68,
    rollDamping: 11.5,
    maxPitchDeg: 4.2,
    pitchPerLongG: 0.24,
    pitchStiffness: 74,
    pitchDamping: 12.0,
    heaveStiffness: 85,
    heaveDamping: 13.5,
    heaveMaxTravelM: 0.12,
    bumpCompliance: 0.85,

    cameraPosLag: 15.5,
    cameraLookLag: 17.0,
    cameraBaseFov: 56,
    cameraSpeedFovGain: 9.5,
    cameraBoostFovBonus: 6.0,
    cameraLaunchPullbackM: 0.55,
    cameraShiftShake: 0.0,
    cameraDriftLookOffset: 0.25,

    surfaces: {
      asphalt: { ...ASPHALT_BASE },
      granite: { ...GRANITE_BASE },
      gravel: {
        topSpeedMult: 0.88,
        accelMult: 0.88,
        gripMult: 0.86,
        brakeMult: 0.88,
        bumpStrength: 0.22,
        bumpFreq: 1.1,
      },
      grass: {
        topSpeedMult: 0.85,
        accelMult: 0.85,
        gripMult: 0.82,
        brakeMult: 0.85,
        bumpStrength: 0.26,
        bumpFreq: 0.9,
      },
      speedbump: {
        topSpeedMult: 0.92,
        accelMult: 0.95,
        gripMult: 0.92,
        brakeMult: 0.94,
        bumpStrength: 0.85,
        bumpFreq: 2.2,
      },
      'offroad-ramp': {
        topSpeedMult: 0.88,
        accelMult: 0.9,
        gripMult: 0.86,
        brakeMult: 0.88,
        bumpStrength: 0.34,
        bumpFreq: 0.85,
      },
    },
  },

  // 2. 广旅敞篷观光跑车 — 6 速高转后驱钢炮、硬悬挂低侧倾、Space 可控漂移起烟、Boost 强推背、草地明显打滑减速
  convertible: {
    kind: 'convertible',
    handlingTag: '后驱钢炮 · 6MT 漂移',
    driveLayout: 'RWD',
    massKg: 1380,
    wheelbaseM: 2.68,
    maxSteerDeg: 29,
    highSpeedSteerDamp: 0.36,
    steerAttackRate: 7.0,
    steerReturnRate: 10.5,

    maxForwardSpeed: 37.0, // ~133 km/h
    boostSpeed: 47.0, // ~169 km/h
    maxReverseSpeed: 12.5,
    driveAccel: 11.4,
    lowSpeedTorqueBoost: 0.14,
    lowSpeedTorqueCeiling: 10.0,
    boostAccelMult: 1.48,
    brakeDecel: 26.8, // strong carbon brakes, ~24m from peak 130km/h
    coastDrag: 0.72,
    aeroDrag: 0.0024,
    gearCount: 6,
    gearSpeedTops: [10.8, 17.2, 23.4, 29.2, 34.4, 39.2],
    gearTorqueMults: [1.0, 0.88, 0.75, 0.64, 0.54, 0.46],
    idleRpm: 950,
    redlineRpm: 7800,
    shiftDurationSec: 0.095,
    shiftKickStrength: 1.0,

    lateralGrip: 10.5,
    driftLateralGrip: 2.55,
    driftCapable: true,
    driftTargetSlipDeg: 28,
    driftStabilizer: 4.8,
    driftYawBoost: 1.48,
    driftMinSpeedMs: 7.0,

    rollDirection: 1,
    maxRollDeg: 2.5, // Stiff track springs — ultra-flat cornering!
    rollPerLatG: 0.24,
    rollStiffness: 115,
    rollDamping: 16.5,
    maxPitchDeg: 2.3,
    pitchPerLongG: 0.12,
    pitchStiffness: 120,
    pitchDamping: 17.0,
    heaveStiffness: 130,
    heaveDamping: 18.0,
    heaveMaxTravelM: 0.09,
    bumpCompliance: 0.65,

    cameraPosLag: 10.8, // noticeable launch lag & boost punch
    cameraLookLag: 15.0,
    cameraBaseFov: 57,
    cameraSpeedFovGain: 14.5,
    cameraBoostFovBonus: 9.5,
    cameraLaunchPullbackM: 1.45,
    cameraShiftShake: 0.14,
    cameraDriftLookOffset: 1.35,

    surfaces: {
      asphalt: { ...ASPHALT_BASE },
      granite: { ...GRANITE_BASE },
      gravel: {
        topSpeedMult: 0.74,
        accelMult: 0.72,
        gripMult: 0.62,
        brakeMult: 0.74,
        bumpStrength: 0.34,
        bumpFreq: 1.3,
      },
      grass: {
        topSpeedMult: 0.71, // 29% speed penalty on grass!
        accelMult: 0.68,
        gripMult: 0.56, // slippery RWD on grass
        brakeMult: 0.7,
        bumpStrength: 0.4,
        bumpFreq: 1.05,
      },
      speedbump: {
        topSpeedMult: 0.86,
        accelMult: 0.9,
        gripMult: 0.85,
        brakeMult: 0.9,
        bumpStrength: 1.05,
        bumpFreq: 2.4,
      },
      'offroad-ramp': {
        topSpeedMult: 0.75,
        accelMult: 0.76,
        gripMult: 0.66,
        brakeMult: 0.78,
        bumpStrength: 0.45,
        bumpFreq: 0.95,
      },
    },
  },

  // 3. 广旅越野 SUV — 5 速浑厚中低扭、长行程软悬挂、草地/土路/非铺装 0 减速惩罚
  suv: {
    kind: 'suv',
    handlingTag: '全地形四驱 · 软悬越野',
    driveLayout: 'AWD',
    massKg: 2250,
    wheelbaseM: 3.12,
    maxSteerDeg: 21.8,
    highSpeedSteerDamp: 0.34,
    steerAttackRate: 5.4,
    steerReturnRate: 8.2,

    maxForwardSpeed: 30.2, // ~108.7 km/h
    boostSpeed: 40.0, // ~144 km/h
    maxReverseSpeed: 11.0,
    driveAccel: 8.6,
    lowSpeedTorqueBoost: 0.18,
    lowSpeedTorqueCeiling: 9.5,
    boostAccelMult: 1.36,
    brakeDecel: 21.2, // heavier SUV stops ~19.5m from peak
    coastDrag: 0.65,
    aeroDrag: 0.0028,
    gearCount: 5,
    gearSpeedTops: [9.2, 15.6, 21.8, 27.2, 32.0],
    gearTorqueMults: [1.0, 0.85, 0.72, 0.6, 0.5],
    idleRpm: 750,
    redlineRpm: 6200,
    shiftDurationSec: 0.125,
    shiftKickStrength: 0.72,

    lateralGrip: 8.6,
    driftLateralGrip: 4.1,
    driftCapable: true, // light gravel/powerslide capable, much steadier than convertible
    driftTargetSlipDeg: 18,
    driftStabilizer: 6.4,
    driftYawBoost: 1.22,
    driftMinSpeedMs: 9.0,

    rollDirection: 1,
    maxRollDeg: 7.4, // Long-travel soft off-road roll
    rollPerLatG: 0.88,
    rollStiffness: 42,
    rollDamping: 7.8,
    maxPitchDeg: 5.2,
    pitchPerLongG: 0.34,
    pitchStiffness: 46,
    pitchDamping: 8.2,
    heaveStiffness: 48,
    heaveDamping: 7.6,
    heaveMaxTravelM: 0.24,
    bumpCompliance: 1.45, // Lush visible suspension travel over bumps & hills

    cameraPosLag: 11.8,
    cameraLookLag: 13.5,
    cameraBaseFov: 56,
    cameraSpeedFovGain: 12.0,
    cameraBoostFovBonus: 7.2,
    cameraLaunchPullbackM: 1.05,
    cameraShiftShake: 0.08,
    cameraDriftLookOffset: 0.75,

    surfaces: {
      asphalt: { ...ASPHALT_BASE },
      granite: { ...GRANITE_BASE },
      gravel: {
        topSpeedMult: 1.0, // 0 penalty on gravel!
        accelMult: 1.0,
        gripMult: 0.96,
        brakeMult: 0.95,
        bumpStrength: 0.42,
        bumpFreq: 0.95,
      },
      grass: {
        topSpeedMult: 1.0, // 100% off-road retention!
        accelMult: 1.0,
        gripMult: 0.95,
        brakeMult: 0.94,
        bumpStrength: 0.46,
        bumpFreq: 0.85,
      },
      speedbump: {
        topSpeedMult: 0.98,
        accelMult: 0.98,
        gripMult: 0.96,
        brakeMult: 0.96,
        bumpStrength: 1.35,
        bumpFreq: 2.0,
      },
      'offroad-ramp': {
        topSpeedMult: 1.0,
        accelMult: 1.02,
        gripMult: 0.96,
        brakeMult: 0.95,
        bumpStrength: 0.55,
        bumpFreq: 0.8,
      },
    },
  },

  // 4. 南宁街头出租车 — 5 速均衡顺滑、极佳低速掉头半径
  taxi: {
    kind: 'taxi',
    handlingTag: '城市均衡 · 灵活掉头',
    driveLayout: 'FWD',
    massKg: 1460,
    wheelbaseM: 2.52,
    maxSteerDeg: 34.0, // Crisp tight city U-turn lock!
    highSpeedSteerDamp: 0.4,
    steerAttackRate: 6.4,
    steerReturnRate: 9.8,

    maxForwardSpeed: 28.0, // ~100.8 km/h
    boostSpeed: 36.2, // ~130 km/h
    maxReverseSpeed: 10.5,
    driveAccel: 7.0,
    lowSpeedTorqueBoost: 0.14,
    lowSpeedTorqueCeiling: 8.5,
    boostAccelMult: 1.32,
    brakeDecel: 24.0, // crisp city brakes ~14.5m from peak
    coastDrag: 0.8,
    aeroDrag: 0.0026,
    gearCount: 5,
    gearSpeedTops: [8.6, 14.6, 20.4, 25.4, 29.8],
    gearTorqueMults: [1.0, 0.83, 0.69, 0.58, 0.48],
    idleRpm: 800,
    redlineRpm: 6500,
    shiftDurationSec: 0.135,
    shiftKickStrength: 0.55,

    lateralGrip: 9.4,
    driftLateralGrip: 4.8,
    driftCapable: false,
    driftTargetSlipDeg: 14,
    driftStabilizer: 7.2,
    driftYawBoost: 1.15,
    driftMinSpeedMs: 11.0,

    rollDirection: 1,
    maxRollDeg: 4.8, // Balanced city comfort roll
    rollPerLatG: 0.52,
    rollStiffness: 66,
    rollDamping: 11.4,
    maxPitchDeg: 3.5,
    pitchPerLongG: 0.21,
    pitchStiffness: 70,
    pitchDamping: 12.0,
    heaveStiffness: 74,
    heaveDamping: 12.2,
    heaveMaxTravelM: 0.14,
    bumpCompliance: 0.92,

    cameraPosLag: 13.5,
    cameraLookLag: 15.0,
    cameraBaseFov: 56,
    cameraSpeedFovGain: 10.5,
    cameraBoostFovBonus: 6.0,
    cameraLaunchPullbackM: 0.8,
    cameraShiftShake: 0.05,
    cameraDriftLookOffset: 0.45,

    surfaces: {
      asphalt: { ...ASPHALT_BASE },
      granite: { ...GRANITE_BASE },
      gravel: {
        topSpeedMult: 0.8,
        accelMult: 0.8,
        gripMult: 0.78,
        brakeMult: 0.82,
        bumpStrength: 0.3,
        bumpFreq: 1.15,
      },
      grass: {
        topSpeedMult: 0.76,
        accelMult: 0.77,
        gripMult: 0.74,
        brakeMult: 0.78,
        bumpStrength: 0.34,
        bumpFreq: 0.95,
      },
      speedbump: {
        topSpeedMult: 0.9,
        accelMult: 0.92,
        gripMult: 0.9,
        brakeMult: 0.92,
        bumpStrength: 0.95,
        bumpFreq: 2.2,
      },
      'offroad-ramp': {
        topSpeedMult: 0.82,
        accelMult: 0.84,
        gripMult: 0.8,
        brakeMult: 0.84,
        bumpStrength: 0.4,
        bumpFreq: 0.9,
      },
    },
  },

  // 5. 广旅文旅接驳车 — 4 速低转高扭重车、起步沉稳、松油长滑行、长刹车距离、转向阻尼延迟与大车气悬外倾
  bus: {
    kind: 'bus',
    handlingTag: '重型气悬 · 4AT 巡航',
    driveLayout: 'HEAVY',
    massKg: 6800,
    wheelbaseM: 3.92,
    maxSteerDeg: 21.5, // Large bus turning circle (~14.5m)
    highSpeedSteerDamp: 0.32,
    steerAttackRate: 3.1, // Noticeable heavy steering inertia lag!
    steerReturnRate: 4.8,

    maxForwardSpeed: 23.6, // ~85 km/h
    boostSpeed: 29.2, // ~105 km/h
    maxReverseSpeed: 8.5,
    driveAccel: 5.1,
    lowSpeedTorqueBoost: 0.05,
    lowSpeedTorqueCeiling: 6.0,
    boostAccelMult: 1.24,
    brakeDecel: 6.0, // Heavy shuttle: long stopping distance (~33-36m from peak!)
    coastDrag: 0.28, // Long heavy-inertia coasting!
    aeroDrag: 0.0028,
    gearCount: 4,
    gearSpeedTops: [7.6, 13.4, 18.8, 24.8],
    gearTorqueMults: [1.0, 0.84, 0.68, 0.56],
    idleRpm: 620,
    redlineRpm: 3400,
    shiftDurationSec: 0.19,
    shiftKickStrength: 0.65,

    lateralGrip: 7.4,
    driftLateralGrip: 5.2,
    driftCapable: false,
    driftTargetSlipDeg: 10,
    driftStabilizer: 7.8,
    driftYawBoost: 1.05,
    driftMinSpeedMs: 99,

    rollDirection: 1,
    maxRollDeg: 9.6, // Deep heavy air-suspension outward sway!
    rollPerLatG: 1.48,
    rollStiffness: 28,
    rollDamping: 5.6,
    maxPitchDeg: 6.8, // Heavy brake nose-dive & slow bounce
    pitchPerLongG: 0.92,
    pitchStiffness: 30,
    pitchDamping: 6.0,
    heaveStiffness: 34,
    heaveDamping: 6.2,
    heaveMaxTravelM: 0.22,
    bumpCompliance: 1.25,

    cameraPosLag: 8.2, // weighty wide follow camera
    cameraLookLag: 10.5,
    cameraBaseFov: 55,
    cameraSpeedFovGain: 7.5,
    cameraBoostFovBonus: 4.5,
    cameraLaunchPullbackM: 0.75,
    cameraShiftShake: 0.06,
    cameraDriftLookOffset: 0.3,

    surfaces: {
      asphalt: { ...ASPHALT_BASE },
      granite: { ...GRANITE_BASE },
      gravel: {
        topSpeedMult: 0.84,
        accelMult: 0.84,
        gripMult: 0.82,
        brakeMult: 0.84,
        bumpStrength: 0.36,
        bumpFreq: 0.85,
      },
      grass: {
        topSpeedMult: 0.81,
        accelMult: 0.82,
        gripMult: 0.8,
        brakeMult: 0.8,
        bumpStrength: 0.4,
        bumpFreq: 0.8,
      },
      speedbump: {
        topSpeedMult: 0.9,
        accelMult: 0.92,
        gripMult: 0.9,
        brakeMult: 0.9,
        bumpStrength: 1.2,
        bumpFreq: 1.8,
      },
      'offroad-ramp': {
        topSpeedMult: 0.85,
        accelMult: 0.86,
        gripMult: 0.84,
        brakeMult: 0.84,
        bumpStrength: 0.48,
        bumpFreq: 0.75,
      },
    },
  },
};

export function cloneHandlingProfile(kind: VehicleKind): VehicleHandlingProfile {
  const src = DEFAULT_HANDLING_PROFILES[kind];
  return {
    ...src,
    gearSpeedTops: [...src.gearSpeedTops],
    gearTorqueMults: [...src.gearTorqueMults],
    surfaces: {
      asphalt: { ...src.surfaces.asphalt },
      granite: { ...src.surfaces.granite },
      gravel: { ...src.surfaces.gravel },
      grass: { ...src.surfaces.grass },
      speedbump: { ...src.surfaces.speedbump },
      'offroad-ramp': { ...src.surfaces['offroad-ramp'] },
    },
  };
}

export const SURFACE_DISPLAY_LABELS: Record<VehicleSurfaceKind, string> = {
  asphalt: '柏油公路',
  granite: '广场石板',
  gravel: '砂石土路',
  grass: '草地非铺装',
  speedbump: '减速带',
  'offroad-ramp': '越野坡道',
};

/**
 * Resolve surface material at world position (x, y, z) plus optional ground slope / height delta.
 * Matches Hub Port's road network, HQ granite plaza, Qilou stone street, M2 Westbank Test Track
 * (speed-bump lane, undulating dirt hills, drift skidpad & gravel arena), and open grass meadows.
 */
export function resolveRoadSurface(
  pos: Vec3Tuple,
  groundSlopeRad = 0
): VehicleSurfaceKind {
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

  // 2. M2 Westbank Undulating Dirt Hills (x ∈ [-264, -252], z ∈ [106, 174]) OR significant slope/elevation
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

  // 4. Hub Port Main Asphalt Road Network (exact roadDefs bounds)
  const onAsphaltRoad =
    // East-West arterial roads
    (Math.abs(z - 66) <= 10.2 && x >= -330 && x <= 330) || // minzu-blvd (incl. bridge deck)
    (Math.abs(z + 148) <= 9.2 && x >= -330 && x <= 330) || // north-ring
    (Math.abs(z - 265) <= 9.2 && x >= -330 && x <= 330) || // south-ring
    (Math.abs(z - 165) <= 7.2 && x >= 79 && x <= 321) || // qilou-cross
    // North-South arterial roads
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

  // 7. Open Subtropical Grass Meadows (including x = -385 west meadow)
  return 'grass';
}
