import { layout, stops } from './circuit';

// 以接驳线终点为基准，家具退至步道净宽之外。角度沿用相机朝向，零度朝海。
export const overlooks = [
  { station: 265, name: '东滩潮纹', dx: 3.5, dz: 2.3, yaw: 0.24 },
  { station: 415, name: '东岬拾音', dx: 4.35, dz: 0, yaw: -0.28 },
  { station: 970, name: '林脊俯湾', dx: 0, dz: -5.4, yaw: 0.18 },
  { station: 1615, name: '西岬落日', dx: -3.8, dz: 0, yaw: 38 * Math.PI / 180 },
].map(site => {
  const link = layout.links[stops.findIndex(stop => stop.station === site.station)];
  const [x, y, height] = link[link.length - 1];
  return { ...site, x: x + site.dx, z: -y + site.dz, height };
});

export function nearestOverlook(x: number, z: number) {
  return overlooks.find(site => Math.hypot(x - site.x, z - site.z) < 5.8);
}
