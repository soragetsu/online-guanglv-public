import type { Ground } from './terrain';
import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { Surface } from './jet';
import { Shapes } from './geometry';
import { type WaterHouseRoom, roomX, roomZ } from './water-house';

// 按吻端、鳃盖、腹部、尾柄放样，背部色带延伸到侧面，俯视也能辨认。
function reefFish(ctx: WorldRuntimeContext, kind: number) {
  const body = new Shapes();
  const [back, band, fin] = [
    [0xed721d, 0xffefd2, 0xffb332],
    [0x196a9e, 0x42cfda, 0xffda49],
    [0xffca3c, 0x37435d, 0xff8b2d],
  ][kind];
  const rings = [
    [0.19, 0.006],
    [0.16, 0.038],
    [0.11, 0.058],
    [0.084, 0.064],
    [0.047, 0.069],
    [-0.03, 0.068],
    [-0.063, 0.058],
    [-0.11, 0.038],
    [-0.135, 0.024],
    [-0.16, 0.014],
  ];
  const point = (i: number, j: number): Vec3Tuple => {
    const [x, r] = rings[i],
      a = (j * Math.PI) / 6;
    return [x, Math.cos(a) * r * 1.47, Math.sin(a) * r];
  };
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < 12; j++) {
      const stripe = kind === 1 ? i === 3 || i === 6 : i === 2 || i === 5 || i === 7;
      const color = stripe ? band : j >= 4 && j <= 7 ? 0xffdfb0 : back;
      body.quad(point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), color);
    }
  }
  for (const s of [-1, 1]) {
    body.solid(new THREE.SphereGeometry(0.017, 8, 6), [0.123, 0.027, s * 0.047], 0xffedb7);
    body.solid(new THREE.SphereGeometry(0.012, 8, 6), [0.125, 0.036, s * 0.053], 0x0e192c);
    body.triangle([0.04, 0, s * 0.052], [-0.067, -0.013, s * 0.109], [-0.023, 0.02, s * 0.051], fin);
    body.triangle([-0.15, 0, 0], [-0.255, s * 0.093, s * 0.033], [-0.218, 0, 0], fin);
    body.triangle([-0.15, 0.012 * s, 0], [-0.25, s * 0.076, 0], [-0.21, 0, 0], fin);
  }
  body.triangle([0.061, 0.071, 0], [-0.067, 0.136, 0], [-0.118, 0.04, 0], fin);
  // 沿用已加载的顶点色材质，仅在近景更新尾柄和尾鳍，避免进房时首次编译独立程序。
  const mesh = body.mount(ctx, '观鱼窗·礁鱼', false, true);
  const vertices = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const tint = mesh.geometry.getAttribute('color');
  const tail: { i: number; x: number; z: number; weight: number }[] = [];
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const brightness = 0.68 + 1.75 * vertices.getY(i);
    tint.setXYZ(i, tint.getX(i) * brightness, tint.getY(i) * brightness, tint.getZ(i) * brightness);
    if (x < -0.01) tail.push({ i, x, z: vertices.getZ(i), weight: THREE.MathUtils.smoothstep(-x, 0.01, 0.25) });
  }
  vertices.setUsage(THREE.DynamicDrawUsage);
  let phase = kind * 2;
  function swim(dt: number, speed: number, daylight: number) {
    phase += dt * (6 + speed * 12);
    for (const { i, x, z, weight } of tail) vertices.setZ(i, z + Math.sin(phase + x * 13) * 0.074 * weight);
    vertices.needsUpdate = true;
    mesh.material.color.setScalar(0.22 + daylight * 0.96);
  }
  return { mesh, swim };
}

function garden(ctx: WorldRuntimeContext, ground: Ground, room: Pick<WaterHouseRoom,'x'|'z'>) {
  const reef = new Shapes();
  let seed = 286;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 67; i++) {
    const a = random() * Math.PI * 2;
    const r = 1.18 + random() * 1.61 + 0.26 * Math.cos(3 * a);
    const x = room.x + Math.cos(a) * r,
      z = room.z + 1.4 + Math.sin(a) * r;
    const y = ground(x, z);
    const size = 0.035 + random() ** 3 * 0.125;
    reef.mound([x, y, z], [size * 1.3, size * 0.9, size], [0x827b63, 0xd7c4a1, 0xb19673, 0x6e7a67][i % 4], a);
    if (i % 3 === 0) {
      for (let j = 0; j < 8; j++) {
        const t = j * 2.4;
        reef.triangle(
          [x - 0.022, y, z],
          [x + 0.023, y, z + 0.02],
          [x + 0.16 * Math.cos(t), y + 0.1 + 0.32 * random(), z + 0.15 * Math.sin(t)],
          j % 2 ? 0x307c5e : 0x8eaf50,
        );
      }
    } else if (i % 5 === 0) {
      for (let j = 0; j < 8; j++) {
        const h = 0.08 + random() * 0.18;
        reef.column(
          [x + 0.12 * Math.sin(j * 2.4), y + h / 2, z + 0.12 * Math.cos(j * 2.4)],
          0.028,
          0.044,
          h,
          i % 2 ? 0xf78a5f : 0xffc16a,
          6,
        );
      }
    }
  }
  for (let i = 0; i < 95; i++) {
    const r = 0.008 + random() * 0.024;
    const x = room.x + random() * 5 - 2.5,
      z = room.z + 1.4 + random() * 5 - 2.5;
    reef.mound([x, ground(x, z), z], [r * 1.6, r * 0.5, r], i % 2 ? 0xf1dec2 : 0xc0a37b, i);
  }
  return reef.mount(ctx, '观鱼窗·碎珊瑚与海草', false, true);
}

export function shoal(ctx: WorldRuntimeContext, height: Surface, ground: Ground, room: Pick<WaterHouseRoom,'x'|'z'> = { x: roomX, z: roomZ }) {
  const reef = garden(ctx, ground, room);
  // 海床投影复用一个实例批次，游鱼深浅不同，影子沿沙面移动。
  const shadow = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 16),
    new THREE.MeshBasicMaterial({ color: 0x114b4b, transparent: true, opacity: 0.19, depthWrite: false }),
    7,
  );
  shadow.renderOrder = -2;
  shadow.frustumCulled = false;
  ctx.scene.add(shadow);
  const pose = new THREE.Object3D();
  const fish = Array.from({ length: 7 }, (_, i) => {
    const { mesh, swim } = reefFish(ctx, i % 3);
    mesh.scale.setScalar(0.9 + (i % 4) * 0.12);
    const a = i * 2.4;
    return {
      mesh,
      swim,
      x: Math.cos(a) * 1.2,
      z: Math.sin(a) * 1.2,
      yaw: a,
      speed: 0.22 + 0.048 * (i % 4),
    };
  });
  let time = 0,
    spread = 1.55;
  return (dt: number, near: boolean, still: boolean) => {
    shadow.visible = reef.visible = near;
    for (const f of fish) f.mesh.visible = near;
    if (!near) return;
    const step = Math.min(dt, 0.08);
    time += step;
    spread = THREE.MathUtils.damp(spread, still ? 1.01 : 1.8, still ? 0.9 : 3, step);
    const daylight = 1 - ctx.getEnvironmentSnapshot().nightFactor;
    reef.material.color.setScalar(0.18 + 0.59 * daylight);
    const surface = height(room.x, room.z + 1.4);
    for (const [i, f] of fish.entries()) {
      // 两组错时横穿玻璃，接近时向两侧让行，转向角速度有限。
      const t = time * (0.34 + 0.022 * i) + i * 1.94;
      const targetX = spread * (1.15 * Math.sin(t) + 0.28 * Math.sin(2.2 * t));
      const targetZ = spread * ((i % 2 ? 0.46 : -0.46) + 0.54 * Math.cos(t * 1.41 + i));
      let dx = targetX - f.x,
        dz = targetZ - f.z;
      for (const other of fish) {
        if (f === other) continue;
        const x = f.x - other.x,
          z = f.z - other.z;
        const d = Math.hypot(x, z);
        if (d < 0.66) {
          const repel = ((0.66 - d) * 6) / Math.max(0.01, d);
          dx += x * repel;
          dz += z * repel;
        }
      }
      const turn = Math.atan2(-dz, dx) - f.yaw;
      f.yaw += THREE.MathUtils.clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -step * 3, step * 3);
      const speed = f.speed * (still ? 1 : 1.63) * (1 + 0.24 * Math.sin(t * 3));
      f.x += Math.cos(f.yaw) * speed * step;
      f.z -= Math.sin(f.yaw) * speed * step;

      // 近距离会车时保留最小间隔，避免两个轮廓叠在一起。
      for (const other of fish) {
        if (other === f) continue;
        const x = f.x - other.x,
          z = f.z - other.z,
          d = Math.hypot(x, z);
        if (d > 0 && d < 0.43) {
          f.x += (x * (0.43 - d)) / d;
          f.z += (z * (0.43 - d)) / d;
        }
      }
      f.swim(step, speed, daylight);
      f.mesh.position.set(room.x + f.x, surface - 0.23 - 0.105 * (i % 3) + 0.045 * Math.sin(t * 2), room.z + 1.4 + f.z);
      f.mesh.rotation.set(0.18 * Math.sin(t * 3), f.yaw, 0.05 * Math.cos(t * 2), 'YXZ');
      const px = f.mesh.position.x + 0.13,
        pz = f.mesh.position.z + 0.19;
      pose.position.set(px, ground(px, pz) + 0.019, pz);
      pose.rotation.set(-Math.PI / 2, f.yaw, 0, 'YXZ');
      pose.scale.set(0.18 * f.mesh.scale.x, 0.065 * f.mesh.scale.x, 1);
      pose.updateMatrix();
      shadow.setMatrixAt(i, pose.matrix);
    }
    shadow.instanceMatrix.needsUpdate = true;
  };
}
