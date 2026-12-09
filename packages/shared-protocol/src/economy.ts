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

export interface EconomySnapshot {
  coins: number;
  totalEarnedCoins: number;
  stamps: PassportStamp[];
  unlockedItems: string[];
  vouchers: VoucherTicket[];
  recentLedger: LedgerEntry[];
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
