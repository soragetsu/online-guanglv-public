import { roadAt } from './ridge-road';
import * as T from 'three';
import type { GulongCanyonHandle } from './canyon-spline';

// 沿河道挖出连续谷槽。路基、观瀑台和入水栈道保留净空。
type ReliefRiver = Pick<GulongCanyonHandle, 'sampleAt'>;
export function buildRelief(canyon: ReliefRiver, north: ReliefRiver) {
  const samples = Array.from({ length: 161 }, (_, i) => canyon.sampleAt(i / 160));
  for (let m = 208; m < 320; m += 3)
    samples.push(north.sampleAt(m / 2443), north.sampleAt((m + 2010) / 2443));
  const { sin, cos, min, max, hypot } = Math;
  const smooth = T.MathUtils.smoothstep;
  const positions: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const peaks = [
    [-31, -10, 25, 31, 32],
    [31, -16, 8, 9, 6],
    [37, -84, 21, 18, 31],
    [-58, 3, 28, 32, 46],
    [-106, -93, 28, 33, 29],
    [-122, 38, 15, 17, 5],
    [-120, 4, 8, 18, 1.8],
    [-83, -22, 11, 14, 2.6],
    [-71, -86, 30, 24, 49],
    [-31, -135, 37, 42, 87],
    [26, -165, 35, 41, 76],
    [78, -213, 39, 33, 94],
    [132, -219, 29, 32, 52],
    [120, -80, 23, 49, 57],
    [210, -106, 35, 62, 88],
    [208, 27, 35, 34, 56],
    [115, 79, 45, 42, 45],
    [66, 153, 32, 63, 61],
    [-53, 155, 25, 51, 62],
    [-172, 95, 43, 73, 75],
    [-114, 160, 35, 55, 88],
    [259, -156, 36, 39, 52],
    [312, -144, 54, 51, 92],
    [350, -146, 39, 40, 69],
    [436, -175, 89, 67, 106],
    [464, -35, 59, 92, 132],
    [312, -35, 32, 30, 64],
    [274, 108, 54, 51, 87],
    [203, 154, 66, 58, 90],
    [404, 106, 58, 58, 107],
    [5, 207, 44, 38, 56],
  ];
  const stride = 381;
  // 先按行剔除不可能影响当前顶点的峰和河岸。半径扰动最多 0.205，
  // 平滑上界 1.14，加上横向偏移最多 0.13，故 1.6 倍半径外贡献恒为零。
  for (let j = 0; j <= 240; j++) {
    const z = j * 2 - 250;
    const rowPeaks = peaks.filter(([, b, , d]) => Math.abs(z - b) <= 1.6 * d);
    const rowBanks = samples.filter((s) => Math.abs(z - s.point.z) <= 38);
    for (let i = 0; i <= 380; i++) {
      const x = i * 2 - 240,
        k = j * stride + i;
      const grain = sin(x * 12.9 + z * 7.47) * cos(z * 0.8 + x * 2.3);
      const ridge = sin(x * 0.34 + z * 0.18) + 0.6 * cos(z * 0.42 - x * 0.12) + grain * 0.5;
      let h = 0;
      for (const [a, b, w, d, y] of rowPeaks) {
        if (Math.abs(x - a) > 1.6 * w) continue;
        const r = hypot(
          (x - a + 0.13 * w * sin((z - b) * 0.08 + a)) / w,
          (z - b + d * 0.08 * cos(x * 0.18 + b)) / d
        );
        const rim = r + 0.05 * ridge + 0.08 * sin(z * 0.16 + x * 0.15);
        h = max(
          h,
          y *
            (1 - smooth(rim, 0.27 + 0.12 * sin(a), 1.05 + 0.09 * cos(b))) *
            (0.95 + 0.035 * ridge - 0.2 * r)
        );
      }
      let bank = Infinity;
      for (const s of rowBanks) {
        const dx = x - s.point.x,
          dz = z - s.point.z;
        if (Math.abs(dx) > 38) continue;
        bank = min(bank, Math.sqrt(dx * dx + dz * dz) - s.halfWidth);
      }
      const route = min(
        hypot(max(0, Math.abs(x + 5) - 58), max(0, Math.abs(z + 52) - 8)),
        hypot(max(0, Math.abs(x - 17) - 21), max(0, Math.abs(z - 12) - 10)),
        hypot(max(0, Math.abs(x - 91) - 27), max(0, Math.abs(z + 161) - 14))
      );
      const cut = min(bank, route + 1);
      const edge = min(Math.abs(x + 104) - 9, Math.abs(x - 156) - 10);
      if (z > -65 && z < 60 && edge < 6) h *= smooth(edge, 0, 6);
      if (z > 18 && z < 103 && Math.abs(x) < 67)
        h *= max(smooth(Math.abs(x), 58, 67), 1 - smooth(z, 18, 24));
      if (z > 42 && z < 74 && x < -42) h *= smooth(Math.abs(z - 58), 9, 16);
      if (x > 38 && x < 72 && z > -65 && z < 75) h *= smooth(Math.abs(x - 56), 10, 18);
      if (z > -53 && z < -15 && x < -101 && x >= -132) h = 0;
      if (z > 50 && Math.abs(x + 84) < 15) h *= smooth(Math.abs(x + 84), 10, 15);
      if (z > 100 && z < 180) h *= smooth(Math.abs(x), 10, 19);
      if (z > -15 && z < 26) h *= smooth(Math.abs(z - 8), 8, 15);
      if (x < -60 && x > -115 && z > -64 && z < -40) h *= smooth(Math.abs(z + 52), 9, 12);
      if (x < -128 && z < 24) h = 0;
      // 在茶亭至小镇之间保留俯瞰视廊。
      if (x > 65 && x < 236) h *= 0.05 + 0.95 * smooth(Math.abs(z - (51 - 0.4 * x)), 11, 31);
      const floor = x < -130 && z < 24 ? (z > -208 ? -108 : -26) : -0.16;
      const y = floor + h + (0.6 + ridge) * smooth(h, 0, 4);
      let height = T.MathUtils.lerp(-21, y, smooth(cut, 0.4, 4.7));
      const road = roadAt(x, z);
      if (x >= 20 && x <= 38 && z <= -26 && z >= -46) height = min(height, -1);
      if (road.d < 16 && (x < -35 || x > 38) && z > -197) {
        const bed = road.y - 0.33;
        height = T.MathUtils.lerp(bed, height, smooth(road.d, 7.6, 16));
      }
      if (x >= 140 && x < 172 && z >= -167 && z < -136) height = -0.15;
      if (x >= 38 && x < 59 && z >= -40 && z < -18) height = -0.15;
      if ((x < -45 && x > -119 && z > 47 && z < 70) || (x >= -63 && x < -44 && z > 52 && z < 90))
        height = -0.14;
      if (x > 224 && x < 246 && z >= -54 && z <= -32) height = Math.min(29, height);
      if (x > 37 && x < 64 && z > -20 && z < 70) height = -0.14;
      if (x > -114 && x < -96 && z > -50 && z < 49) height = -0.14;
      if (x <= -110 && x >= -130 && z >= -14 && z < 24) height = -0.14;
      positions.push(x, height, z);
      const shade = new T.Color(
        height < -0.3 ? 0x48614c : h > 6 && ridge < 0.2 ? 0x627266 : 0x39744b
      );
      shade.multiplyScalar(
        0.85 + 0.09 * ridge + 0.14 * sin(z * 0.7) + 0.25 * smooth(height, 3, 38)
      );
      colors.push(shade.r, shade.g, shade.b);
      if (i && j) index.push(k - stride - 1, k - 1, k, k - stride - 1, k, k - stride);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
  );
  mesh.name = '双峡山脊';
  mesh.receiveShadow = true;
  return mesh;
}

// 将静态建筑、梁柱、护栏和地坪的颜色烘到顶点，保留标牌纹理与动态子树。
export function batchStructures(root: T.Group, skip: Set<T.Object3D>) {
  root.updateMatrixWorld(true);
  const buckets = new Map<string, T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>[]>();
  function walk(obj: T.Object3D) {
    if (skip.has(obj)) return;
    if (
      obj instanceof T.Mesh &&
      !(obj instanceof T.InstancedMesh) &&
      !Array.isArray(obj.material) &&
      obj.material.color &&
      !obj.material.map &&
      !obj.material.transparent &&
      !obj.geometry.attributes.color
    ) {
      const key =
        obj.userData.visualRole === 'pbr-wood-boardwalk'
          ? '木栈道'
          : obj.castShadow
            ? '建筑'
            : '路基';
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(obj as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>);
    }
    for (const child of obj.children) walk(child);
  }
  walk(root);
  for (const [key, meshes] of buckets) {
    const pos: number[] = [],
      normal: number[] = [],
      color: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    for (const mesh of meshes) {
      const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      const a = g.attributes.position,
        n = g.attributes.normal,
        u = g.attributes.uv,
        c = mesh.material.color;
      const start = pos.length / 3;
      for (let i = 0; i < (g.index?.count ?? a.count); i++)
        indices.push(start + (g.index?.getX(i) ?? i));
      for (let v = 0; v < a.count; v++) {
        pos.push(a.getX(v), a.getY(v), a.getZ(v));
        normal.push(n.getX(v), n.getY(v), n.getZ(v));
        color.push(c.r, c.g, c.b);
        uv.push(u?.getX(v) ?? 0, u?.getY(v) ?? 0);
      }
      g.dispose();
      mesh.removeFromParent();
    }
    const geometry = new T.BufferGeometry();
    geometry.setIndex(indices);
    for (const [name, values] of Object.entries({ position: pos, normal, color, uv }))
      geometry.setAttribute(name, new T.Float32BufferAttribute(values, name === 'uv' ? 2 : 3));
    const mesh = new T.Mesh(
      geometry,
      new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide })
    );
    mesh.name = key;
    mesh.receiveShadow = true;
    mesh.castShadow = key === '建筑';
    if (key === '木栈道') mesh.userData.visualRole = 'pbr-wood-boardwalk';
    root.add(mesh);
  }
}

// 翘角、瓦垄和收分共用一张曲面，檐口向上卷。
export function eaves(width: number, depth: number, rise: number, mat: T.Material) {
  const g = new T.PlaneGeometry(width, depth, 96, 16);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i),
      z = a.getY(i),
      u = Math.abs((2 * x) / width),
      v = Math.abs((2 * z) / depth);
    a.setXYZ(
      i,
      x * (0.76 + 0.24 * v),
      rise * ((1 - v) ** 2 + 0.54 * u ** 5 * v) + 0.055 * ((i % 97) % 2),
      -z
    );
  }
  g.computeVertexNormals();
  const roof = new T.Mesh(g, mat.clone());
  roof.material.side = T.DoubleSide;
  roof.castShadow = true;
  return roof;
}
