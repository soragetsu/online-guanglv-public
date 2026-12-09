export type VehicleKind = 'escooter' | 'convertible' | 'suv' | 'taxi' | 'bus';

export type VehiclePropulsion = 'ev' | 'ice' | 'diesel';

export type VehicleDriveLayout = 'EV' | 'RWD' | 'AWD' | 'FWD' | 'HEAVY';

/**
 * Declarative capability flags that replace hardcoded `kind === 'escooter' | 'bus' | 'convertible'`
 * checks across HUD, physics, effects, and audio synthesis.
 */
export interface VehicleCapabilities {
  /** Whether tachometer renders combustion redline & numeric RPM instead of EV % output. */
  hasTachometerRedline: boolean;
  /** Open-air rider pose (shows player avatar sitting/standing on vehicle riderMount). */
  openRider: boolean;
  /** Supports controllable drift with counter-steer assist. */
  driftCapable: boolean;
  /** Supports emergency brake tire lockup skidmarks/screech. */
  brakeLockupSkid: boolean;
  /** Emits heavy pneumatic air-brake hiss on hard braking / coming to a halt. */
  hasAirBrake: boolean;
  /** Emits exhaust overrun pops & crackles on high-RPM upshift / throttle lift. */
  hasExhaustPop: boolean;
  /** Emits turbo blow-off valve chirp when lifting throttle after boost. */
  hasBlowOffValve: boolean;
}

export interface VehicleDescriptor {
  kind: VehicleKind;
  defaultName: string;
  shortLabel: string;
  handlingTag: string;
  propulsion: VehiclePropulsion;
  driveLayout: VehicleDriveLayout;
  gearCount: number;
  idleRpm: number;
  redlineRpm: number;
  capabilities: VehicleCapabilities;
}

const DEFAULT_VEHICLE_DESCRIPTORS: readonly VehicleDescriptor[] = [
  {
    kind: 'escooter',
    defaultName: '南宁小电驴',
    shortLabel: '小电驴 · EV',
    handlingTag: '灵动压弯 · EV',
    propulsion: 'ev',
    driveLayout: 'EV',
    gearCount: 1,
    idleRpm: 0,
    redlineRpm: 9200,
    capabilities: {
      hasTachometerRedline: false,
      openRider: true,
      driftCapable: false,
      brakeLockupSkid: false,
      hasAirBrake: false,
      hasExhaustPop: false,
      hasBlowOffValve: false,
    },
  },
  {
    kind: 'convertible',
    defaultName: '广旅敞篷跑车',
    shortLabel: '敞篷跑车 · 6MT',
    handlingTag: '6MT · 后驱漂移',
    propulsion: 'ice',
    driveLayout: 'RWD',
    gearCount: 6,
    idleRpm: 950,
    redlineRpm: 7800,
    capabilities: {
      hasTachometerRedline: true,
      openRider: false,
      driftCapable: true,
      brakeLockupSkid: true,
      hasAirBrake: false,
      hasExhaustPop: true,
      hasBlowOffValve: true,
    },
  },
  {
    kind: 'suv',
    defaultName: '广旅越野 SUV',
    shortLabel: '越野 SUV · 5AT',
    handlingTag: '5AT · 全地形软悬',
    propulsion: 'ice',
    driveLayout: 'AWD',
    gearCount: 5,
    idleRpm: 750,
    redlineRpm: 6200,
    capabilities: {
      hasTachometerRedline: true,
      openRider: false,
      driftCapable: true,
      brakeLockupSkid: true,
      hasAirBrake: false,
      hasExhaustPop: false,
      hasBlowOffValve: false,
    },
  },
  {
    kind: 'taxi',
    defaultName: '南宁街头出租车',
    shortLabel: '出租车 · 5AT',
    handlingTag: '5AT · 灵巧城巡',
    propulsion: 'ice',
    driveLayout: 'FWD',
    gearCount: 5,
    idleRpm: 800,
    redlineRpm: 6500,
    capabilities: {
      hasTachometerRedline: true,
      openRider: false,
      driftCapable: false,
      brakeLockupSkid: true,
      hasAirBrake: false,
      hasExhaustPop: false,
      hasBlowOffValve: false,
    },
  },
  {
    kind: 'bus',
    defaultName: '广旅文旅接驳车',
    shortLabel: '文旅接驳车 · 4AT',
    handlingTag: '4AT · 重车气悬',
    propulsion: 'diesel',
    driveLayout: 'HEAVY',
    gearCount: 4,
    idleRpm: 620,
    redlineRpm: 3400,
    capabilities: {
      hasTachometerRedline: true,
      openRider: false,
      driftCapable: false,
      brakeLockupSkid: true,
      hasAirBrake: true,
      hasExhaustPop: false,
      hasBlowOffValve: false,
    },
  },
];

const descriptorMap = new Map<string, VehicleDescriptor>();
for (const desc of DEFAULT_VEHICLE_DESCRIPTORS) {
  descriptorMap.set(desc.kind, desc);
}

export const VEHICLE_CATALOG: Record<VehicleKind, VehicleDescriptor> = {
  escooter: descriptorMap.get('escooter')!,
  convertible: descriptorMap.get('convertible')!,
  suv: descriptorMap.get('suv')!,
  taxi: descriptorMap.get('taxi')!,
  bus: descriptorMap.get('bus')!,
};

export const VEHICLE_KINDS: readonly VehicleKind[] = DEFAULT_VEHICLE_DESCRIPTORS.map(
  (d) => d.kind
);

export function registerVehicleDescriptor(desc: VehicleDescriptor): void {
  descriptorMap.set(desc.kind, desc);
}

export function getVehicleDescriptor(kind: VehicleKind | string): VehicleDescriptor {
  return descriptorMap.get(kind) ?? VEHICLE_CATALOG.suv;
}

export function getAllVehicleDescriptors(): VehicleDescriptor[] {
  return Array.from(descriptorMap.values());
}
