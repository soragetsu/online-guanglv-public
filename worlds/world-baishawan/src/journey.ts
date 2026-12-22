import type { Point } from './layout';

type Mode = 'walk' | 'ride';
export type Segment = { mode: Mode; points: Point[] };
type Day = { date: string; segments: Segment[] };
const sessions = new Map<string, Day>();

function today() {
  const date = new Date();
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

function valid(segment: Segment) {
  return ['walk', 'ride'].includes(segment.mode) && Array.isArray(segment.points) &&
    segment.points.every(p => Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && Math.abs(n) < 5000));
}

// 保留离弦最远的弯道，直到所有被略去的点离折线都在半米以内。
function simplify(points: Point[]) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const spans = [[0, points.length - 1]];
  while (spans.length) {
    const [a, b] = spans.pop()!;
    const [x, z] = points[a];
    const dx = points[b][0] - x, dz = points[b][1] - z;
    let far = .25, pivot = -1;
    for (let i = a + 1; i < b; i++) {
      const u = points[i][0] - x, v = points[i][1] - z;
      const t = Math.min(1, Math.max(0, (u * dx + v * dz) / (dx * dx + dz * dz || 1)));
      const distance = (u - dx * t) ** 2 + (v - dz * t) ** 2;
      if (distance > far) {
        far = distance;
        pivot = i;
      }
    }
    if (pivot < 0) continue;
    keep[pivot] = 1;
    spans.push([a, pivot], [pivot, b]);
  }
  return points.filter((_, i) => keep[i]);
}

export function openJourney(user: string) {
  const key = 'guanglv:bsw:journey:reborn:' + user;
  let raw: string | null = null;
  let temporary = sessions.has(key);
  let day: Day = sessions.get(key) ?? { date: today(), segments: [] };
  try {
    raw = localStorage.getItem(key);
    if (raw && !temporary) {
      const saved: Day = JSON.parse(raw);
      if (typeof saved.date !== 'string' || !saved.segments.every(valid)) temporary = true;
      else if (saved.date === day.date) day = saved;
    }
  } catch { temporary = true; }

  let active: Segment | undefined;
  let tip: Point | undefined;
  let nextCheck = 0;
  let timer: number | undefined;
  function save(segments: Segment[]) {
    clearTimeout(timer);
    timer = undefined;
    if (!temporary) {
      try {
        if (localStorage.getItem(key) === raw) {
          const next = JSON.stringify({ date: day.date, segments });
          localStorage.setItem(key, next);
          raw = next;
          return;
        }
      } catch { /* 容量不足时仍可在本次游览中画画 */ }
      temporary = true;
    }
    sessions.set(key, { date: day.date, segments });
  }
  function end() {
    if (!active || !tip) return;
    const last = active.points[active.points.length - 1];
    if (Math.hypot(last[0] - tip[0], last[1] - tip[1]) > .25) active.points.push(tip);
    active.points = simplify(active.points);
    if (active.points.length > 1) day.segments.push(active);
    active = undefined;
    tip = undefined;
    save(day.segments);
  }
  function checkDate() {
    const date = today();
    if (date !== day.date) {
      end();
      day = { date, segments: [] };
    }
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    nextCheck = midnight.getTime();
  }
  function sample(mode: Mode, x: number, z: number) {
    if (Date.now() >= nextCheck) checkDate();
    if (active && (active.mode !== mode || (tip && Math.hypot(x - tip[0], z - tip[1]) > 3))) end();
    if (!active) active = { mode, points: [] };
    tip = [x, z];
    const last = active.points[active.points.length - 1];
    if (last && Math.hypot(last[0] - x, last[1] - z) < 2) return;
    active.points.push(tip);
    if (active.points.length % 32 === 0 && timer === undefined) {
      timer = window.setTimeout(() => {
        // 定时存档只拷贝当前段；继续走时仍在同一条线上采样。
        if (active) save([...day.segments, { mode: active.mode, points: simplify(active.points) }]);
      }, 500);
    }
  }
  const hide = () => { if (document.hidden) end(); };
  window.addEventListener('pagehide', end);
  document.addEventListener('visibilitychange', hide);
  return {
    sample, end,
    snapshot() {
      end();
      checkDate();
      return { date: day.date, segments: day.segments.slice(), temporary };
    },
    dispose() {
      end();
      window.removeEventListener('pagehide', end);
      document.removeEventListener('visibilitychange', hide);
    },
  };
}
