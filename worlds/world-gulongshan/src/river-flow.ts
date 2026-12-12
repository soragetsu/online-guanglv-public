import { MathUtils as M } from 'three';
import type { GulongCanyonHandle } from './canyon-spline';
import { lengthM, launch, finish, caves, gates, rocks } from './river-route';
export { launch, finish };
export const fork = { start: 78, end: 125 };
export const bay = 107 / lengthM;
const smooth = M.smoothstep;
export const band = (m: number, a: number, b: number, r: number) =>
  smooth(m, a - r, a) * (1 - smooth(m, b, b + r));
export const splitAt = (m: number) => band(m, 86, 117, 8);
export const widening = (m: number) => band(m, 75, 127, 16);
export function flowAt(t: number) {
  const m = t * lengthM;
  const cave = caves.reduce((v, [a, b]) => v + band(m, a + 7, b - 7, 13), 0);
  const rapid = band(m, 158, 193, 19) * 0.86 + band(m, 436, 526, 26) * 0.68 + band(m, 547, 594, 16);
  const lake = band(m, 314, 331, 15);
  const channel = 0.32 * Math.sin(m * 0.065) + 0.12 * Math.sin(m * 0.16);
  const main = 4.3 + rapid * 7.1 - cave * 0.8 - lake * 1.7;
  return { main, channel, rapid, cave, lake };
}

// 在河道切向、法向坐标内积分速度。弯道内外半径不同，使用曲率修正实际路程。
export class RiverMotion {
  t = launch;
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
    return (this.t - launch) / (finish - launch);
  }
  get metres() {
    return this.t * lengthM;
  }
  get inBay() {
    return (
      (this.side === 1 && Math.abs(this.metres - 107) < 13) || Math.abs(this.metres - 322) < 15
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
    canyon: GulongCanyonHandle,
    steer: number,
    throttle: number,
    tour: boolean,
    boost = false,
    brace = false
  ) {
    if (this.moored || this.t >= finish) return;
    const m = this.metres,
      row = canyon.sampleAt(this.t),
      w = row.halfWidth;
    const { channel, main, rapid } = flowAt(this.t);
    const entry = widening(m),
      approach = smooth(m, lengthM - 59, lengthM - 32);
    if (!this.side && m >= 74 && m < 129) this.side = this.offset < -0.65 ? -1 : 1;
    if (m >= 129 || m < 74) this.side = 0;
    const lane = this.side || (!tour && (this.offset < -0.65 || steer < -0.2) ? -1 : 1);
    let goal = M.lerp(channel * w * 0.66, lane * 4.86, entry);
    for (const [s, x] of rocks)
      if (s > m - 4 && s < m + 12)
        goal = M.lerp(goal, -Math.sign(x) * 1.45, band(m, s - 6, s + 1, 6));
    const helm = tour ? M.clamp((goal - this.offset) * 0.63 - this.lateral * 0.36, -1, 1) : steer;
    this.stable = brace || tour;
    this.boosting = !tour && boost && this.energy > 0.01 && throttle >= 0 && !brace;
    this.energy = M.clamp(this.energy + dt * (this.boosting ? -0.32 : boost ? 0 : 0.071), 0, 1);
    this.pulse = Math.max(0, this.pulse - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    const delta = (this.offset - goal) / w;
    const current = M.lerp(
      main * (1 - 0.49 * Math.min(1, delta * delta * 2.1)),
      lane < 0 ? 10.8 : 3.7,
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
        18
      ),
      1.6,
      approach
    );
    this.speed = M.damp(this.speed, target, throttle < 0 ? 3.6 : 1.85, dt);
    const bend = row.curvature * this.speed ** 2;
    const drift =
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
    const limit = Math.min(w - 2.1 - Math.abs(Math.sin(this.yaw)), 2 + smooth(m, 11, 26) * 16);
    if (Math.abs(this.offset) > limit) {
      const sign = Math.sign(this.offset);
      this.offset = sign * limit;
      if (this.lateral * sign > 0.35) this.bump(-sign);
    }
    if (this.side) {
      const edge = 3.35 * splitAt(m + (m < 101 ? 2 : -2));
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
        if (Math.abs(this.offset - x) < 1.95) {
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
    this.offset -= smooth(m, 659, 679) * dt * 2.7;
    if (this.t >= finish || this.moored) this.speed = this.lateral = 0;
  }
}
