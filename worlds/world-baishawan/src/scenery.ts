import * as THREE from 'three';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import { Shapes } from './geometry';
import { across, beacon, coastal, islands, mountain, nearestRoad, SEA, shoreX } from './layout';

export function palm(batch: Shapes, x: number, z: number, height: number, base: number) {
  const y = base + height;
  batch.column([x, base + height / 2, z], 0.13, 0.25, height, 0xa07248, 7);
  for (let j = 0; j < 11; j++) {
    const angle = j * 2.4 + x;
    const length = 2.6 + (j % 3) * 0.7;
    const dx = Math.sin(angle);
    const dz = Math.cos(angle);
    const midX = x + dx * length * 0.55;
    const midZ = z + dz * length * 0.55;
    const midY = y + 1.5 - (j % 4) * 0.4;
    const a: Vec3Tuple = [midX + dz * 0.55, midY, midZ - dx * 0.55];
    const b: Vec3Tuple = [midX - dz * 0.55, midY, midZ + dx * 0.55];
    const color = [0x297d4b, 0x88bd39, 0x328e4d, 0x559c37][j % 4];
    batch.triangle([x, y, z], a, b, color);
    batch.triangle(a, [x + dx * length, midY - 1.35, z + dz * length], b, color);
  }
}

function lighthouse(batch: Shapes, ctx: WorldRuntimeContext) {
  const [x, , z] = beacon;
  batch.column([x, 2, z], 3, 3.8, 2.8, 0x555459);
  for (let i = 0; i < 3; i++) {
    batch.column([x, 5.4 + i * 4, z], 1.24 - i * 0.2, 1.44 - i * 0.2, 4, i === 1 ? 0xe73424 : 0xfff8e5);
  }
  batch.column([x, 15.55, z], 1.75, 1.55, 0.34, 0xce231e);
  batch.column([x, 16.5, z], 0.85, 0.85, 1.6, 0xffeb9c);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    batch.column([x + 1.5 * Math.sin(angle), 16.17, z + 1.5 * Math.cos(angle)], 0.05, 0.05, 1, 0xd9261b, 5);
  }
  // 透空护栏和灯室窗棂保留航灯的四面可见性。
  batch.solid(new THREE.TorusGeometry(1.5, 0.055, 5, 24).rotateX(Math.PI / 2), [x, 16.66, z], 0xdf291c);
  for (let j = 0; j < 8; j++) {
    const a = Math.PI * j / 4;
    batch.column([x + 0.88 * Math.sin(a), 16.48, z + 0.88 * Math.cos(a)], 0.06, 0.06, 1.6, 0x762c29, 5);
  }
  batch.column([x, 18.66, z], 0.035, 0.09, 0.96, 0x57262a, 6);
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 2;
    for (let k = 0; k < 3; k++) {
      const r = 1.35 - k * 0.2;
      batch.box([x + r * Math.sin(a), 5.3 + k * 4, z + r * Math.cos(a)], [0.4, 0.81, 0.12], 0x263642, a);
    }
  }
  batch.column([x, 17.75, z], 0.15, 1.42, 1.1, 0xe63025);
  ctx.physics.addStaticCylinder([x, beacon[1] + 9, z], 7, 1.25);
}

export function buildSeafront(ctx: WorldRuntimeContext, ground: Ground) {
  const tower = new Shapes();
  lighthouse(tower, ctx);
  tower.mount(ctx, '白沙湾·黑礁灯塔').position.y = beacon[1] - .7;
  const palms = new Shapes(), woods = new Shapes();
  function tree(x: number, z: number, h: number) {
    const y = ground(x, z);
    if (y < SEA + .65 || nearestRoad(x, z).distance < 10) return;
    palm(palms, x, z, h, y - .2);
    ctx.physics.addStaticCylinder([x, y + h / 2, z], h / 2, .19);
  }
  for (let i = 0; i < coastal.length; i += 1) {
    const [x, , z] = coastal[i];
    if (z > 525 && z < 900 || z < 150 || Math.abs(z - 350) < 34 || Math.abs(z - 704) < 36 ||
        Math.abs(z - 460) < 18 || Math.abs(z - 205) < 32) continue;
    for (const side of [-1, 1]) {
      const [px, , pz] = across(coastal, i, side * (12 + Math.sin(i)));
      tree(px, pz, 8 + Math.sin(i * 17) * 1.5);
    }
    if (z < 550 && z > -1050) tree(shoreX(z) - 40 + Math.sin(i) * 4, z, 7 + Math.cos(i));
  }
  for (const [x, z, r] of islands) {
    for (let i = 0; i < r / 2; i++) {
      const a = i * 2.4, d = r * (.65 + .18 * Math.sin(i));
      tree(x + d * Math.cos(a), z + d * Math.sin(a), 6 + 2 * Math.sin(i * 1.7));
    }
  }
  for (let i = 0; i < mountain.length; i += 2) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const [x, , z] = across(mountain, i, side * (16 + j * 15 + 3 * Math.sin(i + j)));
        if (nearestRoad(x, z).distance < 15 || z > 850 || Math.abs(z - 460) < 15 || z < 150 || Math.abs(z - 205) < 24) continue;
        const y = ground(x, z);
        woods.mound([x, y + 1, z], [6, 6 + 3 * Math.sin(i), 6], [0x337753, 0x578c46, 0x458052][(i + j) % 3], i);
        ctx.physics.addStaticCylinder([x, y, z], 3, 4);
      }
    }
  }
  // 迎宾道西坡、湿地步道两侧补足地形参照，避开停车台和栈桥。
  for (let i = 0; i < 100; i++) {
    const [x, , z] = across(coastal, i % coastal.length, -28 - 45 * Math.abs(Math.sin(i * 23)));
    const y = ground(x, z);
    if (y > SEA + 2) woods.mound([x, y, z], [9, 9 + 4 * Math.cos(i), 8], i % 2 ? 0x43825d : 0x488c42, i);
  }
  for (let i = 0; i < 65; i++) {
    const z = 724 + i * 2.4;
    const x = -565 - 32 * (z - 718) / 164 + (i % 2 ? 1 : -1) * (8 + 16 * Math.abs(Math.sin(i)));
    const y = ground(x, z);
    const h = Math.max(y, SEA) + 2 + Math.sin(i * 2.4);
    woods.column([x, (y + h) / 2, z], .12, .35, h - y, 0x75503d, 6);
    woods.mound([x, h, z], [3.8, 2.35, 3.2], i % 3 ? 0x4d9147 : 0x77a642, i);
  }
  palms.mount(ctx, '白沙湾·滨岸椰林', false, false, true);
  woods.mount(ctx, '白沙湾·山道林带');
  const signs = new Shapes();
  // 新版海岸线只有 15 个控制点，导向牌直接绑定控制点，避免沿用旧版公里采样索引。
  const places: [number, string, string][] = [
    [0, '广旅 · 白沙湾', '前方观景台  ↗'],
    [3, '← 山林回程　游艇港 →', '盐疗中心  ↑'],
    [5, '← 海盐之境', '主沙滩  ↑'],
    [8, '← 风情街　主沙滩 →', '广悦臻酒店  ↑'],
    [11, '星月沙洲 →', '黑礁灯塔  ↑'],
    [14, '灯塔步道 →', '山林回程  ↑'],
  ];
  for (const [index, title, subtitle] of places) {
    const [x, y, z] = across(coastal, index, 10);
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 256;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#106669';
    pen.fillRect(0, 0, 768, 256);
    pen.fillStyle = '#ffcb68';
    pen.fillRect(0, 241, 768, 15);
    pen.textAlign = 'center';
    pen.fillStyle = 'white';
    pen.font = 'bold 66px "Microsoft YaHei", sans-serif';
    pen.fillText(title, 384, 103);
    pen.font = '48px "Microsoft YaHei", sans-serif';
    pen.fillText(subtitle, 384, 192);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.8), new THREE.MeshBasicMaterial({ map }));
    sign.position.set(x, y + 3.5, z);
    ctx.scene.add(sign);
    signs.box([x, y + 3.5, z - 0.11], [5.42, 1.82, 0.18], 0x326260);
    signs.column([x, y + 1.4, z], 0.1, 0.14, 2.8, 0x46585b);
    ctx.physics.addStaticCylinder([x, y + 1.4, z], 1.4, 0.14);
  }
  signs.mount(ctx, '白沙湾·导向牌');
}
