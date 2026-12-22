import { MathUtils } from 'three';
import layout from './layout.json';
import { gridCell } from './geometry';

export { layout };
const { clamp, lerp, smoothstep } = MathUtils;
const cell = 24;
const cells = new Map<number, number[]>();
const mileage = [0];
const road = layout.road;
const paths = [layout.walk, ...layout.links, layout.crossing];
const key = (x: number, z: number) => Math.floor(x / cell) + 100 * Math.floor(z / cell);

// 只查询相邻的放样线段。路口按到有限线段的距离选择，不能把切线延伸成假路。
for (let i = 1; i < road.length; i++) {
  const [x, y] = road[i - 1];
  const [u, v] = road[i];
  mileage.push(mileage[i - 1] + Math.hypot(u - x, v - y));
  for (let a = Math.floor((Math.min(x, u) - 22) / cell); a <= (Math.max(x, u) + 22) / cell; a++) {
    for (let b = Math.floor((-Math.max(y, v) - 22) / cell); b <= (-Math.min(y, v) + 22) / cell; b++) {
      const id = a + 100 * b;
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id)!.push(i - 1);
    }
  }
}
export const length = mileage[mileage.length - 1];
export const stops = layout.stops.map(([station, side, name], index) => ({
  station: Number(station), side: Number(side), name: String(name), exit: layout.links[index][0],
}));

export function routePoint(s: number, offset = 0) {
  const station = clamp(s, 0, length);
  const i = gridCell(mileage, station);
  const [x, y, h] = road[i];
  const [u, v, k] = road[i + 1];
  const span = mileage[i + 1] - mileage[i];
  const t = (station - mileage[i]) / span;
  return {
    x: lerp(x, u, t) + offset * (v - y) / span,
    z: -lerp(y, v, t) + offset * (u - x) / span,
    h: lerp(h, k, t),
    yaw: Math.atan2(x - u, v - y),
  };
}

export function circuit(x: number, z: number) {
  let distance2 = 22 ** 2;
  let station = 0;
  let side = 0;
  let height = 0;
  for (const i of cells.get(key(x, z)) ?? []) {
    const a = road[i], b = road[i + 1];
    const dx = b[0] - a[0], dz = a[1] - b[1];
    const px = x - a[0], pz = z + a[1];
    const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1);
    const squared = (px - dx * t) ** 2 + (pz - dz * t) ** 2;
    if (squared >= distance2) continue;
    distance2 = squared;
    side = (pz * dx - px * dz) / (mileage[i + 1] - mileage[i]);
    station = lerp(mileage[i], mileage[i + 1], t);
    height = lerp(a[2], b[2], t);
  }
  const stop = stops.find((p) => Math.abs(station - p.station) < 32);
  const apron = stop ? stop.side * 4.42 * (1 - smoothstep(Math.abs(station - stop.station), 9, 32)) : 0;
  return { station, side, height, distance: Math.sqrt(distance2), apron };
}

export function footpath(x: number, z: number) {
  let squared = 14 ** 2;
  let height = 0;
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      if (x < Math.min(a[0], b[0]) - 14 || x > Math.max(a[0], b[0]) + 14) continue;
      const dx = b[0] - a[0], dz = a[1] - b[1];
      const px = x - a[0], pz = z + a[1];
      const t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1);
      const d = (px - dx * t) ** 2 + (pz - dz * t) ** 2;
      if (d >= squared) continue;
      squared = d;
      height = lerp(a[2], b[2], t);
    }
  }
  return { distance: Math.sqrt(squared), height };
}

const coastX = layout.coast.map(([x]) => x);
export function capeHeight(x: number, z: number, original: number, dune: number) {
  const i = gridCell(coastX, x);
  const [a, b] = layout.coast[i];
  const [u, v] = layout.coast[i + 1];
  const inland = z + lerp(b, v, (x - a) / (u - a)) + dune;
  const shelf = Math.min(7.4, inland * 0.17);
  const slope = smoothstep(z, 44, 192);
  const hills = (2.5 + 1.4 * Math.cos(x * 0.038) + Math.sin(z * 0.084) + dune * 0.46);
  const level = shelf + slope * (7.5 + hills) + smoothstep(inland, 8, 52) * hills * 0.45;
  const influence = Math.max(smoothstep(Math.abs(x), 141, 179), smoothstep(z, 77, 112));
  return lerp(original, level, influence);
}
