import type * as THREE from 'three';
import type {
  Vec3Tuple,
  WorldMeta,
  WorldPortalConfig,
  WorldRegistryEntry,
  WorldVehicleSpawnConfig,
} from '@guanglv/shared-protocol';
import type { AssetKit } from './asset-kit';
import type { PhysicsWorld } from './physics';
import type { PlayerAvatarActor } from './player-avatar';
import type { StyleUnifier } from './style-unifier';
import type { VehicleActor } from './vehicle';

export interface WorldInteractableConfig {
  id: string;
  kind: 'exhibition-pillar' | 'landmark';
  label: string;
  sublabel?: string;
  position: Vec3Tuple;
  radiusM: number;
}

export interface WorldRuntimeContext {
  readonly scene: THREE.Scene;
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
  /** Register an externalized landmark interactable (e.g. Guanglv Digital Exhibition Pillar). */
  registerInteractable(interactable: WorldInteractableConfig): void;
  /** Spawn a drivable, freely enterable/exitable GTA-style vehicle into this world. */
  spawnVehicle(config: WorldVehicleSpawnConfig): Promise<VehicleActor>;
  /** Programmatically request traveling to another world via the tunnel engine. */
  requestTravel(targetWorldId: string): void;
}

export type GuanglvWorldRegistryEntry = WorldRegistryEntry<WorldRuntimeContext>;
