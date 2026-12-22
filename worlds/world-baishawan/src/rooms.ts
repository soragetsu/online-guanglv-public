import { MathUtils } from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Batch, Finish, ivory, type materials, type Point } from './craft';
import { platform } from './promenade';
import { shoal } from './reef-window';
import type { Ground } from './terrain';
import type { Climate } from './climate';
import pier from './pier.json';

const features = ['俯看鱼群', '开窗听雨', '双席取景', '矮榻赏霞', '天窗观星', '沿梯下水'];
const wind = pier.huts[5];
export const ladderYaw = -Math.atan2(wind.front[0], wind.front[1]);
export const landing = (distance: number): Point => [
  wind.center[0] + wind.front[0] * distance,
  platform,
  -wind.center[1] - wind.front[1] * distance,
];

export function rooms(
  ctx: WorldRuntimeContext,
  ground: Ground,
  climate: Climate,
  looks: ReturnType<typeof materials>,
) {
  const { player, camera } = ctx;
  const houses = pier.huts.map((hut, index) => {
    const yaw = -Math.atan2(hut.front[0], hut.front[1]);
    const [x, y] = hut.center;
    const local = new Batch(ctx, [x, platform, -y], yaw);
    const curtains = new Batch(ctx);
    curtains.surface(
      96,
      12,
      (u, v) => [(u - 0.5) * 4.86, 0.05 + v * 2.92, 0.086 * Math.sin(u * 121 + v * 0.51)],
      index === 2 ? 0xffe2ce : ivory,
      Finish.Gauze,
    );
    const cloth = curtains.mount(hut.name + '窗帘', looks.clear, false, false);
    cloth.rotation.y = yaw;
    const shade = new Batch(ctx);
    if (index === 4) {
      shade.surface(
        36,
        2,
        (u, v) => [-0.48 - u * 2.26, 5.53 - 1.88 * u + 0.038 * Math.sin(120 * u), 3.18 * (v - 0.5)],
        0x222c44,
        Finish.Linen,
      );
    }
    if (index === 1) {
      shade.panel([3.76, 1.59, 0], [0.042, 3.09, 2.12], 0x619999, Finish.Glass);
      shade.panel([3.74, 1.59, -1.04], [0.065, 3.09, 0.072], 0x7d5238, Finish.Wood);
    }
    const screen =
      index === 1 || index === 4
        ? shade.mount(hut.name + '活动窗', index === 1 ? looks.clear : looks.solid, false, false)
        : undefined;
    if (screen) screen.rotation.y = yaw;
    const [fx, , fz] = local.world([0, 0, -3.34]);
    const fish = index === 0 ? shoal(ctx, climate.heightAt, ground, { x: fx, z: fz - 1.4 }) : undefined;
    return {
      index,
      hut,
      yaw,
      local,
      cloth,
      fish,
      screen,
      slide: 0,
      checked: false,
      closed: false,
      draw: 0,
      open: false,
    };
  });
  let room = houses[0];
  let action = '',
    elapsed = 0,
    seat = 1;

  const { root } = player;
  function tick(dt: number) {
    const { x, y, z } = root.position;
    const distance = (h: typeof room) => Math.hypot(x - h.local.origin[0], z - h.local.origin[2]);
    for (const h of houses) {
      h.fish?.(dt, distance(h) < 9, action === features[0]);
      if (h.screen) {
        h.slide = MathUtils.damp(h.slide, h.open ? 1 : 0, 5, dt);
        h.screen.visible = distance(h) < 29;
        if (h.index === 1) h.screen.position.set(...h.local.world([0, 0, -3.34 + h.slide * 2.1]));
        else {
          h.screen.position.set(...h.local.world([0, 0, -1.56 * h.slide]));
          h.screen.scale.z = 1 - 0.98 * h.slide;
        }
      }
      h.draw = MathUtils.damp(h.draw, h.closed ? 1 : 0, 6, dt);
      h.cloth.visible = h.draw > 0.01 && distance(h) < 24;
      if (h.cloth.visible) {
        h.cloth.position.set(...h.local.world([2.4 * (1 - h.draw), 0, -4.22]));
        h.cloth.scale.x = h.draw;
      }
    }
    if (action || Math.abs(y - platform) > 0.5 || x > 0) return;
    const near = houses.find((h) => distance(h) < 8.9);
    if (!near) return;
    room = near;
    const { local, yaw, hut, checked, index } = room;
    const dx = x - local.origin[0],
      dz = z - local.origin[2];
    const side = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const depth = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    if (Math.abs(side) > 4.45 || depth < -7.1) return;
    if (!checked) return '入住 · ' + hut.name + '屋';
    if (depth > 4.25) return '退房 · ' + hut.name + '屋';
    seat = side < 0 ? -1 : 1;
    if (depth < -4.45) return index === 5 && Math.abs(side) < 1 ? features[5] : '坐看海景';
    if (depth < -2.25 && index !== 5) return index === 1 && room.open ? '关窗' : features[index];
    if (depth < -1.1 || side * (index === 3 ? 1 : -1) < -0.6) return room.closed ? '拉开窗帘' : '合上窗帘';
    return '躺下听海';
  }
  function reset() {
    for (const h of houses) h.checked = h.closed = h.open = false;
  }
  function begin(prompt: string) {
    if (prompt.startsWith('入住')) room.checked = true;
    else if (prompt.startsWith('退房')) room.checked = room.closed = room.open = false;
    else if (prompt.endsWith('窗帘')) room.closed = !room.closed;
    else if (prompt === '关窗') room.open = false;
    else {
      action = prompt;
      elapsed = 0;
      room.closed = false;
      if (action === features[1] || action === features[4]) room.open = true;
    }
    return action;
  }
  function seated() {
    return action === '坐看海景' || action === features[2] || action === features[3];
  }
  function pose(dt: number) {
    const { yaw, local, index } = room;
    const at = (x: number, h: number, z: number) => local.world([x, h, z]);
    const look = (eye: Point, target: Point) => {
      camera.position.set(...eye);
      camera.lookAt(...target);
    };
    elapsed += dt;
    root.rotation.set(0, yaw + Math.PI, 0);
    if (seated()) {
      player.updateSeated(dt);
      const deck = action === '坐看海景';
      // 坐在软垫外沿，膝弯朝向空地。
      const x = deck ? seat * 1.83 : index === 3 ? -2.405 : 2.45 + seat * 0.76;
      const z = deck ? -5.96 : index === 3 ? -1.95 : -0.65;
      root.position.set(...at(x, deck ? 0.028 : index === 3 ? 0.25 : 0.09, z));
      root.rotation.y = yaw + (deck ? seat * 1.35 : index === 3 ? -1.46 : 0);
      if (!deck && index === 3) {
        look(at(-0.4, 1.69, -0.68), at(-3.33, 0.9, -2.22));
      } else if (!deck) {
        look(at(0.14, 1.56, 1.45), at(2.43, 0.76, -1.23));
      } else look(at(0, 1.48, -5.02), at(x, 0.81, -6.09));
    } else if (action === '躺下听海') {
      player.syncVisual(dt, 1);
      const bed = index === 3 ? 2.19 : -2.19;
      root.rotation.set(Math.PI / 2 - 0.12, yaw, 0, 'YXZ');
      root.position.set(...at(bed, 1.115, -0.87));
      // 星海屋有四柱床，视线沿床幔内侧穿过，避开枕边帘布。
      look(at(0, 2.24, index === 4 ? -0.14 : 1.34), at(bed, 1.06, 0));
    } else if (action === features[0]) {
      root.position.set(...at(0, 0, -1.91));
      look(at(0.12, 1.65, -3.01), at(0, -2, -3.45));
    } else if (action === features[1]) {
      look(at(1.29, 1.56, -1.12), at(3.59, 1.48, -5.74));
    } else if (action === features[4]) {
      look(at(-1.64, 1.47, 0.32), at(-1.64, 6, -0.43));
    } else if (action === features[5]) {
      const fall = MathUtils.smoothstep(elapsed, 0.35, 2.25);
      root.rotation.y = yaw;
      root.position.set(...at(0, -3.79 * fall, -6.25 - 1.48 * MathUtils.smoothstep(elapsed, 0, 0.68)));
      look(at(2.12, 1.73 - fall * 3, -9.89), at(0, 0.8 - 3.3 * fall, -7.26));
      if (elapsed > 2.25) return true;
    }
    return false;
  }
  function leave() {
    if (action === features[4]) room.open = false;
    if (action) player.setSeatedOnBench(false);
    action = '';
  }
  function acoustics() {
    const { x, y, z } = root.position;
    const [cx, , cz] = room.local.origin;
    const d = Math.hypot(cx - x, cz - z);
    const longitudinal = (x - cx) * Math.sin(room.yaw) + (z - cz) * Math.cos(room.yaw);
    const indoor = Math.abs(y - platform) < 1.6 && d < 6 && longitudinal > -4.4;
    return { indoor, open: room.open, wind: room.index === 5 && d < 9 && longitudinal < -2 };
  }
  // 房号独立于操作提示，六间房的同名座位互不占用。
  return { tick, begin, pose, leave, reset, acoustics, seated, roomId: () => 'hut-' + room.index };
}
