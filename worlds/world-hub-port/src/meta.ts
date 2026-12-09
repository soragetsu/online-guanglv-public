import type { WorldMeta } from '@guanglv/shared-protocol';

export const HUB_PORT_META: WorldMeta = {
  id: 'world-hub-port',
  name: '广旅环桂出发港',
  shortName: '环桂出发港',
  subtitle: '品牌广场 · 试驾环道 · 跨世界高速枢纽',
  description:
    '广西旅游发展集团 500m×500m 环桂出发枢纽。逛品牌地标广场、试驾环道，直奔高速龙门架开启八桂山水畅游。',
  category: 'hub',
  themeColor: '#0d9488',
  roadCode: 'G72 广旅高速',
  highwaySignTitle: '广旅环桂出发港',
  highwaySignEn: 'GUANGLV DEPARTURE HUB',
  distanceKm: 1.8,
  highlights: ['品牌地标广场', '试驾观景环道', '跨世界高速分叉口'],
  defaultTransition: 'highway-tunnel',
  isHub: true,
  colyseusRoomName: 'room_hub_port',
  passportStampId: 'stamp_hub_port',
  spawnPoint: {
    position: [0, 0.2, 54],
    yaw: 0,
    entrySpeed: 0,
  },
};
