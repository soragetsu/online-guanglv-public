import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Shapes } from './geometry';
import { seaLevel } from './survey';
export const LAND = seaLevel + 2.15;
import type { Ground } from './terrain';
import { columns, rows, reach, total, type GridPoint, type SaltBed } from './salt-bed';

export const beachTap = { x: 39, z: 1.1 };
export const yardZ = 26.5;
export const bedX = (demo: boolean) => demo ? 51 : 44;
const cell = 0.08;
const width = columns * cell,
  depth = rows * cell;
const base = LAND + 0.63;
const wood = 0x964f2d,
  honey = 0xe2a15a,
  dark = 0x633d30,
  teal = 0x127674;

function bucket(target: Shapes, x: number, y: number, z: number) {
  target.column([x, y + 0.23, z], 0.29, 0.22, 0.46, honey, 16);
  for (const h of [0.07, 0.37]) target.column([x, y + h, z], 0.24 + h * 0.16, 0.24 + h * 0.16, 0.044, dark, 16);
  target.column([x, y + 0.465, z], 0.25, 0.25, 0.01, 0x42c8c4, 16);
  target.solid(new THREE.TorusGeometry(0.28, 0.02, 6, 20, Math.PI), [x, y + 0.42, z], dark);
}

function makeSurface() {
  const grid = new THREE.PlaneGeometry(width, depth, columns - 1, rows - 1).rotateX(-Math.PI / 2);
  const pos = grid.getAttribute('position');
  const layer = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
  grid.setAttribute('salt', layer);
  const material = new THREE.ShaderMaterial({
    uniforms: { sun: { value: 1 }, clock: { value: 0 }, filling: { value: 0 } },
    vertexShader: `
      attribute vec2 salt;
      varying vec2 grain;
      varying vec3 point, slope;
      void main(){
        grain = salt;
        point = (modelMatrix * vec4(position,1.)).xyz;
        slope = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
      }`,
    fragmentShader: `
      varying vec2 grain;
      varying vec3 point, slope;
      uniform float sun, clock, filling;
      float hash(vec2 p){
        vec3 q = fract(p.xyx * vec3(.1031,.11369,.13787));
        q += dot(q,q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      void main(){
        vec2 p = point.xz;
        float speck = hash(floor(p*88.));
        float patchiness = hash(floor(p*16.));
        float white = smoothstep(.1,.95,grain.x + .35*(patchiness-.5));
        float wave = sin(p.y*31.+clock*1.8 + sin(p.x*5.))*sin(p.x*9.+clock);
        vec3 eye = normalize(cameraPosition - point);
        vec3 n = normalize(slope + vec3(speck-.5,0.,patchiness-.5)*.14);
        float light = dot(n, normalize(vec3(-.55,.78,.46)));
        float shine = pow(max(0.,dot(n,normalize(eye+vec3(.24,1.,-.4)))),60.);
        vec3 crystal = mix(vec3(.15,.31,.46),vec3(1.22,1.12,.97),smoothstep(.02,.94,light));
        crystal *= .73+.34*speck+.16*patchiness;
        crystal *= 1.-.24*min(1.,max(0.,grain.x-1.)*.11)*(1.-light);
        crystal += step(.976,speck)*.45 + .21*shine;
        float ripple = .5+.5*sin(p.y*7.+.9*sin(p.x*2.+clock)+wave*.3);
        vec3 wet = mix(vec3(.025,.087,.092),vec3(.03,.48,.5),filling);
        float reflection = smoothstep(.86,.92,cos(p.x*2.8+wave*.15))*smoothstep(.3,1.,ripple);
        wet += vec3(.18,.22,.18)*(ripple*.21 + .11*wave + .56*shine + reflection*.12);
        wet += (.054+.06*speck)*grain.y + .18*pow(1.-eye.y,2.);
        gl_FragColor=vec4(mix(wet,crystal,white)*sun,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(grid, material);
  mesh.name = '白沙湾·结晶盐床';
  const bank = new Float32Array(total);
  const noise = Float32Array.from(bank, (_, i) => Math.sin(i * 36.74 + Math.sin(i * 77.21) * 5));
  function draw(bed: SaltBed) {
    bank.fill(0);
    for (const ridge of bed.ridges ?? []) {
      const height = Math.min(12, 2.5 + Math.sqrt(ridge.mass) * 0.47);
      for (let dx = -reach; dx < reach; dx++) {
        const x = ridge.x + dx;
        if (x < 0 || x >= columns) continue;
        const crest = height * Math.sqrt(1 - ((dx + 0.5) / reach) ** 2);
        for (let j = 0; j < 5; j++) {
          const i = (ridge.y - j) * columns + x;
          bank[i] += crest * (1 - Math.abs(j - 2) / 3);
        }
      }
    }
    const ready = bed.phase === 'ready';
    const water = bed.depth * (1 - bed.progress);
    material.uniforms.filling.value = Math.min(1, water / 3);
    for (let i = 0; i < pos.count; i++) {
      const salt = ready ? bed.grains[i] + bank[i] : bed.progress;
      // 只平滑盐堆的显示轮廓，耙压和装筐使用原始盐量。
      const left = i % columns ? i - 1 : i,
        right = i % columns === columns - 1 ? i : i + 1;
      const up = i < columns ? i : i - columns,
        down = i >= pos.count - columns ? i : i + columns;
      const neighbors = bed.grains[left] + bed.grains[right] + bed.grains[up] + bed.grains[down];
      const mound = ready ? 0.46 * salt + 0.135 * neighbors + 0.45 * bank[i] : salt;
      const h =
        (0.068 * Math.min(1, mound) + 0.5 * (1 - Math.exp(-Math.max(0, mound - 1) * 0.095))) * (1 + noise[i] * 0.105);
      pos.setY(i, water * 0.012 + h);
      layer.setXY(i, Math.max(salt, mound * 0.7), bed.marks[i] / 101);
    }
    pos.needsUpdate = layer.needsUpdate = true;
    grid.computeVertexNormals();
  }
  return { mesh, draw };
}

export function buildSaltYard(ctx: WorldRuntimeContext, ground: Ground) {
  const frames = new Shapes();
  const booth = new Shapes();
  const { x, z } = beachTap;
  const y = ground(x, z);
  booth.box([x, y + 0.18, z], [1.6, 0.36, 0.8], wood);
  bucket(booth, x - 0.34, y + 0.36, z);
  booth.column([x + 0.58, y + 1.12, z], 0.04, 0.06, 2.5, honey);
  booth.box([x + 0.58, y + 1.95, z + 0.74], [0.065, 0.63, 1.52], teal);
  booth.mount(ctx, '白沙湾·主滩取水', false, true);
  const flag = document.createElement('canvas');
  flag.width = 512;
  flag.height = 192;
  const ink = flag.getContext('2d')!;
  ink.fillStyle = '#ffebba';
  ink.font = 'bold 92px sans-serif';
  ink.fillText('盐田取水', 72, 128);
  const imprint = new THREE.CanvasTexture(flag);
  imprint.colorSpace = THREE.SRGBColorSpace;
  const marker = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 0.57),
    new THREE.MeshBasicMaterial({ map: imprint, alphaTest: 0.35 }),
  );
  marker.rotation.y = -Math.PI / 2;
  marker.position.set(x + 0.54, y + 1.95, z + 0.74);
  ctx.scene.add(marker);
  ctx.physics.addStaticBox([x, y + 0.3, z], [0.8, 0.3, 0.4]);

  const personal = new Shapes();
  const panels = [false, true].map((demo) => {
    const cx = bedX(demo);
    const rim = demo ? frames : personal;
    const surface = makeSurface();
    surface.mesh.position.set(cx, base, yardZ);
    ctx.scene.add(surface.mesh);
    rim.box([cx, base - 0.29, yardZ], [width + 0.3, 0.56, depth + 0.28], wood);
    ctx.physics.addStaticBox([cx, base - 0.26, yardZ], [width / 2 + 0.16, 0.36, depth / 2 + 0.16]);
    for (const side of [-1, 1]) {
      rim.box([cx + side * 2.63, base + 0.07, yardZ], [0.14, 0.23, depth + 0.29], honey);
      rim.box([cx, base + 0.05, yardZ + side * 1.99], [width, 0.18, 0.14], side === 1 ? honey : teal);
      for (let j = 0; j < 4; j++)
        rim.box([cx + side * 2.63, base + 0.19, yardZ - 1.8 + j * 1.2], [0.16, 0.025, 0.09], dark);
    }
    // 青色集盐槽上的金色箭头指向竹筐。
    rim.box([cx, base - 0.03, yardZ - 2.2], [width, 0.15, 0.32], dark);
    for (let i = -3; i <= 3; i++)
      for (const side of [-1, 1]) {
        rim.box(
          [cx + i * 0.67 + side * 0.055, base + 0.15, yardZ - 1.99],
          [0.145, 0.014, 0.045],
          0xffdd85,
          -side * 0.55,
        );
      }
    const placard = document.createElement('canvas');
    placard.width = 768;
    placard.height = 124;
    const map = new THREE.CanvasTexture(placard);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.45), new THREE.MeshBasicMaterial({ map }));
    sign.position.set(cx, base - 0.28, yardZ + 2.073);
    ctx.scene.add(sign);
    let prior = '';
    function draw(bed: SaltBed) {
      surface.draw(bed);
      const label = demo
        ? '收盐画灯塔'
        : '我的盐田  ·  ' +
          (bed.phase === 'ready' ? '结晶' : bed.progress > 0.52 ? '泛白' : bed.depth ? '湿润' : '待引水');
      if (label === prior) return;
      prior = label;
      const g = placard.getContext('2d')!;
      g.fillStyle = demo ? '#914d29' : '#095859';
      g.fillRect(0, 0, 768, 124);
      g.fillStyle = '#fff3ce';
      g.textAlign = 'center';
      g.font = 'bold 76px sans-serif';
      g.fillText(label, 384, 87);
      map.needsUpdate = true;
    }
    return { draw, sign, mesh: surface.mesh, uniforms: surface.mesh.material.uniforms };
  });
  const cx = bedX(false);
  personal.box([cx - 2.98, base + 0.03, yardZ], [0.55, 0.45, 3.9], dark);
  personal.box([cx - 2.98, base + 0.26, yardZ], [0.47, 0.02, 3.85], 0x42c8c4);
  const pail = new Shapes();
  bucket(pail, 0, 0, 0);
  const jug = pail.mount(ctx, '白沙湾·引水桶', false, true);
  const stream = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.12, 1, 10),
    new THREE.MeshBasicMaterial({ color: 0xa2f8f6 }),
  );
  stream.visible = false;
  ctx.scene.add(stream);
  for (let i = 0; i <= 12; i++) {
    personal.box([cx + 2.63, base + 0.2, yardZ + 1.55 - i * 0.25], [i % 4 ? 0.07 : 0.14, 0.026, 0.035], dark);
  }
  for (const side of [-1, 1]) {
    personal.box([cx - 2.65, base + 0.43, yardZ + side * 0.49], [0.16, 1, 0.14], wood);
    for (const end of [-1, 1])
      personal.column([cx + 2.69 * side, base + 1.24, yardZ + 2 * end], 0.032, 0.05, 2.8, dark);
  }
  personal.box([cx - 2.65, base + 0.88, yardZ], [0.23, 0.12, 1.24], honey);
  const other = personal.mount(ctx, '白沙湾·个人田埂', false, true);
  frames.box([bedX(true), base + 0.08, yardZ - 2.34], [width, 0.16, 0.065], wood);
  frames.mount(ctx, '白沙湾·晒盐场', false, true);
  const gate = new Shapes();
  gate.box([0, 0, 0], [0.16, 0.47, 0.86], teal);
  gate.box([0, 0.37, 0], [0.06, 0.56, 0.08], honey);
  gate.box([0, 0.66, 0], [0.16, 0.08, 0.52], wood);
  const door = gate.mount(ctx, '白沙湾·水闸');
  const flow = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.05, 0.77),
    new THREE.MeshBasicMaterial({ color: 0x8feedf }),
  );
  flow.rotation.z = -0.3;
  flow.position.set(cx - 2.4, base + 0.18, yardZ);
  ctx.scene.add(flow);
  const canopy = new Shapes();
  for (let j = 0; j < 13; j++) canopy.box([0, 0, (j - 6) * 0.32], [5.64, 0.04, 0.32], j % 2 ? 0xf9e7b7 : 0x13998d);
  const shade = canopy.mount(ctx, '白沙湾·雨棚');
  shade.position.set(cx, base + 2.64, yardZ);

  const tool = new Shapes();
  tool.box([0, 0.09, 0], [reach * cell * 2.12, 0.13, 0.1], wood);
  tool.box([0, 0.152, 0], [reach * cell * 2.12, 0.025, 0.11], honey);
  for (let i = -5; i <= 5; i++) tool.box([i * 0.12, 0.005, 0], [0.043, 0.1, 0.073], dark);
  tool.solid(new THREE.CylinderGeometry(0.035, 0.044, 1.65, 10).rotateX(1.21), [0, 0.42, 0.78], honey);
  for (const side of [-1, 1]) tool.box([side * 0.2, 0.15, 0.22], [0.045, 0.052, 0.6], wood, -side * 0.76);
  const rake = tool.mount(ctx, '白沙湾·木耙', false, true);
  rake.visible = false;

  const wagon = new Shapes();
  wagon.box([0, 0.3, 0], [1, 0.16, 1.06], wood);
  for (const s of [-1, 1]) {
    wagon.solid(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 16).rotateZ(Math.PI / 2), [s * 0.51, 0.25, 0], dark);
    wagon.solid(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 16).rotateZ(Math.PI / 2), [s * 0.51, 0.25, 0], honey);
    wagon.box([s * 0.37, 0.47, 0.66], [0.065, 0.07, 1.32], wood);
  }
  wagon.solid(new THREE.CylinderGeometry(0.48, 0.36, 0.48, 24, 1, true), [0, 0.61, 0], 0xc27b38);
  wagon.column([0, 0.38, 0], 0.36, 0.36, 0.025, dark, 24);
  for (let i = 0; i < 8; i++) {
    const radius = 0.375 + i * 0.016;
    wagon.solid(
      new THREE.TorusGeometry(radius, 0.012, 5, 24).rotateX(Math.PI / 2),
      [0, 0.41 + i * 0.063, 0],
      i % 3 ? 0xf6b85f : dark,
    );
  }
  for (let j = 0; j < 20; j++) {
    const a = (j * Math.PI) / 10;
    wagon.solid(
      new THREE.BoxGeometry(0.026, 0.5, 0.02).rotateX(0.245),
      [0.43 * Math.sin(a), 0.62, 0.43 * Math.cos(a)],
      0xffd996,
      a,
    );
  }
  const cart = wagon.mount(ctx, '白沙湾·运盐车', false, true);
  const mound = new Shapes();
  mound.column([0, 0, 0], 0.43, 0.34, 0.4, 0xf2efde, 24);
  for (let i = 0; i < 46; i++) {
    const radius = Math.sqrt(i / 46) * 0.35;
    mound.mound(
      [Math.sin(i * 2.4) * radius, 0.24 - radius * 0.26, Math.cos(i * 2.4) * radius],
      [0.095, 0.083, 0.095],
      i % 3 ? 0xfffdf1 : 0xe2edf0,
      i,
    );
  }
  const pile = mound.mount(ctx, '白沙湾·筐中盐', false, true);
  cart.add(pile);
  function load(amount: number) {
    pile.visible = amount > 0;
    const fill = Math.min(1, amount / total);
    pile.scale.set(0.83 + 0.17 * fill, 0.35 + 0.65 * fill, 0.83 + 0.17 * fill);
    pile.position.y = 0.37 + fill * 0.43;
  }
  const grains = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.028),
    new THREE.MeshBasicMaterial({ color: 0xfff9e2 }),
    156,
  );
  grains.frustumCulled = false;
  grains.visible = false;
  grains.name = '白沙湾·飞盐';
  ctx.scene.add(grains);
  const transform = new THREE.Matrix4();
  let flight = 1, origin = 0, scatter = 0, final = false;
  function deposit(x: number, last: boolean) {
    flight = 0;
    origin = x;
    final = last;
  }
  function animate(dt: number, point: GridPoint | undefined, speed: number, pour: number) {
    let count = 0;
    const cx = bedX(true);
    function add(x: number, y: number, z: number) {
      transform.makeTranslation(cx + x, base + y, yardZ + z);
      grains.setMatrixAt(count++, transform);
    }
    scatter += dt * (3 + speed * 4);
    if (point && speed > 0) {
      for (let i = 0; i < 12 + speed * 24; i++) {
        const t = (scatter + i * 0.618) % 1;
        const x = (point.x - 32) * cell + Math.cos(i * 7.1) * 0.56;
        add(x, 0.16 + Math.sin(t * Math.PI) * (0.15 + speed * 0.21), (point.y - 25) * cell - t * 0.33);
      }
    }
    flight += dt / (final ? 0.68 : 0.44);
    if (flight < 1) {
      for (let i = 0; i < 120; i++) {
        const t = Math.max(0, Math.min(1, flight * 1.36 - (i % 19) * 0.02));
        const slide = Math.max(0, (t - 0.36) / 0.64);
        const x = final ? Math.sin(i * 1.76) * 2.42 : origin + 0.49 * Math.sin(i * 8);
        const z = final ? 1.8 - 3.6 * ((i * 0.37) % 1) : -1.48;
        add(x * (1 - slide) + Math.sin(i) * 0.1, 0.17 + 0.14 * Math.cos(i) ** 2 +
          Math.sin(slide * Math.PI) * 0.31, z - (z + 2.17) * Math.min(1, t / 0.36) - 0.77 * slide);
      }
    }
    if (pour > 0) {
      for (let i = 0; i < 90; i++) {
        const t = (pour * 2 + i * .618) % 1;
        const spread = Math.sin(i * 13) * (.12 + t * .3);
        add(spread, .44 + pour * .62 - t * t * .8, -2.31 + t * 1.25 + Math.sin(i) * .1);
      }
    }
    grains.count = count;
    grains.visible = count > 0;
    if (count) grains.instanceMatrix.needsUpdate = true;
  }
  function focus(on: boolean) {
    for (const mesh of [other, panels[0].mesh, panels[0].sign, door, jug]) mesh.visible = !on;
    if (!on) {
      grains.visible = false;
      flight = 1;
    }
  }
  return { panels, cart, load, rake, door, flow, shade, base, cell, jug, stream, focus, deposit, animate };
}
