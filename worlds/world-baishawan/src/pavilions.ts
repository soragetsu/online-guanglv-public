import type { WorldRuntimeContext } from '@guanglv/engine-core';
import {
  Batch,
  Finish,
  type Point,
  type materials,
  bronze,
  ebony,
  iron,
  ivory,
  jade,
  stone,
  teak,
  timber,
  sides,
} from './craft';
import { cushion, daybed, lantern, plant, shade, table } from './interiors';
import { plan, seaLevel } from './survey';
import pier from './pier.json';

const pearl = 0xfbf9ef;
const seaGlass = 0x255065;

// 以四段圆弧与切线扫出挑板，顶盖可在内圈留出真正的天窗。
function cornice(
  b: Batch,
  x: number,
  z: number,
  y: number,
  w: number,
  d: number,
  r: number,
  depth: number,
  hole = 0,
) {
  const ring: Point[] = [];
  for (let corner = 0; corner < 4; corner++) {
    const cx = x + (corner === 0 || corner === 3 ? 1 : -1) * (w / 2 - r);
    const cz = z + (corner < 2 ? 1 : -1) * (d / 2 - r);
    for (let i = 0; i <= 12; i++) {
      const a = ((corner + i / 12) * Math.PI) / 2;
      ring.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
    }
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      c = ring[(i + 1) % ring.length];
    const inset = (p: Point, h: number): Point => [x + (p[0] - x) * hole, h, z + (p[2] - z) * hole];
    const down = (p: Point): Point => [p[0], y - depth, p[2]];
    b.face(a, c, down(c), down(a), pearl, Finish.Stone);
    b.face(c, a, inset(a, y), inset(c, y), pearl, Finish.Stone);
    b.face(down(a), down(c), inset(c, y - depth), inset(a, y - depth), ivory, Finish.Stone);
    if (hole)
      b.face(inset(c, y), inset(a, y), inset(a, y - depth), inset(c, y - depth), bronze, Finish.Brass);
  }
}

// 池面着色按池心投影方砖，沿池边收一圈溢水沟。盐疗池由活动模块接管水深。
function pool(b: Batch, rect: number[], inside: boolean) {
  const [a, back, c, front] = rect;
  const x = (a + c) / 2,
    z = -(front + back) / 2,
    w = c - a,
    d = front - back;
  const edge = inside ? 0x364846 : 0xe9e0cc;
  b.indoor = inside ? 1 : 0;
  b.surface(
    1,
    1,
    (u, v) => [x + (u - 0.5) * w, 0.064, z + (v - 0.5) * d],
    jade,
    Finish.Water,
    (u, v) => [(u - 0.5) * w, (v - 0.5) * d],
  );
  for (const hand of sides) {
    b.panel([x + hand * (w / 2 + 0.21), 0.057, z], [0.42, 0.095, d + 0.84], edge, Finish.Tile);
    b.panel([x, 0.057, z + hand * (d / 2 + 0.21)], [w, 0.095, 0.42], edge, Finish.Tile);
    b.panel([x + hand * (w / 2 + 0.49), 0.047, z], [0.044, 0.025, d + 1], bronze, Finish.Brass);
    for (let i = 0; i < 8; i++)
      b.panel(
        [x + hand * (w / 2 - 0.012), 0.082, z + ((i - 3.5) * d) / 8],
        [0.033, 0.032, 0.5],
        0x93eee3,
        Finish.Lamp,
      );
    for (const off of [-0.32, 0.32]) {
      const pz = z + hand * (d / 2 - 1.53) + off;
      b.surface(
        22,
        8,
        (u, v) => {
          const a = u * Math.PI,
            r = 0.55 + 0.033 * Math.sin(2 * Math.PI * v);
          return [
            x + hand * (w / 2 + 0.12 + r * Math.cos(a)),
            0.09 + 0.76 * Math.sin(a),
            pz + 0.033 * Math.cos(2 * Math.PI * v),
          ];
        },
        0xbebbb4,
        Finish.Brass,
      );
    }
  }
  // 酒店长池保留原约束，盐疗池四边都可涉水。
  if (!inside) b.block([x, 0.405, z], [w - 0.07, 0.73, d - 0.07]);
}

function parasol(b: Batch, x: number, z: number) {
  b.turn(
    [x, 0, z],
    [
      [0.32, 0],
      [0.34, 0.14],
      [0.26, 0.22],
      [0.05, 0.26],
      [0.042, 2.96],
      [0, 3.01],
    ],
    timber,
    Finish.Wood,
  );
  for (let i = 0; i < 10; i++) {
    b.surface(
      6,
      8,
      (u, v) => {
        const a = ((i + u) * Math.PI) / 5,
          r = v * 1.66;
        return [
          x + r * Math.cos(a),
          2.94 - 0.46 * v - 0.105 * Math.sin(u * Math.PI) * v - 0.06 * v ** 5,
          z + r * Math.sin(a),
        ];
      },
      i % 2 ? ivory : stone,
      Finish.Linen,
    );
    const angle = (i * Math.PI) / 5;
    b.beam([x, 2.85, z], [x + 1.66 * Math.cos(angle), 2.38, z + 1.66 * Math.sin(angle)], 0.018, bronze);
  }
  b.block([x, 1.42, z], [0.11, 2.84, 0.11]);
}

function reception(b: Batch, glass: Batch, x: number, z: number, title: string) {
  b.panel([x, 1.69, z + 2.5], [8.3, 3.38, 0.32], ebony, Finish.Wood, true);
  for (let i = 0; i < 36; i++)
    b.panel([x + (i - 17.5) * 0.225, 1.69, z + 2.306], [0.104, 3.38, 0.084], timber);
  b.sign([x, 2.15, z + 2.196], 3.34, title, -1);
  b.panel([x, 0.56, z], [5.8, 1.08, 1.15], stone, Finish.Stone, true);
  for (let i = 0; i < 52; i++) b.panel([x + (i - 25.5) * 0.11, 0.57, z - 0.586], [0.053, 0.83, 0.068], teak);
  b.panel([x, 1.137, z], [6.04, 0.112, 1.28], ivory, Finish.Stone);
  b.panel([x, 0.134, z - 0.59], [5.8, 0.034, 0.043], 0xffc683, Finish.Lamp);
  for (const hand of sides) {
    b.panel([x + hand * 1.37, 1.36, z], [0.08, 0.36, 0.095], bronze, Finish.Brass);
    b.panel([x + hand * 1.37, 1.57, z], [0.64, 0.39, 0.041], iron, Finish.Brass);
    plant(b, [x + hand * 3.62, 0.033, z - 0.23], 1.26, jade);
    shade(glass, x + hand * 3.62, z - 0.23, 1.73, 1.62, 0.062);
  }
  shade(glass, x, z, 8.62, 2.53, 0.055);
}

function hotel(b: Batch, g: Batch) {
  const [west, back, east, front] = plan.hotel;
  const x = (west + east) / 2,
    z = -(front + back) / 2;
  const door = -68;
  cornice(b, x, z, 0.038, 60, 20, 4, 0.46);
  for (let level = 1; level <= 6; level++) {
    const top = level * 3.65;
    cornice(b, x, z, top, 60, 20, 4, 0.34);
    b.panel([x, top - 0.378, 46.45], [53, 0.096, 0.18], 0xffce89, Finish.Lamp);
    if (level === 6) continue;
    b.panel([x, top + 1.66, z], [54, 3.33, 14.86], seaGlass, Finish.Window);
    for (const h of sides) {
      const face = z + h * 7.46;
      b.panel([x, top + 1.54, face], [53, 0.062, 0.098], iron, Finish.Brass);
      for (let i = 0; i <= 52; i++) {
        const u = x - 26 + i;
        b.panel([u, top + 1.65, face], [0.062, 3.33, 0.132], iron, Finish.Brass);
        if (i % 4 === 0) {
          for (const offset of [-0.12, 0.12])
            b.panel([u + offset, top + 1.65, z + h * 8.36], [0.087, 3.33, 1.91], teak);
          b.panel([u, top + 1.65, z + h * 9.37], [0.25, 3.33, 0.11], timber);
        }
      }
      b.panel([x, top + 1.03, z + h * 9.56], [52.13, 0.07, 0.084], bronze, Finish.Brass);
      b.panel([x, top + 0.12, z + h * 9.56], [52.13, 0.08, 0.089], ebony);
      for (let j = 0; j <= 208; j++)
        b.panel([x + j * 0.25 - 26, top + 0.59, z + h * 9.56], [0.032, 0.97, 0.032], iron, Finish.Brass);
    }
    for (const hand of sides) {
      for (const end of sides)
        for (let i = 0; i < 16; i++) {
          const at = (k: number, h: number): Point => [
            x + hand * (26 + 3.56 * Math.cos((k * Math.PI) / 32)),
            top + h,
            z + end * (6 + 3.56 * Math.sin((k * Math.PI) / 32)),
          ];
          b.beam(at(i, 1.03), at(i + 1, 1.03), 0.038, bronze, Finish.Brass);
          b.beam(at(i, 0.02), at(i, 1.03), 0.021, iron);
        }
      b.panel([x + hand * 29.56, top + 1.03, z], [0.08, 0.066, 12], bronze, Finish.Brass);
      for (let j = 0; j < 48; j++)
        b.panel([x + hand * 29.56, top + 0.52, z - 6 + j * 0.25], [0.035, 1.03, 0.035], iron);
    }
  }
  b.block([x, 3.48, z], [58, 0.34, 18.6]);
  b.indoor = 1;
  b.panel([x, 0.044, 54], [55, 0.012, 16.9], 0xd5c2a4, Finish.Tile);
  for (const hand of sides) {
    b.panel([door + hand * 1.58, 0.052, 49.82], [0.074, 0.006, 8.48], bronze, Finish.Brass);
    for (const offset of [0.1, 0.22, 0.34])
      b.panel([door + hand * (1.58 + offset), 0.052, 49.82], [0.028, 0.006, 8.48], ebony);
  }
  for (let j = 0; j < 34; j++) {
    b.panel([-87, 3.259, 46 + j * 0.487], [54, 0.095, 0.104], timber);
    if (j % 6 === 1) b.panel([-87, 3.201, 46 + j * 0.487], [53.92, 0.025, 0.045], 0xffdfa1, Finish.Lamp);
  }
  for (const u of [-71, -65]) lantern(b, [u, 3.23, 52.1], 0.37, 0.39);
  b.panel([x, 1.66, 62.6], [55, 3.32, 0.32], timber, Finish.Deck, true);
  for (const hand of sides)
    b.panel([x + hand * 27.43, 1.66, z], [0.19, 3.32, 17.43], seaGlass, Finish.Window, true);
  for (let i = 0; i <= 27; i++) {
    const u = x - 27 + i * 2;
    if (u === door) continue;
    b.panel([u, 1.67, 45.48], [0.14, 3.35, 0.32], ebony);
    if (i === 27 || u === door - 2 || u === door) continue;
    g.face(
      [u, 0.04, 45.42],
      [u + 2, 0.04, 45.42],
      [u + 2, 3.32, 45.42],
      [u, 3.32, 45.42],
      seaGlass,
      Finish.Glass,
    );
    b.block([u + 1, 1.66, 45.42], [2, 3.32, 0.12]);
  }
  for (const h of sides) {
    b.panel([door + h * 2.1, 1.66, 44.61], [0.2, 3.32, 1.79], bronze, Finish.Brass, true);
    plant(b, [door + h * 3.37, 0.035, 44.7], 1.23);
  }
  b.panel([door, 3.21, 43.6], [7.4, 0.22, 3.86], teak, Finish.Wood, true);
  b.sign([door, 3.25, 41.63], 3.18, '广悦臻酒店', -1);
  reception(b, g, door, 54.5, '广悦臻酒店');
  for (const u of [-108, -96, -84]) {
    for (const p of [50, 58]) {
      lantern(b, [u, 3.31, p], 0.39, 0.56);
      table(b, u, p, 0.71);
      b.panel([u, 0.057, p], [5.06, 0.012, 4.8], 0xb9916f, Finish.Linen);
      for (const edge of sides)
        b.panel([u, 0.066, p + edge * 2.19], [4.64, 0.009, 0.065], jade, Finish.Linen);
      for (const side of sides) {
        b.panel([u + side * 1.8, 0.244, p], [0.89, 0.4, 3.83], teak, Finish.Wood, true);
        cushion(b, [u + side * 1.8, 0.56, p], [1, 0.29, 3.88], ivory);
        cushion(b, [u + side * 2.13, 0.92, p], [0.28, 0.88, 3.98], jade);
        for (const h of sides)
          cushion(b, [u + side * 1.79, 0.907, p + h * 1.49], [0.47, 0.51, 0.52], 0xe1a760);
        shade(g, u + side * 1.8, p, 2.04, 6.12, 0.077);
      }
    }
    plant(b, [u - 3.22, 0.038, 53.85], 1.43);
    for (const v of [47.8, 56.8]) b.panel([u + 4.56, 1.69, v], [0.46, 3.38, 0.46], timber, Finish.Wood, true);
  }
  b.indoor = 0;
  b.panel([-85, -0.13, 29.65], [24, 0.329, 28.75], stone, Finish.Tile, true);
  pool(b, plan.pool, false);
  for (const hand of sides) {
    const u = -85 + hand * 9.21;
    for (let j = 0; j < 13; j++)
      plant(b, [u + hand * 2.48, 0.018, 16.51 + j * 2.16], 1.15 + 0.24 * Math.sin(j * 2.1), stone);
    for (let i = 0; i < 4; i++) {
      const p = 19.14 + i * 6.32;
      parasol(b, u + hand * 1.21, p);
      for (const offset of sides) {
        daybed(b, u, p + offset * 1.32, 0xbaa37a, 1.26);
        shade(g, u, p + offset * 1.32, 2.42, 3.38, 0.05);
      }
      plant(b, [u + hand * 1.97, 0.05, p + 2.34], 1.32);
    }
  }
}

function spa(b: Batch, g: Batch) {
  const x = 100,
    z = 36;
  cornice(b, x, z, 0.036, 43, 31, 5, 0.56);
  cornice(b, x, z, 10.86, 47, 35, 6, 0.59, 0.55);
  // 六跨三角采光顶，池面反光与桁架在同一轴线上。
  g.panel([x, 10.45, z], [26.9, 0.045, 20.4], 0x82baba, Finish.Glass);
  for (let i = 0; i <= 6; i++) {
    const p = z + (i - 3) * 3.22;
    for (const hand of sides) {
      b.beam([x, 12.81, p], [x + hand * 14, 10.78, p], 0.136, ivory, Finish.Stone);
      b.beam([x, 10.34, p], [x + hand * 14, 10.34, p], 0.108, timber);
      for (let j = 0; j < 6; j++) {
        const u = x + hand * 2.25 * j;
        b.beam([u, 12.81 - 0.33 * j, p], [u + hand * 1.15, 10.34, p], 0.045, bronze, Finish.Brass);
      }
      if (i < 6)
        g.face(
          [x, 12.81, p],
          [x + hand * 14, 10.78, p],
          [x + hand * 14, 10.78, p + 3.22],
          [x, 12.81, p + 3.22],
          seaGlass,
          Finish.Glass,
        );
    }
  }
  b.panel([100, 3.99, 19.7], [12, 0.42, 5.3], teak, Finish.Deck, true);
  b.sign([100, 4, 17], 4.71, '盐疗康乐中心', -1);
  b.panel([100, 3.738, 17.32], [11.54, 0.037, 0.09], 0xffd59c, Finish.Lamp);
  for (const hand of sides) {
    b.panel([100 + hand * 5.16, 1.93, 18], [0.22, 3.86, 0.22], bronze, Finish.Brass, true);
    plant(b, [100 + hand * 7.28, 0.036, 19.7], 1.57);
    b.panel([100 + hand * 2, 1.91, 21], [0.19, 3.79, 0.36], bronze, Finish.Brass);
    b.block([100 + hand * 11.25, 4.4, 21], [18.5, 8.8, 0.16]);
    b.panel([100 + hand * 20.43, 5.16, 36], [0.16, 10.32, 30], seaGlass, Finish.Window, true);
    for (let i = 0; i <= 22; i++) {
      b.panel([100 + hand * 20.74, 5.16, 21 + i * 1.36], [0.69, 10.32, 0.156], ivory, Finish.Stone);
    }
    for (let i = 0; i < 29; i++) {
      const u = hand * (10.6 + i * 0.344);
      b.panel(
        [100 + u, 5.16, 20.72 - 0.29 * Math.sin(0.31 * i)],
        [0.133, 10.32, 0.67],
        i < 18 ? teak : pearl,
        i < 18 ? Finish.Wood : Finish.Stone,
      );
    }
    for (let i = 0; i <= 9; i++) {
      const u = 100 + hand * (0.12 + 2.04 * i);
      const low = i === 0 ? 3.8 : 0.01;
      if (i > 0) b.panel([u, 5.16, 20.88], [0.135, 10.32, 0.28], iron, Finish.Brass);
      g.face(
        [u, low, 21],
        [u + hand * 2.04, low, 21],
        [u + hand * 2.04, 10.28, 21],
        [u, 10.28, 21],
        seaGlass,
        Finish.Glass,
      );
    }
  }
  b.block([100, 5.16, 51.05], [41, 10.32, 0.21]);
  g.face([79.5, 0, 51], [120.5, 0, 51], [120.5, 10.32, 51], [79.5, 10.32, 51], seaGlass, Finish.Glass);
  for (const hand of sides) {
    for (let i = 0; i < 18; i++) {
      b.panel([100 + hand * 20.27, 5.07, 21 + i * 1.73], [0.18, 10.18, 0.104], teak);
    }
    for (const height of [1.04, 3.6, 7.48, 9.92]) {
      b.panel([100 + hand * 20.27, height, 36], [0.17, 0.104, 30], bronze, Finish.Brass);
    }
    b.panel([100 + hand * 20.21, 0.55, 36], [0.29, 1.09, 30], stone, Finish.Tile);
  }
  for (const height of [1.1, 3.6, 7.48, 9.92]) {
    b.panel([100, height, 50.82], [41, 0.104, 0.17], bronze, Finish.Brass);
  }
  b.panel([100, 0.52, 50.72], [41, 1.04, 0.29], stone, Finish.Tile);
  b.panel([100, 7.02, 21], [40.9, 0.17, 0.32], ebony);
  b.panel([100, 3.82, 21], [40.9, 0.19, 0.32], ebony);
  b.block([100, 7.03, 21], [4, 6.46, 0.13]);
  for (let i = 0; i < 14; i++) {
    const run = 8 / 14;
    const top = -2.09 + ((i + 1) * 2.09) / 14;
    b.panel([100, top - 0.12, 10 + (i + 0.5) * run], [15.42, 0.24, run + 0.022], pearl, Finish.Tile);
    b.panel([100, top - 0.039, 9.997 + i * run], [15.44, 0.034, 0.045], stone, Finish.Stone);
  }
  for (const hand of sides) {
    for (let j = 0; j < 8; j++) {
      const x = 100 + hand * (8.36 + (j % 2) * 0.86);
      const z = 10.83 + j;
      const y = -2.09 + ((z - 10) * 2.09) / 8;
      plant(b, [x, y - 0.2, z], 0.96 + j * 0.042, j % 2 ? jade : stone);
    }
    b.beam([100 + hand * 7.77, -2.01, 10], [100 + hand * 7.77, 0.09, 18], 0.103, stone, Finish.Stone);
  }
  b.panel([100, -0.095, 19.33], [15.44, 0.248, 2.74], ivory, Finish.Tile);
  b.panel([100, 0.039, 36.3], [41, 0.021, 29.53], 0x948c79, Finish.Tile);
  b.indoor = 1;
  pool(b, pier.saltPool, true);
  // 台阶前缘透过浅水可见，两侧扶手沿入水坡度连续下降。
  for (const hand of sides) {
    const railX = x + hand * 1.52;
    b.beam([railX, .08, 28.82], [railX, .91, 28.82], .039, bronze, Finish.Brass, 12);
    b.beam([railX, .91, 28.82], [railX, .91, 29.9], .039, bronze, Finish.Brass, 12);
    b.beam([railX, .91, 29.9], [railX, .068, 31.64], .039, bronze, Finish.Brass, 12);
  }
  b.panel([96.1, .52, 23.35], [2.73, .98, .9], teak, Finish.Deck, true);
  b.panel([96.1, 1.04, 23.35], [2.86, .09, .98], pearl, Finish.Tile);
  for (let j = 0; j < 17; j++) {
    b.panel([94.86 + .155 * j, .48, 22.89], [.038, .87, .046], bronze, Finish.Brass);
  }
  b.sign([96.1, .63, 22.84], 1.09, '接待', -1);
  for (const hand of sides) {
    const u = 100 + hand * 17.4;
    for (let i = 0; i < 5; i++) {
      const p = 25.68 + i * 5.48;
      b.turn(
        [u, 0.03, p],
        [
          [0.61, 0],
          [0.62, 0.36],
          [0.45, 0.47],
          [0.37, 7.22],
          [0.55, 8.4],
          [1.78, 10.27],
        ],
        ivory,
        Finish.Stone,
        24,
      );
      b.block([u, 3, p], [0.83, 6, 0.83]);
      b.turn(
        [u, 0, p],
        [
          [0.49, 0.46],
          [0.49, 0.55],
        ],
        bronze,
        Finish.Brass,
      );
      lantern(b, [100 + hand * 9, 10.36, p], 4.06, 0.56);
    }
    b.panel([100 + hand * 6.1, 1.78, 50.83], [0.088, 3.56, 0.1], teak);
  }
  // 更衣廊留南北两端出口，长凳与衣柜之间保留双向通道。
  b.panel([88, 1.65, 37], [0.22, 3.3, 17.2], teak, Finish.Deck, true);
  b.sign([86.34, 3.31, 28.31], 2.38, '更衣廊', -1);
  b.panel([86.28, 3.27, 28.45], [3.54, 0.17, 0.19], timber, Finish.Wood, true);
  for (let i = 0; i < 23; i++) {
    const p = 29.1 + i * 0.704;
    b.panel([84.45, 1.33, p], [0.66, 2.66, 0.676], i % 3 ? timber : teak, Finish.Wood);
    for (const h of [0.66, 1.87]) b.panel([84.81, h, p + 0.16], [0.072, 0.26, 0.054], bronze, Finish.Brass);
  }
  b.block([84.45, 1.33, 36.85], [0.66, 2.66, 16.21]);
  for (const p of [31, 37, 43]) {
    b.panel([87.47, 0.31, p], [0.75, 0.46, 3.97], teak, Finish.Wood, true);
    cushion(b, [87.47, 0.58, p], [0.71, 0.149, 3.81], ivory);
    daybed(b, 110, p, jade);
    plant(b, [112, 0.06, p], 1.42);
  }
  for (let i = 0; i <= 14; i++) b.panel([80.4 + 2.8 * i, 5.15, 50.87], [0.15, 10.3, 0.45], teak);
  plant(b, [93, 0.04, 26.2], 1.39);
  plant(b, [107, 0.04, 26.2], 1.39);
}

function studio(b: Batch, g: Batch) {
  const clay = 0xb95d3b;
  b.panel([65, -0.08, 26.5], [18, 0.23, 11], stone, Finish.Tile, true);
  b.panel([65, 4.58, 26.5], [19.2, 0.46, 12.53], ivory, Finish.Stone, true);
  b.panel([65, 4.287, 26.5], [18.94, 0.15, 12.3], teak, Finish.Deck);
  b.panel([65, 2.15, 31.83], [18, 4.3, 0.29], stone, Finish.Stone, true);
  b.panel([73.84, 2.15, 26.5], [0.32, 4.3, 11], clay, Finish.Stone, true);
  b.panel([56.12, 2.15, 23.42], [0.24, 4.3, 4.84], teak, Finish.Deck, true);
  b.panel([56.12, 2.15, 29.95], [0.24, 4.3, 4.1], teak, Finish.Deck, true);
  b.sign([65, 3.48, 20.86], 3.04, '盐花工坊', -1);
  b.panel([65, 3.71, 21], [3.6, 1.18, 0.18], timber, Finish.Wood, true);
  for (const hand of sides) {
    plant(b, [65 + hand * 4.52, -0.14, 20.17], 1.37, jade);
    b.block([65 + hand * 5.28, 2.13, 21], [7.36, 4.27, 0.21]);
    for (let row = 0; row < 8; row++) {
      const h = row * 0.522 + 0.09;
      b.panel([65 + hand * 5.3, h, 21], [7.37, 0.106, 0.31], clay, Finish.Stone);
      for (let i = 0; i < 14; i++) {
        const x = 65 + hand * (1.72 + i * 0.547);
        b.panel([x, h + 0.26, 21], [0.094, 0.49, 0.29], clay, Finish.Stone);
        if (i < 13) b.beam([x, h, 21], [x + hand * 0.55, h + 0.52, 21], 0.048, 0xdf8b5c, Finish.Stone);
      }
    }
  }
  b.indoor = 1;
  for (const h of sides) {
    const u = 65 + h * 3.73;
    b.panel([u, 0.51, 24.39], [3.21, 1, 0.86], teak, Finish.Deck, true);
    b.panel([u, 1.02, 24.39], [3.43, 0.088, 1.06], stone, Finish.Stone);
    for (let i = 0; i < 3; i++) {
      const x = u + i - 1;
      b.turn(
        [x, 1.057, 24.35],
        [
          [0.143, 0],
          [0.216, 0.133],
          [0.21, 0.16],
          [0, 0.12],
        ],
        i === 0 ? jade : clay,
      );
      for (let j = 0; j < 19; j++) {
        const a = 2.4 * j;
        b.turn(
          [x + 0.12 * Math.sin(a), 1.18, 24.35 + 0.116 * Math.cos(a)],
          [
            [0.043, 0],
            [0.053, 0.05],
            [0.012, 0.11 + 0.025 * Math.sin(j)],
          ],
          ivory,
          Finish.Stone,
          5,
        );
      }
    }
    lantern(b, [u, 4.21, 24.4], 1.49, 0.41);
    shade(g, u, 24.4, 5.62, 1.92, 0.052);
    plant(b, [65 + h * 7.68, 0.04, 22.22], 1.26);
  }
  b.panel([65, 0.52, 31], [15, 0.97, 1.25], timber, Finish.Deck, true);
  b.panel([65, 1.04, 31], [15.17, 0.12, 1.33], ivory, Finish.Stone);
  for (const u of [60.86, 69.14]) {
    b.panel([u, 0.47, 28.19], [3.68, 0.89, 1.36], teak, Finish.Wood, true);
    b.panel([u, 0.964, 28.19], [3.85, 0.095, 1.48], stone, Finish.Stone);
    for (const h of sides) {
      b.panel([u + h * 0.84, 1.034, 28.18], [1.21, 0.046, 0.85], timber);
      b.panel([u + h * 0.84, 1.062, 28.18], [1.14, 0.021, 0.76], ivory, Finish.Linen);
      b.turn(
        [u + h * 1.65, 1.02, 28.18],
        [
          [0.11, 0],
          [0.15, 0.14],
          [0, 0.13],
        ],
        jade,
      );
      for (let j = 0; j < 6; j++) {
        b.beam(
          [u + h * 1.65, 1.12, 28.18],
          [u + h * 1.65 + 0.12 * Math.cos(j), 1.42 + j * 0.019, 28.18 + 0.12 * Math.sin(j)],
          0.014,
          teak,
        );
      }
    }
  }
  for (let i = 0; i < 11; i++) {
    const x = 58.4 + i * 1.33;
    b.panel([x, 2.16, 31.62], [1.2, 1.37, 0.088], bronze, Finish.Brass);
    b.panel([x, 2.16, 31.55], [1.12, 1.28, 0.074], i % 2 ? jade : clay, Finish.Linen);
    for (let j = 0; j < 9; j++) {
      const a = (j * 2 * Math.PI) / 9;
      b.beam(
        [x, 2.16, 31.48],
        [x + 0.42 * Math.cos(a), 2.16 + 0.42 * Math.sin(a), 31.48],
        0.024,
        ivory,
        Finish.Stone,
      );
    }
    if (i % 3 === 0)
      b.turn(
        [x, 1.1, 30.84],
        [
          [0.24, 0],
          [0.42, 0.18],
          [0.4, 0.2],
          [0.25, 0.04],
          [0, 0.04],
        ],
        pearl,
      );
  }
  b.indoor = 0;
  b.panel([53.99, -0.63, 26.71], [4.09, 1.32, 9.6], teak, Finish.Deck, true);
  for (const z of [23, 30.3]) {
    for (const x of [52.19, 55.82]) b.panel([x, 1.38, z], [0.12, 2.76, 0.12], timber, Finish.Wood, true);
    b.beam([52.19, 2.46, z], [55.82, 2.46, z], 0.022, bronze);
    for (let j = 0; j < 4; j++) {
      b.surface(
        13,
        8,
        (u, v) => [52.37 + j * 0.84 + u * 0.72, 2.45 - v * 1.32, z + 0.064 * Math.sin(u * 13) * v],
        j % 2 ? 0xc27042 : ivory,
        Finish.Linen,
      );
    }
  }
}

export function pavilions(ctx: WorldRuntimeContext, looks: ReturnType<typeof materials>) {
  const glazing = new Batch(ctx);
  for (const [title, height, make] of [
    ['广悦臻与长池花园', 4.47, hotel],
    ['盐疗康乐中心', 3.71, spa],
    ['盐花工坊', 2.15, studio],
  ] as const) {
    const b = new Batch(ctx, [0, height + seaLevel, 0]);
    const g = new Batch(ctx, b.origin);
    make(b, g);
    b.mount(title, looks.solid, true);
    glazing.append(g);
  }
  glazing.mount('公共建筑玻璃', looks.clear, false, false);
}
