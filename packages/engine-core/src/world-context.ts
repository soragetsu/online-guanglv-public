import type * as THREE from 'three';
import type {
  WorldMeta,
  WorldPortalConfig,
  WorldRegistryEntry,
} from '@guanglv/shared-protocol';
import type { PhysicsWorld } from './physics';
import type { StyleUnifier } from './style-unifier';
import type { VehicleActor } from './vehicle';

export interface WorldRuntimeContext {
  readonly scene: THREE.Scene;
  readonly physics: PhysicsWorld;
  readonly styleUnifier: StyleUnifier;
  readonly vehicle: VehicleActor;
  /** All registered worlds so each world can auto-generate highway signs / gantries. */
  readonly allWorlds: readonly WorldMeta[];
  /** Register an outbound highway gantry / portal for HUD distance hints & trigger handling. */
  registerPortal(portal: WorldPortalConfig): void;
  /** Programmatically request traveling to another world via the tunnel engine. */
  requestTravel(targetWorldId: string): void;
}

export type GuanglvWorldRegistryEntry = WorldRegistryEntry<WorldRuntimeContext>;
