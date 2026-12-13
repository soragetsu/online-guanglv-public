import * as T from 'three';
import { V, ValleyBatch } from './tongling-forest';
import { trail, ground, edge, locate } from './tongling-route';
const { cos, sin, min, max, abs } = Math;
export function carveValley(root: T.Group, mat: T.Material, rand: () => number) {
  const geo = new ValleyBatch(),
    stone = new ValleyBatch(),
    caves = new ValleyBatch();
  const barrier: number[] = [],
    faces: number[] = [];
  const floor = (x: number, z: number) => new V(x, ground(x, z), z);
  for (let x = -510; x < -130; x += 2) {
    let a = floor(x, -210),
      b = floor(x + 2, -210);
    for (let z = -208; z <= 18; z += 2) {
      const c = floor(x, z),
        d = floor(x + 2, z);
      const wet = a.y < -85;
      geo.quad(a, c, d, b, wet ? 0x305455 : 0x475c39, 0.69 + 0.3 * rand());
      a = c;
      b = d;
    }
  }
  // 连续节理面向谷心内收，瀑唇下方掏出水帘洞。
  function cliffs(path: number[][], dark = false) {
    let last: T.Vector3[] = [];
    for (let i = 1; i < path.length; i++) {
      const [x, z, h] = path[i - 1],
        [u, v, k] = path[i],
        n = Math.ceil(Math.hypot(u - x, v - z) / 2.4);
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const t = j / n,
          X = x + (u - x) * t,
          Z = z + (v - z) * t,
          H = h + (k - h) * t;
        const cut = X < -475 && abs(Z + 155) < 22;
        const groove = sin(X * 1.15 + Z * 1.67) * 1.4 + cos(X * 0.55 - Z * 0.32) * 1.9;
        const row: T.Vector3[] = [];
        for (const f of [
          0, 0.06, 0.1, 0.14, 0.19, 0.24, 0.3, 0.37, 0.44, 0.5, 0.59, 0.66, 0.74, 0.83, 0.91, 0.98,
          1,
        ]) {
          const y = -105 + f * (H + 105),
            a = groove * (0.48 + f * 0.55) + sin(y * 0.39 + X * 0.14 + Z * 0.23) + rand() * 1.8;
          const p = new V(X + (cut && y > -78 ? -1 : 1) * a, y, Z + (cut ? 0.18 : 1) * a);
          if (cut) p.x = (y < -79 ? -484 : -481) + a * 0.46;
          row.push(p);
          const m = row.length - 1;
          if (!m || !last.length) continue;
          const moss =
            !cut && (f > 0.91 || sin(y * 0.32 + Z * 0.22) + cos(X * 0.31 + y * 0.12) > 0.98);
          const value = (dark ? 0.44 : 0.61) + 0.18 * f + 0.065 * groove + rand() * 0.12;
          // 复用崖壁轮廓作为镜头阻挡体，不把藤叶和挂石送进物理网格。
          if (y < 16) {
            const k = barrier.length / 3;
            for (const v of [last[m - 1], last[m], p, row[m - 1]]) barrier.push(v.x, v.y, v.z);
            faces.push(k, k + 1, k + 2, k, k + 2, k + 3);
          }
          stone.quad(
            last[m - 1],
            last[m],
            p,
            row[m - 1],
            moss ? 0x437248 : y < -65 ? 0x425c5b : 0x647470,
            value
          );
          if (moss && rand() < 0.83) {
            const r = 0.56 + rand() * 3.1;
            stone.solid(
              p,
              new V(r * 1.5, r * 0.78, r * 1.45),
              rand() < 0.55 ? 0x396c43 : 0x618144,
              value,
              true
            );
            if (rand() < 0.48)
              stone.stem(p, p.clone().add(new V(0.1, -r * 3, 0.2)), 0.13, 0x527445, 0.025, 3);
          }
        }
        last = row;
      }
    }
  }
  cliffs([
    [-132, -25, 9],
    [-156, -4, 27],
    [-226, 2, 39],
    [-324, 6, 57],
    [-371, -33, 65],
    [-397, -91, 91],
    [-454, -102, 113],
    [-478, -128, 104],
    [-481, -137, 100.6],
    [-481, -173, 100.6],
    [-474, -202, 117],
    [-430, -209, 102],
    [-345, -210, 90],
    [-246, -209, 74],
    [-168, -204, 69],
    [-133, -167, 53],
    [-136, -62, 22],
    [-131, -42, 9],
  ]);
  cliffs(
    [
      [-136, -44, 15],
      [-183, -41, 25],
      [-246, -48, 41],
      [-288, -45, 43],
      [-334, -39, 40],
    ],
    true
  );
  cliffs([
    [-350, -98, 58],
    [-291, -100, 79],
    [-258, -94, 61],
    [-246, -96, 54],
    [-257, -121, 49],
    [-299, -116, 76],
    [-352, -104, 79],
    [-395, -100, 95],
  ]);
  cliffs(
    [
      [-430, -169, 36],
      [-397, -174, 61],
      [-337, -166, 56],
      [-283, -171, 76],
      [-232, -172, 48],
      [-194, -168, 34],
      [-177, -151, 28],
      [-173, -118, 24],
    ],
    true
  );
  // 交错岩屏隔开吊桥与初见台。
  cliffs([
    [-162, -108, 40],
    [-179, -112, 57],
    [-206, -113, 63],
    [-225, -115, 47],
  ]);
  cliffs(
    [
      [-246, -136, 52],
      [-224, -138, 41],
      [-213, -141, 33],
      [-205, -144, 21],
    ],
    true
  );
  // 桥下深槽与林下碎石
  for (let i = 0; i < 780; i++) {
    const x = -465 + rand() * 324,
      z = -188 + rand() * 173,
      r = locate(x, z);
    if (r.dist < 4.8 || r.dist > 22 || r.s > 1030 || r.zone === 3 || r.zone === 5) continue;
    const w = min(r.dist - 3.4, 0.6 + rand() ** 2 * 5);
    geo.solid(
      floor(x, z),
      new V(w, w * (0.36 + rand()), w * 0.85),
      rand() < 0.5 ? 0x596959 : 0x486037,
      0.78 + rand() * 0.31,
      true
    );
  }
  // 天缝折梯上空横跨两片岩盖，留一道采光裂口。
  for (const side of [-1, 1])
    for (let i = 0; i < 17; i++) {
      const x = -321 + side * (21 + sin(i * 0.52) * 3),
        z = -42 - i * 3.35;
      caves.solid(new V(x, 10 + sin(i) * 3, z), new V(22, 9, 8), 0x465956, 0.65, true);
      for (let j = 0; j < 6; j++) {
        const p = new V(x + rand() * 22 - 11, 9, z + rand() * 2);
        caves.stem(
          p,
          p.clone().add(new V(1, -12 - rand() * 9, 0.6)),
          1 + rand() * 2,
          0x435452,
          0.08,
          6
        );
      }
    }
  // 暗河廊道沿中心线放样。瀑后只封靠山一侧，天窗断开拱顶。
  for (let i = 39; i < trail.length - 1; i++) {
    const n = Math.ceil(trail[i].p.distanceTo(trail[i + 1].p) / 2);
    let prev: T.Vector3[] = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        s = trail[i].s + (trail[i + 1].s - trail[i].s) * t;
      const hole = abs(s - 1282) < 6 || abs(s - 1358) < 7 || s > 1430;
      const row: T.Vector3[] = [];
      for (let m = 0; m <= 12; m++) {
        const a = (Math.PI * m) / 12,
          rad = 6.8 + sin(s * 0.37 + a) * 0.9 + rand() * 0.89;
        const p = edge(i, t, 1)
          .sub(edge(i, t, 0))
          .normalize()
          .multiplyScalar(rad * cos(a))
          .add(edge(i, t, 0, rad * sin(a) * 1.4 - 1));
        if (m === 0 || m === 12) p.y -= 8;
        row.push(p);
        if (!m || !prev.length || (hole && m > 3 && m < 10) || (s < 1125 && m >= 8)) continue;
        caves.quad(
          prev[m - 1],
          prev[m],
          p,
          row[m - 1],
          m % 4 ? 0x47616a : 0x4f6361,
          0.38 + rand() * 0.31
        );
        if (m === 1 || m === 12) {
          const foot = p.clone().setY(edge(i, t, 0).y - 2.45 + rand() * 1.2);
          caves.solid(foot, new V(2.38, 1.64 + rand(), 2.4), 0x587067, 0.63, true);
        }
        if (m > 2 && m < 10 && rand() < 0.34) {
          const q = p.clone().add(new V(0.17, -1 - rand() * 3.3, 0.15));
          caves.stem(p, q, 0.21 + rand() * 0.78, 0x8c9385, 0.03, 6);
        }
      }
      prev = row;
    }
  }
  // 岩缘水草和溪中砾石沿真实水位分布。
  for (let j = 0; j < 180; j++) {
    const angle = j * 2.4;
    const p = new V(-446 + 34 * cos(angle), -88 + rand() * 0.51, -155 + 28 * sin(angle));
    if (locate(p.x, p.z).dist < 3.7) continue;
    const r = 0.6 + rand() * 1.67;
    stone.solid(
      p,
      new V(r, r * 0.9, r * 0.82),
      j % 2 ? 0x495f54 : 0x576f5e,
      0.67 + rand() * 0.42,
      true
    );
  }
  for (let j = 0; j < 9; j++) {
    const p = new V(-389 + j * 0.7, -80 - j * 1.14, -194 + j * 0.24);
    // 沉积岩向下接到暗河，避免从步道侧面看见悬空石片。
    const height = p.y + 92;
    caves.solid(new V(p.x - 0.45, p.y - height * 0.5, p.z - 0.64),
      new V(3.1, height * 0.5 + 1.26, 2.22), 0x45605a, 0.83, true);
    caves.solid(p, new V(2.35, 0.94, 1.74), 0x92886d, 0.8, true);
    for (let i = 0; i < 5; i++) {
      const r = 0.22 + 0.16 * sin(i * 2.7 + j);
      caves.solid(new V(p.x - 1.5 + i * 0.46, p.y - 0.18, p.z + 1.24),
        new V(0.47, r + 0.38, 0.44), i % 2 ? 0x597358 : 0x75836a, 0.81, true);
    }
  }
  // 裂口透光的体积边界，采用渐隐的多边截面，侧看仍能读出光束。
  const xyz: number[] = [],
    alpha: number[] = [];
  for (const [x, y, z, h, r] of [
    [-321, -51, -64, 58, 5],
    [-254, -61, -81, 28, 3],
    [-299, -91, -188, 18, 4],
    [-225, -91, -186, 17, 3],
    [-168, -68, -71, 27, 2.6],
  ]) {
    for (let k = 0; k < 14; k++) {
      const at = (i: number, t: number) => {
        const a = (i * Math.PI) / 7,
          w = r * (1.2 - t * 0.78);
        xyz.push(x + w * cos(a) + t * h * 0.16, y + h * t, z + w * sin(a) + t * 2);
        alpha.push(0.036 * sin(Math.PI * t) ** 0.6 * (0.75 + 0.25 * cos(a * 5)));
      };
      for (let j = 0; j < 6; j++) {
        const a = j / 6,
          b = (j + 1) / 6;
        at(k, a);
        at(k, b);
        at(k + 1, b);
        at(k, a);
        at(k + 1, b);
        at(k + 1, a);
      }
    }
  }
  const beamGeo = new T.BufferGeometry();
  beamGeo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  beamGeo.setAttribute('alpha', new T.Float32BufferAttribute(alpha, 1));
  const shafts = new T.Mesh(
    beamGeo,
    new T.ShaderMaterial({
      uniforms: { day: { value: 1 } },
      depthWrite: false,
      transparent: true,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      vertexShader:
        'attribute float alpha;varying float amount;void main(){amount=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying float amount;uniform float day;void main(){gl_FragColor=vec4(.81,1.,.89,amount*day);}',
    })
  );
  shafts.name = '通灵·天光';
  shafts.userData.visualRole = 'skip-enhancer';
  root.add(shafts);
  geo.mesh(root, '通灵·溪床', mat);
  caves.mesh(root, '通灵·天缝与盘龙洞', mat);
  return { wall: stone.mesh(root, '通灵·岩溶层理', mat), shafts, barrier, faces };
}
