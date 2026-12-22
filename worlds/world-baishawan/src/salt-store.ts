import { columns, makeBed, rows, total, type Harvest, type SaltBed } from './salt-bed';

// 存储被禁用时，切世界也能取回本次会话的盐。
const temporary = new Map<string, Harvest>();

function validBed(bed: SaltBed) {
  const validGrid = (v: number[]) =>
    Array.isArray(v) && v.length === total && v.every((n) => Number.isFinite(n) && n >= 0);
  const ridges = bed.ridges ?? [];
  return (
    typeof bed.id === 'string' &&
    ['empty', 'bucket', 'fill', 'dry', 'ready'].includes(bed.phase) &&
    ['主滩海水', '引水槽', '公共示范格'].includes(bed.source) &&
    [bed.stamp, bed.progress, bed.depth, bed.gate, bed.basket, bed.delivered].every(
      (n) => Number.isFinite(n) && n >= 0,
    ) &&
    bed.progress <= 1 &&
    bed.gate <= 1 &&
    bed.depth <= 12 &&
    typeof bed.covered === 'boolean' &&
    validGrid(bed.grains) &&
    validGrid(bed.marks) &&
    Array.isArray(ridges) &&
    ridges.every(({ x, y, mass }) =>
      Number.isInteger(x) && x >= 0 && x < columns && Number.isInteger(y) && y >= 0 && y < rows &&
      Number.isFinite(mass) && mass > 0
    ) &&
    Math.abs(bed.grains.reduce((a, b) => a + b, 0) + ridges.reduce((a, r) => a + r.mass, 0) +
      bed.basket + bed.delivered - total) < 1e-5
  );
}

export function openHarvest(user: string) {
  const key = 'guanglv:bsw:salt:v1:' + user;
  let raw: string | null = null;
  let state = temporary.get(key);
  let volatile = !!state;
  if (!state) {
    try {
      raw = localStorage.getItem(key);
      if (raw) {
        const parsed: Harvest = JSON.parse(raw);
        if (
          validBed(parsed.personal) &&
          validBed(parsed.demo) &&
          [parsed.receipt, parsed.sample].every(
            (r) =>
              !r ||
              (typeof r.id === 'string' &&
                Number.isFinite(r.delivered) &&
                typeof r.source === 'string' &&
                Array.isArray(r.marks) &&
                r.marks.length === total),
          )
        )
          state = parsed;
        else volatile = true;
      }
    } catch {
      volatile = true;
    }
  }
  const harvest = state ?? { personal: makeBed(), demo: makeBed(true) };
  function save() {
    if (!volatile) {
      try {
        // 其他窗口已更新时不覆盖新批次。
        if (localStorage.getItem(key) !== raw) return false;
        const next = JSON.stringify(harvest);
        localStorage.setItem(key, next);
        raw = next;
        return true;
      } catch {
        volatile = true;
      }
    }
    temporary.set(key, harvest);
    return true;
  }
  return {
    key,
    harvest,
    save,
    get volatile() {
      return volatile;
    },
  };
}
