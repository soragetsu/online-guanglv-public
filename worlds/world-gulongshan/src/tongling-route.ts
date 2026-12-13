import * as T from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { ValleyBatch, V } from './tongling-forest';

// 桩号、东西、高程、南北、进入该桩的段号。与评审稿 alignment.csv 同源。
export const trail = [
  [0.0, -119, 0.0, -34, 1],
  [26.0, -145, 0.0, -34, 1],
  [49.324, -165, 0.0, -22, 1],
  [82.565, -198, 0.0, -18, 1],
  [107.645, -221, 0.0, -28, 1],
  [134.974, -247, -2.614, -20, 2],
  [174.716, -285, -6.416, -31, 2],
  [200.328, -308, -8.867, -20, 2],
  [232.255, -337, -11.921, -33, 2],
  [253.988, -349, -14.0, -51, 2],
  [300.19, -304, -24.421, -52, 3],
  [312.204, -300, -27.13, -63, 3],
  [358.679, -345, -37.613, -68, 3],
  [371.166, -343, -40.429, -80, 3],
  [413.562, -302, -49.992, -85, 3],
  [435.768, -284, -55.0, -73, 3],
  [461.849, -260, -57.055, -83, 4],
  [496.087, -231, -59.753, -65, 4],
  [521.464, -207, -61.752, -73, 4],
  [551.575, -181, -64.125, -58, 4],
  [580.3, -155, -66.388, -70, 4],
  [600.759, -159, -68.0, -90, 4],
  [627.394, -184, -69.846, -99, 5],
  [663.481, -220, -72.347, -99, 5],
  [685.166, -238, -73.85, -111, 5],
  [701.759, -231, -75.0, -126, 5],
  [723.865, -209, -75.815, -124, 6],
  [749.689, -188, -76.767, -139, 6],
  [764.017, -191, -77.295, -153, 6],
  [783.135, -210, -78.0, -155, 6],
  [825.908, -252, -79.253, -147, 7],
  [850.106, -273, -79.962, -135, 7],
  [882.135, -304, -80.9, -143, 7],
  [915.164, -331, -81.867, -124, 7],
  [959.331, -374, -83.161, -134, 7],
  [987.979, -400, -84.0, -122, 7],
  [1007.91, -419, -84.514, -128, 8],
  [1027.23, -437, -85.012, -121, 8],
  [1049.169, -457, -85.577, -130, 8],
  [1065.575, -467, -86.0, -143, 8],
  [1080.874, -470, -85.769, -158, 9],
  [1096.4, -466, -85.535, -173, 9],
  [1110.003, -455, -85.33, -181, 9],
  [1131.846, -434, -85.0, -187, 9],
  [1153.333, -415, -85.819, -197, 10],
  [1179.923, -390, -86.834, -188, 10],
  [1213.903, -357, -88.13, -196, 10],
  [1236.723, -339, -89.0, -182, 10],
  [1264.896, -312, -88.151, -190, 11],
  [1295.959, -282, -87.214, -182, 11],
  [1322.39, -259, -86.417, -195, 11],
  [1354.421, -228, -85.452, -187, 11],
  [1373.403, -210, -84.879, -193, 11],
  [1402.571, -183, -84.0, -182, 11],
  [1427.348, -166, -83.054, -164, 12],
  [1459.945, -156, -81.81, -133, 12],
  [1481.15, -149, -81.0, -113, 12],
].map(([s, x, y, z, zone]) => ({ s, p: new V(x, y, z), zone }));

const { sin, cos, hypot, abs, max, min } = Math;
const spans = trail.slice(1).map(({ p, s, zone }, i) => {
  const a = trail[i].p,
    d = p.clone().sub(a),
    l = d.x * d.x + d.z * d.z;
  return { a, b: p, s, d, l, zone, normal: new V(d.z, 0, -d.x).normalize() };
});
export function locate(x: number, z: number) {
  let best = Infinity,
    idx = 0,
    t = 0;
  for (let i = 0; i < spans.length; i++) {
    const { a, d, l } = spans[i],
      u = x - a.x,
      v = z - a.z;
    const k = max(0, min(1, (u * d.x + v * d.z) / l));
    const r = (u - k * d.x) ** 2 + (v - k * d.z) ** 2;
    if (r < best) {
      best = r;
      idx = i;
      t = k;
    }
  }
  const { a, d, zone, s } = spans[idx];
  return {
    i: idx,
    t,
    dist: Math.sqrt(best),
    y: a.y + t * d.y,
    zone,
    s: trail[idx].s + (s - trail[idx].s) * t,
  };
}
export function ground(x: number, z: number) {
  const { y, dist: r, s } = locate(x, z);
  const n = sin(x * 0.47 + z * 0.14) * cos(z * 0.59) + 0.45 * sin(z * 1.11 - x * 0.77);
  if (s > 1040 || (x < -410 && z < -127)) return -94 + n;
  if (z < -146 && x < -240) return -93 + n;
  if (s > 785 && s < 1030 && z < -125 && r < 9) return y - 3.4 + n * 0.6;
  if (s > 604 && s < 680) return -83 + n;
  const edge = max(0, r - 3.5);
  return y - 1.24 + n * 0.54 + min(12, edge * 0.49) * (1 + n * 0.26);
}
const offsets = trail.map(({ s }, i) => {
  const a = spans[max(0, i - 1)].normal,
    b = spans[min(i, spans.length - 1)].normal;
  const m = a.clone().add(b).normalize();
  const w =
    abs(s - 783) < 2 || i === trail.length - 1 || abs(s - 988) < 2
      ? 4.7
      : s < 30
        ? 2.5
        : s > 620 && s < 670
          ? 1.48
          : 1.9;
  return m.multiplyScalar(w / max(0.48, m.dot(a)));
});
export function edge(i: number, t: number, w: number, h = 0) {
  const { a, b } = spans[i];
  const p = a
    .clone()
    .lerp(b, t)
    .addScaledVector(offsets[i].clone().lerp(offsets[i + 1], t), w);
  p.y += h;
  return p;
}
export function buildTrail(
  ctx: WorldRuntimeContext,
  root: T.Group,
  mat: T.Material,
  rand: () => number
) {
  const verts: number[] = [],
    ids: number[] = [];
  const groups: T.Mesh[] = [];
  let batch = new ValleyBatch();
  for (let i = 0; i < spans.length; i++) {
    const { d, zone } = spans[i],
      bridge = i === 22,
      stone = [1, 2, 3, 6, 8, 9, 10, 12].includes(zone);
    // 斜坡两端的转角使四个角不共面。按沿程分片，碰撞面贴近铺板，
    // 保留连续坡面，避免把每级石阶都当成车辆需要爬升的路缘。
    const twist = abs(offsets[i + 1].clone().sub(offsets[i]).dot(d) * d.y) / spans[i].l;
    const slices = min(Math.ceil(d.length()), max(1, Math.ceil(twist / 0.06)));
    for (let j = 0; j <= slices; j++) {
      const k = verts.length / 3;
      for (const w of [-1, 1]) verts.push(...edge(i, j / slices, w).toArray());
      if (j < slices) ids.push(k, k + 2, k + 3, k + 3, k + 1, k);
    }
    const stairs = zone === 3 || zone === 2;
    const n = Math.ceil(d.length() / (stairs ? 0.58 : stone ? 1.34 : 0.43));
    for (let j = 0; j < n; j++) {
      const t = j / n,
        u = (j + 1) / n;
      const shade =
        (0.77 + 0.22 * rand()) *
        (zone === 10 || zone === 11 ? 0.56 : 0.86 + 0.14 * sin(j * 0.37 + i));
      const h = stairs ? (d.y / n) * 0.5 : 0;
      const p = edge(i, t, -1, h),
        q = edge(i, t, 1, h),
        r = edge(i, u, -1, -h),
        v = edge(i, u, 1, -h);
      batch.quad(p, r, v, q, stone ? 0x918d7d : bridge ? 0xbc8855 : 0x9b7051, shade);
      if (stairs) batch.quad(r, v, edge(i, u, 1, h), edge(i, u, -1, h), 0x514e42, shade);
      const seam = edge(i, u - 0.028 / n, -1, -h + 0.005);
      batch.quad(seam, edge(i, u - 0.028 / n, 1, -h + 0.005), v, r, 0x403424, 0.78);
    }
    for (const side of [-1, 1]) {
      const start = edge(i, 0, side),
        end = edge(i, 1, side);
      const delta = end.clone().sub(start),
        mid = start.clone().lerp(end, 0.5);
      const yaw = Math.atan2(delta.x, delta.z),
        pitch = -Math.atan2(delta.y, hypot(delta.x, delta.z));
      ctx.physics.addStaticBox(
        [mid.x, mid.y + 1, mid.z],
        [0.085, 1.04, delta.length() / 2 + 0.08],
        yaw,
        pitch
      );
      batch.quad(
        start,
        end,
        edge(i, 1, side, -0.44),
        edge(i, 0, side, -0.44),
        stone ? 0x57594d : 0x493c30
      );
      const postCount = Math.ceil(delta.length() / (bridge ? 1.45 : stone ? 3.45 : 2.65));
      const c = stone ? 0x656759 : 0x573f2e;
      for (let j = 0; j < postCount; j++) {
        const t = j / postCount,
          u = (j + 1) / postCount,
          top = bridge ? 1.2 : 1.04;
        const p = edge(i, t, side),
          q = edge(i, t, side, top);
        const rope = (v: number) => edge(i, v, side, 1.48 + 4.3 * (2 * v - 1) ** 2);
        batch.stem(p, q, stone ? 0.115 : 0.074, c, stone ? 0.105 : 0.078, 4);
        if (bridge) {
          batch.stem(rope(t), rope(u), 0.074, 0x594032);
          batch.stem(rope(t), q, 0.031, 0x40372f, 0.031, 3);
          if (!j || j === postCount - 1) batch.stem(p, rope(t), 0.18, 0x72432c);
        } else if (j % 2 === 0) {
          const floor = ground(p.x, p.z);
          batch.stem(p.clone().setY(min(floor - 1, p.y - 1)), p, 0.16, c, 0.14, 4);
        }
        if (!j || j % 4 === 2) batch.solid(q, new V(0.22, 0.13, 0.22), 0xffdbff, 3.5);
      }
      for (const h of [bridge ? 1.2 : 1.04, 0.48])
        batch.stem(
          edge(i, 0, side, h),
          edge(i, 1, side, h),
          h > 0.6 ? 0.065 : 0.028,
          stone ? 0x72593e : 0x573c29,
          undefined,
          4
        );
    }
    if (spans[i + 1]?.zone !== zone) {
      groups.push(batch.mesh(root, '通灵·步道' + zone, mat));
      batch = new ValleyBatch();
    }
  }
  ctx.physics.addTerrain(new Float32Array(verts), new Uint32Array(ids));
  const i = spans.length - 1;
  const cap = new ValleyBatch();
  const extension = spans[i].d.clone().setY(0).normalize().multiplyScalar(3.5);
  const left = edge(i, 1, -1),
    right = edge(i, 1, 1);
  const a = left.clone().add(extension),
    b = right.clone().add(extension),
    v = b.clone().sub(a);
  const centre = a.clone().lerp(right, 0.5);
  cap.quad(left, right, b, a, 0x937d5e);
  ctx.physics.addStaticBox(
    [centre.x, -81.18, centre.z],
    [v.length() / 2, 0.18, 1.76],
    Math.atan2(extension.x, extension.z)
  );
  for (const p of [a, b]) {
    const q = p.clone().sub(extension);
    cap.stem(p, p.clone().setY(-77), 0.18, 0x543429);
    cap.stem(p.clone().setY(-80), q.setY(-80), 0.08, 0x674228);
    ctx.physics.addStaticBox(
      p.clone().addScaledVector(extension, -0.5).setY(-80).toArray(),
      [0.1, 1, 1.8],
      Math.atan2(extension.x, extension.z)
    );
  }
  cap.solid(
    centre.clone().setY(-76.9),
    new V(11, 0.38, 5),
    0x37575a,
    1,
    false,
    new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), Math.atan2(extension.x, extension.z))
  );
  ctx.physics.addStaticBox(
    a
      .clone()
      .lerp(b, 0.5)
      .add(new V(0, 0.7, 0))
      .toArray(),
    [0.1, 0.8, v.length() / 2],
    Math.atan2(v.x, v.z)
  );
  cap.stem(a.setY(-80), b.setY(-80), 0.1, 0x553726);
  cap.mesh(root, '通灵·终点栏杆', mat);
  return groups;
}
