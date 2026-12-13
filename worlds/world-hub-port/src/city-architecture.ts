import { districtBatch } from './district-batch';
import { qilouBlocks } from './qilou-district';
import { exits, walkZ } from './circulation';

const jade = 0x126865,
  ink = 0x173946,
  gold = 0xe79d44,
  ivory = 0xffedcd;
const warm = 0xffdf92,
  ice = 0xbcefff,
  red = 0xba4129;
const { PI, sin, cos } = Math;

// 线性构件以端点为准，避免斜拉索和拱肋之间出现缝隙。
function workshop(sectionLength?: number) {
  const { add, cube, leaf, finish } = districtBatch([], sectionLength);
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    add(cube, c, x, y, z, w, h, d, rx, ry, rz);
  }
  function beam(c: number, x: number, y: number, u: number, v: number, z: number, h: number, d = h) {
    box(
      c,
      (x + u) / 2,
      (y + v) / 2,
      z,
      Math.hypot(u - x, v - y) + 0.02,
      h,
      d,
      0,
      0,
      Math.atan2(v - y, u - x),
    );
  }
  function complete(name: string) {
    const mesh = finish(name);
    // 阴影内保留少量漫反射底色，夜间仍由独立灯饰组照亮轮廓。
    mesh.material[0].onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.19;',
      );
    };
    return mesh;
  }
  return { add, leaf, box, beam, finish: complete };
}

export function riverside() {
  const { box, beam, finish } = workshop();
  // 每座桥沿用原护栏和桥面，装饰构件落在护栏中线。
  for (const z of [-148, 66, 265]) {
    const tint = z < 0 ? jade : z === 66 ? ink : red;
    const glow = z < 0 ? ice : warm;
    const edge = z === 66 ? 10.65 : 9.65;
    for (const side of [-1, 1]) {
      const rail = z + side * edge;
      box(tint, -195, 1.21, rail, 96, 0.23, 0.9);
      box(glow, -195, 1.35, rail, 96, 0.06, 0.86);
      box(tint, -195, 0.48, rail + side * 0.44, 96, 0.38, 0.08);
      for (const end of [-1, 1]) {
        const x = -195 + end * 46;
        box(tint, x, 2.66, rail, 0.88, 3.25, 0.8);
        box(gold, x, 4.32, rail, 1.12, 0.18, 1.02);
        box(glow, x, 4.87, rail, 0.77, 1, 0.71);
        box(ink, x, 5.46, rail, 1.24, 0.2, 1.16);
        box(gold, x, 3.14, rail, 0.95, 0.44, 0.44, PI / 4);
        if (z < 0) {
          const foot = -195 + end * 23,
            tip = foot + end * 4;
          beam(jade, foot, 1, tip, 28, rail, 1.65, 0.85);
          beam(ivory, foot - end * 0.82, 1, tip - end * 0.82, 28, rail, 0.38, 0.89);
          beam(ice, foot, 1, tip, 28, rail + side * 0.44, 0.14, 0.06);
          for (let j = 1; j <= 6; j++) {
            for (const dir of [-1, 1])
              beam(
                ivory,
                tip - end * (6 - j) * 0.32,
                27 - (6 - j) * 2.1,
                foot + dir * 3.66 * j,
                1.3,
                rail,
                0.105,
              );
          }
        }
      }
      if (z === 265) {
        for (const mid of [-218, -172]) {
          const height = (u: number) => 1.3 + 13 * (1 - (u / 23) ** 2);
          for (let u = -23; u < 23; u += 2) {
            beam(red, mid + u, height(u), mid + u + 2, height(u + 2), rail, 0.85, 0.81);
            beam(warm, mid + u, height(u), mid + u + 2, height(u + 2), rail + side * 0.415, 0.105, 0.06);
            if ((u + 23) % 4 === 0 && u > -23) beam(gold, mid + u, 1.2, mid + u, height(u), rail, 0.13);
          }
        }
      }
      if (z === 66) {
        for (let i = 0; i < 32; i++) {
          const a = (i * PI) / 32,
            b = ((i + 1) * PI) / 32;
          beam(
            warm,
            -195 + 37 * cos(a),
            0.3 + 37 * sin(a),
            -195 + 37 * cos(b),
            0.3 + 37 * sin(b),
            rail + side * 0.79,
            0.16,
            0.08,
          );
        }
      }
    }
    // 横向联系梁位于通行净空以上。
    for (const dx of z < 0 ? [-26, 26] : z === 66 ? [-30, -18, 0, 18, 30] : [-23, 23]) {
      const y = z < 0 ? 21 : z === 66 ? 0.3 + Math.sqrt(37 ** 2 - dx ** 2) : 14.3;
      box(tint, -195 + dx, y, z, 0.74, 0.59, 2 * edge);
      box(glow, -195 + dx, y - 0.31, z, 0.32, 0.06, 2 * edge);
    }
  }
  // 西岸树列在 -243，木栈道放在树列和临水矮墙之间。
  for (const [lo, hi] of [
    [-136, 53],
    [79, 253],
  ]) {
    box(0xa87553, -241.23, 0.15, (lo + hi) / 2, 2.16, 0.3, hi - lo);
    for (let z = lo; z < hi; z += 1.5) box(0x664839, -241.23, 0.304, z, 2.16, 0.012, 0.028);
    for (const x of [-242.24, -240.22]) box(gold, x, 0.31, (lo + hi) / 2, 0.07, 0.02, hi - lo);
  }
  for (const x of [-150.2, -239.8]) {
    for (let z = -130; z <= 250; z += 10) {
      if (Math.abs(z - 66) < 16 || (x === -150.2 && [34, 102].some((p) => Math.abs(z - p) < 5))) continue;
      box(ink, x, 1.17, z, 0.32, 1.35, 0.34);
      box(warm, x, 2, z, 0.38, 0.61, 0.38);
      box(jade, x, 2.36, z, 0.63, 0.12, 0.63);
      box(gold, x, 2.49, z, 0.23, 0.17, 0.23);
    }
  }
  return finish('邕江·青塔白虹与双曲红拱');
}

export function cityWalk() {
  const { box, beam, add, leaf, finish } = workshop();
  // 嵌铜引线在车行出口让位于斑马线，中心保留原石材。
  for (const [lo, hi, top] of [
    [-134, -83, 0.13],
    [-66, 66, 0.218],
    [83, 144, 0.245],
  ]) {
    const cuts = lo === -66 ? [lo, ...exits.flat(), hi] : [lo, hi];
    for (let i = 0; i < cuts.length; i += 2) {
      const a = cuts[i],
        b = cuts[i + 1];
      for (const side of [-1, 1]) {
        const z = walkZ + side * 1.92;
        box(ink, (a + b) / 2, top + 0.008, z, b - a, 0.012, 0.27);
        box(gold, (a + b) / 2, top + 0.017, z, b - a, 0.008, 0.05);
        for (let x = a + 2; x < b - 0.8; x += 5) {
          box(jade, x, top + 0.022, z, 0.46, 0.015, 0.46, 0, PI / 4);
          box(warm, x, top + 0.033, z, 0.22, 0.012, 0.22, 0, PI / 4);
        }
      }
    }
  }
  // 总部弧形雨棚与四根既有柱子采用同心铜饰。
  for (const x of [-9.2, -4.4, 4.4, 9.2]) {
    for (const y of [0.91, 5.73, 6.13]) box(gold, x, y, -33.4, 0.63, 0.17, 0.63);
    for (const side of [-1, 1]) beam(ink, x, 4.86, x + side * 1.53, 6.55, -33.4, 0.2, 0.33);
  }
  for (let i = -10; i <= 10; i++) {
    const a = (i * PI * 0.74) / 28;
    const x = 17.4 * sin(a),
      z = -43.2 + 11.8 * cos(a);
    const yaw = Math.atan2(11.8 * sin(a), 17.4 * cos(a));
    box(jade, x, 6.82, z, 1.49, 0.57, 0.23, 0, yaw);
    box(warm, x, 6.54, z, 1.49, 0.08, 0.28, 0, yaw);
    box(gold, x, 6.84, z, 0.32, 0.32, 0.31, 0, yaw, PI / 4);
  }
  // 文化园的织锦门架共用原长廊柱脚，不缩窄人行通道。
  for (const z of [-40, -62]) {
    for (let tier = 0; tier < 2; tier++) {
      const y = 4.44 + tier * 1.37,
        r = 3.96 - tier * 0.94;
      box(red, -105, y - 0.41, z, r * 1.42, 0.88, 1.02);
      box(ink, -105, y, z, 2 * r, 0.23, 1.84);
      for (const s of [-1, 1]) {
        beam(jade, -105 + s * r, y, -105, y + 0.94, z, 0.28, 1.83);
        beam(gold, -105 + s * r, y + 0.39, -105 + s * (r - 0.88), y, z, 0.16, 1.96);
        box(warm, -105 + s * (r - 0.54), y - 0.43, z, 0.32, 0.71, 0.32);
      }
      for (let i = -3 + tier; i <= 3 - tier; i++) {
        box(gold, -105 + i * 0.64, y - 0.45, z, 0.42, 0.42, 1.05, 0, 0, PI / 4);
        box(jade, -105 + i * 0.64, y - 0.45, z, 0.21, 0.21, 1.09, 0, 0, PI / 4);
      }
    }
  }
  for (const side of [-1, 1]) {
    for (let j = 0; j < 56; j++) {
      const z = -39 - j * 0.45;
      const x = -105 + side * (3 + 0.37 * sin(j));
      add(leaf, j % 2 ? 0x3b8442 : jade, x, 0.46, z, 0.72, 0.55, 0.63);
      add(leaf, j % 3 ? 0xff6180 : gold, x, 0.85 + 0.19 * sin(j), z, 0.32, 0.28, 0.28);
    }
  }
  return finish('八桂行旅·铜饰引线与织锦门楼');
}

// 使用模型校准后的实际包围尺寸，避免按统一宽度悬挂幕墙。
export function skyline() {
  const { box, finish } = workshop();
  function fit(x: number, z: number, h: number, w: number, d: number) {
    const color = x < 0 ? jade : z > 100 ? 0x37536a : ink;
    const lit = x < 0 ? warm : ice;
    const crown = Math.min(h * 0.12, 8);
    const r = Math.min(w, d) * 0.37;
    box(color, x, h + 0.12, z, w + 0.32, 0.78, d + 0.32);
    box(lit, x, h + 0.55, z, w + 0.37, 0.12, d + 0.37);
    if (h >= 38) {
      box(ink, x, h + 0.5 + crown * 0.34, z, r * 2, crown * 0.68, r * 2);
      for (let i = -3; i <= 3; i++) {
        const y = crown * (0.82 + 0.18 * cos(i * 0.97 + z));
        box(color, x + i * r * 0.28, h + 0.4 + y / 2, z, r * 0.22, y, r * 1.85);
        box(lit, x + i * r * 0.28, h + 0.42 + y, z, r * 0.22, 0.18, r * 1.86);
      }
    }
    for (const s of [-1, 1]) {
      const face = x + (s * w) / 2;
      // 低层为连续玻璃裙房，上部用竖翼切分楼层。
      box(color, face, 2.56, z, 0.31, 4.7, d * 0.97);
      for (let j = -3; j <= 3; j++) {
        const p = z + j * d * 0.134;
        box(j === 0 ? ink : 0x528997, face + s * 0.18, 2.26, p, 0.11, 3.5, d * 0.122);
        box(j % 3 === 0 ? lit : ivory, face + s * 0.25, 3.86, p, 0.1, 0.11, d * 0.122);
      }
      box(gold, face + s * 0.65, 4.74, z, 1.66, 0.19, d * 0.98);
      for (const t of [-1, 1]) {
        box(color, face - s * 0.28, h * 0.5 + 0.22, z + t * d * 0.46, 1.25, h, d * 0.09);
        box(lit, face + s * 0.35, h * 0.5 + 0.22, z + t * d * 0.46, 0.06, h, 0.12);
        box(color, x + t * w * 0.46, h * 0.5 + 0.22, z + s * (d * 0.5 - 0.28), w * 0.09, h, 1.25);
      }
      box(color, x, 4.64, z + s * d * 0.5, w, 0.65, 0.96);
      for (let i = 1; i < 4; i++) {
        box(color, x, (h * i) / 4, z + s * (d * 0.5 - 0.2), w, 0.32, 1.05);
        box(color, face - s * 0.2, (h * i) / 4, z, 1.05, 0.32, d);
      }
      box(lit, x, 4.39, z + s * (d * 0.5 + 0.49), w, 0.12, 0.05);
    }
  }
  return { fit, finish };
}

export function shopWindows() {
  const { box, finish } = workshop(64);
  for (const block of qilouBlocks) {
    for (let j = 0; j < block.bayCount; j++) {
      const z = block.zStart + 4 + j * 8;
      for (const side of [-1, 1]) {
        if (side < 0 && z >= 4 && z < 44) continue;
        const x = 156 + side * 18.2,
          mid = z - 1.2;
        const color = [jade, red, ink, 0x92562f][(j + side + 1) % 4];
        // 推拉花格与柜内陈列贴合原窗台，避开檐下行走空间。
        box(color, x - side * 0.25, 3.58, z, 0.27, 0.81, 7.64);
        box(gold, x - side * 0.4, 3.21, z, 0.07, 0.07, 7.63);
        box(color, x - side * 0.28, 0.83, mid, 0.38, 0.32, 3.74);
        box(ink, x - side * 0.24, 1.92, mid, 0.05, 1.91, 3.17);
        for (const y of [1.05, 1.87, 2.65]) {
          box(0x763d24, x - side * 0.34, y, mid, 0.23, 0.1, 3.29);
          box(warm, x - side * 0.39, y - 0.06, mid, 0.07, 0.04, 3.11);
          if (y > 2) continue;
          for (let i = -2; i <= 2; i++) {
            const height = 0.32 + 0.18 * cos(i + j);
            box(
              (i + j) % 2 ? gold : ivory,
              x - side * 0.33,
              y + 0.05 + height / 2,
              mid + i * 0.58,
              0.17,
              height,
              0.33,
            );
          }
        }
        for (const offset of [-1.57, -0.86, 0.86, 1.57])
          box(color, x - side * 0.47, 1.94, mid + offset, 0.09, 1.92, 0.09);
        for (const offset of [-0.56, 0, 0.56])
          box(gold, x - side * 0.25, 1.53, z + 2.1 + offset, 0.08, 2.32, 0.05);
      }
    }
  }
  return finish('老街·木格橱窗');
}
