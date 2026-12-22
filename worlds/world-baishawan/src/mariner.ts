import { Group, MathUtils, Object3D, Quaternion, Vector3 } from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { Climate } from './climate';
import { layout } from './circuit';
import { seaLevel } from './survey';

const { clamp, damp, smoothstep } = MathUtils;
const { sin, cos } = Math;

// 保留原服装骨架的扭转方向。动作以角色局部坐标描述，男女骨长由实际模型决定。
export function mariner(model: Group) {
  const bones = new Map<string, Object3D>();
  const rest = new Map<Object3D, Quaternion>();
  // 水面没有地面接触阴影，暂时省下逐件服装的阴影贴图绘制。
  const casters: Object3D[] = [];
  model.traverse((node) => {
    if (node.castShadow) {
      casters.push(node);
      node.castShadow = false;
    }
    if (node.type !== 'Bone' || bones.has(node.name)) return;
    bones.set(node.name, node);
    rest.set(node, node.quaternion.clone());
  });
  const vector = new Vector3(),
    target = new Vector3();
  const orientation = new Quaternion(),
    delta = new Quaternion(),
    parent = new Quaternion();
  const local = new Quaternion();
  function aim(name: string, x: number, y: number, z: number) {
    const bone = bones.get(name);
    const child = bone?.children[0];
    if (!bone?.parent || !child) return;
    bone.parent.getWorldQuaternion(parent);
    orientation.multiplyQuaternions(parent, rest.get(bone)!);
    vector.copy(child.position).normalize().applyQuaternion(orientation);
    target.set(x, y, z).normalize().applyQuaternion(local);
    delta.setFromUnitVectors(vector, target);
    bone.quaternion.copy(parent.invert()).multiply(delta).multiply(orientation);
  }
  const neck = bones.get('Neck');
  return {
    pose(kind: 'swim' | 'fly' | 'boat', phase: number, effort: number, tilt = 0, reach = 0) {
      model.getWorldQuaternion(local);
      if (neck) {
        neck.quaternion.copy(rest.get(neck)!);
        if (kind === 'swim')
          neck.rotateOnWorldAxis(
            vector
              .set(1, 0, 0)
              .applyQuaternion(neck.parent!.getWorldQuaternion(parent).invert().multiply(local)),
            effort * 0.86,
          );
      }
      for (const side of [-1, 1]) {
        const suffix = side < 0 ? 'L' : 'R';
        const upper = 'UpperArm' + suffix,
          lower = 'LowerArm' + suffix;
        const thigh = 'UpperLeg' + suffix,
          knee = 'LowerLeg' + suffix;
        if (kind === 'swim') {
          const wave = sin(phase) * side,
            pull = cos(phase) * side;
          const kick = sin(phase * 2) * side;
          aim(
            upper,
            side * (0.87 - 0.54 * effort),
            pull * effort - 0.45 * (1 - effort),
            wave * effort - 0.17,
          );
          aim(
            lower,
            side * (0.48 - 0.31 * effort),
            pull * effort + 0.24 * (1 - effort),
            wave * effort - 0.68,
          );
          aim(thigh, side * 0.18, -1, kick * 0.34 - 0.24 * (1 - effort));
          aim(knee, side * 0.07, -1, kick * 0.31 + 0.27);
        } else if (kind === 'boat') {
          aim(thigh, side * 0.08, 0.23, -1);
          aim(knee, -side * 0.1, -0.43, -1);
          // 手肘在桨轴后侧，双腕随轴的横滚及前伸同步。
          aim(upper, side * 0.12, -0.155 + side * tilt * 0.14, -0.077 + side * reach * 0.12);
          aim(lower, side * 0.04, 0.014 + side * tilt * 0.15, -0.205 + side * reach * 0.15);
        } else {
          aim(upper, side * (0.55 + effort), -0.68 + effort * 0.66 + tilt * side, 0.12);
          aim(lower, side * 0.74, -0.28 + tilt * side, -0.66);
          aim(thigh, side * 0.11, -1, -0.12 - effort * 0.26);
          aim(knee, 0, -1, 0.18 + effort * 0.28);
        }
      }
    },
    restore() {
      for (const node of casters) node.castShadow = true;
      for (const [bone, q] of rest) bone.quaternion.copy(q);
    },
  };
}

export function angleDelta(angle: number) {
  return Math.atan2(sin(angle), cos(angle));
}

// 枢轴、镜头均在水面以上。桥下同时检查人物和镜头所在的断面。
export function waterCamera(ctx: WorldRuntimeContext, climate: Climate) {
  const wanted = new Vector3(),
    focus = new Vector3(),
    look = new Vector3();
  let fresh = true;
  let lift = 1;
  return {
    look,
    reset() {
      fresh = true;
      lift = 1;
    },
    follow(
      dt: number,
      x: number,
      z: number,
      yaw: number,
      mode: 'swim' | 'boat' | 'fly',
      height = 0,
      low = false,
    ) {
      const { camera, physics } = ctx;
      const level = seaLevel + climate.uniforms.flood.value;
      const boat = mode === 'boat',
        fly = mode === 'fly';
      const orbit = ctx.getCameraState();
      const radius = (boat ? 6 : fly ? 8.3 + height * 0.78 : 4.35) * clamp(orbit.zoom, 0.78, 1.35);
      const dx = sin(yaw),
        dz = cos(yaw);
      const pitch = boat ? 0.36 : fly ? 0.255 : clamp(orbit.pitch, 0.12, 0.78);
      lift = damp(lift, low ? 0 : 1, 7, dt);
      const targetY = level + (boat ? 0.71 : fly ? height * 0.46 + 0.65 : 0.32);
      const cameraY = level + MathUtils.lerp(1.18, targetY - level + radius * sin(pitch), lift);
      const pivot: Vec3Tuple = [x, targetY, z];
      wanted.set(x + dx * radius * cos(pitch), cameraY, z + dz * radius * cos(pitch));
      focus.set(x - dx * (boat ? 2.6 : 1), targetY, z - dz * (boat ? 2.6 : 1));
      if (fresh) {
        look.copy(focus);
        if (mode !== 'swim') camera.position.copy(wanted);
        fresh = false;
      }
      camera.position.lerp(wanted, 1 - Math.exp(-13 * dt));
      look.lerp(focus, 1 - Math.exp(-17 * dt));
      const hit = physics.castCameraRay(pivot, camera.position.toArray());
      if (hit !== null) {
        wanted.set(...pivot);
        camera.position
          .sub(wanted)
          .setLength(Math.max(0.15, hit - 0.28))
          .add(wanted);
      }
      camera.lookAt(look);
    },
  };
}

export function boundary(x: number, z: number) {
  return Math.min(layout.seaLimit[0] - Math.abs(x), layout.seaLimit[1] + z);
}
export function seaward(v: number, remaining: number) {
  return v * clamp(remaining / 12, 0, 1);
}

// 只复用确认空旷的包络。活动区的固定障碍不移动，浮排和停艇只上下起伏。
// 扩宽垂直范围以覆盖潮差。包络碰到障碍时仍逐段检测实际轮廓。
export function openWater(ctx: WorldRuntimeContext, radius: number, bottom: number, top: number) {
  let centerX = Infinity,
    centerZ = Infinity;
  let retryX = Infinity,
    retryZ = Infinity;
  return (x: number, z: number) => {
    if (Math.hypot(x - centerX, z - centerZ) < 0.7) return true;
    if (Math.hypot(x - retryX, z - retryZ) < 0.24) return false;
    if (ctx.physics.overlapsColumn(x, z, bottom - 0.53, top + 0.53, radius + 0.71)) {
      retryX = x;
      retryZ = z;
      return false;
    }
    centerX = x;
    centerZ = z;
    return true;
  };
}

export function swimmer(ctx: WorldRuntimeContext, climate: Climate) {
  let phase = 0,
    effort = 0,
    vx = 0,
    vz = 0,
    level = 0,
    yaw = 0;
  const shift = new Vector3();
  const { player, physics } = ctx;
  const clear = openWater(ctx, 0.68, seaLevel - 0.34, seaLevel + 0.86);
  function obstructed(x: number, z: number) {
    // 波峰会把已贴着礁壁的胶囊压进斜面。用全潮段的固定包络，
    // 浮力只改变身体高度，反向离开时不受下一帧波谷影响。
    return !clear(x, z) && physics.overlapsColumn(x, z, seaLevel - 0.34, seaLevel + 0.86, 0.68);
  }
  return {
    begin() {
      vx = vz = effort = phase = 0;
      yaw = player.getYaw();
      const { x, z } = player.root.position;
      level = climate.heightAt(x, z);
    },
    move(dt: number, rig: ReturnType<typeof mariner>, model: Group, floor: number) {
      const { steer, throttle, boost } = ctx.getInputState();
      const orbit = ctx.getCameraState().yaw;
      const root = player.root;
      // 根节点绕肩下旋转，水平坐标始终取胸口在水面的投影。
      let { x, z } = root.position;
      const targetSpeed = (boost ? 4.35 : 2.82) / Math.max(1, Math.hypot(steer, throttle));
      vx = damp(vx, (steer * cos(orbit) - throttle * sin(orbit)) * targetSpeed, 5.8, dt);
      vz = damp(vz, (-throttle * cos(orbit) - steer * sin(orbit)) * targetSpeed, 5.8, dt);
      const dx = dt * (vx * x > 0 ? seaward(vx, layout.seaLimit[0] - Math.abs(x)) : vx);
      const dz = dt * (vz < 0 ? seaward(vz, layout.seaLimit[1] + z) : vz);
      // 从桥沿落水时可能已在碰撞余量内，允许沿空旷方向退出。
      const embedded = obstructed(x, z);
      const canX = !obstructed(x + dx, z) || (embedded && !obstructed(x + Math.sign(dx) * 0.48, z));
      if (canX) x += dx;
      const canZ = !obstructed(x, z + dz) || (embedded && !obstructed(x, z + Math.sign(dz) * 0.48));
      if (canZ) z += dz;
      const speed = Math.hypot(canX ? dx : 0, canZ ? dz : 0) / Math.max(0.001, dt);
      if (speed > 0.15) yaw += angleDelta(Math.atan2(-vx, -vz) - yaw) * (1 - Math.exp(-11 * dt));
      level = damp(level, climate.heightAt(x, z), 10, dt);
      effort = damp(effort, smoothstep(speed, 0.05, 2.55), 6, dt);
      phase += dt * (3.1 + effort * 3.25);
      const draft = clamp(level - floor, 0.85, 1.18);
      root.position.set(x, level - draft + 0.028 * sin(phase * 2), z);
      root.rotation.set(0, yaw, 0);
      model.rotation.set(-1.27 * effort, 0, 0.16 * sin(phase) * effort, 'XZY');
      model.position.copy(shift.set(0, -1.388, -0.09).applyQuaternion(model.quaternion));
      model.position.y += draft;
      rig.pose('swim', phase, effort);
      return { x, z, speed, yaw, phase, level };
    },
  };
}
