export type AvatarGender = 'male' | 'female';

export type OutfitPresetId =
  | 'qinglv'
  | 'mango'
  | 'coral'
  | 'indigo'
  | 'ivory'
  | 'zhuang-gold';

export type HeadAccessoryId =
  | 'none'
  | 'hat-cap'
  | 'hat-bamboo'
  | 'glasses-cool';

export type BackAccessoryId =
  | 'none'
  | 'pack-travel'
  | 'scarf-zhuang';

export interface AvatarConfig {
  gender: AvatarGender;
  outfitId: OutfitPresetId;
  primaryColor: string;
  accentColor: string;
  headAccessory: HeadAccessoryId;
  backAccessory: BackAccessoryId;
}

export interface PlayerProfile {
  userId: string;
  nickname: string;
  avatar: AvatarConfig;
  onboarded: boolean;
  createdAt: number;
  updatedAt: number;
}

export type CosmeticCategory = 'outfit' | 'head' | 'back';

export interface CosmeticItemDef {
  id: string;
  category: CosmeticCategory;
  value: OutfitPresetId | HeadAccessoryId | BackAccessoryId;
  name: string;
  description: string;
  priceCoins: number;
  freeByDefault?: boolean;
  primaryColor?: string;
  accentColor?: string;
}

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  gender: 'male',
  outfitId: 'qinglv',
  primaryColor: '#0d9488',
  accentColor: '#fbbf24',
  headAccessory: 'none',
  backAccessory: 'none',
};

export const COSMETIC_CATALOG: readonly CosmeticItemDef[] = [
  // Outfit Palettes
  {
    id: 'outfit:qinglv',
    category: 'outfit',
    value: 'qinglv',
    name: '广旅青绿',
    description: '标志性八桂青绿山水配色',
    priceCoins: 0,
    freeByDefault: true,
    primaryColor: '#0d9488',
    accentColor: '#fbbf24',
  },
  {
    id: 'outfit:mango',
    category: 'outfit',
    value: 'mango',
    name: '邕城芒黄',
    description: '南宁街头阳光芒果暖黄',
    priceCoins: 0,
    freeByDefault: true,
    primaryColor: '#eab308',
    accentColor: '#0f766e',
  },
  {
    id: 'outfit:coral',
    category: 'outfit',
    value: 'coral',
    name: '朱槿红韵',
    description: '南宁市花朱槿活力珊瑚红',
    priceCoins: 0,
    freeByDefault: true,
    primaryColor: '#e11d48',
    accentColor: '#fef08a',
  },
  {
    id: 'outfit:ivory',
    category: 'outfit',
    value: 'ivory',
    name: '骑楼浅米',
    description: '三街两巷清爽文艺浅米白',
    priceCoins: 0,
    freeByDefault: true,
    primaryColor: '#e7e2d4',
    accentColor: '#0d9488',
  },
  {
    id: 'outfit:indigo',
    category: 'outfit',
    value: 'indigo',
    name: '壮乡靛蓝',
    description: '非遗蜡染深靛蓝限定穿搭',
    priceCoins: 120,
    primaryColor: '#1d4ed8',
    accentColor: '#38bdf8',
  },
  {
    id: 'outfit:zhuang-gold',
    category: 'outfit',
    value: 'zhuang-gold',
    name: '八桂鎏金',
    description: '广旅荣誉探索者鎏金限定套装',
    priceCoins: 240,
    primaryColor: '#d97706',
    accentColor: '#115e59',
  },

  // Head Accessories (attached to GLB `head` bone)
  {
    id: 'head:none',
    category: 'head',
    value: 'none',
    name: '无头饰',
    description: '清爽原装造型',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'head:hat-cap',
    category: 'head',
    value: 'hat-cap',
    name: '广旅遮阳帽',
    description: '青绿徽章运动鸭舌帽',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'head:glasses-cool',
    category: 'head',
    value: 'glasses-cool',
    name: '绿城潮酷墨镜',
    description: '邕城晴昼出行必备墨镜',
    priceCoins: 80,
  },
  {
    id: 'head:hat-bamboo',
    category: 'head',
    value: 'hat-bamboo',
    name: '壮乡青竹笠',
    description: '桂林山水风味编织竹笠',
    priceCoins: 150,
  },

  // Back Accessories (attached to GLB `torso` bone)
  {
    id: 'back:none',
    category: 'back',
    value: 'none',
    name: '无背饰',
    description: '轻装出行',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'back:pack-travel',
    category: 'back',
    value: 'pack-travel',
    name: '广旅漫游双肩包',
    description: '装满明信片与探索护照的旅行包',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'back:scarf-zhuang',
    category: 'back',
    value: 'scarf-zhuang',
    name: '壮锦青绿披肩',
    description: '民族纹样限定文旅披肩',
    priceCoins: 180,
  },
];

export const FREE_COSMETIC_IDS: readonly string[] = COSMETIC_CATALOG.filter(
  (c) => c.freeByDefault || c.priceCoins === 0
).map((c) => c.id);

export function getCosmeticById(id: string): CosmeticItemDef | undefined {
  return COSMETIC_CATALOG.find((c) => c.id === id);
}

export function getOutfitColors(outfitId: OutfitPresetId): {
  primaryColor: string;
  accentColor: string;
} {
  const item = COSMETIC_CATALOG.find((c) => c.category === 'outfit' && c.value === outfitId);
  return {
    primaryColor: item?.primaryColor ?? DEFAULT_AVATAR_CONFIG.primaryColor,
    accentColor: item?.accentColor ?? DEFAULT_AVATAR_CONFIG.accentColor,
  };
}

const RANDOM_ADJECTIVES = ['青绿', '邕城', '八桂', '山水', '骑楼', '明媚', '逐风', '微风'];
const RANDOM_NOUNS = ['旅人', '漫游者', '追光客', '车手', '探险家', '打卡官', '行者', '老友'];

export function generateRandomNickname(): string {
  const a = RANDOM_ADJECTIVES[Math.floor(Math.random() * RANDOM_ADJECTIVES.length)];
  const b = RANDOM_NOUNS[Math.floor(Math.random() * RANDOM_NOUNS.length)];
  const num = Math.floor(10 + Math.random() * 89);
  return `${a}${b}${num}`;
}

const BLOCKED_WORDS = ['admin', 'root', 'script', 'fuck', 'shit', '操你', '傻逼', '反动'];

export function sanitizeNickname(raw: string): string {
  const cleaned = raw
    .replace(/[<>"'`&\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 12);
  if (!cleaned) return generateRandomNickname();
  const lower = cleaned.toLowerCase();
  for (const w of BLOCKED_WORDS) {
    if (lower.includes(w)) {
      return generateRandomNickname();
    }
  }
  return cleaned;
}
