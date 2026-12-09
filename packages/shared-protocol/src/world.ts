import type { ControlMode, VehicleKind } from './input';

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

export type WorldInteractableKind =
  | 'exhibition-pillar'
  | 'landmark'
  | 'shop'
  | 'activity'
  | 'npc-dialog';

export interface WorldInteractableConfig {
  id: string;
  kind: WorldInteractableKind;
  label: string;
  sublabel?: string;
  position: Vec3Tuple;
  radiusM: number;
  /** Optional idempotent reward key (defaults to `interactable:<id>` when rewardCoins > 0). */
  rewardKey?: string;
  /** Optional Guanglv Coins granted on first interaction. */
  rewardCoins?: number;
  /** Optional Passport Stamp ID unlocked on interaction. */
  stampId?: string;
  /** Optional extra payload for world-specific activities/dialogs. */
  payload?: Record<string, unknown>;
}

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
  /** Optional movement modes supported by this world (defaults to both on-foot & driving). */
  allowedModes?: Exclude<ControlMode, 'tunnel'>[];
  /** Preferred mode when entering from another world (defaults to driving if arriving via tunnel). */
  entryMode?: Exclude<ControlMode, 'tunnel'>;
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
