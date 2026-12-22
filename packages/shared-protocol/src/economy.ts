import {
  CANYON_STAMPS,
  findPassportStampDef,
  getDynamicPassportCatalog,
  getPassportTotalCount,
  type PassportLandmarkDef,
} from './landmark';

export type { PassportLandmarkDef } from './landmark';

/**
 * Snapshot of built-in passport stamps (dynamically derived from `LANDMARK_REGISTRY`).
 * Prefer calling `getDynamicPassportCatalog()` / `getPassportTotalCount()` at runtime
 * so any newly registered world landmarks automatically appear in the Passport UI.
 */
export const PASSPORT_CATALOG: readonly PassportLandmarkDef[] = getDynamicPassportCatalog();

export const PASSPORT_TOTAL_COUNT = getPassportTotalCount();

export function getPassportLandmark(id: string): PassportLandmarkDef | undefined {
  return findPassportStampDef(id);
}

/**
 * Shared economy constants & server/client clamping rules (Single Source of Truth
 * shared by `apps/game-server/src/db.ts` and `apps/web-client/src/services/bridge-adapter.ts`).
 */
export const ECONOMY_RULES = {
  initialCoins: 100,
  minigameFirstPlayBonus: 20,
  minigameMaxRewardCoins: 200,
  fishNewSpeciesBonus: 25,
  fishMaxRewardCoins: 250,
  genericActionMaxCoins: 500,
  computeFishScore(weightKg: number, deltaCoins: number): number {
    return Math.round(weightKg * 100 + deltaCoins * 2);
  },
  clampMiniGameReward(raw: number): number {
    return Math.max(0, Math.min(200, Math.round(Number(raw) || 0)));
  },
  clampFishReward(raw: number): number {
    return Math.max(0, Math.min(250, Math.round(Number(raw) || 0)));
  },
  clampActionReward(raw: number): number {
    return Math.max(0, Math.min(500, Math.round(Number(raw) || 0)));
  },
} as const;

export type FishRarity = 'common' | 'uncommon' | 'rare' | 'legendary' | 'treasure';
export type FishAiBehavior = 'steady' | 'dart' | 'erratic' | 'heavy' | 'float-bottle';

export interface FishSpeciesDef {
  id: string;
  name: string;
  subtitle: string;
  rarity: FishRarity;
  rarityLabel: string;
  weightRangeKg: [number, number];
  lengthRangeCm: [number, number];
  rewardCoins: number;
  spawnWeight: number;
  difficulty: number;
  aiBehavior: FishAiBehavior;
  bodyColor: number;
  finColor: number;
  badgeColor: string;
  icon: string;
  description: string;
  bonusVoucherTemplateId?: string;
}

export const BAGUI_FISH_CATALOG: readonly FishSpeciesDef[] = [
  {
    id: 'yongjiang-bighead',
    name: '邕江大头鱼',
    subtitle: '邕江常见淡水佳肴',
    rarity: 'common',
    rarityLabel: '普通',
    weightRangeKg: [1.1, 3.8],
    lengthRangeCm: [32, 58],
    rewardCoins: 22,
    spawnWeight: 28,
    difficulty: 0.24,
    aiBehavior: 'steady',
    bodyColor: 0x64748b,
    finColor: 0xcbd5e1,
    badgeColor: '#64748b',
    icon: '🐟',
    description: '南宁邕江深水区常见鳙鱼，肉质鲜嫩，最适合清蒸或做鱼生。',
  },
  {
    id: 'liujiang-carp',
    name: '柳江河鲤',
    subtitle: '桂中碧水灵动河鲜',
    rarity: 'common',
    rarityLabel: '普通',
    weightRangeKg: [0.9, 3.2],
    lengthRangeCm: [28, 52],
    rewardCoins: 26,
    spawnWeight: 24,
    difficulty: 0.3,
    aiBehavior: 'steady',
    bodyColor: 0xc27a38,
    finColor: 0xf59e0b,
    badgeColor: '#b45309',
    icon: '🐠',
    description: '逆流而上的金背河鲤，尾鳍泛着琥珀光泽，拉线时略有顿挫冲劲。',
  },
  {
    id: 'guijiang-zhimajian',
    name: '桂江芝麻剑',
    subtitle: '八桂四大名鱼之一',
    rarity: 'uncommon',
    rarityLabel: '优良',
    weightRangeKg: [0.6, 2.1],
    lengthRangeCm: [26, 46],
    rewardCoins: 42,
    spawnWeight: 18,
    difficulty: 0.44,
    aiBehavior: 'dart',
    bodyColor: 0x78716c,
    finColor: 0xfbbf24,
    badgeColor: '#0f766e',
    icon: '🗡️',
    description: '体表密布芝麻状细纹、无鳞鲜香，上钩后会连续短促急冲！',
  },
  {
    id: 'beihai-pompano',
    name: '北海金鲳',
    subtitle: '北部湾银金洄游名鱼',
    rarity: 'uncommon',
    rarityLabel: '优良',
    weightRangeKg: [0.8, 2.6],
    lengthRangeCm: [25, 44],
    rewardCoins: 48,
    spawnWeight: 14,
    difficulty: 0.48,
    aiBehavior: 'dart',
    bodyColor: 0xf59e0b,
    finColor: 0xfef08a,
    badgeColor: '#d97706',
    icon: '✨',
    description: '金黄闪耀的北部湾名产，随潮汐游入江口，挣扎节奏明快干脆。',
  },
  {
    id: 'lijiang-swordbone',
    name: '漓江剑骨鱼',
    subtitle: '喀斯特清泉珍稀河鲜',
    rarity: 'rare',
    rarityLabel: '珍稀',
    weightRangeKg: [1.4, 4.5],
    lengthRangeCm: [38, 66],
    rewardCoins: 75,
    spawnWeight: 8,
    difficulty: 0.62,
    aiBehavior: 'erratic',
    bodyColor: 0x0ea5e9,
    finColor: 0x99f6e4,
    badgeColor: '#0284c7',
    icon: '💎',
    description: '栖息于清澈喀斯特江段的珍稀鱼种，擅长突然上下折返，极具挑战。',
  },
  {
    id: 'qinglv-koi',
    name: '邕江青绿锦鲤',
    subtitle: '广旅山水祥瑞传说',
    rarity: 'legendary',
    rarityLabel: '传说',
    weightRangeKg: [2.8, 7.6],
    lengthRangeCm: [52, 88],
    rewardCoins: 130,
    spawnWeight: 3.5,
    difficulty: 0.72,
    aiBehavior: 'heavy',
    bodyColor: 0x0d9488,
    finColor: 0xfbbf24,
    badgeColor: '#7c3aed',
    icon: '🐉',
    description: '通体青绿鎏金的传说级锦鲤，仅在邕江波光最盛时现身，力道沉雄！',
  },
  {
    id: 'treasure-laoyou-recipe',
    name: '南宁老友粉秘方漂流瓶',
    subtitle: '稀有文旅彩蛋 · 骑楼老字号',
    rarity: 'treasure',
    rarityLabel: '文旅彩蛋',
    weightRangeKg: [0.45, 0.75],
    lengthRangeCm: [22, 26],
    rewardCoins: 110,
    spawnWeight: 2.8,
    difficulty: 0.36,
    aiBehavior: 'float-bottle',
    bodyColor: 0xdc2626,
    finColor: 0xfef08a,
    badgeColor: '#e11d48',
    icon: '🍜',
    description: '藏着南宁饭店小嘟来酸笋豆豉黄金配比的琉璃漂流瓶！',
    bonusVoucherTemplateId: 'voucher-nanning-laoyou',
  },
  {
    id: 'treasure-baishawan-bottle',
    name: '白沙湾盲盒礼遇券瓶',
    subtitle: '传说文旅彩蛋 · 赠核销券',
    rarity: 'treasure',
    rarityLabel: '文旅彩蛋',
    weightRangeKg: [0.5, 0.8],
    lengthRangeCm: [24, 28],
    rewardCoins: 140,
    spawnWeight: 1.7,
    difficulty: 0.42,
    aiBehavior: 'float-bottle',
    bodyColor: 0x14b8a6,
    finColor: 0xfde047,
    badgeColor: '#059669',
    icon: '🎟️',
    description: '来自防城港白沙湾的海洋飘流礼瓶，首次钓起直接获赠可扫码核销的广旅模拟礼遇券！',
    bonusVoucherTemplateId: 'voucher-yongjiang-fish',
  },
];

export function getFishSpeciesById(id: string): FishSpeciesDef | undefined {
  return BAGUI_FISH_CATALOG.find((s) => s.id === id);
}

export function rollBaguiFishSpecies(luckBoost = 0): {
  species: FishSpeciesDef;
  weightKg: number;
  lengthCm: number;
} {
  const weighted = BAGUI_FISH_CATALOG.map((sp) => {
    const rarityMul =
      sp.rarity === 'rare' || sp.rarity === 'legendary' || sp.rarity === 'treasure'
        ? 1 + luckBoost * 0.65
        : 1;
    return { sp, w: sp.spawnWeight * rarityMul };
  });
  const total = weighted.reduce((sum, item) => sum + item.w, 0);
  let r = Math.random() * total;
  let picked = BAGUI_FISH_CATALOG[0];
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) {
      picked = item.sp;
      break;
    }
  }
  const t = Math.pow(Math.random(), 0.85);
  const weightKg = Number(
    (picked.weightRangeKg[0] + (picked.weightRangeKg[1] - picked.weightRangeKg[0]) * t).toFixed(2)
  );
  const lengthCm = Number(
    (picked.lengthRangeCm[0] + (picked.lengthRangeCm[1] - picked.lengthRangeCm[0]) * t).toFixed(1)
  );
  return { species: picked, weightKg, lengthCm };
}

export interface PassportStamp {
  stampId: string;
  worldId: string;
  worldName: string;
  label: string;
  collectedAt: number;
  details?: PassportStampDetails;
}

export interface PassportStampDetails {
  location?: string;
  timeOfDay?: string;
  weather?: string;
  workId?: string;
  memory?: string;
}

export interface VoucherCatalogItem {
  templateId: string;
  title: string;
  subtitle: string;
  discountLabel: string;
  costCoins: number;
  worldId: string;
  venueName: string;
  validDays: number;
}

export const VOUCHER_CATALOG: readonly VoucherCatalogItem[] = [
  {
    templateId: 'voucher-nanning-laoyou',
    title: '南宁饭店 · 小嘟来老友粉礼遇券',
    subtitle: '凭核销码到店享老字号招牌老友粉立减',
    discountLabel: '立减 ¥15',
    costCoins: 120,
    worldId: 'world-hub-port',
    venueName: '广旅·南宁饭店小嘟来门店',
    validDays: 30,
  },
  {
    templateId: 'voucher-gulongshan-ticket',
    title: '靖西双峡 · 模拟体验券',
    subtitle: '一键游广西演示专用，不抵扣真实门票',
    discountLabel: '模拟门票 8 折',
    costCoins: 180,
    worldId: 'world-gulongshan',
    venueName: '百色靖西·古龙山通灵大峡谷景区',
    validDays: 60,
  },
  {
    templateId: 'voucher-maoershan-cloud',
    title: '桂林猫儿山 · 华南之巅观光车抵扣券',
    subtitle: '含漓江源头观景台打卡纪念礼',
    discountLabel: '抵扣 ¥30',
    costCoins: 220,
    worldId: 'world-maoershan',
    venueName: '桂林兴安·猫儿山生态旅游区',
    validDays: 60,
  },
  {
    templateId: 'voucher-baishawan-tea',
    title: '广旅·白沙湾康养海景下午茶券',
    subtitle: '防城港国际康养度假区滨海双人礼遇',
    discountLabel: '5 折特惠',
    costCoins: 280,
    worldId: 'world-hub-port',
    venueName: '防城港·广旅白沙湾度假区',
    validDays: 90,
  },
  {
    templateId: 'voucher-yongjiang-fish',
    title: '邕江游船 · 渔韵夜游体验券',
    subtitle: '邕江木码头垂钓客专享游船票立减礼遇',
    discountLabel: '立减 ¥20',
    costCoins: 90,
    worldId: 'world-hub-port',
    venueName: '南宁民生码头 · 邕江夜游服务中心',
    validDays: 45,
  },
  {
    templateId: 'voucher-qilou-suanye',
    title: '三街两巷 · 广西非遗酸嘢品鉴券',
    subtitle: '骑楼酸嘢水果摊限定满减体验券',
    discountLabel: '满 25 减 10',
    costCoins: 70,
    worldId: 'world-hub-port',
    venueName: '南宁三街两巷 · 八桂鲜果酸嘢馆',
    validDays: 30,
  },
];

export function getVoucherTemplate(templateId: string): VoucherCatalogItem | undefined {
  return VOUCHER_CATALOG.find((v) => v.templateId === templateId);
}

export interface VoucherTicket {
  voucherId: string;
  templateId: string;
  code: string;
  title: string;
  discountLabel: string;
  venueName: string;
  worldId: string;
  redeemUrl: string;
  issuedAt: number;
  expiresAt: number;
  redeemed: boolean;
  redeemedAt?: number | null;
}

export interface LedgerEntry {
  id: string;
  userId: string;
  actionKey: string;
  deltaCoins: number;
  balanceAfter: number;
  reason: string;
  worldId: string;
  createdAt: number;
}

export interface MiniGameHighScore {
  gameId: string;
  bestScore: number;
  playCount: number;
  totalCoinsEarned: number;
  lastPlayedAt: number;
}

export interface FishingDexEntry {
  speciesId: string;
  speciesName: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary' | 'treasure';
  catchCount: number;
  maxWeightKg: number;
  maxLengthCm: number;
  firstCaughtAt: number;
  lastCaughtAt: number;
}

export interface MiniGameRecordRequest {
  gameId: string;
  gameTitle: string;
  score: number;
  worldId: string;
  /** Suggested reward coins from widget (clamped server-side). */
  rewardCoins: number;
  /** Optional milestone achievement IDs earned in this run. */
  achievementIds?: string[];
}

export interface MiniGameRecordResponse {
  ok: boolean;
  deltaCoins: number;
  isNewBest: boolean;
  bestScore: number;
  economy: EconomySnapshot;
  message: string;
}

export interface FishCatchRequest {
  speciesId: string;
  speciesName: string;
  rarity: 'common' | 'uncommon' | 'rare' | 'legendary' | 'treasure';
  weightKg: number;
  lengthCm: number;
  rewardCoins: number;
  worldId: string;
  pierId?: string;
  /** Optional bonus voucher template issued on legendary cultural-tourism treasure bottle catch. */
  bonusVoucherTemplateId?: string;
}

export interface FishCatchResponse {
  ok: boolean;
  deltaCoins: number;
  isNewSpecies: boolean;
  isNewRecord: boolean;
  dexEntry: FishingDexEntry;
  bonusVoucher?: VoucherTicket;
  economy: EconomySnapshot;
  message: string;
}

export interface EconomySnapshot {
  coins: number;
  totalEarnedCoins: number;
  stamps: PassportStamp[];
  unlockedItems: string[];
  vouchers: VoucherTicket[];
  recentLedger: LedgerEntry[];
  miniGameScores?: Record<string, MiniGameHighScore>;
  fishingDex?: Record<string, FishingDexEntry>;
  miniGameAchievements?: string[];
}

export interface RewardActionRequest {
  actionKey: string;
  worldId: string;
  reason: string;
  deltaCoins: number;
  stampId?: string;
  details?: PassportStampDetails;
}

// 客户端和服务端共用按章固定的入账键，重试或切换游玩模式都只发一次。
export function rewardKey(req: RewardActionRequest): string {
  const stamp = Object.values(CANYON_STAMPS).find(s => s.id === req.stampId);
  return stamp ? 'first:' + stamp.id : req.actionKey.trim().slice(0, 120);
}

export interface RewardActionResponse {
  granted: boolean;
  alreadyClaimed: boolean;
  deltaCoins: number;
  economy: EconomySnapshot;
  stamp?: PassportStamp;
  message: string;
}

export interface PurchaseCosmeticResponse {
  ok: boolean;
  alreadyOwned?: boolean;
  error?: string;
  economy: EconomySnapshot;
}

export interface RedeemVoucherResponse {
  ok: boolean;
  error?: string;
  voucher?: VoucherTicket;
  economy: EconomySnapshot;
}
