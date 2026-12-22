import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import {
  Batch,
  Finish,
  type Point,
  type materials,
  sides,
  timber,
  teak,
  bronze,
  iron,
  ivory,
  ebony,
} from './craft';
import { roomDetails } from './interiors';
import { pile, platform, rail } from './promenade';
import pier from './pier.json';

const eave = 4.64;
const halfLength = 6.98;
function height(x: number, z: number) {
  const u = Math.abs(x) / eave;
  const curl = (z / halfLength) ** 4;
  return 6.24 + 1.5 * curl - u * (4.1 + 1.3 * curl) + 0.62 * u * u;
}

function roof(b: Batch, skylight: boolean) {
  for (const side of sides) {
    const sheet = (from: number, to: number, start: number, end: number) => {
      const at = (u: number, v: number): Point => {
        const x = side * (from + (to - from) * u);
        const z = start + v * (end - start);
        return [x, height(x, z) + 0.016 * Math.cos(z * 2 * Math.PI * 4.25), z];
      };
      const nx = Math.max(2, Math.round((to - from) * 4)),
        ny = Math.round((end - start) * 17);
      b.surface(nx, ny, at, 0xad503c, Finish.Roof, (u, v) => [
        from + u * (to - from),
        start + v * (end - start),
      ]);
      b.surface(
        nx,
        Math.ceil(ny / 9),
        (u, v) => {
          const [x, y, z] = at(u, v);
          return [x, y - 0.17, z];
        },
        0x855438,
        Finish.Deck,
        (u, v) => [start + v * (end - start), from + u * (to - from)],
      );
    };
    if (skylight && side < 0) {
      sheet(0, eave, -halfLength, -1.54);
      sheet(0, eave, 1.54, halfLength);
      sheet(0, 0.56, -1.54, 1.54);
      sheet(2.72, eave, -1.54, 1.54);
      for (const x of [-0.56, -2.72])
        b.beam([x, height(x, 0) - 0.08, -1.54], [x, height(x, 0) - 0.08, 1.54], 0.105, bronze, Finish.Brass);
      for (const z of [-1.54, 0, 1.54])
        b.beam(
          [-0.56, height(0.56, z) - 0.08, z],
          [-2.72, height(2.72, z) - 0.08, z],
          0.083,
          bronze,
          Finish.Brass,
        );
    } else sheet(0, eave, -halfLength, halfLength);
    for (const end of sides) {
      const z = halfLength * end;
      for (let i = 0; i < 14; i++) {
        const a = (side * eave * i) / 14,
          c = (side * eave * (i + 1)) / 14;
        for (const depth of [0.1, 0.236]) {
          b.beam(
            [a, height(a, z) - depth, z],
            [c, height(c, z) - depth, z],
            depth < 0.2 ? 0.103 : 0.046,
            depth < 0.2 ? teak : ebony,
          );
        }
      }
    }
    for (let i = 0; i < 36; i++) {
      const a = halfLength * (i / 18 - 1),
        c = halfLength * ((i + 1) / 18 - 1);
      const x = side * eave;
      b.beam([x, height(x, a) - 0.09, a], [x, height(x, c) - 0.09, c], 0.1, timber);
      if (side === 1) b.beam([0, height(0, a), a], [0, height(0, c), c], 0.11, 0x943d29, Finish.Roof, 10);
    }
    for (let i = -6; i <= 6; i++) {
      const z = i * 1.08;
      if (skylight && side < 0 && Math.abs(i) < 2) continue;
      for (let j = 0; j < 4; j++) {
        const x = side * j * 1.14,
          q = side * (j + 1) * 1.14;
        b.beam([x, height(x, z) - 0.215, z], [q, height(q, z) - 0.215, z], 0.068, ebony);
      }
    }
  }
}

function shell(b: Batch, glass: Batch, index: number) {
  const fish = index === 0;
  const hut = pier.huts[index];
  // 地面观察窗实际切除木地板，整块薄板承托角色。两侧玻璃始终避开通行中轴。
  b.block([0, -0.16, -0.46], [9, 0.32, 13.08]);
  const floor = (l: number, r: number, a: number, c: number) => {
    b.indoor = a >= -4.4 ? 0.84 : 0;
    b.panel([(l + r) / 2, -0.154, (a + c) / 2], [r - l, 0.308, c - a], 0xc29368, Finish.Deck);
    b.indoor = 0;
  };
  floor(-4.5, 4.5, -7, -4.4);
  floor(-4.5, 4.5, -2.28, 6.0);
  if (fish) {
    floor(-4.5, -0.82, -4.4, -2.28);
    floor(0.82, 4.5, -4.4, -2.28);
    glass.panel([0, -0.034, -3.34], [1.64, 0.05, 2.12], 0x60b5af, Finish.Glass);
    for (const side of sides) {
      b.panel([side * 0.8, 0.002, -3.34], [0.08, 0.028, 2.12], bronze, Finish.Brass);
      b.panel([0, 0.002, -3.34 + side * 1.02], [1.64, 0.028, 0.08], bronze, Finish.Brass);
    }
  } else floor(-4.5, 4.5, -4.4, -2.28);
  b.panel([0, -0.163, 7.48], [2.4, 0.31, 3.14], teak, Finish.Deck, true);
  b.panel([0, 0.012, 6], [2.07, 0.03, 0.14], bronze, Finish.Brass);
  for (const side of sides) {
    rail(b, [side * 1.15, 0, 6], [side * 1.15, 0, 7.56]);
    rail(b, [side * 1.15, 0, 7.56], [side * 1.15, 0, 9.16]);
    rail(b, [side * 1.15, 0, 6], [side * 4.42, 0, 6]);
    for (const z of [-6.45, -2.4, 1.55, 5.48]) pile(b, 3.94 * side, -0.294, z, -7.2);
    for (const z of [-6.47, 5.49]) pile(b, 1.35 * side, -0.294, z, -7.2);
    b.panel([4.46 * side, -0.15, -0.5], [0.088, 0.32, 13.1], ebony);
    rail(b, [side * 4.42, 0, 6], [side * 4.42, 0, -0.44]);
    rail(b, [side * 4.42, 0, -0.44], [side * 4.42, 0, -4.4]);
    rail(b, [side * 4.42, 0, -4.4], [side * 4.42, 0, -6.92]);
    for (let i = 0; i < 3; i++) {
      const start = index === 5 && i === 0 ? .54 : 1.47 * i;
      rail(b, [start * side, 0, -6.92], [1.47 * side * (i + 1), 0, -6.92]);
    }
    if (index === 5) {
      b.beam([side * .47, 0, -6.45], [side * .47, .84, -6.45], .033, bronze, Finish.Brass, 10);
      b.beam([side * .47, .84, -6.45], [side * .47, .84, -7.21], .033, bronze, Finish.Brass, 10);
      b.beam([side * .47, .84, -7.21], [side * .47, -3.65, -7.21], .033, bronze, Finish.Brass, 10);
      for (let j = 1; j <= 11; j++) b.beam([0,-.31*j,-7.21],[side*.47,-.31*j,-7.21], .033, ivory, Finish.Brass, 10);
    }
    b.panel([side * 4.42, 0.56, -6.92], [0.124, 1.12, 0.124], timber);
    // 转角窗与海风房百叶，玻璃用整片薄碰撞，门洞单独留空。
    const x = side * 3.81;
    b.block([x, 1.66, 0.8], [0.15, 3.32, 10.4]);
    const open = (index === 3 && side === -1) || (index === 1 && side === 1);
    const end = open ? -0.18 : -2.2;
    b.panel([x, 1.55, (6 + end) / 2], [0.145, 3.1, 6 - end], 0xc29067, Finish.Deck);
    if(index===1 && side===1) glass.panel([x,1.57,-1.24],[.032,3.14,2.12],0x4e919a,Finish.Glass);
    else glass.panel([x, 1.57, (-4.4 + end) / 2], [0.032, 3.14, 4.4 + end], 0x4e919a, Finish.Glass);
    for (let j = 0; j <= 10; j++) {
      const z = -4.4 + 1.04 * j;
      const h = height(x, z) - 0.15;
      b.panel([x, h / 2, z], [0.21, h, 0.115], j % 2 ? timber : ebony);
      if (j < 10) {
        b.face(
          [x, 3.05, z],
          [x, 3.05, z + 1.04],
          [x, height(x, z + 1.04) - 0.13, z + 1.04],
          [x, h, z],
          timber,
        );
      }
    }
    for (const z of [-4.4, 6]) {
      if (z > 0) b.panel([side * 2.43, 1.56, z], [2.76, 3.12, 0.126], teak, Finish.Deck);
      else
        glass.face(
          [side * 1.05, 0, z],
          [side * 3.81, 0, z],
          [side * 3.81, 3.12, z],
          [side * 1.05, 3.12, z],
          0x539ea9,
          Finish.Glass,
        );
      b.block([side * 2.43, 1.57, z], [2.76, 3.14, 0.18]);
      b.panel([side * 1.05, 1.55, z], [0.125, 3.1, 0.23], ebony);
      b.panel([side * 1.2, 1.16, z + 0.14], [0.033, 0.52, 0.041], bronze, Finish.Brass);
      if (z > 0) {
        for (let i = 0; i < 12; i++)
          b.panel([side * (1.28 + i * 0.212), 1.55, z + 0.084], [0.048, 3.04, 0.066], timber);
      }
      b.surface(
        12,
        1,
        (u, v) => {
          const dx = u * 3.81 * side;
          return [dx, 3.08 + (height(dx, z) - 3.21) * v, z];
        },
        0x246079,
        Finish.Window,
        (u, v) => [u * 3.81, v],
      );
      for (let j = 0; j < 6; j++) {
        const dx = side * j * 0.632;
        const h = height(dx, z) - 3.25;
        b.panel([dx, 3.09 + h / 2, z], [0.073, h, 0.165], ebony);
      }
    }
    b.panel([side * 2.4, 1.78, 6.22], [0.14, 0.59, 0.13], 0xffd293, Finish.Lamp);
    b.panel([side * 2.4, 2.1, 6.22], [0.202, 0.063, 0.175], iron, Finish.Brass);
    b.panel([side * 3.55, 1.57, -4.63], [0.16, 3.19, 0.17], timber);
    b.panel([side * 3.55, 1.73, -4.76], [0.083, 1.11, 0.065], 0xffd8a2, Finish.Lamp);
    for (let j = 0; j < (index === 5 ? 12 : 4); j++) {
      b.panel([side * (3.38 - j * 0.181), 1.5, -4.53], [0.067, 2.94, 0.079], teak);
    }
  }
  // 为相机仰视和高俯角补上坡屋顶碰撞，沿脊线分段，不封住门窗。
  const roofPoints: number[] = [],
    faces: number[] = [];
  for (const hand of sides)
    for (let i = 0; i < 12; i++) {
      const z = i * 1.15 - 6.9;
      for (const x of [0, 2.32]) {
        const k = roofPoints.length / 3;
        for (const t of [z, z + 1.15])
          for (const u of [x, x + 2.32]) {
            roofPoints.push(...b.world([hand * u, height(u, t) - 0.28, t]));
          }
        faces.push(k, k + 1, k + 3, k, k + 3, k + 2);
      }
    }
  b.ctx.physics.addTerrain(new Float32Array(roofPoints), new Uint32Array(faces));
  for (const z of [6, -4.4]) {
    b.panel([0, 3.07, z], [7.88, 0.2, 0.285], ebony, Finish.Wood, true);
    b.block([0, 4.08, z], [5.41, 1.94, 0.15]);
    b.panel([0, 2.946, z], [7.73, 0.034, 0.195], 0xffcd82, Finish.Lamp);
  }
  b.sign([0, 3.46, 6.139], 1.23, hut.name);
  if (index === 4) {
    glass.surface(
      10,
      1,
      (u, v) => [-0.56 - 2.16 * u, height(0.56 + 2.16 * u, 0) - 0.04, 3.08 * v - 1.54],
      0x495d78,
      Finish.Glass,
    );
  }
}

export function villas(ctx: WorldRuntimeContext, looks: ReturnType<typeof materials>) {
  const exterior = new Batch(ctx),
    windows = new Batch(ctx);
  const transforms: THREE.Matrix4[] = [];
  const rooms = pier.huts.map((hut, i) => {
    const pos: Point = [hut.center[0], platform, -hut.center[1]];
    const yaw = -Math.atan2(hut.front[0], hut.front[1]);
    const b = new Batch(ctx, pos, yaw),
      glass = new Batch(ctx, pos, yaw);
    shell(b, glass, i);
    if (i === 4) roof(b, true);
    else transforms.push(new THREE.Matrix4().makeRotationY(yaw).setPosition(...pos));
    exterior.append(b);
    windows.append(glass);
    const inside = new Batch(ctx, pos, yaw),
      fabric = new Batch(ctx, pos, yaw);
    roomDetails(inside, fabric, i);
    const solid = inside.mount(hut.name + '内装', looks.solid, false, false);
    const sheer = fabric.mount(hut.name + '纱帘', looks.clear, false, false);
    return { solid, sheer, center: new THREE.Vector3(...pos) };
  });
  const tiles = new Batch(ctx);
  roof(tiles, false);
  tiles.mount('双翘陶瓦', looks.solid, true, true, transforms);
  exterior.mount('听海水屋', looks.solid);
  windows.mount('转角窗', looks.clear, false, false);
  return () => {
    for (const room of rooms) {
      const distance = ctx.camera.position.distanceTo(room.center);
      room.solid.visible = distance < (ctx.quality.shaderLod === 'mobile' ? 30 : 49);
      room.sheer.visible = room.solid.visible;
    }
  };
}
