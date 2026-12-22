const step = 1 / 120;
const clamp = (x: number, limit: number) => Math.max(-limit, Math.min(limit, x));
export const buoys = [[-4, 3], [3, -3], [4, 6], [-3, -7]];
export type Paddle = 'left' | 'right' | 'press';

export class Floating {
  mode: 'free' | 'paper' | 'duck' = 'free';
  time = 0;
  x = 0;
  z = 0;
  yaw = Math.PI / 2;
  depth = 0;
  roll = 0;
  steady = 0;
  finished = false;
  duck = 0;
  remaining = 0;
  streak = 0;
  longest = 0;
  fallen = 0;
  started = false;
  splash = 0;
  private carry = 0;
  private speed = 0;
  private spin = 0;
  private sink = 0;
  private tilt = 0;
  private slide = 0;
  private held = new Set<Paddle>();
  private next = {left: 0, right: 0};

  select(mode: Floating['mode']) {
    this.release();
    this.mode = mode;
    this.speed = this.spin = 0;
    this.tilt = mode === 'paper' ? .44 : 0;
    this.finished = false;
    this.steady = this.duck = this.slide = this.fallen = this.longest = this.streak = 0;
    this.remaining = mode === 'duck' ? 20 : 0;
    this.started = true;
  }

  release() {
    this.held.clear();
    this.sink = this.depth = 0;
  }

  input(key: Paddle, down: boolean) {
    if (!down) {
      this.held.delete(key);
      return;
    }
    if (this.held.has(key)) return;
    this.started = true;
    this.held.add(key);
    if (key !== 'press') this.stroke(key);
  }

  sweep(key: 'left' | 'right') {
    return Math.sin(Math.PI * Math.max(0, this.next[key] - this.time) / .63);
  }

  private stroke(key: 'left' | 'right') {
    if (this.next[key] - this.time > .48) return;
    this.next[key] = this.time + .63;
    const sign = key === 'left' ? 1 : -1;
    this.splash = .24;
    this.speed = Math.min(2.4, this.speed + (this.mode === 'free' ? .86 : .24));
    this.spin += sign * (this.mode === 'free' ? 1.45 : .24);
    this.tilt = clamp(this.tilt + sign * .22, .58);
    this.slide += sign * .095;
  }

  advance(dt: number) {
    this.carry += Math.min(.2, dt);
    while (this.carry + 1e-10 >= step) {
      this.carry -= step;
      this.tick();
    }
  }

  private tick() {
    this.time += step;
    for (const key of ['left', 'right'] as const) {
      if (this.held.has(key) && this.time >= this.next[key]) this.stroke(key);
    }
    const pressing = this.held.has('press');
    this.sink += ((pressing ? .24 : 0) - this.depth) * 54 * step - this.sink * (pressing ? 14 : 5) * step;
    if (this.depth > 0 && this.depth + this.sink * step <= 0 && this.sink < -.4) this.splash = .6;
    this.depth += this.sink * step;
    this.yaw += clamp(this.spin, 2) * step;
    this.spin *= Math.exp(-3 * step);
    this.speed *= Math.exp(-1.13 * step);
    const travel = step * this.speed;
    this.x += travel * Math.sin(this.yaw);
    this.z += travel * Math.cos(this.yaw);
    if (this.mode !== 'free') {
      for (const [x, z] of buoys) {
        const dx = this.x - x, dz = this.z - z;
        const distance = Math.hypot(dx, dz);
        if (distance >= 1 || distance < .0001) continue;
        this.x = x + dx / distance;
        this.z = z + dz / distance;
        this.spin += (dx * Math.cos(this.yaw) > dz * Math.sin(this.yaw) ? 1 : -1) * step * 6;
      }
      this.x = clamp(this.x, 4.35);
      this.z = clamp(this.z, 6.9);
    }

    const wave = .045 * Math.sin(this.time * 2);
    if (this.mode !== 'paper' || this.finished) this.tilt *= Math.exp(-1.7 * step);
    this.roll += (this.tilt + wave - this.roll) * step * 8;
    if (this.mode === 'paper' && !this.finished) {
      this.steady = Math.abs(this.roll) < .13 && this.depth < .06 ? this.steady + step : 0;
      this.finished = this.steady >= 3;
    }
    if (this.remaining <= 0) return;
    this.remaining = Math.max(0, this.remaining - step);
    if (this.fallen > 0) {
      this.fallen -= step;
      if (this.fallen <= 0) this.duck = this.slide = 0;
      return;
    }
    this.streak += step;
    this.longest = Math.max(this.streak, this.longest);
    const swell = .073 * Math.cos(1.45 * this.remaining) + .043 * Math.sin(2.6 * this.remaining);
    this.slide += (this.roll + swell + .74 * this.duck - 1.55 * this.slide) * step;
    this.duck += this.slide * step;
    if (Math.abs(this.duck) > .155 || this.depth > .17) {
      this.streak = 0;
      this.fallen = 1.2;
      this.splash = .55;
    }
  }
}
