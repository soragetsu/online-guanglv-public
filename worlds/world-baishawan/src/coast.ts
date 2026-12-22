import { submerge, type Surf } from './surf';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Shapes } from './geometry';
import { across, beacon, coastal, coastPath, hotel, isBridge, lagoon, lighthouseOutpost, mountain, pier, saltDoor, SEA, villas, type Point } from './layout';
import type { Ground } from './terrain';

function strip(batch: Shapes, path: Vec3Tuple[], i: number, a: number, b: number, lift: number, color: number) {
  batch.quad(across(path, i, a, lift), across(path, i, b, lift),
    across(path, i + 1, b, lift), across(path, i + 1, a, lift), color);
}

export function buildCoast(ctx: WorldRuntimeContext, ground: Ground, surf: Surf) {
  const roads = new Shapes(), details = new Shapes(), walks = new Shapes(), trim = new Shapes();
  for (const path of [coastal, mountain]) {
    for (let i = 0; i < path.length - 1; i++) {
      const [x, y, z] = path[i];
      const bridge = path === coastal && isBridge(z - 2.5);
      const junction = path === mountain && x > -43 && z > 555;
      const lift = junction ? .036 : 0;
      const parking = path === coastal && ((z <= 1450 && z > 1405) || Math.abs(z) < 26
        || Math.abs(z - 545) < 19 || Math.abs(z + 742) < 20 || Math.abs(z + 1290) < 23);
      strip(roads, path, i, -9, parking ? 17 : 9, lift, 0xd3cab8);
      strip(details, path, i, -7.4, 7.4, lift + .016, 0x515e67);
      if (!junction) {
        for (const side of [-1, 1]) {
          const lane = side * 7.13;
          if (!parking || side < 0) strip(details, path, i, lane, lane + .15, .037, 0xfffbea);
          if (i % 2 === 0) strip(details, path, i, lane / 2, lane / 2 + .13, .037, 0xfffbea);
          strip(details, path, i, side * .15, side * .15 + .105, .037, 0xffc353);
          if (parking && side > 0) {
            const a = across(path, i, 10, .024), b = across(path, i, 16, .024);
            details.box([(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2], [6, .02, .12], 0xffffff,
              Math.atan2(a[2] - b[2], b[0] - a[0]));
          }
          if (bridge || path === mountain && (z < -1170 || y > 42) || path === coastal && z > 1230 && !parking) {
            const a = across(path, i, side * 8.6), b = across(path, i + 1, side * 8.6);
            const length = Math.hypot(a[0] - b[0], a[2] - b[2]);
            const yaw = Math.atan2(a[0] - b[0], a[2] - b[2]);
            const mid: Vec3Tuple = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
            ctx.physics.addStaticBox([mid[0], mid[1] + .5, mid[2]], [.14, .68, length / 2 + .06], yaw);
            details.box([a[0], a[1] + .47, a[2]], [.18, 1.07, .18], 0x496774);
            for (const dy of [.43, .91]) {
              details.quad([a[0], a[1] + dy, a[2]], [b[0], b[1] + dy, b[2]],
                [b[0], b[1] + dy + .14, b[2]], [a[0], a[1] + dy + .14, a[2]], 0xeff3e8);
            }
          }
        }
      }
      if (bridge) {
        strip(details, path, i, -9, 9, -.84, 0xb5c4c4);
        for (const side of [-9, 9]) {
          details.quad(across(path, i, side), across(path, i + 1, side),
            across(path, i + 1, side, -.84), across(path, i, side, -.84), 0xf5eedc);
        }
        if (i % 7 === 0) {
          details.column([x, y / 2 - 2, z], 1.45, 1.85, y + 3, 0xc8d4d3);
          ctx.physics.addStaticCylinder([x, y / 2 - 2, z], (y + 3) / 2, 1.85);
        }
      }
    }
  }
  roads.mount(ctx, '白沙湾·滨海道与山林回程', true);
  submerge(details.mount(ctx, '白沙湾·道路标线和桥梁'), surf);

  // 陆地支径按两米间隔贴地，跨水段抬成连续木栈桥。
  function path(points: Point[], half = 2, deck?: number) {
    const line: Vec3Tuple[] = [];
    for (let k = 1; k < points.length; k++) {
      const [ax, az] = points[k - 1], [bx, bz] = points[k];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
      for (let j = k === 1 ? 0 : 1; j <= n; j++) {
        const x = ax + (bx - ax) * j / n, z = az + (bz - az) * j / n;
        // 沙洲支桥从高处下坡，两条栈道在交叉口共用平台，随后一起做限坡。
        const crossing = Math.abs(z + 740) <= 5 && Math.abs(x - 79) <= 5;
        const floor = crossing ? 4.35 + (points === coastPath ? .012 : 0) : SEA + .4;
        line.push([x, Math.max(ground(x, z) + .085, deck ?? floor), z]);
      }
    }
    // 木桥两端限坡，避免地形急变造成踏步断裂。
    for (const step of [1, -1]) {
      for (let i = step > 0 ? 1 : line.length - 2; i >= 0 && i < line.length; i += step) {
        const prev = line[i - step], p = line[i];
        p[1] = Math.max(p[1], prev[1] - Math.hypot(prev[0] - p[0], prev[2] - p[2]) * .18);
      }
    }
    for (let i = 0; i < line.length - 1; i++) {
      strip(walks, line, i, -half, half, 0, i % 2 ? 0xd7ac79 : 0xdfb886);
      for (const side of [-half, half]) {
        const a = across(line, i, side), b = across(line, i + 1, side);
        trim.quad(a, b, across(line, i + 1, side, -.16), across(line, i, side, -.16), 0x975e3e);
        if (i % 4 === 0) {
          const depth = a[1] - ground(a[0], a[2]);
          if (depth > .26) trim.column([a[0], a[1] - depth / 2, a[2]], .13, .18, depth + .1, 0x805638, 6);
        }
      }
    }
  }
  path(coastPath);
  path([[coastal[8][0], coastal[8][2]], [pier[0], pier[2]]], 2.6, pier[1]);
  path([[saltDoor[0], saltDoor[2]], [-115, saltDoor[2]], [-115, 520], [-42, 520], [20, 480]], 2.2, SEA + 1.5);
  path([[saltDoor[0], saltDoor[2]], [-270, saltDoor[2]]], 2.2, SEA + 1.5);
  path([[-150, 460], [-24, 460], [48, 412]], 2.4, SEA + 1.5);
  path([[hotel.x, hotel.z + 45], [48, 350], [88, 350]], 2.4, SEA + 1.5);
  path([[118, 452], [88, 452], [48, 420]], 2.2, SEA + 1.5);
  path([[lighthouseOutpost[0], lighthouseOutpost[2]], [beacon[0], beacon[2]]], 2.1, SEA + 1.5);
  path([[coastal[5][0], coastal[5][2]], [-232, 610]], 2.4, SEA + 1.5);
  // 度假核心环线与 layout.villas 使用同一套紧凑坐标。
  const arc: Point[] = [];
  for (let i = 0; i <= 160; i++) {
    const a = i * Math.PI / 72;
    arc.push([lagoon.x + 148 * Math.cos(a), lagoon.z + 146 * Math.sin(a)]);
  }
  path(arc, 2.2, SEA + 1.5);
  // 每组水屋的短桥都沿椭圆径向接到主环，桥面与入户平台共高。
  for (const [x, z] of villas) {
    const angle = Math.atan2((z - lagoon.z) / 146, (x - lagoon.x) / 148);
    const start: Point = [lagoon.x + 148 * Math.cos(angle), lagoon.z + 146 * Math.sin(angle)];
    const yaw = Math.atan2(x - lagoon.x, z - lagoon.z);
    const end: Point = [x - 6.96 * Math.sin(yaw), z - 6.96 * Math.cos(yaw)];
    path([start, end], 1.25, SEA + 1.5);
  }
  walks.mount(ctx, '白沙湾·岸径与内湾栈桥', true);
  submerge(trim.mount(ctx, '白沙湾·栈道侧板和支柱'), surf);
}
