import type * as THREE from 'three';
import type {
  ILightSourceManager,
  LandmarkDefinition,
  QualityProfileSpec,
  Vec3Tuple,
  WorldEnvironmentSnapshot,
  WorldInteractableConfig,
  WorldMeta,
  WorldPortalConfig,
  WorldRegistryEntry,
  WorldVehicleSpawnConfig,
} from '@guanglv/shared-protocol';
import type { AssetKit } from './asset-kit';
import type { AudioManager } from './audio-manager';
import type { CameraOrbitState } from './input-manager';
import type { PhysicsWorld } from './physics';
import type { PlayerAvatarActor } from './player-avatar';
import type { EngineSeatSpot } from './seat-system';
import type { StyleUnifier } from './style-unifier';
import type { VehicleActor } from './vehicle';
import type { EmissiveCapableMaterial } from './visual/light-source-manager';
import type { InputState } from '@guanglv/shared-protocol';

export type { WorldInteractableConfig };

export interface WorldActivityOverride {
  active: boolean;
  /** World-space position of the active experience actor (e.g. raft hull) for CSM, audio, lighting & weather. */
  actorPosition?: Vec3Tuple;
  /** Optional heading in degrees (0..360) for HUD telemetry. */
  headingDeg?: number;
  /** Optional speed in km/h for HUD telemetry. */
  speedKmh?: number;
  /** When true, engine skips default player/vehicle camera updates so the world drives camera (Photo Mode still takes priority). */
  takeCamera?: boolean;
  /** When true, engine detaches player from ground physics capsule while active. */
  detachPlayerPhysics?: boolean;
  /** When true, skips default on-foot movement controls while active. */
  suppressDefaultMovement?: boolean;
}

export interface WorldRuntimeContext {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly physics: PhysicsWorld;
  readonly styleUnifier: StyleUnifier;
  readonly assetKit: AssetKit;
  readonly audio: AudioManager;
  readonly player: PlayerAvatarActor;
  /** Default/active vehicle reference for legacy compatibility. */
  readonly vehicle: VehicleActor;
  /** 最近一次下车的位置，供景区接驳取车。 */
  getParkingSpot(): {position: Vec3Tuple; yaw: number} | null;
  setRemoteRaftFactory(factory: (() => THREE.Group) | null): void;
  /** Returns live world position of whichever actor (on-foot player or driving vehicle) is active. */
  getActiveActorPosition?: () => Vec3Tuple;
  /** Returns latest sampled keyboard/touch InputState for custom world activities (e.g. rafting). */
  getInputState: () => InputState;
  /** Returns latest camera orbit state (yaw/pitch) for custom world activities. */
  getCameraState: () => CameraOrbitState;
  /** Aligns shared orbit camera yaw/pitch (useful when entering/exiting a custom activity). */
  alignCameraTo: (yaw: number, pitch?: number) => void;
  /** Activates/updates/clears a custom world activity override (e.g. 3D rafting). */
  setWorldActivity: (override: WorldActivityOverride | null) => void;
  /** Safely teleports the player on foot (exiting any vehicle/seat) to a world point. */
  teleportPlayerOnFoot: (pos: Vec3Tuple, yaw?: number) => void;
  /** Emits a world-specific UI event to the host app (e.g. rafting HUD snapshot, botany card). */
  emitWorldEvent: (eventType: string, payload?: Record<string, unknown>) => void;
  /** All registered worlds so each world can auto-generate highway signs / gantries. */
  readonly allWorlds: readonly WorldMeta[];
  /** Register an outbound highway gantry / portal for HUD distance hints & trigger handling. */
  registerPortal(portal: WorldPortalConfig): void;
  /** Register a generic interactable (landmark, exhibition pillar, shop, activity, NPC). */
  registerInteractable(interactable: WorldInteractableConfig): void;
  /** Register a unified LandmarkDefinition (auto-registers in global LandmarkRegistry & active interactables). */
  registerLandmark(landmark: LandmarkDefinition): void;
  /** Register a world-agnostic interactive seat spot (bench, stool, log). */
  registerSeat(seat: EngineSeatSpot): void;
  /** Register evenly spaced seats along a bench centered at (cx, cz). */
  registerBenchSeats(
    idPrefix: string,
    label: string,
    cx: number,
    cz: number,
    seatTopY: number,
    facingYaw: number,
    benchLength: number,
    seatCount?: number,
    hasBackrest?: boolean
  ): void;
  /** Subscribe to horn events (both vehicle horn & on-foot H key, safely filtered against modals/inputs). */
  onHorn(listener: (actorPos: Vec3Tuple) => void): () => void;
  /** Spawn a drivable, freely enterable/exitable GTA-style vehicle into this world. */
  spawnVehicle(config: WorldVehicleSpawnConfig): Promise<VehicleActor>;
  /** Programmatically request traveling to another world via the tunnel engine. */
  requestTravel(targetWorldId: string): void;
  /** Active unified visual quality & performance budget spec (automatically updated on live tier switches). */
  readonly quality: QualityProfileSpec;
  /** Subscribe to live visual quality tier changes for optional world-specific detail adjustments. */
  onQualityChange(listener: (profile: QualityProfileSpec) => void): () => void;
  /** Returns current canonical 24h time-of-day & weather snapshot. */
  getEnvironmentSnapshot(): WorldEnvironmentSnapshot;
  /** Subscribe to live time-of-day / weather snapshot changes. */
  onEnvironmentChange(listener: (snapshot: WorldEnvironmentSnapshot) => void): () => void;
  /** Unified night/emissive light source registry (streetlamps, windows, lanterns, neon, beacons, headlights). */
  readonly lighting: ILightSourceManager<EmissiveCapableMaterial, THREE.Light>;
}

export type GuanglvWorldRegistryEntry = WorldRegistryEntry<WorldRuntimeContext>;
