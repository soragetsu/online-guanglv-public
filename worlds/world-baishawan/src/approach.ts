import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { Ground } from './terrain';
import { circuit, layout, routePoint, stops } from './circuit';
import { onPromenade } from './promenade';
import { lane, plan, seaLevel, street } from './survey';
import type { Climate } from './climate';

export function approach(ctx: WorldRuntimeContext, ground: Ground, climate: Climate) {
  let driver: WorldRuntimeContext['vehicle'] | undefined;
  let rescue = lane(10);
  let guidance = '';
  const [sideLimit, back, front] = layout.landLimit;
  const outside = (x: number, z: number) => Math.abs(x) > sideLimit || z > -back || z < -front;
  const safe: Vec3Tuple = [0, ground(0, 3), 3];

  // 仅在玩家主动下车且车辆位于停车袋内时，把角色放到对应的步道入口。
  function disembark(car: WorldRuntimeContext['vehicle']) {
    const [x, , z] = car.getPosition();
    if (Math.hypot(x - plan.stop[0], z + plan.stop[1]) < 3) {
      const [px, py] = plan.drop;
      ctx.teleportPlayerOnFoot([px, ground(px, -py) + 0.04, -py], -0.044);
      ctx.alignCameraTo(-0.044, 0.46);
      return;
    }
    const ring = circuit(x, z);
    const stop = stops.find((point) =>
      Math.abs(point.station - ring.station) < 4 && point.side * ring.side > 4 && ring.distance < 9,
    );
    if (!stop) return;
    const [px, py] = stop.exit;
    const [nextX, nextY] = layout.links[stops.indexOf(stop)][1];
    const yaw = Math.atan2(px - nextX, nextY - py);
    ctx.teleportPlayerOnFoot([px, ground(px, -py) + 0.04, -py], yaw);
    ctx.alignCameraTo(yaw, 0.38);
  }

  function update(onWater: boolean) {
    if (ctx.vehicle.isDriving) {
      if (driver !== ctx.vehicle) {
        driver = ctx.vehicle;
        ctx.emitWorldEvent('bay-hud');
      }
      const [x, y, z] = driver.getPosition();
      // 桥面和腾空时车下可能是海，车身实际落水或越出地图时才救援。
      const submerged = ground(x, z) < seaLevel - 0.12 && y < climate.heightAt(x, z);
      if (submerged || outside(x, z)) {
        driver.teleport([rescue.x, ground(rescue.x, rescue.z) + 0.06, rescue.z], rescue.yaw);
        ctx.alignCameraTo(rescue.yaw);
        return;
      }
      const road = street(x, z);
      const ring = circuit(x, z);
      const stop = stops.find(item => Math.abs(item.station - ring.station) < 24);
      let message = '';
      if (road.distance < 6 && Math.abs(road.station - 23) < 14) {
        message = '前方过街 · 礼让行人 · 限速 10 公里/小时';
      } else if (road.distance < 6 && Math.abs(road.station - 55) < 10) {
        message = '主滩落客 · 沿步道下海';
      } else if (ring.distance < 10 && stop) {
        message = stop.name + ' · 驶入路侧泊位后下车';
      }
      if (guidance !== message) {
        guidance = message;
        ctx.emitWorldEvent('bay-hud', message ? { mode: 'walk', guide: message, prompt: '', status: '' } : undefined);
      }
      if (road.distance < 2 && road.station < 100) {
        rescue = lane(road.station);
      } else if (ring.distance < 2) rescue = routePoint(ring.station);
      return;
    }
    if (driver) {
      if (guidance) ctx.emitWorldEvent('bay-hud');
      guidance = '';
      disembark(driver);
      driver = undefined;
    }
    if (!onWater) {
      const [x, y, z] = ctx.player.getPosition();
      const floor = ground(x, z);
      const depth = climate.heightAt(x, z) - floor;
      const onDock =
        x > -15.84 &&
        x < -3.2 &&
        z < -14.93 &&
        z > -16.31 &&
        Math.abs(y - seaLevel - climate.uniforms.flood.value - 0.473) < 0.052;
      const onLand = depth < -0.1 && Math.abs(x) < sideLimit - 3 && z < -back - 3 && z > 3 - front && Math.abs(y - floor) < 0.24;
      // 此处只处理陆地越界和异常坠落。游泳的软边界由水域控制器负责。
      if (outside(x, z) || y < -3) {
        if (climate.heightAt(safe[0], safe[2]) > safe[1]) {
          safe.splice(0, 3, 0, ground(0, 9) + 0.07, 9);
        }
        ctx.player.teleport(safe, ctx.player.getYaw());
      } else if (onLand || onDock || onPromenade(x, y, z)) {
        // 水上栈道只记录内侧的安全位置，避免把栏外的落点记为回落点。
        safe[0] = x;
        safe[1] = y + 0.07;
        safe[2] = z;
      }
    }
  }
  return {
    update,
    dispose() {
      ctx.emitWorldEvent('bay-hud');
    },
  };
}
