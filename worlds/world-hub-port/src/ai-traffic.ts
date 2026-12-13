import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  CC0_ASSETS,
  GUANGLV_PALETTE,
  GeometryBatcher,
  type AssetKit,
  type StyleUnifier,
} from '@guanglv/engine-core';

export interface AiCruiserAgent {
  root: THREE.Object3D;
  path: Array<[number, number]>;
  segIdx: number;
  segProgress: number;
  maxSpeed: number;
  curSpeed: number;
  x: number;
  z: number;
  yaw: number;
}

/**
 * Generates a closed loop with smooth rounded corner arcs (radius ~5m)
 * so AI cruisers steer gracefully through intersections instead of snapping 90°.
 */
function buildRoundedLoop(corners: Array<[number, number]>, cornerRadius = 5.5): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const n = corners.length;
  for (let i = 0; i < n; i++) {
    const prev = corners[(i - 1 + n) % n];
    const curr = corners[i];
    const next = corners[(i + 1) % n];

    const v1x = prev[0] - curr[0];
    const v1z = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1z) || 1;
    const v2x = next[0] - curr[0];
    const v2z = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2z) || 1;

    const r = Math.min(cornerRadius, l1 * 0.25, l2 * 0.25);
    const p1x = curr[0] + (v1x / l1) * r;
    const p1z = curr[1] + (v1z / l1) * r;
    const p2x = curr[0] + (v2x / l2) * r;
    const p2z = curr[1] + (v2z / l2) * r;

    // 4-step quadratic Bezier corner arc
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      const u = 1 - t;
      const bx = u * u * p1x + 2 * u * t * curr[0] + t * t * p2x;
      const bz = u * u * p1z + 2 * u * t * curr[1] + t * t * p2z;
      pts.push([bx, bz]);
    }
  }
  return pts;
}

/**
 * Builds a complete, recognizable Nanning E-Scooter + proportioned rider
 * (wheels, tires, deck, painted body shell, slanted front shield, handlebars, mirrors,
 * rear trunk, headlight, AND rider with legs, torso, arms, head & safety helmet — grounded at y=0!).
 * Batched into ~4 Draw Calls — completely replaces the old bizarre 2-box floating pillar!
 */
function buildDetailedAiScooter(
  styleUnifier: StyleUnifier,
  bodyColorHex: number,
  jacketColorHex: number
): THREE.Group {
  const b = new GeometryBatcher();
  const bodyMat = styleUnifier.getToonMaterial(bodyColorHex);
  const ivoryMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
  const darkMat = styleUnifier.getToonMaterial(0x1f2937);
  const chromeMat = styleUnifier.getToonMaterial(0xe2e8f0);
  const jacketMat = styleUnifier.getToonMaterial(jacketColorHex);
  const skinMat = styleUnifier.getToonMaterial(0xf5c99b);
  const helmetMat = styleUnifier.getToonMaterial(0xfef08a);

  // Wheels + tires grounded cleanly at y = 0 (radius = 0.26 -> center y = 0.26!)
  for (const wz of [-0.66, 0.56]) {
    const tire = new THREE.CylinderGeometry(0.26, 0.26, 0.14, 12);
    tire.rotateZ(Math.PI / 2);
    b.add(tire, darkMat, { position: [0, 0.26, wz] }, { cast: true });
    tire.dispose();

    const rim = new THREE.CylinderGeometry(0.14, 0.14, 0.16, 8);
    rim.rotateZ(Math.PI / 2);
    b.add(rim, ivoryMat, { position: [0, 0.26, wz] });
    rim.dispose();
  }

  // Footboard deck, seat, rear fairing & slanted front shield
  b.addBox(0.46, 0.14, 0.96, darkMat, [0, 0.34, 0.02], { castShadow: true });
  b.addBox(0.42, 0.14, 0.68, darkMat, [0, 0.84, 0.36]);
  b.addBox(0.5, 0.44, 0.82, bodyMat, [0, 0.56, 0.44], { castShadow: true });
  b.addBox(0.48, 0.72, 0.24, bodyMat, [0, 0.72, -0.56], { castShadow: true });
  b.addBox(0.42, 0.32, 0.36, ivoryMat, [0, 0.96, 0.88]); // rear cargo box

  // Steering stem, handlebars, mirrors & headlamp
  b.addCylinder(0.05, 0.06, 0.34, 6, chromeMat, [0, 1.12, -0.58]);
  const bar = new THREE.CylinderGeometry(0.032, 0.032, 0.74, 8);
  bar.rotateZ(Math.PI / 2);
  b.add(bar, chromeMat, { position: [0, 1.26, -0.58] });
  bar.dispose();
  b.addBox(0.18, 0.14, 0.14, ivoryMat, [0, 1.18, -0.7]); // headlight

  // Proportioned seated rider (legs + torso + arms gripping handlebars + head + safety helmet!)
  for (const lx of [-0.15, 0.15]) {
    b.addBox(0.15, 0.42, 0.18, darkMat, [lx, 0.58, -0.02]); // lower leg on footboard
    b.addBox(0.16, 0.16, 0.42, darkMat, [lx, 0.86, 0.16]); // thigh on seat
    b.addBox(0.12, 0.12, 0.52, jacketMat, [lx * 1.45, 1.26, -0.22]); // arms forward to bar
  }
  b.addBox(0.42, 0.52, 0.28, jacketMat, [0, 1.18, 0.22], { castShadow: true }); // rider torso
  b.addBox(0.3, 0.3, 0.3, skinMat, [0, 1.58, 0.18], { castShadow: true }); // head
  const helmet = new THREE.SphereGeometry(0.22, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  b.add(helmet, helmetMat, { position: [0, 1.62, 0.18] }, { cast: true });
  helmet.dispose();

  return b.flush('ai-nanning-escooter');
}

async function buildMergedAiCar(
  assetKit: AssetKit,
  styleUnifier: StyleUnifier,
  url: string,
  targetLengthMeters: number
): Promise<THREE.Group | null> {
  const inst = await assetKit.instantiate(url, styleUnifier, {
    targetLengthMeters,
    yawOffset: Math.PI,
    unifyToon: true,
    paletteBlend: 0,
  });
  if (!inst) return null;
  inst.root.updateMatrixWorld(true);
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  inst.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    }
    const arr = buckets.get(mat);
    if (arr) arr.push(g);
    else buckets.set(mat, [g]);
  });
  const group = new THREE.Group();
  for (const [mat, geos] of buckets.entries()) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = true;
      group.add(m);
    }
  }
  return group;
}

export async function spawnAiTrafficFleet(
  scene: THREE.Scene,
  assetKit: AssetKit,
  styleUnifier: StyleUnifier
): Promise<AiCruiserAgent[]> {
  const cruisers: AiCruiserAgent[] = [];

  const loopA = buildRoundedLoop([
    [-72.5, 70.5],
    [160.0, 70.5],
    [160.0, -152.5],
    [-79.5, -152.5],
  ]);
  const loopB = buildRoundedLoop([
    [-315.5, 70.5],
    [152.0, 70.5],
    [152.0, 260.5],
    [-324.5, 260.5],
  ]);

  const [aiTaxi, aiSuv, aiSedan] = await Promise.all([
    buildMergedAiCar(assetKit, styleUnifier, CC0_ASSETS.cars.taxi, 4.3),
    buildMergedAiCar(assetKit, styleUnifier, CC0_ASSETS.cars.suvLuxury, 4.55),
    buildMergedAiCar(assetKit, styleUnifier, CC0_ASSETS.cars.sedanSports, 4.4),
  ]);

  const spawn = (
    obj: THREE.Object3D | null,
    path: Array<[number, number]>,
    segIdx: number,
    segProgress: number,
    maxSpeed: number
  ) => {
    if (!obj) return;
    const idx = segIdx % path.length;
    const a = path[idx];
    const b = path[(idx + 1) % path.length];
    const x = a[0] + (b[0] - a[0]) * segProgress;
    const z = a[1] + (b[1] - a[1]) * segProgress;
    const yaw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
    obj.position.set(x, 0.08, z);
    obj.rotation.y = yaw;
    scene.add(obj);
    cruisers.push({ root: obj, path, segIdx: idx, segProgress, maxSpeed, curSpeed: maxSpeed, x, z, yaw });
  };

  spawn(aiTaxi, loopA, 1, 0.2, 11.5);
  spawn(aiSuv, loopA, 7, 0.4, 11.0);
  spawn(aiSedan, loopB, 1, 0.25, 12.5);
  spawn(buildDetailedAiScooter(styleUnifier, GUANGLV_PALETTE.brandTeal, 0x0f766e), loopA, 4, 0.5, 8.8);
  spawn(buildDetailedAiScooter(styleUnifier, GUANGLV_PALETTE.brandGold, 0xe11d48), loopB, 6, 0.35, 8.6);

  return cruisers;
}

export function updateAiTrafficFleet(
  cruisers: AiCruiserAgent[],
  dt: number,
  activePos: [number, number, number],
  ewRedActive: boolean,
  nsRedActive: boolean,
  pedestrians: readonly {root: THREE.Object3D}[] = [],
  rain = 0
): void {
  for (let i = 0; i < cruisers.length; i++) {
    const car = cruisers[i];
    const a = car.path[car.segIdx];
    const b = car.path[(car.segIdx + 1) % car.path.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const segLen = Math.hypot(dx, dz) || 1;
    const dirX = dx / segLen;
    const dirZ = dz / segLen;

    let shouldStop = false;

    // 1. Yield to active player or player vehicle ahead
    const pDx = activePos[0] - car.x;
    const pDz = activePos[2] - car.z;
    const pFwd = pDx * dirX + pDz * dirZ;
    const pLat = Math.abs(pDx * dirZ - pDz * dirX);
    if (pFwd > 0 && pFwd < 11.5 && pLat < 3.0) {
      shouldStop = true;
    }

    // 过街行人接近车道时预留制动距离，离开车道后恢复速度。
    if (!shouldStop && Math.abs(car.x-156)<10 && Math.abs(car.z-12)<22) {
      for (const pedestrian of pedestrians) {
        const p = pedestrian.root.position;
        const x = p.x-car.x, z = p.z-car.z;
        const ahead = x*dirX + z*dirZ;
        if (ahead>0 && ahead<13+rain*4 && Math.abs(x*dirZ-z*dirX)<4.5 && Math.abs(p.x-156)<9) {
          shouldStop=true;
          break;
        }
      }
    }

    // 2. Yield to leading AI vehicle
    if (!shouldStop) {
      for (let j = 0; j < cruisers.length; j++) {
        if (i === j) continue;
        const other = cruisers[j];
        const oDx = other.x - car.x;
        const oDz = other.z - car.z;
        const oFwd = oDx * dirX + oDz * dirZ;
        const oLat = Math.abs(oDx * dirZ - oDz * dirX);
        if (oFwd > 0 && oFwd < 9.5 && oLat < 2.2) {
          shouldStop = true;
          break;
        }
      }
    }

    // 3. Obey red/amber traffic lights at major intersections (0,66) & (156,66)
    if (!shouldStop) {
      const stopPoints: Array<[number, number, boolean]> = [
        [-16, 70.5, ewRedActive],
        [142, 70.5, ewRedActive],
        [160, 82, nsRedActive],
        [152, 50, nsRedActive],
      ];
      for (const [sx, sz, isRed] of stopPoints) {
        if (!isRed) continue;
        const sDx = sx - car.x;
        const sDz = sz - car.z;
        const sFwd = sDx * dirX + sDz * dirZ;
        const sLat = Math.abs(sDx * dirZ - sDz * dirX);
        if (sFwd > 0.5 && sFwd < 12.0 && sLat < 3.0) {
          shouldStop = true;
          break;
        }
      }
    }

    // 骑楼摊前和广场斑马线提前减速，离开后渐进提速。
    const crossing = Math.abs(car.z - 66) < 10 && Math.abs(car.x) < 22;
    const market = Math.abs(car.x - 156) < 10 && car.z > -48 && car.z < 90;
    const limit = crossing || market ? 5.5 : car.maxSpeed;
    const targetSpeed = shouldStop ? 0 : limit * (1-.22*rain);
    car.curSpeed += (targetSpeed - car.curSpeed) * Math.min(1, dt * (shouldStop ? 6.5 : 3.2));
    // 弯道分段长短不一，用米数传递余量，避免从短弧驶入直路时跳跃。
    let travel = car.segProgress * segLen + car.curSpeed * dt;
    let length = segLen;
    while (travel >= length) {
      travel -= length;
      car.segIdx = (car.segIdx + 1) % car.path.length;
      const start = car.path[car.segIdx];
      const end = car.path[(car.segIdx + 1) % car.path.length];
      length = Math.hypot(end[0] - start[0], end[1] - start[1]) || 1;
    }
    car.segProgress = travel / length;

    const na = car.path[car.segIdx];
    const nb = car.path[(car.segIdx + 1) % car.path.length];
    car.x = na[0] + (nb[0] - na[0]) * car.segProgress;
    car.z = na[1] + (nb[1] - na[1]) * car.segProgress;
    const targetYaw = Math.atan2(-(nb[0] - na[0]), -(nb[1] - na[1]));
    const yawDiff = Math.atan2(Math.sin(targetYaw - car.yaw), Math.cos(targetYaw - car.yaw));
    car.yaw += yawDiff * Math.min(1, dt * 8);

    // Bridge deck is now flush with road at y = 0.08m — zero elevation jump!
    car.root.position.set(car.x, 0.08, car.z);
    car.root.rotation.y = car.yaw;
  }
}
