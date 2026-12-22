import { buildSpa } from './spa';
import { optics, type Surf } from './surf';
import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Shapes } from './geometry';
import { LAND, hotel, SEA, villas } from './layout';

/** 酒店与水屋公共建筑。体量压缩到核心环线，保留白色阳台、长池和屋顶框景。 */
export function buildResort(ctx: WorldRuntimeContext, lights: Shapes, surf: Surf) {
  buildSpa(ctx);
  const buildings = new Shapes();
  for (const [index, [x, z]] of villas.slice(5).entries()) {
    if (index <= 14) continue;
    const yaw = Math.atan2(x + 210, z - 700);
    buildings.box([x, SEA + 3.4, z], [10, 3.8, 10], 0xf9e6cc, yaw);
    buildings.box([x, SEA + 1.28, z], [13, .44, 14], 0xaa744c, yaw);
    ctx.physics.addStaticBox([x, SEA + 1.27, z], [6.5, .22, 7], yaw);
  }
  const hotelArt = new Shapes();
  const white = 0xf8f0df, trim = 0xd8b88d, glass = 0x315d6a;
  hotelArt.box([hotel.x, LAND + .22, hotel.z], [78, .44, 54], 0xe6d2b1);
  for (let wing = -1; wing <= 1; wing++) {
    const x = hotel.x + wing * 17, z = hotel.z + wing * 12, levels = 3 - Math.abs(wing);
    for (let floor = 0; floor <= levels; floor++) {
      const y = LAND + floor * 3.8;
      hotelArt.box([x, y + 1.75, z], [24 - Math.abs(wing) * 3, 3.5, 14], glass);
      hotelArt.box([x, y + .18, z - 7.5], [26 - Math.abs(wing) * 3, .28, .55], white);
      hotelArt.box([x, y + .18, z + 7.5], [26 - Math.abs(wing) * 3, .28, .55], white);
      for (const side of [-1, 1]) for (let j = -2; j <= 2; j++) {
        const zz = z + j * 3 + side * .4;
        hotelArt.column([x - 12.5, y + 1.1, zz], .12, .12, 1.9, trim, 8);
        if ((j + floor + wing) % 2 === 0) lights.box([x - 12.2, y + 1.12, zz], [.06, 1.35, .7], 0xffd18b);
      }
    }
  }
  hotelArt.box([hotel.x - 29, LAND + 1.35, hotel.z], [4.2, 2.7, 12], white);
  hotelArt.box([hotel.x - 26.8, LAND + 1.4, hotel.z], [.12, 2.4, 9], 0x244b58);
  hotelArt.box([hotel.x, LAND + 15.9, hotel.z], [28, .32, 20], white);
  for (let i = -3; i <= 3; i++) hotelArt.box([hotel.x + i * 3.8, LAND + 18.2, hotel.z], [.22, 4.5, 18], trim);
  ctx.physics.addStaticBox([hotel.x - 29, LAND + 1.25, hotel.z], [2.1, 1.35, 6]);
  ctx.physics.addStaticBox([hotel.x, LAND + 16.2, hotel.z], [14, .2, 10]);
  hotelArt.box([hotel.x - 2, LAND + .18, hotel.z + 20], [42, .36, 3.2], trim);
  hotelArt.box([hotel.x + 14, LAND + 2.8, hotel.z + 5], [5.4, 5.2, 5.4], 0xd5c29f);
  hotelArt.box([hotel.x + 14, LAND + 5.7, hotel.z + 5], [4.7, 1.1, 4.7], 0xe6d8bb);
  for (let i = 0; i < 16; i++) hotelArt.mound([hotel.x - 28 + (i % 8) * 7, LAND + .5, hotel.z - 16 + Math.floor(i / 8) * 9], [1.2, .85, 1.4], i % 2 ? 0x4c8c50 : 0x6aa64e);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(22, 34).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x43d6cf }));
  pool.position.set(hotel.x + 14, LAND + .085, hotel.z + 5);
  pool.name = '白沙湾·酒店长池';
  pool.material.onBeforeCompile = shader => { Object.assign(shader.uniforms, surf); shader.fragmentShader = optics + shader.fragmentShader; };
  ctx.scene.add(pool);
  hotelArt.mount(ctx, '白沙湾·广悦臻酒店紧凑白色阳台与花园', false, false, true);
  return { pool, dispose() { ctx.scene.remove(pool); pool.geometry.dispose(); (pool.material as THREE.Material).dispose(); } };
}
