import type { WorldMeta } from '@guanglv/shared-protocol';

export const TEMPLATE_WORLD_META: WorldMeta = {
  id: 'world-template',
  name: '示范样板世界',
  shortName: '样板世界',
  subtitle: '标准产业世界模板 · 迎宾大道 · 返程高速口',
  description:
    '《网上广旅》平等产业世界标准脚手架。自带隧道入口迎宾大道、喀斯特湖景试驾场与返程出发港高速龙门架，复制即可并行开发。',
  category: 'template',
  themeColor: '#f59e0b',
  roadCode: 'S01 样板专线',
  highwaySignTitle: '示范样板世界',
  highwaySignEn: 'GUANGLV WORLD TEMPLATE',
  distanceKm: 2.4,
  highlights: ['隧道迎宾大道', '喀斯特湖畔试驾', '一键返程出发港'],
  defaultTransition: 'highway-tunnel',
  colyseusRoomName: 'room_world_template',
  passportStampId: 'stamp_world_template',
  spawnPoint: {
    position: [0, 0.2, 82],
    yaw: 0,
    entrySpeed: 16,
  },
};
