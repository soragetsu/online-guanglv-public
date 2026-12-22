import type { IWorldModule, WorldPortalConfig } from '@guanglv/shared-protocol';
import { Box3, Mesh, SkinnedMesh, Vector3 } from 'three';
import { createHighwayGantry, GUANGLV_PALETTE, type WorldRuntimeContext } from '@guanglv/engine-core';
import { BAISHAWAN_META } from './meta';
import { barriers } from './barriers';
import { circuit } from './circuit';
import { lane, position, street, streetApron } from './survey';
import { createClimate } from './climate';
import { buildShore } from './shore';
import { buildWater } from './water';
import { finishGround } from './ground-detail';
import { buildGrove } from './grove';
import { buildHeadland } from './headland';
import { approach } from './approach';
import { materials } from './craft';
import { promenade } from './promenade';
import { harbor } from './harbor';
import { shelter } from './shelter';
import { pavilions } from './pavilions';
import { villas } from './villas';
import { watersports } from './watersports';
import { createActivity } from './activity';
import { createTracks } from './tracks';
import { buildCoastalRoad } from './coastal-road';

export type { BayHud } from './activity';

// 只裁掉远处建筑的实时投影，保留建筑本体、水面倒影和近处全部阴影。
// 在挂载车辆前收集固定批次，避免把移动角色或跨世界载具的投影状态带走。
function bayShadows(ctx: WorldRuntimeContext) {
  // 面部五官已被头部轮廓包住，不逐级重复投影。跨世界共用的骨架在离湾时还原。
  const details: SkinnedMesh[] = [];
  ctx.player.root.updateWorldMatrix(true, true);
  ctx.player.root.traverse((part) => {
    if (!(part instanceof SkinnedMesh) || !part.castShadow || !part.name.includes('_Head_')) return;
    const geometry = part.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    if (geometry.boundingSphere!.radius * part.matrixWorld.getMaxScaleOnAxis() < 0.15) details.push(part);
  });
  const buildings: { mesh: Mesh; bounds: Box3 }[] = [];
  ctx.scene.traverse((mesh) => {
    if (!(mesh instanceof Mesh) || !mesh.castShadow || !mesh.visible) return;
    if (mesh.name !== 'gantry-batched-mesh' && !mesh.name.startsWith('湾岸·') && !mesh.name.startsWith('黑礁·')) return;
    const bounds = new Box3().setFromObject(mesh);
    // 船、飞板等小型运动物件不参与静态裁剪。
    if (bounds.getSize(new Vector3()).length() >= 9) buildings.push({ mesh, bounds });
  });
  function update() {
    if (ctx.quality.shadowMode === 'blob-only') return;
    for (const part of details) part.castShadow = false;
    for (const { mesh, bounds } of buildings) {
      mesh.castShadow = bounds.distanceToPoint(ctx.camera.position) < 42;
    }
  }
  function dispose() {
    for (const part of details) part.castShadow = true;
  }
  return { update, dispose };
}

export function createBaishawanWorld(): IWorldModule<WorldRuntimeContext> {
  let shadows: ReturnType<typeof bayShadows> | undefined;
  let runtime: Awaited<ReturnType<typeof landscape>> | undefined;
  return {
    meta: BAISHAWAN_META,
    getSpawnPoint(from) {
      return from || runtime?.isDriving()
        ? BAISHAWAN_META.spawnPoint
        : { position: position(10, 5.3), yaw: lane(10).yaw };
    },
    async mount(ctx) {
      ctx.styleUnifier.applyAtmosphere(ctx.scene, { useSkyDome: false, fogNear: 105, fogFar: 490 });
      runtime = await landscape(ctx);
      const hub = ctx.allWorlds.find((w) => w.isHub);
      if (hub) {
        const portal: WorldPortalConfig = {
          id: 'baishawan-to-hub',
          targetWorldId: hub.id,
          position: position(117.5325),
          yaw: -Math.PI,
          triggerWidth: 11,
          triggerHeight: 7.5,
          triggerDepth: 10,
          transitionType: hub.defaultTransition,
          signTitle: '返程 · 南宁',
          signSubtitle: 'NANNING',
          roadCode: BAISHAWAN_META.roadCode,
          distanceLabel: BAISHAWAN_META.distanceKm + ' km',
          accentColor: hub.themeColor,
        };
        const gantry = createHighwayGantry(portal, ctx.styleUnifier, ctx.physics);
        // 保留引擎的门架、标牌、隧道和触发器。平路贴片与锥形山体由连续坡面取代。
        const replaced = [
          GUANGLV_PALETTE.asphaltDark,
          GUANGLV_PALETTE.laneYellow,
          GUANGLV_PALETTE.karstMid,
          GUANGLV_PALETTE.karstDeep,
        ].map((color) => ctx.styleUnifier.getToonMaterial(color));
        gantry.traverse((node) => {
          if (!(node instanceof Mesh)) return;
          if (replaced.includes(node.material)) node.visible = false;
          if (node.material === ctx.styleUnifier.getToonMaterial(0xdbe4ee)) {
            const points = node.geometry.getAttribute('position');
            for (let i = 0; i < points.count; i++) {
              if (points.getY(i) < 0.1) points.setY(i, -1.45);
            }
            node.geometry.computeBoundingSphere();
          }
        });
        ctx.scene.add(gantry);
        ctx.registerPortal(portal);
      }
      shadows = bayShadows(ctx);
      await Promise.all([
        ctx.vehicle.id !== 'bsw-car' &&
          ctx.spawnVehicle({
            id: 'bsw-car',
            kind: 'convertible',
            name: '滨海敞篷车',
            position: position(10, 3.25),
            yaw: lane(10).yaw,
          }),
        ctx.vehicle.id !== 'bsw-scooter' &&
          ctx.spawnVehicle({
            id: 'bsw-scooter',
            kind: 'escooter',
            name: '海岸电驴',
            position: position(65, -3.86),
            yaw: lane(65).yaw,
          }),
      ]);
    },
    onWorldCommand(command, payload) {
      runtime?.command(command, payload);
    },
    getAcousticZones() {
      return [
        { id: 'pool', kind: 'cave', shape: 'box', center: [100, 5, 38], halfExtents: [17, 13], falloffM: 5 },
        { id: 'reef', kind: 'river', shape: 'sphere', center: [59, 3, -63], radiusM: 18, intensity: .26, falloffM: 25 },
      ];
    },
    querySurface([x, , z]) {
      const ring = circuit(x, z);
      const apron = ring.apron * ring.side > 0 ? Math.abs(ring.apron) : 0;
      const route = street(x, z);
      if (route.distance < 4.3 + streetApron(route) || ring.distance < 4.3 + apron) return 'asphalt';
      return z < 16 ? 'gravel' : 'grass';
    },
    update(dt) {
      runtime?.update(dt);
      shadows?.update();
    },
    unmount() {
      runtime?.dispose();
      runtime = undefined;
      shadows?.dispose();
      shadows = undefined;
    },
  };
}

async function landscape(ctx: WorldRuntimeContext) {
  const climate = createClimate(ctx);
  const ground = buildShore(ctx, climate);
  finishGround(ctx, ground, climate);
  buildGrove(ctx, ground);
  buildHeadland(ctx, ground, climate);
  const freeWater = buildWater(ctx, ground, climate);
  const looks = materials(climate);
  const coastalRoad = buildCoastalRoad(ctx, ground, looks);
  barriers(ctx, ground, looks);
  promenade(ctx, looks);
  pavilions(ctx, looks);
  const updateHarbor = harbor(ctx, looks, climate);
  const removeShelter = shelter(ctx, ground);
  const updateVillas = villas(ctx, looks);
  const tracks = createTracks(ctx, climate.heightAt, ground);
  const route = approach(ctx, ground, climate);
  const leisure = await createActivity(ctx, ground, climate, looks);
  const sea = watersports(ctx, ground, climate, looks);
  return {
    command(name: string, data?: Record<string, unknown>) {
      sea.command(name, data);
      leisure.control(name, data);
    },
    isDriving: () => ctx.vehicle.isDriving,
    update(dt: number) {
      climate.update(dt);
      coastalRoad.update();
      updateVillas();
      updateHarbor();
      route.update(sea.active() || leisure.active());
      if (!leisure.active()) sea.update(dt);
      leisure.update(dt, sea.current());
      tracks.update(dt);
    },
    dispose() {
      leisure.dispose();
      sea.dispose();
      route.dispose();
      freeWater();
      looks.atlas.dispose();
      removeShelter();
      coastalRoad.dispose();
    },
  };
}
