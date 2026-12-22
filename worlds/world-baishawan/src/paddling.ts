import * as THREE from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Batch, Finish, sides, ivory, iron, type Point } from './craft';
import type { Climate } from './climate';
import { vest, type FinishSet, type Foam } from './whitewater';
import { mariner, openWater, angleDelta, seaward } from './mariner';
import { layout } from './circuit';
import channel from './channel.json';
import { seaLevel } from './survey';
import pier from './pier.json';

const { sin, cos, PI, hypot } = Math;
const { clamp, damp, smoothstep } = THREE.MathUtils;
const route = channel.map(([x, y]) => ({ x, z: -y }));

function kayak(ctx: WorldRuntimeContext, looks: FinishSet) {
  const b = new Batch(ctx);
  function hull(u: number, v: number, trim = 0): Point {
    const edge = Math.pow(Math.max(0.0004, sin(PI * u)), 0.67);
    const a = 2 * PI * v;
    return [
      (0.443 * edge + trim) * sin(a),
      0.032 + 0.222 * (1 - edge) + (0.116 + 0.119 * edge + trim) * cos(a),
      4.48 * (u - 0.5),
    ];
  }
  b.surface(60, 28, hull, 0xffb923, Finish.Linen);
  for (const side of sides) {
    b.surface(60, 6, (u, v) => hull(u, side * (0.19 + 0.105 * v), 0.003), 0xe74613, Finish.Linen);
    b.surface(60, 3, (u, v) => hull(u, side * (0.283 + 0.04 * v), 0.006), iron, Finish.Brass);
    b.surface(60, 3, (u, v) => hull(u, side * (0.34 + 0.015 * v), 0.005), ivory, Finish.Linen);
    for (const end of sides) {
      const loop = (v: number): Point => hull(0.5 + end * (0.296 + v * 0.163), side * 0.14, 0.018);
      for (let i = 0; i < 14; i++) b.beam(loop(i / 14), loop((i + 1) / 14), 0.009, iron, Finish.Linen, 6);
      for (let i = 0; i < 3; i++) {
        const t = 0.5 + end * (0.33 + i * 0.035);
        b.beam(
          hull(t, side * 0.096, 0.046),
          hull(t + end * 0.035, -side * 0.096, 0.046),
          0.01,
          iron,
          Finish.Linen,
          6,
        );
      }
    }
    const seat = side * 0.66;
    b.surface(
      40,
      10,
      (u, v) => [0.302 * cos(u * PI * 2) * v, 0.29 - 0.067 * v * v, seat + 0.621 * sin(u * PI * 2) * v],
      0x153741,
      Finish.Linen,
    );
    b.surface(
      20,
      8,
      (u, v) => [
        (u - 0.5) * 0.445,
        0.25 + v * (0.233 + 0.065 * sin(PI * u)),
        seat + 0.126 + 0.084 * v + 0.079 * sin(PI * u),
      ],
      iron,
      Finish.Linen,
    );
  }
  return b.mount('听海双座巡游艇', looks.solid, false);
}

function paddle(ctx: WorldRuntimeContext, looks: FinishSet) {
  const b = new Batch(ctx);
  b.beam([-0.92, 0, 0], [0.92, 0, 0], 0.018, iron, Finish.Brass, 12);
  for (const side of sides) {
    b.beam([0.194 * side, 0, 0], [0.34 * side, 0, 0], 0.022, ivory, Finish.Linen, 12);
    b.beam([0.66 * side, 0, 0], [0.682 * side, 0, 0], 0.041, iron, Finish.Brass, 12);
    b.surface(
      22,
      14,
      (u, v) => {
        const width = 0.108 * Math.pow(Math.max(0, sin(PI * u)), 0.52) * (0.75 + 0.32 * u);
        const y = 2 * v - 1;
        return [side * (0.787 + 0.46 * u), y * width, 0.036 * y * y + 0.05 * u * u];
      },
      0x0fdbcc,
      Finish.Linen,
    );
    b.beam([0.81 * side, 0, 0], [1.16 * side, 0, 0.03], 0.012, ivory, Finish.Brass, 8);
  }
  return b.mount('碳纤维双叶桨', looks.solid, false, false);
}

export function paddling(ctx: WorldRuntimeContext, climate: Climate, looks: FinishSet, foam: Foam) {
  const boat = kayak(ctx, looks);
  const seats = sides.map(() => ({ jacket: vest(ctx, looks), shaft: paddle(ctx, looks) }));
  const gateBatch = new Batch(ctx);
  for (const side of sides) {
    gateBatch.turn(
      [side * 2.72, 0, 0],
      [
        [0.184, -0.06],
        [0.206, 0.15],
        [0.14, 0.39],
        [0.072, 0.49],
        [0, 0.49],
      ],
      0xff4818,
      Finish.Linen,
    );
    gateBatch.turn(
      [side * 2.72, 0, 0],
      [
        [0.184, 0.232],
        [0.165, 0.312],
      ],
      ivory,
      Finish.Lamp,
    );
  }
  const gate = gateBatch.mount('穿桥计时门', looks.solid, false, false);
  let partner: THREE.Group | undefined;
  let mate: ReturnType<typeof mariner> | undefined;
  let mode = 0,
    x = 0,
    z = 0,
    yaw = 0,
    speed = 0,
    turn = 0,
    clock = 0,
    elapsed = 0,
    progress = 0;
  let phase = 0,
    side = 1,
    cycles = 0,
    warning = '',
    notice = 0,
    stroke = 0,
    distance = 0,
    paired = 0;
  let low = 0,
    port = 0,
    starboard = 0;
  const gates = [36, 82, 118, 154, 191, 225, 259, 295, 338, 380, 420];
  let target = 0;
  const offset = new THREE.Vector3();
  function hide() {
    gate.visible = boat.visible = false;
    for (const { shaft, jacket } of seats) shaft.visible = jacket.visible = false;
    if (partner) partner.visible = false;
  }
  hide();
  // 首尾收尖，中段按两支桨的实际轴心和整支桨的回转半径留空。
  const sections = [
    { along: -1.69, radius: 0.62, high: 0.49 },
    { along: -0.98, radius: 1.33, high: 1.72 },
    { along: 0.34, radius: 1.33, high: 1.72 },
    { along: 1.45, radius: 0.86, high: 0.66 },
  ];
  const clear = openWater(ctx, 2.32, seaLevel - 0.57, seaLevel + 1.9);
  function blocked(px: number, pz: number, angle: number, level: number) {
    if (clear(px, pz)) return false;
    for (const { along, radius, high } of sections) {
      const cx = px + sin(angle) * along;
      const cz = pz + cos(angle) * along;
      if (ctx.physics.overlapsColumn(cx, cz, level - 0.25, level + high, radius)) return true;
    }
    return false;
  }
  function say(text: string) {
    warning = text;
    notice = 1.35;
  }
  function rider(
    index: number,
    root: THREE.Group,
    rig: ReturnType<typeof mariner>,
    angle: number,
    reach: number,
  ) {
    const seat = seats[index];
    const local = (px: number, py: number, pz: number) =>
      offset.set(px, py, pz).applyQuaternion(boat.quaternion).add(boat.position);
    const base = index === 0 ? -0.66 : 0.66;
    root.position.copy(local(-0.024, -0.561, base - 0.1));
    root.quaternion.copy(boat.quaternion);
    rig.pose('boat', phase, 0, angle, reach);
    seat.jacket.position.copy(root.position);
    seat.jacket.quaternion.copy(root.quaternion);
    const shaft = seat.shaft;
    shaft.position.copy(local(0, 0.693, base - 0.32));
    shaft.quaternion.copy(root.quaternion);
    shaft.rotateY(-reach);
    shaft.rotateZ(angle);
  }
  return {
    hide,
    dispose() {
      // 同伴只借用玩家材质与网格，不把它们交给离场释放逻辑。
      partner?.removeFromParent();
      partner?.traverse((node) => {
        if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
      });
    },
    begin(choice: number, model: THREE.Group) {
      hide();
      mode = choice;
      x = -19.45;
      z = -17;
      yaw = PI / 2;
      speed = turn = 0;
      clock = elapsed = notice = 0;
      progress = distance = target = 0;
      phase = cycles = stroke = paired = 0;
      low = port = starboard = 0;
      side = 1;
      boat.visible = seats[0].shaft.visible = seats[0].jacket.visible = true;
      if (mode === 3) {
        if (!partner) {
          partner = clone(model) as THREE.Group;
          partner.name = '湾岸·同舟桨手';
          ctx.scene.add(partner);
          mate = mariner(partner);
        }
        partner.visible = seats[1].shaft.visible = seats[1].jacket.visible = true;
      }
    },
    tick(dt: number, keys: Set<string>, rig: ReturnType<typeof mariner>) {
      clock += dt;
      notice -= dt;
      const tandem = mode === 3;
      const racing = mode !== 1;
      const level = seaLevel + climate.uniforms.flood.value;
      const left = keys.has('KeyA'),
        right = keys.has(tandem ? 'KeyL' : 'KeyD');
      const brake = keys.has('KeyS');
      const drive = !tandem && keys.has('KeyW');
      const moving = drive || left || right || brake;
      if (moving || cycles > 0) elapsed += dt;
      // 实际穿越每对浮标，不能通过路线自交处抄近路。
      const next = gates[target] ?? 420;
      let near = Infinity;
      for (let i = Math.max(0, progress - 12); i <= Math.min(next, progress + 20); i++) {
        const d = hypot(x - route[i].x, z - route[i].z);
        if (d < near) {
          near = d;
          progress = i;
        }
      }
      const marker = route[next];
      const before = route[next - 2];
      gate.visible = racing;
      gate.position.set(marker.x, level, marker.z);
      gate.rotation.y = Math.atan2(before.x - marker.x, before.z - marker.z);
      if (racing && hypot(x - marker.x, z - marker.z) < 2.7 && target < gates.length) {
        target++;
        say(next === 82 || next === 338 ? '穿桥成功' : '通过第 ' + target + ' 道门');
      }
      const bridgeDistance = hypot(x + 54.005, z + 33.563);
      let gap = Infinity;
      if (x < -24)
        for (let i = 0; i < pier.bridge.length; i += 4) {
          const [px, py] = pier.bridge[i];
          gap = Math.min(gap, hypot(x - px, z + py));
        }
      low = damp(low, 1 - smoothstep(gap, 5, 10), 8, dt);
      const cadence = 0.54 + low * 0.14;
      stroke -= dt;
      if (moving && stroke <= 0) {
        ctx.audio.playPaddleSplash(brake ? .25 : .45);
        side = left !== right ? (left ? -1 : 1) : -side;
        if (left && right && tandem) paired++;
        const power = tandem ? (left && right ? 1.24 : 0.65) : drive ? 1 : 0.78;
        speed += brake ? (speed > 0 ? -1.92 : -0.61) : power * 1.22;
        cycles++;
        stroke = cadence;
        if (tandem) {
          if (left) port = clock;
          if (right) starboard = clock;
        }
      }
      phase = clamp(1 - stroke / cadence, 0, 1) * PI;
      const want = Number(right) - Number(left);
      const ahead = route[Math.min(next, progress + 10)];
      const bearing = Math.atan2(x - ahead.x, z - ahead.z);
      const delta = angleDelta(bearing - yaw);
      const guide = racing && near < 4.5 && !want && moving && !brake ? clamp(delta * 2.75, -0.94, 0.94) : 0;
      turn = damp(turn, want * 1.22 + guide, 5, dt);
      speed = clamp(speed * Math.exp(-dt * 0.46), -1.85, 4.54 - low * 1.99);
      const angle = yaw + turn * dt;
      if (Math.abs(turn) > 0.0001 && !blocked(x, z, angle, level)) yaw = angle;
      const dx = -sin(yaw) * speed * dt,
        dz = -cos(yaw) * speed * dt;
      const nx = x + (x * dx > 0 ? seaward(dx, layout.seaLimit[0] - 3 - Math.abs(x)) : dx);
      const nz = z + (dz < 0 ? seaward(dz, z + layout.seaLimit[1] - 3) : dz);
      if (!blocked(nx, nz, yaw, level)) {
        distance += hypot(nx - x, nz - z);
        x = nx;
        z = nz;
      } else {
        speed *= -0.24;
        say('碰到障碍 · 倒桨再转向');
      }
      const water = climate.heightAt(x, z);
      const slope = climate.heightAt(x - sin(yaw), z - cos(yaw)) - water;
      boat.position.set(x, water + 0.014 * sin(clock * 3.1), z);
      boat.rotation.set(slope * 0.65, yaw, 0.034 * sin(clock * 2.22) + turn * 0.05, 'YXZ');
      const swing = 0.74 * (1 - low * 0.83);
      const pull = sin(phase) * swing;
      const reach = -side * cos(phase) * sin(phase) * 0.86;
      rider(0, ctx.player.root, rig, tandem ? (clock - port < cadence ? pull : 0) : -side * pull, reach);
      if (tandem && partner && mate) rider(1, partner, mate, clock - starboard < cadence ? -pull : 0, -reach);
      if (dt > 0 && Math.abs(speed) > 0.21) {
        for (const sign of sides) {
          if (pull > 0.44 && (sign === side || (tandem && left && right))) {
            offset
              .set(sign * 1.01, 0, (tandem && sign === 1 ? 0.66 : -0.66) - 0.22)
              .applyQuaternion(boat.quaternion)
              .add(boat.position);
            foam.splash(offset.x, offset.z, 1.1, 3);
          }
          offset
            .set(sign * 0.28, 0, 1.74)
            .applyQuaternion(boat.quaternion)
            .add(boat.position);
          foam.splash(offset.x, offset.z, 0.38, 1);
        }
        foam.wake(x, z, yaw, Math.abs(speed));
      }
      const title =
        (racing
          ? target + '/' + gates.length + ' 门　' + elapsed.toFixed(1) + ' 秒'
          : distance.toFixed(0) + ' 米') +
        '　' +
        Math.abs(speed).toFixed(1) +
        ' 米/秒';
      let tip = racing ? '交替划桨，穿过橙色浮标' : '交替划桨 · 松开滑行，倒桨制动';
      if (tandem) tip = '同舟 ' + paired + ' 次 · 两人同时发力直行';
      if (racing && (near > 3.7 || Math.abs(delta) > 0.65))
        tip =
          '偏航 · ' +
          (delta > 0 ? '向左，用右桨' : '向右，用左桨') +
          '　距门 ' +
          Math.ceil(hypot(x - marker.x, z - marker.z)) +
          ' 米';
      if (low > 0.1) tip = bridgeDistance < 12 ? '桥下收桨 · 低速通行' : '桥侧慢行 · 留意桥桩';
      if (notice > 0) tip = warning;
      const done = racing && (target === gates.length || elapsed >= 150);
      const summary =
        (target === gates.length
          ? '抵达码头'
          : racing
            ? elapsed >= 150
              ? '时间到'
              : target + '/11 门'
            : '自由划行') +
        ' · ' +
        elapsed.toFixed(1) +
        ' 秒 · ' +
        distance.toFixed(1) +
        ' 米 · ' +
        cycles +
        ' 桨';
      return { x, z, yaw, tip, title, summary, done, low: low > 0.04 };
    },
  };
}
