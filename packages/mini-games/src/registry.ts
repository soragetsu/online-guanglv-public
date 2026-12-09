import React from 'react';
import type { WorldInteractableConfig } from '@guanglv/shared-protocol';
import { Html5SandboxHost } from './Html5SandboxHost';
import { BaguiMatch3Game } from './games/BaguiMatch3Game';
import { DrumTowerStackGame } from './games/DrumTowerStackGame';
import { FruitMergeGame } from './games/FruitMergeGame';
import type { IMiniGameWidget, MiniGameManifest, MiniGameSlotId, MiniGameWidgetProps } from './types';

const Bagui2048SandboxWidget: React.FC<MiniGameWidgetProps> = (props) =>
  React.createElement(Html5SandboxHost, {
    ...props,
    gameId: 'bagui-2048',
    title: '八桂风物 2048',
    src: '/minigames/bagui-2048/index.html',
  });

const FishingPlaceholderWidget: React.FC<MiniGameWidgetProps> = () => null;

export const MINI_GAME_PLUGINS: readonly IMiniGameWidget[] = [
  {
    manifest: {
      id: 'yongjiang-fishing',
      title: '邕江木码头 · 3D 实景垂钓',
      subtitle: '在 3D 邕江碧波亲手抛竿、感受黑漂拉鱼张力，收集八桂特色鱼种与文旅盲盒彩蛋',
      landmarkName: '邕江北/南木码头',
      landmarkCoords: [-152.5, 0.25, 34],
      landmarkYaw: Math.PI * 0.5,
      interactableIds: ['yongjiang-pier-north', 'yongjiang-pier-south'],
      hostMode: 'world-3d',
      icon: '🎣',
      accentColor: '#0d9488',
      rewardHint: '单尾 22–140 广旅币 + 首次图鉴 +25 币 + 彩蛋赠核销券',
      spdxLicense: 'MIT',
    },
    Component: FishingPlaceholderWidget,
  },
  {
    manifest: {
      id: 'fruit-merge',
      title: '合成广西大水果',
      subtitle: '基于 MIT matter-js 物理引擎：阳朔金桔→砂糖橘→百香果→沃柑→荔枝→青芒→火龙果→大西瓜',
      landmarkName: '三街两巷 · 骑楼酸嘢水果摊',
      landmarkCoords: [164.5, 0.25, 0],
      landmarkYaw: -Math.PI * 0.5,
      interactableIds: ['qilou-stall-suanye'],
      hostMode: 'modal',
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
      landmarkName: '三街两巷 · 骑楼老友粉摊 / 南宁饭店',
      landmarkCoords: [145.5, 0.25, 8],
      landmarkYaw: Math.PI * 0.5,
      interactableIds: ['qilou-stall-laoyoufen', 'nanning-hotel-pillar'],
      hostMode: 'modal',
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
      landmarkName: '总部广场 · 文创快闪亭',
      landmarkCoords: [34.5, 0.25, 18],
      landmarkYaw: -Math.PI * 0.5,
      interactableIds: ['plaza-creative-kiosk'],
      hostMode: 'modal',
      icon: '🏯',
      accentColor: '#0f766e',
      rewardHint: '按层数与连击 10–140 广旅币',
      spdxLicense: 'MIT',
    },
    Component: DrumTowerStackGame,
  },
  {
    manifest: {
      id: 'bagui-2048',
      title: '八桂风物 2048（H5 沙箱插件示例）',
      subtitle: '由 Html5SandboxHost 受控静态沙箱承载，通过 postMessage 回传积分领币',
      landmarkName: '广旅数字文创扩展槽',
      landmarkCoords: [0, 0.25, 16],
      landmarkYaw: 0,
      interactableIds: [],
      hostMode: 'h5-sandbox',
      icon: '🧩',
      accentColor: '#0284c7',
      rewardHint: 'H5 沙箱实时计分结算 10–120 广旅币',
      spdxLicense: 'MIT',
      sandboxUrl: '/minigames/bagui-2048/index.html',
    },
    Component: Bagui2048SandboxWidget,
  },
];

export const ALL_MINI_GAME_MANIFESTS: readonly MiniGameManifest[] = MINI_GAME_PLUGINS.map(
  (p) => p.manifest
);

export function getMiniGamePlugin(id: MiniGameSlotId | string): IMiniGameWidget | undefined {
  return MINI_GAME_PLUGINS.find((p) => p.manifest.id === id);
}

export function resolveMiniGameFromInteractable(
  interactable: WorldInteractableConfig
): IMiniGameWidget | undefined {
  const slot = interactable.payload?.miniGameSlot;
  if (typeof slot === 'string') {
    const bySlot = getMiniGamePlugin(slot);
    if (bySlot) return bySlot;
  }
  return MINI_GAME_PLUGINS.find((p) => p.manifest.interactableIds.includes(interactable.id));
}

/**
 * Exact coordinate/ID fallback interactables matching M2 (`wt-hub`) slots 1:1.
 * Registered ONLY if the active world (`world-hub-port`) hasn't already registered them,
 * ensuring ZERO code edits to `worlds/world-hub-port/src/*` and ZERO merge conflicts in M6!
 */
export const HUB_MINIGAME_FALLBACK_SLOTS: readonly WorldInteractableConfig[] = [
  {
    id: 'yongjiang-pier-north',
    kind: 'activity',
    label: '邕江北木码头 · 3D 实景垂钓',
    sublabel: '邕江北木码头垂钓位',
    position: [-156.8, 0.14, 34],
    radiusM: 6.2,
    rewardCoins: 80,
    payload: { miniGameSlot: 'yongjiang-fishing', pierId: 'north', waterY: -0.58, castDirX: -1 },
  },
  {
    id: 'yongjiang-pier-south',
    kind: 'activity',
    label: '邕江南木码头 · 3D 实景垂钓',
    sublabel: '邕江南木码头垂钓位',
    position: [-156.8, 0.14, 102],
    radiusM: 6.2,
    rewardCoins: 80,
    payload: { miniGameSlot: 'yongjiang-fishing', pierId: 'south', waterY: -0.58, castDirX: -1 },
  },
  {
    id: 'qilou-stall-suanye',
    kind: 'activity',
    label: '品尝广西新鲜酸嘢 · 玩《合成广西大水果》',
    sublabel: '骑楼酸嘢水果摊位',
    position: [170.4, 0.22, 0],
    radiusM: 5.5,
    rewardCoins: 60,
    payload: { miniGameSlot: 'fruit-merge' },
  },
  {
    id: 'qilou-stall-laoyoufen',
    kind: 'activity',
    label: '品尝南宁老友粉 · 玩《八桂风物叠层三消》',
    sublabel: '骑楼老友粉摊位',
    position: [141.6, 0.22, 8],
    radiusM: 5.5,
    rewardCoins: 60,
    payload: { miniGameSlot: 'bagui-match3' },
  },
  {
    id: 'plaza-creative-kiosk',
    kind: 'activity',
    label: '广旅文创快闪亭 · 玩《建造广旅大厦/鼓楼叠叠乐》',
    sublabel: '总部广场文创亭',
    position: [39.2, 0.2, 18],
    radiusM: 5.5,
    rewardCoins: 60,
    payload: { miniGameSlot: 'drum-tower-stack' },
  },
];
