import type { WeatherKind } from '@guanglv/shared-protocol';

export const columns = 64,
  rows = 48;
export const total = rows * columns;
export const reach = 8;
export type Ridge = GridPoint & { mass: number };
export type Source = '主滩海水' | '引水槽' | '公共示范格';
export type SaltBed = {
  id: string;
  source: Source;
  phase: 'empty' | 'bucket' | 'fill' | 'dry' | 'ready';
  depth: number;
  gate: number;
  covered: boolean;
  progress: number;
  stamp: number;
  grains: number[];
  marks: number[];
  ridges?: Ridge[];
  basket: number;
  delivered: number;
};
export type Receipt = Pick<SaltBed, 'id' | 'source' | 'delivered' | 'marks'>;
export type Harvest = {
  personal: SaltBed;
  demo: SaltBed;
  receipt?: Receipt;
  sample?: Receipt;
};

export function makeBed(demo = false): SaltBed {
  return {
    id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
    source: demo ? '公共示范格' : '引水槽',
    phase: demo ? 'ready' : 'empty',
    depth: 0,
    gate: 0,
    covered: false,
    progress: demo ? 1 : 0,
    stamp: Date.now(),
    basket: 0,
    delivered: 0,
    grains: Array(total).fill(1),
    marks: Array(total).fill(0),
  };
}

export function advanceBed(bed: SaltBed, now: number, weather: WeatherKind | 'offline') {
  const seconds = Math.max(0, now - bed.stamp) / 1000;
  bed.stamp = Math.max(now, bed.stamp);
  if (bed.phase === 'fill') {
    bed.depth = Math.min(12, bed.depth + seconds * bed.gate * 2);
    return false;
  }
  if (bed.phase !== 'dry') return false;
  const wet = weather === 'storm' || weather === 'light-rain';
  const rate = wet ? (bed.covered ? 0.45 : 0) : weather === 'clear' ? 1 : 0.65;
  bed.progress = Math.min(1, bed.progress + (seconds * rate) / 180);
  if (bed.progress < 1) return false;
  bed.phase = 'ready';
  bed.covered = false;
  return true;
}

export function deliver(state: Harvest, bed: SaltBed) {
  if (bed.basket <= 0 || bed.phase !== 'ready') return;
  bed.delivered += bed.basket;
  bed.basket = 0;
  // 同一田分次送达只更新该批的累计量，先前送到工坊的耙纹不随新一耙变动。
  const key = bed === state.demo ? 'sample' : 'receipt';
  state[key] = { id: bed.id, source: bed.source, delivered: bed.delivered, marks: bed.marks.slice() };
}

export const grams = (amount: number) => (amount > 0 ? Math.max(1, Math.round((amount * 3000) / total)) : 0);

export type GridPoint = { x: number; y: number };
export function collected(bed: SaltBed) {
  return bed.basket + bed.delivered >= total - 1e-5;
}

function center(x: number) {
  if (x <= reach + 2) return reach;
  if (x >= columns - reach - 2) return columns - reach;
  return Math.round(x);
}

// 耙前的盐只归一条垄所有。抬耙后留在原地，再次靠近才接回。
export function rake(bed: SaltBed, from: GridPoint, to: GridPoint) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const distance = Math.hypot(dx, dy);
  if (!distance || dy > 0 || bed.phase !== 'ready' || collected(bed)) return 0;
  const ridges = (bed.ridges ??= []);
  const steps = Math.ceil(distance * 2);
  let moved = 0;
  let load = 0;
  for (let step = 0; step <= steps; step++) {
    const x = center(from.x + dx * step / steps);
    const y = Math.round(from.y + dy * step / steps);
    for (let j = ridges.length - 1; j >= 0; j--) {
      const ridge = ridges[j];
      if (Math.abs(ridge.x - x) <= reach + 1 && Math.abs(ridge.y - y) <= 3) {
        load += ridge.mass;
        ridges.splice(j, 1);
      }
    }
    // 到木槽的最后一小段顺坡滑下，夹在两条净面间的一格盐顺带收走。
    const near = y <= rows * 0.15;
    for (let row = near ? 0 : y; row <= y; row++) {
      const offset = row * columns;
      let left = x - reach, right = x + reach;
      if (left > 0 && (left === 1 || !bed.grains[offset + left - 2])) left--;
      if (right < columns && (right === columns - 1 || !bed.grains[offset + right + 1])) right++;
      for (let col = left; col < right; col++) {
        const i = offset + col;
        const mass = bed.grains[i];
        if (!mass) continue;
        bed.grains[i] = 0;
        bed.marks[i] = 1 + Math.round(50 * (1 + Math.cos((col - x) * 2.2)));
        load += mass;
        moved += mass;
      }
    }
    if (near && load) {
      bed.basket += load;
      load = 0;
      if (total - bed.delivered - bed.basket < total * 0.08) {
        for (let i = 0; i < total; i++) {
          if (bed.grains[i]) bed.marks[i] = 25;
          bed.basket += bed.grains[i];
        }
        bed.grains.fill(0);
        for (const ridge of ridges) bed.basket += ridge.mass;
        ridges.length = 0;
        break;
      }
    }
  }
  if (load) ridges.push({ x: center(to.x), y: Math.round(to.y), mass: load });
  return moved / distance;
}
