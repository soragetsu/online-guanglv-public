import { longRoute, shortRoute } from './river-graph';
import { highlands } from './karst';
import { roadAt } from './ridge-road';
import { shoreX } from './river-camp';
import { westAsphalt } from './west-drive';
import * as THREE from 'three';
import { buildRelief } from './landscape';
import { createRaftModel } from './raft-model';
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
  private north: GulongCanyonHandle | null = null;
  private canyon: GulongCanyonHandle | null = null;
  private tongling: TonglingValleyHandle | null = null;
  private rafting: RaftingControllerHandle | null = null;
  private activeCtx: WorldRuntimeContext | null = null;
  private elapsed = 0;
  private updateHills?: (elapsed: number) => void;
  private ferries: THREE.Group[] = [];
  private vehicles: THREE.Object3D[] = [];
  private nearBridge = false;
  private shadowState = new Map<THREE.Mesh, boolean>();

  public async preload(): Promise<void> {
    // 场景几何和着色器由挂载阶段在本地生成。
  }

  public async mount(ctx: WorldRuntimeContext): Promise<void> {
    this.elapsed = 0;
    this.activeCtx = ctx;
    ctx.physics.characterFloorY = -110;
    ctx.physics.vehicleFloorY = -110;

    ctx.styleUnifier.applyAtmosphere(ctx.scene, {
      skyColor: 0xc2ecff,
      fogColor: 0xd9f5ea,
      fogNear: 115,
      fogFar: 460,
      sunPosition: [-95, 140, 80],
      sunIntensity: 1.65,
    });

    // 自驾环路、双峡游客中心与跨谷桥共用道路碰撞。
    this.roads = buildScenicRoadsAndHub(ctx);

    // 林荫峡谷、暗河与飞瀑潭共用连续河道。
    this.canyon = buildGulongCanyonRiver(ctx, shortRoute);
    this.north = buildGulongCanyonRiver(ctx, longRoute);
    this.north.root.name = '古龙山北部探险';
    // 旧服务没有艇字段时，仅接受坐姿且贴近水面的玩家。
    const water = [this.canyon, this.north].flatMap((c) =>
      Array.from({ length: Math.ceil(c.totalLengthM / 3) }, (_, i) =>
        c.sampleAt((i * 3) / c.totalLengthM)
      )
    );
    ctx.scene.userData.onRaftWater = ([x, y, z]: number[]) =>
      water.some((r) => {
        const dx = x - r.point.x,
          dz = z - r.point.z;
        return (
          Math.abs(y - r.point.y) < 0.43 &&
          Math.abs(dx * r.tangent.x + dz * r.tangent.z) < 2.5 &&
          Math.abs(dx * r.right.x + dz * r.right.z) < r.halfWidth - 1
        );
      });

    // 船上视角与漂流操控。
    this.rafting = createRaftingController(ctx, this.canyon, this.north);

    // 通灵徒步与瀑后观察点。
    this.tongling = buildTonglingGrandCanyon(ctx);

    const relief = buildRelief(this.canyon, this.north);
    ctx.scene.add(relief);
    this.updateHills = highlands(relief, ctx);
    ctx.physics.addTerrain(
      new Float32Array(relief.geometry.attributes.position.array),
      new Uint32Array(relief.geometry.index!.array)
    );
    ctx.setRemoteRaftFactory((id = '') => {
      const tint = [0x19c9df, 0xec5267, 0x82ce50, 0xb18aff][
        Array.from(id).reduce((n, c) => n + c.charCodeAt(0), 0) % 4
      ];
      const raft = createRaftModel(true, tint);
      raft.name = '同行玩家皮划艇';
      return raft;
    });
    this.ferries = [0xe83957, 0xfaaa21].map((color) => createRaftModel(true, color));
    for (const boat of this.ferries) {
      boat.name = '回湾观光艇';
      ctx.scene.add(boat);
    }
    const stops: [string, string, Vec3Tuple][] = [
      ['launch', '前往古龙山起漂码头', [-25, 0.2, 63]],
      ['tongling-gate', '前往通灵雨林入口', [-25, 0.2, 74]],
      ['tongling-gate', '接驳至通灵雨林', [104, -14, -159]],
      ['car', '接驳取车 · 返回停车点', [109, -14, -159]],
      ['car', '接驳取车 · 返回停车点', [-119, 0.2, -24]],
      ['car', '接驳取车 · 返回停车点', [41, 0.2, 17]],
      ['launch', '前往古龙山起漂码头', [-117, 0.2, -41]],
    ];
    stops.forEach(([id, label, position], i) =>
      ctx.registerInteractable({
        id: 'gl-stop-' + i,
        kind: 'activity',
        label,
        position,
        radiusM: 3.7,
        payload: { gulongAction: 'shuttle-to-' + id },
      })
    );
    // 游客中心与西岸均可取用本地车辆。
    const fleet = await Promise.all([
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
    this.vehicles = fleet.map((v) => v.root);
  }

  public update(dt: number, ctx: WorldRuntimeContext): void {
    this.elapsed += dt;
    this.updateHills?.(this.elapsed);
    const actorPos = ctx.getActiveActorPosition?.() ?? ctx.player.getPosition();
    const [x, y, z] = actorPos;
    // 人物配饰不重复写入三级阴影图。只让面积最大的蒙皮投影，保留脚底接触影。
    if (this.shadowState.size === 0 && ctx.player.root.visible) {
      const meshes: THREE.Mesh[] = [];
      ctx.player.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.castShadow) meshes.push(obj);
      });
      meshes.sort(
        (a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count
      );
      for (const m of meshes.slice(2)) {
        this.shadowState.set(m, m.castShadow);
        m.castShadow = false;
      }
    }
    const lookout = x > 2 && x < 10 && y > 6 && z < -59 && z > -64;
    if (lookout && !this.nearBridge) ctx.alignCameraTo(0.28, 1.01);
    this.nearBridge = lookout;
    const orbit = ctx.getCameraState();
    const lead = lookout
      ? THREE.MathUtils.smoothstep(orbit.pitch, 0.52, 0.98) *
        Math.max(0, Math.cos(orbit.yaw)) *
        3.35
      : 0;
    ctx.player.cameraLead = THREE.MathUtils.damp(ctx.player.cameraLead, lead, 8, dt);
    // 在两段洞内完成循环，保证观景台上不会看到船突然出现。
    for (const [i, boat] of this.ferries.entries()) {
      if (!this.canyon) break;
      const t = (32 + ((this.elapsed * 4.1 + 36 + i * 47) % 107)) / this.canyon.totalLengthM;
      const r = this.canyon.sampleAt(t);
      boat.visible = Math.hypot(x - 5, z + 56) < 42 && !this.rafting?.isActive();
      boat.position.copy(r.point).addScaledVector(r.right, 0.6 + 4.3 * r.split);
      boat.rotation.y = Math.atan2(-r.tangent.x, -r.tangent.z);
      const paddle = boat.getObjectByName('paddle');
      if (paddle) paddle.rotation.z = 0.58 * Math.sin(this.elapsed * 4);
      boat.userData.syncPaddler(boat.position.distanceToSquared(ctx.camera.position) < 36 * 36);
    }
    for (const v of this.vehicles) {
      const distance = Math.hypot(x - v.position.x, z - v.position.z);
      v.visible = distance < (v.visible ? 42 : 37);
    }
    if ((y < -20 || (x < -136 && y < -4 && ctx.vehicle.isDriving)) && !this.rafting?.isActive()) {
      if (x < -136 && x > -522 && z < 10 && z > -206) {
        this.tongling?.rescue(x, y, z);
      } else if (ctx.vehicle.isDriving) {
        ctx.vehicle.teleport([-116, 0.25, -34], Math.PI / 2);
      } else this.onWorldCommand('shuttle-to-car');
    }
    this.roads?.update(dt, actorPos);
    const north = this.rafting?.isActive() && this.rafting.isLong();
    if (this.north && this.canyon) {
      const current = north ? this.north : this.canyon;
      (north ? this.canyon : this.north).root.visible = false;
      current.update(dt, this.elapsed);
    }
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
    if (command === 'shuttle-to-car') {
      const spot = this.activeCtx?.getParkingSpot();
      this.activeCtx?.teleportPlayerOnFoot(spot?.position ?? [31, 0.3, 72], spot?.yaw ?? 0);
      return;
    }
    if (command === 'shuttle-to-tongling-pool') {
      this.activeCtx?.teleportPlayerOnFoot([-210, -77.8, -155], Math.PI / 2);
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
    this.updateHills = undefined;
    this.rafting?.dispose();
    this.rafting = null;
    if (this.activeCtx) delete this.activeCtx.scene.userData.onRaftWater;
    this.north?.dispose();
    this.north = null;
    this.canyon?.dispose();
    this.canyon = null;
    if (this.activeCtx) {
      this.activeCtx.physics.characterFloorY = 0;
      this.activeCtx.physics.vehicleFloorY = 0;
    }
    this.tongling?.dispose();
    this.tongling = null;
    this.roads?.dispose();
    this.roads = null;
    for (const [mesh, state] of this.shadowState) mesh.castShadow = state;
    this.shadowState.clear();
    this.vehicles = [];
    this.ferries = [];
    if (this.activeCtx) this.activeCtx.player.cameraLead = 0;
    this.activeCtx?.setRemoteRaftFactory(null);
    this.activeCtx = null;
  }

  public getPortals(): WorldPortalConfig[] {
    return this.roads?.portals ?? [];
  }

  public getSpawnPoint(fromWorldId?: string): WorldSpawnPoint {
    if (!fromWorldId && typeof window !== 'undefined') {
      const stop = new URLSearchParams(window.location.search).get('stop');
      if (stop === 'launch') return { position: [19.5, -5.25, 12], yaw: Math.PI / 2 };
      if (stop === 'falls') return { position: [-210, -77.8, -155], yaw: Math.PI / 2 };
      if (stop === 'tongling') return { position: [-116, 0.25, -34], yaw: Math.PI / 2 };
      return { position: [-7, 0.3, 51], yaw: -0.39 };
    }
    return this.meta.spawnPoint;
  }

  public getLandmarks(): readonly LandmarkDefinition[] {
    return GULONGSHAN_LANDMARKS;
  }

  public querySurface(pos: Vec3Tuple, slopeRad = 0): VehicleSurfaceKind {
    const [x, y, z] = pos;
    const route = roadAt(x, z);
    if (route.d <= 6.2 && Math.abs(route.y - y) < 1.6) return 'asphalt';
    if (
      (Math.abs(x - 156) < 13 && Math.abs(z + 151) < 13) ||
      (Math.abs(x - 49) < 8.5 && Math.abs(z + 30) < 8.5)
    )
      return 'asphalt';
    if (Math.abs(x) <= 54 && z >= 26 && z <= 96) return 'granite'; // Hub Plaza
    if (Math.abs(x) <= 10 && z >= 90 && z <= 172) return 'asphalt'; // S60 Entry Avenue
    if (
      (Math.abs(x - shoreX(z)) <= 6.25 && z >= -32 && z <= 66) ||
      (x >= 38 && x <= 52 && z >= -8 && z <= 20)
    )
      return 'asphalt'; // East Scenic Drive
    if (x >= -61 && x <= -47 && z >= 53 && z <= 87) return 'asphalt';
    if (westAsphalt(x, z)) return 'asphalt';
    if (Math.abs(z + 52) <= 6.1 && x >= -28 && x <= 16) return 'asphalt'; // Sky Bridge Axis

    return 'grass';
  }

  public getAcousticZones(): readonly AcousticZoneDef[] {
    return [
      ...(this.canyon?.acousticZones ?? []),
      ...(this.north?.acousticZones.filter((z) => z.id.startsWith('gl-north-')) ?? []),
      {
        id: 'gl-underground-falls',
        kind: 'waterfall',
        shape: 'sphere',
        center: longRoute.curve.getPointAt(1340 / 2443).toArray(),
        radiusM: 23,
        falloffM: 65,
      },
      {
        id: 'gl-north-river',
        kind: 'river',
        shape: 'box',
        center: [70, -10, -650],
        halfExtents: [285, 330],
        falloffM: 38,
        intensity: 0.62,
      },
      ...(this.tongling?.acousticZones ?? []),
      {
        id: 'gl-market',
        kind: 'market',
        shape: 'box',
        center: [0, 1, 41],
        halfExtents: [39, 8],
        falloffM: 15,
        intensity: 0.58,
      },
      {
        id: 'gl-bamboo',
        kind: 'forest',
        shape: 'sphere',
        center: [-111, 2, 7],
        radiusM: 28,
        falloffM: 23,
      },
      {
        id: 'gl-creek',
        kind: 'river',
        shape: 'sphere',
        center: [-120, 0, 5],
        radiusM: 9,
        falloffM: 16,
      },
      {
        id: 'gl-tunnel',
        kind: 'cave',
        shape: 'box',
        center: [321, 10, -146],
        halfExtents: [32, 7],
        falloffM: 8,
      },
      {
        id: 'gl-ridge',
        kind: 'forest',
        shape: 'sphere',
        center: [260, 31, -43],
        radiusM: 48,
        falloffM: 45,
      },
    ];
  }
}

export function createGulongshanWorld(): IWorldModule<WorldRuntimeContext> {
  return new GulongshanWorld();
}

export default createGulongshanWorld;
