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
  | 'glasses-cool'
  | 'hat-angler';

export type BackAccessoryId =
  | 'none'
  | 'pack-travel'
  | 'scarf-zhuang'
  | 'basket-fish'
  | 'pendant-xiuqiu';

export type HairStyleId = 'casual' | 'urban' | 'explorer' | 'resort' | 'trendy';

export type TopStyleId = 'casual' | 'sport' | 'explorer' | 'resort' | 'formal';

export type BottomStyleId = 'casual' | 'resort' | 'explorer' | 'formal';

export type ShoesStyleId = 'casual' | 'explorer' | 'resort' | 'formal';

export type AdDecalId =
  | 'none'
  | 'guanglv-group'
  | 'baishawan'
  | 'chengyang-bazhai'
  | 'gulongshan-tongling'
  | 'maoershan'
  | 'danlushan';

export type VehiclePaintId =
  | 'default'
  | 'qinglv-jade'
  | 'zhuang-gold'
  | 'zhujin-sunset'
  | 'baishawan-azure';

export type UnlockableFilterId =
  | 'ink-qinglv'
  | 'yongjiang-sunset-film'
  | 'guilin-mist';

export type PhotoFilterId =
  | 'none'
  | 'qinglv-film'
  | 'warm-vintage'
  | 'fresh-bright'
  | UnlockableFilterId;

export interface PhotoFilterDef {
  id: PhotoFilterId;
  label: string;
  cssFilter: string;
  unlockItemId?: string;
}

/**
 * Single Source of Truth for all postcard/camera photo filters (free + unlockable).
 * Consumed by `ui-hud/store.ts`, `postcard-composer.ts`, and `PostcardOverlay.tsx`.
 */
export const PHOTO_FILTER_CATALOG: readonly PhotoFilterDef[] = [
  { id: 'none', label: '原片', cssFilter: 'none' },
  {
    id: 'qinglv-film',
    label: '青绿胶片',
    cssFilter: 'contrast(1.06) saturate(1.18) hue-rotate(-5deg)',
  },
  {
    id: 'warm-vintage',
    label: '骑楼暖调',
    cssFilter: 'sepia(0.18) saturate(1.12) brightness(1.03) contrast(1.04)',
  },
  {
    id: 'fresh-bright',
    label: '明媚邕城',
    cssFilter: 'brightness(1.07) contrast(1.04) saturate(1.2)',
  },
  {
    id: 'ink-qinglv',
    label: '水墨青绿画卷',
    cssFilter: 'contrast(1.18) saturate(0.82) hue-rotate(-14deg) brightness(1.02)',
    unlockItemId: 'photo-filter:ink-qinglv',
  },
  {
    id: 'yongjiang-sunset-film',
    label: '邕江晚霞映画',
    cssFilter: 'sepia(0.28) saturate(1.42) contrast(1.08) hue-rotate(-8deg)',
    unlockItemId: 'photo-filter:yongjiang-sunset-film',
  },
  {
    id: 'guilin-mist',
    label: '桂林烟雨胶片',
    cssFilter: 'brightness(1.08) contrast(0.92) saturate(0.76) hue-rotate(8deg)',
    unlockItemId: 'photo-filter:guilin-mist',
  },
];

export function getPhotoFilterById(id: PhotoFilterId | string): PhotoFilterDef {
  return PHOTO_FILTER_CATALOG.find((f) => f.id === id) ?? PHOTO_FILTER_CATALOG[0];
}

export function getPhotoFilterCss(id: PhotoFilterId | string): string {
  return getPhotoFilterById(id).cssFilter;
}

export interface AvatarConfig {
  gender: AvatarGender;
  outfitId: OutfitPresetId;
  primaryColor: string;
  accentColor: string;
  headAccessory: HeadAccessoryId;
  backAccessory: BackAccessoryId;
  vehiclePaint?: VehiclePaintId;
  /** v0.7 modular humanoid slots (optional for 100% backward compatibility with legacy saves). */
  hairId?: HairStyleId;
  topId?: TopStyleId;
  bottomId?: BottomStyleId;
  shoesId?: ShoesStyleId;
  /** Brand / scenic-spot decal printed onto the chest & back logo slots. */
  adDecalId?: AdDecalId;
}

export interface PlayerProfile {
  userId: string;
  nickname: string;
  avatar: AvatarConfig;
  onboarded: boolean;
  createdAt: number;
  updatedAt: number;
}

export type CosmeticCategory =
  | 'outfit'
  | 'hair'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'ad-decal'
  | 'head'
  | 'back'
  | 'vehicle-paint'
  | 'photo-filter';

export interface CosmeticItemDef {
  id: string;
  category: CosmeticCategory;
  value:
    | OutfitPresetId
    | HairStyleId
    | TopStyleId
    | BottomStyleId
    | ShoesStyleId
    | AdDecalId
    | HeadAccessoryId
    | BackAccessoryId
    | VehiclePaintId
    | UnlockableFilterId;
  name: string;
  description: string;
  /** Optional female-specific display label when male/female modular meshes have distinct styles. */
  femaleName?: string;
  /** Optional female-specific description matching the actual 3D garment silhouette. */
  femaleDescription?: string;
  priceCoins: number;
  freeByDefault?: boolean;
  primaryColor?: string;
  accentColor?: string;
  /** Optional brand logo URL (under public/assets/logos/) for ad-decal items. */
  logoUrl?: string;
  /** Optional short tagline printed beneath brand logo on chest/back shirt slot. */
  adTagline?: string;
  /** Optional metallic finish factor (0..1) for vehicle paints. */
  metalness?: number;
  /** Optional roughness factor (0..1) for vehicle paints. */
  roughness?: number;
}

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  gender: 'male',
  outfitId: 'qinglv',
  primaryColor: '#0d9488',
  accentColor: '#fbbf24',
  headAccessory: 'none',
  backAccessory: 'none',
  vehiclePaint: 'default',
  hairId: 'casual',
  topId: 'casual',
  bottomId: 'casual',
  shoesId: 'casual',
  adDecalId: 'none',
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
  {
    id: 'head:hat-angler',
    category: 'head',
    value: 'hat-angler',
    name: '邕江渔夫草帽',
    description: '邕江木码头垂钓达人宽檐草帽（配青绿丝带）',
    priceCoins: 60,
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
  {
    id: 'back:basket-fish',
    category: 'back',
    value: 'basket-fish',
    name: '八桂竹编鱼篓',
    description: '手工竹编背篓，邕江钓客专属挂件',
    priceCoins: 90,
  },
  {
    id: 'back:pendant-xiuqiu',
    category: 'back',
    value: 'pendant-xiuqiu',
    name: '壮锦绣球背饰',
    description: '广西非遗靖西绣球吉祥挂饰',
    priceCoins: 110,
  },

  // Limited Vehicle Paints (applied live to drivable vehicles in the 3D world)
  {
    id: 'vehicle-paint:default',
    category: 'vehicle-paint',
    value: 'default',
    name: '原厂经典漆',
    description: '保留每款车型的南宁街头原厂配色',
    priceCoins: 0,
    freeByDefault: true,
    primaryColor: '#64748b',
    accentColor: '#cbd5e1',
  },
  {
    id: 'vehicle-paint:qinglv-jade',
    category: 'vehicle-paint',
    value: 'qinglv-jade',
    name: '青绿山水金属漆',
    description: '广旅限定翡翠青绿高光车漆，阳光下流光溢彩',
    priceCoins: 80,
    primaryColor: '#0d9488',
    accentColor: '#5eead4',
    metalness: 0.62,
    roughness: 0.22,
  },
  {
    id: 'vehicle-paint:zhuang-gold',
    category: 'vehicle-paint',
    value: 'zhuang-gold',
    name: '壮乡鎏金竞速漆',
    description: '八桂荣耀香槟鎏金车漆，小游戏高分车手首选',
    priceCoins: 120,
    primaryColor: '#d97706',
    accentColor: '#fde047',
    metalness: 0.75,
    roughness: 0.18,
  },
  {
    id: 'vehicle-paint:zhujin-sunset',
    category: 'vehicle-paint',
    value: 'zhujin-sunset',
    name: '朱槿落日珠光漆',
    description: '南宁市花朱槿红融合邕江晚霞的珠光渐变漆',
    priceCoins: 140,
    primaryColor: '#e11d48',
    accentColor: '#fb923c',
    metalness: 0.58,
    roughness: 0.2,
  },
  {
    id: 'vehicle-paint:baishawan-azure',
    category: 'vehicle-paint',
    value: 'baishawan-azure',
    name: '白沙湾海天蓝漆',
    description: '防城港国际康养度假区限定深海蔚蓝车漆',
    priceCoins: 160,
    primaryColor: '#0284c7',
    accentColor: '#7dd3fc',
    metalness: 0.66,
    roughness: 0.19,
  },

  // v0.7 Modular Hair / Head Styles
  {
    id: 'hair:casual',
    category: 'hair',
    value: 'casual',
    name: '清爽旅人短发',
    description: '自然百搭的男款日常短发',
    femaleName: '清爽披肩齐发',
    femaleDescription: '自然垂顺的日常齐肩中发',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'hair:urban',
    category: 'hair',
    value: 'urban',
    name: '邕城潮流卷发',
    description: '阳光蓬松的都市微卷发型',
    femaleName: '优雅盘发造型',
    femaleDescription: '温婉精致的文旅礼遇发髻',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'hair:explorer',
    category: 'hair',
    value: 'explorer',
    name: '山野络腮探险发',
    description: '硬朗飒爽的户外徒步造型',
    femaleName: '干练马尾探险发',
    femaleDescription: '利落清爽的户外马尾发型',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'hair:resort',
    category: 'hair',
    value: 'resort',
    name: '滨海度假束发',
    description: '防城港白沙湾清爽海风发型',
    femaleName: '优雅海滨盘发',
    femaleDescription: '白沙湾度假风典雅挽发',
    priceCoins: 50,
  },
  {
    id: 'hair:trendy',
    category: 'hair',
    value: 'trendy',
    name: '潮酷朋克短发',
    description: '三街两巷夜游潮人个性发型',
    femaleName: '潮酷莫西干发型',
    femaleDescription: '三街两巷街头撞色个性短发',
    priceCoins: 80,
  },

  // v0.7 Modular Tops (accurate 1:1 male & female 3D garment labels!)
  {
    id: 'top:casual',
    category: 'top',
    value: 'casual',
    name: '广旅休闲短袖T恤',
    description: '清爽圆领短袖T恤，胸口可叠印联名徽章',
    femaleName: '清爽休闲短袖T恤',
    femaleDescription: '百搭修身短袖T恤，胸口可叠印联名徽章',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'top:sport',
    category: 'top',
    value: 'sport',
    name: '活力长袖连帽卫衣',
    description: '街头休闲长袖卫衣，版型挺括保暖',
    femaleName: '潮酷短款露腰短袖',
    femaleDescription: '轻盈街头短款运动上衣，配黑色腕饰',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'top:explorer',
    category: 'top',
    value: 'explorer',
    name: '山野户外探险长袖',
    description: '喀斯特山野徒步长袖探险服，配机能腰带',
    femaleName: '山野长袖护肩探险衫',
    femaleDescription: '户外长袖探险束腰衫，自带肩部披巾卷',
    priceCoins: 60,
  },
  {
    id: 'top:resort',
    category: 'top',
    value: 'resort',
    name: '白沙湾度假短袖衫',
    description: '防城港白沙湾海滨轻爽透气短袖',
    femaleName: '优雅无袖文旅礼衫',
    femaleDescription: '清爽无袖收腰礼服上装，适合广场打卡',
    priceCoins: 80,
  },
  {
    id: 'top:formal',
    category: 'top',
    value: 'formal',
    name: '广旅礼遇西装领带',
    description: '总部港试驾官与文旅大使正装西服',
    femaleName: '典雅长袖文旅披肩装',
    femaleDescription: '长袖交领复古民族风披肩礼装',
    priceCoins: 120,
  },

  // v0.7 Modular Bottoms
  {
    id: 'bottom:casual',
    category: 'bottom',
    value: 'casual',
    name: '经典休闲长裤',
    description: '舒适直筒剪裁，步履轻快',
    femaleName: '活力直筒长裤',
    femaleDescription: '简约百搭修身休闲长裤',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'bottom:resort',
    category: 'bottom',
    value: 'resort',
    name: '海滨条纹沙滩短裤',
    description: '白沙湾清凉休闲条纹短裤',
    femaleName: '优雅文旅半身裙',
    femaleDescription: '轻盈及膝礼服半身裙，适合骑楼街拍',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'bottom:explorer',
    category: 'bottom',
    value: 'explorer',
    name: '户外工装长裤',
    description: '耐磨多袋山野探险工装裤',
    femaleName: '户外探险修身长裤',
    femaleDescription: '利落防刮山野徒步束口长裤',
    priceCoins: 50,
  },
  {
    id: 'bottom:formal',
    category: 'bottom',
    value: 'formal',
    name: '修身礼遇西裤',
    description: '挺括线条商务正装西裤',
    femaleName: '潮酷修身长裤',
    femaleDescription: '街头利落显瘦深色修身长裤',
    priceCoins: 70,
  },

  // v0.7 Modular Shoes
  {
    id: 'shoes:casual',
    category: 'shoes',
    value: 'casual',
    name: '轻盈运动板鞋',
    description: '全城暴走与骑行舒适首选',
    femaleName: '轻便休闲平底鞋',
    femaleDescription: '轻盈百搭城市漫游平底鞋',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'shoes:explorer',
    category: 'shoes',
    value: 'explorer',
    name: '山野徒步登山短靴',
    description: '防滑抓地，征服喀斯特峰林',
    femaleName: '户外高筒探险长靴',
    femaleDescription: '飒爽高筒耐磨户外长靴',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'shoes:resort',
    category: 'shoes',
    value: 'resort',
    name: '海滨轻便凉鞋',
    description: '清凉透气沙滩度假鞋款',
    femaleName: '优雅礼遇单鞋',
    femaleDescription: '精致轻巧文旅礼服单鞋',
    priceCoins: 40,
  },
  {
    id: 'shoes:formal',
    category: 'shoes',
    value: 'formal',
    name: '商务质感皮鞋',
    description: '正装西服配套经典皮鞋',
    femaleName: '街头潮酷短靴',
    femaleDescription: '三街两巷夜游潮酷马丁短靴',
    priceCoins: 60,
  },

  // v0.7 Brand & Scenic Spot Ad Decals (printed onto chest & back slots)
  {
    id: 'ad-decal:none',
    category: 'ad-decal',
    value: 'none',
    name: '纯色无印花',
    description: '保持衣面纯净无徽章印花',
    priceCoins: 0,
    freeByDefault: true,
  },
  {
    id: 'ad-decal:guanglv-group',
    category: 'ad-decal',
    value: 'guanglv-group',
    name: '广西旅发集团联名',
    description: '官方青绿徽章胸口+后背联名文化衫',
    priceCoins: 0,
    freeByDefault: true,
    logoUrl: '/assets/logos/guanglv-group.png',
    adTagline: '网上广旅 · 乐游八桂',
    primaryColor: '#0d9488',
  },
  {
    id: 'ad-decal:baishawan',
    category: 'ad-decal',
    value: 'baishawan',
    name: '白沙湾·国际康养',
    description: '防城港白沙湾海滨度假区限定印花',
    priceCoins: 0,
    freeByDefault: true,
    logoUrl: '/assets/logos/baishawan-color.png',
    adTagline: '山海白沙湾',
    primaryColor: '#0284c7',
  },
  {
    id: 'ad-decal:chengyang-bazhai',
    category: 'ad-decal',
    value: 'chengyang-bazhai',
    name: '程阳八寨·侗乡联名',
    description: '三江侗族风雨桥与鼓楼非遗联名款',
    priceCoins: 60,
    logoUrl: '/assets/logos/guanglv-chengyang-cobrand.png',
    adTagline: '千年侗寨',
    primaryColor: '#0f766e',
  },
  {
    id: 'ad-decal:gulongshan-tongling',
    category: 'ad-decal',
    value: 'gulongshan-tongling',
    name: '古龙山·通灵大峡谷',
    description: '百色通灵瀑布与古龙山漂流联名徽章',
    priceCoins: 80,
    logoUrl: '/assets/logos/gulongshan-tongling-badge.png',
    adTagline: '秘境大峡谷',
    primaryColor: '#15803d',
  },
  {
    id: 'ad-decal:maoershan',
    category: 'ad-decal',
    value: 'maoershan',
    name: '桂林猫儿山联名',
    description: '华南之巅云海日出限定印花',
    priceCoins: 80,
    logoUrl: '/assets/logos/maoershan.png',
    adTagline: '华南之巅',
    primaryColor: '#1d4ed8',
  },
  {
    id: 'ad-decal:danlushan',
    category: 'ad-decal',
    value: 'danlushan',
    name: '丹炉山景区联名',
    description: '灵山丹炉山古韵徽章联名款',
    priceCoins: 100,
    logoUrl: '/assets/logos/danlushan-emblem.png',
    adTagline: '丹炉胜境',
    primaryColor: '#b45309',
  },

  // Unlockable Postcard Photo Filters
  {
    id: 'photo-filter:ink-qinglv',
    category: 'photo-filter',
    value: 'ink-qinglv',
    name: '水墨青绿画卷',
    description: '青绿山水高对比映画滤镜，适合拍摄喀斯特峰林',
    priceCoins: 60,
    primaryColor: '#0f766e',
    accentColor: '#99f6e4',
  },
  {
    id: 'photo-filter:yongjiang-sunset-film',
    category: 'photo-filter',
    value: 'yongjiang-sunset-film',
    name: '邕江晚霞映画',
    description: '琥珀金橙日落胶片色调，邕江码头出片利器',
    priceCoins: 80,
    primaryColor: '#ea580c',
    accentColor: '#fed7aa',
  },
  {
    id: 'photo-filter:guilin-mist',
    category: 'photo-filter',
    value: 'guilin-mist',
    name: '桂林烟雨胶片',
    description: '柔雾清透淡雅青灰质感，自带江南八桂意境',
    priceCoins: 100,
    primaryColor: '#475569',
    accentColor: '#bae6fd',
  },
];

export const FREE_COSMETIC_IDS: readonly string[] = COSMETIC_CATALOG.filter(
  (c) => c.freeByDefault || c.priceCoins === 0
).map((c) => c.id);

export function getCosmeticById(id: string): CosmeticItemDef | undefined {
  return COSMETIC_CATALOG.find((c) => c.id === id);
}

export function getCosmeticDisplayForGender(
  item: CosmeticItemDef,
  gender: AvatarGender
): { name: string; description: string } {
  if (gender === 'female') {
    return {
      name: item.femaleName ?? item.name,
      description: item.femaleDescription ?? item.description,
    };
  }
  return { name: item.name, description: item.description };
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

const VALID_HAIR_IDS = new Set<HairStyleId>(['casual', 'urban', 'explorer', 'resort', 'trendy']);
const VALID_TOP_IDS = new Set<TopStyleId>(['casual', 'sport', 'explorer', 'resort', 'formal']);
const VALID_BOTTOM_IDS = new Set<BottomStyleId>(['casual', 'resort', 'explorer', 'formal']);
const VALID_SHOES_IDS = new Set<ShoesStyleId>(['casual', 'explorer', 'resort', 'formal']);
const VALID_AD_DECAL_IDS = new Set<AdDecalId>([
  'none',
  'guanglv-group',
  'baishawan',
  'chengyang-bazhai',
  'gulongshan-tongling',
  'maoershan',
  'danlushan',
]);

/**
 * Normalizes any partial or legacy AvatarConfig (e.g. pre-v0.7 SQLite rows missing modular slots)
 * into a complete AvatarConfig with safe defaults.
 */
export function normalizeAvatarConfig(raw?: Partial<AvatarConfig> | null): AvatarConfig {
  const src = raw ?? {};
  const outfitId = src.outfitId ?? DEFAULT_AVATAR_CONFIG.outfitId;
  const colors = getOutfitColors(outfitId);
  return {
    gender: src.gender === 'female' ? 'female' : 'male',
    outfitId,
    primaryColor: src.primaryColor ?? colors.primaryColor,
    accentColor: src.accentColor ?? colors.accentColor,
    headAccessory: src.headAccessory ?? DEFAULT_AVATAR_CONFIG.headAccessory,
    backAccessory: src.backAccessory ?? DEFAULT_AVATAR_CONFIG.backAccessory,
    vehiclePaint: src.vehiclePaint ?? DEFAULT_AVATAR_CONFIG.vehiclePaint,
    hairId:
      src.hairId && VALID_HAIR_IDS.has(src.hairId)
        ? src.hairId
        : DEFAULT_AVATAR_CONFIG.hairId,
    topId:
      src.topId && VALID_TOP_IDS.has(src.topId)
        ? src.topId
        : DEFAULT_AVATAR_CONFIG.topId,
    bottomId:
      src.bottomId && VALID_BOTTOM_IDS.has(src.bottomId)
        ? src.bottomId
        : DEFAULT_AVATAR_CONFIG.bottomId,
    shoesId:
      src.shoesId && VALID_SHOES_IDS.has(src.shoesId)
        ? src.shoesId
        : DEFAULT_AVATAR_CONFIG.shoesId,
    adDecalId:
      src.adDecalId && VALID_AD_DECAL_IDS.has(src.adDecalId)
        ? src.adDecalId
        : DEFAULT_AVATAR_CONFIG.adDecalId,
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
