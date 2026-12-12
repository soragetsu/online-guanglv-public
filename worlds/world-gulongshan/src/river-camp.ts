import * as T from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { eaves } from './landscape';

// 滨水公路沿谷口向西侧贴岸，广场、支路、桥头保持原有接点。
export function shoreX(z: number) {
  return 56 - 9 * Math.sin(Math.PI * T.MathUtils.clamp((z + 52) / 52, 0, 1)) ** 2;
}
export function riverRoad(
  root: T.Group,
  ctx: WorldRuntimeContext,
  asphalt: T.Material,
  white: T.Material,
  gold: T.Material,
  stone: T.Material
) {
  const positions: number[] = [],
    indices: number[] = [];
  for (let z = -58; z <= 66; z++) {
    const x = shoreX(z);
    positions.push(x - 6.25, 0.14, z, x + 6.25, 0.14, z);
    const i = 2 * (z + 58);
    if (i) indices.push(i - 2, i, i - 1, i - 1, i, i + 1);
    if (z < -44 || z > 55) continue;
    const yaw = Math.atan2(shoreX(z + 1) - x, 1);
    function strip(d: number, width: number, y: number, mat: T.Material) {
      const mesh = new T.Mesh(new T.BoxGeometry(width, 0.025, 1.014 / Math.cos(yaw)), mat);
      mesh.rotation.y = yaw;
      mesh.position.set(x + d + 0.5 * Math.tan(yaw), y, z + 0.5);
      root.add(mesh);
    }
    if ((z + 44) % 7 < 3 && Math.abs(z - 8) > 7) strip(0, 0.19, 0.16, gold);
    for (const side of [-1, 1]) {
      if ((side < 0 && ((z >= -9 && z < 21) || z >= 28)) || (side > 0 && Math.abs(z - 8) < 7))
        continue;
      strip(side * 5.82, 0.14, 0.16, white);
      strip(side * 6.62, 0.74, 0.12, stone);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  root.add(new T.Mesh(g, asphalt));
  ctx.physics.addTerrain(new Float32Array(positions), new Uint32Array(indices));
}

export function riverCamp(
  root: T.Group,
  ctx: WorldRuntimeContext,
  wood: T.Material,
  roof: T.Material,
  red: T.Material,
  brass: T.Material
) {
  const lights: T.Vector3[] = [];
  function beam(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: T.Material,
    angle = 0
  ) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.z = angle;
    m.castShadow = true;
    root.add(m);
  }
  // 阶梯屋面、穿斗木架和沿水长凳。码头中央保留通往岸上的净宽。
  for (const [x, y, z, w, d] of [
    [30, -5.51, 5.3, 10, 6.6],
    [31, -5.51, 18, 12, 5.7],
    [0.2, -4.84, 11, 6, 10],
    [95, -14.05, -155, 8, 4.2],
  ]) {
    const canopy = eaves(w + 2, d + 1.6, 1.87, roof);
    canopy.position.set(x, y + 3.45, z);
    root.add(canopy);
    const top = eaves(w * 0.86, d * 0.78, 1.18, roof);
    top.position.set(x, y + 4.38, z);
    root.add(top);
    beam(x, y + 5.55, z, w * 0.72, 0.12, 0.16, brass);
    if (x !== 95) {
      beam(x, y - 0.18, z, w, 0.36, d, wood);
      ctx.physics.addStaticBox([x, y - 0.18, z], [w / 2, 0.18, d / 2]);
    }
    for (const side of [-1, 1]) {
      const edge = z + side * (d / 2 - 0.28);
      beam(x, y + 3.29, edge, w + 0.8, 0.31, 0.23, red);
      beam(x, y + 3.09, edge, w + 0.8, 0.06, 0.26, brass);
      for (const sign of [-1, 1]) {
        const a = x + sign * (w / 2 - (x > 20 && x < 40 ? 2.6 : 0.44));
        beam(a, y - 0.26, edge, 0.26, 7.36, 0.26, wood);
        ctx.physics.addStaticBox([a, y + 1.68, edge], [0.14, 1.68, 0.14]);
        beam(a - sign * 0.46, y + 2.72, edge, 1.45, 0.16, 0.2, wood, -sign * 0.78);
        beam(a, y + 2.92, edge, 0.57, 0.32, 0.4, red);
        lights.push(new T.Vector3(a, y + 2.53, edge + side * 0.63));
        beam(a, y + 2.96, edge + side * 0.63, 0.06, 0.59, 0.06, brass);
        beam(a, y + 2.08, edge + side * 0.63, 0.09, 0.42, 0.09, red);
      }
      for (let i = 0; i < 14; i++)
        beam(x - w / 2 + (i * w) / 13, y + 3.43, edge, 0.088, 0.14, 1.6, wood);
    }
    if (x === 0.2) {
      for (let i = 0; i < 6; i++) beam(3.1, y - 1.8, z - 4.75 + i * 1.9, 0.25, 4.6, 0.25, wood);
      for (let i = 0; i < 11; i++) beam(3.18, y + 0.39, z - 4.9 + i * 0.98, 0.09, 0.82, 0.11, red);
      beam(3.18, y + 0.85, z, 0.13, 0.11, 10, wood);
    }
    const back = x + (x < 5 ? -1 : 1) * (w / 2 - 0.5);
    for (let i = 0; i <= 14; i++)
      beam(back, y + 1.58, z + (i / 14 - 0.5) * (d - 0.7), 0.12, 3.1, 0.087, wood);
    beam(back, y + 0.46, z, 0.64, 0.16, d - 0.7, wood);
    if (x > 20 && x < 40) {
      const outer = z + (z > 12 ? 1 : -1) * (d / 2 - 0.2);
      beam(x, y + 0.94, outer, w, 0.14, 0.15, wood);
      for (let i = 0; i < 10; i++)
        beam(x - w / 2 + (w * i) / 9, y + 0.48, outer, 0.1, 0.96, 0.12, red);
      ctx.physics.addStaticBox([x, y + 0.48, outer], [w / 2, 0.53, 0.09]);
      ctx.physics.addStaticBox([x, y + 0.48, 2 * z - outer], [w / 2, 0.53, 0.09]);
      beam(x, y + 0.94, 2 * z - outer, w, 0.14, 0.15, wood);
    }
    if (x !== 95) ctx.physics.addStaticBox([back, y + 1.42, z], [0.23, 1.42, (d - 0.7) / 2]);
  }
  for (const z of [6.1, 17.8]) {
    for (let x = 16; x <= 24; x += 2) {
      beam(x, -6.65, z, 0.22, 3.2, 0.22, wood);
      beam(x, -4.95, z, 0.28, 0.08, 0.28, brass);
    }
  }
  const lanterns = new T.InstancedMesh(
    new T.SphereGeometry(0.24, 12, 8),
    new T.MeshBasicMaterial({ color: 0xff9841 }),
    lights.length
  );
  lights.forEach((p, i) =>
    lanterns.setMatrixAt(i, new T.Matrix4().makeScale(1, 1.31, 1).setPosition(p))
  );
  root.add(lanterns);
  return lanterns;
}
