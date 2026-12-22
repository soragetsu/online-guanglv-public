import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import { Shapes } from './geometry';
import { SEA, shoreX } from './layout';
import type { Ground } from './terrain';

const timber = 0x965634, cream = 0xfff6d9, jade = 0x128e91, coral = 0xff7348;

export function buildBeachLife(ctx: WorldRuntimeContext, ground: Ground) {
  const beach = new Shapes();
  function post(x: number, z: number, top: number, radius: number, color = timber) {
    const bottom = ground(x,z) - .15;
    // 岸线重排后同一组木桩可能落在微坡两侧，按落点抬高顶部，禁止向下的无效圆柱碰撞。
    if (!Number.isFinite(bottom) || !Number.isFinite(top)) return;
    top = Math.max(top, bottom + .12);
    const center: Vec3Tuple = [x, (bottom + top) / 2, z];
    beach.column(center, radius, radius, top - bottom, color);
    ctx.physics.addStaticCylinder(center, (top - bottom) / 2, radius);
  }

  // 海风球场，边线逐米贴合沙坡。
  const cx = shoreX(410) - 12;
  const net = ground(cx,410) + 2.35;
  for (const side of [-1,1]) {
    post(cx + side * 4.6,410,net+.18,.088,coral);
    for (let i = -8; i < 8; i++) {
      const x = cx + side * 4;
      beach.box([x,ground(x,410.5+i)+.025,410.5+i],[.07,.026,1],cream);
    }
    for (let i = -4; i < 4; i++) {
      const z = 410 + side * 8;
      const a = cx + i, b = a + 1;
      const y = ground(a,z)+.028, h = ground(b,z)+.028;
      beach.quad([a,y,z],[a,y,z+.075],[b,h,z+.075],[b,h,z],cream);
    }
  }
  for (let i = 0; i <= 6; i++) {
    const edge = i === 0 || i === 6;
    beach.box([cx,net-i*.16,410],[9.2,edge ? .07 : .014,.022],edge ? cream : jade);
  }
  for (let i = -28; i <= 28; i++) beach.box([cx+i*.16,net-.48,410],[.014,.96,.014],jade);
  ctx.physics.addStaticBox([cx,net-.48,410],[4.6,.5,.025]);
  beach.mound([cx+2,ground(cx+2,413)+.12,413],[.13,.13,.13],0xffb229);

  // 椰饮摊沿海开窗，百叶柜台与条纹斜篷。
  const x = shoreX(432) - 15, y = ground(x,432);
  beach.box([x,y+.38,432],[3.4,1.14,5],jade);
  ctx.physics.addStaticBox([x,y+.38,432],[1.7,.57,2.5]);
  beach.box([x,y+1,432],[3.94,.14,5.4],cream);
  for (let i = 0; i < 24; i++) beach.box([x+1.72,y+.38,429.7+i*.2],[.08,1.08,.12],0xf1bd7c);
  for (const side of [-1,1]) {
    for (const end of [-1,1]) post(x+side*1.5,432+end*2.3,y+3.03,.09);
    for (let i = 0; i < 14; i++) {
      const color = i % 2 ? cream : coral;
      const z = 429.14 + i*.44;
      beach.solid(new THREE.BoxGeometry(2.45,.11,.44).rotateZ(-side*.32),[x+side*1.14,y+3.18,z],color);
      beach.box([x+side*2.28,y+2.7,z],[.065,.22,.44],color);
    }
    for (let i = 0; i < 6; i++) {
      const z = 432 + side*(.9+i*.21);
      beach.mound([x+1.45,y+1.19,z],[.16,.15,.15],i%2 ? 0xc5d33a : 0x81ab31);
      beach.column([x+1.45,y+1.4,z],.015,.015,.23,coral,6);
    }
  }

  // 静滩吊床以两桩间的悬链形曲面承托织带。
  for (const z of [438,448]) {
    const x = shoreX(z) + 6;
    for (const side of [-1,1]) post(x,z+side*2.6,ground(x,z+side*2.6)+1.72,.11);
    function fabric(u: number, v: number): Vec3Tuple {
      return [x + v*(1-u*u), SEA+.52+.93*u*u+.38*v*v, z+u*2.6];
    }
    for (let i = -10; i < 10; i++) {
      for (let j = -4; j < 4; j++) {
        const u = i/10, v = j*.16;
        beach.quad(fabric(u,v),fabric(u+.1,v),fabric(u+.1,v+.16),fabric(u,v+.16),j%3 ? cream : jade);
      }
    }
    ctx.physics.addStaticBox([x,SEA+.51,z],[.58,.07,1.46]);
  }

  // 岛前双人秋千偏离沙脊中线，留出上岛通道。
  const top = ground(210,228)+3.66;
  for (const side of [-1,1]) {
    post(210,228+side*2.42,top+.14,.14);
    for (const offset of [-.48,.48]) {
      beach.column([210,top-1.44,228+side*1.12+offset],.026,.026,2.88,cream,6);
    }
    const seat: Vec3Tuple = [210,top-2.88,228+side*1.12];
    beach.box(seat,[.56,.12,1.18],0xd99953);
    ctx.physics.addStaticBox(seat,[.28,.06,.59]);
    for (let i = 0; i < 4; i++) beach.column([210,top-.24-i*.061,228+side*2.42],.155,.155,.044,cream);
  }
  beach.box([210,top,228],[.28,.25,5.8],timber);
  beach.mount(ctx,'白沙湾·球场椰饮与临海休憩',false,false,true);
}
