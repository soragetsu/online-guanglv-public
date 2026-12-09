import type { Vec3Tuple, WorldInteractableKind } from './world';

export type InputSource = 'keyboard' | 'touch' | 'autopilot';

export type ControlMode = 'on-foot' | 'driving' | 'tunnel';

export type VehicleKind = 'escooter' | 'convertible' | 'suv' | 'taxi' | 'bus';

export interface InputState {
  /** -1 (reverse / backward) to +1 (full throttle / forward) */
  throttle: number;
  /** -1 (turn/move left) to +1 (turn/move right) */
  steer: number;
  brake: boolean;
  handbrake: boolean;
  /** Space bar: jump when on-foot, handbrake when driving */
  jump: boolean;
  boost: boolean;
  horn: boolean;
  cameraReset: boolean;
  /** F / E key or mobile interact button: enter / exit nearby vehicle */
  interact: boolean;
  source: InputSource;
}

export interface NearestPortalHint {
  portalId: string;
  targetWorldId: string;
  title: string;
  roadCode: string;
  distanceM: number;
}

export interface NearbyVehicleHint {
  vehicleId: string;
  name: string;
  kind: VehicleKind;
  distanceM: number;
}

export interface NearbyInteractableHint {
  id: string;
  kind: WorldInteractableKind;
  label: string;
  sublabel?: string;
  distanceM: number;
}

export interface VehicleTelemetry {
  mode: ControlMode;
  activeVehicleId: string | null;
  activeVehicleName: string | null;
  activeVehicleKind: VehicleKind | null;
  nearbyVehicle: NearbyVehicleHint | null;
  nearbyInteractable: NearbyInteractableHint | null;
  speedKmh: number;
  gear: 'P' | 'R' | 'N' | 'D' | 'W';
  rpmNormalized: number;
  headingDeg: number;
  position: Vec3Tuple;
  isBoosting: boolean;
  isHonking: boolean;
  isAutopilot: boolean;
  nearestPortal: NearestPortalHint | null;
}

export interface EnginePerformanceStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  activeWorldId: string | null;
}
