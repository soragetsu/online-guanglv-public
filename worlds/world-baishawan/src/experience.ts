import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import { Shapes } from './geometry';
import type { Ground } from './terrain';
import { LAND, SEA, beacon, lighthouseOutpost, pier, saltDoor, hotel } from './layout';

type Node = {
  id: string;
  title: string;
  subtitle: string;
  position: Vec3Tuple;
  color: number;
  rewardCoins: number;
  stampId?: string;
  miniGameSlot?: string;
};

export const TIDE_NODES: readonly Node[] = [
  {
    id: 'baishawan-tide-gate', title: '潮汐环游起点', subtitle: '从水屋南前厅出发，沿青色航标走完白沙湾环线',
    position: [-210, SEA + 1.35, 875], color: 0x10a6a2, rewardCoins: 60, stampId: 'stamp_baishawan_tide_gate',
  },
  {
    id: 'baishawan-white-sand', title: '白沙拾光', subtitle: '在活动带和安静带之间收集五种潮光',
    position: [-42, SEA + .6, 410], color: 0xf7bd6a, rewardCoins: 45, stampId: 'stamp_baishawan_white_sand',
  },
  {
    id: 'baishawan-salt-lab', title: '海盐风物实验室', subtitle: '把海风、盐晶与八桂风物叠成一幅画',
    position: [saltDoor[0] + 10, LAND + .2, saltDoor[2] + 2], color: 0xe0a04d, rewardCoins: 40,
    miniGameSlot: 'bagui-match3',
  },
  {
    id: 'baishawan-hotel-garden', title: '长池花园', subtitle: '从白色拱廊穿过浅水桥，打开酒店夜景',
    position: [hotel.x, LAND + .3, hotel.z + 15], color: 0x75c9c0, rewardCoins: 35, stampId: 'stamp_baishawan_garden',
  },
  {
    id: 'baishawan-yacht-observatory', title: '月牙港观潮台', subtitle: '看游艇港的潮线变化，解锁海上观景航线',
    position: [pier[0] + 8, pier[1] + .4, pier[2] - 8], color: 0x3db5bd, rewardCoins: 50,
    stampId: 'stamp_baishawan_yacht_observatory',
  },
  {
    id: 'baishawan-sandbar-photo', title: '星月沙洲取景框', subtitle: '在潮水退去前拍下白沙湾最亮的一帧',
    position: [210, SEA + .6, 228], color: 0xf7bd6a, rewardCoins: 55,
    stampId: 'stamp_baishawan_sandbar_photo',
  },
  {
    id: 'baishawan-mangrove', title: '红树林静湾', subtitle: '在翡翠静水里寻找裸根和水鸟倒影',
    position: [118, SEA + .7, 452], color: 0x4fae77, rewardCoins: 45, stampId: 'stamp_baishawan_mangrove',
  },
  {
    id: 'baishawan-lighthouse-outpost', title: '灯塔前哨', subtitle: '从黑礁浪口走上崖边步行线',
    position: lighthouseOutpost, color: 0xe26a55, rewardCoins: 45, stampId: 'stamp_baishawan_outpost',
  },
  {
    id: 'baishawan-lighthouse-memory', title: '黑礁灯塔记忆点', subtitle: '点亮灯室，领取白沙湾夜游纪念章',
    position: [beacon[0], beacon[1] + 1.2, beacon[2]], color: 0xf25c4b, rewardCoins: 80,
    stampId: 'stamp_baishawan_lighthouse',
  },
];

function makeSignTexture(title: string, subtitle: string, color: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const c = new THREE.Color(color);
  ctx.fillStyle = '#' + c.getHexString();
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff9e9';
  ctx.textAlign = 'center';
  ctx.font = 'bold 72px "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 512, 104);
  ctx.font = '38px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#d8ffff';
  ctx.fillText(subtitle, 512, 184);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function buildNodeMarker(batch: Shapes, node: Node, ground: Ground) {
  const [x, rawY, z] = node.position;
  const y = Math.max(rawY, ground(x, z) + .08);
  batch.column([x, y + 1.15, z], .13, .18, 2.3, 0x72503c, 8);
  batch.column([x, y + 2.45, z], .48, .58, .18, node.color, 8);
  batch.column([x, y + 2.75, z], .17, .22, .46, 0xfff4c4, 8);
  batch.column([x, y + 3.12, z], .04, .06, .25, node.color, 6);
  return [x, y, z] as Vec3Tuple;
}

function buildRouteRibbons(batch: Shapes, ground: Ground) {
  const route: [number, number][] = [
    [-210, 875], [-42, 410], [-175, 460], [-58, 365], [48, 350], [16, 572],
    [210, 228], [118, 452], [322, 205], [390, 132],
  ];
  for (let i = 0; i < route.length - 1; i++) {
    const [x1, z1] = route[i], [x2, z2] = route[i + 1];
    const length = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const steps = Math.max(2, Math.ceil(length / 18));
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      const x = x1 + (x2 - x1) * t;
      const z = z1 + (z2 - z1) * t;
      const y = ground(x, z) + .08;
      batch.box([x, y, z], [1.1, .04, .32], j % 2 ? 0x52d4c1 : 0xf7c96d, angle);
    }
  }
}

function buildGateway(batch: Shapes, ctx: WorldRuntimeContext, ground: Ground) {
  // 起点与 S03 公共环桥同轴，玩家出生即能读懂潮汐环游方向。
  const x = -220;
  const z = 892;
  const platformZ = 875;
  const y = SEA + 1.5;
  batch.box([x, y + .08, platformZ], [16, .16, 5.2], 0xb98252);
  for (let i = -6; i <= 6; i += 2) batch.box([x + i, y + .18, platformZ], [.05, .04, 5.35], 0x765039);
  for (const side of [-1, 1]) batch.box([x + side * 7.75, y + .56, z], [.12, .92, 4.8], 0x397b7b);
  for (const side of [-1, 1]) {
    batch.column([x + side * 7, y + 2.2, z], .26, .34, 4.4, 0x2e6c68, 8);
    batch.column([x + side * 7, y + 4.55, z], .55, .68, .18, side < 0 ? 0x0eaea5 : 0xf1b96a, 8);
  }
  batch.box([x, y + 4.25, z], [14.2, .22, .34], 0x153f44);
  batch.box([x, y + 4.58, z], [9.8, .08, .18], 0xf2c86c);
  ctx.physics.addStaticBox([x, y + .08, platformZ], [8, .08, 2.4]);
}

export function buildExperience(ctx: WorldRuntimeContext, ground: Ground) {
  const art = new Shapes();
  buildGateway(art, ctx, ground);
  buildRouteRibbons(art, ground);
  const signs = new THREE.Group();
  signs.name = '白沙湾·潮汐环游导览';
  for (const node of TIDE_NODES) {
    const [x, y, z] = buildNodeMarker(art, node, ground);
    const map = makeSignTexture(node.title, node.subtitle, node.color);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.7, .92),
      new THREE.MeshBasicMaterial({ map, transparent: true }));
    sign.position.set(x, y + 3.25, z - 1.1);
    signs.add(sign);
    ctx.registerInteractable({
      id: node.id,
      kind: node.miniGameSlot ? 'activity' : 'landmark',
      label: node.title,
      sublabel: node.subtitle,
      position: [x, y + .9, z],
      radiusM: node.miniGameSlot ? 4.2 : 5.2,
      rewardKey: 'baishawan:' + node.id,
      rewardCoins: node.rewardCoins,
      stampId: node.stampId,
      payload: node.miniGameSlot ? { miniGameSlot: node.miniGameSlot, baishawanNode: node.id } : { baishawanNode: node.id },
    });
  }
  ctx.scene.add(signs);
  const marker = art.mount(ctx, '白沙湾·潮汐环游地标', false, false, true);
  ctx.registerBenchSeats('baishawan-sandbar-seat', '星月沙洲看潮座', 210, 228, SEA + .34, Math.PI, 4.4, 3, true);
  return {
    update(time: number) {
      const pulse = .92 + .08 * Math.sin(time * 2.4);
      signs.children.forEach((child, i) => { child.scale.setScalar(i % 2 ? pulse : 1); });
    },
    dispose() {
      ctx.scene.remove(signs);
      marker.geometry.dispose();
      marker.material.dispose();
      signs.traverse(obj => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const material = obj.material as THREE.MeshBasicMaterial;
          material.map?.dispose();
          material.dispose();
        }
      });
    },
  };
}
