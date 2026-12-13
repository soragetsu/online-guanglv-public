import * as T from 'three';
import { branch, site } from './river-graph';

type Row = { point: T.Vector3; right: T.Vector3; tangent: T.Vector3; halfWidth: number };
const { sin, cos, PI } = Math;
// 每一簇按世界坐标合批。岩幔、根须与瀑帘共用已有的湿岩和水幕着色器。
export function buildWonders(
  root: T.Group,
  sample: (t: number) => Row,
  stone: T.Material,
  cascade: T.Material,
  clock: { value: number },
  sun: { value: number }
) {
  const meshes: T.Mesh[] = [];
  let v: number[] = [],
    c: number[] = [],
    uv: number[] = [],
    idx: number[] = [];
  function flush(mat = stone) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new T.Mesh(g, mat);
    mesh.userData.visualRole = 'skip-enhancer';
    meshes.push(mesh);
    root.add(mesh);
    v = [];
    c = [];
    uv = [];
    idx = [];
  }
  function surface(w: number, h: number, color: number, fn: (x: number, y: number) => T.Vector3) {
    const base = new T.Color(color);
    for (let i = 0; i <= h; i++)
      for (let j = 0; j <= w; j++) {
        const x = j / w,
          y = i / h,
          p = fn(x, y),
          a = v.length / 3;
        v.push(p.x, p.y, p.z);
        uv.push(x, y);
        const k = 0.66 + 0.16 * sin(x * 31 + y * 3) + 0.13 * cos(y * 27) + 0.14 * sin(x * 11);
        c.push(base.r * k, base.g * k, base.b * k);
        if (i < h && j < w) idx.push(a, a + 1, a + w + 1, a + w + 1, a + 1, a + w + 2);
      }
  }
  function pos(s: number, x: number, y: number) {
    const r = sample((s + 11) / 2443);
    const p = r.point.addScaledVector(r.right, x);
    p.y += y;
    return p;
  }
  function tower(p: T.Vector3, r: number, h: number, color: number, tip = 0) {
    surface(12, 10, color, (x, y) => {
      const a = x * 2 * PI;
      const z =
        r *
        (0.94 + 0.15 * cos(5 * a + y * 2) + 0.12 * sin(a * 3 + y * 4)) *
        (1 - y ** 4) *
        (1 - tip * y);
      return p.clone().add(new T.Vector3(z * cos(a) + 0.11 * r * sin(y * 5), h * y, z * sin(a)));
    });
  }
  for (let s = 227; s < 380; s += 6)
    for (const side of [-1, 1]) {
      tower(pos(s, side * (4.9 + 0.6 * sin(s)), 8.7), 1.15, -3.2 - 1.6 * cos(s), 0x5c8a93, 0.87);
    }
  flush();
  for (const [start, end] of [
    [398, 600],
    [810, 980],
    [1440, 1638],
    [1875, 2090],
    [2090, 2180],
  ]) {
    for (let s = start; s < end; s += 16)
      for (const side of [-1, 1]) {
        const w = sample((s + 11) / 2443).halfWidth;
        tower(pos(s, side * (w + 14), -3), 11, 27 + 17 * sin(s * 0.13 + side) + 13, 0x667a63);
        tower(pos(s, side * (w + 56), -18), 29, 93 + 32 * sin(s), 0x537869);
        for (let j = 0; j < 5; j++)
          tower(
            pos(s + j * 1.8, side * (w + 3.1), 5 + 6 * sin(s + j * 0.2) ** 2),
            3.3,
            5 + 4 * cos(j + s),
            j % 2 ? 0x447637 : 0x235d43
          );
      }
    flush();
  }
  // 天然石拱，留出中部取景口。
  surface(20, 48, 0x897c60, (u, t) => {
    const a = u * 2 * PI,
      b = t * PI,
      r = 3 + sin(t * 18) + 0.35 * sin(a * 5);
    const p = pos(508, (13 + r * cos(a)) * cos(b), -2 + (24 + r * cos(a)) * sin(b));
    return p.addScaledVector(sample(519 / 2443).tangent, r * sin(a));
  });
  flush();
  for (let s = 625; s < 791; s += 4) {
    const side = sin(s) > 0.1 ? 1 : -1;
    for (let i = 0; i < 7; i++)
      tower(
        pos(s + 0.21 * i, side * (4.3 + 0.6 * sin(i + s)), site(s + 11).roof),
        0.14 + 0.14 * sin(i) ** 2,
        -5 - 4 * sin(s + i) ** 2,
        0xb78753,
        0.85
      );
  }
  flush();
  for (const s of [1036, 1105, 1168, 1250, 1392]) {
    const w = sample((s + 11) / 2443).halfWidth;
    for (const side of [-1, 1]) {
      const x = side * (w * 0.84);
      for (let i = 0; i < 9; i++) {
        const p = pos(s + i * 1.2, x + sin(i * 3) * 2, -1);
        tower(p, w * 0.065, 5 + 11 * sin(i + s) ** 2, s < 990 ? 0x547043 : 0x315768, 0.73);
        if (s > 990)
          tower(
            pos(s + i * 1.2, x, site(s + 11).roof),
            w * 0.091,
            -9 - 17 * cos(i + s) ** 2,
            0x428384,
            0.82
          );
      }
    }
  }
  flush();
  // 湖心岩桥与回声廊。桥脚在可漂范围外，中央航路留出净空。
  for (const [s, x, w, h] of [
    [1112, -16, 9, 14],
    [1112, 7, 14, 23],
    [1132, 9, 15, 19],
  ]) {
    const frame = sample((s + 11) / 2443);
    surface(20, 64, 0x48838b, (u, t) => {
      const a = u * 2 * PI,
        b = t * PI,
        r = 2.1 + 1.1 * sin(t * 13 + 1) ** 2 + 0.34 * sin(a * 4 + t * 26);
      const p = frame.point.clone().addScaledVector(frame.right, x + (w + r * cos(a)) * cos(b));
      p.y += -2 + (h + r * cos(a)) * sin(b);
      return p.addScaledVector(frame.tangent, r * sin(a) + sin(b * 4) * 1.3);
    });
  }
  for (let i = 0; i < 36; i++) {
    const m = 1112 + cos(i * 3.5) * 3;
    tower(
      pos(m, -7 + sin(i) * 2, -1.5),
      1.5 + cos(i) * 0.7,
      3 + sin(i * 7) ** 2 * 6,
      0x386d78,
      0.68
    );
  }
  flush();
  // 天坑的垂藤沿外壁高低错落，湿润岩盘从水边伸出。
  for (const side of [-1, 1])
    for (let i = 0; i < 64; i++) {
      const s = 853 + i * 1.63,
        x = side * (sample((s + 11) / 2443).halfWidth + 1.2);
      tower(pos(s, x, -3), 2.5 + 1.3 * sin(i), 5 + 5 * cos(i * 0.6) ** 2, 0x466f47, 0.35);
      const y = 21 + 7 * cos(i * 0.2);
      tower(
        pos(s, x + side * 2.8, y),
        0.14 + 0.09 * sin(i),
        -y * 0.68 - 2 * cos(i * 8),
        0x527238,
        0.7
      );
    }
  flush();
  surface(16, 24, 0xffffff, (u, t) => pos(1774 + (u - 0.5) * 5, 10 + t, 8 * t - 0.3));
  for (const [s, h, w] of [
    [1310, 18, 6],
    [1330, 26, 11],
    [1350, 22, 8],
  ]) {
    surface(30, 36, 0xffffff, (u, t) =>
      pos(
        s + (u - 0.5) * (w + 3 * (1 - t)),
        9 + 1.7 * t + 1.4 * sin(t * 1.8) + 0.18 * cos(36 * u),
        t * h - 0.5
      )
    );
  }
  flush(cascade);
  // 双廊中脊在分流后逐渐接到洞顶，合流前下降露出对侧。
  surface(16, 150, 0x534365, (u, t) => {
    const m = 1680 + 190 * t,
      k = branch(m);
    return pos(
      m - 11,
      (2 * u - 1) * k * (2.05 + 0.4 * sin(m)),
      -1 + 22 * k * (1 - (2 * u - 1) ** 8)
    );
  });
  flush();
  for (let s = 1712; s < 1820; s += 5)
    tower(pos(s, 10.8, -0.5), 1.1, 4 + 5 * sin(s) ** 2, 0x6b9286, 0.81);
  flush();
  // 漂叶与落水涟漪在天坑前后引路，位置由时钟连续推进。
  const leafGeo = new T.CircleGeometry(0.16, 6);
  leafGeo.rotateX(-PI / 2);
  leafGeo.scale(0.62, 1, 1.3);
  const leafMat = new T.MeshBasicMaterial({ color: 0xd5bd46, side: T.DoubleSide });
  const leaves = new T.InstancedMesh(leafGeo, leafMat, 84);
  const dummy = new T.Object3D();
  const path = Array.from({ length: 241 }, (_, i) => sample((771 + i) / 2443));
  leaves.frustumCulled = false;
  root.add(leaves);
  const drops = new T.BufferGeometry();
  const seeds = Array.from({ length: 1200 }, (_, i) => 0.5 + 0.5 * sin(i * 135.17 + i * i * 0.71));
  drops.setAttribute('position', new T.Float32BufferAttribute(seeds, 3));
  const mist = new T.ShaderMaterial({
    uniforms: { clock, sun },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float clock; varying float opacity;
    void main(){float t=fract(position.y+clock*.85);vec3 p=vec3((position.x-.5)*9.,t*(1.-t)*8.*position.z,2.*t+position.z);
    vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(160./-v.z,1.,62.);opacity=.38*(1.-t);}`,
    fragmentShader: `uniform float sun;varying float opacity;void main(){gl_FragColor=vec4(vec3(.66,.9,1.)*sun,opacity*(1.-smoothstep(0.,.5,length(gl_PointCoord-.5))));}`,
  });
  const jets = [1310, 1330, 1350].map((s) => {
    const p = new T.Points(drops, mist);
    p.position.copy(pos(s, 9, 0.2));
    p.rotation.y = Math.atan2(
      sample((s + 11) / 2443).tangent.z,
      -sample((s + 11) / 2443).tangent.x
    );
    p.frustumCulled = false;
    root.add(p);
    return p;
  });
  return {
    update(camera: T.Camera) {
      leaves.visible = camera.position.distanceToSquared(path[120].point) < 170 * 170;
      if (leaves.visible) {
        for (let i = 0; i < leaves.count; i++) {
          const distance = (clock.value * 3.8 + i * 11.43) % 239,
            j = Math.floor(distance);
          const edge = Math.min(1, distance / 10, (239 - distance) / 10);
          dummy.position
            .copy(path[j].point)
            .lerp(path[j + 1].point, distance - j)
            .addScaledVector(path[j].right, sin(i * 11) * 3.6 + 0.43 * sin(distance * 0.2));
          dummy.position.y += 0.037 + 0.016 * sin(clock.value * 3 + i);
          dummy.rotation.set(0.12 * sin(i + clock.value), i + clock.value * 0.34, 0.08);
          dummy.scale.setScalar(edge);
          dummy.updateMatrix();
          leaves.setMatrixAt(i, dummy.matrix);
        }
        leaves.instanceMatrix.needsUpdate = true;
      }
      for (const m of meshes) {
        const b = m.geometry.boundingSphere!;
        m.visible = camera.position.distanceTo(b.center) < b.radius + 145;
      }
      for (const p of jets) p.visible = camera.position.distanceToSquared(p.position) < 10000;
    },
    dispose() {
      leaves.dispose();
      leafMat.dispose();
      mist.dispose();
      drops.dispose();
    },
  };
}
