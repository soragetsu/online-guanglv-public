import { sheer } from './sheer';
import { cushion, finishWood, glassPane, woodGrain } from './house-finish';
import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import { Shapes } from './geometry';
import { SEA, villas } from './layout';

export const ROOM_IDS = ['S01', 'S02', 'S03', 'S04', 'S05', 'E01', 'E02', 'E03', 'E04', 'E05', 'W01', 'W02', 'W03', 'W04', 'W05', 'N01', 'N02', 'N03', 'N04', 'N05'] as const;
export type RoomId = (typeof ROOM_IDS)[number];
export type WaterHouseRoom = { id: RoomId; x: number; z: number; yaw: number; kind?: 'glass' | 'honeymoon' | 'sunset' };
const rawRooms: Omit<WaterHouseRoom, 'yaw'>[] = [
  ...villas.slice(0, 5).map(([x, z], index) => ({ id: ROOM_IDS[index], x, z })),
  ...([5, 6, 7, 8, 9] as const).map((index, i) => ({ id: ROOM_IDS[5 + i], x: villas[index][0], z: villas[index][1] })),
  ...([10, 11, 12, 13, 14] as const).map((index, i) => ({ id: ROOM_IDS[10 + i], x: villas[index][0], z: villas[index][1], kind: 'sunset' as const })),
  ...([15, 16, 17, 18, 19] as const).map((index, i) => ({ id: ROOM_IDS[15 + i], x: villas[index][0], z: villas[index][1] })),
];
// 每组入口朝向公共平台，露台和下水梯朝向泻湖外缘。房屋朝向由组别契约固定，
// 不再根据中心点猜测，避免东、西、北组出现入口反向。
export const waterHouseRooms: WaterHouseRoom[] = rawRooms.map(room => ({
  ...room,
  yaw: room.id[0] === 'S' ? 0 : room.id[0] === 'E' ? Math.PI / 2 : room.id[0] === 'N' ? Math.PI : -Math.PI / 2,
}));
// 保留 S03 坐标导出，供既有世界安全点和联测脚本兼容。
export const [roomX, roomZ] = villas[2];
export const deck = SEA + 1.5;
export function localToWorld(room: WaterHouseRoom, x: number, y: number, z: number): Vec3Tuple {
  const sin = Math.sin(room.yaw), cos = Math.cos(room.yaw);
  return [room.x + cos * x + sin * z, deck + y, room.z - sin * x + cos * z];
}
export function worldToLocal(room: WaterHouseRoom, x: number, z: number): [number, number] {
  const sin = Math.sin(room.yaw), cos = Math.cos(room.yaw);
  const dx = x - room.x, dz = z - room.z;
  return [cos * dx - sin * dz, sin * dx + cos * dz];
}
export const ladderLanding = (room: WaterHouseRoom = waterHouseRooms[2]): Vec3Tuple => localToWorld(room, 5.42, .1, 6.15);
const timber = 0x693826,
  honey = 0xb87843,
  ivory = 0xffedd1;
const sides = [-1, 1];

// 每簇叶片沿中脉折成两面，叶尖向外垂落。
function foliage(batch: Shapes, center: Vec3Tuple, scale: number, angle: number) {
  const [x, y, z] = center;
  for (let i = 0; i < 11; i++) {
    const a = angle + i * 2.4;
    const spread = 0.19 + 0.045 * (i % 6);
    const h = 0.82 - spread + 0.08 * Math.sin(a);
    const leaf = (r: number, side: number, up: number): Vec3Tuple => [
      x + scale * (r * Math.cos(a) - side * Math.sin(a)),
      y + up * scale,
      z + scale * (r * Math.sin(a) + side * Math.cos(a)),
    ];
    const tip = leaf(spread, 0, h - 0.18);
    const mid = leaf(spread * 0.48, 0, h);
    for (const side of sides) {
      const edge = leaf(spread * 0.61, side * 0.084, h - 0.066);
      const lower = leaf(spread * 0.24, side * 0.065, h * 0.63);
      const color = side > 0 ? (i % 2 ? 0x9aaa54 : 0x549465) : i % 2 ? 0x486c39 : 0x367a55;
      batch.quad(center, lower, edge, mid, color);
      batch.triangle(mid, edge, tip, color);
    }
  }
}

export function buildSouth(ctx: WorldRuntimeContext, lights: Shapes, targets = villas.slice(0, 5), groupRooms = waterHouseRooms.slice(0, 5), label = '听海南组', sharedGrain?: THREE.Texture) {
  const grain = sharedGrain ?? woodGrain();
  const shell = new Shapes();
  const tiles = new Shapes();
  const windows = new Shapes();
  for (const [index, [x, z]] of targets.entries()) {
    const room = groupRooms[index] ?? waterHouseRooms[index];
    const sample = room.id === 'S03';
    const yaw = room.yaw;
    const sin = Math.sin(yaw),
      cos = Math.cos(yaw);
    const p = (u: number, h: number, v: number): Vec3Tuple => localToWorld(room, u, h, v);
    const box = (u: number, h: number, v: number, w: number, a: number, d: number, color: number) =>
      shell.box(p(u, h, v), [w, a, d], color, yaw);
    const wall = (u: number, v: number, w: number, d: number) =>
      ctx.physics.addStaticBox(p(u, 1.65, v), [w / 2, 1.65, d / 2], yaw);
    ctx.physics.addStaticBox(p(0, -0.19, 0), [6.5, 0.19, 7], yaw);
    if (!sample) wall(0, -0.25, 10, 9.5);
    // 中间留出 2.6 × 2.4 米透明地板，整块承重碰撞与木板齐平。
    if (sample) {
      box(0, -0.14, -3.4, 13, 0.24, 7.2, 0x563b2e);
      box(0, -0.14, 4.8, 13, 0.24, 4.4, 0x563b2e);
      for (const side of sides) box(side * 3.9, -0.14, 1.4, 5.2, 0.24, 2.4, 0x563b2e);
    } else box(0, -0.14, 0, 13, 0.24, 14, 0x563b2e);
    for (let i = 0; i < 70; i++) {
      const v = -6.9 + i * 0.2;
      const cut = sample && v > 0.2 && v < 2.6;
      const tint = [0xb58057, 0xa77650, 0xb58159, 0xb99068, 0xb5845d, 0xa97250, 0xbc895d];
      // 按行错开板缝，玻璃洞口分别裁切两侧板材。
      for (let j = 0; j < 5; j++) {
        const left = -6.5 - ((i * 7) % 11) * 0.27 + j * 3.36;
        const color = tint[(i * 5 + j * 3 + Math.floor(i / 4)) % tint.length];
        const plank = (start: number, end: number) => {
          const a = Math.max(start, left),
            b = Math.min(end, left + 3.36);
          if (b - a > 0.01)
            shell.quad(
              p(a, 0, v - 0.098),
              p(a, 0, v + 0.098),
              p(b - 0.004, 0, v + 0.098),
              p(b - 0.004, 0, v - 0.098),
              color,
            );
        };
        if (cut) {
          plank(-6.5, -1.3);
          plank(1.3, 6.5);
        } else plank(-6.5, 6.5);
      }
    }
    for (const s of sides) {
      // 卷曲屋面按脊线和檐线分别放样，檐口下包一条深色封边。
      const roof = (i: number, j: number, drop = 0) => {
        const t = i / 12,
          f = j / 8 - 1;
        const ridge = 6.05 + 2.65 * f * f;
        const eave = 3.05 + 0.5 * f * f;
        return p(
          s * 6.15 * t,
          THREE.MathUtils.lerp(ridge, eave, t) - 0.42 * Math.sin(t * Math.PI) - drop,
          f * (7.3 - 1.3 * t),
        );
      };
      for (let i = 0; i < 12; i++) {
        for (let j = 0; j < 16; j++) {
          // 瓦面分层搭接，檐底单独封木，室内能看到下方的椽条。
          shell.quad(
            roof(i, j, 0.14),
            roof(i + 1, j, 0.14),
            roof(i + 1, j + 1, 0.14),
            roof(i, j + 1, 0.14),
            0x754d34,
          );
          for (let k = 0; k < 3; k++) {
            const u = i + k / 3,
              next = u + 1 / 3;
            const color = [0x994f3f, 0x874437, 0x95503c, 0xa05b42, 0x904738][(j * 7 + i * 3 + k) % 5];
            tiles.quad(roof(u, j, 0.044), roof(next, j), roof(next, j + 1), roof(u, j + 1, 0.044), color);
            tiles.quad(roof(next, j), roof(next, j, 0.046), roof(next, j + 1, 0.046), roof(next, j + 1), 0x542d25);
          }
          if (j % 2 === 0)
            shell.quad(
              roof(i, j, 0.22),
              roof(i + 1, j, 0.22),
              roof(i + 1, j + 0.13, 0.22),
              roof(i, j + 0.13, 0.22),
              timber,
            );
          if (i === 11) shell.quad(roof(12, j), roof(12, j + 1), roof(12, j + 1, 0.18), roof(12, j, 0.18), timber);
        }
        for (const j of [0, 16])
          shell.quad(roof(i, j), roof(i + 1, j), roof(i + 1, j, 0.19), roof(i, j, 0.19), timber);
      }
      if (sample) for (let i = 0; i < 37; i++) box(s * 4.86, 1.58, -4.84 + i * 0.255, 0.03, 3.16, 0.016, 0x745039);
      box(s * 4.95, 1.7, -0.25, 0.16, 3.4, 9.5, 0xc09c79);
      box(s * 3.05, 1.72, -5, 3.9, 3.44, 0.2, 0xc19972);
      if (sample) {
        wall(s * 4.95, -0.25, 0.16, 9.5);
        wall(s * 3.05, -5, 3.9, 0.2);
      }
      for (let j = 0; j < 20; j++) box(s * (1.18 + j * 0.195), 1.7, -5.12, 0.036, 3.4, 0.055, 0x876045);
      for (const v of [-6.5, -2, 3.2, 6.5]) shell.column(p(s * 5.55, -3, v), 0.2, 0.26, 5.7, timber, 8);
      for (const v of [-5, 0, 4.5]) box(s * 4.82, 1.72, v, 0.24, 3.44, 0.25, timber);
      box(s * 2.8, 1.49, -6.52, 0.19, 2.98, 0.19, timber);
      box(s * 1.11, 1.36, -5.2, 0.14, 2.72, 0.22, timber);
      lights.box(p(s * 1.62, 1.69, -5.28), [0.19, 0.49, 0.19], 0xffce76, yaw);
      for (const h of [1.41, 1.96]) box(s * 1.62, h, -5.28, 0.26, 0.08, 0.24, timber);
      if (!sample) box(s * 0.53, 1.3, -5, 1.07, 2.6, 0.1, 0x365156);
      for (let j = 0; j < 15; j++) {
        const v = -7.3 - j * 0.7;
        foliage(shell, p(s * 1.36, 0.25, v), 1.22 + 0.28 * Math.sin(j * 2.7), j + s);
        if (j % 5 === 0) {
          box(s * 1.27, 0.52, v, 0.15, 1.04, 0.15, timber);
          box(s * 1.27, 1.185, v, 0.22, 0.048, 0.22, timber);
          box(s * 1.27, 1.013, v, 0.21, 0.04, 0.21, honey);
          lights.box(p(s * 1.27, 1.09, v), [0.17, 0.15, 0.17], 0xffd489, yaw);
        }
      }
      box(s * 1.34, 0.14, -12.25, 0.38, 0.28, 10.6, timber);
      box(s * 5.94, 0.31, -0.3, 0.98, 0.62, 11.9, 0x89533b);
      for (let j = 0; j < 14; j++)
        foliage(shell, p(s * 5.94, 0.58, j * 0.84 - 5.7), 1.8 + 0.4 * Math.cos(j * 1.9), j);
    }
    for (const s of sides) {
      for (const h of [1.51, 1.86]) box(s * 1.62, h, -5.28, 0.21, 0.025, 0.21, timber);
      for (let j = 0; j < 8; j++) box(s * 2.79, 0.44, -6.46 + j * 0.17, 0.075, 0.88, 0.075, timber);
      box(s * 2.79, 0.91, -5.87, 0.12, 0.08, 1.43, honey);
      box(s * 2.8, 0.14, -6.52, 0.31, 0.28, 0.31, 0x54372b);
    }
    box(0, 2.71, -5.15, 2.4, 0.18, 0.36, timber);
    box(0, 2.97, -5, 2.2, 0.65, 0.18, honey);
    box(0, 3, -5.95, 6.25, 0.16, 2.35, timber);
    box(0, 3.11, -5.95, 6.36, 0.07, 2.43, 0xdf9e5c);
    for (const v of [-5, 4.5]) {
      box(0, 3.29, v, 10, 0.54, 0.28, timber);
      // 山墙收进曲檐内侧，防止窗光从背坡穿出。
      windows.triangle(p(-4.32, 3.55, v), p(4.32, 3.55, v), p(0, 6.78, v), 0xffb962);
      for (let j = 0; j < 16; j++) box(0, 3.61 + j * 0.20, v - 0.04, 8.65 - j * 0.54, 0.13, 0.26, timber);
    }
    if (!sample) box(0, 1.54, 4.5, 9.8, 3.08, 0.18, 0x375959);
  }
  finishWood(ctx, shell.mount(ctx, `${label}·燕尾脊与木栈台`, false, false, true), grain);
  const roof = tiles.mount(ctx, `${label}·陶瓦`);
  if (roof.material instanceof THREE.MeshLambertMaterial) roof.material.emissive.setHex(0x230e0a);
  return { grain, windows: windows.mount(ctx, `${label}·山墙窗`, false, true) };
}

export function furnish(ctx: WorldRuntimeContext, grain: THREE.Texture, room: WaterHouseRoom = waterHouseRooms[2]) {
  const interior = new Shapes();
  const p = (x: number, y: number, z: number): Vec3Tuple => localToWorld(room, x, y, z);
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, solid = false) {
    interior.box(p(x, y, z), [w, h, d], color);
    if (solid) ctx.physics.addStaticBox(p(x, y, z), [w / 2, h / 2, d / 2], room.yaw);
  }
  box(0, 0.01, -5, 2.2, 0.02, 0.14, 0xb39868);
  box(-3.25, 0.27, 0.65, 2.55, 0.54, 2.45, timber, true);
  cushion(interior, p(-3.25, 0.59, 0.65), [2.62, 0.24, 2.49], ivory);
  cushion(interior, p(-3.25, 0.705, 0.95), [2.68, 0.095, 1.98], 0xfaf4e8);
  cushion(interior, p(-3.25, 0.77, 0.08), [2.67, 0.105, 0.29], 0xe6d8c3);
  for (const z of [1.21, 1.57]) box(-3.25, 0.815, z, 2.62, 0.012, 0.027, 0xd1ad74);
  cushion(interior, p(-3.25, 0.775, 1.39), [2.7, 0.072, 0.54], 0x356d70);
  box(-3.25, 0.65, -0.63, 2.72, 1.3, 0.13, honey);
  for (const s of sides) {
    cushion(interior, p(-3.25 + s * 0.61, 0.83, -0.27), [1.12, 0.25, 0.57], 0xfff8ea, true);
    cushion(interior, p(-3.25 + s * 0.62, 0.97, -0.41), [0.84, 0.39, 0.31], 0xf1ddbc, true);
    cushion(interior, p(-3.25 + s * 0.56, 0.95, -0.13), [0.59, 0.38, 0.2], 0x528481, true);
    box(-3.25 + s * 1.14, 1.52, -0.44, 0.36, 0.024, 0.37, 0xb08b5b);
    box(-3.25 + s * 1.13, 1.3, -0.57, 0.07, 0.51, 0.16, 0xa06a33);
    interior.column(p(-3.25 + s * 1.13, 1.5, -0.43), 0.13, 0.2, 0.32, ivory);
    box(s * 1.32, 0.017, 1.4, 0.08, 0.034, 2.55, 0xd2ab71);
    box(0, 0.017, 1.4 + s * 1.23, 2.72, 0.034, 0.08, 0xd2ab71);
    ctx.physics.addStaticBox(p(s * 3.28, 0.21, 5.71), [0.555, 0.21, 0.98], room.yaw);
    box(s * 3.28, 0.36, 5.71, 1.13, 0.12, 1.96, timber);
    for (const end of sides) {
      box(s * 3.28, 0.19, 5.71 + end * 0.79, 1, 0.38, 0.13, timber);
      box(s * 3.28 + end * 0.55, 0.32, 5.71, 0.055, 0.18, 1.96, honey);
    }
    cushion(interior, p(s * 3.28, 0.49, 5.71), [1.12, 0.18, 1.98], ivory);
    cushion(interior, p(s * 3.28, 0.69, 5.01), [0.99, 0.24, 0.53], 0x397677, true);
    cushion(interior, p(s * 3.28, 0.586, 6.09), [1.13, 0.038, 0.42], 0xdba665);
    for (const dz of [-0.15, 0.15]) box(s * 3.28, 0.608, 6.09 + dz, 1.12, 0.009, 0.023, ivory);
    box(5.42 + s * 0.38, -0.62, 7.14, 0.09, 3.24, 0.1, honey);
    box(s * 2.69, 1.52, 4.5, 0.09, 3.04, 0.12, timber, true);
    box(s * 6.38, 0.51, 5.7, 0.09, 1.02, 2.6, timber, true);
  }
  // S03 的下水梯同时具备可见踏步、双侧扶手和逐级碰撞。
  // 交互动画会沿这些踏步连续下降，碰撞体保留给正常靠近、回梯和落水恢复使用。
  for (let j = 0; j < 9; j++) {
    const stepY = 0.16 - j * 0.29;
    box(5.42, stepY, 7.13, 0.8, 0.09, 0.16, honey);
    if (room.id === 'S03') {
      ctx.physics.addStaticBox(p(5.42, stepY - 0.035, 7.13), [0.4, 0.045, 0.08], room.yaw);
    }
  }
  if (room.id === 'S03') {
    for (const side of sides) {
      // 扶手沿梯段向水面下倾，保持 0.76 米净宽。
      const railX = 5.42 + side * 0.38;
      box(railX, 0.78, 7.14, 0.075, 0.075, 2.6, honey);
      ctx.physics.addStaticBox(p(railX, 0.78, 7.14), [0.0375, 0.0375, 1.3], room.yaw);
    }
  }
  const honeymoon = room.id === 'E02' || room.id === 'E04' || room.id === 'N02' || room.id === 'N04';
  const sunset = room.kind === 'sunset';
  if (sunset) {
    box(0, 0.08, 6.55, 11.6, 0.16, 3.1, 0x694936, true);
    box(0, -0.02, 6.55, 5.1, 0.34, 1.55, 0x5a3b31, true);
    cushion(interior, p(0, 0.18, 6.55), [4.85, 0.22, 1.42], 0xc28d72);
    cushion(interior, p(0, 0.48, 7.08), [4.85, 0.62, 0.28], 0xb87562, true);
    for (const side of sides) box(side * 2.45, 0.34, 6.55, 0.16, 0.68, 1.58, 0x704838, true);
    box(0, 0.36, 8.04, 10.8, 0.08, 0.12, 0x8d6a52, true);
  }
  if (honeymoon) {
    // 双人网床以四柱、下垂网面和暖色纱幔形成清晰轮廓，保留床下水面视线。
    for (const xx of [-4.8, -1.7]) for (const zz of [-1.8, 2.2]) {
      box(xx, 1.45, zz, 0.1, 2.9, 0.1, timber, true);
      box(xx, 2.82, zz, 0.12, 0.08, 0.12, honey);
    }
    box(-3.25, 1.08, 0.2, 3.25, 0.08, 4.15, 0xf2e7d2);
    for (const zz of [-1.8, 2.2]) box(-3.25, 1.36, zz, 3.25, 0.035, 0.05, 0xd6b58c);
    // 私池泡脚区放在右侧露台内，四周矮池沿便于辨识和到达。
    box(2.9, 0.18, -2.55, 3.2, 0.36, 1.75, 0x315f62, true);
    box(2.9, 0.39, -2.55, 2.86, 0.08, 1.42, 0x82c8c2);
    for (const xx of [1.42, 4.38]) box(xx, 0.48, -2.55, 0.12, 0.18, 1.65, 0xb47a4e);
  }
  box(-0.81, 0.87, 6.93, 11.24, 0.1, 0.1, timber, true);
  box(6.17, 0.87, 6.93, 0.5, 0.1, 0.1, timber, true);
  for (const s of sides) {
    box(s * 5.86, 0.58, 4.16, 1.21, 1.16, 0.29, timber, true);
    for (let i = 0; i < 4; i++) foliage(interior, p(s * (5.23 + i * 0.34), 1.14, 4.16), 1.32 + i * 0.31, i * 2);
  }
  for (let j = 0; j < 7; j++) box(-6.36 + j * 1.85, 0.44, 6.93, 0.08, 0.88, 0.08, timber);
  box(3, 0.46, -4.34, 2.85, 0.92, 0.8, honey, true);
  box(3, 0.98, -4.34, 2.97, 0.12, 0.91, ivory);
  box(3, 1.22, -4.32, 1.15, 0.36, 0.59, 0x397977);
  box(-3.26, 0.32, -3.32, 2.49, 0.64, 1.48, ivory, true);
  box(-3.26, 0.65, -3.32, 2.18, 0.02, 1.16, 0x86c4bd);
  box(-3.26, 1, -4.48, 3.2, 2, 0.13, timber);
  interior.column(p(3, 0.51, 0.3), 0.81, 0.81, 0.1, honey, 24);
  interior.column(p(3, 0.23, 0.3), 0.32, 0.44, 0.46, timber);
  ctx.physics.addStaticBox(p(3, 0.28, 0.3), [0.65, 0.28, 0.65], room.yaw);
  for (const x of [2.65, 3.35]) interior.column(p(x, 0.64, 0.26), 0.12, 0.08, 0.16, ivory);
  for (let i = 0; i < 19; i++) box(-4.52 + i * 0.141, 0.75, -0.71, 0.1, 1.38, 0.07, 0x845437);
  finishWood(ctx, interior.mount(ctx, `${room.id}·${honeymoon ? '蜜月房·网床与私池' : '玻璃海景房'}`, false, false, true), grain);
  const pane = glassPane(ctx);
  pane.rotation.x = -Math.PI / 2;
  pane.position.set(...p(0, 0.012, 1.4));
  pane.renderOrder = 2;
  ctx.scene.add(pane);
  const sign = document.createElement('canvas');
  sign.width = 384;
  sign.height = 128;
  const pen = sign.getContext('2d')!;
  pen.fillStyle = '#442719';
  pen.fillRect(0, 0, 384, 128);
  pen.fillStyle = '#ffe3aa';
  pen.font = 'bold 68px sans-serif';
  pen.fillText(`听海 ${room.id}`, 42, 89);
  const map = new THREE.CanvasTexture(sign);
  map.colorSpace = THREE.SRGBColorSpace;
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.37), new THREE.MeshBasicMaterial({ map }));
  plaque.rotation.y = Math.PI;
  plaque.position.set(...p(-2.37, 1.61, -5.18));
  ctx.scene.add(plaque);
  const leaves = sides.map((s) => {
    const door = new Shapes();
    door.box(p(s * 0.535, 1.3, -5.04), [1.07, 2.6, 0.09], timber);
    door.box(p(s * 0.55, 1.38, -5.04), [0.89, 2.19, 0.11], 0x3f6060);
    for (const h of [0.47, 2.15]) door.box(p(s * 0.55, h, -5.04), [0.94, 0.041, 0.14], timber);
    door.box(p(s * 0.12, 1.19, -5.04), [0.055, 0.46, 0.22], 0xffca72);
    const cloth = sheer(ctx,s,p(0,0,4.37));
    const panel = door.mount(ctx, '移门');
    finishWood(ctx, panel, grain);

    return { s, cloth, door: panel };
  });
  // 门洞保留可通行净宽，交互门扇只负责视觉动画。旧版碰撞盒覆盖整个门洞，
  // 玩家必须先被系统识别为“已入住”才能进门，造成入口自锁。
  const doorBlock = ctx.physics.addStaticBox(p(0, 1.32, -5), [1.1, 1.32, 0.08], room.yaw);
  doorBlock.setEnabled(false);
  const curtainBlock = ctx.physics.addStaticBox(p(0, 1.5, 4.37), [4.85, 1.5, 0.06], room.yaw);
  const lamp = new THREE.PointLight(0xffbe7c, 0, 10, 1.55);
  lamp.position.set(...p(-1.6, 2.84, 0));
  ctx.scene.add(lamp);
  return { leaves, doorBlock, curtainBlock, lamp, map };
}
