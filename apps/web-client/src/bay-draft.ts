import type { BayHud } from '@guanglv/world-baishawan';

export type Workshop = NonNullable<BayHud['art']>;
export type Point = [number, number];
export const tools = ['倒盐', '细刷', '刻字', '贝壳', '海星', '灯塔'] as const;
export type Tool = typeof tools[number];
export type Stroke = { tool: Tool; points: Point[] };
export type Draft = {
  date: string;
  source: '馆藏' | '足迹' | '航迹' | '叠加' | '空板';
  segments: Workshop['segments'];
  selected: number[];
  zoom: boolean;
  salt?: Workshop['materials'][number];
  strokes: Stroke[];
  undone: Stroke[];
  paper: boolean;
  dateVisible: boolean;
  routeVisible: boolean;
  photo?: { id: string; url: string; caption?: string };
  duck: number;
};

const memory = new Map<string, string>();

// 各标签页只回写自己读到的版本。存储损坏、配额不足或版本冲突时保留本页草稿。
function slot<T>(key: string, valid: (data: T) => boolean) {
  let raw: string | null = null;
  let temporary = memory.has(key);
  let value: T | undefined;
  try {
    raw = memory.get(key) ?? localStorage.getItem(key);
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (valid(data)) value = data;
      else temporary = true;
    }
  } catch { temporary = true; }
  return {
    value,
    get temporary() { return temporary; },
    save(data: T) {
      const next = JSON.stringify(data);
      if (!temporary) {
        try {
          if (localStorage.getItem(key) === raw) {
            localStorage.setItem(key, next);
            raw = next;
            return true;
          }
        } catch { /* 容量不足 */ }
        temporary = true;
      }
      memory.set(key, next);
      return false;
    },
  };
}

function validPoints(points: Point[]) {
  return Array.isArray(points) && points.length > 0 && points.every(p =>
    Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && Math.abs(n) < 5000));
}

export function openDraft(user: string) {
  return slot<Draft>('guanglv:bsw:draft:reborn:' + user, d =>
    typeof d.date === 'string' && ['馆藏', '足迹', '航迹', '叠加', '空板'].includes(d.source) &&
    [d.zoom, d.paper, d.dateVisible, d.routeVisible].every(v => typeof v === 'boolean') &&
    Number.isFinite(d.duck) && (!d.photo || (typeof d.photo.id === 'string' && d.photo.url.startsWith('data:image/jpeg;base64,'))) &&
    Array.isArray(d.segments) && d.segments.every(s => ['ride', 'walk'].includes(s.mode) && validPoints(s.points)) &&
    Array.isArray(d.selected) && d.selected.every(i => Number.isInteger(i) && d.segments[i]) &&
    (!d.salt || (typeof d.salt.label === 'string' && typeof d.salt.id === 'string' &&
      d.salt.marks.length === 3072 && d.salt.marks.every(Number.isFinite))) &&
    [d.strokes, d.undone].every(list => Array.isArray(list) && list.every(s => tools.includes(s.tool) && validPoints(s.points))));
}

export function newDraft(art: Workshop): Draft {
  const walk = art.segments.some(s => s.mode === 'walk');
  const ride = art.segments.some(s => s.mode === 'ride');
  return {
    date: art.date, segments: art.segments, selected: art.segments.map((_, i) => i),
    source: ride && walk ? '叠加' : ride ? '航迹' : walk ? '足迹' : '馆藏',
    zoom: true, salt: art.materials[0], strokes: [], undone: [],
    paper: false, dateVisible: true, routeVisible: true, duck: 0,
  };
}

export function openPortrait(user: string) {
  return slot<{ id: string; url: string; caption?: string }>('guanglv:bsw:portrait:v1:' + user,
    p => typeof p.id === 'string' && p.url.startsWith('data:image/jpeg;base64,'));
}

// 白沙湾按下快门后留一张本机小样，选入头版时随画稿冻结。
export async function rememberPortrait(user: string, frame: string, reading: boolean, caption: string) {
  const store = openPortrait(user);
  const photo = new Image();
  photo.src = frame;
  await photo.decode();
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 960 / Math.max(photo.width, photo.height));
  canvas.width = Math.round(photo.width * scale);
  canvas.height = Math.round(photo.height * scale);
  canvas.getContext('2d')!.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const saved = store.save({ id: Date.now().toString(36), caption, url: canvas.toDataURL('image/jpeg', .9) });
  return saved ? (reading ? '读报照已送到盐画工坊' : '旅行照已送到盐花工坊') : '照片仅本次游览可用';
}
