import * as THREE from 'three';
import { type WorldRuntimeContext } from '@guanglv/engine-core';

import { Shapes } from './geometry';
import { buoys, type Floating } from './floating';
import { center, poolZ, water } from './pool';


function newspaper(ctx: WorldRuntimeContext) {
  const page = document.createElement('canvas');
  page.width = 900;
  page.height = 570;
  const ink = page.getContext('2d')!;
  const map = new THREE.CanvasTexture(page);
  map.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.PlaneGeometry(.62, .39, 24, 8);
  const paper = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({map, side: THREE.DoubleSide}));
  paper.name = '白沙湾小报';
  ctx.scene.add(paper);
  let edition = '';
  function print(done: boolean, wet: number) {
    const weather = {clear:'晴', cloudy:'多云', misty:'薄雾', 'light-rain':'小雨', storm:'雷雨'}[ctx.getEnvironmentSnapshot().weather];
    const line = done ? new Date().toLocaleDateString('zh-CN') + '   ·   ' + weather : '盐 海 特 刊';
    if (edition === line + wet) return;
    edition = line + wet;
    ink.fillStyle = '#fff4da';
    ink.fillRect(0, 0, 900, 570);
    ink.fillStyle = '#124656';
    ink.font = '900 124px serif';
    ink.fillText('白沙湾小报', 130, 130);
    ink.fillRect(30, 156, 840, 10);
    ink.font = 'bold 51px sans-serif';
    ink.fillText(line, 38, 234);
    ink.fillStyle = '#ea6032';
    ink.fillText('躺着读世界', 551, 234);
    ink.fillStyle = '#57bdbc';
    ink.fillRect(36, 265, 377, 260);
    ink.fillStyle = '#ffcc58';
    ink.beginPath();
    ink.arc(212, 389, 90, 0, Math.PI * 2);
    ink.fill();
    for (let i = 0; i < 10; i++) {
      ink.fillStyle = '#245668';
      ink.fillRect(480, 270 + i * 26, i % 4 === 3 ? 241 : 380, 11);
      if (i < 4) ink.fillRect(36, 425 + i * 26, 377, 16);
    }
    ink.fillStyle = '#37241629';
    ink.fillRect(433, 0, 17, 570);
    if (wet) {
      const stain = ink.createRadialGradient(wet > 0 ? 0 : 900, 570, 20, wet > 0 ? 0 : 900, 570, 290);
      stain.addColorStop(0, '#235461db');
      stain.addColorStop(1, '#30717a00');
      ink.fillStyle = stain;
      ink.fillRect(0, 0, 900, 570);
    }
    map.needsUpdate = true;
    const vertices = geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i), y = vertices.getY(i);
      const curl = Math.max(0, -wet * x - .18) * Math.max(0, -y) * 3;
      vertices.setZ(i, .022 - Math.abs(x) * .12 + curl);
    }
    vertices.needsUpdate = true;
  }
  return { paper, print };
}

// 靠西侧池沿留出示范位，入馆时可直接看到读报动作。
export function poolProps(ctx: WorldRuntimeContext) {
  const { paper, print } = newspaper(ctx);

  const toy = new Shapes();
  toy.mound([0, 0, 0], [.12, .079, .145], 0xffbc0d);
  toy.mound([0, .098, .061], [.095, .092, .094], 0xffdc27);
  toy.mound([0, .074, .148], [.069, .028, .059], 0xff6414);
  for (const sign of [-1, 1]) {
    toy.mound([.054 * sign, .124, .128], [.014, .018, .014], 0x231922);
    toy.mound([.096 * sign, .009, -.024], [.033, .046, .084], 0xffdf4a);
  }
  const duck = toy.mount(ctx, '白沙湾·小黄鸭', false, true);
  const markers = buoys.map(([x, z]) => {
    const shape = new Shapes();
    shape.mound([0, 0, 0], [.19, .18, .19], 0xff6e39);
    shape.column([0, .054, 0], .18, .195, .055, 0xfff3da);
    const marker = shape.mount(ctx, '白沙湾·软浮标', false, true);
    marker.position.set(center + x, water, poolZ + z);
    return marker;
  });
  function hide() {
    duck.visible = paper.visible = false;
  }
  hide();
  function pose(f: Floating, x: number, y: number, z: number, lean: number) {
    const angle = f.yaw + Math.PI;
    const s = Math.sin(angle), c = Math.cos(angle);
    paper.visible = f.mode === 'paper' && lean > .85;
    duck.visible = f.mode === 'duck' && lean > .85;
    if (paper.visible) {
      const roll = f.roll * 1.68;
      paper.rotation.set(-.42, angle, roll, 'YXZ');
      paper.position.set(x - .35 * s, y + .295, z - .35 * c);
      print(f.finished, y + .295 - .18 * Math.cos(roll) - .29 * Math.abs(Math.sin(roll)) < water + .053 ? Math.sign(roll) : 0);
    }
    if (duck.visible) {
      const offset = f.fallen > 0 ? (Math.sign(f.duck) || 1) * (.25 + .21 * Math.sin(f.fallen * 2.6)) : f.duck;
      duck.position.set(x - .24 * s + offset * c, f.fallen > 0 ? water + .035 : y + .24 - Math.abs(offset) * .26, z - .24 * c - offset * s);
      duck.rotation.set(.08 * Math.sin(f.time * 4), angle + .52, -f.roll, 'YXZ');
    }
    markers.forEach((marker, i) => {
      marker.position.y = water + .05 * Math.sin(f.time * 3 + i);
    });
  }
  return { hide, pose, paper };
}
