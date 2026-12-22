import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import { Shapes } from './geometry';
import { coastal, isBridge, pier, SEA } from './layout';

export type Point = [number, number];
export type Surface = (x: number, z: number) => number;
export const course: Point[] = [[155, 558], [198, 600], [165, 646], [140, 623], [148, 578],
  [179, 516], [143, 473], [127, 526], [119, 558]];
export const launch = () => ({ x: pier[0] + 4, z: pier[2], angle: 0, speed: 0, bank: 0 });
const columns = coastal.filter((p, i) => isBridge(p[2] - 2.5) && i % 7 === 0);
export function navigable(x: number, z: number, ground: Ground) {
  if (z < -1610 || z > 1570 || x > 2000 || x < -32 || ground(x, z) > SEA - .38) return false;
  if (x < pier[0] + 2 && Math.abs(z - pier[2]) < 4) return false;
  return !columns.some(([cx, , cz]) => Math.hypot(x - cx, z - cz) < 3.2);
}

export function advance(s: ReturnType<typeof launch>, gas: number, turn: number, dt: number, ground: Ground) {
  s.speed = THREE.MathUtils.clamp(s.speed + (gas * (gas < 0 ? 15 : 10) - s.speed * .47) * dt, 0, 20);
  s.angle += turn * (1.15 + .045 * s.speed) * dt;
  s.bank = THREE.MathUtils.damp(s.bank, -turn * s.speed * .022, 6, dt);
  s.x += Math.cos(s.angle) * s.speed * dt;
  s.z += Math.sin(s.angle) * s.speed * dt;
  return navigable(s.x, s.z, ground);
}

export function makeJet(ctx: WorldRuntimeContext, height: Surface) {
  // 局部 -Z 为艇首。
  const shell = new Shapes();
  shell.mound([0, .04, 0], [.72, .39, 1.85], 0x102f49);
  shell.mound([0, .2, -.08], [.69, .34, 1.82], 0xfff5d7);
  shell.mound([0, .32, -.15], [.65, .33, 1.69], 0x009ccc);
  shell.mound([0, .58, .39], [.36, .16, .86], 0x172b3b);
  shell.mound([0, .66, -.73], [.43, .39, .55], 0xff6235);
  shell.box([0, 1.02, -.52], [.84, .075, .09], 0x192934);
  for (const side of [-1, 1]) {
    shell.box([.48 * side, .34, .34], [.16, .09, 1.35], 0x163951);
    shell.box([.54 * side, .28, .32], [.07, .08, 1.4], 0xff6332);
  }
  const hull = shell.mount(ctx, '白沙湾·逐浪');
  const left = new THREE.Object3D(), right = new THREE.Object3D();
  left.position.set(-.34, 1.02, -.52);
  right.position.set(.34, 1.02, -.52);
  hull.add(left, right);
  const grips = { left, right, gripRadius: .035 };
  const mark = new Shapes();
  for (const side of [-1, 1]) {
    mark.column([side * 6, .65, 0], .38, .75, 1.5, 0xff5424);
    mark.column([side * 6, 1.25, 0], .48, .52, .32, 0xfff7df);
  }
  mark.solid(new THREE.TorusGeometry(3, .16, 6, 32), [0, 2, 0], 0xffc748);
  mark.triangle([-.85, 6.7, 0], [.85, 6.7, 0], [0, 5.6, 0], 0xff6b24);
  const gate = mark.mount(ctx, '白沙湾·绕标', false, true);
  gate.visible = false;

  const foam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
    new THREE.MeshBasicMaterial({ color: 0xd6ffff }), 112);
  foam.frustumCulled = false;
  foam.name = '白沙湾·艇尾白浪';
  ctx.scene.add(foam);
  const stamp = new THREE.Object3D();
  const trail: { x: number; z: number; angle: number; power: number; age: number }[] = [];
  function wake(dt: number, speed: number, angle: number) {
    for (const p of trail) p.age += dt;
    while (trail.length && trail[0].age > 1.7) trail.shift();
    const { x, z } = hull.position;
    const last = trail[trail.length - 1];
    if (speed > 1 && (!last || Math.hypot(last.x - x, last.z - z) > .58)) {
      if (trail.length === 56) trail.shift();
      trail.push({ x, z, angle, power: Math.min(1, .28 + speed / 25), age: 0 });
    }
    foam.count = 0;
    for (const p of trail) {
      const size = (1 - p.age / 1.7) * p.power;
      const dx = Math.cos(p.angle), dz = Math.sin(p.angle);
      for (const side of [-1, 1]) {
        const spread = side * (.44 + 2.4 * p.age * p.power);
        const px = p.x - dx - spread * dz, pz = p.z - dz + spread * dx;
        stamp.position.set(px, height(px, pz) + .035, pz);
        stamp.rotation.y = -p.angle + side * .25;
        stamp.scale.set(.62 * size, .16 * size * size, (.32 + .17 * Math.sin(px * 4)) * size);
        stamp.updateMatrix();
        foam.setMatrixAt(foam.count++, stamp.matrix);
      }
    }
    foam.instanceMatrix.needsUpdate = true;
  }
  function pose(x: number, z: number, angle: number, bank: number) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const pitch = Math.atan2(height(x + dx, z + dz) - height(x - dx, z - dz), 2);
    const roll = Math.atan(height(x - dz * .5, z + dx * .5) - height(x + dz * .5, z - dx * .5));
    hull.position.set(x, height(x, z), z);
    hull.rotation.set(pitch, -angle - Math.PI / 2, bank + roll, 'YXZ');
  }
  return { hull, grips, gate, pose, wake, clear() { trail.length = foam.count = 0; }, dispose() { foam.dispose(); } };
}
