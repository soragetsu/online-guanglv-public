import { shortRoute, branch, branchX, longBay, site, type RiverRoute } from './river-graph';
import { MathUtils as M } from 'three';
import type { GulongCanyonHandle } from './canyon-spline';
import { lengthM, launch, finish } from './river-route';
export { launch, finish };
export const fork = { start: 78, end: 125 };
export const bay = 107 / lengthM;
const smooth = M.smoothstep;
export const band = (m: number, a: number, b: number, r: number) =>
  smooth(m, a - r, a) * (1 - smooth(m, b, b + r));
export const splitAt = (m: number) => band(m, 86, 117, 8);
export const widening = (m: number) => band(m, 75, 127, 16);
export function flowAt(t: number, route: RiverRoute = shortRoute) {
  const { lengthM, caves } = route;
  const m = t * lengthM;
  const cave = caves.reduce((v, [a, b]) => v + band(m, a + 7, b - 7, 13), 0);
  const rapid = route.long
    ? band(m, 158, 193, 19) * 0.86 +
      band(m, 1460, 1645, 19) * 0.98 +
      band(m, 2278, 2325, 16) +
      band(m, 1310, 1360, 40) * 0.32
    : band(m, 158, 193, 19) * 0.86 + band(m, 436, 526, 26) * 0.68 + band(m, 547, 594, 16);
  const lake = route.long ? site(m).lake : band(m, 314, 331, 15);
  const channel = 0.32 * Math.sin(m * 0.065) + 0.12 * Math.sin(m * 0.16);
  const main = route.long
    ? 5.15 + rapid * 6.7 - cave * 0.48 - lake * 1.95 - 1.2 * band(m, 878, 938, 50)
    : 4.3 + rapid * 7.1 - cave * 0.8 - lake * 1.7;
  return { main, channel, rapid, cave, lake };
}

// 在河道切向、法向坐标内积分速度。弯道内外半径不同，使用曲率修正实际路程。
export class RiverMotion {
  constructor(public route: RiverRoute = shortRoute) {
    this.t = route.launch;
  }
  t: number;
  get forkX() {
    return this.route.long && this.metres > 1600
      ? branchX(this.metres, this.side || 1)
      : 4.86 * (this.side || 1);
  }
  get safeOffset() {
    return this.route.long && this.metres > 1600 ? this.forkX : this.forkX * widening(this.metres);
  }
  offset = 0;
  speed = 0;
  lateral = 0;
  yaw = 0;
  spin = 0;
  collisions = 0;
  moored = false;
  side = 0;
  energy = 1;
  combo = 0;
  cleared = 0;
  pulse = 0;
  stable = false;
  boosting = false;
  private cooldown = 0;
  private readonly passed = new Set<number>();
  get progress() {
    const { launch, finish } = this.route;
    return (this.t - launch) / (finish - launch);
  }
  get metres() {
    return this.t * this.route.lengthM;
  }
  get inBay() {
    return (
      (this.side === 1 && Math.abs(this.metres - 107) < 13) ||
      (this.route.long ? longBay(this.metres - 11) : Math.abs(this.metres - 322) < 15)
    );
  }
  private bump(sign: number) {
    if (this.cooldown <= 0) {
      this.collisions++;
      this.combo = 0;
      this.cooldown = 0.88;
      this.speed *= this.stable ? 0.84 : 0.58;
      this.spin += sign * (this.stable ? 0.45 : 1.7);
    }
    this.lateral = sign * Math.abs(this.lateral) * 0.38;
  }
  step(
    dt: number,
    canyon: Pick<GulongCanyonHandle, 'sampleAt'>,
    steer: number,
    throttle: number,
    tour: boolean,
    boost = false,
    brace = false
  ) {
    const { lengthM, launch, finish, rocks, gates, long } = this.route;
    if (this.moored || this.t >= finish) return;
    const m = this.metres,
      row = canyon.sampleAt(this.t),
      w = row.halfWidth;
    const { channel, main, rapid } = flowAt(this.t, this.route);
    const deep = long && m >= 1672 && m < 1874;
    const entry = deep ? branch(m) : widening(m),
      approach = smooth(m, lengthM - 59, lengthM - 32);
    if (!this.side && ((m >= 74 && m < 129) || deep)) this.side = this.offset < -0.65 ? -1 : 1;
    if (!deep && (m >= 129 || m < 74)) this.side = 0;
    const lane = this.side || (!tour && (this.offset < -0.65 || steer < -0.2) ? -1 : 1);
    let goal = M.lerp(channel * w * 0.66, deep ? branchX(m, lane) : lane * 4.86, entry);
    // 宽湖的主流不随湖宽放大。绕过岩岛时提前向右偏移。
    if (long) {
      goal = M.lerp(goal, 1.8, band(m, 1094, 1158, 27));
      if (deep) goal = M.lerp(goal, branchX(m + 4, lane), band(m, 1690, 1845, 18));
    }
    for (const [s, x] of rocks)
      if (s > m - 4 && s < m + 12)
        goal = M.lerp(goal, -Math.sign(x) * 1.45, band(m, s - 6, s + 1, 6));
    const aim = deep && m < 1718 ? M.lerp(goal, lane * 5, band(m, 1683, 1708, 11)) : goal;
    const helm = tour ? M.clamp((aim - this.offset) * 0.63 - this.lateral * 0.36, -1, 1) : steer;
    this.stable = brace || tour;
    this.boosting = !tour && boost && this.energy > 0.01 && throttle >= 0 && !brace;
    this.energy = M.clamp(this.energy + dt * (this.boosting ? -0.32 : boost ? 0 : 0.071), 0, 1);
    this.pulse = Math.max(0, this.pulse - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    const delta = (this.offset - goal) / w;
    const current = M.lerp(
      main * (1 - 0.49 * Math.min(1, delta * delta * 2.1)),
      lane < 0 ? (deep ? 8.7 : 10.8) : 3.7,
      entry
    );
    this.spin += dt * (helm * 12 - this.yaw * 19 - this.spin * 7);
    this.yaw = M.clamp(this.yaw + dt * this.spin, -0.72, 0.72) * (1 - approach * dt * 5);
    const force = tour ? -0.35 : throttle < 0 ? throttle * 10 : throttle * 4.25;
    const target = M.lerp(
      M.clamp(
        current +
          force * Math.cos(this.yaw) +
          (this.boosting ? 5.5 : 0) +
          (this.pulse ? 2.4 : 0) -
          (brace ? 1.05 : 0),
        -2.2,
        long && m > 208 && m < 251 ? 6 : 18
      ),
      1.6,
      approach
    );
    this.speed = M.damp(this.speed, target, throttle < 0 ? 3.6 : 1.85, dt);
    const cross = long ? -1.8 * band(m, 1320, 1350, 19) : 0;
    const bend = row.curvature * this.speed ** 2;
    const drift =
      cross +
      (goal - this.offset) * (0.42 + entry * 0.54) -
      bend * (this.stable ? 0.045 : 0.14) +
      rapid * Math.sin(m * 0.37) * (this.stable ? 0.17 : 0.82);
    this.lateral = M.damp(
      this.lateral,
      drift + Math.sin(this.yaw) * (Math.abs(this.speed) * 0.64 + 3.6) + helm * 1.85,
      4.6,
      dt
    );
    const next = m + (this.speed * dt) / M.clamp(1 - row.curvature * this.offset, 0.61, 1.45);
    this.t = M.clamp(next / lengthM, launch, finish);
    this.offset += dt * this.lateral;
    if (long && m >= 1080 && m <= 1166) {
      const edge = -12 + 11.3 * band(m, 1116, 1130, 26);
      if (this.offset < edge) {
        this.offset = edge;
        if (this.lateral < -0.35) this.bump(1);
      }
    }
    const limit = Math.min(
      w - 2.1 - Math.abs(Math.sin(this.yaw)),
      2 + smooth(m, 11, 26) * 16,
      long
        ? 18 -
            6 * band(m, 1030, 1210, 16) -
            10 * band(m, 1255, 1410, 25) -
            9 * band(m, 1685, 1850, 18)
        : Infinity
    );
    if (Math.abs(this.offset) > limit) {
      const sign = Math.sign(this.offset);
      this.offset = sign * limit;
      if (this.lateral * sign > 0.35) this.bump(-sign);
    }
    if (this.side) {
      const edge = deep ? 4.1 * branch(m) : 3.35 * splitAt(m + (m < 101 ? 2 : -2));
      if (edge > 0 && this.offset * this.side < edge) {
        this.offset = this.side * edge;
        if (this.lateral * this.side < -0.2) this.bump(this.side);
      }
    }
    for (const [s, x] of rocks) {
      const d = (m - s) / 3.4;
      if (Math.abs(d) >= 1) continue;
      const away = -Math.sign(x),
        clearance = 2.65 * Math.sqrt(1 - d * d);
      if ((this.offset - x) * away < clearance && Math.abs(this.offset - x) < clearance + 0.25) {
        this.offset = x + away * clearance;
        if (this.lateral * away < 0.3) this.bump(away);
      }
    }
    for (const [s, x] of gates) {
      if (m < s && next >= s && !tour && !this.passed.has(s)) {
        this.passed.add(s);
        if (Math.abs(this.offset - (deep ? branchX(s, this.side || 1) : x)) < 1.95) {
          this.combo++;
          this.cleared++;
          this.energy = Math.min(1, this.energy + 0.27);
          this.pulse = 1.3;
        } else this.combo = 0;
      }
    }
    if (this.inBay && throttle < -0.5 && Math.abs(this.speed) < 0.65) this.moored = true;
    this.offset *= 1 - approach * dt * 4;
    // 靠岸后桨叶与栈桥留出余量。
    this.offset -= smooth(m, lengthM - 52.56, lengthM - 32.56) * dt * 2.7;
    if (this.t >= finish || this.moored) this.speed = this.lateral = 0;
  }
}
