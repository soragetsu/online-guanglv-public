import { MathUtils } from 'three';
import type { Vec3Tuple, WorldSpawnPoint } from '@guanglv/shared-protocol';

/** 白沙湾统一空间数据。所有核心节点都在同一套紧凑的滨海坐标中。 */
export type Point = [number, number];
export const SEA = 0.8;
export const LAND = SEA + 4;

export const coastPath: Point[] = [
  [-470, 1080], [-448, 1010], [-420, 945], [-383, 880], [-340, 815],
  [-292, 750], [-245, 688], [-198, 630], [-145, 575], [-85, 520],
  [-22, 468], [48, 412], [112, 355], [174, 300], [236, 255], [302, 220], [364, 198],
];
export const sandbar: Point[] = [[78, 248], [118, 224], [164, 216], [210, 228], [250, 255], [276, 298], [286, 338]];
export const cruise: Point[] = [[16, 572], [58, 614], [112, 605], [128, 566], [78, 540], [16, 572]];

export const villas: Point[] = [
  [-280, 815], [-245, 820], [-210, 822], [-175, 820], [-140, 815],
  [-85, 780], [-80, 742], [-82, 704], [-90, 666], [-102, 632],
  [-280, 585], [-245, 580], [-210, 578], [-175, 580], [-140, 585],
  [-320, 632], [-336, 662], [-340, 696], [-336, 730], [-320, 765],
];
export const lagoon = { x: -210, z: 700 };
export const publicPlatforms = {
  south: [-210, 875] as Point,
  east: [-38, 704] as Point,
  west: [-382, 704] as Point,
  north: [-210, 525] as Point,
};
export const resortCore = { minX: -405, maxX: 60, minZ: 510, maxZ: 890 };
export const s03Start: WorldSpawnPoint = { position: [-220, SEA + 1.7, 875], yaw: -Math.PI / 4 };
export const pier: Vec3Tuple = [16, SEA + 1.55, 572];
export const saltDoor: Vec3Tuple = [-175, LAND, 460];
export const hotel = { x: -58, z: 350 };
export const lighthouseOutpost: Vec3Tuple = [322, LAND, 205];
export const beacon: Vec3Tuple = [390, SEA + 38, 132];
export const islands = [[292, 430, 34, 6], [340, 330, 45, 10], [300, 550, 40, 9], [176, 476, 32, 7]];

export function shoreX(z: number) {
  const points = coastPath.slice().sort((a, b) => b[1] - a[1]);
  if (z >= points[0][1]) return points[0][0];
  if (z <= points[points.length - 1][1]) return points[points.length - 1][0];
  for (let i = 1; i < points.length; i++) {
    const [x1, z1] = points[i - 1], [x2, z2] = points[i];
    if (z <= z1 && z >= z2) return MathUtils.lerp(x1, x2, (z1 - z) / (z1 - z2));
  }
  return points[points.length - 1][0];
}

function profile(value: number, keys: number[][]) {
  for (let i = 1; i < keys.length; i++) {
    const [end, y] = keys[i];
    const [start, from] = keys[i - 1];
    if (value > end) continue;
    const t = MathUtils.clamp((value - start) / (end - start), 0, 1);
    return MathUtils.lerp(from, y, t * t * (3 - 2 * t));
  }
  return keys[keys.length - 1][1];
}
const grades = [[180, 15], [250, 10], [370, 6], [560, 4], [760, 8], [1080, 16]];
export const coastal = coastPath.map(([x, z]): Vec3Tuple => [x, SEA + profile(z, grades), z]);

function returnRoad() {
  const points: Point[] = [[405, 170], [438, 236], [448, 315], [428, 390], [390, 460], [340, 520], [280, 585], [205, 650], [130, 720], [70, 790]];
  return points.map(([x, z], i): Vec3Tuple => [x, SEA + 5 + 20 * Math.max(0, 1 - i / (points.length - 1)), z]);
}
export const mountain = returnRoad();

export function normal(path: Vec3Tuple[], i: number): Point {
  const a = path[Math.max(0, i - 1)];
  const b = path[Math.min(path.length - 1, i + 1)];
  const length = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
  return [(a[2] - b[2]) / length, (b[0] - a[0]) / length];
}
export function across(path: Vec3Tuple[], i: number, distance: number, lift = 0): Vec3Tuple {
  const [x, y, z] = path[Math.min(i, path.length - 1)];
  const [nx, nz] = normal(path, Math.min(i, path.length - 1));
  return [x + nx * distance, y + lift, z + nz * distance];
}
const [nx, nz] = normal(coastal, 0);
export const entryYaw = Math.atan2(-nz, nx);
export const arrival: WorldSpawnPoint = s03Start;
export const exit = coastal[coastal.length - 2];
export const isBridge = (z: number) => z > 430 && z < 610;

type Segment = { a: Vec3Tuple; b: Vec3Tuple; bridge: boolean };
const cells = new Map<number, Segment[]>();
for (const path of [coastal, mountain]) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    const segment = { a, b, bridge: path === coastal && isBridge((a[2] + b[2]) / 2) };
    const minU = Math.floor((Math.min(a[0], b[0]) - 48) / 64);
    const maxU = Math.floor((Math.max(a[0], b[0]) + 48) / 64);
    const minV = Math.floor((Math.min(a[2], b[2]) - 48) / 64);
    const maxV = Math.floor((Math.max(a[2], b[2]) + 48) / 64);
    for (let u = minU; u <= maxU; u++) for (let v = minV; v <= maxV; v++) {
      const id = u * 128 + v;
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id)!.push(segment);
    }
  }
}
export function nearestRoad(x: number, z: number) {
  const segments = cells.get(Math.floor(x / 64) * 128 + Math.floor(z / 64));
  let best = Infinity, y = 0, bridge = false;
  if (segments) for (const s of segments) {
    const { a, b } = s;
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const t = MathUtils.clamp(((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    const d = (x - a[0] - t * dx) ** 2 + (z - a[2] - t * dz) ** 2;
    if (d < best) { best = d; y = MathUtils.lerp(a[1], b[1], t); bridge = s.bridge; }
  }
  return { distance: Math.sqrt(best), y, bridge };
}
