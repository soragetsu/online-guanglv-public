import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { Batch, Finish, bronze, iron, ivory, jade, stone, teak, timber, type materials } from './craft';
import { footpath, routePoint, stops } from './circuit';
import { lane } from './survey';
import { overlooks } from './overlooks';
import type { Ground } from './terrain';

export interface CoastalRoadHandle {
  update(): void;
  dispose(): void;
}

function bench(batch: Batch) {
  // 榫接长椅，座板顺着膝弯下卷，靠背向后微倾。
  for (const x of [-1.02, 1.02]) {
    for (const z of [-0.21, 0.21]) {
      batch.beam([x, -0.04, z * 1.3], [x, 0.42, z], 0.046, iron, Finish.Brass);
      batch.turn([x, 0, z * 1.3], [[0.1, 0], [0.1, 0.04], [0.06, 0.06]], bronze, Finish.Brass);
    }
    batch.beam([x, 0.38, -0.27], [x, 0.38, 0.33], 0.043, timber);
    batch.beam([x, 0.35, 0.31], [x, 0.96, 0.43], 0.04, iron, Finish.Brass);
  }
  for (let i = 0; i < 7; i++) {
    const z = (i - 3) * 0.086;
    batch.panel([0, i === 0 ? 0.433 : 0.45, z], [2.72, 0.06, 0.078], i % 2 ? teak : timber);
  }
  for (let i = 0; i < 5; i++) {
    const y = 0.56 + i * 0.09;
    const z = 0.29 + i * 0.018;
    batch.panel([0, y, z], [2.72, 0.081, 0.052], teak);
    for (const x of [-1.02, 1.02]) batch.beam([x, y, z - 0.031], [x, y, z], 0.012, bronze, Finish.Brass, 8);
  }
  batch.block([0, 0.25, 0], [2.72, 0.5, 0.56]);
  batch.block([0, 0.72, 0.35], [2.72, 0.48, 0.13]);
}

function horn(batch: Batch) {
  batch.turn([0, 0, 0], [[0.34, 0], [0.3, 0.16], [0.12, 0.23], [0.07, 1.34]], iron, Finish.Brass);
  for (const side of [-1, 1]) {
    batch.surface(40, 20, (u, v) => {
      const angle = u * Math.PI * 2;
      const radius = 0.085 + 0.42 * v ** 3 + side * 0.009;
      return [radius * Math.cos(angle), 1.37 + radius * Math.sin(angle) + v * 0.13, 0.38 - v * 1.04];
    }, side > 0 ? jade : bronze, Finish.Brass);
  }
  for (const v of [0, 0.55, 1]) {
    const radius = 0.085 + 0.42 * v ** 3;
    batch.surface(40, 8, (u, t) => {
      const r = radius + 0.022 * Math.cos(t * Math.PI * 2);
      return [r * Math.cos(u * Math.PI * 2), 1.37 + r * Math.sin(u * Math.PI * 2) + v * 0.13,
        0.38 - v * 1.04 + 0.022 * Math.sin(t * Math.PI * 2)];
    }, bronze, Finish.Brass);
  }
  batch.block([0, 0.82, 0], [0.56, 1.64, 0.65]);
}

function frame(batch: Batch, ridge: boolean) {
  const width = ridge ? 1.4 : 1.06;
  for (const side of [-1, 1]) {
    const x = width * side;
    batch.beam([x, -0.1, 0], [x, 2.28, 0], 0.052, timber);
    batch.block([x, 1.14, 0], [0.11, 2.3, 0.11]);
    batch.turn([x, 0, 0], [[0.17, 0], [0.15, 0.16], [0.1, 0.2]], stone, Finish.Stone);
    for (let i = 0; i < 19; i++) {
      batch.panel([x, 0.95 + i * 0.06, 0.055], [i % 3 ? 0.036 : 0.088, 0.009, 0.01], ivory, Finish.Brass);
    }
  }
  batch.beam([-width - 0.13, 2.23, 0], [width + 0.13, 2.23, 0], 0.07, jade, Finish.Brass);
  for (const x of [-width / 3, width / 3]) batch.panel([x, 2.15, 0], [0.023, 0.14, 0.022], bronze, Finish.Brass);
}

export function buildCoastalRoad(ctx: WorldRuntimeContext, ground: Ground, looks: ReturnType<typeof materials>): CoastalRoadHandle {
  const fixtures = new Batch(ctx);
  const lightHandles: ReturnType<WorldRuntimeContext['lighting']['registerStreetlamp']>[] = [];
  const details: { mesh: ReturnType<Batch['mount']>; x: number; z: number }[] = [];
  function marker(point: ReturnType<typeof lane>, title: string) {
    const { x, z, yaw } = point;
    const post = new Batch(ctx, [x, ground(x, z), z], yaw);
    post.turn([0, -0.12, 0], [[0.17, 0], [0.17, 0.25], [0.075, 0.32], [0.068, 1.94]], iron, Finish.Brass);
    post.block([0, 0.93, 0], [0.19, 1.86, 0.19]);
    const width = Math.max(2.05, title.length * 0.52);
    for (const side of [-1, 1]) post.sign([0, 1.77, side * 0.11], width, title, side);
    post.panel([0, 2.08, 0], [width + 0.13, 0.065, 0.38], jade, Finish.Brass);
    post.panel([0, 2.034, 0], [width, 0.03, 0.35], 0xffcf84, Finish.Lamp);
    fixtures.append(post);
  }
  for (const stop of stops) {
    const site = overlooks.find(item => item.station === stop.station);
    marker(routePoint(stop.station - 8, stop.side * 10.7), site?.name ?? stop.name);
  }
  marker(routePoint(695, -6), '林脊慢行');
  marker(routePoint(1270, -6), '西岬方向');
  marker(lane(16, -7.3), '礼让行人·限速10');
  marker(lane(31, 6.1), '礼让行人·限速10');
  marker(lane(47, -6.3), '主滩落客');
  marker(lane(68, 6.3), '直行环湾');
  marker(lane(83, 6.3), '南宁返程');

  for (const site of overlooks) {
    const { x, z, yaw, name, station } = site;
    const base = ground(x, z);
    const batch = new Batch(ctx, [x, base, z], yaw);
    const seatOffset = station === 1615 ? 0 : 1.65;
    if (station === 415) horn(batch);
    else if (station !== 1615) frame(batch, station === 970);
    else bench(batch);
    if (station !== 1615) {
      const seatBatch = new Batch(
        ctx,
        [x + Math.sin(yaw) * seatOffset, base, z + Math.cos(yaw) * seatOffset],
        yaw,
      );
      bench(seatBatch);
      const seatMesh = seatBatch.mount(`${name}·长椅`, looks.solid, false);
      details.push({ mesh: seatMesh, x: x + Math.sin(yaw) * seatOffset, z: z + Math.cos(yaw) * seatOffset });
    }
    const mesh = batch.mount(name, looks.solid, false);
    details.push({ mesh, x, z });
    const seatX = x + Math.sin(yaw) * seatOffset;
    const seatZ = z + Math.cos(yaw) * seatOffset;
    ctx.registerBenchSeats(`bay-${station}-overlook`, name, seatX, seatZ, base + 0.48, yaw, 2.55, 3, true);
  }
  // 路侧灯柱与步道引导灯共用一个批次。灯带嵌在檐下，避开海平线。
  function bollard(x: number, z: number) {
    if (footpath(x, z).distance < 2.45) return;
    const y = ground(x, z);
    fixtures.turn([x, y - 0.12, z], [[0.13, 0], [0.1, 0.16], [0.072, 0.78]], iron, Finish.Brass, 8);
    fixtures.turn([x, y + 0.66, z], [[0.072, 0], [0.072, 0.14]], 0xffcf85, Finish.Lamp, 8);
    fixtures.turn([x, y + 0.8, z], [[0.108, 0], [0.09, 0.04], [0, 0.06]], bronze, Finish.Brass, 8);
    ctx.physics.addStaticCylinder([x, y + 0.42, z], 0.42, 0.1);
  }
  for (let station = 48; station < 2070; station += 30) {
    if (stops.some(stop => Math.abs(stop.station - station) < 35)) continue;
    const point = routePoint(station, 5.55);
    bollard(point.x, point.z);
  }
  for (const stop of stops) {
    for (const offset of [-5, 5]) {
      const point = routePoint(stop.station + offset, stop.side * 9.55);
      bollard(point.x, point.z);
    }
  }
  for (const site of overlooks) {
    for (const side of [-1, 1]) bollard(site.x + side * 2.15, site.z + 1.45);
  }
  const fixtureMesh = fixtures.mount('环湾导向与泊位灯', looks.solid, false, false);
  for (const site of overlooks) {
    const base = ground(site.x, site.z);
    lightHandles.push(ctx.lighting.registerStreetlamp({
      id: `bsw-17-02-${site.station}-lamp`,
      emitterPosition: [site.x, base + 3.12, site.z],
      groundPosition: [site.x, base + 0.12, site.z],
      color: 0xffc978,
      poolRadius: 5.6,
      intensity: 0.62,
      headScale: 0.72,
      pointLightDistance: 14,
    }));
  }
  return {
    update() {
    for (const { mesh, x, z } of details) {
      mesh.visible = Math.hypot(ctx.camera.position.x - x, ctx.camera.position.z - z) < 155;
    }
    },
    dispose() {
      for (const handle of lightHandles) handle.dispose();
      for (const { mesh } of details) {
        mesh.parent?.remove(mesh);
        mesh.geometry.dispose();
      }
      fixtureMesh.parent?.remove(fixtureMesh);
      fixtureMesh.geometry.dispose();
    },
  };
}

