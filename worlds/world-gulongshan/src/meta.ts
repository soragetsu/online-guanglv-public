import type { LandmarkDefinition, WorldMeta } from '@guanglv/shared-protocol';

export const GULONGSHAN_WORLD_META: WorldMeta = {
  id: 'world-gulongshan',
  name: '古龙山通灵大峡谷',
  shortName: '古龙山',
  subtitle: '双峡自驾 · 暗河漂流 · 侏罗纪徒步',
  description:
    '百色靖西广旅核心双峡奇观：经 S60 合那高速驶入喀斯特盘山景观环线，既可自由自驾穿越高空峡谷大桥、徒步通灵大峡谷探秘188.6米巨瀑与侏罗纪桫椤林，更可在古龙山登艇体验“林荫河湾与穿山溶洞”暗河漂流。',
  category: 'scenic',
  themeColor: '#0284c7',
  roadCode: 'S60 合那高速',
  highwaySignTitle: '古龙山大峡谷',
  highwaySignEn: 'GULONGSHAN & TONGLING CANYON',
  distanceKm: 18.5,
  highlights: ['暗河漂流', '林荫河湾', '通灵巨瀑', '双峡自驾'],
  defaultTransition: 'mountain-tunnel',
  isPlaceholder: false,
  colyseusRoomName: 'room_gulongshan',
  passportStampId: 'stamp_gulongshan',
  entryMode: 'on-foot',
  spawnPoint: {
    position: [19.5, -5.25, 12],
    yaw: Math.PI / 2,
    entrySpeed: 0,
  },
};

export interface BotanyGuideInfo {
  id: string;
  title: string;
  latinName: string;
  eraTag: string;
  protectionLevel: string;
  summary: string;
  highlights: string[];
  accentColor: string;
}

export const TONGLING_BOTANY_GUIDES: readonly BotanyGuideInfo[] = [
  {
    id: 'tongling-botany-alsophila',
    title: '桫椤 · 恐龙时代活化石',
    latinName: 'Alsophila spinulosa',
    eraTag: '1.8 亿年前 · 侏罗纪',
    protectionLevel: '国家二级重点保护野生植物',
    summary:
      '通灵大峡谷温暖湿润的喀斯特天坑微气候，完整留存了与恐龙同时代的木本蕨类——桫椤。羽状巨叶如绿伞凌空撑开，是解读地球远古植被演化的天然密码。',
    highlights: [
      '现存唯一的木本蕨类植物群落之一，喜阴湿峡谷溪畔',
      '通灵大峡谷现存 2000 余种珍稀植物，被誉为“世界上最绿的大峡谷”',
      '听觉彩蛋：深谷空气负氧离子极高，徒步伴随百米水幕轰鸣',
    ],
    accentColor: '#10b981',
  },
  {
    id: 'tongling-botany-angiopteris',
    title: '观音莲座蕨 · 秘境奇蕨',
    latinName: 'Angiopteris fokiensis',
    eraTag: '古生代遗珍',
    protectionLevel: '国家二级重点保护野生植物',
    summary:
      '幼叶呈标志性的螺旋状卷曲（拳芽），成熟叶基部膨大如莲花宝座，故得名“观音莲座蕨”。在通灵大峡谷湿润的岩壁与木栈道旁随处可见其苍翠身姿。',
    highlights: [
      '嫩芽蜷曲如青玉如意，是通灵植物研学线路最具辨识度的明星物种',
      '根状茎粗大肉质，对喀斯特水土保持与林下湿度调节至关重要',
      '广旅官方研学打卡点：保护野生珍稀蕨类，文明观赏不采摘',
    ],
    accentColor: '#059669',
  },
  {
    id: 'tongling-botany-liana',
    title: '千年古藤 · 峡谷空中走廊',
    latinName: 'Entada phaseoloides (榼藤)',
    eraTag: '原生热带雨林生态',
    protectionLevel: '通灵峡谷特色古木群落',
    summary:
      '粗壮盘曲的百年木质古藤在通灵绝壁与树冠间交织成天然空中拱廊，与咬人树、桄榔树共同构成多层立体热带季雨林景观。',
    highlights: [
      '单株古藤可攀援数十米高空，形成独特的“藤缠树、树依崖”奇观',
      '为峡谷内松鼠、翠鸟等野生动物提供天然空中通道',
      '穿行其下即可感受到“地球上一道美丽伤痕”的垂直沉浸纵深感',
    ],
    accentColor: '#0d9488',
  },
  {
    id: 'tongling-botany-sinkhole',
    title: '通灵天坑 · 地球美丽的伤痕',
    latinName: 'Karst Blind Valley & Sinkhole',
    eraTag: '亿年喀斯特溶蚀',
    protectionLevel: '国家级地质奇观',
    summary:
      '通灵大峡谷原本是一处封闭盲谷，因地壳运动与地下暗河数千万年溶蚀塌陷，最终裂开成深逾百米的通天峡谷与水帘洞奇观，汇聚出落差 188.6 米的通灵单级大瀑布。',
    highlights: [
      '与古龙山大峡谷仅隔 3 分钟车程，却形成“垂直徒步 vs 水平漂流”绝妙互补',
      '穿行水帘洞可近距离感受地下暗河、溶洞钟乳与高空飞瀑同框震撼',
      '集齐全部 4 处研学解说牌，点亮通灵大峡谷专属探索徽章！',
    ],
    accentColor: '#0284c7',
  },
];

export const GULONGSHAN_LANDMARKS: readonly LandmarkDefinition[] = [
  {
    id: 'stamp_gulongshan',
    worldId: 'world-gulongshan',
    worldName: '古龙山通灵大峡谷',
    name: '打卡 · 古龙山大峡谷门楼广场',
    sublabel: '古龙山通灵双峡迎宾地标',
    category: 'scenic',
    interactableKind: 'landmark',
    position: [0, 0.2, 34],
    radiusM: 6.2,
    teleportSpot: { position: [0, 0.25, 38], yaw: 0 },
    rewardCoins: 150,
    stamp: {
      id: 'stamp_gulongshan',
      worldName: '古龙山通灵大峡谷',
      label: '古龙山峡谷',
      rewardCoins: 150,
    },
  },
  {
    id: 'gulongshan-rainbow-overlook',
    worldId: 'world-gulongshan',
    worldName: '古龙山通灵大峡谷',
    name: '打卡 · 128m 古龙山彩虹大瀑布观景台',
    sublabel: '俯瞰彩虹飞瀑与穿山溶洞出口',
    category: 'nature',
    interactableKind: 'landmark',
    position: [148, 0.2, -148],
    radiusM: 6.0,
    teleportSpot: { position: [151, 0.25, -146], yaw: Math.PI * 0.5 },
    rewardCoins: 120,
    stamp: {
      id: 'stamp_gulong_waterfall',
      worldName: '古龙山通灵大峡谷',
      label: '彩虹大瀑布',
      rewardCoins: 120,
    },
  },
  {
    id: 'tongling-grand-waterfall',
    worldId: 'world-gulongshan',
    worldName: '古龙山通灵大峡谷',
    name: '打卡 · 188.6m 通灵单级大瀑布与鸳鸯潭',
    sublabel: '穿行水帘洞仰望亚洲单级高瀑',
    category: 'nature',
    interactableKind: 'landmark',
    position: [-188, -11.3, -112],
    radiusM: 6.2,
    teleportSpot: { position: [-184, -11.2, -108], yaw: 0.4 },
    rewardCoins: 150,
    stamp: {
      id: 'stamp_tongling_waterfall',
      worldName: '古龙山通灵大峡谷',
      label: '通灵大瀑布',
      rewardCoins: 150,
    },
  },
  {
    id: 'gulongshan-rafting-pier',
    worldId: 'world-gulongshan',
    worldName: '古龙山通灵大峡谷',
    name: '古劳峡起漂码头 · 登上皮划艇开启暗河漂流',
    sublabel: '按 [F] 穿救生衣登艇（自己掌舵 / 随水漂流）',
    category: 'activity',
    interactableKind: 'activity',
    position: [19.5, -5.6, 12],
    radiusM: 6.2,
    teleportSpot: { position: [22.5, -5.4, 12], yaw: Math.PI * 0.5 },
    payload: {
      gulongAction: 'start-rafting',
    },
  },
];
