import type { Vec3Tuple, WorldInteractableKind } from './world';
import type { VehicleKind } from './vehicle';
import type { RenderPathMode, ShadowMode, VisualQualityTier } from './visual';

export type { VehicleKind } from './vehicle';

export type InputSource = 'keyboard' | 'touch' | 'autopilot';

export type ControlMode = 'on-foot' | 'driving' | 'tunnel';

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

export interface NearbySeatHint {
  seatId: string;
  label: string;
  distanceM: number;
}

export type VehicleSurfaceKind =
  | 'asphalt'
  | 'granite'
  | 'gravel'
  | 'grass'
  | 'speedbump'
  | 'offroad-ramp';

export type VehicleGearLabel =
  | 'P'
  | 'R'
  | 'N'
  | 'E'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | 'D'
  | 'W';

export interface VehicleTelemetry {
  mode: ControlMode;
  activeVehicleId: string | null;
  activeVehicleName: string | null;
  activeVehicleKind: VehicleKind | null;
  nearbyVehicle: NearbyVehicleHint | null;
  nearbyInteractable: NearbyInteractableHint | null;
  nearbySeat?: NearbySeatHint | null;
  isSeated?: boolean;
  seatedLabel?: string | null;
  speedKmh: number;
  gear: VehicleGearLabel;
  rpmNormalized: number;
  headingDeg: number;
  position: Vec3Tuple;
  isBoosting: boolean;
  isHonking: boolean;
  isAutopilot: boolean;
  nearestPortal: NearestPortalHint | null;
  /** M3+ extended driving dynamics telemetry (also consumed by M4 audio engine) */
  rpm?: number;
  idleRpm?: number;
  redlineRpm?: number;
  gearIndex?: number;
  maxGear?: number;
  isDrifting?: boolean;
  driftAngleDeg?: number;
  slipRatio?: number;
  surfaceKind?: VehicleSurfaceKind;
  handlingTag?: string;
  isBraking?: boolean;
  throttleLoad?: number;
  shiftKick?: number;
  suspensionCompression?: number;
}

export interface EnginePerformanceStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  activeWorldId: string | null;
  dpr?: number;
  qualityTier?: VisualQualityTier;
  renderPath?: RenderPathMode;
  shadowMode?: ShadowMode;
  activeSpotLights?: number;
}
