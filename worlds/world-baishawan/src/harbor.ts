import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Climate } from './climate';
import {
  Batch,
  Finish,
  type Point,
  type materials,
  sides,
  bronze,
  ebony,
  iron,
  ivory,
  teak,
  stone,
  timber,
} from './craft';
import { seaLevel } from './survey';

const signal = 0xc42123;
function lighthouse(b: Batch) {
  const base: Point = [55, seaLevel + 2.31, -75];
  const body = (profile: number[][], color: number, finish = Finish.Stone) =>
    b.turn(base, profile, color, finish, 56);
  const at = (theta: number, r: number, y: number): Point => [
    base[0] + r * Math.cos(theta),
    base[1] + y,
    base[2] + r * Math.sin(theta),
  ];
  body(
    [
      [2.41, -0.52],
      [2.32, 0.08],
      [2.08, 0.38],
      [2.08, 0.69],
      [1.98, 0.78],
      [0, 0.78],
    ],
    0x635347,
  );
  body(
    [
      [1.97, 0.78],
      [1.97, 0.89],
      [1.89, 0.98],
      [0, 0.98],
    ],
    0xd4c5aa,
  );
  body(
    [
      [1.13, 0.98],
      [1.13, 1.16],
      [1.02, 1.19],
      [0.95, 1.4],
      [0.83, 3.57],
    ],
    ivory,
  );
  body(
    [
      [0.83, 3.57],
      [0.75, 5.93],
    ],
    signal,
  );
  body(
    [
      [0.75, 5.93],
      [0.71, 7.03],
      [0.78, 7.19],
      [1.09, 7.46],
    ],
    ivory,
  );
  for (const [r, h] of [
    [1.13, 1.09],
    [0.83, 3.55],
    [0.75, 5.9],
    [1.11, 7.42],
  ]) {
    body(
      [
        [r, h],
        [r + 0.03, h + 0.008],
        [r + 0.03, h + 0.048],
        [r, h + 0.06],
      ],
      h < 2 ? iron : ivory,
      Finish.Brass,
    );
    for (let j = 0; j < 28; j++) {
      const angle = (j * Math.PI) / 14;
      b.beam(at(angle, r, h + 0.026), at(angle, r + 0.049, h + 0.026), 0.019, iron, Finish.Brass, 6);
    }
  }
  body(
    [
      [0, 7.45],
      [1.22, 7.45],
      [1.22, 7.59],
      [1.17, 7.62],
      [1.17, 7.86],
      [0, 7.86],
    ],
    signal,
  );
  body(
    [
      [0.65, 7.86],
      [0.65, 8.61],
      [0, 8.62],
    ],
    0xe0faff,
    Finish.Flash,
  );
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    b.beam(at(a, 1.09, 7.82), at(a, 1.09, 8.62), 0.093, signal, Finish.Brass);
  }
  body(
    [
      [0, 8.56],
      [1.19, 8.56],
      [1.23, 8.66],
      [1.18, 8.71],
      [0.46, 8.79],
      [0, 8.79],
    ],
    signal,
  );
  body(
    [
      [0.11, 8.79],
      [0.105, 9.09],
      [0.027, 9.14],
      [0.021, 10.43],
      [0, 10.43],
    ],
    iron,
    Finish.Brass,
  );
  body(
    [
      [0.17, 8.81],
      [0.17, 8.99],
      [0.11, 9.08],
      [0, 9.09],
    ],
    0xf2fbff,
    Finish.Flash,
  );
  // 以实体岩座止步，不提供通往塔身的踏面。
  b.ctx.physics.addStaticCylinder([55, base[1] + 0.59, -75], 0.98, 2.14);
  b.ctx.physics.addStaticCylinder([55, base[1] + 4.82, -75], 4.08, 1.02);
  const level = seaLevel + 1.85;
  b.panel([58, level - 0.17, -65], [7, 0.398, 6], 0xb0997e, Finish.Tile, true);
  for (const x of [55.18, 60.82]) {
    b.panel([x, level + 0.16, -65.77], [0.51, 0.34, 2.21], 0x53433b, Finish.Stone);
    b.panel([x, level + 0.37, -65.77], [0.62, 0.11, 2.34], teak, Finish.Deck);
    b.block([x, level + 0.24, -65.77], [0.56, 0.48, 2.21]);
  }
  for (const h of sides) {
    const post: Point = [55 + 1.78 * h, level + 0.12, -71];
    b.turn(
      post,
      [
        [0.17, -0.55],
        [0.16, 0.49],
        [0.19, 0.5],
        [0.162, 0.63],
        [0, 0.65],
      ],
      0x524239,
      Finish.Brass,
    );
    b.block(post, [0.28, 1.43, 0.28]);
  }
  for (let i = 0; i < 16; i++) {
    const point = (k: number): Point => [
      53.22 + k * 0.2225,
      level + 0.6 - 0.24 * Math.sin((k * Math.PI) / 16),
      -71,
    ];
    b.beam(point(i), point(i + 1), 0.025, 0xd7bc8b, Finish.Linen, 6);
  }
  b.block([55, level + 0.39, -71], [3.53, 0.91, 0.069]);
}

function kayak(b: Batch, x: number, z: number, color: number) {
  const edge = (u: number) => Math.pow(Math.max(0.0004, Math.sin(Math.PI * u)), 0.67);
  function hull(u: number, v: number): Point {
    const a = v * Math.PI * 2;
    const width = edge(u);
    const rim = 0.23 + 0.17 * (1 - width);
    return [x + 0.446 * width * Math.sin(a), rim + (0.14 + 0.13 * width) * Math.cos(a), z + 4.48 * (u - 0.5)];
  }
  b.surface(32, 16, hull, color, Finish.Linen);
  for (const s of sides) {
    b.surface(32, 2, (u, v) => hull(u, 0.5 + s * (0.24 + 0.04 * v)), 0x252d36, Finish.Brass);
    b.surface(32, 2, (u, v) => hull(u, 0.5 + s * (0.319 + 0.012 * v)), ivory, Finish.Stone);
    const seat = z + 0.71 * s;
    b.surface(
      20,
      5,
      (u, v) => {
        const a = u * Math.PI * 2;
        return [x + 0.289 * Math.cos(a) * v, 0.509 - 0.072 * v * v, seat + 0.65 * Math.sin(a) * v];
      },
      0x243640,
      Finish.Linen,
    );
    b.surface(
      12,
      4,
      (u, v) => [x + 0.49 * (u - 0.5), 0.48 + 0.244 * v, seat + 0.38 + 0.126 * v - 0.1 * Math.abs(u - 0.5)],
      iron,
      Finish.Linen,
    );
    for (let i = 0; i < 3; i++) {
      const pz = z + s * (1.52 + i * 0.149);
      b.beam([x - 0.164, 0.435, pz], [x + 0.164, 0.435, pz + 0.116], 0.013, ebony);
      b.beam([x + 0.164, 0.44, pz], [x - 0.164, 0.44, pz + 0.116], 0.013, ebony);
    }
  }
  b.beam([x + 0.146, 0.532, z - 1.01], [x + 0.265, 0.52, z + 1.04], 0.017, iron, Finish.Brass, 8);
  for (const h of sides)
    b.surface(
      6,
      7,
      (u, v) => [
        x + 0.205 + 0.064 * h + (u - 0.5) * 0.167 * Math.sin(Math.PI * v),
        0.543 + 0.042 * Math.sin(v * 3.14),
        z + h * (0.91 + 0.55 * v),
      ],
      ivory,
      Finish.Stone,
    );
}

export function harbor(ctx: WorldRuntimeContext, looks: ReturnType<typeof materials>, climate: Climate) {
  const shore = new Batch(ctx);
  lighthouse(shore);
  for (const [x, y, z, label] of [
    [13, 1.15, 3.2, '水上飞人'],
    [61, 1.63, -64, '水上飞人'],
    [63, 1.34, 6, '盐花工坊'],
    [98, 1.6, 8, '盐疗康乐中心'],
  ] as const) {
    for (const side of sides) {
      shore.beam([x + side * 1.17, y - 0.8, z], [x + side * 1.17, y + 1.84, z], .065, timber, Finish.Wood, 10);
      shore.beam([x + side * 1.17, y + 1.63, z], [x + side * 1.17, y + 1.87, z], .072, bronze, Finish.Brass, 10);
    }
    shore.panel([x, y + 1.45, z], [2.53, .63, .12], 0x12605d, Finish.Deck);
    for (const side of sides) shore.sign([x, y + 1.45, z + side * .075], 2.07, label, side);
  }
  shore.panel([-16.71, 1.57, 0.61], [0.13, 1.83, 0.13], timber, Finish.Wood, true);
  shore.sign([-16.71, 2.37, 0.74], 1.66, '彩艇码头');
  shore.mount('黑礁航标与观演台', looks.solid);
  const float = new Batch(ctx),
    ramp = new Batch(ctx);
  const blue = 0x2362af;
  for (let i = 0; i < 24; i++) {
    const x = -16.22 + (i + 0.5) * 0.56;
    float.panel([x, -0.268, 0], [0.551, 0.503, 2.25], blue, Finish.Stone);
    float.panel([x, -0.016, 0], [0.546, 0.038, 2.171], 0x70aac5, Finish.Tile);
    for (const side of sides)
      float.panel([x, -0.076, side * 1.129], [0.524, 0.066, 0.029], ivory, Finish.Linen);
  }
  // 静湾西端不设横绳，接头以西让出完整艇槽。另一侧留一处梯口。
  float.panel([-16.96, -0.231, 0.29], [1.52, 0.461, 1.61], blue, Finish.Stone);
  float.panel([-16.96, -0.012, 0.29], [1.53, 0.036, 1.61], teak, Finish.Deck);
  const boats = new Batch(ctx);
  const colors = [0xf05b2f, 0x13b3b2, 0xffcc0b, 0xec336b, 0xff8123, 0x36adc2];
  colors.forEach((color, i) => kayak(boats, -12.85 + i * 1.56, -12.14, color));
  const moorings = colors.map((_, i) =>
    ctx.physics.addStaticBox([-12.85 + i * 1.56, seaLevel, -12.14], [0.41, 0.26, 2.14]).parent()!,
  );
  const shell = boats.mount('静湾彩艇', looks.solid, true, false);
  for (let i = 0; i < 9; i++) {
    const x = -15.71 + i * 1.55;
    float.turn(
      [x, 0, -0.96],
      [
        [0.096, 0],
        [0.097, 0.13],
        [0.061, 0.17],
        [0.061, 0.93],
        [0.086, 0.94],
        [0.086, 1.02],
        [0, 1.02],
      ],
      ivory,
    );
    float.turn(
      [x, 0, -0.96],
      [
        [0.077, 0.76],
        [0.077, 0.86],
      ],
      0xffd394,
      Finish.Lamp,
    );
    if (i === 8 || i === 5) continue;
    const line = (k: number): Point => [
      x + (k * 1.55) / 10,
      0.82 - 0.217 * Math.sin((Math.PI * k) / 10),
      -0.96,
    ];
    for (let j = 0; j < 10; j++) float.beam(line(j), line(j + 1), 0.017, ivory, Finish.Linen);
  }
  for (const x of [-7.55, -6.8]) {
    float.surface(
      14,
      6,
      (u, v) => [
        x + 0.028 * Math.sin(v * 2 * Math.PI),
        0.48 * Math.sin(u * Math.PI),
        -0.98 + 0.31 * Math.cos(u * Math.PI) + 0.026 * Math.cos(v * 2 * Math.PI),
      ],
      ivory,
      Finish.Brass,
    );
    float.beam([x, 0, -1.29], [x, -1.12, -1.29], 0.026, ivory, Finish.Brass, 8);
  }
  for (let i = 0; i < 4; i++)
    float.beam([-7.55, -0.275 * i, -1.29], [-6.8, -0.275 * i, -1.29], 0.027, ivory, Finish.Brass);
  const fence = [
    [-11.835, 7.75],
    [-4.86, 3.1],
  ].map(([x, w]) => ctx.physics.addStaticBox([x, 1.52, -16.56], [w / 2, 0.46, 0.06]).parent()!);
  const pontoon = float.mount('蓝色浮排', looks.solid);
  const run = 15.19;
  ramp.panel([0, -0.107, -run / 2], [2.44, 0.214, run], teak, Finish.Deck);
  for (const side of sides) {
    for (let i = 0; i <= 8; i++) {
      const z = (-i * run) / 8;
      ramp.panel([side * 1.135, 0.384, z], [0.109, 0.77, 0.109], timber);
      ramp.panel([side * 1.135, 0.764, z], [0.13, 0.043, 0.13], bronze, Finish.Brass);
    }
    for (const h of [0.39, 0.7])
      ramp.beam([side * 1.135, h, 0], [side * 1.135, h, -run], 0.022, ivory, Finish.Linen);
  }
  const gangway = ramp.mount('登艇引桥', looks.solid);
  gangway.position.set(-15, seaLevel + 0.136, 0.7);
  const deck = ctx.physics.addStaticBox([-9.5, 1, -15.6], [6.72, 0.24, 1.125]).parent()!;
  const spur = ctx.physics.addStaticBox([-16.96, 1, -15.31], [0.76, 0.228, 0.805]).parent()!;
  const rails = [...sides, 0].map((side) => ({
    side,
    body: ctx.physics
      .addStaticBox([-15, 1, -7], [side ? 0.053 : 1.22, side ? 0.38 : 0.107, run / 2])
      .parent()!,
  }));
  const rotation = new THREE.Quaternion();
  const offset = new THREE.Vector3();
  let previous = Infinity;
  return () => {
    const tide = climate.uniforms.flood.value;
    shell.position.y = seaLevel + tide - 0.13 + 0.027 * Math.sin(climate.uniforms.seconds.value * 1.44);
    if (Math.abs(previous - tide) < 0.001) return;
    previous = tide;
    for (const hull of moorings) {
      const { x, z } = hull.translation();
      hull.setTranslation({ x, y: seaLevel + tide + 0.05, z }, false);
    }
    const level = seaLevel + tide + 0.473;
    pontoon.position.set(0, level, -15.6);
    deck.setTranslation({ x: -9.5, y: level - 0.24, z: -15.6 }, false);
    spur.setTranslation({ x: -16.96, y: level - 0.228, z: -15.31 }, false);
    for (const body of fence) {
      const position = body.translation();
      position.y = level + 0.46;
      body.setTranslation(position, false);
    }
    gangway.rotation.x = Math.atan2(level - gangway.position.y, run);
    rotation.copy(gangway.quaternion);
    for (const { side, body } of rails) {
      offset
        .set(side * 1.135, side ? 0.38 : -0.107, -run / 2)
        .applyQuaternion(rotation)
        .add(gangway.position);
      body.setRotation(rotation, false);
      body.setTranslation(offset, false);
    }
  };
}
