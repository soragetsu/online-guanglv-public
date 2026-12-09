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
  /** Tension minigame parameters (inspired by MIT littensy/fishing-minigame) */
  difficulty: number; // 0.2 .. 0.92
  aiBehavior: FishAiBehavior;
  /** Primary & accent hex colors for 3D leaping fish mesh & dex badge */
  bodyColor: number;
  finColor: number;
  badgeColor: string;
  icon: string;
  description: string;
  /** Optional voucher template automatically gifted on first catch */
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
    lengthCmOverride: undefined,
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
  } as FishSpeciesDef,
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

export function getFishSpeciesById(id: string): FishSpeciesDef | undefined {
  return BAGUI_FISH_CATALOG.find((s) => s.id === id);
}
