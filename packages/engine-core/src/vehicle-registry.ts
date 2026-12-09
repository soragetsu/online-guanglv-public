import {
  getVehicleDescriptor,
  registerVehicleDescriptor,
  type Vec3Tuple,
  type VehicleDescriptor,
  type VehicleKind,
} from '@guanglv/shared-protocol';
import { CC0_ASSETS } from './asset-kit';
import {
  DEFAULT_HANDLING_PROFILES,
  type VehicleHandlingProfile,
} from './handling-profiles';

export interface VehicleVisualSpec {
  modelUrl?: string;
  proceduralKind?: 'nanning-escooter';
  targetLengthMeters: number;
  halfExtents: Vec3Tuple;
  wheelRadiusM: number;
  rearHalfTrackM: number;
  maxYawRate: number;
  tunnelRollFactor: number;
  cameraDist: number;
  cameraHeight: number;
  headlightZ: number;
  headlightY: number;
  headlightSpreadX: number;
  taillightZ: number;
  taillightY: number;
  taillightSpreadX: number;
  taillightSize: [number, number];
  riderOffset: Vec3Tuple;
  exitSideOffset: number;
  remoteProxy: {
    style: 'scooter' | 'car' | 'bus';
    length: number;
    height: number;
    hasCabin: boolean;
    nameplateY: number;
  };
}

export interface VehicleAudioSpec {
  /** AudioWorklet DSP profile slot (0..16). */
  workletIndex: number;
  engineGain: number;
  windScale: number;
  tireScale: number;
  fallbackFormantHz: number;
  ignitionFlareRpm: number;
  horn: {
    style: 'escooter-double-beep' | 'car-dual-tone' | 'bus-air-horn';
    freqs: [number, number];
    durationSec: number;
    formantHz: number;
    formantQ: number;
    gainPeak: number;
    drive: number;
  };
  suspensionThump: {
    axleDelaySec: number;
    startHz: number;
    gainScale: number;
  };
}

/**
 * Unified Vehicle Definition (Single Runtime Source of Truth):
 * Bundles descriptor/capabilities, 3D visual & lighting rig, M3 handling profile,
 * M4 audio synthesis/horn/foley parameters, and multiplayer remote proxy geometry.
 */
export interface VehicleDefinition {
  descriptor: VehicleDescriptor;
  visual: VehicleVisualSpec;
  handling: VehicleHandlingProfile;
  audio: VehicleAudioSpec;
}

const BUILTIN_VEHICLE_DEFS: readonly VehicleDefinition[] = [
  {
    descriptor: getVehicleDescriptor('escooter'),
    visual: {
      proceduralKind: 'nanning-escooter',
      targetLengthMeters: 2.05,
      halfExtents: [0.46, 0.45, 1.02],
      wheelRadiusM: 0.26,
      rearHalfTrackM: 0.05,
      maxYawRate: 3.2,
      tunnelRollFactor: -0.18,
      cameraDist: 6.4,
      cameraHeight: 3.0,
      headlightZ: -0.96,
      headlightY: 0.96,
      headlightSpreadX: 0,
      taillightZ: 0.89,
      taillightY: 0.72,
      taillightSpreadX: 0,
      taillightSize: [0.22, 0.1],
      riderOffset: [0, 0.36, 0.12],
      exitSideOffset: 1.45,
      remoteProxy: {
        style: 'scooter',
        length: 1.4,
        height: 0.78,
        hasCabin: false,
        nameplateY: 2.65,
      },
    },
    handling: DEFAULT_HANDLING_PROFILES.escooter,
    audio: {
      workletIndex: 0,
      engineGain: 0.42,
      windScale: 0.45,
      tireScale: 0.34,
      fallbackFormantHz: 260,
      ignitionFlareRpm: 0,
      horn: {
        style: 'escooter-double-beep',
        freqs: [659.25, 880.0],
        durationSec: 0.22,
        formantHz: 960,
        formantQ: 1.8,
        gainPeak: 0.24,
        drive: 1.4,
      },
      suspensionThump: {
        axleDelaySec: 0.055,
        startHz: 118,
        gainScale: 0.62,
      },
    },
  },
  {
    descriptor: getVehicleDescriptor('convertible'),
    visual: {
      modelUrl: CC0_ASSETS.cars.sedanSports,
      targetLengthMeters: 4.45,
      halfExtents: [1.02, 0.52, 2.22],
      wheelRadiusM: 0.36,
      rearHalfTrackM: 0.8,
      maxYawRate: 2.65,
      tunnelRollFactor: 0.05,
      cameraDist: 9.6,
      cameraHeight: 4.2,
      headlightZ: -2.18,
      headlightY: 0.68,
      headlightSpreadX: 0.64,
      taillightZ: 2.16,
      taillightY: 0.72,
      taillightSpreadX: 0.64,
      taillightSize: [0.34, 0.14],
      riderOffset: [0, 0.45, 0.1],
      exitSideOffset: 2.2,
      remoteProxy: {
        style: 'car',
        length: 4.2,
        height: 0.76,
        hasCabin: true,
        nameplateY: 2.35,
      },
    },
    handling: DEFAULT_HANDLING_PROFILES.convertible,
    audio: {
      workletIndex: 1,
      engineGain: 0.175,
      windScale: 0.52,
      tireScale: 0.38,
      fallbackFormantHz: 240,
      ignitionFlareRpm: 1250,
      horn: {
        style: 'car-dual-tone',
        freqs: [415.3, 523.25],
        durationSec: 0.34,
        formantHz: 1180,
        formantQ: 1.35,
        gainPeak: 0.24,
        drive: 1.9,
      },
      suspensionThump: {
        axleDelaySec: 0.085,
        startHz: 105,
        gainScale: 0.88,
      },
    },
  },
  {
    descriptor: getVehicleDescriptor('suv'),
    visual: {
      modelUrl: CC0_ASSETS.cars.suvLuxury,
      targetLengthMeters: 4.65,
      halfExtents: [1.08, 0.58, 2.32],
      wheelRadiusM: 0.38,
      rearHalfTrackM: 0.84,
      maxYawRate: 2.65,
      tunnelRollFactor: 0.05,
      cameraDist: 10.6,
      cameraHeight: 4.8,
      headlightZ: -2.26,
      headlightY: 0.82,
      headlightSpreadX: 0.68,
      taillightZ: 2.24,
      taillightY: 0.88,
      taillightSpreadX: 0.72,
      taillightSize: [0.34, 0.14],
      riderOffset: [0, 0.55, 0.1],
      exitSideOffset: 2.3,
      remoteProxy: {
        style: 'car',
        length: 4.4,
        height: 0.92,
        hasCabin: true,
        nameplateY: 2.45,
      },
    },
    handling: DEFAULT_HANDLING_PROFILES.suv,
    audio: {
      workletIndex: 2,
      engineGain: 0.19,
      windScale: 0.42,
      tireScale: 0.42,
      fallbackFormantHz: 130,
      ignitionFlareRpm: 1050,
      horn: {
        style: 'car-dual-tone',
        freqs: [349.23, 440.0],
        durationSec: 0.34,
        formantHz: 920,
        formantQ: 1.35,
        gainPeak: 0.24,
        drive: 1.9,
      },
      suspensionThump: {
        axleDelaySec: 0.095,
        startHz: 84,
        gainScale: 1.0,
      },
    },
  },
  {
    descriptor: getVehicleDescriptor('taxi'),
    visual: {
      modelUrl: CC0_ASSETS.cars.taxi,
      targetLengthMeters: 4.35,
      halfExtents: [1.0, 0.55, 2.16],
      wheelRadiusM: 0.35,
      rearHalfTrackM: 0.78,
      maxYawRate: 2.65,
      tunnelRollFactor: 0.05,
      cameraDist: 10.0,
      cameraHeight: 4.5,
      headlightZ: -2.14,
      headlightY: 0.72,
      headlightSpreadX: 0.62,
      taillightZ: 2.12,
      taillightY: 0.76,
      taillightSpreadX: 0.64,
      taillightSize: [0.34, 0.14],
      riderOffset: [0, 0.48, 0.1],
      exitSideOffset: 2.2,
      remoteProxy: {
        style: 'car',
        length: 4.2,
        height: 0.76,
        hasCabin: true,
        nameplateY: 2.35,
      },
    },
    handling: DEFAULT_HANDLING_PROFILES.taxi,
    audio: {
      workletIndex: 3,
      engineGain: 0.4,
      windScale: 0.4,
      tireScale: 0.4,
      fallbackFormantHz: 340,
      ignitionFlareRpm: 950,
      horn: {
        style: 'car-dual-tone',
        freqs: [392.0, 493.88],
        durationSec: 0.34,
        formantHz: 920,
        formantQ: 1.35,
        gainPeak: 0.24,
        drive: 1.9,
      },
      suspensionThump: {
        axleDelaySec: 0.085,
        startHz: 98,
        gainScale: 0.88,
      },
    },
  },
  {
    descriptor: getVehicleDescriptor('bus'),
    visual: {
      modelUrl: CC0_ASSETS.cars.delivery,
      targetLengthMeters: 5.4,
      halfExtents: [1.18, 0.72, 2.68],
      wheelRadiusM: 0.42,
      rearHalfTrackM: 0.92,
      maxYawRate: 1.55,
      tunnelRollFactor: 0.06,
      cameraDist: 12.2,
      cameraHeight: 5.5,
      headlightZ: -2.62,
      headlightY: 0.88,
      headlightSpreadX: 0.78,
      taillightZ: 2.62,
      taillightY: 0.86,
      taillightSpreadX: 0.84,
      taillightSize: [0.42, 0.2],
      riderOffset: [0, 0.65, -0.5],
      exitSideOffset: 2.5,
      remoteProxy: {
        style: 'bus',
        length: 5.0,
        height: 1.5,
        hasCabin: false,
        nameplateY: 2.85,
      },
    },
    handling: DEFAULT_HANDLING_PROFILES.bus,
    audio: {
      workletIndex: 4,
      engineGain: 0.18,
      windScale: 0.36,
      tireScale: 0.42,
      fallbackFormantHz: 100,
      ignitionFlareRpm: 420,
      horn: {
        style: 'bus-air-horn',
        freqs: [207.65, 261.63],
        durationSec: 0.48,
        formantHz: 540,
        formantQ: 1.15,
        gainPeak: 0.28,
        drive: 2.6,
      },
      suspensionThump: {
        axleDelaySec: 0.125,
        startHz: 68,
        gainScale: 1.15,
      },
    },
  },
];

const vehicleDefMap = new Map<string, VehicleDefinition>();
for (const def of BUILTIN_VEHICLE_DEFS) {
  vehicleDefMap.set(def.descriptor.kind, def);
}

/**
 * Open Vehicle Registry: register any new vehicle once to drive 3D visuals,
 * M3 dynamics, M4 audio/horn/foley, HUD capabilities, Tweakpane, and remote proxies.
 */
export class VehicleRegistry {
  public static register(def: VehicleDefinition): void {
    registerVehicleDescriptor(def.descriptor);
    vehicleDefMap.set(def.descriptor.kind, def);
  }

  public static get(kind: VehicleKind | string): VehicleDefinition {
    return vehicleDefMap.get(kind) ?? vehicleDefMap.get('suv')!;
  }

  public static has(kind: string): boolean {
    return vehicleDefMap.has(kind);
  }

  public static list(): VehicleDefinition[] {
    return Array.from(vehicleDefMap.values());
  }
}

export function cloneVehicleHandlingProfile(kind: VehicleKind | string): VehicleHandlingProfile {
  const src = VehicleRegistry.get(kind).handling;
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
