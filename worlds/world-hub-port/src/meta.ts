import type { WorldMeta } from '@guanglv/shared-protocol';

export const HUB_PORT_META: WorldMeta = {
  id: 'world-hub-port',
  name: '广旅总部活力城',
  shortName: '广旅出发城',
  subtitle: '1km 开放街区 · 人物漫游 · 自由换车',
  description:
    '以实景航拍还原的广西旅发集团总部大楼为核心，融合绿城商业街区、邕江滨水公园、南宁小电驴停放区、名车展台与环城高速立交。步行打卡或随时按 F 驾驶任意载具直奔广西各大景区世界。',
  category: 'hub',
  themeColor: '#0d9488',
  roadCode: 'G72 广旅高速',
  highwaySignTitle: '广旅总部活力城',
  highwaySignEn: 'GUANGLV HQ HUB CITY',
  distanceKm: 0,
  highlights: ['广旅总部实景地标', '南宁灵魂小电驴', '1km 活力街区', '多载具自由上下车'],
  defaultTransition: 'highway-tunnel',
  isHub: true,
  colyseusRoomName: 'room_hub_port',
  passportStampId: 'stamp_hub_port',
  spawnPoint: {
    // Spawn ON FOOT right in front of the Guanglv HQ Grand Plaza facing North!
    position: [0, 0, 50],
    yaw: 0,
    entrySpeed: 0,
  },
};
