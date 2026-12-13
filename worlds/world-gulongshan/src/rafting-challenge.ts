import { MathUtils, Vector3, type PerspectiveCamera } from 'three';
import { branchX, site } from './river-graph';
import type { RiverMotion } from './river-flow';
import type { GulongCanyonHandle } from './canyon-spline';

// 分段按固定物理时钟计分，录制只保存变化的输入，每两秒记录校正姿态。
const sectors = [
  [125, 200, 6.1],
  [1430, 1650, 14.8],
  [1690, 1840, 11.8],
  [2270, 2330, 4.5],
];
const skills = [
  [119, 125],
  [185, 197],
  [1280, 1360],
  [1430, 1640],
  [1690, 1830],
];
const sights: [number, number, number, string][] = [
  [699, 4.5, 7, '根帘水线'],
  [909, 0, 42, '天坑光环'],
  [1112, -16, 9, '湖心双拱'],
  [1774, 10, 5, '石林支瀑'],
];
const key = 'gl.north.v1';
function stored(k: string) {
  try {
    return localStorage.getItem(key + k) ?? '';
  } catch {
    return '';
  }
}
function save(k: string, v: string) {
  try {
    localStorage.setItem(key + k, v);
  } catch {
    /* 隐私模式仍可正常结算。 */
  }
}
export class Challenge {
  assisted = false;
  best = Number(stored('.best')) || 0;
  found = new Set(
    stored('.sights')
      .split('|')
      .filter((x) => sights.some((s) => s[3] === x))
  );
  name = '';
  private look = 0;
  private focus = '';
  private target = new Vector3();
  private checkAt = 0;
  private clear = false;
  private ticks = 0;
  private entered: number[] = [];
  private results: number[] = [];
  private hits: number[] = [];
  private moves: number[] = [];
  private brace = false;
  private recorded = false;
  private previous = '';
  private trace = {
    version: 'north-1',
    hz: 60,
    inputs: [] as number[][],
    poses: [] as number[][],
    seats: 1,
  };
  get timed() {
    return sectors.some((_, i) => this.entered[i] !== undefined && this.results[i] === undefined);
  }
  get technique() {
    return this.moves.filter(Boolean).length * 60;
  }
  get timeBonus() {
    return this.results.reduce((a, b) => a + b, 0);
  }
  points(r: RiverMotion) {
    return Math.max(0, 25 * r.cleared + this.technique + this.timeBonus - 10 * r.collisions);
  }
  sample(
    r: RiverMotion,
    before: number,
    steer: number,
    thrust: number,
    tour: boolean,
    boost: boolean,
    brace: boolean
  ) {
    if (before >= 2411 || r.moored) return;
    const m = r.metres - 11;
    const flags = Number(boost) + Number(brace) * 2 + Number(tour) * 4;
    const code = steer + ',' + thrust + ',' + flags;
    if (code !== this.previous && this.trace.inputs.length < 36000) {
      this.trace.inputs.push([this.ticks, 0, steer, thrust, flags]);
      this.previous = code;
    }
    if (this.ticks % 120 === 0 && this.trace.poses.length < 900)
      this.trace.poses.push([this.ticks, m, r.offset, r.yaw, r.speed, r.side]);
    this.ticks++;
    if (tour) this.assisted = true;
    if (m >= 1450 && m <= 1630 && brace) this.brace = true;
    for (let i = 0; i < 4; i++) {
      const [a, b, reference] = sectors[i];
      if (before - 11 < a && m >= a && this.entered[i] === undefined) this.entered[i] = this.ticks;
      if (m >= b && this.entered[i] !== undefined && this.results[i] === undefined) {
        const target = i === 2 && r.side > 0 ? 19 : reference;
        this.results[i] = Math.round(
          50 * MathUtils.clamp(3 - (2 * (this.ticks - this.entered[i])) / (60 * target), 0, 1)
        );
      }
    }
    for (let i = 0; i < skills.length; i++) {
      const [a, b] = skills[i];
      if (before - 11 < a && m >= a && this.hits[i] === undefined) this.hits[i] = r.collisions;
      if (m >= b && this.moves[i] === undefined) {
        const aligned = Math.abs(r.yaw) <= Math.PI / 12;
        const x = i === 4 ? branchX(r.metres, r.side) : 0;
        const ok =
          i === 2
            ? r.offset >= 1.2 && r.offset <= 6.5
            : Math.abs(r.offset - x) < (i === 0 ? 4 : 2.5);
        this.moves[i] = Number(
          aligned && ok && r.collisions === this.hits[i] && (i !== 3 || this.brace)
        );
      }
    }
  }
  observe(r: RiverMotion, c: GulongCanyonHandle, cam: PerspectiveCamera, dt: number) {
    const s = r.metres - 11;
    const sight = sights.find(
      ([m, , , name]) => !this.found.has(name) && s >= m - 48 && s <= m + 6
    );
    if (!sight) {
      this.look = 0;
      return false;
    }
    const [m, x, y, name] = sight;
    if (name !== this.focus) {
      this.focus = name;
      this.look = 0;
    }
    if (m === 1774 && r.side !== 1) return false;
    const row = c.sampleAt((m + 11) / 2443);
    this.target.copy(row.point).addScaledVector(row.right, x);
    this.target.y += y;
    cam.updateMatrixWorld();
    // 每 120 毫秒沿视线检查河岸和洞顶，避免隔着拐角发现景物。
    this.checkAt -= dt;
    if (this.checkAt <= 0) {
      this.checkAt = 0.12;
      this.clear = true;
      const ray = cam.position.clone();
      const start = s - 3;
      for (let a = 0.1; a < 0.99; a += 0.1) {
        const at = start + (m - start) * a;
        const section = c.sampleAt((at + 11) / 2443);
        ray.lerpVectors(cam.position, this.target, a).sub(section.point);
        const cross = ray.dot(section.right);
        if (
          Math.abs(cross) > section.halfWidth + 1.4 ||
          (section.covered && ray.y > site(at + 11).roof)
        ) {
          this.clear = false;
          break;
        }
      }
    }
    this.target.project(cam);
    const inFrame =
      Math.abs(this.target.x) < 0.75 &&
      Math.abs(this.target.y) < 0.78 &&
      Math.abs(this.target.z) < 1;
    this.look = inFrame && this.clear ? this.look + dt : 0;
    if (this.look < 0.8) return false;
    this.name = name;
    this.found.add(name);
    save('.sights', [...this.found].join('|'));
    return true;
  }
  finish(r: RiverMotion) {
    if (this.recorded) return;
    this.recorded = true;
    const points = this.points(r);
    if (!this.assisted && points > this.best) {
      this.best = points;
      save('.best', String(points));
      save('.trace', JSON.stringify(this.trace));
    }
  }
}
