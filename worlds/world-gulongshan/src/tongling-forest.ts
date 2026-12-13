import * as THREE from 'three';

export const V = THREE.Vector3;
const { sin, cos, PI } = Math;
const seedColor = new THREE.Color();
const facet = new THREE.IcosahedronGeometry(1).getAttribute('position');
const cube = new THREE.BoxGeometry().toNonIndexed().getAttribute('position');

// 石壁、树皮和叶片共用一张顶点色网格，按地段裁剪。
export class ValleyBatch {
  private positions: number[] = [];
  private colors: number[] = [];
  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: number, k = 1) {
    this.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const { r, g, b: blue } = seedColor.setHex(color).multiplyScalar(k);
    this.colors.push(r, g, blue, r, g, blue, r, g, blue);
  }
  quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: number,
    k = 1
  ) {
    this.tri(a, b, c, color, k);
    this.tri(c, d, a, color, k * 0.94);
  }
  solid(
    p: THREE.Vector3,
    size: THREE.Vector3,
    color: number,
    k = 1,
    rock = false,
    q?: THREE.Quaternion
  ) {
    const src = rock ? facet : cube;
    const vertex = (i: number) => {
      const a = new V().fromBufferAttribute(src, i);
      if (rock) a.y += 0.14 * sin(a.x * 7 + a.z * 3);
      a.multiply(size);
      if (q) a.applyQuaternion(q);
      return a.add(p);
    };
    for (let i = 0; i < src.count; i += 3) {
      const a = vertex(i),
        b = vertex(i + 1),
        c = vertex(i + 2);
      const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      this.tri(a, b, c, color, k * (0.62 + 0.39 * n.y - 0.15 * n.x + 0.09 * n.z));
    }
  }
  stem(a: THREE.Vector3, b: THREE.Vector3, r: number, c: number, r2 = r, faces = 5) {
    const axis = b.clone().sub(a).normalize();
    const side = axis
      .clone()
      .cross(Math.abs(axis.z) < 0.9 ? new V(0, 0, 1) : new V(1, 0, 0))
      .normalize();
    const up = side.clone().cross(axis);
    let p = a.clone().addScaledVector(side, r),
      q = b.clone().addScaledVector(side, r2);
    for (let i = 1; i <= faces; i++) {
      const angle = (i * PI * 2) / faces;
      const normal = side.clone().multiplyScalar(cos(angle)).addScaledVector(up, sin(angle));
      const u = a.clone().addScaledVector(normal, r),
        v = b.clone().addScaledVector(normal, r2);
      this.quad(p, q, v, u, c, 0.77 + normal.z * 0.21 - normal.x * 0.13);
      p = u;
      q = v;
    }
  }
  mesh(root: THREE.Group, name: string, mat: THREE.Material) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    this.positions = [];
    this.colors = [];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.userData.visualRole = 'skip-enhancer';
    root.add(mesh);
    return mesh;
  }
}

export function growForest(
  root: THREE.Group,
  material: THREE.Material,
  rand: () => number,
  ground: (x: number, z: number) => number,
  plants: number[][],
  trees: number[][],
  margins: number[][]
) {
  const forest = new ValleyBatch(),
    ferns = new ValleyBatch();
  const specimens: { center: THREE.Vector3; radius: number }[] = [];
  function fern(x: number, z: number, h: number, r: number) {
    const foot = new V(x, ground(x, z) - 0.32, z);
    const top = foot.clone().add(new V(0.25, h, -0.29));
    const tree = h > 2;
    if (tree) {
      specimens.push({
        center: top.clone().add(new V(0, 0.26 * r, 0)),
        radius: r,
      });
      ferns.stem(foot, top, 0.24, 0x5d4730, 0.125, 8);
      for (let i = 0; i < 39; i++) {
        const p = foot.clone().lerp(top, i / 39);
        const a = i * 2.4;
        const dir = new V(cos(a), 0, sin(a));
        const right = new V(-dir.z, 0, dir.x);
        p.addScaledVector(dir, 0.23 - (0.11 * i) / 39);
        const s = p
          .clone()
          .addScaledVector(dir, 0.07)
          .add(new V(0, 0.18, 0));
        ferns.quad(
          p,
          p.clone().addScaledVector(right, 0.1),
          s,
          p.clone().addScaledVector(right, -0.1),
          0x97754b,
          0.45 + rand()
        );
      }
    }
    // 羽片由中脉向两侧解开，外圈下垂，内圈幼叶上扬。
    for (let i = 0; i < (tree ? 14 : 7); i++) {
      const a = i * 2.4 + rand() * 0.3,
        d = new V(cos(a), 0, sin(a)),
        side = new V(-sin(a), 0, cos(a));
      const len = r * (0.71 + rand() * 0.31);
      const rise = 0.21 + rand() * 0.47,
        shade = 0.57 + rand() * 0.53;
      let prev = top;
      const count = tree ? 14 : 9;
      for (let j = 1; j <= count; j++) {
        const t = j / count;
        const p = top.clone().addScaledVector(d, t * len);
        p.y += len * (t * rise + 0.38 * sin(PI * t) - 0.43 * t * t);
        const edge = p.clone().addScaledVector(side, 0.009 * len);
        ferns.quad(prev, p, edge, prev.clone().addScaledVector(side, 0.009 * len), 0x9dac50, 0.76);
        for (const s of [-1, 1]) {
          const leaf = p
            .clone()
            .addScaledVector(side, s * 0.155 * len * sin(PI * t * 0.96))
            .addScaledVector(d, len * 0.06);
          leaf.y -= 0.035 * len;
          const mid = leaf
            .clone()
            .lerp(p, 0.47)
            .addScaledVector(d, -0.04 * len);
          ferns.quad(
            prev,
            p,
            leaf,
            mid,
            tree ? (i % 2 ? 0x6ca841 : 0x36895b) : 0x59a94c,
            shade * (0.5 + 0.68 * t) * (s < 0 ? 0.77 : 1)
          );
        }
        prev = p;
      }
    }
    for (let k = 0; k < (tree ? 2 : 1); k++) {
      const end = top.clone().add(new V(0.23 * k, 0.62 * r, 0.07 * k));
      ferns.stem(top, end, 0.024, 0x9ba249, 0.018);
      let prev = end;
      for (let j = 1; j <= 17; j++) {
        const a = j * 0.53,
          rad = 0.145 - j * 0.007;
        const p = end.clone().add(new V(0.145 - rad * cos(a), rad * sin(a), 0));
        ferns.stem(prev, p, 0.018, 0xc2b25c, 0.018, 3);
        prev = p;
      }
    }
  }
  for (const [x, z] of plants) {
    fern(x, z, 5.5 + rand() * 4.4, 3.1 + rand() * 1.45);
    for (let j = 0; j < 1; j++)
      fern(x + rand() * 2 - 1, z + rand() * 2 - 1, 0.8, 0.9 + rand() * 0.74);
  }
  const crowns: THREE.Vector3[] = [];
  for (const [x, z] of trees) {
    const start = new V(x, ground(x, z) - 0.66, z);
    const knot = start.clone().add(new V(rand() * 2 - 1, 13 + rand() * 11, rand() * 2 - 1));
    forest.stem(start, knot, 0.85, 0x554633, 0.37, 8);
    // 板根向四周斜展，藤条分段攀上主干。
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4 + x,
        radial = new V(cos(angle), 0, sin(angle));
      const toe = start.clone().addScaledVector(radial, 2.8 + sin(i + z));
      toe.y = ground(toe.x, toe.z) - 0.26;
      const shoulder = start.clone().lerp(knot, 0.18 + 0.07 * cos(i + z));
      const ridge = start
        .clone()
        .lerp(toe, 0.56)
        .add(new V(0, 1.43, 0));
      const across = new V(-radial.z, 0, radial.x);
      for (const side of [-1, 1]) {
        const ankle = start.clone().addScaledVector(across, side * 0.59);
        forest.tri(ankle, ridge, shoulder, 0x60452b, 0.63 + side * 0.19);
        forest.tri(ankle, ridge, toe, 0x505132, 0.76 + side * 0.18);
      }
    }
    let vine = start;
    for (let i = 1; i < 27; i++) {
      const t = i / 26,
        r = 0.94 - 0.48 * t;
      const p = start
        .clone()
        .lerp(knot, t)
        .add(new V(sin(9 * t + z) * r, 0, cos(9 * t + z) * r));
      forest.stem(vine, p, 0.052, 0x68702c, 0.045, 3);
      vine = p;
    }
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4;
      const dir = new V(cos(a), 0, sin(a));
      const end = knot.clone().addScaledVector(dir, 3 + rand() * 4);
      end.y += rand() * 5;
      crowns.push(end);
      forest.stem(knot, end, 0.34, 0x473627, 0.13);
      for (let j = 0; j < 6; j++) {
        const cluster = end.clone().add(new V(rand() * 5 - 2.5, rand() * 2, rand() * 5 - 2.5));
        forest.solid(
          cluster,
          new V(3.5, 1.72, 3.55),
          i % 2 ? 0x2e6255 : 0x54765a,
          0.79 + rand() * 0.32,
          true
        );
      }
      // 小枝从大冠团边缘探出，枝梢叶簇切开整块暗面。
      for (let n = 0; n < 3; n++) {
        const a = n * 2.4 + i,
          dir = new V(cos(a), 0, sin(a));
        const base = end
          .clone()
          .addScaledVector(dir, 2.5)
          .add(new V(0, 0.5 * sin(n * 1.3), 0));
        const tip = base
          .clone()
          .addScaledVector(dir, 2.26 + 0.34 * cos(n))
          .add(new V(0, -0.95 - 0.54 * cos(i + n), 0));
        forest.stem(end, tip, 0.067, 0x4b4431, 0.019, 3);
        for (let j = 0; j < 8; j++) {
          const p = base.clone().lerp(tip, j / 8);
          const edge = new V(-dir.z, 0, dir.x).multiplyScalar(j % 2 ? 0.83 : -0.83);
          const endLeaf = p
            .clone()
            .add(edge)
            .addScaledVector(dir, 0.69)
            .add(new V(0, -0.4 - 0.31 * cos(j), 0));
          const mid = p
            .clone()
            .lerp(endLeaf, 0.42)
            .add(new V(0, 0.08, 0));
          const tint = n % 2 ? 0x457057 : 0x638357;
          forest.tri(
            p,
            mid.clone().addScaledVector(dir, 0.43),
            endLeaf,
            tint,
            0.66 + 0.21 * sin(j + n)
          );
          forest.tri(
            p,
            mid.clone().addScaledVector(dir, -0.33),
            endLeaf,
            tint,
            0.84 + 0.19 * sin(j + n)
          );
        }
      }
      if (i % 4 !== 1) continue;
      let v = end;
      for (let j = 1; j <= 8; j++) {
        const p = end.clone().add(new V(0.35 * sin(j * 0.6), -j * 1.08, 0.3 * cos(j * 0.8)));
        forest.stem(v, p, 0.044, 0x47502d, 0.045, 3);
        for (const s of [-1, 1]) {
          const mid = p.clone().add(new V(s * 0.24, 0.24, 0.12));
          forest.quad(
            p,
            mid,
            p.clone().add(new V(s * 0.35, -0.23, 0.07)),
            p.clone().add(new V(0.03, -0.24, 0)),
            0x557954,
            0.7 + rand() * 0.42
          );
        }
        v = p;
      }
    }
  }
  // 林下阴生层。沿栈道两边留出灌木断口，避免叶片穿入护栏。
  for (const [x, z, u, v] of margins) {
    for (let i = 0; i < 13; i++) {
      const t = rand(),
        px = x + (u - x) * t + rand() * 1.86 - 0.93,
        pz = z + (v - z) * t + rand() * 1.86 - 0.93;
      const p = new V(px, ground(px, pz) - 0.19, pz);
      const size = 0.46 + rand() * 1.14;
      forest.solid(
        p,
        new V(size, 0.69 * size, size),
        i % 2 ? 0x31532d : 0x446b38,
        0.61 + rand() * 0.57,
        true
      );
      p.y += size * 0.25;
      for (let j = 0; j < 10; j++) {
        const a = j * 2.4 + rand() * 0.6;
        const tip = p
          .clone()
          .add(new V(cos(a) * size, size * (0.53 + rand() * 0.72), sin(a) * size));
        const mid = p
          .clone()
          .lerp(tip, 0.51)
          .add(new V(0, 0.22 * size, 0));
        const side = new V(-sin(a) * 0.18 * size, 0, cos(a) * 0.18 * size);
        const tint = j % 3 ? 0x699f3b : 0x2d7743;
        forest.tri(p, mid.clone().add(side), tip, tint, 0.7 + rand() * 0.43);
        forest.tri(p, mid.clone().sub(side), tip, tint, 0.49 + rand() * 0.3);
      }
    }
  }
  return {
    crowns,
    trees: forest.mesh(root, '通灵·林冠与藤瀑', material),
    leaves: ferns.mesh(root, '通灵·羽状桫椤林', material),
    specimens,
  };
}
