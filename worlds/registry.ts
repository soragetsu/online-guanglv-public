import type { WorldMeta } from '@guanglv/shared-protocol';
import type { GuanglvWorldRegistryEntry } from '@guanglv/engine-core';
import { HUB_PORT_META } from './world-hub-port/src/meta';
import { TEMPLATE_WORLD_META } from './_template/src/meta';

/**
 * 《网上广旅》平等世界总注册表 (Peer World Graph Registry)
 *
 * 新增 1 条记录即可自动驱动：
 * 1. 广旅环桂出发港的高速龙门架路牌与隧道入口；
 * 2. 车载导航切世界条与电子地图目的地；
 * 3. 隧道异步懒加载（Vite 自动分包）；
 * 4. 多人联机房间名与探索护照盖章 ID。
 */
export const WORLD_REGISTRY: readonly GuanglvWorldRegistryEntry[] = [
  {
    meta: HUB_PORT_META,
    load: async () => {
      const mod = await import('./world-hub-port/src/index');
      return mod.createHubPortWorld();
    },
  },
  {
    meta: TEMPLATE_WORLD_META,
    load: async () => {
      const mod = await import('./_template/src/index');
      return mod.createTemplateWorld();
    },
  },
  // 以下为后续 Git Worktree 并行接入的广旅产业世界标准生态插槽（预留展示）
  {
    meta: {
      id: 'world-gulongshan',
      name: '古龙山通灵大峡谷',
      shortName: '古龙山',
      subtitle: '三峡三洞 · 暗河漂流',
      description: '百色靖西古龙山大峡谷，喀斯特暗河漂流与瀑布观景产业世界（Worktree 接入预留）。',
      category: 'scenic',
      themeColor: '#0284c7',
      roadCode: 'S60 合那高速',
      highwaySignTitle: '古龙山大峡谷',
      highwaySignEn: 'GULONGSHAN CANYON',
      distanceKm: 18.5,
      highlights: ['三峡三洞', '暗河漂流', '瀑布打卡'],
      defaultTransition: 'mountain-tunnel',
      isPlaceholder: true,
      colyseusRoomName: 'room_gulongshan',
      passportStampId: 'stamp_gulongshan',
      spawnPoint: { position: [0, 0.2, 40], yaw: 0, entrySpeed: 12 },
    },
  },
  {
    meta: {
      id: 'world-maoershan',
      name: '桂林猫儿山景区',
      shortName: '猫儿山',
      subtitle: '华南之巅 · 云海跑酷',
      description: '华南第一峰猫儿山，高山云海观日与轻跑酷打卡产业世界（Worktree 接入预留）。',
      category: 'scenic',
      themeColor: '#10b981',
      roadCode: 'G65 包茂高速',
      highwaySignTitle: '桂林猫儿山',
      highwaySignEn: 'MAOERSHAN PEAK',
      distanceKm: 24.0,
      highlights: ['华南之巅', '高山云海', '漓江之源'],
      defaultTransition: 'highway-tunnel',
      isPlaceholder: true,
      colyseusRoomName: 'room_maoershan',
      passportStampId: 'stamp_maoershan',
      spawnPoint: { position: [0, 0.2, 40], yaw: 0, entrySpeed: 12 },
    },
  },
  {
    meta: {
      id: 'world-nanning-hotel',
      name: '广旅南宁饭店',
      shortName: '南宁饭店',
      subtitle: '八桂厨神 · 老友粉工坊',
      description: '广西国宾级地标酒店，八桂非遗美食互动与广旅康养会客厅（Worktree 接入预留）。',
      category: 'hotel',
      themeColor: '#f97316',
      roadCode: 'G75 兰海高速',
      highwaySignTitle: '广旅南宁饭店',
      highwaySignEn: 'NANNING HOTEL',
      distanceKm: 6.2,
      highlights: ['八桂美食', '非遗老友粉', '酒店打卡'],
      defaultTransition: 'hotel-driveway',
      isPlaceholder: true,
      colyseusRoomName: 'room_nanning_hotel',
      passportStampId: 'stamp_nanning_hotel',
      spawnPoint: { position: [0, 0.2, 40], yaw: 0, entrySpeed: 10 },
    },
  },
];

export const DEFAULT_WORLD_ID = HUB_PORT_META.id;

export function getWorldEntry(worldId: string): GuanglvWorldRegistryEntry | undefined {
  return WORLD_REGISTRY.find((entry) => entry.meta.id === worldId);
}

export function getAllWorldMetas(): WorldMeta[] {
  return WORLD_REGISTRY.map((entry) => entry.meta);
}

export function getPlayableWorldMetas(): WorldMeta[] {
  return WORLD_REGISTRY.filter((entry) => Boolean(entry.load)).map((entry) => entry.meta);
}
