import * as T from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { eaves } from './landscape';
import { roads } from './ridge-road';

// 木构、石基和商品烘到静态批次。店名共用一张手绘纹样图集。
export function market(root: T.Group, ctx: WorldRuntimeContext) {
  const { sin, cos, PI } = Math;
  const materials = new Map<number, T.MeshStandardMaterial>();
  function paint(c: number) {
    if (!materials.has(c)) materials.set(c, new T.MeshStandardMaterial({ color: c }));
    return materials.get(c)!;
  }
  const wood = 0x694331,
    dark = 0x422d26,
    gold = 0xd6a552,
    slate = 0x354448,
    stone = 0x8d8875;
  const boxes = new T.Group();
  root.add(boxes);
  function block(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    solid = false
  ) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), paint(c));
    m.position.set(x, y, z);
    boxes.add(m);
    if (solid) ctx.physics.addStaticBox([x, y, z], [w / 2, h / 2, d / 2]);
    return m;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const g = canvas.getContext('2d')!;
  const shops: [number, number, number, number, number, string, string, number][] = [
    [-40, 32, 14, 1, 2, '山居客栈', '客房   ·   山景茶座', 0x405c53],
    [-25, 32.5, 11.8, 1, 1, '绣  坊', '壮锦   ·   手作', 0x973e2c],
    [19.8, 31, 11, 1, 2, '靖西米粉', '鲜榨   ·   石磨', 0x824328],
    [33.5, 32, 12, 1, 1, '酸 嘢 铺', '青芒   ·   杨桃', 0x3c6553],
    [-37, 49, 15, -1, 1, '山野茶寮', '冷泡茶   ·   八角香', 0x6c492c],
    [32, 49, 13, -1, 2, '广旅小集', '寄存   ·   旅途好物', 0x1d645f],
  ];
  const lightV: number[] = [],
    lightC: number[] = [];
  function glow(
    x: number,
    y: number,
    z: number,
    dx: number,
    dy: number,
    dz: number,
    strength: number
  ) {
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      lightV.push(x + a * dx, y + b * dy, z + b * dz);
      lightC.push(a, b, strength);
    }
  }
  const labels: number[] = [],
    uv: number[] = [],
    dots: number[][] = [];
  const paints = [0xe5cb9b, 0xe7d8b9, 0xd0af80, 0xe6cba0, 0xd5baa0, 0xe3d3b3];
  shops.forEach(([x, z, w, side, stories, title, sub, color], i) => {
    const front = z + side * 3.1,
      porch = front + side * 2.2,
      top = stories === 1 ? 4.59 : 7.57;
    const y0 = i * 160;
    g.fillStyle = '#' + color.toString(16).padStart(6, '0');
    g.fillRect(0, y0, 1024, 160);
    g.strokeStyle = '#edcc83';
    g.lineWidth = 4;
    g.strokeRect(8, y0 + 7, 1008, 146);
    g.textAlign = 'center';
    g.fillStyle = '#fff0c9';
    g.font = 'bold 82px SimSun, serif';
    g.fillText(title, 512, y0 + 91);
    g.font = '30px Microsoft YaHei';
    g.fillText(sub, 512, y0 + 134);
    for (const dx of [62, 120, 178, 846, 904, 962]) {
      g.save();
      g.translate(dx, y0 + 80);
      g.rotate(PI / 4);
      g.strokeRect(-19, -19, 38, 38);
      g.fillRect(-8, -8, 16, 16);
      g.restore();
    }
    // 每块招牌连续写入两组三角形，避免前后立面交错连接。
    function panel(sz: number, width: number, bottom: number, height: number) {
      for (const [a,b] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]) {
        labels.push(x + (a - 0.5) * width, bottom + b * height, sz);
        uv.push(a, 1 - (y0 + 159 - b * 158) / 1024);
      }
    }
    panel(porch + 0.18 * side, 5.6 * side, 2.93, 0.88);
    if (i === 5) panel(z + 3.29, 6.4, 2.95, 1);
    block(x, (top + 0.16) / 2, z, w, top - 0.16, 6.2, paints[i], true);
    block(x, 0.48, z, w + 0.12, 0.68, 6.46, stone);
    // 后街也朝向停车院和河谷，窗台与木格收在石基外缘以内。
    const rear = z - side * 3.1;
    const span = w / 5;
    for (let j = 0; j <= 5; j++) {
      const u = x + (j - 2.5) * span;
      block(u, top / 2, rear, 0.17, top, 0.22, wood);
      if (j === 5) break;
      for (let level = 0; level < stories; level++) {
        const h = 1.94 + level * 3.56;
        const cx = u + span / 2;
        block(cx, h, rear - side * 0.04, 1.62, 1.42, 0.08, 0x335256);
        for (const k of [-2, -1, 0, 1, 2])
          block(cx + k * 0.4, h, rear - side * 0.1, 0.075, 1.5, 0.06, wood);
        for (const dy of [-0.74, 0.35, 0.74])
          block(cx, h + dy, rear - side * 0.09, 1.8, 0.09, 0.14, dark);
        if ((j + level + i) % 3 !== 0) glow(cx, h, rear - side * 0.085, 0.8, 0.7, 0, 0.7);
      }
    }
    for (const h of [0.84, 3.52, top - 0.28]) block(x, h, rear, w, 0.18, 0.25, dark);
    if (stories === 2) {
      block(x, 4.12, rear - side * 0.35, w + 0.35, 0.18, 1.04, slate).rotation.x = -side * 0.21;
      block(x, 3.92, rear - side * 0.82, w + 0.35, 0.16, 0.15, wood);
    }
    glow(x, 0.188, porch, w * 0.7, 0, 6, 0.52);
    for (const end of [-1, 1]) {
      const u = x + end * (w / 2 + 0.1);
      for (const off of [-1.24, 1.24]) {
        block(u, 1.94, z + off, 0.15, 1.36, 1.68, 0x335256);
        for (let k = -3; k <= 3; k++)
          block(u + end * 0.09, 1.94, z + off + k * 0.23, 0.09, 1.45, 0.055, wood);
        block(u + end * 0.13, 1.24, z + off, 0.28, 0.12, 1.94, dark);
        block(u + end * 0.13, 2.65, z + off, 0.31, 0.11, 1.94, dark);
      }
    }
    block(x, 1.93, front + 0.03 * side, w - 0.38, 2.42, 0.14, 0x263b36);
    block(x, 3.72, porch, w + 0.54, 0.43, 0.28, dark);
    block(x, 3.5, porch, w + 0.55, 0.045, 0.29, gold);
    const roof = eaves(w + 1.48, stories === 1 ? 12.8 : 8.6, 1.64 + ((0.23 * i) % 1), paint(slate));
    roof.position.set(x, top, z + 0.46 * side);
    boxes.add(roof);
    block(x, top - 0.1, z, w + 0.7, 0.28, 6.7, dark);
    if (stories === 2) {
      block(x, 4.27, front + 1.21 * side, w + 1.14, 0.24, 3.54, slate).rotation.x = side * 0.19;
      block(x, 5.66, front + side * 0.07, w - 0.53, 1.59, 0.2, 0x324749);
      for (let j = 0; j < 34; j++)
        block(
          x - w / 2 + 0.28 + (j * (w - 0.56)) / 33,
          5.68,
          front + side * 0.21,
          0.075,
          1.76,
          0.13,
          wood
        );
      for (const y of [4.84, 5.44, 6.51]) block(x, y, front + side * 0.16, w, 0.105, 0.24, wood);
      block(x, 4.92, front + side * 0.68, w + 0.2, 0.16, 1.44, wood);
      for (let j = 0; j <= 28; j++)
        block(x - w / 2 + (j * w) / 28, 5.28, front + side * 1.28, 0.08, 0.8, 0.09, dark);
      block(x, 5.7, front + side * 1.28, w + 0.1, 0.12, 0.16, wood);
    }
    const bays = Math.round(w / 3.7);
    for (let j = 0; j <= bays; j++) {
      const u = x - w * 0.5 + (j * w) / bays;
      block(u, top * 0.51, front, 0.21, top, 0.26, wood);
      block(u, 1.98, porch, 0.23, 3.63, 0.23, wood, true);
      block(u, 0.39, porch, 0.37, 0.48, 0.37, stone);
      block(u, 3.32, porch, 0.81, 0.18, 0.29, wood);
      for (const sign of [-1, 1])
        block(u + sign * 0.33, 3.12, porch, 0.11, 0.85, 0.12, wood).rotation.z = -sign * 0.83;
      if (!j || j === bays) {
        dots.push([u + (j ? -0.6 : 0.6), 2.79, porch + side * 0.14]);
        block(u + (j ? -0.6 : 0.6), 2.94, porch + side * 0.14, 0.055, 1.42, 0.055, gold);
      }
      if (j === bays) continue;
      const m = u + w / bays / 2;
      block(m, 1.03, front + 0.33 * side, w / bays - 0.3, 0.14, 0.83, wood);
      for (let h = 0; h < 6; h++)
        block(
          m + (h - 2.5) * 0.43,
          0.63,
          front + 0.22 * side,
          0.409,
          0.74,
          0.38,
          h % 2 ? wood : 0x805837
        );
      glow(m, 2.03, front + 0.111 * side, (w / bays) * 0.43, 0.91, 0, 0.86);
      if (stories === 2) glow(m, 5.7, front + 0.185 * side, (w / bays) * 0.42, 0.75, 0, 1.35);
      if (i === 2 || i === 4 || i === 0) {
        for (let h = -1; h <= 1; h++) {
          const cx = m + h * 0.81;
          const bowl = new T.Mesh(
            new T.CylinderGeometry(0.22, 0.105, 0.17, 12),
            paint(i === 4 ? 0x7e5335 : 0xf2e3c1)
          );
          bowl.position.set(cx, 1.2, front + 0.46 * side);
          boxes.add(bowl);
          for (let k = 0; k < 3; k++)
            block(cx, 1.33 + k * 0.23, front + side * 0.15, 0.57, 0.045, 0.16, wood);
          block(cx, 2.11, front + side * 0.16, 0.59, 0.57, 0.05, 0x997044);
          for (let k = -1; k <= 1; k++)
            block(cx + k * 0.16, 2.11, front + side * 0.2, 0.055, 0.45, 0.04, 0xe2b97a);
        }
      } else if (i === 1 || i === 5) {
        for (let h = 0; h < 5; h++) {
          const c = m + (h - 2) * 0.53;
          block(
            c,
            2.38,
            front + side * 0.28,
            0.49,
            1.2 + 0.13 * sin(h),
            0.08,
            [0x256867, 0xa54729, 0xd7a459][(j + h) % 3]
          );
          for (let t = -1; t <= 1; t++)
            block(c, 2.43 + t * 0.28, front + side * 0.33, 0.15, 0.15, 0.04, 0xe8c979).rotation.z =
              PI / 4;
        }
      } else {
        for (let h = 0; h < 3; h++) {
          const pot = new T.Mesh(new T.CylinderGeometry(0.32, 0.22, 0.23, 10), paint(0xb27c40));
          pot.position.set(m + (h - 1) * 0.78, 1.21, front + 0.4 * side);
          boxes.add(pot);
          for (let t = 0; t < 6; t++) {
            const fruit = new T.Mesh(
              new T.IcosahedronGeometry(0.125),
              paint([0xe8ad40, 0x89a342, 0xbd5035][h])
            );
            fruit.position.set(
              pot.position.x + 0.17 * cos(t * 2.4),
              1.33 + t * 0.02,
              pot.position.z + 0.17 * sin(t * 2.4)
            );
            boxes.add(fruit);
          }
        }
      }
    }
    for (const sign of [-1, 1]) {
      const u = x + sign * (w / 2 + 0.06);
      for (const d of [-2.7, 0, 2.7]) block(u, top / 2, z + d, 0.16, top, 0.21, wood);
      for (const h of [1, 3.5, top - 0.4]) block(u, h, z, 0.18, 0.2, 6.38, dark);
    }
    for (let j = 0; j < 20; j++)
      block(
        x + ((j - 9.5) * w) / 20,
        0.169,
        front + 1.2 * side,
        w / 20 - 0.025,
        0.022,
        2.6,
        0x9e805c
      );
  });
  // 街上悬挂短幅染布，避开通车空间。
  for (const x of [-39, -32, 25, 33, 37]) {
    for (let i = -5; i <= 5; i++) {
      const y = 4.5 + 0.029 * i * i;
      block(x, y, 41 + i * 0.75, 0.037, 0.039, 0.79, dark).rotation.x = -i * 0.077;
      const c = [0x92452d, 0xd3a554, 0x23605f, 0x49776b][(i + 5) % 4];
      block(x, y - 0.32, 41 + i * 0.75, 0.033, 0.64, 0.54, c);
      block(x, y - 0.35, 41 + i * 0.75, 0.048, 0.205, 0.205, 0xf1db9e).rotation.x = 0.785;
    }
  }
  for (const x of [-8.8, -4.4, 4.4, 8.8]) glow(x, 0.185, 30, 4.7, 0, 6.4, 0.73);
  for (const x of [-16, 16]) for (const z of [48, 70, 84]) glow(x, 0.179, z, 6.7, 0, 7.3, 0.48);
  for (let j = 0; j < 13; j++) glow(j * 6 - 36, 0.183, 41, 5, 0, 4.5, 0.33);
  const glowGeo = new T.BufferGeometry();
  glowGeo.setAttribute('position', new T.Float32BufferAttribute(lightV, 3));
  glowGeo.setAttribute('light', new T.Float32BufferAttribute(lightC, 3));
  const baked = new T.Mesh(
    glowGeo,
    new T.ShaderMaterial({
      uniforms: { night: { value: 0 } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      vertexShader: `attribute vec3 light;varying vec3 lamp; void main(){lamp=light;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 lamp;uniform float night;void main(){
      float fall=lamp.z>.8?1.-smoothstep(.7,1.45,length(lamp.xy)):pow(max(0.,1.-dot(lamp.xy,lamp.xy)),2.);
      gl_FragColor=vec4(vec3(1.,.48,.12),fall*lamp.z*night*(lamp.z>.8?.65:.48));
   }`,
    })
  );
  baked.material.forceSinglePass = true;
  root.add(baked);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const signs = new T.BufferGeometry();
  signs.setAttribute('position', new T.Float32BufferAttribute(labels, 3));
  signs.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const board = new T.Mesh(signs, new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }));
  root.add(board);
  const lamps = new T.InstancedMesh(
    new T.SphereGeometry(0.275, 10, 8),
    new T.MeshBasicMaterial({ color: 0xe65f26 }),
    dots.length
  );
  dots.forEach(([x, y, z], i) =>
    lamps.setMatrixAt(i, new T.Matrix4().makeScale(1, 1.34, 1).setPosition(x, y, z))
  );
  root.add(lamps);
  // 山肩木亭与临崖长廊，路侧开口通向同标高的停靠台。
  const r = roads[3],
    p = r.rows.reduce((a, b) =>
      Math.abs(a.x - 251) + Math.abs(a.z + 43) < Math.abs(b.x - 251) + Math.abs(b.z + 43) ? a : b
    );
  const y = p.y;
  block(236.4, y - 0.44, -43, 18.8, 0.84, 19, wood, true);
  for (const x of [229, 236])
    for (const z of [-47, -39]) block(x, y + 1.9, z, 0.33, 3.8, 0.33, dark, true);
  const tea = eaves(11, 12, 2.56, paint(slate));
  tea.position.set(232.5, y + 3.8, -43);
  boxes.add(tea);
  for (const z of [-52.3, -33.7]) block(236, y + 0.5, z, 18, 1.04, 0.19, wood, true);
  block(227.1, y + 0.5, -43, 0.18, 1.04, 18.6, wood, true);
  for (const z of [-47, -39]) block(232.5, y + 3.67, z, 9, 0.26, 0.24, wood);
  for (const x of [229, 236]) block(x, y + 3.66, -43, 0.24, 0.28, 10, wood);
  for (let j = 0; j < 25; j++)
    block(227.7 + 0.74 * j, y - 0.008, -43, 0.715, 0.064, 18.56, j % 3 === 0 ? 0x906343 : 0x916c50);
  block(233, y + 0.86, -43, 1.1, 0.15, 2.2, wood, true);
  block(233, y + 0.4, -43, 0.46, 0.8, 0.62, dark);
  for (const z of [-43.7, -42.3]) block(233, y + 1.05, z, 0.18, 0.23, 0.18, 0x93a89b);
  block(231, y + 0.25, -43, 1, 0.58, 6, stone, true);
  ctx.registerBenchSeats(
    'gl-ridge-tea',
    '东岭茶亭',
    231,
    -43,
    y + 0.54,
    Math.PI * 0.5,
    4,
    2,
    false
  );
  for (let i = 0; i < 14; i++) block(227.6 + i * 1.45, y - 16, -48, 0.3, 31.6, 0.3, dark);
  const village = new T.Vector3(0, 2, 44);
  return () => {
    const near = ctx.camera.position.distanceToSquared(village) < 90 ** 2;
    const night = ctx.getEnvironmentSnapshot().nightFactor;
    baked.visible = near && night > 0.02;
    baked.material.uniforms.night.value = night;
    board.visible = lamps.visible = near;
    if (near)
      lamps.material.color.setRGB(
        0.94 + ctx.getEnvironmentSnapshot().nightFactor * 2.4,
        0.18 + 0.43 * ctx.getEnvironmentSnapshot().nightFactor,
        0.035
      );
  };
}
