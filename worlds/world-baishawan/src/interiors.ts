import {
  Batch,
  Finish,
  type Point,
  sides,
  bronze,
  ebony,
  ivory,
  teak,
  iron,
  timber,
  jade,
  stone,
} from './craft';

const rounded = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), 0.42);

// 软装采用超椭圆截面，包边压线与枕芯共用一条外轮廓。
export function cushion(b: Batch, [x, y, z]: Point, [w, h, d]: Point, color: number) {
  const edge = (u: number, v: number): Point => {
    const a = u * Math.PI * 2,
      t = (v - 0.5) * Math.PI;
    const width = rounded(Math.cos(t));
    return [
      x + (w / 2) * width * rounded(Math.cos(a)),
      y + (h / 2) * rounded(Math.sin(t)),
      z + (d / 2) * width * rounded(Math.sin(a)),
    ];
  };
  b.surface(20, 10, edge, color, Finish.Linen, (u, v) => [u * w, v * d]);
  for (let i = 0; i < 20; i++)
    b.beam(edge(i / 20, 0.5), edge((i + 1) / 20, 0.5), 0.0065, stone, Finish.Linen);
}

export function plant(b: Batch, [x, y, z]: Point, scale = 1, tint = 0x985635) {
  b.turn(
    [x, y, z],
    [
      [0.21, 0],
      [0.26, 0.08],
      [0.31, 0.39],
      [0.3, 0.48],
      [0.27, 0.52],
      [0.23, 0.5],
      [0.225, 0.45],
    ].map(([r, h]) => [r * scale, h * scale]),
    tint,
  );
  b.turn(
    [x, y, z],
    [
      [0.24 * scale, 0.45 * scale],
      [0, 0.46 * scale],
    ],
    0x38231e,
  );
  for (let i = 0; i < 19; i++) {
    const angle = i * 2.4 + x;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const len = scale * (0.67 + 0.32 * Math.sin(i * 1.76));
    b.surface(
      2,
      6,
      (u, v) => {
        const along = len * v * (0.21 + 0.041 * i);
        const fold = Math.sin(Math.PI * v) * len;
        const across = fold * (u - 0.5) * 0.31;
        const height = len * v * (1.46 - 0.046 * i) + fold * (0.37 - 0.07 * Math.abs(2 * u - 1));
        return [x + along * c - across * s, y + 0.41 * scale + height, z + along * s + across * c];
      },
      [0x4f7d39, 0x72993d, 0x2a603e, 0x45682f][i % 4],
      Finish.Linen,
    );
  }
}

export function lantern(b: Batch, [x, y, z]: Point, drop: number, r = 0.27) {
  b.beam([x, y, z], [x, y - drop, z], 0.012, iron, Finish.Brass);
  const base: Point = [x, y - drop, z];
  b.turn(
    base,
    [
      [0, 0.03],
      [r * 0.52, 0],
      [r, -0.25],
      [r * 0.96, -0.34],
      [r * 0.73, -0.45],
      [0, -0.46],
    ],
    0xffd395,
    Finish.Lamp,
    24,
  );
  for (let i = 0; i < 16; i++) {
    const c = Math.cos((i * Math.PI) / 8) * r,
      s = Math.sin((i * Math.PI) / 8) * r;
    b.beam([x + c * 0.5, base[1], z + s * 0.5], [x + c, base[1] - 0.26, z + s], 0.008, timber);
    b.beam([x + c, base[1] - 0.26, z + s], [x + c * 0.74, base[1] - 0.456, z + s * 0.74], 0.008, timber);
  }
  b.turn(
    base,
    [
      [r * 0.72, -0.467],
      [r * 0.76, -0.453],
      [r * 0.8, -0.424],
    ],
    bronze,
    Finish.Brass,
  );
}

export function daybed(b: Batch, x: number, z: number, tint: number, width = 1.06) {
  for (const side of sides) {
    const sx = x + side * (width / 2 - 0.07);
    b.beam([sx, 0.23, z - 0.96], [sx, 0.23, z + 0.97], 0.047, timber);
    b.beam([sx, 0.22, z + 0.26], [sx, 0.78, z + 0.89], 0.045, timber);
    for (const end of sides) b.beam([sx, 0, z + end * 0.82], [sx, 0.26, z + end * 0.68], 0.043, ebony);
  }
  cushion(b, [x, 0.335, z - 0.05], [width, 0.2, 1.96], ivory);
  b.surface(
    10,
    6,
    (u, v) => [x + width * (u - 0.5), 0.4 + v * 0.49 + 0.067 * Math.sin(Math.PI * u), z + 0.24 + v * 0.59],
    ivory,
    Finish.Linen,
  );
  cushion(b, [x, 0.76, z + 0.65], [width * 0.85, 0.24, 0.25], tint);
  b.panel([x, 0.44, z - 0.65], [width * 0.99, 0.018, 0.38], tint, Finish.Linen);
  b.block([x, 0.24, z], [width, 0.48, 1.9]);
}

export function table(b: Batch, x: number, z: number, r = 0.42) {
  b.turn(
    [x, 0, z],
    [
      [0.24, 0],
      [0.24, 0.04],
      [0.07, 0.085],
      [0.055, 0.47],
      [r, 0.5],
      [r, 0.56],
      [0, 0.56],
    ],
    teak,
    Finish.Wood,
    24,
  );
  b.turn(
    [x, 0, z],
    [
      [r + 0.003, 0.51],
      [r + 0.003, 0.53],
    ],
    bronze,
    Finish.Brass,
    24,
  );
  b.block([x, 0.28, z], [r * 1.6, 0.56, r * 1.6]);
  for (const side of sides) {
    b.turn(
      [x + side * 0.13, 0.56, z],
      [
        [0.045, 0],
        [0.059, 0.08],
        [0.056, 0.11],
        [0.048, 0.11],
        [0.043, 0.09],
        [0, 0.09],
      ],
      jade,
    );
  }
}

export function shade(b: Batch, x: number, z: number, w: number, d: number, y = 0.014) {
  b.surface(
    1,
    1,
    (u, v) => [x + w * (u - 0.5), y, z + d * (v - 0.5)],
    iron,
    Finish.Shade,
    (u, v) => [2 * u - 1, 2 * v - 1],
  );
}

function rainChain(b: Batch, x: number, z: number) {
  for (let i = 0; i < 23; i++) {
    const y = 0.44 + i * 0.128;
    const s = i % 2;
    b.surface(
      10,
      4,
      (u, v) => {
        const a = 2 * Math.PI * u,
          t = 2 * Math.PI * v;
        const w = (0.042 + 0.009 * Math.cos(t)) * Math.cos(a);
        return [
          x + w * s + 0.009 * Math.sin(t) * (1 - s),
          y + 0.08 * Math.sin(a),
          z + w * (1 - s) + 0.009 * Math.sin(t) * s,
        ];
      },
      bronze,
      Finish.Brass,
    );
  }
  b.turn(
    [x, 0, z],
    [
      [0.14, 0],
      [0.21, 0.02],
      [0.34, 0.31],
      [0.32, 0.34],
      [0.24, 0.22],
      [0, 0.17],
    ],
    0x3d8276,
  );
}

export function roomDetails(b: Batch, glass: Batch, index: number) {
  const accent = [0x268887, 0x48634c, 0xb66f63, 0xcd7339, 0x253d65, 0x3680a6][index];
  const side = index === 3 ? 1 : -1;
  const bed = side * 2.19;
  b.indoor = glass.indoor = 1;
  // 入口的行李台、悬空镜柜、湿区隔屏。
  b.panel([2.78, 0.27, 5.18], [1.56, 0.48, 0.68], timber, Finish.Wood, true);
  for (let i = 0; i < 11; i++) b.panel([2.09 + i * 0.138, 0.535, 5.18], [0.109, 0.055, 0.69], teak);
  b.panel([-2.57, 0.47, 5.28], [2.14, 0.94, 0.84], teak, Finish.Wood, true);
  b.panel([-2.57, 0.973, 5.28], [2.22, 0.086, 0.91], stone, Finish.Stone);
  b.turn(
    [-2.55, 1, 5.24],
    [
      [0.16, 0],
      [0.32, 0.125],
      [0.31, 0.164],
      [0.28, 0.15],
      [0.19, 0.043],
      [0, 0.043],
    ],
    ivory,
  );
  b.beam([-2.55, 1, 5.59], [-2.55, 1.34, 5.59], 0.023, bronze, Finish.Brass, 8);
  b.beam([-2.55, 1.34, 5.59], [-2.55, 1.34, 5.35], 0.023, bronze, Finish.Brass, 8);
  b.panel([-2.55, 1.89, 5.855], [1.71, 1.24, 0.077], 0x547c79, Finish.Window);
  for (let i = 0; i < 13; i++) b.panel([-3.62 + i * 0.15, 1.32, 3.78], [0.068, 2.64, 0.105], timber);
  b.block([-2.7, 1.32, 3.78], [1.91, 2.64, 0.1]);
  b.panel([-2.72, 2.67, 3.78], [2, 0.09, 0.14], teak);
  b.panel([bed, 0.255, 0.32], [2.18, 0.39, 2.66], ebony, Finish.Wood, true);
  b.panel([bed, 0.876, 1.64], [2.43, 1.31, 0.13], timber, Finish.Wood, true);
  for (let i = 0; i < 14; i++) b.panel([bed + (i - 6.5) * 0.163, 0.88, 1.73], [0.124, 1.31, 0.07], teak);
  b.panel([bed, 1.56, 1.64], [2.49, 0.054, 0.24], bronze, Finish.Brass);
  for (let i = 0; i < 7; i++) cushion(b, [bed + (i - 3) * 0.312, 1.17, 1.527], [0.308, 0.755, 0.14], accent);
  cushion(b, [bed, 0.59, 0.28], [2.18, 0.43, 2.48], ivory);
  cushion(b, [bed, 0.79, -0.05], [2.23, 0.21, 1.92], 0xfff7e5);
  cushion(b, [bed, 0.905, -0.58], [2.25, 0.075, 0.53], accent);
  for (const hand of sides) {
    cushion(b, [bed + hand * 0.525, 0.948, 1.09], [0.96, 0.29, 0.59], ivory);
    cushion(b, [bed + hand * 0.43, 1.039, 0.79], [0.57, 0.32, 0.33], accent);
  }
  b.panel([bed, 0.012, -0.28], [2.85, 0.02, 3.92], 0xcaa778, Finish.Linen);
  for (const w of [1.25, 1.34])
    for (const hand of sides) {
      b.panel([bed + hand * w, 0.025, -0.28], [0.033, 0.008, 3.86], accent, Finish.Linen);
      b.panel([bed, 0.025, -0.28 + hand * w * 1.39], [w * 2, 0.008, 0.04], accent, Finish.Linen);
    }
  shade(glass, bed, 0.2, 3.7, 4.4, 0.034);
  lantern(b, [bed, 6.17 - 1.65, 1.12], 1.72, 0.36);
  lantern(b, [-side * 2.46, 4.24, -1.27], 1.18, 0.29);
  plant(b, [-side * 3.12, 0, 2.7], 0.93, jade);
  if (index === 3) {
    // 侧窗平行低榻，坐卧面让出朝日落方向的视野。
    b.panel([-2.94, 0.21, -1.19], [1.23, 0.38, 3.72], ebony, Finish.Wood, true);
    cushion(b, [-2.94, 0.513, -1.19], [1.24, 0.28, 3.73], stone);
    for (const h of sides) cushion(b, [-2.87, 0.76, -1.19 + h * 1.56], [1.12, 0.28, 0.47], accent);
    table(b, -1.68, -1.31, 0.37);
  } else if (index === 1) {
    b.panel([3, 0.42, -1.8], [1.03, 0.83, 2.71], timber, Finish.Wood, true);
    b.panel([3, 0.872, -1.8], [1.13, 0.088, 2.85], teak);
    for (const h of sides) {
      b.turn(
        [3.05, 0.92, -1.78 + h * 0.7],
        [
          [0.14, 0],
          [0.23, 0.17],
          [0.18, 0.37],
          [0.1, 0.49],
          [0.1, 0.58],
          [0.084, 0.58],
          [0.06, 0.49],
        ],
        jade,
      );
      b.turn(
        [2.8, 0.92, -1.78 + h * 0.27],
        [
          [0.07, 0],
          [0.114, 0.13],
          [0.1, 0.14],
          [0, 0.085],
        ],
        stone,
      );
    }
    rainChain(b, 3.96, -2.04);
  } else if (index === 5) {
    b.panel([2.88, 0.775, -1.74], [1.37, 0.086, 2.48], teak, Finish.Wood, true);
    for (const h of sides)
      b.panel([2.88, 0.39, -1.74 + h * 1.03], [1.36, 0.78, 0.131], timber, Finish.Wood, true);
    for (let i = 0; i < 5; i++)
      b.panel([2.91, 0.847 + i * 0.067, -1.31], [0.48, 0.061, 0.61], i % 2 ? ivory : accent, Finish.Linen);
    for (let i = 0; i < 12; i++) b.panel([3.65, 1.22 + i * 0.137, -3.24], [0.17, 0.058, 1.86], teak);
  } else table(b, -side * 2.41, -1.45, 0.53);
  shade(glass, -side * 2.41, -1.45, 1.89, 1.77);
  for (const h of index === 2 ? sides : index === 3 ? [] : [index === 1 || index === 5 ? -1 : 1]) {
    const x = -side * 2.45 + h * 0.76;
    b.turn(
      [x, 0, -0.54],
      [
        [0.26, 0],
        [0.2, 0.19],
        [0.29, 0.4],
        [0, 0.42],
      ],
      teak,
      Finish.Wood,
    );
    cushion(b, [x, 0.47, -0.54], [0.64, 0.15, 0.64], accent);
    b.block([x, 0.25, -0.54], [0.54, 0.51, 0.54]);
  }
  // 两道褶距不同的束帘，底摆在顶点着色器内随风偏移。
  for (const hand of sides) {
    for (const inner of [false, true]) {
      const cloth = inner ? glass : b;
      cloth.surface(
        52,
        12,
        (u, v) => {
          const fold = Math.sin(u * 51 + v * 0.42);
          const gather = Math.exp(-Math.pow((v - 0.56) * 5, 2));
          const width = (inner ? 1.49 : 1.02) * (1 - 0.52 * gather);
          return [
            hand * (3.68 - u * width),
            3.03 - v * 2.97,
            -4.09 + 0.079 * fold + 0.13 * gather + (inner ? 0.13 : 0),
          ];
        },
        inner ? ivory : index === 2 ? 0xffead1 : accent,
        inner ? Finish.Gauze : Finish.Linen,
      );
    }
    b.panel([hand * 3.34, 1.37, -3.731], [0.83, 0.072, 0.08], bronze, Finish.Brass);
  }
  if (index === 0) {
    for (let i = 0; i < 3; i++) {
      const z = -3.14 + 0.3 * i;
      b.surface(
        16,
        5,
        (u, v) => [2.22 + 0.67 * u - 0.21 * i, 0.035, z + 0.215 * (v - 0.5) * Math.sin(Math.PI * u)],
        jade,
        Finish.Stone,
      );
      b.face(
        [2.22 - i * 0.21, 0.035, z],
        [2.04 - i * 0.21, 0.035, z - 0.11],
        [2.04 - i * 0.21, 0.035, z + 0.11],
        [2.22 - i * 0.21, 0.035, z],
        jade,
      );
    }
  }
  if (index === 4) {
    for (const hand of sides) {
      const x = bed + hand * 1.11;
      for (const z of [-0.93, 1.49]) b.panel([x, 1.49, z], [0.053, 2.98, 0.053], bronze, Finish.Brass);
      b.beam([x, 2.98, -0.99], [x, 2.98, 1.59], 0.041, bronze, Finish.Brass);
      b.surface(
        22,
        8,
        (u, v) => [
          x + 0.056 * Math.cos(29 * u),
          2.96 - v * 2.74,
          1.48 - u * (0.77 - 0.34 * Math.sin(v * 3.14)),
        ],
        accent,
        Finish.Linen,
      );
    }
  }
  b.indoor = glass.indoor = 0;
  if (index === 1) {
    rainChain(b, 3.59, -5.74);
    b.beam([3.59, 3.19, -5.74], [3.59, 3.61, -5.74], 0.013, bronze, Finish.Brass, 8);
  }
  if (index === 5) {
    for (let i = 0; i < 6; i++) {
      const x = 2 + i * 0.132;
      b.beam([x, 3.1, -4.62], [x, 2.69, -4.62], 0.006, iron);
      b.turn(
        [x, 2.69, -4.62],
        [
          [0.037, 0],
          [0.037, -0.21 - i * 0.037],
        ],
        bronze,
        Finish.Brass,
      );
    }
  }
  for (const hand of sides) {
    daybed(b, hand * 2.22, -5.68, accent);
    plant(b, [hand * 3.86, 0, -4.99], 0.86);
    plant(b, [hand * 3.31, 0, 5.35], 0.64);
    shade(glass, hand * 2.22, -5.68, 2.26, 3.36);
    if (index === 2) {
      for (let j = 0; j < 5; j++) {
        const a = j * 1.256;
        cushion(
          b,
          [hand * 3.86 + 0.19 * Math.cos(a), 0.98 + 0.18 * Math.sin(a), -5.02 + 0.13 * Math.sin(a)],
          [0.21, 0.14, 0.2],
          0xef8488,
        );
      }
    }
  }
}
