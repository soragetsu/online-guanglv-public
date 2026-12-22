import type { WorldMeta } from '@guanglv/shared-protocol';
import { lane, position } from './survey';

export const BAISHAWAN_META: WorldMeta = {
  id: 'world-baishawan',
  name: '广旅·白沙湾',
  shortName: '白沙湾',
  subtitle: '防城港 · 向海而生',
  description: '驶过林荫弯道，在白沙主滩下车踩浪，沿黑礁走到潮池，回望静湾的海上落日。',
  category: 'scenic',
  themeColor: '#008c95',
  roadCode: 'G75 兰海高速',
  highwaySignTitle: '白沙湾',
  highwaySignEn: 'BAISHAWAN',
  distanceKm: 150,
  highlights: ['白沙浅滩', '林荫弯道', '黑礁潮池', '静湾落日'],
  defaultTransition: 'highway-tunnel',
  colyseusRoomName: 'room_world_baishawan',
  passportStampId: 'stamp_world_baishawan',
  spawnPoint: { position: position(0), yaw: lane(0).yaw, entrySpeed: 6 },
};
