import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { Ground } from './terrain';
import { Shapes } from './geometry';
import { nearestRoad, SEA } from './layout';
import { palm } from './scenery';

// 南岸只补水屋可见的林带。每次重入保持同一组树、礁石和林隙。
export function southCove(ctx: WorldRuntimeContext, ground: Ground) {
  let seed = 4761;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (palette: number[]) => palette[Math.floor(random() * palette.length)];
  const beach = new Shapes(),
    grove = new Shapes(),
    ridge = new Shapes();
  const basalt = [0x585852, 0x777269, 0x685e52, 0x484d4a];
  const bushes = [0x669944, 0x94b85b, 0x739c45, 0x397b54];
  const forest = [0x306b52, 0x40865b, 0x60864c, 0x427e68, 0x63935d];

  function coast(x: number) {
    let lo = 760,
      hi = 1080;
    for (let j = 0; j < 10; j++) {
      const z = (lo + hi) * 0.5;
      if (ground(x, z) < SEA) lo = z;
      else hi = z;
    }
    return hi;
  }
  // 主景椰树的树干向水面弯曲，分段羽叶在树冠外缘下垂。
  function coconut(x: number, z: number, h: number) {
    const base = ground(x, z) - 0.28;
    const lean = (random() - 0.5) * h * 0.44;
    const point = (t: number, a: number, r: number): Vec3Tuple => [
      x + lean * t * (1.7 - 0.7 * t) + r * Math.cos(a),
      base + h * t,
      z - h * 0.17 * t * t + r * Math.sin(a),
    ];
    for (let i = 0; i < 9; i++) {
      const ring = (j: number, k: number) => point(j / 9, (k * Math.PI) / 3, 0.225 - 0.011 * j);
      for (let k = 0; k < 6; k++)
        beach.quad(ring(i, k), ring(i + 1, k), ring(i + 1, k + 1), ring(i, k + 1), i % 3 ? 0x906848 : 0xa68055);
    }
    const [cx, cy, cz] = point(1, 0, 0);
    for (let j = 0; j < 15; j++) {
      const a = x + j * 2.4,
        length = (0.32 + 0.14 * random()) * h,
        lift = 1.6 + random() * 2.8;
      const tint = pick(bushes);
      const leaf = (t: number, w: number): Vec3Tuple => [
        cx + length * t * Math.cos(a) - w * Math.sin(a),
        cy + lift * t - 4.2 * t * t - Math.abs(w) * 0.55,
        cz + length * t * Math.sin(a) + w * Math.cos(a),
      ];
      for (let k = 0; k < 6; k++) {
        const t = k / 6;
        const w = 0.6 * Math.sin((t + 0.08) * Math.PI);
        for (const s of [-1, 1]) {
          beach.quad(
            leaf(t, 0),
            leaf(t + 0.16, 0),
            leaf(t + 0.21, w * s * 0.66),
            leaf(t + 0.09, w * s),
            s === 1 ? tint : 0x377247,
          );
        }
      }
    }
  }
  for (let x = -379; x < 35; x += 2.7 + random() * 3) {
    const shore = coast(x);
    const gap = Math.sin(x * 0.13) + 0.54 * Math.sin(x * 0.39);
    const z = shore + 5 + 12 * random() + Math.max(0, gap) * 10;
    if (nearestRoad(x, z).distance < 13) continue;
    if (gap < 0.65 && x < -145) coconut(x, z, 5.6 + random() * 7.2);
    else if (gap < 0.2) palm(beach, x, z, 6 + random() * 4, ground(x, z) - 0.25);
    for (let j = 0; j < 7; j++) {
      const px = x + random() * 5,
        pz = z + random() * 7;
      const r = 0.6 + random() * 1.75;
      grove.mound([px, ground(px, pz) + 0.18, pz], [r * 1.3, r * 0.85, r], pick(bushes), px);
    }
  }
  for (const [x, size] of [
    [-344, 12],
    [-308, 6],
    [-281, 5],
    [-247, 9],
    [-203, 12],
    [-145, 8],
  ]) {
    for (let j = 0; j < 28; j++) {
      const px = x + (random() - 0.5) * size * 2;
      const z = coast(px) - size * (random() * 0.85 + 0.2) + random() * 6;
      if (z < 770) continue;
      const r = (0.36 + random() * 2.5) * (1 - (0.55 * Math.abs(px - x)) / size);
      const y = ground(px, z);
      beach.mound([px, y, z], [r * 1.3, r * 0.8, r], pick(basalt), j);
      if (r > 1.4) ctx.physics.addStaticCylinder([px, y, z], r * 0.64, r * 0.69);
    }
  }
  // 近岸树冠与远坡分批，避开车道，预留白沙滩和山脊间的透景。
  // 山坡用成片高低错落的小树冠，树脚埋入实际坡面。
  const crownCount = ctx.quality.shaderLod === 'mobile' ? 2900 : 5100;
  for (let i = 0; i < crownCount; i++) {
    const x = -517 + random() * 505;
    const z = 760 + random() ** 1.35 * 330;
    const y = ground(x, z);
    if (y < 2.6 || nearestRoad(x, z).distance < 14) continue;
    const far = z > 1190;
    const batch = far ? ridge : grove;
    const r = far ? 1.9 + random() * 3.7 : 1.1 + random() * 2;
    const patch = Math.sin(x * 0.056 + z * 0.074) + Math.cos(z * 0.11);
    const color = patch > 0.7 ? pick(forest) : pick([0x376f56, 0x457859, 0x487c65]);
    const h = r * (0.66 + random() * 0.42);
    const top: Vec3Tuple = [x, y + h, z];
    const base: Vec3Tuple = [x, y - r * 0.83, z];
    const branch = (j: number): Vec3Tuple => [
      x + r * Math.cos((j * Math.PI) / 3 + i),
      y + h * (0.43 + 0.16 * Math.sin(j * 4 + i)),
      z + r * 0.82 * Math.sin((j * Math.PI) / 3 + i),
    ];
    for (let j = 0; j < 6; j++) {
      const a = branch(j),
        b = branch(j + 1);
      batch.triangle(top, b, a, color);
      batch.triangle(base, a, b, 0x295a47);
    }
    if (!far && i % 5 === 0) palm(grove, x, z, h + 4 + random() * 3, y - 0.36);
  }
  for (const mesh of [
    grove.mount(ctx, '南湾·沿岸复层林'),
    ridge.mount(ctx, '南湾·远坡林冠'),
    beach.mount(ctx, '南湾·椰影礁岸', false, false, true),
  ]) {
    const sun = { value: 1 };
    const crop = mesh.onBeforeRender;
    mesh.onBeforeRender = (...args) => {
      crop.call(mesh, ...args);
      sun.value = 1 - ctx.getEnvironmentSnapshot().nightFactor;
    };
    mesh.material.customProgramCacheKey = () => 'south-cove';
    mesh.material.onBeforeCompile = (shader) => {
      shader.uniforms.coveSun = sun;
      shader.fragmentShader =
        'uniform float coveSun;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float mist=smoothstep(52.,355.,length(vViewPosition));
        outgoingLight+=diffuseColor.rgb*(.035+.39*coveSun);
        #ifdef USE_FOG
          outgoingLight=mix(outgoingLight,fogColor*.65,mist*.71);
        #endif
        #include <opaque_fragment>
      `,
        );
    };
  }
}
