import type {
  AcousticZoneDef,
  IWorldModule,
  LandmarkDefinition,
  Vec3Tuple,
  VehicleSurfaceKind,
  WorldPortalConfig,
  WorldSpawnPoint,
} from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { buildGulongCanyonRiver, type GulongCanyonHandle } from './canyon-spline';
import { GULONGSHAN_LANDMARKS, GULONGSHAN_WORLD_META } from './meta';
import {
  createRaftingController,
  type RaftingControllerHandle,
  type RaftingMode,
} from './rafting-controller';
import { buildScenicRoadsAndHub, type ScenicRoadsHandle } from './scenic-roads';
import { buildTonglingGrandCanyon, type TonglingValleyHandle } from './tongling-valley';

export { GULONGSHAN_LANDMARKS, GULONGSHAN_WORLD_META, TONGLING_BOTANY_GUIDES } from './meta';
export type { BotanyGuideInfo } from './meta';
export type { RaftingHudSnapshot, RaftingMode } from './rafting-controller';

class GulongshanWorld implements IWorldModule<WorldRuntimeContext> {
  public readonly meta = GULONGSHAN_WORLD_META;

  private roads: ScenicRoadsHandle | null = null;
  private canyon: GulongCanyonHandle | null = null;
  private tongling: TonglingValleyHandle | null = null;
  private rafting: RaftingControllerHandle | null = null;
  private activeCtx: WorldRuntimeContext | null = null;
  private elapsed = 0;

  public async preload(): Promise<void> {
    // All geometry, PBR surfaces & shaders are procedurally constructed on mount
  }

  public async mount(ctx: WorldRuntimeContext): Promise<void> {
    this.elapsed = 0;
    this.activeCtx = ctx;

    ctx.styleUnifier.applyAtmosphere(ctx.scene, {
      skyColor: 0xc2ecff,
      fogColor: 0xd9f5ea,
      fogNear: 115,
      fogFar: 460,
      sunPosition: [-95, 140, 80],
      sunIntensity: 1.65,
    });

    // 1. Drivable Scenic Ring Road, S60 Tunnel, Hub Plaza, Sky Bridge, Overlooks & NPCs
    this.roads = buildScenicRoadsAndHub(ctx);

    // 2. Five-Act Gulongshan Karst River, Welcome Cave, Rapids, Starlight Cave & 128m Rainbow Waterfall
    this.canyon = buildGulongCanyonRiver(ctx);

    // 3. Rafting Controller (moored inflatable rafts + interactive fun/relaxed 3D rafting!)
    this.rafting = createRaftingController(ctx, this.canyon);

    // 4. Complementary Walking Zone: Tongling Grand Canyon (Red Gate, Jurassic Ferns, Water Curtain Cave, 188.6m Waterfall)
    this.tongling = buildTonglingGrandCanyon(ctx);

    // 5. Park local scenic vehicles so players can freely drive the 3-minute Twin-Canyon loop!
    await Promise.all([
      ctx.spawnVehicle({
        id: 'gl-shuttle-bus-1',
        kind: 'bus',
        name: '广旅双峡接驳中巴（古龙山↔通灵）',
        position: [26, 0.2, 72],
        yaw: 0,
      }),
      ctx.spawnVehicle({
        id: 'gl-canyon-suv-1',
        kind: 'suv',
        name: '靖西喀斯特观光 SUV',
        position: [34, 0.2, 72],
        yaw: -0.15,
      }),
      ctx.spawnVehicle({
        id: 'gl-escooter-1',
        kind: 'escooter',
        name: '景区共享小电驴',
        position: [40, 0.2, 72],
        yaw: -0.25,
      }),
      ctx.spawnVehicle({
        id: 'gl-tongling-escooter',
        kind: 'escooter',
        name: '通灵峡谷观光电驴',
        position: [-114, 0.2, -26],
        yaw: Math.PI * 0.5,
      }),
    ]);
  }

  public update(dt: number, ctx: WorldRuntimeContext): void {
    this.elapsed += dt;
    const actorPos = ctx.getActiveActorPosition?.() ?? ctx.player.getPosition();
    this.roads?.update(dt, actorPos);
    this.canyon?.update(dt, this.elapsed);
    this.rafting?.update(dt);
    this.tongling?.update(dt, this.elapsed);
  }

  public onWorldCommand(command: string, payload?: Record<string, unknown>): void {
    if (command === 'rafting-start') {
      const mode = (payload?.mode as RaftingMode | undefined) ?? 'fun';
      this.rafting?.start(mode);
      return;
    }
    if (command === 'rafting-set-mode') {
      const mode = (payload?.mode as RaftingMode | undefined) ?? 'fun';
      this.rafting?.setMode(mode);
      return;
    }
    if (command === 'rafting-jump-progress') {
      const t = typeof payload?.t === 'number' ? payload.t : 0.72;
      this.rafting?.jumpProgress(t);
      return;
    }
    if (command === 'rafting-restart') {
      this.rafting?.restart();
      return;
    }
    if (command === 'rafting-exit') {
      const landing = (payload?.landing as 'launch' | 'finish' | undefined) ?? 'launch';
      this.rafting?.stop(landing);
      return;
    }
    if (command === 'shuttle-to-launch') {
      this.rafting?.stop('launch');
      this.activeCtx?.teleportPlayerOnFoot([22, -5.0, 12], Math.PI * 0.5);
      return;
    }
    if (command === 'shuttle-to-tongling-gate') {
      this.activeCtx?.teleportPlayerOnFoot([-116, 0.25, -34], Math.PI * 0.5);
    }
  }

  public unmount(): void {
    this.rafting?.dispose();
    this.rafting = null;
    this.canyon?.dispose();
    this.canyon = null;
    this.tongling?.dispose();
    this.tongling = null;
    this.roads?.dispose();
    this.roads = null;
    this.activeCtx = null;
  }

  public getPortals(): WorldPortalConfig[] {
    return this.roads?.portals ?? [];
  }

  public getSpawnPoint(): WorldSpawnPoint {
    return this.meta.spawnPoint;
  }

  public getLandmarks(): readonly LandmarkDefinition[] {
    return GULONGSHAN_LANDMARKS;
  }

  public querySurface(pos: Vec3Tuple, slopeRad = 0): VehicleSurfaceKind {
    const [x, y, z] = pos;
    if (y > 1.2 || Math.abs(slopeRad) > 0.08) return 'asphalt'; // Sky Bridge & smooth ramps
    if (Math.abs(x) <= 54 && z >= 26 && z <= 96) return 'granite'; // Hub Plaza
    if (Math.abs(x) <= 10 && z >= 90 && z <= 172) return 'asphalt'; // S60 Entry Avenue
    if (Math.abs(x - 56) <= 10 && z >= -58 && z <= 64) return 'asphalt'; // East Scenic Drive
    if (Math.abs(x + 104) <= 12 && z >= -58 && z <= 64) return 'asphalt'; // West Scenic Drive
    if (Math.abs(z - 58) <= 9 && x >= -114 && x <= -48) return 'asphalt'; // South-West Connector
    if (Math.abs(z + 52) <= 9 && x >= -112 && x <= 62) return 'asphalt'; // Sky Bridge Axis
    if (Math.abs(z - 8) <= 9 && x >= 44 && x <= 164) return 'asphalt'; // Overlook East Spur
    if (Math.abs(x - 156) <= 12 && z >= -166 && z <= 14) return 'asphalt'; // Overlook North Spur
    if (Math.abs(x + 84) <= 10 && z >= 54 && z <= 136) return 'asphalt'; // Return Highway Spur
    return 'grass';
  }

  public getAcousticZones(): readonly AcousticZoneDef[] {
    return [...(this.canyon?.acousticZones ?? []), ...(this.tongling?.acousticZones ?? [])];
  }
}

export function createGulongshanWorld(): IWorldModule<WorldRuntimeContext> {
  return new GulongshanWorld();
}

export default createGulongshanWorld;
