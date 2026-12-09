import type { VehicleKind } from './input';

export type Vec3Tuple = [number, number, number];

export type WorldCategory =
  | 'hub'
  | 'scenic'
  | 'hotel'
  | 'wellness'
  | 'racing'
  | 'template';

export type TransitionType =
  | 'highway-tunnel'
  | 'mountain-tunnel'
  | 'hotel-driveway'
  | 'aerial-express';

export interface WorldSpawnPoint {
  position: Vec3Tuple;
  /** Y-axis heading in radians. 0 faces -Z (north). */
  yaw: number;
  /** Optional forward velocity (m/s) when exiting a tunnel into the world. */
  entrySpeed?: number;
}

export interface WorldVehicleSpawnConfig {
  id: string;
  kind: VehicleKind;
  name: string;
  position: Vec3Tuple;
  yaw: number;
  bodyColor?: number;
  accentColor?: number;
}

export interface WorldPortalConfig {
  id: string;
  targetWorldId: string;
  position: Vec3Tuple;
  /** Y-axis rotation in radians. 0 means portal faces +Z (vehicles drive toward -Z into it). */
  yaw: number;
  triggerWidth: number;
  triggerHeight: number;
  triggerDepth: number;
  transitionType: TransitionType;
  signTitle: string;
  signSubtitle: string;
  roadCode: string;
  distanceLabel: string;
  accentColor?: string;
}

export interface WorldMeta {
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  description: string;
  category: WorldCategory;
  themeColor: string;
  roadCode: string;
  highwaySignTitle: string;
  highwaySignEn: string;
  distanceKm: number;
  aerialPreviewUrl?: string;
  highlights: string[];
  defaultTransition: TransitionType;
  isHub?: boolean;
  isPlaceholder?: boolean;
  colyseusRoomName: string;
  passportStampId: string;
  spawnPoint: WorldSpawnPoint;
}

export interface IWorldModule<TContext = unknown> {
  readonly meta: WorldMeta;
  preload?(): Promise<void>;
  mount(ctx: TContext): Promise<void> | void;
  update(dt: number, ctx: TContext): void;
  unmount(ctx: TContext): Promise<void> | void;
  getPortals?(): WorldPortalConfig[];
  getSpawnPoint?(fromWorldId?: string): WorldSpawnPoint;
}

export interface WorldRegistryEntry<TContext = unknown> {
  meta: WorldMeta;
  load?: () => Promise<IWorldModule<TContext>>;
}
