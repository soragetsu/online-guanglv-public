import * as T from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';

type Pair = [number, number];
const { sin, cos, PI, hypot, min, max, abs } = Math;
// 两岸引桥均以水平弧长计算竖曲线，端点斜率为零。
function grade(t: number) {
  const f = 0.16,
    x = T.MathUtils.clamp(t, 0, 1);
  return (
    (x < f ? (x * x) / (2 * f) : x > 1 - f ? 1 - f - (1 - x) ** 2 / (2 * f) : x - f / 2) / (1 - f)
  );
}
function route(id: string, points: Pair[], height: (s: number, length: number) => number) {
  const spline = new T.CatmullRomCurve3(points.map(([x, z]) => new T.Vector3(x, 0, z)));
  spline.arcLengthDivisions = 2000;
  const length = spline.getLength(),
    n = Math.ceil(length / 1.4);
  const rows = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n,
      s = t * length,
      p = spline.getPointAt(t),
      v = spline.getTangentAt(t);
    const y = height(s, length);
    return {
      x: p.x,
      z: p.z,
      y,
      s,
      at: (d: number, h = 0): [number, number, number] => [p.x - v.z * d, y + h, p.z + v.x * d],
    };
  });
  return { id, rows, length };
}
const level = () => 0.14;
export const roads = [
  route(
    '西引桥',
    [
      [-84, 58],
      [-84, 31],
      [-81, 2],
      [-82, -24],
      [-76, -42],
      [-59, -52],
      [-42, -52],
      [-28, -52],
    ],
    (s, l) => 0.14 + 6.36 * grade((s - 10) / (l - 10))
  ),
  route(
    '东引桥',
    [
      [16, -52],
      [44, -52],
      [81, -48],
      [116, -52],
      [136, -52],
      [147, -55],
      [154, -63],
      [156, -78],
    ],
    (s) => 6.5 - 6.36 * grade(s / 111)
  ),
  route(
    '河湾',
    [
      [56, 8],
      [78, 8],
      [112, 6],
      [139, -8],
      [156, -29],
      [156, -52],
      [156, -84],
      [151, -117],
      [156, -151],
    ],
    level
  ),
  route(
    '东岭',
    [
      [156, -151],
      [181, -154],
      [214, -171],
      [247, -167],
      [278, -146],
      [318, -146],
      [368, -146],
      [406, -135],
      [425, -104],
      [413, -74],
      [370, -63],
      [325, -76],
      [287, -78],
      [254, -59],
      [251, -31],
      [275, -10],
      [330, 0],
      [365, 24],
      [361, 58],
      [334, 78],
      [292, 74],
      [252, 49],
      [219, 41],
      [189, 60],
      [166, 96],
      [133, 111],
      [97, 103],
      [80, 76],
      [56, 58],
    ],
    (s, l) =>
      0.14 +
      32 * (s < l * 0.5 ? grade((s - 24) / (l * 0.5 - 51)) : grade((l - s - 18) / (l * 0.5 - 33)))
  ),
  route(
    '东桥回镇弯',
    [
      [129, -52],
      [136, -51.7],
      [146, -48],
      [153, -40],
      [156, -29],
    ],
    level
  ),
];
type Row = (typeof roads)[number]['rows'][number];
const cells = new Map<number, Row[]>();
const key = (x: number, z: number) => Math.floor(x / 16) * 1000 + Math.floor(z / 16);
for (const { rows } of roads)
  for (const p of rows) {
    const k = key(p.x, p.z);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k)!.push(p);
  }
export function roadAt(x: number, z: number) {
  let d = 1e6,
    y = 0;
  const k = key(x, z);
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const list = cells.get(k + i * 1000 + j);
      if (list)
        for (const p of list) {
          const dist = (x - p.x) ** 2 + (z - p.z) ** 2;
          if (dist < d) {
            d = dist;
            y = p.y;
          }
        }
    }
  return { d: Math.sqrt(d), y };
}
export function buildRoads(root: T.Group, ctx: WorldRuntimeContext) {
  const mat = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.92 });
  const asphalt = mat(0x515861),
    edge = mat(0xd4cead),
    gold = mat(0xf9be51),
    stone = mat(0x807f70),
    steel = mat(0x405c58),
    white = mat(0xf0e9cb);
  const group = new T.Group();
  group.name = '双峡山路';
  root.add(group);
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('roadAudit'))
    group.userData.routes = roads;
  for (const { id, rows, length } of roads) {
    const ridge = id === '东岭',
      bridge = id.endsWith('引桥');
    const open = (p: Row) =>
      id === '西引桥'
        ? p.s < 10
        : id === '东引桥'
          ? p.s > length - 41
          : ridge
            ? p.s < 23 || p.s > length - 13 || hypot(p.x - 251, p.z + 43) < 13
            : id === '东桥回镇弯'
              ? true
              : p.s < 12 || abs(p.z + 55) < 32 || p.z < -126;
    const tunnel = (p: Row) => ridge && p.x > 284 && p.x < 359 && p.z < -120;
    function strip(
      a: number,
      b: number,
      h: number,
      h2: number,
      m: T.Material,
      show = (p: Row) => true,
      solid = false
    ) {
      const pts: number[] = [],
        ids: number[] = [];
      rows.forEach((p, i) => {
        pts.push(...p.at(a, h), ...p.at(b, h2));
        const k = 2 * i;
        if (i && show(p)) ids.push(k - 2, k - 1, k, k, k - 1, k + 1);
      });
      if (!ids.length) return;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.setIndex(ids);
      g.computeVertexNormals();
      const mesh = new T.Mesh(g, m);
      if (solid)
        mesh.position.y =
          id === '西引桥'
            ? 0.011
            : id === '东引桥'
              ? 0.008
              : ridge
                ? 0.004
                : id === '东桥回镇弯'
                  ? 0.014
                  : 0.002;
      group.add(mesh);
      if (solid) ctx.physics.addTerrain(new Float32Array(pts), new Uint32Array(ids));
    }
    const w = bridge ? 6.1 : 5.35;
    strip(-w, w, 0, 0, asphalt, undefined, true);
    strip(-0.09, 0.09, 0.022, 0.022, gold, (p) => !open(p) && p.s % 7 < 3.7);
    for (const side of [-1, 1]) {
      const d = side * w;
      strip(d * 0.76, d * 0.76 + side * 0.13, 0.02, 0.02, white, (p) => !open(p));
      strip(d * 0.92, d, 0.01, 0.01, stone, (p) => !open(p));
      strip(d, d + side * 0.38, -0.03, -0.13, steel, (p) => !open(p));
      strip(d + side * 0.38, d + side * 0.7, -0.13, 0.01, stone, (p) => !open(p));
      strip(d, d, -0.01, -2.1, stone);
      const rail = (p: Row) => !open(p) && !tunnel(p) && (bridge || ridge || p.z < -66);
      strip(d * 0.95, d * 0.95, 0.45, 0.63, steel, rail);
      strip(d * 0.95, d * 0.95, 0.88, 0.98, edge, rail);
      for (let i = 0; i < rows.length - 1; i += 2) {
        const p = rows[i],
          q = rows[min(i + 2, rows.length - 1)];
        if (!rail(p) && !tunnel(p)) continue;
        const [x, y, z] = p.at(d * 0.95),
          [u, v, r] = q.at(d * 0.95);
        const a = Math.atan2(u - x, r - z),
          l = hypot(u - x, r - z);
        ctx.physics.addStaticBox(
          [(x + u) / 2, (y + v) / 2 + 0.49, (z + r) / 2],
          [0.11, 0.59, l / 2 + 0.075],
          a
        );
        const post = new T.Mesh(new T.BoxGeometry(0.14, 1, 0.16), steel);
        post.position.set(x, y + 0.5, z);
        group.add(post);
        if (i % 6 === 0) {
          const cap = new T.Mesh(new T.BoxGeometry(0.21, 0.12, 0.19), gold);
          cap.position.set(x, y + 1, z);
          group.add(cap);
        }
      }
    }
    if (bridge) {
      strip(-w, w, -0.68, -0.68, stone);
      for (const p of rows)
        if (p.y > 1.2 && p.s % 13 < 1.38 && p.x > -68 && p.x < 135) {
          const column = new T.Mesh(new T.CylinderGeometry(1.3, 0.95, p.y + 3, 10), stone);
          column.position.set(p.x, (p.y - 3) / 2 - 0.35, p.z);
          group.add(column);
          ctx.physics.addStaticCylinder([p.x, (p.y - 3) / 2 - 0.35, p.z], (p.y + 3) / 2, 1.25);
        }
    }
    if (ridge) {
      // 拱券与径向券石明确隧道入口，轴向沿路段切线。
      const inner = rows.filter(tunnel);
      for (const p of [inner[0], inner[inner.length - 1]]) {
        const a = p.at(1),
          yaw = Math.atan2(a[2] - p.z, p.x - a[0]);
        for (let k = 0; k < 22; k++) {
          const angle = ((k + 0.5) * PI) / 22;
          const arch = new T.Mesh(new T.BoxGeometry(0.92, 0.69, 1.89), k % 2 ? stone : edge);
          arch.position.set(...p.at(5.88 * cos(angle), 2.1 + 5.88 * sin(angle)));
          arch.rotation.order = 'YXZ';
          arch.rotation.y = yaw;
          arch.rotation.z = PI / 2 - angle;
          group.add(arch);
        }
        for (const side of [-1, 1]) {
          const base = new T.Mesh(new T.BoxGeometry(0.89, 2.4, 2), stone);
          base.position.set(...p.at(5.94 * side, 1.1));
          base.rotation.y = yaw;
          group.add(base);
        }
      }
      for (let i = 0; i < 18; i++) {
        const a = (i * PI) / 18,
          b = a + PI / 18;
        strip(
          cos(a) * 5.6,
          cos(b) * 5.6,
          2.1 + sin(a) * 5.6,
          2.1 + sin(b) * 5.6,
          i < 2 || i > 15 ? steel : stone,
          tunnel
        );
      }
      for (const side of [-1, 1]) {
        strip(5.6 * side, 5.6 * side, -0.1, 2.11, steel, tunnel);
        strip(5.57 * side, 5.57 * side, 1.3, 1.48, edge, tunnel);
      }
      for (const p of rows)
        if (tunnel(p) && p.s % 8 < 1.4) {
          const light = new T.Mesh(new T.BoxGeometry(2, 0.09, 0.38), white);
          light.position.set(p.x, p.y + 7.4, p.z);
          group.add(light);
        }
    }
  }
}
