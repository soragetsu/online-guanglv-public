import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import { seaLevel as SEA } from './survey';

// 足迹使用实际三角面法向。每枚印迹单独记录淹没和退水。
export function createTracks(ctx: WorldRuntimeContext, heightAt: (x: number, z: number) => number, ground: Ground) {
  const capacity = 320;
  const mesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0xaa825d }), capacity);
  mesh.name = '白沙湾·潮痕';
  mesh.frustumCulled = false;
  mesh.count = 0;
  ctx.scene.add(mesh);
  const spray = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: 0xccffff }), 48);
  spray.name = '白沙湾·踏浪水花';
  spray.frustumCulled = false;
  spray.count = 0;
  ctx.scene.add(spray);
  const drops = Array.from({ length: spray.instanceMatrix.count }, () => ({
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 1,
  }));
  let nextDrop = 0;
  const stamp = new THREE.Object3D();
  const slope = new THREE.Vector3();
  const marks: { x: number; z: number; floor: number; wet: boolean; size: number; matrix: THREE.Matrix4 }[] = [];
  let cursor = 0;
  let lastX = 0;
  let lastZ = 0;
  let foot = 1;
  function add(x: number, z: number, angle: number, tire: boolean) {
    const floor = ground(x, z);
    if (floor > SEA + 1.28 || heightAt(x, z) > floor) return;
    slope.set(ground(x - .5, z) - ground(x + .5, z), 1, ground(x, z - .5) - ground(x, z + .5)).normalize();
    stamp.position.set(x, floor + 0.009, z);
    stamp.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, slope);
    stamp.rotateY(angle);
    stamp.scale.set(tire ? 0.098 : 0.061, 1, tire ? 0.24 : 0.136);
    stamp.updateMatrix();
    marks[cursor] = { x, z, floor, wet: false, size: 1, matrix: stamp.matrix.clone() };
    mesh.setMatrixAt(cursor, stamp.matrix);
    cursor = (cursor + 1) % capacity;
    mesh.count = marks.length;
    mesh.instanceMatrix.needsUpdate = true;
  }
  function splash(x: number, y: number, z: number, angle: number) {
    const strength = Math.min(1, ctx.player.getSpeedKmh() / 28);
    for (let i = 0; i < 4 + strength * 6; i++) {
      const drop = drops[nextDrop];
      nextDrop = (nextDrop + 1) % drops.length;
      const spread = angle + foot * (1.24 + i * .18);
      const velocity = (.8 + strength) * (1 + .4 * Math.sin(i * 7));
      drop.x = x + .13 * foot * Math.cos(angle);
      drop.z = z - .13 * foot * Math.sin(angle);
      drop.y = y;
      drop.vx = velocity * Math.sin(spread);
      drop.vz = velocity * Math.cos(spread);
      drop.vy = (.6 + strength * 1.6) * (.8 + .4 * Math.cos(i * 5));
      drop.age = 0;
    }
  }

  function update(dt: number) {
    const [x, y, z] = ctx.getActiveActorPosition?.() ?? ctx.player.getPosition();
    const driving = ctx.vehicle.isDriving;
    const dx = x - lastX;
    const dz = z - lastZ;
    const dist = Math.hypot(dx, dz);
    const step = driving ? 0.32 : 0.68;
    if (dist >= step) {
      if (y < SEA + 1.3 && dist < 3 && Math.abs(y - ground(x, z)) < 0.24) {
        const angle = Math.atan2(dx, dz);
        const surface = heightAt(x, z);
        if (!driving && y < surface) splash(x, surface, z, angle);
        const half = driving ? (ctx.vehicle.kind === 'escooter' ? 0 : 0.77) : foot * 0.115;
        for (let s = step; s <= dist; s += step) {
          const px = lastX + dx * s / dist;
          const pz = lastZ + dz * s / dist;
          add(px + half * dz / dist, pz - half * dx / dist, angle, driving);
          if (driving && half) add(px - half * dz / dist, pz + half * dx / dist, angle, true);
        }
        foot *= -1;
        const advance = Math.floor(dist / step) * step / dist;
        lastX += dx * advance;
        lastZ += dz * advance;
      } else {
        lastX = x;
        lastZ = z;
      }
    }
    spray.count = 0;
    for (const drop of drops) {
      drop.age += dt;
      const age = drop.age;
      if (age > .48) continue;
      stamp.position.set(drop.x + age * drop.vx, drop.y + age * (drop.vy - 4.9 * age), drop.z + age * drop.vz);
      stamp.rotation.set(0, 0, 0);
      const size = .034 * (1 - age / .48);
      stamp.scale.set(size, size * 1.6, size);
      stamp.updateMatrix();
      spray.setMatrixAt(spray.count++, stamp.matrix);
    }
    if (spray.count) spray.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < marks.length; i++) {
      const mark = marks[i];
      if (!mark.size || mark.floor > SEA + .45) continue;
      if (heightAt(mark.x, mark.z) >= mark.floor) {
        mark.wet = true;
      } else if (mark.wet) {
        mark.size = Math.max(0, mark.size - dt * 3.5);
        stamp.matrix.copy(mark.matrix).scale(slope.setScalar(mark.size));
        mesh.setMatrixAt(i, stamp.matrix);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
  return { update };
}
