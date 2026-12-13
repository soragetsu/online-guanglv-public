import * as T from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { roads } from './ridge-road';

// 合并路旁叶簇、竹节和花带。保持路肩开口，不在玩家靠近时临时种植。
export function habitat(root: T.Group, ctx: WorldRuntimeContext) {
  let seed = 1391;
  const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const { sin, cos, PI } = Math;
  const pos: number[] = [],
    tint: number[] = [];
  const color = new T.Color();
  type XYZ = [number, number, number];
  function tri(a: XYZ, b: XYZ, c: XYZ, rgb: number, f = 0.6) {
    pos.push(...a, ...b, ...c);
    color.setHex(rgb);
    for (const k of [f, 0.86, 1]) tint.push(color.r * k, color.g * k, color.b * k);
  }
  function frond(x: number, y: number, z: number, r: number, c: number, angle: number) {
    const u = cos(angle) * r,
      v = sin(angle) * r;
    const b: XYZ = [x + 0.53 * u + 0.16 * v, y + 0.61 * r, z + 0.53 * v - 0.16 * u],
      d: XYZ = [x + 0.53 * u - 0.16 * v, y + 0.61 * r, z + 0.53 * v + 0.16 * u];
    const a: XYZ = [x, y, z],
      tip: XYZ = [x + u, y + 0.52 * r, z + v];
    tri(a, b, tip, c, 0.26);
    tri(a, d, tip, c, 0.41);
  }
  function clump(x: number, y: number, z: number, r: number, flowers = false) {
    const col = [0x475f28, 0x78a334, 0x306037, 0x638542, 0x497653, 0x8eac49][
      Math.floor(rand() * 6)
    ];
    for (let i = 0; i < 11; i++) frond(x, y, z, r * (0.44 + 0.7 * rand()), col, i * 2.4);
    if (flowers)
      for (let i = 0; i < 5; i++) {
        const a = x + rand() * 0.42 - 0.21,
          b = y + r * (0.44 + 0.31 * rand()),
          c = z + rand() * 0.42 - 0.21;
        for (let j = 0; j < 6; j++)
          tri(
            [a, b, c],
            [a + 0.14 * cos(j), b + 0.13, c + 0.14 * sin(j)],
            [a + 0.14 * cos(j + 1), b + 0.13, c + 0.14 * sin(j + 1)],
            i % 2 ? 0xe28a58 : 0xedcf6a
          );
      }
  }
  const stoneShape = new T.IcosahedronGeometry(1, 0);
  const rock = stoneShape.attributes.position;
  function stone(x: number, y: number, z: number, r: number, h: number, c: number) {
    function at(i: number): XYZ {
      return [x + rock.getX(i) * r, y + rock.getY(i) * h, z + rock.getZ(i) * r * 0.68];
    }
    for (let i = 0; i < rock.count; i += 3) tri(at(i), at(i + 1), at(i + 2), c);
  }
  for (const route of roads)
    for (const p of route.rows) {
      if (
        p.s < 19 ||
        p.s > route.length - 17 ||
        (p.x < 38 && p.x > -38) ||
        (p.x > 281 && p.x < 362 && p.z < -110) ||
        (p.x > 130 && p.x < 178 && p.z < -134) ||
        (p.x > 128 && p.x < 168 && p.z < -24 && p.z > -83) ||
        Math.hypot(p.x - 251, p.z + 43) < 15
      )
        continue;
      for (const side of [-1, 1]) {
        const [x, y, z] = p.at(side * (6.87 + 0.43 * rand()), -0.37);
        if (rand() < 0.49)
          stone(
            x,
            y,
            z,
            0.52 + rand() * 0.6,
            0.36 + rand() * 0.56,
            rand() > 0.5 ? 0x676d56 : 0x67735b
          );
        if (rand() < 0.7) clump(x, y + 0.11, z, 0.63 + rand(), rand() > 0.94);
      }
    }
  for (const [x, z, r] of [
    [-14.3, 34, 3.87],
    [15.4, 46.5, 1.25],
    [-15, 51, 1.6],
    [43, 42, 2.34],
    [-45, 42, 2.1],
    [-17, 69, 1.65],
    [17, 83, 2.3],
    [-33, 90, 2.62],
    [27, 26, 2.21],
    [-24, 27, 2.05],
  ]) {
    stone(x, 0.14, z, r, 0.57, 0x425334);
    for (let i = 0; i < 43; i++) {
      const d = r * Math.sqrt(rand());
      clump(
        x + d * sin(i * 2.4),
        0.35,
        z + d * cos(i * 2.4) * 0.69,
        0.54 + rand() * 0.73,
        i % 3 === 0
      );
    }
    if (r < 3 && x !== 15.4) {
      const tree = new T.Mesh(
        new T.CylinderGeometry(0.13, 0.29, 5, 7),
        new T.MeshStandardMaterial({ color: 0x4e382d })
      );
      tree.position.set(x, 2.5, z);
      root.add(tree);
      ctx.physics.addStaticCylinder([x, 2, z], 2, 0.26);
      for (let i = 0; i < 17; i++)
        stone(
          x + 2.18 * rand() * sin(i * 2.4),
          4 + i * 0.16,
          z + 2 * rand() * cos(i * 2.4),
          2.22,
          0.96,
          [0x264f40, 0x316042, 0x507033, 0x718940][Math.floor(i / 5)]
        );
    }
  }
  // 西侧水沟在竹林下展开，沿近岸石滩通向歇脚处。
  const stream: number[] = [];
  for (let i = 0; i <= 56; i++) {
    const z = i * 0.57 - 11,
      x = -121 + 2 * sin(z * 0.23),
      w = 1.93 + 0.6 * cos(z * 0.49);
    stream.push(x - w, 0.09, z, x + w, 0.09, z);
    for (const side of [-1, 1]) {
      stone(x + side * w, 0.14, z, 0.41 + rand() * 0.81, 0.37 + rand() * 0.74, 0x5e7066);
      clump(x + side * (w + 0.69), 0.11, z, 1.64 * rand() + 0.56, i % 7 === 0);
    }
  }
  const water = new T.BufferGeometry();
  water.setAttribute('position', new T.Float32BufferAttribute(stream, 3));
  const ids: number[] = [];
  for (let i = 2; i < 114; i += 2) ids.push(i - 2, i, i - 1, i - 1, i, i + 1);
  water.setIndex(ids);
  water.computeVertexNormals();
  root.add(new T.Mesh(water, new T.MeshStandardMaterial({ color: 0x3f9993, roughness: 0.25 })));
  for (const side of [-1, 1])
    for (let i = 0; i < 105; i++) {
      const z = -12 + rand() * 45,
        x = side === 1 ? -93 + rand() * 2 : -128 + rand() * 2;
      const h = 4 + rand() * 8,
        bend = rand() * 2.5 - 1.25;
      for (let k = 0; k < 7; k++) {
        const u = x + (bend * k) / 7,
          v = x + (bend * (k + 1)) / 7;
        const y = (h * k) / 7,
          t = y + h / 7;
        tri([u - 0.066, y, z], [u + 0.066, y, z], [v - 0.066, t, z], 0x61783c);
        tri([u + 0.066, y, z], [v - 0.066, t, z], [v + 0.066, t, z], 0x65793a);
        tri([v - 0.097, t, z], [v + 0.097, t, z], [v, t + 0.11, z], 0xb2ac67);
        if (k > 2)
          for (let j = 0; j < 7; j++)
            frond(v, t, z, rand() * 1.48 + 0.53, j % 2 ? 0x789440 : 0x41753f, j * 2.4 + i);
      }
    }
  for (const side of [-1, 1])
    for (let i = 0; i < 67; i++) {
      const z = 99 + i * 0.89,
        x = side * (10.9 + rand() * 2);
      stone(x, 0.2, z, 0.76 + rand() * 1.28, rand() * 1.12, 0x6a785d);
      clump(x, 0.29, z, rand() * 2.21 + 0.6, i % 5 === 0);
    }
  stoneShape.dispose();
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(tint, 3));
  g.computeVertexNormals();
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 1 })
  );
  mesh.name = '竹溪与路缘';
  root.add(mesh);
  // 飞鸟和蝶群共用动态顶点缓冲。
  const motion = new T.BufferGeometry(),
    verts = new T.BufferAttribute(new Float32Array(18 * 18), 3);
  motion.setAttribute('position', verts);
  const colors: number[] = [];
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 6; j++) colors.push(...new T.Color(i < 9 ? 0x31434a : 0xffba36).toArray());
  motion.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const wings = new T.Mesh(
    motion,
    new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  );
  wings.frustumCulled = false;
  root.add(wings);
  return (t: number) => {
    const env = ctx.getEnvironmentSnapshot();
    wings.visible =
      env.nightFactor < 0.48 && env.rainIntensity < 0.55 && ctx.camera.position.z > -100;
    if (!wings.visible) return;
    for (let i = 0; i < 18; i++) {
      const bird = i < 9,
        s = bird ? 0.86 : 0.16;
      const x = bird ? -4 + 58 * sin(0.11 * t) + i * 2.5 : -14 + 0.35 * (i - 12) + 1.8 * cos(i + t);
      const y = bird ? 25 + 3 * cos(t * 0.47 + i * 0.14) : 1.42 + 0.5 * sin(i * 4 + t * 2);
      const z = bird ? -27 + 34 * cos(0.11 * t) + 2.1 * i : 34 + 1.7 * sin(i + t * 0.82);
      for (let j = 0; j < 2; j++) {
        const k = i * 6 + j * 3;
        verts.setXYZ(k, x, y, z - 0.37 * s);
        verts.setXYZ(k + 1, x, y, z + 0.28 * s);
        verts.setXYZ(
          k + 2,
          x + s * (j ? 1 : -1),
          y + s * 0.59 * sin(t * (bird ? 6 : 27) + i),
          z + 0.38 * s
        );
      }
    }
    verts.needsUpdate = true;
  };
}
