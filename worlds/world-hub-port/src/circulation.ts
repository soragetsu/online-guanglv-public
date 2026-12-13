export interface RoadDef {
  id: string;
  x: number;
  z: number;
  w: number;
  len: number;
  orientation: 'ns' | 'ew';
  doubleYellow: boolean;
}

export const roadDefs: readonly RoadDef[] = [
  { id: 'minzu-blvd', x: 0, z: 66, w: 20, len: 804, orientation: 'ew', doubleYellow: true },
  { id: 'north-ring', x: 0, z: -148, w: 18, len: 658, orientation: 'ew', doubleYellow: true },
  { id: 'south-ring', x: 0, z: 265, w: 18, len: 658, orientation: 'ew', doubleYellow: true },
  { id: 'qilou-cross', x: 200, z: 165, w: 14, len: 240, orientation: 'ew', doubleYellow: false },
  { id: 'south-axis', x: 0, z: 221, w: 20, len: 312, orientation: 'ns', doubleYellow: true },
  { id: 'north-express', x: 0, z: -246, w: 18, len: 204, orientation: 'ns', doubleYellow: true },
  { id: 'hq-west-lane', x: -76, z: -88, w: 14, len: 312, orientation: 'ns', doubleYellow: false },
  { id: 'hq-east-lane', x: 76, z: -41, w: 14, len: 218, orientation: 'ns', doubleYellow: false },
  { id: 'qilou-ave', x: 156, z: 11, w: 16, len: 512, orientation: 'ns', doubleYellow: true },
  { id: 'west-ring', x: -320, z: 58, w: 18, len: 430, orientation: 'ns', doubleYellow: true },
  { id: 'east-ring', x: 320, z: 58, w: 18, len: 430, orientation: 'ns', doubleYellow: true },
  // 总部北侧的山麓环线接入返城高速，东西两端分别接文旅园与骑楼街。
  { id: 'foothill', x: 40, z: -236, w: 16, len: 248, orientation: 'ew', doubleYellow: true },
];

// 路面渲染、车轮材质和脚步声共用同一条道路的边界。
export function isHubRoad(x: number, z: number): boolean {
  return roadDefs.some((r) => {
    const ew = r.orientation === 'ew';
    return Math.abs(x - r.x) <= (ew ? r.len : r.w) / 2 + 0.2 &&
      Math.abs(z - r.z) <= (ew ? r.w : r.len) / 2 + 0.2;
  });
}

export const fountainX = -18;
export const walkZ = 50.5;
export const exits: [number, number][] = [[-20.5, -14.8], [14.6, 38]];
