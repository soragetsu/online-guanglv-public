import { marketLife } from './market-life';
import type { AiCruiserAgent } from './ai-traffic';
import * as THREE from 'three';
import {
  applyNpcSubtleTint,
  CC0_ASSETS,
  createMetricBoneMount,
  findAvatarBone,
  StyleUnifier,
  type AssetKit,
} from '@guanglv/engine-core';

export type NpcRole =
  | 'stall-vendor'
  | 'qilou-diner'
  | 'plaza-tourist'
  | 'river-angler'
  | 'testdrive-guide'
  | 'camp-guest'
  | 'park-visitor';

export interface NpcSpec {
  id: string;
  role: NpcRole;
  district: 'plaza' | 'qilou' | 'waterfront' | 'west-park' | 'westbank';
  gender: 'female' | 'male';
  x: number;
  y?: number;
  z: number;
  yaw: number;
  tintHex?: number;
  patrol?: { ax: number; az: number; bx: number; bz: number; speed: number };
  phrases: string[];
  hornReply: string;
  /** Optional fishing rod prop for Yongjiang pier anglers */
  hasFishingRod?: boolean;
}

export interface AnimatedCrowdNpc {
  spec: NpcSpec;
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  walk?: THREE.AnimationAction;
  idle?: THREE.AnimationAction;
  pause: number;
  baseYaw: number;
  baseY: number;
  wavePhase: number;
  patrol?: {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    speed: number;
    phase: number;
  };
  /** Remaining seconds of horn-triggered reaction (turn toward player + sidestep + wave/hop) */
  hornReactTimer: number;
  hornTargetYaw: number;
  hornSidestepX: number;
  hornSidestepZ: number;
  /** Active speech bubble state */
  bubbleTimer: number;
  bubbleCooldown: number;
  phraseIdx: number;
  activeText: string | null;
}

export interface NpcCrowdTelemetry {
  market?: { id: string; stage: string; x: number; z: number }[];
  totalCount: number;
  byDistrict: Record<string, number>;
  hornEventsTriggered: number;
  hornReactionsCount: number;
  activeBubblesCount: number;
  lastHornReactionNpcIds: string[];
}

export interface NpcCrowdController {
  npcs: AnimatedCrowdNpc[];
  triggerHornAt: (origin: [number, number, number]) => number;
  update: (
    dt: number,
    elapsed: number,
    actorPos: [number, number, number],
    cullDistOverride: number, hour: number, rain: number, cars: AiCruiserAgent[]
  ) => void;
  getTelemetry: () => NpcCrowdTelemetry;
  dispose: () => void;
}

const BUBBLE_POOL_SIZE = 4;
const BUBBLE_VISIBLE_DIST = 28;
const HORN_REACT_RADIUS = 20;
const NPC_CULL_DIST = 64;

function drawSpeechBubbleCanvas(canvas: HTMLCanvasElement, text: string, isHornReply: boolean): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Rounded pill bubble with soft tail
  const padX = 18;
  const boxH = 82;
  const boxY = 12;
  const r = 10;

  ctx.save();
  ctx.fillStyle = isHornReply ? 'rgba(15, 118, 110, 0.94)' : 'rgba(6, 46, 43, 0.88)';
  ctx.strokeStyle = isHornReply ? '#fde047' : '#e3bd76';
  ctx.lineWidth = 5;

  ctx.beginPath();
  ctx.moveTo(padX + r, boxY);
  ctx.lineTo(w - padX - r, boxY);
  ctx.quadraticCurveTo(w - padX, boxY, w - padX, boxY + r);
  ctx.lineTo(w - padX, boxY + boxH - r);
  ctx.quadraticCurveTo(w - padX, boxY + boxH, w - padX - r, boxY + boxH);
  ctx.lineTo(w * 0.5 + 16, boxY + boxH);
  ctx.lineTo(w * 0.5, boxY + boxH + 22);
  ctx.lineTo(w * 0.5 - 16, boxY + boxH);
  ctx.lineTo(padX + r, boxY + boxH);
  ctx.quadraticCurveTo(padX, boxY + boxH, padX, boxY + boxH - r);
  ctx.lineTo(padX, boxY + r);
  ctx.quadraticCurveTo(padX, boxY, padX + r, boxY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isHornReply ? '#ffffff' : '#fff1ca';
  ctx.font = '800 30px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w * 0.5, boxY + boxH * 0.5 + 1, w - 58);
  ctx.restore();
}

/**
 * 25 curated Nanning / Guanglv scene-specific NPCs spread evenly across all 5 districts:
 * - Plaza (6): tourists, photographer, coffee truck barista, test-drive host
 * - East Qilou (6): 3 iconic stall vendors + 3 diners / strollers
 * - Yongjiang Waterfront & Piers (4): 2 pier anglers (with fishing rods!) + 2 riverfront strollers
 * - HQ West Cultural Park & Basketball Corner (4): bridge tourist, market vendor, 2 streetball players
 * - West Bank Camping Park & Test Track (5): 2 glamping guests, campfire host, 2 track marshals
 */
const HUB_NPC_SPECS: NpcSpec[] = [
  // ---- 1. HQ Plaza (6 NPCs) ----
  {
    id: 'npc-plaza-photo-1',
    role: 'plaza-tourist',
    district: 'plaza',
    gender: 'female',
    x: -9.5,
    z: 22,
    yaw: 0.45,
    tintHex: 0xfff5e8,
    phrases: ['广旅大楼拍照太出片啦！', '抬头看，广旅热气球升空了！'],
    hornReply: '哈喽！这台车好帅喔~',
  },
  {
    id: 'npc-plaza-host-2',
    role: 'testdrive-guide',
    district: 'plaza',
    gender: 'male',
    x: 11.5,
    z: 32,
    yaw: -0.65,
    tintHex: 0xd8f3ec,
    phrases: ['欢迎体验广旅名车试驾！', '沿主路往东开去古龙山！'],
    hornReply: '走起！去西岸试驾场飙两圈~',
  },
  {
    id: 'npc-plaza-stroll-3',
    role: 'plaza-tourist',
    district: 'plaza',
    gender: 'female',
    x: -10,
    z: 30,
    yaw: 0,
    tintHex: 0xfde8ef,
    patrol: { ax: -10, az: 26, bx: -10, bz: 4, speed: 1.45 },
    phrases: ['绿城南宁的微风好舒服~', '等下骑小电驴逛骑楼街！'],
    hornReply: '哇吓一跳~ 慢点开哟！',
  },
  {
    id: 'npc-plaza-scooter-4',
    role: 'plaza-tourist',
    district: 'plaza',
    gender: 'male',
    x: -18.8,
    z: 42.5,
    yaw: 1.2,
    tintHex: 0xe6f2ff,
    phrases: ['南宁灵魂小电驴随时扫码骑！', '新装了遮阳电驴棚真贴心！'],
    hornReply: '嘀嘀！同款南宁电驴大佬！',
  },
  {
    id: 'npc-plaza-barista-5',
    role: 'stall-vendor',
    district: 'plaza',
    gender: 'female',
    x: 38.5,
    z: 18,
    yaw: -1.4,
    tintHex: 0xfff0d4,
    phrases: ['广旅文创冰美式，现磨滴！', '按 [F] 玩叠鼓楼赢广旅币~'],
    hornReply: '老板来杯冰拿铁带车上喝吗？',
  },
  {
    id: 'npc-plaza-fountain-6',
    role: 'plaza-tourist',
    district: 'plaza',
    gender: 'male',
    x: 9.5,
    z: 20,
    yaw: -0.5,
    tintHex: 0xebfff5,
    phrases: ['喷泉配大王椰，太南宁了！', '西边新开了八桂微缩文旅园！'],
    hornReply: '你好呀！祝旅途愉快！',
  },

  // ---- 2. East Qilou Commercial Street (6 NPCs — vendors stand cleanly beside stalls without crowding stools!) ----
  {
    id: 'npc-qilou-laoyoufen-vendor',
    role: 'stall-vendor',
    district: 'qilou',
    gender: 'male',
    x: 138.48,
    z: 8.45,
    yaw: -Math.PI * 0.39,
    tintHex: 0xffe4d6,
    phrases: ['新鲜爆炒老友粉出锅咯！', '加酸笋加豆豉才正宗！'],
    hornReply: '靓仔停好车来嗦碗老友粉！',
  },
  {
    id: 'npc-qilou-suanye-vendor',
    role: 'stall-vendor',
    district: 'qilou',
    gender: 'female',
    x: 173.52,
    z: 0.45,
    yaw: Math.PI * 0.39,
    tintHex: 0xe0ffe8,
    phrases: ['广西酸嘢现切现拌，甜脆！', '青芒木瓜芭乐加辣椒盐绝了！'],
    hornReply: '来一盒冰爽酸嘢路上吃呀！',
  },
  {
    id: 'npc-qilou-tea-vendor',
    role: 'stall-vendor',
    district: 'qilou',
    gender: 'female',
    x: 138.48,
    z: -31.55,
    yaw: -Math.PI * 0.39,
    tintHex: 0xdff7f2,
    phrases: ['梧州六堡茶，红浓陈醇~', '逛累了进骑楼歇脚品茶！'],
    hornReply: '慢走！有空常来喝六堡茶~',
  },
  {
    id: 'npc-qilou-crossing',
    role: 'qilou-diner', district: 'qilou', gender: 'female',
    x: 145, z: 12, yaw: -Math.PI/2,
    phrases: ['先看看来车。'], hornReply: '慢行呀！',
  },
  {
    id: 'npc-qilou-diner-1',
    role: 'qilou-diner',
    district: 'qilou',
    gender: 'male',
    x: 144.4,
    z: 10.5,
    yaw: Math.PI / 2,
    tintHex: 0xfff8e1,
    phrases: ['老板来碗加料老友粉！', '这锅气隔着骑楼都闻到了！'],
    hornReply: '哈哈老友！骑楼街慢行呀！',
  },
  {
    id: 'npc-qilou-stroll-west',
    role: 'qilou-diner',
    district: 'qilou',
    gender: 'male',
    x: 144.4,
    z: 30,
    yaw: 0,
    tintHex: 0xe8eefc,
    patrol: { ax: 145.6, az: 8, bx: 145.6, bz: -32, speed: 1.55 },
    phrases: ['老板，来碗老友粉！', '吃饱再喝杯六堡茶。'],
    hornReply: '借过借过~ 鸣笛好响亮！',
  },
  {
    id: 'npc-qilou-stroll-east',
    role: 'qilou-diner',
    district: 'qilou',
    gender: 'female',
    x: 167.6,
    z: 10,
    yaw: Math.PI,
    tintHex: 0xfce7f3,
    patrol: { ax: 167.6, az: 0, bx: 167.6, bz: 34, speed: 1.5 },
    phrases: ['青芒多撒点辣椒盐！', '拍组岭南骑楼复古大片~'],
    hornReply: '挥挥手~ 注意路口斑马线哦！',
  },

  // ---- 3. Yongjiang Waterfront & Wooden Piers (4 NPCs) ----
  {
    id: 'npc-river-angler-north',
    role: 'river-angler',
    district: 'waterfront',
    gender: 'male',
    x: -156.2,
    y: -0.04,
    z: 32.6,
    yaw: Math.PI / 2,
    tintHex: 0xe6f6ff,
    hasFishingRod: true,
    phrases: ['刚钓上来一条邕江大头鱼！', '日落时分鱼口最好，来试试？'],
    hornReply: '嘘~ 别吓跑我的大青鱼哈哈！',
  },
  {
    id: 'npc-river-angler-south',
    role: 'river-angler',
    district: 'waterfront',
    gender: 'male',
    x: -156.2,
    y: -0.04,
    z: 103.4,
    yaw: Math.PI / 2,
    tintHex: 0xfef3c7,
    hasFishingRod: true,
    phrases: ['南码头水深，芝麻剑爱咬钩！', '按 [F] 准备在邕江甩一竿！'],
    hornReply: '哈喽钓友！今天鱼情不错！',
  },
  {
    id: 'npc-river-stroll-1',
    role: 'plaza-tourist',
    district: 'waterfront',
    gender: 'female',
    x: -138,
    z: 6,
    yaw: 1.55,
    tintHex: 0xffeef2,
    patrol: { ax: -138, az: 26, bx: -138, bz: -34, speed: 1.35 },
    phrases: ['邕江落日绝了！', '看那艘双层观光游船过来了！'],
    hornReply: '江边吹风好惬意~ 拜拜！',
  },
  {
    id: 'npc-river-viewer-2',
    role: 'plaza-tourist',
    district: 'waterfront',
    gender: 'female',
    x: -138.5,
    z: 96,
    yaw: 1.4,
    tintHex: 0xe0f7fa,
    phrases: ['过桥对面就是西岸露营公园！', '江风拂面，拍日落绝佳机位！'],
    hornReply: '过桥看风景记得减速哟~',
  },

  // ---- 4. HQ West Cultural Park & Basketball Corner (4 NPCs) ----
  {
    id: 'npc-park-bridge-1',
    role: 'park-visitor',
    district: 'west-park',
    gender: 'female',
    x: -102.2,
    z: -76,
    yaw: -0.35,
    tintHex: 0xe8fff5,
    phrases: ['迷你侗族风雨桥太精致啦！', '像一秒穿越到了程阳八寨~'],
    hornReply: '欢迎逛八桂微缩文旅园！',
  },
  {
    id: 'npc-park-market-2',
    role: 'stall-vendor',
    district: 'west-park',
    gender: 'female',
    x: -105,
    z: 27.2,
    yaw: 0,
    tintHex: 0xfff3d6,
    phrases: ['绣球挂件、壮锦书签都有哦！', '广旅文创市集周末最热闹~'],
    hornReply: '停下来逛逛文创市集呀！',
  },
  {
    id: 'npc-park-bball-3',
    role: 'park-visitor',
    district: 'west-park',
    gender: 'male',
    x: -104,
    z: -3,
    yaw: 1.5,
    tintHex: 0xffe2d6,
    patrol: { ax: -103, az: -6.5, bx: -108, bz: -1.5, speed: 2.1 },
    phrases: ['来场 3v3 街头篮球！', '这青绿珊瑚球场太潮了！'],
    hornReply: '哟！打完这场一起去兜风！',
  },
  {
    id: 'npc-park-bball-4',
    role: 'park-visitor',
    district: 'west-park',
    gender: 'male',
    x: -109.5,
    z: -5.5,
    yaw: -1.2,
    tintHex: 0xdcfce7,
    phrases: ['好球！三分空心入网！', '打完球去旁边买杯冰酸嘢！'],
    hornReply: '帅哥这车声浪给力啊！',
  },

  // ---- 5. West Bank Camping Park & Test Track (5 NPCs) ----
  {
    id: 'npc-camp-guest-1',
    role: 'camp-guest',
    district: 'westbank',
    gender: 'female',
    x: -265.5,
    z: 14,
    yaw: -0.9,
    tintHex: 0xfff4e0,
    phrases: ['天幕露营配邕江微风，绝配！', '晚上篝火晚会一定要参加！'],
    hornReply: '哈喽新朋友，营地这边请~',
  },
  {
    id: 'npc-camp-host-2',
    role: 'camp-guest',
    district: 'westbank',
    gender: 'male',
    x: -273.5,
    z: 12.2,
    yaw: 0.6,
    tintHex: 0xddf7f0,
    phrases: ['康养露营营地随时免费打卡！', '北边花海风车超适合拍照！'],
    hornReply: '欢迎来到广旅西岸露营公园！',
  },
  {
    id: 'npc-camp-meadow-3',
    role: 'camp-guest',
    district: 'westbank',
    gender: 'female',
    x: -276,
    z: -94,
    yaw: 0.2,
    tintHex: 0xfde2f3,
    patrol: { ax: -284, az: -94, bx: -266, bz: -94, speed: 1.3 },
    phrases: ['风车转起来太治愈啦~', '花海颜色跟画一样美！'],
    hornReply: '挥挥手~ 前面是草坪慢点开哦！',
  },
  {
    id: 'npc-track-guide-4',
    role: 'testdrive-guide',
    district: 'westbank',
    gender: 'male',
    x: -266.5,
    z: 96,
    yaw: -0.45,
    tintHex: 0xffe8c2,
    phrases: ['西道减速带，东道连续起伏坡！', '中间 S 弯绕桩最考验车感！'],
    hornReply: '发车信号收到！全速出发！',
  },
  {
    id: 'npc-track-guide-5',
    role: 'testdrive-guide',
    district: 'westbank',
    gender: 'female',
    x: -252,
    z: 204,
    yaw: -1.45,
    tintHex: 0xd9f99d,
    phrases: ['前方开放漂移广场，按空格甩尾！', '注意轮胎护墙，玩得开心！'],
    hornReply: '漂亮！再来一个完美漂移！',
  },
];

function resolveNpcPresetUrl(spec: NpcSpec, idx: number): string {
  const p = CC0_ASSETS.npcPresets;
  if (spec.role === 'river-angler') {
    return p.maleFarmer;
  }
  if (spec.role === 'testdrive-guide') {
    return spec.gender === 'female' ? p.femaleFormal : p.maleBusiness;
  }
  if (spec.role === 'stall-vendor') {
    if (spec.gender === 'male') return p.maleWorker;
    return idx % 2 === 0 ? p.femaleCasual : p.femaleFormal;
  }
  if (spec.role === 'camp-guest') {
    if (spec.gender === 'male') return p.maleAdventurer;
    return idx % 2 === 0 ? p.femaleAdventurer : p.femaleCasual;
  }
  if (spec.gender === 'female') {
    const pool = [p.femaleCasual, p.femaleFormal, p.femaleAdventurer, p.femalePunk];
    return pool[idx % pool.length];
  }
  const pool = [p.maleCasual, p.maleHoodie, p.maleAdventurer];
  return pool[idx % pool.length];
}

function attachFishingRodProp(npcRoot: THREE.Object3D, styleUnifier: StyleUnifier): void {
  const rodGroup = new THREE.Group();
  const rodMat = styleUnifier.getToonMaterial(0x3b2f2f);
  const gripMat = styleUnifier.getToonMaterial(0x0f766e);
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
  const floatMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // Attach directly to the humanoid right-hand bone (Wrist.R) with rest-pose axis alignment
  const rightHand = findAvatarBone(npcRoot, 'rightHand');
  if (rightHand) {
    const mount = createMetricBoneMount(npcRoot, rightHand, '__guanglv-npc-fishing-rod');
    npcRoot.updateMatrixWorld(true);
    const rootQuat = new THREE.Quaternion();
    const boneQuat = new THREE.Quaternion();
    npcRoot.getWorldQuaternion(rootQuat);
    rightHand.getWorldQuaternion(boneQuat);
    mount.quaternion.copy(boneQuat).invert().multiply(rootQuat);

    // Cork grip held inside right palm + 3.0m bamboo/carbon rod extending forward (-Z) & upward over water
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.24, 8), gripMat);
    grip.rotation.x = -Math.PI * 0.34;
    grip.position.set(0, 0.04, -0.08);
    rodGroup.add(grip);

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.026, 3.0, 6), rodMat);
    rod.rotation.x = -Math.PI * 0.34;
    rod.position.set(0, 0.72, -1.28);
    rodGroup.add(rod);

    // Vertical fishing line dropping from rod tip (y ≈ +1.44, z ≈ -2.56) down into Yongjiang water
    const line = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 2.65, 4), lineMat);
    line.position.set(0, 0.12, -2.58);
    rodGroup.add(line);

    const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), floatMat);
    bobber.position.set(0, -1.16, -2.58);
    rodGroup.add(bobber);

    mount.add(rodGroup);
    rightHand.add(mount);
    return;
  }

  // Fallback for non-rigged rigs
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.032, 3.1, 6), rodMat);
  rod.rotation.x = -Math.PI * 0.34;
  rod.position.set(0.26, 1.38, -1.25);
  rodGroup.add(rod);

  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 2.3, 4), lineMat);
  line.position.set(0.26, 0.92, -2.55);
  rodGroup.add(line);

  const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), floatMat);
  bobber.position.set(0.26, -0.22, -2.55);
  rodGroup.add(bobber);

  npcRoot.add(rodGroup);
}

export async function spawnHubNpcCrowd(
  scene: THREE.Scene,
  assetKit: AssetKit,
  styleUnifier: StyleUnifier,
  options?: {
    camera?: THREE.PerspectiveCamera;
    onHorn?: (listener: (pos: [number, number, number]) => void) => () => void;
  }
): Promise<NpcCrowdController> {
  const npcs: AnimatedCrowdNpc[] = [];
  let hornEventsTriggered = 0;
  let hornReactionsCount = 0;
  let lastHornReactionNpcIds: string[] = [];

  await Promise.all(
    HUB_NPC_SPECS.map(async (spec, idx) => {
      const url = resolveNpcPresetUrl(spec, idx);
      const inst = await assetKit.instantiate(url, styleUnifier, {
        targetHeightMeters: spec.gender === 'female' ? 1.7 : 1.76,
        yawOffset: Math.PI,
        unifyToon: false, // Preserve multi-material PBR slots (Skin/Eye/Hair/Cloth)
        castShadow: false,
        receiveShadow: true,
      });
      if (!inst) return;

      if (spec.tintHex) {
        applyNpcSubtleTint(inst.root, spec.tintHex);
      }

      const baseY = spec.y ?? 0.18;
      inst.root.position.set(spec.x, baseY, spec.z);
      inst.root.rotation.y = spec.yaw;
      // 保留场景挂接，让画质切换和卸载仍能遍历远处角色。
      const updateWorld = inst.root.updateMatrixWorld.bind(inst.root);
      inst.root.updateMatrixWorld = force => {
        if (inst.root.visible) updateWorld(force);
      };
      scene.add(inst.root);

      let mixer: THREE.AnimationMixer | null = null;
      let walk: THREE.AnimationAction | undefined;
      let idle: THREE.AnimationAction | undefined;
      if (inst.animations.length > 0) {
        mixer = new THREE.AnimationMixer(inst.root);
        const mobile = spec.patrol || spec.role === 'qilou-diner';
        const wanted = mobile
          ? ['walk', 'characterarmature|walk', 'idle']
          : ['idle', 'characterarmature|idle_neutral', 'wave', 'static'];
        let clip: THREE.AnimationClip | undefined;
        for (const w of wanted) {
          clip = inst.animations.find((c) => c.name.toLowerCase() === w);
          if (clip) break;
        }
        if (!clip) clip = inst.animations[0];
        const action = mixer.clipAction(clip);
        if (mobile) {
          walk = action;
          const rest = inst.animations.find(c => c !== clip && /idle/i.test(c.name));
          if (rest) idle = mixer.clipAction(rest);
        }
        action.time = idx * 0.37;
        action.play();
        // Evaluate animated idle pose before mounting hand-held props (e.g. angler fishing rod)
        mixer.update(0);
      }

      if (spec.hasFishingRod) {
        attachFishingRodProp(inst.root, styleUnifier);
      }
      styleUnifier.registerDynamicSubtree(inst.root);

      npcs.push({
        spec,
        root: inst.root,
        mixer,
        walk, idle, pause: 0,
        baseYaw: spec.yaw,
        baseY,
        wavePhase: idx * 0.92,
        patrol: spec.patrol ? { ...spec.patrol, phase: idx * 0.55 } : undefined,
        hornReactTimer: 0,
        hornTargetYaw: spec.yaw,
        hornSidestepX: 0,
        hornSidestepZ: 0,
        bubbleTimer: idx % 3 === 0 ? 3.5 : 0,
        bubbleCooldown: 2.0 + (idx % 5) * 1.4,
        phraseIdx: idx % spec.phrases.length,
        activeText: idx % 3 === 0 ? spec.phrases[0] : null,
      });
    })
  );

  // Pooled speech bubble Sprites (max 4 visible simultaneously -> <= 4 DC even with 25 NPCs!)
  const bubblePool: Array<{
    sprite: THREE.Sprite;
    canvas: HTMLCanvasElement;
    tex: THREE.CanvasTexture;
    lastKey: string;
  }> = [];

  for (let i = 0; i < BUBBLE_POOL_SIZE; i++) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      depthTest: true,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(3.2, 0.8, 1);
    sprite.visible = false;
    scene.add(sprite);
    bubblePool.push({ sprite, canvas, tex, lastKey: '' });
  }

  let latestActorPos: [number, number, number] = [0, 0, 48];
  let lastHornTimestamp = -10;

  const triggerHornAt = (origin: [number, number, number]): number => {
    hornEventsTriggered++;
    const reactedIds: string[] = [];
    for (const npc of npcs) {
      const dx = origin[0] - npc.root.position.x;
      const dz = origin[2] - npc.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= HORN_REACT_RADIUS) {
        npc.hornReactTimer = 3.0;
        npc.hornTargetYaw = Math.atan2(-dx, -dz);
        // Step slightly sideways away from the honking vehicle
        const inv = dist > 0.01 ? 1 / dist : 0;
        npc.hornSidestepX = -dx * inv * 0.42;
        npc.hornSidestepZ = -dz * inv * 0.42;
        npc.activeText = npc.spec.hornReply;
        npc.bubbleTimer = 3.0;
        npc.bubbleCooldown = 4.5;
        reactedIds.push(npc.spec.id);
      }
    }
    hornReactionsCount += reactedIds.length;
    lastHornReactionNpcIds = reactedIds;
    return reactedIds.length;
  };

  // Subscribe cleanly via engine `ctx.onHorn` (zero input-field key leaks or private window hacks!)
  const unsubHorn = options?.onHorn?.((pos) => {
    const now = performance.now() * 0.001;
    if (now - lastHornTimestamp > 0.45) {
      lastHornTimestamp = now;
      triggerHornAt(pos);
    }
  });
  const onCustomHorn = () => {
    const now = performance.now() * 0.001;
    if (now - lastHornTimestamp > 0.45) {
      lastHornTimestamp = now;
      triggerHornAt(latestActorPos);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('guanglv:horn', onCustomHorn);
  }

  const market = marketLife(npcs,scene);
  let activeBubblesCount = 0;

  const update = (
    dt: number,
    elapsed: number,
    actorPos: [number, number, number],
    cullDistOverride: number, hour: number, rain: number, cars: AiCruiserAgent[]
  ) => {
    latestActorPos = actorPos;
    const effectiveCullDist = cullDistOverride ?? NPC_CULL_DIST;

    const bubbleCandidates: Array<{ npc: AnimatedCrowdNpc; dist: number; isHorn: boolean }> = [];

    // Distance-cull distant 1.7m characters dynamically per quality profile
    const camPos = options?.camera?.position;
    const cullOriginX = camPos ? camPos.x : actorPos[0];
    const cullOriginZ = camPos ? camPos.z : actorPos[2];

    // 可见性先于行为决策，远处只推进路线，跳过骨骼运算。
    for (const [npc, actor] of market.actors) {
      const p = npc.root.position;
      npc.root.visible = Math.hypot(p.x-cullOriginX,p.z-cullOriginZ)<=effectiveCullDist;
      if (npc.root.visible) {
        for (const j of actor.joints) j.bone.quaternion.copy(j.rest);
        npc.mixer?.update(dt);
      }
    }
    market.update(dt,hour,rain,actorPos,cars);
    for (const npc of npcs) {
      const camDist = Math.hypot(
        npc.root.position.x - cullOriginX,
        npc.root.position.z - cullOriginZ
      );
      const managed = market.actors.has(npc);
      const shouldShow = managed ? npc.root.visible : camDist <= effectiveCullDist;
      npc.root.visible = shouldShow;
      if (!shouldShow && npc.hornReactTimer <= 0) {
        continue;
      }

      if (!managed) npc.mixer?.update(dt);

      const reacting = npc.hornReactTimer > 0;
      if (reacting) {
        npc.hornReactTimer = Math.max(0, npc.hornReactTimer - dt);
      }

      if (!managed) {
        if (npc.patrol && !reacting) {
          const p = npc.patrol;
          const dist = Math.hypot(p.bx - p.ax, p.bz - p.az) || 1;
          // 抵达摊位或观景点后停留，鸣笛反应结束再恢复行程。
          const before = Math.floor(p.phase);
          if (npc.pause > 0) {
            npc.pause = Math.max(0, npc.pause - dt);
            if (!npc.pause) {
              npc.idle?.fadeOut(0.25);
              npc.walk?.reset().fadeIn(0.25).play();
            }
          } else {
            p.phase += (dt * p.speed) / dist;
            if (Math.floor(p.phase) > before) {
              p.phase = before + 1;
              npc.pause = 3 + npc.wavePhase % 2;
              if (npc.idle) {
                npc.walk?.fadeOut(0.25);
                npc.idle.reset().fadeIn(0.25).play();
              } else npc.walk?.stop();
              npc.bubbleTimer = npc.pause;
              npc.activeText = npc.spec.phrases[p.phase % npc.spec.phrases.length];
            }
          }
          const cycle = p.phase % 2;
          const t = cycle <= 1 ? cycle : 2 - cycle;
          const forward = cycle <= 1;
          npc.root.position.x = p.ax + (p.bx - p.ax) * t;
          npc.root.position.z = p.az + (p.bz - p.az) * t;
          npc.root.position.y = npc.baseY;
          const dx = forward ? p.bx - p.ax : p.ax - p.bx;
          const dz = forward ? p.bz - p.az : p.az - p.bz;
          const target = npc.pause && npc.spec.district === 'qilou'
            ? (p.ax < 156 ? 1 : -1) * Math.PI / 2
            : Math.atan2(-dx, -dz);
          const turn = target - npc.root.rotation.y;
          npc.root.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 9);
          npc.root.rotation.z = 0;
        } else if (reacting) {
          // Turn briskly to face honking player + slight sidestep + friendly wave/hop lean!
          const yawDiff = Math.atan2(
            Math.sin(npc.hornTargetYaw - npc.root.rotation.y),
            Math.cos(npc.hornTargetYaw - npc.root.rotation.y)
          );
          npc.root.rotation.y += yawDiff * Math.min(1, dt * 10);
          const hop = Math.abs(Math.sin(elapsed * 9.5 + npc.wavePhase)) * 0.14;
          npc.root.position.y = npc.baseY + hop;
          // Friendly lateral lean/wave motion
          npc.root.rotation.z = Math.sin(elapsed * 11 + npc.wavePhase) * 0.12;
          if (!npc.patrol) {
            const blend = Math.sin(Math.min(1, npc.hornReactTimer / 3.0) * Math.PI);
            npc.root.position.x = npc.spec.x + npc.hornSidestepX * blend;
            npc.root.position.z = npc.spec.z + npc.hornSidestepZ * blend;
          }
        } else {
          npc.root.position.y = npc.baseY;
          npc.root.rotation.z = 0;
          if (!npc.patrol) {
            npc.root.position.x += (npc.spec.x - npc.root.position.x) * Math.min(1, dt * 4);
            npc.root.position.z += (npc.spec.z - npc.root.position.z) * Math.min(1, dt * 4);
            const dx = actorPos[0] - npc.spec.x;
            const dz = actorPos[2] - npc.spec.z;
            const greeting = npc.spec.role === 'stall-vendor' && dx * dx + dz * dz < 49;
            const target = greeting ? Math.atan2(-dx, -dz)
              : npc.baseYaw + Math.sin(elapsed * 0.85 + npc.wavePhase) * 0.24;
            const delta = target - npc.root.rotation.y;
            npc.root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 7);
          }
        }

      }
      // Periodic speech bubble rotation
      if (npc.bubbleTimer > 0) {
        npc.bubbleTimer = Math.max(0, npc.bubbleTimer - dt);
        if (npc.bubbleTimer === 0) {
          npc.activeText = null;
        }
      } else {
        npc.bubbleCooldown -= dt;
        if (npc.bubbleCooldown <= 0) {
          npc.phraseIdx = (npc.phraseIdx + 1) % npc.spec.phrases.length;
          npc.activeText = npc.spec.phrases[npc.phraseIdx];
          npc.bubbleTimer = 4.2;
          npc.bubbleCooldown = 5.5 + (npc.wavePhase % 4);
        }
      }

      if (npc.activeText && shouldShow) {
        const dist = Math.hypot(
          npc.root.position.x - actorPos[0],
          npc.root.position.z - actorPos[2]
        );
        if (dist <= BUBBLE_VISIBLE_DIST) {
          bubbleCandidates.push({ npc, dist, isHorn: reacting });
        }
      }
    }

    // Prioritize horn-reacting NPCs first, then closest speaking NPCs (capped at BUBBLE_POOL_SIZE)
    bubbleCandidates.sort((a, b) => {
      if (a.isHorn !== b.isHorn) return a.isHorn ? -1 : 1;
      return a.dist - b.dist;
    });

    // 进入摄影净屏时，场景里的对白也要退出取景器。
    activeBubblesCount = options?.camera?.userData.travelPhotography ? 0 : Math.min(BUBBLE_POOL_SIZE, bubbleCandidates.length);
    for (let i = 0; i < BUBBLE_POOL_SIZE; i++) {
      const slot = bubblePool[i];
      const cand = bubbleCandidates[i];
      if (i>=activeBubblesCount || !cand || !cand.npc.activeText) {
        slot.sprite.visible = false;
        continue;
      }
      const key = `${cand.isHorn ? 'H' : 'N'}:${cand.npc.activeText}`;
      if (slot.lastKey !== key) {
        drawSpeechBubbleCanvas(slot.canvas, cand.npc.activeText, cand.isHorn);
        slot.tex.needsUpdate = true;
        slot.lastKey = key;
      }
      const size = camPos ? Math.min(3.2,camPos.distanceTo(cand.npc.root.position)*.27) : 3.2;
      slot.sprite.scale.set(size,size/4,1);
      slot.sprite.position.set(
        cand.npc.root.position.x,
        cand.npc.root.position.y + 2.38,
        cand.npc.root.position.z
      );
      slot.sprite.visible = true;
    }
  };

  const getTelemetry = (): NpcCrowdTelemetry => {
    const byDistrict: Record<string, number> = {};
    for (const n of npcs) {
      byDistrict[n.spec.district] = (byDistrict[n.spec.district] ?? 0) + 1;
    }
    return {
      market: Array.from(market.actors.values(), a=>({id:a.n.spec.id,stage:a.n.spec.role==='stall-vendor' ? a.trading ? '营业' : '休息' : a.stage,x:a.n.root.position.x,z:a.n.root.position.z})),
      totalCount: npcs.length,
      byDistrict,
      hornEventsTriggered,
      hornReactionsCount,
      activeBubblesCount,
      lastHornReactionNpcIds: [...lastHornReactionNpcIds],
    };
  };

  const dispose = () => {
    market.dispose();
    unsubHorn?.();
    if (typeof window !== 'undefined') {
      window.removeEventListener('guanglv:horn', onCustomHorn);
    }
    for (const npc of npcs) {
      npc.mixer?.stopAllAction();
      npc.root.removeFromParent();
      StyleUnifier.disposeSubtree(npc.root);
    }
    for (const slot of bubblePool) {
      slot.sprite.removeFromParent();
      slot.tex.dispose();
      slot.sprite.material.dispose();
    }
    npcs.length = 0;
  };

  return {
    npcs,
    triggerHornAt,
    update,
    getTelemetry,
    dispose,
  };
}
