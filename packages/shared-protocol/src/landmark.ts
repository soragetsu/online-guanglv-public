import type { Vec3Tuple, WorldInteractableConfig, WorldInteractableKind } from './world';

export type LandmarkCategory =
  | 'hq'
  | 'culture'
  | 'nature'
  | 'food'
  | 'camping'
  | 'activity'
  | 'hotel'
  | 'scenic';

export interface LandmarkTeleportSpot {
  position: Vec3Tuple;
  yaw: number;
}

export interface LandmarkStampSpec {
  /** Passport stamp ID stored in SQLite / localStorage (defaults to landmark.id). */
  id: string;
  /** Short title shown on the passport stamp badge. */
  label: string;
  /** World display name shown beneath the badge. */
  worldName: string;
  /** First-visit coin reward granted when stamping. */
  rewardCoins: number;
}

/**
 * Unified declarative Landmark Definition (Single Source of Truth):
 * Drives 3D `[F]` interactables, dynamic Passport Stamps, safe cross-world teleports,
 * and mini-game/activity bindings without duplicating coordinates or hardcoding stamp totals.
 */
export interface LandmarkDefinition {
  id: string;
  worldId: string;
  worldName: string;
  name: string;
  sublabel?: string;
  description?: string;
  category: LandmarkCategory;
  interactableKind: WorldInteractableKind;
  position: Vec3Tuple;
  radiusM: number;
  /** Safe on-foot arrival spot guaranteed inside `radiusM` (prevents out-of-range teleport bugs). */
  teleportSpot?: LandmarkTeleportSpot;
  rewardCoins?: number;
  /** Optional passport stamp unlocked on first interaction; automatically registers in Passport Catalog. */
  stamp?: LandmarkStampSpec;
  /** Optional mini-game / 3D activity slot bound to this landmark. */
  miniGameSlot?: string;
  payload?: Record<string, unknown>;
  /** True for preview/placeholder worlds whose stamps appear in the passport before the world mounts. */
  worldPlaceholder?: boolean;
}

export interface PassportLandmarkDef {
  id: string;
  worldId: string;
  worldName: string;
  label: string;
  rewardCoins: number;
  landmarkId?: string;
}

/**
 * Built-in Guanglv landmarks across Hub Port + reserved Peer Worlds.
 * Any future world can call `registerWorldLandmarks(...)` at module load or mount time
 * to automatically extend Interactables, Teleports, and the Exploration Passport!
 */
export const DEFAULT_LANDMARKS: readonly LandmarkDefinition[] = [
  // --- Hub Port: 3 Core Heritage Exhibition Pillars ---
  {
    id: 'hq-exhibition-pillar',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '广旅品牌数字展厅',
    sublabel: '按 [F] 打卡总部地标并参观展厅',
    category: 'hq',
    interactableKind: 'exhibition-pillar',
    position: [0, 0.2, -32],
    radiusM: 6.2,
    teleportSpot: { position: [0, 0.25, -28.2], yaw: 0 },
    rewardCoins: 100,
    stamp: {
      id: 'hq-exhibition-pillar',
      worldName: '广旅总部活力城',
      label: '总部展厅',
      rewardCoins: 100,
    },
  },
  {
    id: 'nanning-hotel-pillar',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '打卡 · 中华老字号南宁饭店',
    sublabel: '南宁饭店骑楼打卡点',
    category: 'hotel',
    interactableKind: 'landmark',
    position: [146.2, 0.22, 40],
    radiusM: 5.5,
    teleportSpot: { position: [149.2, 0.25, 40], yaw: Math.PI * 0.5 },
    rewardCoins: 100,
    stamp: {
      id: 'nanning-hotel-pillar',
      worldName: '广旅总部活力城',
      label: '南宁饭店',
      rewardCoins: 100,
    },
  },
  {
    id: 'yongjiang-bridge-pillar',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '打卡 · 邕江观景桥滨水风光',
    sublabel: '邕江观景桥打卡点',
    category: 'nature',
    interactableKind: 'landmark',
    position: [-142.5, 0.16, 44],
    radiusM: 5.5,
    teleportSpot: { position: [-139.2, 0.25, 44], yaw: Math.PI * 0.5 },
    rewardCoins: 100,
    stamp: {
      id: 'yongjiang-bridge-pillar',
      worldName: '广旅总部活力城',
      label: '邕江观景',
      rewardCoins: 100,
    },
  },

  // --- Hub Port: M2 Enriched Cultural & Wellness Landmarks (auto-registered in Passport!) ---
  {
    id: 'qilou-stall-liubao-tea',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '打卡 · 八桂非遗六堡茗茶品鉴',
    sublabel: '骑楼六堡茶摊位 · 领广旅币',
    category: 'culture',
    interactableKind: 'landmark',
    position: [141.6, 0.22, -32],
    radiusM: 4.8,
    teleportSpot: { position: [145.0, 0.25, -32], yaw: Math.PI * 0.5 },
    rewardCoins: 60,
    stamp: {
      id: 'qilou-stall-liubao-tea',
      worldName: '广旅总部活力城',
      label: '六堡茶坊',
      rewardCoins: 60,
    },
  },
  {
    id: 'westbank-camping-hub',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '打卡 · 广旅康养露营公园天幕营地',
    sublabel: '邕江西岸露营公园打卡点',
    category: 'camping',
    interactableKind: 'landmark',
    position: [-271, 0.16, 11],
    radiusM: 5.8,
    teleportSpot: { position: [-271, 0.25, 15.2], yaw: 0 },
    rewardCoins: 100,
    stamp: {
      id: 'westbank-camping-hub',
      worldName: '广旅总部活力城',
      label: '西岸露营',
      rewardCoins: 100,
    },
  },
  {
    id: 'hq-west-cultural-park',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '打卡 · 八桂微缩文旅园迷你风雨桥',
    sublabel: '总部西侧文旅园打卡点',
    category: 'culture',
    interactableKind: 'landmark',
    position: [-105, 0.36, -80],
    radiusM: 5.5,
    teleportSpot: { position: [-105, 0.36, -76.2], yaw: 0 },
    rewardCoins: 80,
    stamp: {
      id: 'hq-west-cultural-park',
      worldName: '广旅总部活力城',
      label: '八桂微缩园',
      rewardCoins: 80,
    },
  },

  // --- Hub Port: 5 Activity / Mini-Game Landmarks ---
  {
    id: 'yongjiang-pier-north',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '邕江北木码头 · 3D 实景垂钓',
    sublabel: '按 [F] 甩竿垂钓邕江鱼群 · 集八桂图鉴',
    category: 'activity',
    interactableKind: 'activity',
    position: [-156.8, 0.14, 34],
    radiusM: 5.4,
    teleportSpot: { position: [-153.2, 0.25, 34], yaw: Math.PI * 0.5 },
    miniGameSlot: 'yongjiang-fishing',
    payload: {
      miniGameSlot: 'yongjiang-fishing',
      pierId: 'north',
      waterY: -0.58,
      castDirX: -1,
      castYaw: Math.PI * 0.5,
      standPos: [-156.2, 0.14, 34],
    },
  },
  {
    id: 'yongjiang-pier-south',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '邕江南木码头 · 3D 实景垂钓',
    sublabel: '按 [F] 甩竿垂钓邕江落日鱼群',
    category: 'activity',
    interactableKind: 'activity',
    position: [-156.8, 0.14, 102],
    radiusM: 5.4,
    teleportSpot: { position: [-153.2, 0.25, 102], yaw: Math.PI * 0.5 },
    miniGameSlot: 'yongjiang-fishing',
    payload: {
      miniGameSlot: 'yongjiang-fishing',
      pierId: 'south',
      waterY: -0.58,
      castDirX: -1,
      castYaw: Math.PI * 0.5,
      standPos: [-156.2, 0.14, 102],
    },
  },
  {
    id: 'qilou-stall-suanye',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '三街两巷 · 广西酸嘢水果摊',
    sublabel: '按 [F] 玩《合成广西大水果》赢广旅币',
    category: 'food',
    interactableKind: 'activity',
    position: [170.4, 0.22, 0],
    radiusM: 4.8,
    // Distance = 3.9m < radiusM (4.8m): instant [F] prompt upon arrival!
    teleportSpot: { position: [166.5, 0.25, 0], yaw: -Math.PI * 0.5 },
    miniGameSlot: 'fruit-merge',
    payload: { miniGameSlot: 'fruit-merge' },
  },
  {
    id: 'qilou-stall-laoyoufen',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '骑楼街 · 老友粉风物摊',
    sublabel: '按 [F] 玩《八桂风物叠层三消》赢广旅币',
    category: 'food',
    interactableKind: 'activity',
    position: [141.6, 0.22, 8],
    radiusM: 4.8,
    teleportSpot: { position: [145.2, 0.25, 8], yaw: Math.PI * 0.5 },
    miniGameSlot: 'bagui-match3',
    payload: { miniGameSlot: 'bagui-match3' },
  },
  {
    id: 'plaza-creative-kiosk',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    name: '总部广场 · 广旅文创咖啡车',
    sublabel: '按 [F] 玩《侗族鼓楼 / 广旅大厦叠叠乐》',
    category: 'activity',
    interactableKind: 'activity',
    position: [39.2, 0.2, 18],
    radiusM: 5.2,
    teleportSpot: { position: [35.2, 0.25, 18], yaw: -Math.PI * 0.5 },
    miniGameSlot: 'drum-tower-stack',
    payload: { miniGameSlot: 'drum-tower-stack' },
  },

  // --- Reserved Peer Worlds Passport Stamps ---
  {
    id: 'stamp_gulongshan',
    worldId: 'world-gulongshan',
    worldName: '古龙山通灵大峡谷',
    name: '古龙山大峡谷暗河观景台',
    category: 'scenic',
    interactableKind: 'landmark',
    position: [0, 0.2, 0],
    radiusM: 6,
    rewardCoins: 150,
    worldPlaceholder: true,
    stamp: {
      id: 'stamp_gulongshan',
      worldName: '古龙山通灵大峡谷',
      label: '古龙山峡谷',
      rewardCoins: 150,
    },
  },
  {
    id: 'stamp_maoershan',
    worldId: 'world-maoershan',
    worldName: '桂林猫儿山景区',
    name: '猫儿山华南之巅云海碑',
    category: 'scenic',
    interactableKind: 'landmark',
    position: [0, 0.2, 0],
    radiusM: 6,
    rewardCoins: 150,
    worldPlaceholder: true,
    stamp: {
      id: 'stamp_maoershan',
      worldName: '桂林猫儿山景区',
      label: '猫儿山之巅',
      rewardCoins: 150,
    },
  },
  {
    id: 'stamp_nanning_hotel',
    worldId: 'world-nanning-hotel',
    worldName: '广旅南宁饭店',
    name: '八桂厨神非遗美食工坊',
    category: 'hotel',
    interactableKind: 'landmark',
    position: [0, 0.2, 0],
    radiusM: 6,
    rewardCoins: 150,
    worldPlaceholder: true,
    stamp: {
      id: 'stamp_nanning_hotel',
      worldName: '广旅南宁饭店',
      label: '八桂厨神馆',
      rewardCoins: 150,
    },
  },
];

const landmarkRegistry = new Map<string, LandmarkDefinition>();
for (const lm of DEFAULT_LANDMARKS) {
  landmarkRegistry.set(lm.id, lm);
}

export function registerLandmark(def: LandmarkDefinition): void {
  landmarkRegistry.set(def.id, def);
}

export function registerWorldLandmarks(defs: readonly LandmarkDefinition[]): void {
  for (const def of defs) {
    landmarkRegistry.set(def.id, def);
  }
}

export function getLandmarkById(id: string): LandmarkDefinition | undefined {
  return landmarkRegistry.get(id);
}

export function getLandmarksByWorld(worldId: string): LandmarkDefinition[] {
  return Array.from(landmarkRegistry.values()).filter(
    (lm) => lm.worldId === worldId && !lm.worldPlaceholder
  );
}

export function getAllLandmarks(): LandmarkDefinition[] {
  return Array.from(landmarkRegistry.values());
}

export function landmarkToInteractable(def: LandmarkDefinition): WorldInteractableConfig {
  const payload: Record<string, unknown> = {
    ...(def.payload ?? {}),
    landmarkId: def.id,
  };
  if (def.miniGameSlot && !payload.miniGameSlot) {
    payload.miniGameSlot = def.miniGameSlot;
  }
  return {
    id: def.id,
    kind: def.interactableKind,
    label: def.name,
    sublabel: def.sublabel,
    position: def.position,
    radiusM: def.radiusM,
    rewardKey: def.rewardCoins && def.rewardCoins > 0 ? `interactable:${def.id}` : undefined,
    rewardCoins: def.rewardCoins,
    stampId: def.stamp?.id,
    payload,
  };
}

/**
 * Dynamically aggregates every registered landmark with a `stamp` into the Exploration Passport Catalog.
 * Adding new landmarks or new worlds automatically keeps numerator/denominator in sync!
 */
export const CANYON_STAMPS = {
  passage: { id: 'stamp_gulong_passage', worldId: 'world-gulongshan', worldName: '古龙山大峡谷', label: '古龙山 · 穿山', rewardCoins: 120 },
  view: { id: 'stamp_tongling_view', worldId: 'world-gulongshan', worldName: '通灵大峡谷', label: '通灵 · 观瀑', rewardCoins: 120 },
} as const;

/** 白沙湾玩法印章由活动完成时授予，不在地图上增加重复交互点。 */
export const BAISHAWAN_ACTIVITY_STAMPS = {
  visit: { id: 'stamp_baishawan_visit', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 入湾', rewardCoins: 20 },
  photography: { id: 'stamp_baishawan_photography', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 主滩摄影', rewardCoins: 25 },
  floating: { id: 'stamp_baishawan_floating', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 盐海漂浮', rewardCoins: 30 },
  saltArt: { id: 'stamp_baishawan_salt_art', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 盐画作品', rewardCoins: 35 },
  waterHouse: { id: 'stamp_baishawan_water_house', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 水屋入住', rewardCoins: 35 },
  flyboard: { id: 'stamp_baishawan_flyboard', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 水上飞人', rewardCoins: 35 },
  kayak: { id: 'stamp_baishawan_kayak', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 皮划艇', rewardCoins: 35 },
  tide: { id: 'stamp_baishawan_tide', worldId: 'world-baishawan', worldName: '广旅·白沙湾', label: '白沙湾 · 赶海调查', rewardCoins: 30 },
} as const;

export function getDynamicPassportCatalog(): PassportLandmarkDef[] {
  const seen = new Set<string>();
  const result: PassportLandmarkDef[] = [];
  for (const lm of landmarkRegistry.values()) {
    if (!lm.stamp || seen.has(lm.stamp.id)) continue;
    seen.add(lm.stamp.id);
    result.push({
      id: lm.stamp.id,
      worldId: lm.worldId,
      worldName: lm.stamp.worldName,
      label: lm.stamp.label,
      rewardCoins: lm.stamp.rewardCoins,
      landmarkId: lm.id,
    });
  }
  // 完成游线时授章，不在地图上虚构可直接打卡的地标。
  for (const stamp of Object.values(CANYON_STAMPS)) {
    if (!seen.has(stamp.id)) result.push(stamp);
  }
  for (const stamp of Object.values(BAISHAWAN_ACTIVITY_STAMPS)) {
    if (!seen.has(stamp.id)) result.push(stamp);
  }
  return result;
}

export function getPassportTotalCount(): number {
  return getDynamicPassportCatalog().length;
}

export function findPassportStampDef(id: string): PassportLandmarkDef | undefined {
  return getDynamicPassportCatalog().find((item) => item.id === id);
}
