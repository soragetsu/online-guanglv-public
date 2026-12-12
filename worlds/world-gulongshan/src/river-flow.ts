import { MathUtils as M } from 'three';
import type { GulongCanyonHandle } from './canyon-spline';

export const launch = 0.04,
  finish = 0.89,
  bay = 0.341;
export function flowAt(t: number) {
  const cave =
    M.smoothstep(t, 0.119, 0.155) * (1 - M.smoothstep(t, 0.192, 0.226)) +
    M.smoothstep(t, 0.421, 0.495) * (1 - M.smoothstep(t, 0.674, 0.75));
  const rapid = Math.exp(-(((t - 0.102) * 47) ** 2)) + Math.exp(-(((t - 0.263) * 43) ** 2));
  const main = 1.3 + 0.92 * rapid - 0.29 * cave - 0.56 * M.smoothstep(t, 0.81, 0.89);
  const channel = 0.35 * Math.sin(t * 31) - 0.39 * Math.exp(-(((t - bay) * 32) ** 2));
  return { main, channel, rapid, cave };
}

// 里程以曲线起点为零。岛头、岛尾各留六米渐变，分流前先拓宽河床。
export const fork = { start: 76, end: 101 };
export function splitAt(m: number) {
  return (
    M.smoothstep(m, fork.start, fork.start + 6) * (1 - M.smoothstep(m, fork.end - 6, fork.end))
  );
}
export function widening(m: number) {
  return M.smoothstep(m, 61, 74) * (1 - M.smoothstep(m, 103, 116));
}

// 纵向距离沿中心线累计，横向与航向按米、弧度积分。船头和尾端分别感知弯岸。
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
  private cooldown = 0;
  get progress() {
    return (this.t - launch) / (finish - launch);
  }
  get inBay() {
    return this.side >= 0 && Math.abs(this.t - bay) < 0.027;
  }
  step(dt: number, canyon: GulongCanyonHandle, steer: number, throttle: number, tour: boolean) {
    if (this.t >= finish || this.moored) return;
    const { t, offset } = this;
    const row = canyon.sampleAt(t),
      width = row.halfWidth;
    const bank = offset / width;
    const { channel, main, rapid } = flowAt(t);
    const approach = M.smoothstep(t, 0.815, finish);
    const m = t * canyon.totalLengthM;
    const entry = M.smoothstep(m, 62, 74) * (1 - M.smoothstep(m, 101, 113));
    // 入岛时只判定一次，避免在岛上换道。迟到或松手默认走宽水道。
    if (!this.side && m >= fork.start - 4 && m <= fork.end + 2) this.side = offset < -1.2 ? -1 : 1;
    if (m > fork.end + 2) this.side = 0;
    const side = this.side || (offset < -1.2 && !tour ? -1 : 1);
    const lane = side < 0 ? -4 : 4.25;
    const goal = M.lerp(channel * width * 0.6, lane, entry);
    const helm = tour ? M.clamp((goal - offset) * 0.59 - this.lateral * 0.55, -1, 1) : steer;
    const thrust = tour ? 0 : throttle;
    const current = M.lerp(
      main * (1 - 0.74 * Math.min(1, (bank - channel) ** 2 * 1.38)),
      side < 0 ? 2.85 : 1.04,
      entry
    );
    this.spin += dt * (helm * 3.22 - this.yaw * 6.2 - this.spin * 3.47);
    this.yaw = M.clamp(this.yaw + this.spin * dt, -0.65, 0.65) * (1 - approach * dt * 4);
    const target = Math.max(0, current + thrust * 0.83 * Math.cos(this.yaw));
    this.speed = M.damp(this.speed, target, thrust < 0 ? 2.8 : 1.28, dt);
    const sweep = M.lerp((channel - bank) * (0.34 + rapid * 0.64), (lane - offset) * 0.68, entry);
    this.lateral = M.damp(
      this.lateral,
      sweep + Math.sin(this.yaw) * (this.speed + 1.15) + helm * 0.53,
      2.8,
      dt
    );
    this.t = Math.min(finish, t + (this.speed * dt) / canyon.totalLengthM);
    this.offset += this.lateral * dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (const d of [-1.35, 0, 1.35]) {
      const probe = canyon.sampleAt(this.t + d / canyon.totalLengthM);
      const limit = Math.min(
        probe.halfWidth - (d === 0 ? 2.42 : 2.05),
        1.27 + 4 * M.smoothstep(t, launch, 0.09) + 2 * entry
      );
      const x = this.offset + d * Math.sin(this.yaw);
      if (Math.abs(x) <= limit) continue;
      const side = Math.sign(x);
      this.offset = side * limit - d * Math.sin(this.yaw);
      if (side * this.lateral > 0.19 && !this.cooldown && !approach) {
        this.collisions++;
        this.cooldown = 1.1;
        this.speed *= 0.83;
        this.spin -= side * 0.88;
      }
      if (side * this.lateral > 0) this.lateral *= -0.23;
    }
    const cap = (3.5 + 3.4 * entry) * (1 - approach);
    this.offset = M.clamp(this.offset, -cap, cap);
    if (this.side) {
      const distance = this.t * canyon.totalLengthM;
      const edge = 3.2 * splitAt(distance + (distance < (fork.start + fork.end) / 2 ? 2 : -2));
      if (this.side * this.offset < edge && edge > 0) {
        this.offset = this.side * edge;
        if (this.side * this.lateral < -0.19 && !this.cooldown) {
          this.collisions++;
          this.cooldown = 1.1;
          this.speed *= 0.83;
          this.spin += this.side * 0.88;
        }
        this.lateral = this.side * Math.abs(this.lateral) * 0.23;
      }
    }
    if (this.inBay && thrust < -0.5 && this.speed < 0.63 && offset > 0.5) this.moored = true;
    if (this.t >= finish || this.moored) this.speed = this.lateral = 0;
  }
}
