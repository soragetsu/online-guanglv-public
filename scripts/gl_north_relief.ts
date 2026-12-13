// 对照优化前后的完整地形数据，避免首入加速改变山形或河岸。
import { createHash } from 'node:crypto';
import { buildRelief } from '../worlds/world-gulongshan/src/landscape';
import { createRiverSampler } from '../worlds/world-gulongshan/src/canyon-spline';
import { longRoute, shortRoute } from '../worlds/world-gulongshan/src/river-graph';

const short = { sampleAt: createRiverSampler(shortRoute) };
const north = { sampleAt: createRiverSampler(longRoute) };
for (let i = 0; i < 3; i++) {
  const start = performance.now();
  const mesh = buildRelief(short, north);
  const ms = performance.now() - start;
  const hash = createHash('sha256');
  for (const a of [...Object.values(mesh.geometry.attributes), mesh.geometry.index!]) {
    hash.update(new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength));
  }
  console.log(JSON.stringify({ ms, hash: hash.digest('hex') }));
  mesh.geometry.dispose();
  mesh.material.dispose();
}
