import type { Vec3Tuple } from './world';

export type InputSource = 'keyboard' | 'touch' | 'autopilot';

export interface InputState {
  /** -1 (reverse) to +1 (full throttle) */
  throttle: number;
  /** -1 (turn left) to +1 (turn right) */
  steer: number;
  brake: boolean;
  handbrake: boolean;
  boost: boolean;
  horn: boolean;
  cameraReset: boolean;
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

export interface VehicleTelemetry {
  speedKmh: number;
  gear: 'P' | 'R' | 'N' | 'D';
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
