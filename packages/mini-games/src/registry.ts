import {
  getLandmarkById,
  getLandmarksByWorld,
  landmarkToInteractable,
  type WorldInteractableConfig,
} from '@guanglv/shared-protocol';
import { BaguiMatch3Game } from './games/BaguiMatch3Game';
import { DrumTowerStackGame } from './games/DrumTowerStackGame';
import { FruitMergeGame } from './games/FruitMergeGame';
import type { IMiniGameWidget, MiniGameManifest, MiniGameSlotId } from './types';

function resolveLandmarkPose(
  landmarkId: string,
  fallbackPos: [number, number, number],
  fallbackYaw: number
): { coords: [number, number, number]; yaw: number } {
  const lm = getLandmarkById(landmarkId);
  if (lm?.teleportSpot) {
    return { coords: [...lm.teleportSpot.position], yaw: lm.teleportSpot.yaw };
  }
  return { coords: fallbackPos, yaw: fallbackYaw };
}

const pierNorth = resolveLandmarkPose('yongjiang-pier-north', [-153.2, 0.25, 34], Math.PI * 0.5);
const suanyePose = resolveLandmarkPose('qilou-stall-suanye', [166.5, 0.25, 0], -Math.PI * 0.5);
const laoyouPose = resolveLandmarkPose('qilou-stall-laoyoufen', [145.2, 0.25, 8], Math.PI * 0.5);
const kioskPose = resolveLandmarkPose('plaza-creative-kiosk', [35.2, 0.25, 18], -Math.PI * 0.5);

const BUILTIN_PLUGINS: IMiniGameWidget[] = [
  {
    manifest: {
      id: 'yongjiang-fishing',
      title: '邕江木码头 · 3D 实景垂钓',
      subtitle: '在 3D 邕江碧波亲手抛竿、感受黑漂拉鱼张力，收集八桂特色鱼种与文旅盲盒彩蛋',
      worldId: 'world-hub-port',
      landmarkId: 'yongjiang-pier-north',
      landmarkName: '邕江北/南木码头',
      landmarkCoords: pierNorth.coords,
      landmarkYaw: pierNorth.yaw,
      interactableIds: ['yongjiang-pier-north', 'yongjiang-pier-south'],
      hostMode: 'world-3d',
      launchButtonLabel: '直达码头开钓 🎣',
      supportsTeleport: true,
      icon: '🎣',
      accentColor: '#0d9488',
      rewardHint: '单尾 22–140 广旅币 + 首次图鉴 +25 币 + 彩蛋赠核销券',
      spdxLicense: 'MIT',
    },
  },
  {
    manifest: {
      id: 'fruit-merge',
      title: '合成广西大水果',
      subtitle: '基于 MIT matter-js 物理引擎：阳朔金桔→砂糖橘→百香果→沃柑→荔枝→青芒→火龙果→大西瓜',
      worldId: 'world-hub-port',
      landmarkId: 'qilou-stall-suanye',
      landmarkName: '三街两巷 · 骑楼酸嘢水果摊',
      landmarkCoords: suanyePose.coords,
      landmarkYaw: suanyePose.yaw,
      interactableIds: ['qilou-stall-suanye'],
      hostMode: 'modal',
      launchButtonLabel: '立即游玩 ▶',
      supportsTeleport: true,
      icon: '🍉',
      accentColor: '#ea580c',
      rewardHint: '按得分 10–140 广旅币（合成大西瓜额外 +45 币）',
      spdxLicense: 'MIT',
    },
    Component: FruitMergeGame,
  },
  {
    manifest: {
      id: 'bagui-match3',
      title: '八桂风物叠层三消',
      subtitle: '多层立体阴影堆叠三消：融入广旅官方景区 Logo、老友粉、绣球、铜鼓与大王椰',
      worldId: 'world-hub-port',
      landmarkId: 'qilou-stall-laoyoufen',
      landmarkName: '三街两巷 · 骑楼老友粉摊',
      landmarkCoords: laoyouPose.coords,
      landmarkYaw: laoyouPose.yaw,
      interactableIds: ['qilou-stall-laoyoufen'],
      hostMode: 'modal',
      launchButtonLabel: '立即游玩 ▶',
      supportsTeleport: true,
      icon: '🍜',
      accentColor: '#d97706',
      rewardHint: '按得分与通关最高 150 广旅币',
      spdxLicense: 'MIT',
    },
    Component: BaguiMatch3Game,
  },
  {
    manifest: {
      id: 'drum-tower-stack',
      title: '建造广旅大厦 / 侗族鼓楼叠叠乐',
      subtitle: '精准堆叠重檐侗族鼓楼或广旅青绿大厦，连击 PERFECT 解锁扩宽与云霄晚霞',
      worldId: 'world-hub-port',
      landmarkId: 'plaza-creative-kiosk',
      landmarkName: '总部广场 · 文创咖啡餐车',
      landmarkCoords: kioskPose.coords,
      landmarkYaw: kioskPose.yaw,
      interactableIds: ['plaza-creative-kiosk'],
      hostMode: 'modal',
      launchButtonLabel: '立即游玩 ▶',
      supportsTeleport: true,
      icon: '🏯',
      accentColor: '#0f766e',
      rewardHint: '按层数与连击 10–140 广旅币',
      spdxLicense: 'MIT',
    },
    Component: DrumTowerStackGame,
  },
  {
    // Zero-wrapper H5 Sandbox plugin! MiniGameModal automatically mounts Html5SandboxHost using `sandboxUrl`.
    manifest: {
      id: 'bagui-2048',
      title: '八桂风物 2048（H5 沙箱插件示例）',
      subtitle: '由 Html5SandboxHost 受控静态沙箱承载，无需手写 React 包装组件即可接入任意 MIT H5 小游戏',
      worldId: 'world-hub-port',
      landmarkName: '广旅数字文创扩展槽',
      landmarkCoords: [0, 0.25, 16],
      landmarkYaw: 0,
      interactableIds: [],
      hostMode: 'h5-sandbox',
      launchButtonLabel: '启动 H5 沙箱 ▶',
      supportsTeleport: false,
      icon: '🧩',
      accentColor: '#0284c7',
      rewardHint: 'H5 沙箱实时计分结算 10–120 广旅币',
      spdxLicense: 'MIT',
      sandboxUrl: '/minigames/bagui-2048/index.html',
    },
  },
];

export const MINI_GAME_PLUGINS: readonly IMiniGameWidget[] = BUILTIN_PLUGINS;

export const ALL_MINI_GAME_MANIFESTS: readonly MiniGameManifest[] = BUILTIN_PLUGINS.map(
  (p) => p.manifest
);

/**
 * Registers an additional mini-game plugin at runtime (e.g., new H5 iframe game via pure JSON manifest).
 */
export function registerMiniGamePlugin(plugin: IMiniGameWidget): void {
  const idx = BUILTIN_PLUGINS.findIndex((p) => p.manifest.id === plugin.manifest.id);
  if (idx >= 0) {
    BUILTIN_PLUGINS[idx] = plugin;
  } else {
    BUILTIN_PLUGINS.push(plugin);
  }
}

export function getAllMiniGameManifests(): MiniGameManifest[] {
  return BUILTIN_PLUGINS.map((p) => p.manifest);
}

export function getMiniGamePlugin(id: MiniGameSlotId | string): IMiniGameWidget | undefined {
  return BUILTIN_PLUGINS.find((p) => p.manifest.id === id);
}

export function resolveMiniGameFromInteractable(
  interactable: WorldInteractableConfig
): IMiniGameWidget | undefined {
  const slot = interactable.payload?.miniGameSlot;
  if (typeof slot === 'string') {
    const bySlot = getMiniGamePlugin(slot);
    if (bySlot) return bySlot;
  }
  return BUILTIN_PLUGINS.find((p) => p.manifest.interactableIds.includes(interactable.id));
}

/**
 * Legacy compatibility export derived directly from `LANDMARK_REGISTRY` (zero coordinate duplication!).
 */
export const HUB_MINIGAME_FALLBACK_SLOTS: readonly WorldInteractableConfig[] = getLandmarksByWorld(
  'world-hub-port'
)
  .filter((lm) => Boolean(lm.miniGameSlot))
  .map(landmarkToInteractable);
