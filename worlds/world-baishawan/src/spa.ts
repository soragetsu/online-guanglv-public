import * as THREE from 'three';
import { CC0_ASSETS, type WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import { Shapes } from './geometry';
import { saltDoor } from './layout';
import { palm } from './scenery';

// 以西门为原点，向东进馆，向南为正。指引、停留机位与家具共用局部坐标。
export const stops = [
  { x: 7, z: 0, name: '接待', hint: '欢迎来白沙湾。想试试躺在盐水上，还是先去看看海？' },
  { x: 18, z: 0, name: '更衣寄存', hint: '' },
  { x: 35, z: 0, name: '入盐池', hint: '' },
  { x: 10, z: 14, name: '扫盐成画', hint: '' },
  { x: 17, z: 31, name: '观盐田', hint: '海水引入盐田，日晒蒸发，卤水逐渐浓缩，盐晶析出后收盐。' },
  { x: 19, z: -10, name: '听泉', hint: '盐晶庭院 · 水声从棕榈叶下传来。' },
  { x: 46, z: -30, name: '探盐晶洞', hint: '岩盐晶体在暖光下呈现出透亮的琥珀色。' },
  { x: 42, z: 25, name: '温盐小憩', hint: '躺在暖色盐砖上，听一会儿水声。' },
  { x: 57, z: 35, name: '品茶', hint: '海景茶室 · 窗外是滨海道和北部湾。' },
  { x: 67, z: 0, name: '临海观景', hint: '无边池 · 沿木露台可绕回庭院。' },
];

export function buildSpa(ctx: WorldRuntimeContext) {
  const planting = new Shapes();
  const shell = new Shapes(), interior = new Shapes(), glow = new Shapes(), crystal = new Shapes();
  const white = 0xfff5e1, wood = 0x814732, gold = 0xd49a58, blue = 0x126080;
  const [ox, oy, oz] = saltDoor;
  function block(batch: Shapes, x: number, z: number, w: number, d: number, h: number, color: number, yaw = 0) {
    batch.box([x, h / 2, z], [w, h, d], color, yaw);
    ctx.physics.addStaticBox([x + ox, oy + h / 2, z + oz], [w / 2, h / 2, d / 2], yaw);
  }
  function label(title: string, x: number, y: number, z: number, width: number, yaw = -Math.PI / 2) {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 144;
    const g = canvas.getContext('2d')!;
    g.font = 'bold 112px sans-serif';
    g.fillStyle = '#fff8de';
    g.textAlign = 'center';
    g.fillText(title, 384, 113, 740);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, width * .1875),
      new THREE.MeshBasicMaterial({ map, alphaTest: .35 }));
    sign.position.set(x + ox, y + oy, z + oz);
    sign.rotation.y = yaw;
    ctx.scene.add(sign);
  }

  // 落客道、门廊、弧形幕墙。门洞留出 6 米通行宽度。
  shell.box([24, -.095, 0], [88, .24, 102], 0xf2dfbf);
  const loop = new THREE.RingGeometry(12, 19, 72, 1, Math.PI / 2, Math.PI).scale(1, 2.55, 1).rotateX(-Math.PI / 2);
  shell.solid(loop, [-1, .044, 0], 0x59646b);
  for (let i = 0; i < 30; i++) {
    const a = Math.PI / 2 + i * Math.PI / 30;
    shell.box([-1 + 15.5 * Math.cos(a), .05, 39.5 * Math.sin(a)], [.13, .01, 1.65], white,
      Math.atan2(-15.5 * Math.sin(a), 39.5 * Math.cos(a)));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const z = side * (8 + i * 6);
      const x = -9 + i * i * .22;
      palm(planting, x, z, 7 + 2 * Math.sin(z), 0);
      block(shell, x, z, 2, 3, .55, white);
      for (let k = -2; k <= 2; k++) planting.mound([x, .6, z + k * .73], [1.1, 1, .92], k % 2 ? 0x6ba44b : 0x438462);
    }
    for (let i = 0; i < 16; i++) {
      const z = i * 2 + 1;
      const x = z * z / 126;
      const yaw = side * Math.atan(z / 63);
      const span = 2 / Math.cos(yaw) + .035;
      if (i >= 2) block(shell, x, side * z, .35, span, 13, i % 3 ? 0x186078 : 0x20718a, yaw);
      else shell.box([x, 8.35, side * z], [.35, 9.3, span], blue, yaw);
      shell.box([x - .24, 8.4, side * z], [.2, 9.2, .13], white, yaw);
      shell.box([x, 13.3, side * z], [2.1, .78, span + .3], white, yaw);
      shell.box([x - 1, 3.85, side * z], [5, .38, span + .4], white, yaw);
    }
    block(shell, 8.3, side * 38.8, .65, 14, 8, white);
    block(shell, 8, side * 32, 1.4, 1.4, 13, wood);
    block(shell, 36, side * 46, 56, .5, 8, white);
    shell.box([36, 8.25, side * 39], [59, .6, 16], white);
    block(shell, 63.7, side * 25, .24, 42, .85, wood);
    for (let i = 1; i <= 11; i++) shell.box([63.7, 4, side * i * 4], [.32, 8, .28], white);
    shell.box([63.7, 9.95, side * 16], [.55, 6.1, 32], wood);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const x = 4 + i * 6;
      palm(planting, x, side * 49, 6 + Math.sin(i) * 2, 0);
      ctx.physics.addStaticCylinder([ox + x, oy + 3, oz + side * 49], 3, .22);
      for (let j = 0; j < 4; j++) planting.mound([x + j * 1.5, .4, side * 49], [1.3, .95, 1.3], j % 2 ? 0x56a058 : 0x407f55);
    }
    shell.box([43, .041, side * 54], [88, .03, 7], 0x59646b);
    shell.box([-1, .041, side * 47], [7, .03, 14], 0x59646b);
  }
  // 滨海道南北两处接驳随路弯收口，避免路面越过海侧车道。
  for (const side of [-1, 1]) {
    const end = side > 0 ? 108 : 92;
    shell.quad([87, .058, side * 50.5], [end, -.12, side * 50.5],
      [end, -.12, side * 57.5], [87, .058, side * 57.5], 0x59646b);
  }
  label('盐疗康乐中心', -.65, 6.1, 0, 18);
  // 主屋盖中央留出露天水庭，檐下的高侧窗连接低翼。
  const roof = new THREE.Shape();
  roof.moveTo(-1, 0);
  roof.quadraticCurveTo(-1, -34, 14, -34);
  roof.lineTo(53, -34);
  roof.quadraticCurveTo(65, -34, 65, -20);
  roof.lineTo(65, 20);
  roof.quadraticCurveTo(65, 34, 53, 34);
  roof.lineTo(14, 34);
  roof.quadraticCurveTo(-1, 34, -1, 0);
  const court = new THREE.Path();
  court.moveTo(13, 8);
  court.lineTo(28, 8);
  court.lineTo(28, 25);
  court.lineTo(13, 25);
  court.closePath();
  roof.holes.push(court);
  // 南翼盐田上方开天井，海水渠与两块盐床共享采光。
  const saltCourt = new THREE.Path();
  saltCourt.moveTo(13, -16);
  saltCourt.lineTo(13, -24);
  saltCourt.lineTo(28, -24);
  saltCourt.lineTo(28, -16);
  saltCourt.closePath();
  roof.holes.push(saltCourt);
  function skylight(a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple) {
    const hole = new THREE.Path();
    hole.moveTo(a[0], -a[2]);
    hole.lineTo(b[0], -b[2]);
    hole.lineTo(c[0], -c[2]);
    hole.closePath();
    roof.holes.push(hole);
    glow.triangle(a, b, c, 0x91dceb);
  }
  for (const side of [-1, 1]) {
    shell.box([36, 10.5, side * 32], [56, 5, .35], blue);
    for (let x = 12; x < 61; x += 6) {
      shell.box([x, 10.5, side * 32], [.24, 5, .5], white);
      skylight([x - 2, 13.73, side * 30], [x + 2, 13.73, side * 30], [x + 1, 13.73, side * 24]);
    }
    for (let i = 0; i < 4; i++) {
      const z = side * (3 + 6 * i);
      const x = 1 + z * z / 115;
      skylight([x, 13.73, z - 1.7], [x, 13.73, z + 1.7], [x + 5, 13.73, z]);
    }
  }

  shell.solid(new THREE.ExtrudeGeometry(roof, { depth: .7, bevelEnabled: false }).rotateX(-Math.PI / 2), [0, 13, 0], white);
  // 大堂的双线地嵌贯穿干湿分区，分支通往工坊和天井。
  interior.box([32, .035, 0], [64, .02, 92], 0xe9cfac);
  for (const side of [-1, 1]) {
    // 用木格栅、灯槽与拼花引导方向，中央通道留给双向行走。
    for (let j = 0; j < 26; j++) {
      const x = 1.5 + j * 1.24;
      interior.box([x, .061, side * 2.18], [.86, .012, .86], j % 2 ? 0x5d9f96 : 0xdca662, Math.PI / 4);
      interior.box([x, 5.72, side * 2.5], [.22, .4, 5], wood);
      glow.box([x, 5.51, side * 2.5], [.05, .03, 5], 0xffe6ae);
    }
    for (let j = 0; j < 13; j++) {
      interior.box([13.7, 2.55, side * (3.1 + j * .22)], [.14, 5, .12], j % 2 ? wood : 0xb77749);
    }
    for (let i = 0; i < 3; i++) {
      const x = 23 + i * 3;
      interior.box([x, 1.74, side * 2.17], [.22, 3.4, .075], 0x9e693c);
      for (const y of [.29, 3.18]) glow.box([x, y, side * 2.12], [.24, .06, .04], white);
      interior.box([x, 1.64, side * 4], [.23, .075, 3.59], 0xb7ece7);
      interior.box([x, 2.61, side * 2.1], [.115, .22, .04], gold);
    }
    for (const x of [15, 21.15]) {
      for (const y of [.64, 1.25, 1.86, 2.47]) {
        interior.box([x, y, side * 3], [.62, .05, .55], wood);
        for (const dx of [-.14, .14]) {
          interior.solid(new THREE.CylinderGeometry(.127, .127, .47, 12).rotateX(Math.PI/2),
            [x + dx, y + .156, side * 3], white);
        }
      }
    }
    interior.box([22, 5.98, side * 3.5], [16, .18, 7], 0x804a32);
    block(interior, 14, side * 6, .42, 6, 7, wood);
    block(interior, 30, side * 9, .55, 12, 13, 0x60382d);
    block(interior, 22, side * 7, 16, .4, 7, wood);
    for (let j = 0; j < 10; j++) {
      const x = 15.6 + j * .57;
      if (side === -1 && j === 4) {
        interior.box([x, 1.24, -4], [.55, 2.42, .12], 0x663d31);
        for (const y of [.44, 1.48, 2.36]) interior.box([x, y, -3.65], [.54, .06, .64], gold);
        for (let k = 0; k < 4; k++) {
          interior.box([x, 1.54 + .085 * k, -3.62], [.44, .08, .44], k < 2 ? white : 0x17b6af);
        }
        continue;
      }
      block(interior, x, side * 3.7, .54, .8, 2.45, j % 2 ? 0xb87450 : 0xc2895e);
      interior.box([x, 2.32, side * 3.28], [.32, .09, .03], 0x553329);
      glow.box([x, 1.32, side * 3.27], [.08, .22, .06], white);
    }
    block(interior, 18, side * 2.48, 3.6, .48, .38, wood);
    interior.box([18, .42, side * 2.48], [3.7, .095, .54], 0xe1a762);
    interior.box([21.9, 1.66, side * 3.34], [1.35, 2, .12], 0xaccfca);
    for (const dx of [-.69,.69]) glow.box([21.9 + dx, 1.66, side * 3.34], [.045, 2, .14], white);
    for (let x = 23; x < 30; x += 3) {
      block(interior, x, side * 4, .19, 3.6, 3.4, 0x72aba9);
      interior.column([x + 1, 3, side * 3], .28, .32, .09, gold);
      interior.box([x, 3.44, side * 4], [.23, .08, 3.65], gold);
      interior.box([x + 1, 1.6, side * 5.5], [.1, 2.8, .1], white);
    }
    for (let z = 36; z < 44; z += 6) {
      glow.box([33, 7.85, side * z], [53, .1, .11], 0xffdb95);
    }
  }
  for (const [x, name] of [[14, '更衣 · 淋浴'], [30, '海盐仰漂池']] as const) {
    interior.box([x, 4.6, 0], [.4, 1.45, 6.5], 0x134854);
    label(name, x - .22, 4.6, 0, 5.8);
    label('工坊 · 出口', x + .22, 4.6, 0, 5.8, Math.PI / 2);
  }
  for (let i = 0; i < 21; i++) {
    interior.box([i * 3 + 1, .049, 0], [.022, .006, 90], 0xc39872);
  }
  for (let i = -14; i <= 14; i++) {
    interior.box([32, .049, i * 3], [63, .006, .022], 0xc39872);
  }
  for (const [x, z, text] of [[17, 39, '海盐日晒场'], [46, -40, '盐晶洞'], [42, 32, '温盐理疗'], [61, 40, '观海茶室']] as const) {
    for (const dx of [-2.4, 2.4]) interior.column([x + dx, 5.8, z], .04, .04, 3.8, gold);
    interior.box([x, 3.5, z], [6, 1.5, .2], wood);
    label(text, x, 3.5, z + (z > 0 ? -.12 : .12), 5.8, z > 0 ? Math.PI : 0);
  }
  for (const [x, z] of [[4, 10], [11, -16], [27, 14], [34, -15], [57, -14], [56, 14], [53, 42], [30, -30]]) {
    block(interior, x, z, 1.55, 1.55, .83, white);
    palm(interior, x, z, 4, .8);
  }
  for (let i = -12; i <= 12; i++) {
    const a = i * .082;
    const x = 7 + 3.2 * Math.sin(a), z = -6.15 + 3.2 * Math.cos(a);
    block(interior, x, z, .28, .65, 1, i % 2 ? wood : 0xb67743, a);
    interior.box([x, 1.04, z], [.33, .12, .85], white, a);
    glow.box([x, .14, z], [.33, .05, .71], 0xffd489, a);
  }
  interior.box([7, 2.65, -6.87], [6, 5.26, .14], 0x573728);
  for (const x of [4.38, 9.62]) {
    interior.column([x, .49, -3.15], .36, .26, .85, white);
    for (let i = 0; i < 11; i++) {
      const angle = i * 2.4;
      interior.solid(new THREE.OctahedronGeometry(1).scale(.18,.74,.07).rotateZ(.55 + .25 * Math.sin(i)),
        [x - Math.cos(angle) * .35, 1.33, -3.15 + Math.sin(angle) * .35], i % 2 ? 0x25805b : 0x6ca15b, angle);
    }
  }
  for (let i = 0; i < 3; i++) {
    interior.solid(new THREE.TorusGeometry(.09,.022,6,16).rotateX(Math.PI / 2),
      [6.36 + i * .23, 1.135, -2.96], 0x0aa99d);
  }
  label('接待', 7, .61, -2.52, 1.8, 0);
  for (let i = 0; i < 35; i++) {
    const a = i * 2.4, h = 3.45 + (i % 7) * .27;
    const x = 7 + Math.sqrt(i) * .4 * Math.cos(a), z = -2.95 + Math.sqrt(i) * .32 * Math.sin(a);
    interior.column([x, (5.8 + h) / 2, z], .012, .012, 5.8 - h, gold, 5);
    glow.box([x, h, z], [.34, .46, .34], [0xffca83, 0xffe7bd, 0xfff6d8][i % 3], a);
    glow.box([x, h - .26, z], [.31, .06, .31], 0xfff9cf, a);
  }
  for (let i = -6; i <= 6; i++) {
    interior.box([7 + i * .44, 2.65, -6.6], [.25, 5.25, .3], i % 2 ? 0x9b5832 : wood);
  }
  label('白沙湾 · 海盐康乐', 7, 2.65, -6.38, 4.4, 0);
  for (const side of [-1, 1]) {
    const z = side * .49;
    for (const x of [36.6, 38.3]) interior.column([x, .58, z], .047, .047, 1, 0xd2aa62);
    interior.solid(new THREE.CylinderGeometry(.052, .052, 1.8, 10).rotateZ(Math.PI / 2),
      [37.45, 1.08, z], 0xffda91);
    for (let j = 0; j < 3; j++) interior.box([37.1 + .36 * j, .14 - j * .03, side * .32],
      [.36, .09, .64], 0xc8e3d4);
  }
  block(interior, 36.5, 2.4, 1.4, .62, 1.46, wood);
  for (let j = 0; j < 5; j++) interior.solid(new THREE.CylinderGeometry(.12, .12, .6, 12)
    .rotateX(Math.PI / 2), [36 + j * .25, 1.59, 2.4], white);
  for (const z of [6, -11, 20, 38]) {
    const sofa = z === 6 ? 5 : 8;
    block(interior, sofa, z, 5, 1.4, .55, 0x278e8b);
    interior.box([sofa, .86, z + .55], [5, .76, .3], 0x53b8af);
    for (const x of [sofa - 2, sofa + 2]) interior.mound([x, .8, z], [.46, .39, .38], white);
  }
  block(interior, 10, 17, 6, 2, 1, wood);
  interior.box([10, 1.03, 17], [5.6, .08, 1.7], white);
  for (const x of [7.5, 12.5]) interior.column([x, 8, 18], .045, .045, 10, gold);
  interior.box([10, 3, 18], [6, 1.3, .2], wood);
  label('盐画工坊', 10, 3, 17.88, 5, Math.PI);
  label('盐画工坊', 10, 3, 18.12, 5, 0);
  interior.box([20,3.15,11],[5.8,1.2,.18],0x126861);
  for (const dx of [-2.4,2.4]) interior.column([20+dx,8.2,11],.032,.032,9.2,gold);
  label('一粒盐的旅行',20,3.15,10.89,5.4,Math.PI);
  label('← 盐画工坊',20,3.15,11.11,5,0);
  for (let i = 0; i < 6; i++) {
    const x = 12 + i * 2;
    block(interior, x, 35, 1.94, 5, .62, [0x39adb0, 0x85cebd, 0xf4c2a5][i % 3]);
    interior.solid(new THREE.ConeGeometry(.78, .45 + i * .2, 8), [x, .85 + .1 * i, 35], white);
  }
  block(interior, 20, -17, 12, 9, .3, 0x27aab0);
  for (const x of [14, 27]) palm(interior, x, -23, 10, 0);
  // 池厅深木墙与三道尖顶，池体阻挡普通步行，仰漂独立接管角色。
  interior.box([46, .09, 0], [15.98, .04, 26.98], 0x207575);
  ctx.physics.addStaticBox([ox + 46, oy + 1.6, oz], [8, 1.6, 13.5]);
  for (const side of [-1, 1]) {
    block(interior, 46, side * 19, 25, .5, 13, 0x603223);
    for (let x = 34; x < 59; x += 2) {
      interior.box([x, 6.5, side * 18.65], [.16, 13, .26], gold);
      block(interior, x, side * 16.8, 1.5, 3, .43, white);
      interior.box([x, .51, side * 16.8], [1.46, .18, 2.88], 0x41b9b5);
      interior.box([x, .72, side * 17.8], [1.2, .23, .55], white);
    }
    for (let j = 0; j < 3; j++) {
      const z = side * (14 + j * 1.65);
      interior.box([46 + side * 4, 4.35, z], [.32, 8.7, .34], white);
      interior.box([46 - side * 4, 4.35, z], [.32, 8.7, .34], white);
      for (const s of [-1, 1]) {
        interior.solid(new THREE.BoxGeometry(4.8, .32, .34).rotateZ(-s * .55), [46 + s * 2, 9.84, z], white);
      }
    }
  }
  for (let x = 32; x <= 62; x += 2) {
    interior.box([x, 12.7, 0], [.25, .6, 38], wood);
    glow.box([x, 12.38, 0], [.12, .04, 38], 0xffd38c);
  }
  // 洞室岩壁围合，南面开口通向休息廊。
  for (let i = 0; i < 21; i++) {
    const a = .85 + i * .23;
    const x = 46 + 10 * Math.sin(a), z = -33 + 9 * Math.cos(a);
    interior.mound([x, 2.6, z], [2.1, 5.5, 2.1], i % 2 ? 0x82483d : 0x975948, a);
    ctx.physics.addStaticCylinder([ox + x, oy + 2, oz + z], 2, 1.8);
  }
  interior.mound([46, 7.4, -33], [12, 1.6, 11], 0x593e39);
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4, h = 1 + 4 * Math.abs(Math.sin(i));
    const courtSide = i < 12;
    const x = courtSide ? 20 + 2 * Math.sin(a) : 46 + 8 * Math.sin(a);
    const z = courtSide ? -17 + 2 * Math.cos(a) : -33 + 6 * Math.cos(a);
    if (!courtSide && z > -29 && Math.abs(x - 46) < 5) continue;
    crystal.solid(new THREE.OctahedronGeometry(1).scale(1, h, 1).rotateZ(.3 * Math.cos(a)),
      [x, h * .6, z], i % 2 ? 0xffae86 : 0xffe6ba, a);
    if (!courtSide) ctx.physics.addStaticCylinder([ox + x, oy + 1, oz + z], 1, .68);
  }
  for (let x = 38; x <= 46; x += 2) {
    block(interior, x, 28, 1.6, 3, .55, 0xc36545);
    for (let j = 0; j < 6; j++) glow.box([x, .6, 26.75 + .5 * j], [1.55, .1, .46], 0xffab73);
    interior.box([x, .77, 29], [1.25, .28, .5], white);
  }
  for (let z = 24; z < 44; z += 6) {
    block(interior, 60, z, 2.4, 2.4, .84, wood);
    interior.column([60, .91, z], 1.72, 1.72, .12, white);
    for (const s of [-1, 1]) {
      interior.column([60, 1.08, z + s * .9], .12, .09, .22, gold);
      block(interior, 60, z + s * 2, 1, 1, .55, 0x26888c);
    }
  }
  for (let i = 0; i < 32; i++) interior.box([69, .04, i * 1.5 - 23], [10, .05, 1.47], i % 2 ? 0xb7784e : 0xbd8256);
  block(interior, 72, 0, 5, 28, .42, 0x35c7c9);
  for (const [shape, name] of [[planting, '落客道椰林'], [shell, '白色屋盖'], [interior, '盐疗内庭'], [glow, '盐灯'], [crystal, '盐晶']] as const) {
    const mesh = shape.mount(ctx, '白沙湾·' + name, false, shape === glow, shape === shell || shape === planting);
    // 分带裁剪读取世界坐标，本馆各批次统一使用门厅局部坐标，保留整批视锥裁剪。
    mesh.onBeforeRender = THREE.Mesh.prototype.onBeforeRender;
    mesh.position.set(...saltDoor);
    // 按局部位置叠加暖色漫反射补光，避免为每盏壁灯增加动态光源。
    if ((shape === shell || shape === interior) && mesh.material instanceof THREE.MeshLambertMaterial) {
      mesh.material.customProgramCacheKey = () => 'bsw-spa-fill';
      mesh.material.onBeforeCompile = shader => {
        shader.vertexShader = 'varying vec3 spaPoint;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>', '#include <begin_vertex>\n spaPoint = position;');
        shader.fragmentShader = 'varying vec3 spaPoint;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', `
          vec2 p = spaPoint.xz;
          float shaft = pow(.5+.5*cos(3.14159*p.x),3.);
          float poolWall = smoothstep(14.,18.,abs(p.y)) * (1.-smoothstep(19.,20.,abs(p.y)));
          float lamp = .36+.62*poolWall*shaft+.18*cos(.38*p.x)*cos(.38*p.y);
          float groundGlow = .28*exp(-.22*abs(spaPoint.y));
          vec2 d = (p - vec2(7.,-3.)) / vec2(3.3,1.2);
          float reception = exp(-dot(d,d)) * (1.-smoothstep(.1,.4,spaPoint.y));
          float edge = 1.-smoothstep(0.,.8,abs(abs(p.y)-2.45));
          float corridor = smoothstep(14.,16.,p.x)*(1.-smoothstep(29.,31.,p.x));
          float shade = 1.-.54*reception-.24*edge*corridor*(1.-smoothstep(.1,.3,spaPoint.y));
          outgoingLight += diffuseColor.rgb * vec3(1.,.87,.74)*(lamp+groundGlow);
          outgoingLight *= shade;
          #include <opaque_fragment>`);
      };
    }
    if (shape === crystal) {
      mesh.material.transparent = true;
      mesh.material.opacity = .72;
      mesh.material.depthWrite = false;
    }
  }
}

// 动画混合器先写回基础姿势，再把手臂朝向柜台或池边扶手。
const joint = new THREE.Vector3(), axis = new THREE.Vector3(), desired = new THREE.Vector3();
const correction = new THREE.Quaternion(), parentRotation = new THREE.Quaternion();
export function aimArm(bone: THREE.Object3D, child: THREE.Object3D, x: number, y: number, z: number, weight: number) {
  if (!weight || !bone.parent) return;
  bone.getWorldPosition(joint);
  child.getWorldPosition(axis).sub(joint).normalize();
  bone.parent.getWorldQuaternion(parentRotation).invert();
  axis.applyQuaternion(parentRotation);
  desired.set(x,y,z).normalize().applyQuaternion(parentRotation);
  correction.setFromUnitVectors(axis, desired);
  correction.multiply(bone.quaternion);
  bone.quaternion.slerp(correction, weight);
}

export async function createSpaService(ctx: WorldRuntimeContext) {
  const [ox, oy, oz] = saltDoor;
  const staff = await ctx.assetKit.instantiate(CC0_ASSETS.npcPresets.femaleFormal, ctx.styleUnifier,
    { targetHeightMeters: 1.72, unifyToon: false, castShadow: false });
  let mixer: THREE.AnimationMixer | undefined;
  if (staff) {
    staff.root.position.set(ox + 6.12, oy + .09, oz - 3.72);
    staff.root.name = '白沙湾·接待员';
    ctx.scene.add(staff.root);
    mixer = new THREE.AnimationMixer(staff.root);
    const idle = staff.animations.find(clip => /idle/i.test(clip.name));
    if (idle) mixer.clipAction(idle).play();
  }
  let handed = false, handTime = 0;
  const upper = staff?.root.getObjectByName('UpperArmL');
  const elbow = staff?.root.getObjectByName('LowerArmL');
  const wrist = staff?.root.getObjectByName('WristL');
  const offering = new THREE.Mesh(new THREE.TorusGeometry(.078,.017,6,16),
    new THREE.MeshBasicMaterial({color:0x19dfca}));
  offering.visible = false;
  offering.rotation.x = Math.PI / 2;
  ctx.scene.add(offering);
  const panel = new Shapes();
  panel.box([.27, 1.23, 0], [.54, 2.42, .07], 0xbb7943);
  panel.box([.43, 1.27, .05], [.07, .24, .05], 0xffdea2);
  const door = panel.mount(ctx, '白沙湾·感应柜门');
  door.position.set(ox + 17.61, oy, oz - 3.26);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(.54, .09, .1), new THREE.MeshBasicMaterial());
  lamp.position.set(ox + 17.88, oy + 2.51, oz - 3.26);
  ctx.scene.add(lamp);
  const nozzle = new Shapes();
  nozzle.column([26, 2.84, 0], .29, .32, .09, 0xcea963);
  nozzle.column([26, 4.2, 0], .035, .035, 2.72, 0xdcbc84);
  nozzle.column([26, .065, 0], .83, .83, .014, 0x5b9994);
  for (let j = 0; j < 9; j++) nozzle.box([26 + (j - 4) * .1, .075, 0], [.045,.01,1.15], 0x2c6568);
  nozzle.mount(ctx, '白沙湾·感应花洒').position.set(...saltDoor);
  const mistGeometry = new THREE.BufferGeometry();
  const mistPoints = [];
  for (let j = 0; j < 42; j++) mistPoints.push(.59 * Math.cos(j * 2.4), (j * .63) % 1.4, .59 * Math.sin(j * 2.4));
  mistGeometry.setAttribute('position', new THREE.Float32BufferAttribute(mistPoints, 3));
  const mist = new THREE.Points(mistGeometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      void main() {
        vec4 eye = modelViewMatrix * vec4(position,1.);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = 430. / max(1., -eye.z);
      }`,
    fragmentShader: `
      void main() {
        gl_FragColor = vec4(.77,.98,1.,.16*(1.-smoothstep(.04,.5,length(gl_PointCoord-.5))));
      }`,
  }));
  mist.position.set(ox + 26, oy + .17, oz);
  ctx.scene.add(mist);
  const drops = new Shapes();
  for (let j = 0; j < 110; j++) {
    const a = j * 2.4, r = .27 * Math.sqrt(j / 110);
    drops.column([r * Math.cos(a), (j * .731) % 2.58, r * Math.sin(a)], .005, .012, .15, 0xc9faff, 4);
  }
  const spray = drops.mount(ctx, '白沙湾·冲淋水滴', false, true);
  spray.position.set(ox + 26, oy + .17, oz);
  spray.material.transparent = true;
  spray.material.opacity = .65;
  spray.material.depthWrite = false;
  const time = { value: 0 };
  spray.material.onBeforeCompile = shader => {
    shader.uniforms.showerTime = time;
    shader.vertexShader = 'uniform float showerTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      vec3 transformed = position;
      transformed.y = mod(position.y - showerTime * 3.7, 2.58);
      transformed.xz *= 2.5 - transformed.y * .57;
    `);
  };
  return (dt: number, x: number, z: number, pass: boolean, open: boolean, washing: boolean) => {
    if (pass && !handed) handTime = .94;
    handed = pass;
    handTime = Math.max(0, handTime - dt);
    offering.visible = false;
    if (staff) {
      staff.root.visible = Math.hypot(x - 7, z + 4) < 20;
      if (staff.root.visible) {
        staff.root.rotation.y = THREE.MathUtils.clamp(Math.atan2(x - 6.12, z + 3.72), -.95, .95);
        mixer?.update(dt);
        if (upper && elbow && wrist) {
          const reach = 1 - THREE.MathUtils.smoothstep(Math.hypot(x - 7,z), 3.5, 6);
          const direction = staff.root.rotation.y;
          const side = Math.sin(direction);
          const forward = Math.cos(direction);
          aimArm(upper, elbow, side, -.23, forward, reach);
          aimArm(elbow, wrist, side, .08, forward, reach);
          wrist.getWorldPosition(offering.position);
          offering.position.y += .045;
          offering.visible = (!pass || handTime > 0) && reach > .9;
        }
      }
    }
    door.rotation.y = THREE.MathUtils.damp(door.rotation.y, open ? -1.65 : 0, 7, dt);
    lamp.material.color.set(pass ? 0x16ffdc : 0xffda86);
    spray.visible = mist.visible = washing;
    mist.rotation.y += dt * .68;
    mist.position.y = oy + .22 + .14 * Math.sin(time.value * 3);
    time.value = (time.value + dt) % 258;
  };
}
