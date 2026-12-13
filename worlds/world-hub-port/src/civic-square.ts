import { districtBatch } from './district-batch';
import * as T from 'three';
import { fountainX } from './circulation';

export const treeRows = [7, 25, 44] as const;
const tau = Math.PI * 2;
const { cos, sin } = Math;

// 石材分缝与壮锦菱纹共用一张可平铺贴图。
export function paving() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#ad9986';
  c.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      c.fillStyle = ['#eadbc8', '#ecdeca', '#e9d7c2', '#e4d3c2', '#f4e5d0'][(i * i + j * 3 + i * j) % 5];
      c.fillRect(i * 128 + 1, j * 128 + 1, 126, 126);
    }
  const t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// 同一街区的静态饰件按顶点着色，复用基础形体，只上传一份合并后的缓冲。
export function civicSquare() {
  const { add, cube, disk, twig, leaf, q, axis, finish } = districtBatch();
  const brass = 0xd89947,
    light = 0xffdf92,
    bronze = 0x85502a,
    jade = 0x195268,
    ivory = 0xffefd4;
  // 沿原有斜顶椭圆布置双层挑檐和冠部竖肋。
  for (let i = 0; i < 72; i++) {
    const a = (tau * i) / 72,
      x = 15.6 * cos(a),
      z = -44 + 9.8 * sin(a),
      y = 102 + 6 * cos(a);
    add(cube, brass, x, y - 1.25, z, 0.19, 3.8, 0.19);
    for (const offset of [0, -3]) {
      const b = a + tau / 72;
      const delta = new T.Vector3(15.6 * (cos(b) - cos(a)), 6 * (cos(b) - cos(a)), 9.8 * (sin(b) - sin(a)));
      const mid = delta.clone().multiplyScalar(0.5);
      add(
        cube,
        offset ? brass : ivory,
        x + mid.x,
        y + mid.y + offset,
        z + mid.z,
        offset ? 0.34 : 1.15,
        delta.length() + 0.12,
        offset ? 0.34 : 1.15,
        0,
        0,
        0,
        q.setFromUnitVectors(axis, delta.normalize()),
      );
    }
  }
  // 入口弧形雨棚、铜色门框、两翼遮阳板。
  add(disk, bronze, 0, 6.56, -33, 13, 0.29, 3.32);
  add(disk, light, 0, 6.39, -33, 12.96, 0.1, 3.28);
  for (const side of [-1, 1]) {
    for (const x of [4.4, 9.2]) add(disk, brass, x * side, 3.6, -33.4, 0.37, 6.4, 0.37);
    for (const y of [2, 11.9]) add(cube, ivory, side * 23, y, -34.32, 20, 0.28, 0.6);
    const x = side < 0 ? -48 : 49,
      z = side < 0 ? -50 : -46,
      h = side < 0 ? 44 : 48,
      w = side < 0 ? 18 : 20;
    for (const y of [10, h - 2, h]) add(cube, y === h ? ivory : brass, x, y, z, w + 0.6, 0.4, w + 0.6);
    for (let i = -2; i <= 2; i++)
      add(cube, ivory, x + w * i * 0.25, h / 2, z + w / 2 + 0.12, 0.35, h, 0.38);
    add(cube, jade, x, h + 1.6, z, w * 0.78, 3, w * 0.78);
    add(cube, brass, x, h + 3.2, z, w * 0.82, 0.25, w * 0.82);
    const strip = side * 5.55;
    add(cube, jade, strip, 0.2, 13, 0.97, 0.012, 69);
    for (const dx of [-0.57, 0.57]) add(cube, brass, strip + dx, 0.2, 13, 0.065, 0.015, 69);
    for (let i = -20; i <= 46; i++) {
      add(cube, ivory, strip, 0.211, i, 0.55, 0.009, 0.55, 0, Math.PI / 4);
      add(cube, jade, strip, 0.219, i, 0.35, 0.009, 0.35, 0, Math.PI / 4);
      add(cube, light, strip, 0.225, i, 0.14, 0.007, 0.14, 0, Math.PI / 4);
    }
  }
  // 铜鼓正面朝向来客，鼓心十二芒，外圈刻齿。
  const yaw = 0.42;
  function drum(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roll = 0,
    rx = 0,
  ) {
    add(
      g,
      c,
      fountainX + x * cos(yaw) + z * sin(yaw),
      3.98 + y,
      14 - x * sin(yaw) + z * cos(yaw),
      w,
      h,
      d,
      0,
      0,
      0,
      q.setFromEuler(new T.Euler(rx, yaw, roll, 'YZX')),
    );
  }
  add(disk, jade, fountainX, 1.19, 14, 2.6, 0.81, 2.6);
  add(disk, brass, fountainX, 1.64, 14, 2.35, 0.16, 2.35);
  drum(disk, bronze, 0, 0, 0, 2.45, 1.15, 2.45, 0, Math.PI / 2);
  for (const r of [2.44, 2.22, 1.77, 1.56, 0.53]) {
    const ring = new T.TorusGeometry(r, 0.066, 6, 64);
    drum(ring, light, 0, 0, 0.58, 1, 1, 1);
    ring.dispose();
  }
  for (let i = 0; i < 48; i++) {
    const a = (i * tau) / 48;
    drum(cube, brass, 1.99 * cos(a), 1.99 * sin(a), 0.59, 0.23, 0.16, 0.08, a + 0.65);
    if (i % 4 === 0) drum(leaf, light, 0.88 * cos(a), 0.88 * sin(a), 0.62, 0.72, 0.23, 0.12, a);
  }
  drum(leaf, light, 0, 0, 0.64, 0.53, 0.53, 0.16);
  for (const r of [6.1, 6.84]) {
    const ring = new T.TorusGeometry(r, 0.09, 6, 64);
    add(ring, brass, fountainX, 0.74, 14, 1, 1, 1, Math.PI / 2);
    ring.dispose();
  }
  // 喷泉水柱与动态水珠使用相同的抛物线。
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16,
      life = i % 2 ? 0.9 : 1.3;
    const points = Array.from({ length: 13 }, (_, k) => {
      const t = (life * k) / 12,
        r = 5.5 - 1.65 * t;
      return new T.Vector3(r * cos(a), 0.82 + 4.9 * t * (life - t), r * sin(a));
    });
    const water = new T.TubeGeometry(new T.CatmullRomCurve3(points), 12, 0.049, 5);
    add(water, 0xbcefff, fountainX, 0, 14, 1, 1, 1);
    water.dispose();
  }
  // 榕树分枝与三角梅，使用固定种子保证复拍一致。
  let seed = 27;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const x of [-8.9, 8.9])
    for (const z of treeRows) {
      const height = z === 44 ? 8.4 : 7.1;
      add(twig, 0x67422b, x, height / 2 + 0.45, z, 0.53, height, 0.53);
      add(disk, bronze, x, 0.56, z, 1.47, 0.13, 1.47);
      for (let i = 0; i < 10; i++) {
        const a = (i * tau) / 10 + random() * 0.3;
        const dir = new T.Vector3(cos(a) * 3.1, 2.2 + random() * 1.9, sin(a) * 3.1);
        add(
          twig,
          0x765037,
          x + dir.x / 2,
          height - 2.7 + dir.y / 2,
          z + dir.z / 2,
          0.21,
          dir.length(),
          0.21,
          0,
          0,
          0,
          q.setFromUnitVectors(axis, dir.clone().normalize()),
        );
        for (let j = 0; j < 24; j++) {
          const r = random() * 2.8,
            b = random() * tau;
          add(
            leaf,
            [0x14654a, 0x378347, 0x699e32, 0x91b739][j % 4],
            x + dir.x * 0.86 + r * cos(b),
            height - 2.7 + dir.y + random() * 1.2 + (j % 4) * 0.25 - r * 0.35,
            z + dir.z * 0.86 + r * sin(b),
            0.52 + random() * 0.7,
            0.42 + random() * 0.45,
            0.85,
            random(),
            b,
          );
        }
        for (let j = 0; j < 16; j++) {
          const b = random() * tau,
            r = 0.48 + random() * 0.8;
          add(
            leaf,
            [0x176145, 0x548328, 0xff3882, 0xc81862][j % 4],
            x + r * cos(b),
            0.72 + random() * 0.33 + (j % 4) * 0.07,
            z + r * sin(b),
            0.29,
            0.24,
            0.27,
            0,
            b,
          );
        }
      }
    }
  return finish('广旅总部与铜鼓广场');
}
