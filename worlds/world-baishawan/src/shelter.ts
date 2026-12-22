import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import pier from './pier.json';
import { platform } from './promenade';

// 引擎的雨幕按世界 XZ 采样，R 为地面厘米偏移，G 为雨遮分米。
// 只在挂载时写入，旋转后的双翘屋盖不能用轴对齐矩形，否则会遮掉相邻栈桥的雨。
export function shelter(ctx: WorldRuntimeContext, ground: Ground) {
  const width = 1024,
    height = 680;
  const bytes = new Uint8Array(width * height * 2);
  function paint(x: number, z: number, top: number) {
    const i = Math.floor((x + 128) * 4),
      j = Math.floor((z + 100) * 4);
    bytes[2 * (j * width + i) + 1] = Math.min(255, Math.ceil(top * 10));
  }
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = (i + 0.5) / 4 - 128,
        z = (j + 0.5) / 4 - 100;
      const floor = z < 1 ? 0.8 : ground(x, z);
      bytes[2 * (j * width + i)] = THREE.MathUtils.clamp(Math.round(100 + floor * 100), 0, 255);
      if (z > 44 && z < 64 && x > -117 && x < -57) paint(x, z, 25.5);
      if (z > 41.6 && z <= 44 && Math.abs(x + 68) < 3.7) paint(x, z, 8.6);
      if (z > 18.5 && z < 53.5 && Math.abs(x - 100) < 23.5) paint(x, z, 17.4);
      if (z > 17 && z <= 18.5 && Math.abs(x - 100) < 6) paint(x, z, 8.8);
      if (z > 20.17 && z < 32.8 && Math.abs(x - 65) < 9.6) paint(x, z, 7.78);
    }
  }
  for (const {
    center: [cx, cy],
    front: [fx, fy],
  } of pier.huts) {
    for (let i = Math.floor(cx * 4) - 35; i <= cx * 4 + 35; i++) {
      for (let j = Math.floor(-cy * 4) - 35; j <= -cy * 4 + 35; j++) {
        const x = (i + 0.5) / 4,
          z = (j + 0.5) / 4;
        const u = Math.abs((x - cx) * fy + (z + cy) * fx);
        const v = Math.abs((x - cx) * fx - (z + cy) * fy);
        if (u < 4.68 && v < 7.04) paint(x, z, platform + 6.34 + 1.5 * (v / 7) ** 4 - 0.74 * u);
      }
    }
  }
  const texture = new THREE.DataTexture(bytes, width, height, THREE.RGFormat);
  texture.needsUpdate = true;
  ctx.scene.userData.rainMap = { texture, bounds: new THREE.Vector4(-128, -100, 256, 170) };
  return () => {
    delete ctx.scene.userData.rainMap;
    texture.dispose();
  };
}
