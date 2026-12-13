import * as T from 'three';
import { districtBatch } from './district-batch';
import { bayHeightAt, qilouBlocks } from './qilou-district';

const tile = 0x174653, timber = 0x753321, cream = 0xffe3ae;
const brass = 0xe59839, amber = 0xffdf92, rose = 0xde2356;
const { cos, sin, PI } = Math;

export function marketStreet() {
  const { add, cube, leaf, twig, finish } = districtBatch([0xff381b, 0xff941d, 0xe7a85c, 0xbc8040], 64);
  const silk = new T.SphereGeometry(1, 10, 6);
  for (const block of qilouBlocks) {
    for (let i = 0; i < block.bayCount; i++) {
      const z = block.zStart + 4 + 8 * i;
      const top = 4.4 + bayHeightAt(i);
      for (const side of [-1, 1]) {
        const x = 156 + side * 13.48;
        const paint = [0x126d67, 0x903728, 0x2f566a, 0xbe722d][(i + side + 1) % 4];
        // 檐口上下两道压线，门楣中央镶菱形花砖。
        add(cube, paint, x - side * .1, top - .46, z, .24, .66, 7.91);
        add(cube, cream, x - side * .23, top - .84, z, .24, .13, 7.92);
        for (let j = -2; j <= 2; j++) {
          add(cube, j ? cream : amber, x - side * .24, top - .46, z + j * .58, .08, .28, .28, PI / 4);
        }
        for (const offset of [-2, 2]) {
          const mid = z + offset;
          for (const edge of [-1, 1]) {
            add(cube, paint, x - side * .1, 6.4, mid + edge * .99, .19, 1.88, .5);
            for (let j = -2; j <= 2; j++)
              add(cube, tile, x - side * .21, 6.4 + j * .32, mid + edge * .99, .07, .07, .45);
          }
          add(cube, timber, x - side * .21, 6.4, mid, .05, 1.54, .07);
          add(cube, timber, x - side * .21, 6.76, mid, .05, .07, 1.2);
          add(cube, paint, x - side * .37, 7.53, mid, .96, .12, 2.8, 0, 0, side * .23);
          add(cube, cream, x - side * .81, 7.36, mid, .08, .16, 2.81);
          if ((i + side + offset / 2) % 3 === 0) continue;
          add(cube, timber, x - side * .35, 5.38, mid, .64, .33, 2.35);
          for (let j = -3; j <= 3; j++) {
            add(leaf, j % 2 ? 0x438231 : 0x16553b, x - side * .52, 5.62, mid + j * .33, .35, .28, .36);
            add(leaf, j % 2 ? rose : 0xff759b, x - side * .8, 5.59 + sin(j) * .16, mid + j * .32, .18, .21, .19);
          }
        }
      }
      // 弧垂按横向距离计算，两侧锚点落在楼面，中央为公交车留出净空。
      if (i % 2) continue;
      const height = (u: number) => 7.15 + .011 * u * u;
      for (let j = -9; j < 9; j++) {
        const u = j * 1.5;
        const dy = height(u + 1.5) - height(u);
        add(cube, timber, 156 + u + .75, height(u) + dy / 2, z, Math.hypot(1.5, dy), .046, .046, 0, 0, Math.atan2(dy, 1.5));
        const x = 156 + u + .75, y = height(u) + dy / 2 - .64;
        add(twig, brass, x, y + .44, z, .035, .44, .035);
        add(silk, j % 3 ? 0xff381b : 0xff941d, x, y, z, .39, .46, .39);
        add(silk, amber, x, y, z, .403, .145, .403);
        add(cube, amber, x, y - .53, z, .09, .32, .09);
      }
    }
  }
  // 五间南洋木铺。外侧木格扇、内侧吊灯、后柜分三层，侧看能读出进深。
  for (let i = 0; i < 5; i++) {
    const z = 8 + i * 8;
    const lacquer = [0x723526, 0x235045, 0x74442e, 0x244055, 0x873a28][i];
    const wood = 0x503124;
    for (const edge of [-1, 1])
      add(cube, wood, 136.31, 2.15, z + edge * 3.81, 2.19, 3.96, .1);
    add(cube, 0x392722, 135.25, 2.14, z, .08, 3.87, 7.65);
    add(cube, lacquer, 137.74, 3.62, z, .28, 1.06, 7.97);
    add(cube, wood, 137.81, 3.06, z, .36, .14, 7.96);
    add(cube, brass, 137.99, 3.09, z, .04, .036, 7.96);
    add(cube, wood, 137.57, 1.11, z, .72, .1, 7.96);
    for (let k = -3; k <= 3; k++) {
      add(cube, lacquer, 137.82, .66, z + k, .06, .71, .91);
      add(cube, brass, 137.86, .66, z + k, .04, .15, .15, PI / 4);
      add(cube, wood, 135.52, 2, z + k, .53, 2.75, .07);
    }
    for (const side of [-1, 1]) {
      const edge = z + side * 3.58;
      add(cube, wood, 137.61, 2.12, edge, .46, 1.94, .75);
      for (let k = 0; k < 10; k++)
        add(cube, lacquer, 137.89, 1.3 + k * .174, edge, .12, .125, .71, 0, 0, -.26);
      for (const dz of [1.84, 3.14])
        add(cube, wood, 137.73, 2.1, z + side * dz, .19, 1.98, .13);
      for (let k = 0; k < 4; k++) {
        const u = z + side * (2 + k * .32);
        add(cube, brass, 137.78, 2.8, u, .075, .23, .23, PI / 4);
        add(cube, lacquer, 137.83, 2.8, u, .05, .15, .15, PI / 4);
      }
      const u = z + side * 2.44;
      add(cube, wood, 136.74, 3.6, u, .045, 1.2, .045);
      add(silk, amber, 136.74, 2.77, u, .26, .38, .26);
      for (const dy of [-.3, .3]) add(cube, brass, 136.74, 2.77 + dy, u, .34, .07, .34);
    }
    for (let row = 0; row < 3; row++) {
      const y = 1.1 + row * .65;
      add(cube, timber, 135.6, y, z, .75, .085, 7.54);
      add(cube, 0xe7a85c, 135.99, y, z, .04, .027, 7.54);
      for (let k = -7; k < 7; k++) {
        const u = z + k * .5 + .25;
        const color = [0xcc7837, 0x8da488, 0xc24d30, 0x497c8c, 0xe3b66e][(i + row + (k & 1)) % 5];
        const h = .27 + .12 * (1 + sin(k + row));
        if (i === 3) {
          for (let l = 0; l < 4; l++)
            add(cube, l % 2 ? color : cream, 135.75, y + .1 + l * .1, u, .42, .085, .43);
        } else {
          add(silk, color, 135.74, y + .04 + h / 2, u, .18, h / 2, .18);
          add(cube, brass, 135.74, y + h, u, .21, .05, .21);
          add(cube, 0xbc8040, 135.916, y + .04 + h / 2, u, .013, h * .35, .1);
        }
      }
    }
  }
  // 侧墙格窗与青砖勒脚，在东行视角框住转角店招。
  for (const x of [131.34, 133.7, 136.42]) {
    if (x !== 133.7) {
      add(cube, timber, x, 1.89, 44.12, 2.22, 2.18, .22);
      add(cube, 0xe7a85c, x, 1.89, 44.25, 1.92, 1.87, .06);
    }
    for (let j = -2; j <= 2; j++)
      add(cube, timber, x + j * .38, 1.91, 44.31, .055, 1.85, .07);
    for (const y of [1.28, 2.35, 2.59])
      add(cube, timber, x, y, 44.32, 2.03, .055, .07);
    add(cube, tile, x, .82, 44.25, 2.36, .18, .53);
    for (let j = -4; j <= 4; j++) {
      add(leaf, j % 2 ? 0x48804a : 0x235d40, x + j * .25, .98, 44.46, .24, .18, .21);
      if (j % 2) add(leaf, rose, x + j * .25, 1.12, 44.52, .11, .13, .13);
    }
  }
  // 南山墙的瓦檐与木托，转过街角后延续到廊内。
  for (let i = 0; i < 42; i++)
    add(twig, tile, 129.86 + i * .3, 4.25, 44.51, .15, 1.3, .15, PI / 2 + .21);
  for (let j = 0; j < 6; j++)
    add(cube, timber, 130.1 + j * 2.36, 3.89, 44.35, .14, .16, 1.03, -.53);
  // 三个摊位沿用原有朝向，灯箱和织锦边沿留出招牌与交互标记。
  for (const [x, z, side, fabric] of [[139.5, 8, 1, 0xb92320], [172.5, 0, -1, 0x297446], [139.5, -32, 1, tile]]) {
    for (const end of [-1, 1]) {
      add(cube, timber, x + side * .46, 2.35, z + end * 1.25, .35, .56, .35);
      add(cube, amber, x + side * .46, 2.35, z + end * 1.25, .38, .43, .38);
    }
    for (let j = -5; j <= 5; j++) {
      add(cube, fabric, x + side * .76, 2.57, z + j * .28, .05, .39, .275);
      add(cube, j % 2 ? amber : cream, x + side * .8, 2.53, z + j * .28, .03, .13, .13, PI / 4);
    }
    add(cube, amber, x + side * .62, 1.1, z, .06, .065, 2.92);
  }
  silk.dispose();
  return finish('三街两巷·花窗灯市');
}

export function riverGarden(shadeTree: (x: number, z: number, y: number, standard: boolean) => void) {
  const { add, cube, twig, leaf, finish } = districtBatch([], 128);
  // 侗式桥楼逐层收分，四隅以斜脊连接翘角。
  const roof = new T.CylinderGeometry(.44, 1, 1, 4);
  roof.rotateY(PI / 4);
  for (let level = 0; level < 5; level++) {
    const y = 4.32 + level * 1.64, r = 4.35 - level * .68;
    add(roof, tile, -105, y + .58, -86, r * Math.SQRT2, 1.2, r * Math.SQRT2);
    add(cube, timber, -105, y + 1.31, -86, r * .94, .69, r * .94);
    add(cube, amber, -105, y + 1.32, -86, r * .97, .16, r * .97);
    for (const a of [-1, 1]) {
      add(cube, brass, -105 + a * r, y, -86, .14, .18, 2 * r);
      add(cube, brass, -105, y, -86 + a * r, 2 * r, .18, .14);
      for (const b of [-1, 1]) {
        const yaw = -a * b * PI / 4;
        add(cube, brass, -105 + a * r * .72, y + .64, -86 + b * r * .72, Math.hypot(r * .8, 1.2), .15, .15, 0, yaw, -a * Math.atan2(1.2, r * .8));
        add(cube, tile, -105 + a * r, y + .3, -86 + b * r, 1.34, .22, .21, 0, yaw, a * .62);
      }
    }
  }
  add(twig, brass, -105, 13.18, -86, .18, 1.7, .18);
  add(leaf, amber, -105, 14, -86, .27, .47, .27);
  for (const side of [-1, 1]) {
    for (let j = 0; j < 5; j++) {
      const z = -62 + j * 5.5;
      add(cube, timber, -105 + side * 1.91, 3, z, 1.34, .17, .23, 0, 0, -side * .76);
      add(cube, amber, -105 + side * 1.45, 3.05, z, .3, .59, .3);
    }
    for (let i = 0; i < 53; i++) {
      const x = -105 + side * (2.24 + .25 * sin(i)), z = -63 + i * .46;
      add(leaf, i % 2 ? 0x18643a : 0x668f28, x, 3.84, z, .94, .48, .79);
      add(leaf, i % 3 ? rose : 0xff8dae, x + side * .55, 3.62 + .21 * sin(i), z, .48, .47, .46);
    }
  }
  roof.dispose();
  // 江岸保留桥头与码头开口，树干登记碰撞，花带附着在原有矮墙的临水侧。
  for (const side of [-1, 1]) {
    const bank = -195 + side * 44.8;
    for (let z = -130; z < 249; z += 2) {
      if (Math.abs(z - 66) < 16 || (side > 0 && (Math.abs(z - 34) < 5 || Math.abs(z - 102) < 5))) continue;
      const x = bank - side * .22;
      add(leaf, 0x286438, x, .79, z, .56, .47, 1.48);
      add(leaf, z % 6 ? rose : 0xff734b, x, 1 + .12 * cos(z), z, .49, .34, .94);
    }
    for (let i = 0; i < 25; i++) {
      const z = -125 + i * 15;
      if ([34, 50, 66, 102, 165].some(v => Math.abs(v - z) < 9)) continue;
      const x = side < 0 ? -243 : -125;
      shadeTree(x, z, 0, false);
      const h = 5.8 + sin(i * 7);
      add(twig, 0x644130, x, h / 2, z, .47, h, .47);
      for (let k = 0; k < 8; k++) {
        const a = k * PI / 4 + i, radius = 2.65 + .72 * sin(5 * a);
        const px = x + radius * cos(a), pz = z + radius * sin(a);
        add(twig, 0x624431, (x + px) / 2, h - .95, (z + pz) / 2, .19, Math.hypot(radius, 2.6), .19, 0, -a, -Math.atan2(radius, 2.6));
        add(leaf, [0x1c6849, 0x458738, 0x739735][k % 3], px, h + .5 + sin(a), pz, 2.63, 1.84, 2.56, 0, a);
        if (i % 3 === 1) add(leaf, k % 2 ? 0xff6740 : 0xdb3230, px, h + 1.75 + sin(a), pz, 2.1, 1, 2.16);
      }
      add(leaf, 0x589138, x, h + 1.78, z, 3.72, 2.3, 3.65);
    }
  }
  const garden = finish('邕江两岸与八桂风雨桥');
  // 江面逆光时为花叶保留漫反射底色，沿用原有雾效和阴影。
  garden.material[0].onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.27;',
    );
  };
  return garden;
}
