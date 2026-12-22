import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Shapes } from './geometry';
import { SEA, LAND, beacon, hotel, lighthouseOutpost, pier, saltDoor } from './layout';
import type { Ground } from './terrain';

function board(batch: Shapes, center: [number, number, number], width: number, depth: number, color = 0xb47c4d) {
  batch.box(center, [width, .14, depth], color);
  for (let i = -Math.floor(width / 2); i <= Math.floor(width / 2); i += 2) batch.box([center[0] + i, center[1] + .08, center[2]], [.045, .025, depth + .04], 0x765039);
}
function sign(batch: Shapes, x: number, y: number, z: number, color: number) {
  batch.box([x, y, z], [2.8, .12, .22], color);
  batch.column([x - 1.05, y - .82, z], .07, .08, 1.55, 0x654738, 8);
  batch.column([x + 1.05, y - .82, z], .07, .08, 1.55, 0x654738, 8);
}
function register(ctx: WorldRuntimeContext, id: string, label: string, sublabel: string, position: [number, number, number], rewardCoins: number, stampId?: string, miniGameSlot?: string) {
  ctx.registerInteractable({ id, kind: miniGameSlot ? 'activity' : 'landmark', label, sublabel, position, radiusM: 5, rewardKey: 'baishawan:' + id, rewardCoins, stampId, payload: miniGameSlot ? { miniGameSlot, baishawanNode: id } : { baishawanNode: id } });
}

/** 新白沙湾的视觉锚点与地方玩法入口。 */
export function buildBayLandmarks(ctx: WorldRuntimeContext, ground: Ground, lights: Shapes) {
  const beach = new Shapes(), salt = new Shapes(), hotelArt = new Shapes(), market = new Shapes(), mangrove = new Shapes(), trail = new Shapes();
  const markers: [string, string, string, [number, number, number], number, string?, string?][] = [
    ['baishawan-lookout', '第一次露海观景台', '山林转弯后，白沙、果冻海和水屋同框', [-232, LAND + .12, 610], 35, 'stamp_baishawan_lookout'],
    ['baishawan-white-sand', '白沙拾光', '收集白沙、贝壳与潮线留下的五种光', [-42, SEA + .55, 410], 50, 'stamp_baishawan_white_sand'],
    ['baishawan-salt-garden', '海盐风物实验室', '把盐晶、潮汐和八桂风物叠成一幅画', [saltDoor[0] + 10, saltDoor[1] + .2, saltDoor[2] + 2], 40, 'stamp_baishawan_salt', 'bagui-match3'],
    ['baishawan-hotel-garden', '长池花园', '白色阳台、浅水桥和椰影之间的慢行线', [hotel.x, LAND + .3, hotel.z + 15], 30, 'stamp_baishawan_garden'],
    ['baishawan-market', '滨海风情街', '海鲜、椰饮、海盐冰淇淋与夜间音乐', [48, LAND + .25, 350], 35, 'stamp_baishawan_market'],
    ['baishawan-mangrove', '红树林静湾', '划入翡翠静水，寻找裸根与水鸟的倒影', [118, SEA + .7, 452], 45, 'stamp_baishawan_mangrove'],
    ['baishawan-yacht', '月牙港观潮台', '完成近岸绕标，解锁环湾观景航线', [pier[0] + 8, pier[1] + .4, pier[2] - 8], 50, 'stamp_baishawan_yacht'],
    ['baishawan-outpost', '灯塔前哨', '从黑礁浪口走到红白灯塔门廊', lighthouseOutpost, 45, 'stamp_baishawan_outpost'],
    ['baishawan-lighthouse', '黑礁灯塔记忆点', '点亮灯室，领取白沙湾夜游纪念章', [beacon[0], beacon[1] + 1.2, beacon[2]], 80, 'stamp_baishawan_lighthouse'],
  ];
  board(beach, [-42, SEA + .13, 410], 36, 3.2, 0xc38d58);
  for (let i = 0; i < 6; i++) {
    const x = -92 + i * 17, z = 382 + (i % 2) * 10;
    beach.column([x, SEA + 1.25, z], .06, .08, 2.4, 0x9b6949, 8);
    beach.quad([x, SEA + 2.45, z], [x + 2.3, SEA + 2.05, z], [x, SEA + 1.68, z], [x - 2.3, SEA + 2.05, z], i % 2 ? 0x7bd0c7 : 0xfff3db);
  }
  for (let i = 0; i < 9; i++) {
    const x = -118 + (i % 3) * 23, z = 432 + Math.floor(i / 3) * 12;
    beach.column([x, SEA + .54, z], .055, .07, 1.05, 0x956442, 8);
    beach.box([x, SEA + 1.08, z], [2.4, .08, .7], 0xfff1d6);
  }
  sign(beach, -42, SEA + 2.9, 410, 0x0e7f81);
  for (let i = 0; i < 30; i++) {
    const a = i * 2.399, r = 4 + (i % 5) * 1.6, x = saltDoor[0] + 7 + Math.cos(a) * r, z = saltDoor[2] - 6 + Math.sin(a) * r, y = ground(x, z);
    salt.column([x, y + .55 + (i % 3) * .35, z], .12 + (i % 3) * .06, .26, 1.1 + (i % 3) * .7, i % 2 ? 0xfaf0d2 : 0xaee9e3, 6);
  }
  sign(salt, saltDoor[0] + 10, saltDoor[1] + 4.1, saltDoor[2] - 8, 0xd49a58);
  for (let i = -2; i <= 2; i++) {
    const x = hotel.x + i * 8;
    hotelArt.column([x, LAND + 2.2, hotel.z + 14], .12, .12, 4.4, 0xf8f0df, 8);
    hotelArt.column([x, LAND + 2.2, hotel.z - 14], .12, .12, 4.4, 0xf8f0df, 8);
    hotelArt.box([x, LAND + 4.3, hotel.z], [.14, .14, 28], 0xd5b88f);
  }
  board(hotelArt, [hotel.x, LAND + .07, hotel.z + 5], 24, 2.2, 0xb98a5a);
  for (let i = 0; i < 12; i++) hotelArt.mound([hotel.x - 18 + (i % 6) * 7, LAND + .45, hotel.z - 20 + Math.floor(i / 6) * 9], [1.3, .9, 1.5], i % 2 ? 0x4e9852 : 0x75ad55, i);
  for (let i = 0; i < 7; i++) {
    const x = 10 + i * 13;
    market.box([x, LAND + 1.25, 350 + (i % 2) * 4], [8.5, 2.5, 3.2], [0xd98658, 0xc67852, 0x7a9b75][i % 3]);
    market.box([x, LAND + 2.65, 350 + (i % 2) * 4], [9.2, .16, 4], i % 2 ? 0xffe8b8 : 0x64b9b2);
    lights.box([x, LAND + 2.2, 348.8 + (i % 2) * 4], [.18, .18, .18], 0xffd17e);
  }
  sign(market, 48, LAND + 4.1, 345, 0xe07a55);
  board(mangrove, [118, SEA + .25, 452], 48, 2.6, 0x9b6f4c);
  for (let i = 0; i < 22; i++) {
    const x = 88 + (i % 11) * 6, z = 470 + Math.floor(i / 11) * 9;
    mangrove.column([x, SEA + 1.1, z], .07, .14, 2.2, 0x805336, 7);
    mangrove.mound([x, SEA + .4, z], [1.2, .65, 1.1], i % 2 ? 0x367c54 : 0x4e9852, i);
  }
  const trailPoints: [number, number][] = [[322, 205], [340, 190], [355, 170], [370, 150], [382, 135], [390, 132]];
  for (let i = 0; i < trailPoints.length - 1; i++) {
    const [x1, z1] = trailPoints[i], [x2, z2] = trailPoints[i + 1], n = Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 2);
    for (let j = 0; j < n; j++) {
      const t = j / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
      trail.box([x, ground(x, z) + .08, z], [1.8, .08, 1.1], j % 2 ? 0x53605d : 0x75695a, Math.atan2(x2 - x1, z2 - z1));
    }
  }
  for (const [x, z] of [[335, 194], [361, 161], [378, 143]]) {
    trail.mound([x, ground(x, z) + .3, z], [1.7, .5, 1.4], 0x454b49);
    sign(trail, x, ground(x, z) + 1.3, z, 0x9f5144);
  }
  const meshes = [
    beach.mount(ctx, '白沙湾·新主沙滩动静双带', false, false, true),
    salt.mount(ctx, '白沙湾·海盐晶体花园', false, false, true),
    hotelArt.mount(ctx, '白沙湾·酒店花园白色拱廊', false, false, true),
    market.mount(ctx, '白沙湾·滨海风情街摊位', false, false, true),
    mangrove.mount(ctx, '白沙湾·红树林静湾木栈道', false, false, true),
    trail.mount(ctx, '白沙湾·黑礁灯塔崖边线', false, false, true),
  ];
  for (const [id, label, sublabel, position, reward, stamp, mini] of markers) register(ctx, id, label, sublabel, position, reward, stamp, mini);
  ctx.registerBenchSeats('baishawan-white-sand-seats', '白沙湾安静取景带', -42, 410, SEA + .48, Math.PI, 8, 4, true);
  return { dispose() { meshes.forEach(mesh => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }); } };
}
