import { saltYard } from './survey';
import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import { nearestOverlook } from './overlooks';
import { routePoint, circuit, footpath } from './circuit';
import { lane, plan, randomSeries, setback, street, trail } from './survey';
import { reflectedLayer } from './water';

type Plant = { x: number; y: number; z: number; height: number; angle: number; lean: number };

function canopy(palm: boolean, mobile: boolean, random: () => number) {
  const positions: number[] = [];
  const colors: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const rows = palm ? (mobile ? 6 : 10) : mobile ? 3 : 5;
  const count = palm ? (mobile ? 13 : 16) : mobile ? 7 : 11;
  for (let leaf = 0; leaf < count; leaf++) {
    const azimuth = leaf * 2.4 + 0.45 * random();
    const rise = 0.56 - (0.43 * leaf) / count;
    const length = (0.39 + random() * 0.18) * (0.64 + (leaf / count) * 0.49);
    const hue = new THREE.Color().setHSL(0.205 + random() * 0.081, 0.64, 0.185 + random() * 0.15);
    const first = positions.length / 3;
    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const radius = length * t;
      const half = palm ? 0.118 : 0.093 * Math.sin(Math.PI * t) ** 0.68 + 0.003;
      const y = t * rise - t * t * (0.31 + (leaf / count) * 0.09);
      const twist = azimuth + t * t * 0.18;
      for (let j = -1; j <= 1; j++) {
        const side = half * j;
        const fold = Math.abs(side) * (0.27 + 0.6 * t);
        positions.push(
          Math.cos(twist) * radius - Math.sin(twist) * side,
          (palm ? 1 : 0.12) + y - fold,
          Math.sin(twist) * radius + Math.cos(twist) * side,
        );
        const light = (0.56 + t * 0.49) * (j === 0 ? 1.26 : 0.92);
        if (palm) colors.push(light, light, light);
        else colors.push(hue.r * light, hue.g * light, hue.b * light);
        uv.push(t, (j + 1) * 0.5);
        const k = first + i * 3 + j + 1;
        if (i && j > -1) indices.push(k - 4, k - 1, k, k - 4, k, k - 3);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function trunks(plants: Plant[]) {
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  for (const { x, y, z, height, lean, angle } of plants) {
    const segments = Math.round(height * 4);
    const sides = 9;
    for (let i = 0; i <= segments * 2; i++) {
      const t = Math.min(1, (Math.floor(i / 2) + (i % 2) * 0.83) / segments);
      const bend = lean * t * (1.66 - 0.66 * t);
      const radius = (0.147 + 0.099 * Math.exp(-t * 11) + 0.012 * (i % 2)) * (1 - t * 0.2);
      const tone = (0.64 + 0.11 * Math.sin(i * 0.54)) * (i % 2 ? 0.96 : 0.53);
      for (let j = 0; j < sides; j++) {
        const a = (Math.PI * 2 * j) / sides + t * 0.9;
        const k = vertices.length / 3;
        vertices.push(
          x + bend * Math.cos(angle) + radius * Math.cos(a),
          y + height * t - 0.06,
          z + bend * Math.sin(angle) + radius * Math.sin(a),
        );
        colors.push(tone * 0.42, tone * 0.223, tone * 0.115);
        const next = j === sides - 1 ? k - j : k + 1;
        if (i) indices.push(k - sides, k, next, next, next - sides, k - sides);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
}

export function buildGrove(ctx: WorldRuntimeContext, ground: Ground) {
  const random = randomSeries(314);
  const palms: Plant[] = [];
  const shrubs: Plant[] = [];
  function plant(x: number, z: number, high: boolean, roadside = false) {
    if (x < -23 && x > -44 && z > 49 && z < 66) return;
    if ((z < 4 && Math.abs(x) < 180) || trail(x, z) < (high ? 2.35 : 1.74)) return;
    if (Math.abs(x) < 60 && z < 74 && street(x, z).distance < (high ? 5.45 : 4.82)) return;
    if (x > -39 && x < 4 && z < 54 && z > 21 && x < -26 + 0.42 * (55 - z) && x > -36 + 0.24 * (55 - z)) return;
    if ((Math.abs(x) < 8 && z < 32) || (Math.abs(x - 40) < 11 && z > 50)) return;
    if ([plan.hotel, plan.salt, plan.pool, plan.workshop].some((rect) => setback(x, z, rect) < 1.2)) return;
    const y = ground(x, z);
    const height = high ? 6.6 + random() * 5.4 : (roadside ? 1.05 : 1.86) * (0.65 + random());
    const angle = random() * Math.PI * 2;
    const lean = high ? 1.8 * random() : 0;
    const road = circuit(x, z);
    if (road.distance < 6.6 + Math.abs(road.apron) || footpath(x, z).distance < 3.25) return;
    // 先消耗该株的随机序列，保护已验收的入湾林带。
    if (
      setback(x, z, saltYard) < 1.5 ||
      (x > 34 && x < 46 && z < 21) ||
      (x > 42 && x < 68 && z > 13 && z < 20) ||
      (x > 63 && x < 101 && z < 13) ||
      (x > 6 && x <= 64 && z < 6.4) ||
      (x > 87 && x < 95 && z < 12) ||
      setback(x, z, [-97, -44, -73, -15]) < 0.65 ||
      setback(x, z, [89, -20, 111, -9]) < 0.6 ||
      setback(x, z, [52, -32, 56, -20]) < 0.7 ||
      (Math.abs(x - 65) < 2 && z > 17 && z < 22)
    )
      return;
    if (nearestOverlook(x, z)) return;
    if (z > 75 && z < 175 && Math.abs(x - 19) < (175 - z) * 0.58 + 7) return;
    if (z < 4 && (Math.abs(x - 254) < 9 || Math.abs(x + 409) < 13 || Math.abs(x - 418) < 10)) return;
    (high ? palms : shrubs).push({ x, y, z, height, angle, lean });
    if (high) ctx.physics.addStaticBox([x, y + 1.4, z], [0.185, 1.44, 0.185]);
  }
  for (const side of [-1, 1]) {
    for (let s = -1; s < 117; s += 6.2 + random() * 2.2) {
      const { x, z } = lane(s, side * (5.88 + random()));
      plant(x, z, true);
    }
    for (let s = -3; s < 117; s += 0.185) {
      const { x, z } = lane(s, side * (5.1 + random() * 1.63));
      plant(x, z, false, true);
    }
  }
  for (let i = 0; i < 245; i++) plant(random() * 435 - 217, 15 + random() * 81, true);
  for (let i = 0; i < 1880; i++) plant(random() * 423 - 211, 14 + random() * 66, false);
  for (let i = 0; i < 66; i++) {
    const x = random() * 336 - 168;
    if (Math.abs(x) < 17) continue;
    const z = 5 + random() * 5;
    plant(x, z, true);
    for (let j = 0; j < 14; j++) plant(x + random() * 4 - 2, z + random() * 2 - 1, false, true);
  }
  for (let i = 0; i < 260; i++) {
    const x = -104 + random() * 38;
    const z = 8 + random() * 7;
    if (i % 19 === 0) plant(x, z, true);
    else plant(x, z, false, true);
  }
  // 岬角只保留离步道有退距的林丛，沿海一侧留出看海视线。
  for (let i = 0; i < 245; i++) {
    const x = (i % 2 ? 1 : -1) * (185 + random() * 265);
    const z = random() * 234 - 60;
    if (ground(x, z) < 4.7) continue;
    plant(x, z, true);
    for (let j = 0; j < 6; j++) plant(x + random() * 6 - 3, z + random() * 6 - 3, false);
  }
  // 每段林带从密到疏，开口处只留陆侧树冠，岬端与林脊留出侧向视野。
  for (const start of [145, 290, 525, 635, 745, 855, 1030, 1140, 1245, 1355, 1460, 1735, 1880]) {
    for (let i = 0; i < 12; i++) {
      const station = start + i * 5.3;
      const inland = station > 525 && station < 1460 ? -1 : 1;
      const side = i % 2 && i < 9 ? -inland : inland;
      const { x, z } = routePoint(station, side * (8.2 + random() * 5));
      if (ground(x, z) < 3) continue;
      plant(x, z, true);
      for (let j = 0; j < 6; j++) plant(x + random() * 5 - 2.5, z + random() * 5 - 2.5, false, true);
    }
  }
  const stem = trunks(palms);
  stem.name = '椰林·节环树干';
  stem.castShadow = true;
  stem.receiveShadow = true;
  stem.layers.enable(reflectedLayer);
  ctx.scene.add(stem);
  const map = new THREE.TextureLoader().load(new URL('./frond.png', import.meta.url).href);
  map.colorSpace = THREE.SRGBColorSpace;
  for (const plants of [palms, shrubs]) {
    const palm = plants === palms;
    const material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      map: palm ? map : null,
      alphaTest: palm ? 0.44 : 0,
    });
    material.emissive.setHex(palm ? 0x213009 : 0x102107);
    if (palm) material.emissiveMap = map;
    const mesh = new THREE.InstancedMesh(
      canopy(palm, ctx.quality.shaderLod === 'mobile', random),
      material,
      plants.length,
    );
    mesh.name = palm ? '海风椰冠' : '海岸林下阔叶';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.layers.enable(reflectedLayer);
    const pose = new THREE.Object3D();
    plants.forEach(({ x, y, z, angle, height, lean }, i) => {
      pose.position.set(x + lean * Math.cos(angle), y - 0.08, z + lean * Math.sin(angle));
      pose.rotation.y = angle;
      pose.scale.setScalar(height);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
      const light = 0.73 + random() * 0.5;
      mesh.setColorAt(i, new THREE.Color(light, light * (0.89 + 0.17 * random()), light));
    });
    ctx.scene.add(mesh);
  }
}
