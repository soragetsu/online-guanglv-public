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
import type { PhysicsWorld } from './physics';
import type { PlayerAvatarActor } from './player-avatar';
import type { EngineSeatSpot } from './seat-system';
import type { StyleUnifier } from './style-unifier';
import type { VehicleActor } from './vehicle';
import type { EmissiveCapableMaterial } from './visual/light-source-manager';

export type { WorldInteractableConfig };

export interface WorldRuntimeContext {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly physics: PhysicsWorld;
  readonly styleUnifier: StyleUnifier;
  readonly assetKit: AssetKit;
  readonly player: PlayerAvatarActor;
  /** Default/active vehicle reference for legacy compatibility. */
  readonly vehicle: VehicleActor;
  /** Returns live world position of whichever actor (on-foot player or driving vehicle) is active. */
  getActiveActorPosition?: () => Vec3Tuple;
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
