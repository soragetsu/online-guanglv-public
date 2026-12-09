export interface PassportLandmarkDef {
  id: string;
  worldId: string;
  worldName: string;
  label: string;
  rewardCoins: number;
}

export const PASSPORT_CATALOG: readonly PassportLandmarkDef[] = [
  {
    id: 'hq-exhibition-pillar',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    label: '总部展厅',
    rewardCoins: 100,
  },
  {
    id: 'nanning-hotel-pillar',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    label: '南宁饭店',
    rewardCoins: 100,
  },
  {
    id: 'yongjiang-bridge-pillar',
    worldId: 'world-hub-port',
    worldName: '广旅总部活力城',
    label: '邕江观景',
    rewardCoins: 100,
  },
  {
    id: 'stamp_gulongshan',
    worldId: 'world-gulongshan',
    worldName: '古龙山通灵大峡谷',
    label: '古龙山峡谷',
    rewardCoins: 150,
  },
  {
    id: 'stamp_maoershan',
    worldId: 'world-maoershan',
    worldName: '桂林猫儿山景区',
    label: '猫儿山之巅',
    rewardCoins: 150,
  },
  {
    id: 'stamp_nanning_hotel',
    worldId: 'world-nanning-hotel',
    worldName: '广旅南宁饭店',
    label: '八桂厨神馆',
    rewardCoins: 150,
  },
];

export const PASSPORT_TOTAL_COUNT = PASSPORT_CATALOG.length;

export function getPassportLandmark(id: string): PassportLandmarkDef | undefined {
  return PASSPORT_CATALOG.find((item) => item.id === id);
}

export interface PassportStamp {
  stampId: string;
  worldId: string;
  worldName: string;
  label: string;
  collectedAt: number;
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
    title: '古龙山通灵大峡谷 · 门票 8 折券',
    subtitle: '四峡三洞一水相连 · 一键游广西模拟联名券',
    discountLabel: '门票 8 折',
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
