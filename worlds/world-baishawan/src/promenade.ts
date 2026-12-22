import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import {
  Batch,
  Finish,
  type Point,
  bronze,
  ebony,
  timber,
  teak,
  ivory,
  iron,
  sides,
  type materials,
} from './craft';
import pier from './pier.json';
import { gridCell } from './geometry';
import { seaLevel } from './survey';

export const platform = seaLevel + 2.55;
const path = pier.bridge;
const stations = [0];
for (let i = 1; i < path.length; i++) {
  stations.push(stations[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
}
const length = stations[stations.length - 1];

export function section(s: number) {
  const i = gridCell(stations, s);
  const a = path[i],
    b = path[i + 1];
  const t = (s - stations[i]) / (stations[i + 1] - stations[i]);
  const x = THREE.MathUtils.lerp(a[0], b[0], t);
  const z = -THREE.MathUtils.lerp(a[1], b[1], t);
  const y = seaLevel + (s === 196 ? 2.88 : THREE.MathUtils.lerp(pier.bridgeZ[i], pier.bridgeZ[i + 1], t));
  const angle = (k: number) => {
    const p = path[Math.max(0, k - 1)],
      q = path[Math.min(path.length - 1, k + 1)];
    return Math.atan2(q[0] - p[0], q[1] - p[1]);
  };
  const start = angle(i),
    end = angle(i + 1);
  const heading = start + t * Math.atan2(Math.sin(end - start), Math.cos(end - start));
  const point = (offset: number, rise = 0): Point => [
    x + offset * Math.cos(heading),
    y + rise,
    z + offset * Math.sin(heading),
  ];
  return { x, y, z, heading, point };
}

// 仅在栈道内侧保存落水点，防止跳出围栏后把空中的坐标存为安全位置。
export function onPromenade(x: number, y: number, z: number) {
  if (x > -28 || z > -3 || y < seaLevel + 0.3) return false;
  return path.some(
    ([px, py], i) =>
      Math.abs(px - x) < 1.22 &&
      Math.abs(py + z) < 1.22 &&
      (px - x) ** 2 + (py + z) ** 2 < 1.22 ** 2 &&
      Math.abs(y - seaLevel - pier.bridgeZ[i]) < 0.047,
  );
}

export function rail(batch: Batch, a: Point, b: Point) {
  const [x, y, z] = a,
    [u, v, w] = b;
  const d = Math.hypot(u - x, w - z);
  batch.beam([x, y + 1.06, z], [u, v + 1.06, w], 0.051, timber);
  for (const h of [0.23, 0.46, 0.69, 0.92]) {
    batch.beam([x, y + h, z], [u, v + h, w], 0.011, bronze, Finish.Brass);
  }
  batch.panel([x, y + 0.54, z], [0.105, 1.08, 0.105], ebony);
  batch.panel([x, y + 0.08, z], [0.14, 0.16, 0.14], iron, Finish.Brass);
  batch.panel([x, y + 1.08, z], [0.135, 0.055, 0.135], bronze, Finish.Brass);
  batch.block(
    [(x + u) / 2, (y + v) / 2 + 0.55, (z + w) / 2],
    [0.11, 1.11, d + 0.025],
    Math.atan2(u - x, w - z),
  );
}

export function pile(batch: Batch, x: number, y: number, z: number, base = -2.4) {
  const h = y - base;
  batch.turn(
    [x, base, z],
    [
      [0.205, 0],
      [0.21, h - 0.6],
      [0.21, h - 0.1],
      [0.229, h - 0.09],
      [0.229, h],
      [0, h],
    ],
    0x5a392c,
    Finish.Wood,
    12,
  );
  for (const rise of [-0.48, -0.22]) {
    batch.turn(
      [x, y + rise, z],
      [
        [0.21, 0],
        [0.224, 0.005],
        [0.224, 0.055],
        [0.21, 0.063],
      ],
      iron,
      Finish.Brass,
      12,
    );
  }
  batch.ctx.physics.addStaticCylinder(batch.world([x, base + h / 2, z]), h / 2, 0.225);
}

export function promenade(ctx: WorldRuntimeContext, looks: ReturnType<typeof materials>) {
  const board = new Batch(ctx);
  const deck: number[] = [],
    faces: number[] = [];
  const samples = [...stations, 196].sort((a, b) => a - b);
  for (const [index, s] of samples.entries()) {
    const { point } = section(s);
    const current = [point(-1.95), point(1.95), point(1.95, -0.32), point(-1.95, -0.32)];
    const k = deck.length / 3;
    for (const p of current) deck.push(...p);
    if (!index) continue;
    const prev = samples[index - 1];
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      const a = deck.slice((k - 4 + i) * 3, (k - 3 + i) * 3) as Point;
      const b = deck.slice((k - 4 + next) * 3, (k - 3 + next) * 3) as Point;
      faces.push(k - 4 + i, k - 4 + next, k + next, k - 4 + i, k + next, k + i);
      if (i === 0) {
        board.face(a, b, current[1], current[0], 0xdec19a, Finish.Deck, [
          [0, prev],
          [3.9, prev],
          [3.9, s],
          [0, s],
        ]);
      } else board.face(a, b, current[next], current[i], i === 2 ? ebony : timber);
    }
  }
  ctx.physics.addTerrain(new Float32Array(deck), new Uint32Array(faces));
  for (const s of pier.bridgePiers) {
    const { point } = section(s);
    for (const side of sides) pile(board, ...point(side * 1.36, -0.32));
    board.beam(point(-1.87, -0.405), point(1.87, -0.405), 0.09, ebony);
    board.block(point(0, -0.405), [3.74, 0.18, 0.18], -section(s).heading);
  }
  // 每侧独立投影门桥方向，栏柱精确落到断口两端，另一侧扶手连续。
  for (const side of sides) {
    const gates = pier.huts.filter(({ station, front }) => {
      const { heading } = section(station);
      return side * (front[0] * Math.cos(heading) - front[1] * Math.sin(heading)) > 0;
    });
    let first = 0;
    for (const last of [...gates.map((h) => h.station - 1.48), length]) {
      const n = Math.ceil((last - first) / 1.44);
      const at = (i: number) => section(first + (i * (last - first)) / n).point(side * 1.87);
      for (let i = 0; i < n; i++) {
        const a = at(i);
        rail(board, a, at(i + 1));
        if (i % 4 === 0 || i === n - 1) {
          board.panel([a[0], a[1] + 1.17, a[2]], [0.108, 0.16, 0.108], 0xffce82, Finish.Lamp);
          board.panel([a[0], a[1] + 1.27, a[2]], [0.157, 0.043, 0.157], iron, Finish.Brass);
        }
      }
      const [x, y, z] = at(n);
      board.panel([x, y + 0.55, z], [0.116, 1.1, 0.116], ebony);
      first = last + 2.96;
    }
  }
  for (const s of [1.25, length - 1.25]) {
    const { point, heading } = section(s);
    const entry = new Batch(ctx, point(1.85), -heading);
    entry.sign([0, 1.57, s < 2 ? 0.13 : -0.13], 1.24, '听海水屋', s < 2 ? 1 : -1);
    entry.panel([0, 0.84, 0], [0.14, 1.68, 0.14], timber);
    board.append(entry);
  }
  board.mount('听海弧桥', looks.solid);
}
