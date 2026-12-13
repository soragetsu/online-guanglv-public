import * as THREE from 'three';
import type { RainMap } from '@guanglv/engine-core';
import { roadDefs, walkZ } from './circulation';
import { qilouBlocks } from './qilou-district';

// 每米三个采样点。进城时生成一次，雨丝、水花和铺装共用，不随相机重绘。
export function createCityRainMap(
  blocks: readonly { x: number; z: number; w: number; d: number }[],
  parasols: readonly [number, number, string][]
): RainMap {
  const bounds = new THREE.Vector4(-408, -352, 816, 736);
  const scale = 3;
  const width = bounds.z * scale;
  const height = bounds.w * scale;
  const data = new Uint8Array(width * height * 2);
  for (let i = 0; i < data.length; i += 2) data[i] = 100;

  function paint(x0: number, z0: number, x1: number, z1: number, ground: number | null,
    roof = 0, mask?: (x: number, z: number) => boolean) {
    const left = Math.max(0, Math.round((x0 - bounds.x) * scale));
    const right = Math.min(width, Math.round((x1 - bounds.x) * scale));
    const top = Math.max(0, Math.round((z0 - bounds.y) * scale));
    const bottom = Math.min(height, Math.round((z1 - bounds.y) * scale));
    for (let row = top; row < bottom; row++) {
      for (let col = left; col < right; col++) {
        if (mask && !mask(bounds.x + (col + .5) / scale, bounds.y + (row + .5) / scale)) continue;
        const i = (row * width + col) * 2;
        if (ground !== null) data[i] = 100 + Math.round(ground * 100);
        if (roof) data[i + 1] = Math.round(roof * 10);
      }
    }
  }

  // 先画水面，再覆盖三桥、码头和岸上的铺装。
  paint(-237, -352, -153, 384, -.58);
  for (const r of roadDefs) {
    const dx = (r.orientation === 'ew' ? r.len : r.w) / 2;
    const dz = (r.orientation === 'ew' ? r.w : r.len) / 2;
    paint(r.x - dx, r.z - dz, r.x + dx, r.z + dz, .08);
  }
  paint(-148.75, -126, -134.25, walkZ + 2.5, .16);
  paint(-148.75, 84, -134.25, 238, .16);
  for (const z of [34, 102]) {
    paint(-159.5, z - 2.7, -149.7, z + 2.7, .14);
    paint(-159.8, z - 2.7, -158.6, z + 2.7, .21);
  }
  for (const b of blocks) paint(b.x - b.w/2, b.z - b.d/2, b.x + b.w/2, b.z + b.d/2, .22);
  paint(-66, -134, 66, 54, .16);
  paint(-7, -23, 7, 55, .19);
  paint(-22, 31, -10, 47, .2);
  paint(11, 28, 39, 48, .2);
  for (const z of [walkZ, -36]) {
    paint(-135, z - 2.5, -83, z + 2.5, .13);
    paint(-69, z - 2.5, -66, z + 2.5, .15);
  }
  paint(-66, walkZ - 2.5, 66, walkZ + 2.5, .22);
  paint(66, walkZ - 2.5, 69, walkZ + 2.5, .15);
  paint(83, walkZ - 2.5, 145, walkZ + 2.5, .25);

  for (const b of qilouBlocks) {
    paint(129.6, b.zStart, 142.52, b.zEnd, null, 4.4);
    paint(169.48, b.zStart, 182.4, b.zEnd, null, 4.4);
  }
  // 总部门廊为椭圆扇形，花架只在藤蔓覆盖处挡雨。
  paint(-17.4, -43.2, 17.4, -31.4, null, 7.1, (x, z) => {
    const u = x / 17.4, v = (z + 43.2) / 11.8;
    return u*u + v*v <= 1 && Math.abs(Math.atan2(u, v)) <= Math.PI * .37;
  });
  paint(-106.9, -124, -103.1, 36, .08);
  for (let z = -60; z <= -42; z += 6) paint(-107.4, z - 1.1, -102.6, z + 1.1, null, 3.9);
  paint(-109.35, -90.35, -100.65, -81.65, null, 4.4);
  paint(-107.9, -92.1, -102.1, -79.9, null, 4.4);
  paint(-107.4, -91.7, -102.6, -80.3, .5);
  for (const [x,z] of [[-114,22],[-105,30],[-95,21]]) paint(x-2, z-2, x+2, z+2, null, 2.9);
  for (const [x,z] of parasols) paint(x-1.5,z-1.5,x+1.5,z+1.5,null,3.1,
    (a,b) => Math.hypot(a-x,b-z) <= 1.45);
  paint(-140.1,-26.1,-131.9,-17.9,null,3.6,(x,z) => {
    const a = Math.abs(x+136), b = Math.abs(z+22);
    return a <= 4.1 * Math.sqrt(3)/2 && b + a/Math.sqrt(3) <= 4.1;
  });

  const texture = new THREE.DataTexture(data, width, height, THREE.RGFormat);
  texture.name = 'hub-rain-map';
  texture.needsUpdate = true;
  return { texture, bounds };
}
