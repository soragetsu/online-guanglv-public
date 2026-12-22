import { MathUtils } from 'three';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import { capeHeight, circuit, footpath, layout } from './circuit';
import { overlooks } from './overlooks';
import plan from './survey.json';

export { plan };
export const saltYard = layout.saltYard;
export const seaLevel = 0.8;
const { clamp, lerp, smoothstep } = MathUtils;

// 01 原始米制控制点只在此处转换，场景和碰撞一律用 X、Z。
function segments(points: number[][]) {
  let station = 0;
  return points.slice(1).map(([toX, toY], i) => {
    const [x, y] = points[i];
    const length = Math.hypot(toX - x, toY - y);
    const start = station;
    station += length;
    return { x, z: -y, dx: (toX - x) / length, dz: (y - toY) / length, start, length };
  });
}

const road = segments(plan.street);
const paths = segments(plan.east.slice(5, 14)).concat(
  segments([
    [59, 49],
    [66.304, 49],
  ]),
  segments([
    [58, 65],
    [55, 71],
  ]),
  segments([
    [85, 11],
    [91, 11],
  ]),
);
const trails = segments(layout.crossing).concat(segments(plan.west),
  segments(plan.east.slice(13)),
  segments([plan.drop, [0, -9]]),
  segments([
    [84, -9],
    [100, -9],
    [100, -21],
  ]),
  segments([
    [-68, -13],
    [-68, -44],
  ]),
  segments([
    [-102, -11.475],
    [-102, -44],
  ]),
);

function nearest(lines: typeof road, x: number, z: number) {
  let squared = Infinity;
  let station = 0;
  let side = 0;
  for (const line of lines) {
    const px = x - line.x;
    const pz = z - line.z;
    const along = clamp(px * line.dx + pz * line.dz, 0, line.length);
    const distance = (px - along * line.dx) ** 2 + (pz - along * line.dz) ** 2;
    if (distance < squared) {
      squared = distance;
      station = line.start + along;
      side = pz * line.dx - px * line.dz;
    }
  }
  return { station, side, distance: Math.sqrt(squared) };
}

export function street(x: number, z: number) {
  return nearest(road, x, z);
}

// 入口与主滩落客侧单向加宽，取车和中巴倒车时留足车身外廓。
export function streetApron({ station, side }: ReturnType<typeof street>) {
  if (side > 0) return 0.9 * (1 - smoothstep(Math.abs(station - 10), 3, 6));
  return 0.7 * (1 - smoothstep(Math.abs(station - 55), 5, 10));
}

export function lane(station: number, side = 0) {
  const line = road.find((segment) => segment.start + segment.length >= station) ?? road[road.length - 1];
  const along = station - line.start;
  const x = line.x + along * line.dx - side * line.dz;
  const z = line.z + along * line.dz + side * line.dx;
  return { x, z, yaw: Math.atan2(-line.dx, -line.dz) };
}

export function position(station: number, side = 0): Vec3Tuple {
  const { x, z } = lane(station, side);
  return [x, seaLevel + grade(z) + 0.06, z];
}

function grade(z: number) {
  return 2.28 + Math.max(0, z - 31) * 0.112;
}

export function setback(x: number, z: number, rect: number[]) {
  return Math.max(rect[0] - x, x - rect[2], z + rect[1], -z - rect[3]);
}

export function reefPath(x: number, z: number) {
  return nearest(paths, x, z).distance;
}

export function trail(x: number, z: number) {
  return nearest(trails, x, z).distance;
}

export function reefAxis(y: number) {
  return 76 - 0.0039 * y * y + 1.65 * Math.sin(0.072 * y);
}

export function sampleLand(x: number, z: number) {
  const y = -z;
  const edge = smoothstep(Math.abs(x), 8, 51) * (0.54 * Math.sin(x * 0.19) + 0.77 * Math.sin(x * 0.063));
  const inland = z + edge;
  const dune = Math.sin(0.4 * x + z * 0.11) * Math.sin(z * 0.46) + 0.49 * Math.cos(0.48 * z - 0.17 * x);
  let h = inland * 0.089 + dune * 0.055 * smoothstep(Math.abs(x), 3, 22);
  if (inland < 0) {
    // 静湾通航水槽覆盖完整艇线及两侧三米，桥孔处低潮水深 1.28 米。
    const radius = Math.hypot((x + 70) / 65, (y - 19) / 66);
    const cove = 1 - smoothstep(radius, 0.91, 1.48);
    const shelf = Math.max(-1.6, inland * 0.17);
    h = shelf - (1 - cove) * 0.063 * Math.max(0, -inland - 10) - 0.062 * Math.max(0, -inland - 74);
    h += dune * 0.048 * (1 - cove) * smoothstep(y, 2, 9);
  }
  let walk = 30;
  if (x > 40 && x < 145 && y < 92 && y > -12) {
    const offset = Math.abs(x - reefAxis(y));
    const shoal = Math.max(offset - 7.9 + dune, y - 77 + dune, -y);
    h = lerp(h, 0.2 + 0.25 * dune, 1 - smoothstep(shoal, -2, 5));
    const basin = setback(x, z, plan.tide);
    const band = 0.1 - 0.2 * smoothstep(y, 8, 10) - 0.18 * smoothstep(y, 17, 19);
    let tidalFloor = band;
    if (basin < 1) {
      for (const [cx, cy, rx, ry] of pools) {
        const radius = Math.hypot((x - cx) / rx, (y - cy) / ry) + dune * 0.11;
        tidalFloor = lerp(tidalFloor, -0.51, 1 - smoothstep(radius, 0.37, 1.14));
      }
    }
    h = lerp(h, tidalFloor, 1 - smoothstep(basin, 0, 5));
    walk = reefPath(x, z);
    const inner = 0.26 + 1.59 * smoothstep(y, -2, 27);
    const outer = 0.82 + 1.03 * smoothstep(y, 10, 48);
    const deck = lerp(inner, outer, smoothstep(x, 74, 83)) - 0.38 * smoothstep(x, 86, 91);
    const lookout = (1 - smoothstep(x, 59, 65)) * (1 - smoothstep(Math.abs(y - 49), 0, 7));
    h = lerp(h, deck - 0.88 * lookout, 1 - smoothstep(walk, 1.8, 4.4));
    h = lerp(h, 1.85, 1 - smoothstep(Math.max(Math.abs(x - 58) - 3.5, Math.abs(y - 65) - 3), 0, 1.4));
    h = lerp(h, 2.31, 1 - smoothstep(Math.hypot(x - 55, y - 75), 2.6, 5.7));
  }
  if (z >= -5) {
    for (const [rect, level] of foundations) {
      const distance = setback(x, z, rect);
      const blend = rect === plan.pool ? 15 : 12;
      const influence = 1 - smoothstep(distance, 0, blend);
      h = lerp(h, level, influence);
    }
    if (z > 77) h += smoothstep(z, 77, 170) * (18 + 6 * Math.sin(x * 0.047) + dune);
    walk = Math.min(walk, trail(x, z));
  }
  // 两处桥头在常水线上放到 +0.18 米，坡肩向干滩和水下连续过渡。
  if (Math.abs(z) < 5 && x < -60) {
    const end = Math.min(Math.abs(x + 118.16), Math.abs(x + 67.24));
    h = lerp(h, 0.18, 1 - smoothstep(Math.max(end - 2, Math.abs(z) - 0.5), 0, 3.5));
  }
  // 靠岸步道跨过盐疗和酒店前坡，避免台基侧面在路中形成陡坎。
  if (z > 4 && z < 22) {
    const west = smoothstep(x, -125, -94) * (1 - smoothstep(x, -77, -49));
    const east = smoothstep(x, 48, 85) * (1 - smoothstep(x, 117, 137));
    const pathLevel = 0.71 + (z - 4) * 0.19;
    const width = 1 - smoothstep(walk, 1.54, 4.1);
    const platform = Math.min(setback(x, z, plan.pool), setback(x, z, plan.salt), setback(x, z, plan.workshop));
    const blend = width * smoothstep(platform, 0, 3) * smoothstep(z, 4, 9) * (1 - smoothstep(z, 18, 22));
    h = lerp(h, pathLevel, Math.max(west, east) * blend);
  }
  // 池边的日光床与绕行带要在同一标高，靠海端保留主环斜坡。
  if (x < -68 && x > -102 && z > 12 && z < 45) {
    const deck = setback(x, z, [-97, -44, -73, -16]);
    h = lerp(h, 4.47, 1 - smoothstep(deck, 0, 3.8));
  }
  // 盐疗馆的浅踏步下采用连续同坡碰撞，胶囊上坡不需要逐级跳。
  if (x > 87 && x < 113 && z > 6 && z < 20) {
    const ramp = 1.62 + clamp((z - 10) / 8, 0, 1) * 2.09;
    const influence = (1 - smoothstep(Math.abs(x - 100), 8, 13)) * smoothstep(z, 6, 10);
    h = lerp(h, ramp, influence);
  }
  h = lerp(h, 2.15, 1 - smoothstep(setback(x, z, saltYard), 0, 6));
  const near = x > -54 && x < 59 && z > 9 && z < 81;
  const route = near ? street(x, z) : { distance: 30, station: 0, side: 30 };
  h = lerp(h, grade(z), 1 - smoothstep(route.distance, 5.4, 11));
  if (z > 49 && Math.abs(x - 40) < 32) {
    const dx = Math.abs(x - 40);
    const shoulders = smoothstep(dx, 7.3, 13);
    const inlandHill = smoothstep(z, 72.5, 78);
    const ridge = Math.max(inlandHill, shoulders * smoothstep(z, 53, 73));
    const height = 11 + 1.6 * Math.cos(0.22 * x + 0.17 * z) + dune * 0.59;
    h += height * ridge * (1 - smoothstep(dx, 14, 32)) * (1 - smoothstep(z, 94, 149));
  }
  h = capeHeight(x, z, h, dune);
  // 林脊前坡沿观景轴向下收，保持路基、步道和既有建筑标高不变。
  if (z > 91 && z < 172) {
    const span = 10 + (172 - z) * 0.62;
    const opening = (1 - smoothstep(Math.abs(x - 19), span, span + 18)) * smoothstep(z, 91, 114);
    h = lerp(h, Math.min(h, 16 - (172 - z) * 0.115), opening);
  }
  const path = footpath(x, z);
  const span = Math.abs(x) > 140 ? 12 : 4;
  const ring = circuit(x, z);
  const width = ring.side * ring.apron > 0 ? Math.abs(ring.apron) : 0;
  const roadEdge = ring.distance - width;
  const extra = streetApron(route);
  const streetEdge = route.distance - extra;
  // 环线查询范围外没有有效标高。旧街沿用自身纵坡，仅在两路交汇处渐变。
  const blend = (1 - smoothstep(roadEdge, 5.6, 18)) * smoothstep(streetEdge - roadEdge, -4, 4);
  const base = Math.min(setback(x, z, saltYard), ...foundations.map(([rect]) => setback(x, z, rect)));
  h = lerp(h, ring.height, blend * smoothstep(base, 1, 6));
  // 过街处步道跟随路面，离开两条道路的路肩后再恢复步道标高。
  const pathBlend = (1 - smoothstep(path.distance, 2.6, span)) * smoothstep(Math.min(roadEdge, streetEdge), 4.4, 6.8);
  h = lerp(h, path.height, pathBlend * smoothstep(base, 0, 3));
  if (Math.abs(x) > 240 || z > 160) {
    for (const site of overlooks) {
      const distance = Math.hypot(x - site.x, z - site.z);
      if (distance >= 8) continue;
      h = lerp(h, site.height, 1 - smoothstep(distance, 4.2, 8));
      walk = Math.min(walk, Math.max(0, distance - 1.35));
    }
  }
  const main = roadEdge < streetEdge
    ? { station: ring.station + 200, distance: ring.distance, side: ring.side }
    : route;
  return { height: seaLevel + h, walk: Math.min(walk, path.distance), route: main, width: main === route ? extra : width };
}

// 仅在三档基面内侧留潮沟和潮池，不侵占撤离通道。
const pools = [
  [99, 7, 3.4, 1.7],
  [106, 14.7, 5, 2.6],
  [114, 18.5, 4.3, 1.75],
  [122, 10, 3.3, 2.65],
  [102, 21, 2.7, 2.4],
  [119, 23.8, 2.1, 1.4],
];

const foundations = [
  [plan.hotel, 4.47],
  [plan.pool, 4.47],
  [plan.salt, 3.71],
  [plan.workshop, 2.15],
] as const;

export function randomSeries(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
