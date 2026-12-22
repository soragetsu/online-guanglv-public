import * as THREE from '../../../worlds/world-baishawan/node_modules/three/build/three.module.js';
import { PhysicsWorld } from '../../../packages/engine-core/src/physics';
import { buildShore } from '../../../worlds/world-baishawan/src/shore';
import { buildGrove } from '../../../worlds/world-baishawan/src/grove';
import { buildCoastalRoad } from '../../../worlds/world-baishawan/src/coastal-road';
import { layout, routePoint, length } from '../../../worlds/world-baishawan/src/circuit';
import { lane } from '../../../worlds/world-baishawan/src/survey';
import { overlooks } from '../../../worlds/world-baishawan/src/overlooks';
import { writeFileSync } from 'node:fs';

// 仅绕过贴图下载，保留地形三角网、真实碰撞注册与世界坐标变换。
THREE.TextureLoader.prototype.load = () => new THREE.Texture();
const physics = await PhysicsWorld.create();
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera();
const obstacles = [];
const seats = [];
const ctx = { physics, scene, camera, quality: {}, registerBenchSeats: (...params) => seats.push(params), lighting: { registerStreetlamp: () => ({ dispose() {} }) } };
const ground = buildShore(ctx, {});
for (const key of ['addStaticBox', 'addStaticCylinder']) {
  const register = physics[key].bind(physics);
  physics[key] = (center, size, yaw = 0) => {
    const radius = Array.isArray(size) ? Math.hypot(size[0], size[2]) : yaw;
    obstacles.push([center[0], center[2], radius]);
    return register(center, size, yaw);
  };
}
const road = buildCoastalRoad(ctx, ground, { solid: new THREE.MeshLambertMaterial() });
const fixtures = obstacles.length;
buildGrove(ctx, ground);
physics.step(1 / 60);
const paths = [];
for (const line of [layout.walk, layout.crossing, ...layout.links]) {
  let count = 0;
  let failed = 0;
  for (let i = 1; i < line.length; i++) {
    const [a,b] = line[i-1];
    const [c,d] = line[i];
    const steps = Math.ceil(Math.hypot(c-a,d-b) * 2);
    for (let j = 0; j <= steps; j++) {
      const x = a + (c-a)*j/steps;
      const z = -b - (d-b)*j/steps;
      const hit = physics.castGroundRay([x,ground(x,z)+1.8,z], 2);
      if (hit === null || Math.abs(hit-1.8) > 0.02) failed++;
      count++;
    }
  }
  paths.push({ count, failed });
}
const views = [];
for (const site of overlooks) {
  camera.position.set(site.x, ground(site.x,site.z)+1.6, site.z);
  road.update();
  const visible = scene.children.filter(mesh => overlooks.some(o => mesh.name.endsWith(o.name)) && mesh.visible);
  views.push([site.name, camera.position.toArray(), visible.map(mesh => mesh.name)]);
}
const profile = [];
for (let s = 0; s < length; s += 105) {
  const { x, z } = routePoint(s);
  const y = ground(x,z)+1.6;
  const skyline = [];
  for (let degrees = -60; degrees <= 60; degrees += 5) {
    const angle = degrees * Math.PI / 180;
    let high = -90;
    for (let r = 4; r < 350; r += 2) {
      const north = z-r*Math.cos(angle);
      if (north < -165) break;
      high = Math.max(high, Math.atan2(ground(x+r*Math.sin(angle),north)-y,r)*180/Math.PI);
    }
    skyline.push(high);
  }
  profile.push([s,x,z,skyline.filter(h => h < 0).length]);
}
const crossing = lane(23);
console.log({ paths, views, seats, fixtures, crossing });
writeFileSync(process.argv[2], JSON.stringify({ paths, views, seats, fixtures, obstacles, profile, crossing }));
road.dispose();
physics.dispose();
