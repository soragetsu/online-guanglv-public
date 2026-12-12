import * as T from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';

// 从广场往西，两个四分之一圆连接纵向直路。按行驶距离切分，标线跨弯连续。
const radius = 16;
const arc = (radius * Math.PI) / 2;
// 第二道弯在 x=-88 出弯，沿桥轴再走 24 米接至 x=-64。
const exitLength = 24;
const length = 36 + 2 * arc + 78 + exitLength;
function station(s: number) {
  const a = T.MathUtils.clamp((s - 36) / radius, 0, Math.PI / 2);
  const b = T.MathUtils.clamp((s - 114 - arc) / radius, 0, Math.PI / 2);
  const x =
    -36 - Math.min(s, 36) - radius * (Math.sin(a) + Math.cos(b)) + Math.max(0, s - length + exitLength);
  const z = 42 + radius * (Math.cos(a) - Math.sin(b)) - T.MathUtils.clamp(s - 36 - arc, 0, 78);
  const at = (d: number) => [x - d * Math.sin(a + b), z + d * Math.cos(a + b)];
  return { x, z, at };
}
const rows = Array.from({ length: Math.ceil(length) + 1 }, (_, i) => station(Math.min(i, length)));
export function westAsphalt(x: number, z: number) {
  if (x >= -126 && x <= -102 && z >= -50 && z <= -18) return true;
  if (x >= -91 && x <= -77 && z >= 58 && z <= 132) return true;
  if (x < -112 || x > -52 || z < -59 || z > 65) return false;
  return rows.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 <= 6.28 ** 2);
}

export function westDrive(
  root: T.Group,
  ctx: WorldRuntimeContext,
  road: T.Material,
  white: T.Material,
  gold: T.Material,
  stone: T.Material
) {
  type Row = (typeof rows)[number];
  function ribbon(
    l: number,
    r: number,
    y: number,
    mat: T.Material,
    allow: (p: Row, i: number) => boolean = () => true,
    base = false
  ) {
    const v: number[] = [],
      ids: number[] = [];
    rows.forEach((p, i) => {
      for (const d of [Math.min(l, r), Math.max(l, r)]) {
        const [x, z] = p.at(d);
        v.push(x, y, z);
      }
      const k = i * 2;
      if (i && allow(p, i)) ids.push(k - 2, k, k - 1, k - 1, k, k + 1);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setIndex(ids);
    g.computeVertexNormals();
    root.add(new T.Mesh(g, mat));
    if (base) ctx.physics.addTerrain(new Float32Array(v), new Uint32Array(ids));
  }
  ribbon(-6.25, 6.25, 0.14, road, undefined, true);
  const junction = (p: Row) => p.z > 48 && Math.abs(p.x + 84) < 7;
  const lot = (p: Row) => p.x < -91 && p.z < -18;
  ribbon(-0.11, 0.11, 0.17, gold, (p, i) => i % 8 < 4 && !junction(p) && !lot(p));
  for (const side of [-1, 1]) {
    const open = (p: Row) => side < 0 || (!junction(p) && !lot(p));
    ribbon(side * 5.74, side * 5.91, 0.163, white, open);
    ribbon(side * 6.25, side * 6.94, 0.12, stone, open);
    ribbon(side * 6.95, side * 7.34, 0.04, road, open);
    ribbon(side * 7.35, side * 7.56, 0.08, stone, open);
  }
}
