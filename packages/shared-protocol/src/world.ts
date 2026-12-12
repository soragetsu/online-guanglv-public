import type { WorldClimateProfile, WorldEnvironmentSnapshot } from './environment';
import type { ControlMode, VehicleKind, VehicleSurfaceKind } from './input';
import type { LandmarkDefinition } from './landmark';

export type Vec3Tuple = [number, number, number];

export type AcousticZoneKind =
  | 'river'
  | 'market'
  | 'highway-corridor'
  | 'forest'
  | 'waterfall'
  | 'cave';

/**
 * World-declared spatial acoustic zone (replaces hardcoded Hub coordinates inside AudioManager).
 */
export interface AcousticZoneDef {
  id: string;
  kind: AcousticZoneKind;
  /** Geometry shape: 'axis-x' measures |pos.x - center[0]|, 'box' uses halfExtents, 'sphere' uses radiusM. */
  shape: 'axis-x' | 'box' | 'sphere';
  center: Vec3Tuple;
  radiusM?: number;
  halfExtents?: [number, number];
  /** Optional soft fade distance outside core radius/box (meters). Default 28m. */
  falloffM?: number;
  /** Relative gain weight (0..1.5). Default 1.0. */
  intensity?: number;
}

/**
 * World-declared damp shoreline line (e.g. riverbank X coordinate) consumed by Stylized PBR shader uniforms
 * instead of hardcoding Yongjiang coordinates into `engine-core`.
 */
export interface WetShoreLine {
  axis: 'x' | 'z';
  coord: number;
  widthM?: number;
  target?: 'grass' | 'wood' | 'both';
}

/**
 * Declarative seat spot registered via `WorldRuntimeContext.registerSeat` (world-agnostic).
 */
export interface SeatSpotDef {
  id?: string;
  x: number;
  y: number;
  z: number;
  /** Facing yaw in radians (0 = +Z, Math.PI = -Z, Math.PI/2 = +X). */
  facingYaw: number;
  label: string;
  /** Seat surface elevation in world Y (meters). Default ~0.46. */
  seatHeight?: number;
}

export type NpcRoleKind =
  | 'vendor'
  | 'diner'
  | 'tourist'
  | 'angler'
  | 'marshal'
  | 'camper'
  | 'local';

/**
 * Declarative NPC spec registered via `WorldRuntimeContext.registerNpc` (world-agnostic).
 */
export interface NpcSpecDef {
  id: string;
  name: string;
  role: NpcRoleKind;
  zone: string;
  position: Vec3Tuple;
  yaw: number;
  shirtHex: number;
  pantsHex: number;
  accentHex?: number;
  hat?: 'none' | 'bamboo' | 'cap' | 'chef' | 'sunhat';
  prop?: 'none' | 'fishing-rod' | 'camera' | 'flag' | 'bowl';
  seated?: boolean;
  patrolOffset?: [number, number];
  bubbles: string[];
  hornReply: string;
}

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
  /** World-declared surface material query shared by vehicle physics, tire noise & footsteps. */
  querySurface?(pos: Vec3Tuple, slopeRad?: number): VehicleSurfaceKind;
  /** World-declared ambient acoustic zones (river, market, highway corridor, waterfall, etc.). */
  getAcousticZones?(): readonly AcousticZoneDef[];
  /** World-declared shoreline wetness coordinates for PBR shader uniforms (empty = disabled). */
  getWetShoreLines?(): readonly WetShoreLine[];
  /** World-declared landmarks (auto-registers interactables, teleports & passport stamps). */
  getLandmarks?(): readonly LandmarkDefinition[];
  /** Optional world-specific climate & day-night cycle profile. */
  getClimateProfile?(): WorldClimateProfile;
  /** Optional hook invoked when global time-of-day or weather state updates. */
  onEnvironmentUpdate?(snapshot: WorldEnvironmentSnapshot, dt: number): void;
  /** Optional generic command channel from UI/App into the mounted world (e.g. rafting controls). */
  onWorldCommand?(command: string, payload?: Record<string, unknown>): void;
}

export interface WorldRegistryEntry<TContext = unknown> {
  meta: WorldMeta;
  load?: () => Promise<IWorldModule<TContext>>;
}
