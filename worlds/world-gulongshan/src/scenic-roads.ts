import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { habitat } from './habitat';
import { market } from './riverside-town';
import { buildRoads, roadAt } from './ridge-road';
import { riverCamp, riverRoad, shoreX } from './river-camp';
import { westDrive } from './west-drive';
import { batchStructures, eaves } from './landscape';
import * as THREE from 'three';
import type { Vec3Tuple, WorldPortalConfig } from '@guanglv/shared-protocol';
import {
  GUANGLV_PALETTE,
  createHighwayGantry,
  createGranitePlazaTexture,
  createGrassMeadowTexture,
  createNanningPalmTrees,
  createBougainvilleaBeds,
  createInstancedTrees,
  type WorldRuntimeContext,
} from '@guanglv/engine-core';

export interface ScenicRoadsHandle {
  portals: WorldPortalConfig[];
  update(dt: number, actorPos: Vec3Tuple): void;
  dispose(): void;
}

interface CanyonNpc {
  root: THREE.Group;
  head: THREE.Object3D;
  baseYaw: number;
  waveTimer: number;
  bubbleSprite: THREE.Sprite;
  bubbleTimer: number;
  bubbles: string[];
  bubbleIndex: number;
  bubbleMaps: THREE.CanvasTexture[];
}

function makeCanvasSign(
  title: string,
  subtitle: string,
  bgHex: string,
  borderHex: string,
  titleHex = '#ffffff',
  subHex = '#fef08a'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 228);

    ctx.fillStyle = subHex;
    ctx.font = '800 32px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subtitle, 512, 74, 948);

    ctx.fillStyle = titleHex;
    ctx.font = '900 76px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(title, 512, 162, 948);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBubbleTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(252, 255, 253, 0.94)';
    ctx.strokeStyle = 'rgba(15, 118, 110, 0.45)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 86, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0f2926';
    ctx.font = '700 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 58);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Helper to create a smooth angled drivable/walkable ramp box with exact aligned Rapier collider.
 * Runs from (x0, y0, z0) to (x1, y1, z1) with given width and slab thickness.
 */
function addSlopedSlab(
  parent: THREE.Group,
  ctx: WorldRuntimeContext,
  start: Vec3Tuple,
  end: Vec3Tuple,
  width: number,
  thickness: number,
  material: THREE.Material,
  visualRole?: string
): { length: number; yaw: number; pitch: number; mid: Vec3Tuple } {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horizLen = Math.hypot(dx, dz);
  const fullLen = Math.hypot(horizLen, dy);
  const yaw = Math.atan2(dx, dz);
  const pitch = -Math.atan2(dy, horizLen);

  // Offset center downward by thickness/2 along slab local -Y so top surface sits exactly on start->end
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const localDown = new THREE.Vector3(0, -thickness * 0.5, 0).applyQuaternion(q);
  const mid: Vec3Tuple = [
    (start[0] + end[0]) * 0.5 + localDown.x,
    (start[1] + end[1]) * 0.5 + localDown.y,
    (start[2] + end[2]) * 0.5 + localDown.z,
  ];

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, fullLen), material);
  mesh.position.set(mid[0], mid[1], mid[2]);
  mesh.quaternion.copy(q);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  if (visualRole) mesh.userData.visualRole = visualRole;
  parent.add(mesh);

  ctx.physics.addStaticBox(mid, [width * 0.5, thickness * 0.5, fullLen * 0.5], yaw, pitch);

  return { length: fullLen, yaw, pitch, mid };
}

function addRoadGuardrail(
  parent: THREE.Group,
  ctx: WorldRuntimeContext,
  start: Vec3Tuple,
  end: Vec3Tuple,
  height: number,
  mat: THREE.Material,
  addCollider = true
): void {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horiz = Math.hypot(dx, dz);
  const len = Math.hypot(horiz, dy);
  const yaw = Math.atan2(dx, dz);
  const pitch = -Math.atan2(dy, horiz);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const mid: Vec3Tuple = [
    (start[0] + end[0]) * 0.5,
    (start[1] + end[1]) * 0.5 + height * 0.5,
    (start[2] + end[2]) * 0.5,
  ];

  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, height, len), mat);
  rail.position.set(mid[0], mid[1], mid[2]);
  rail.quaternion.copy(q);
  rail.castShadow = true;
  parent.add(rail);

  if (addCollider) {
    ctx.physics.addStaticBox(mid, [0.22, height * 0.55, len * 0.5], yaw, pitch);
  }
}

export function buildScenicRoadsAndHub(ctx: WorldRuntimeContext): ScenicRoadsHandle {
  const { scene, physics, styleUnifier } = ctx;
  const root = new THREE.Group();
  root.name = 'gulongshan-scenic-roads-hub';
  scene.add(root);

  const portals: WorldPortalConfig[] = [];
  const npcs: CanyonNpc[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const updateMarket = market(root, ctx);
  const updateHabitat = habitat(root, ctx);
  const grassMat = new THREE.MeshLambertMaterial({
    map: createGrassMeadowTexture(28, 18),
    color: 0x7b9b6e,
  });
  const asphaltMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.asphaltDark);
  const laneWhiteMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.laneWhite);
  const laneGoldMat = styleUnifier.getToonMaterial(0xfbbf24);
  const graniteMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
  const concreteMat = styleUnifier.getToonMaterial(0x9aa6b2);
  const bridgeRailMat = styleUnifier.getToonMaterial(0xe2e8f0);
  const rockMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.karstMid);
  const woodMat = styleUnifier.getToonMaterial(0x8c5a34);
  const roofDarkMat = styleUnifier.getToonMaterial(0x28353f);
  const redArchMat = styleUnifier.getToonMaterial(0x9b2226);
  const goldTrimMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);
  const tealAccentMat = styleUnifier.getToonMaterial(0x0f766e);

  // =========================================================================
  // 1. Non-overlapping Plateau Ground Slabs (leaving Gulong Gorge & Tongling Sinkhole open!)
  // =========================================================================
  const slabs: THREE.BoxGeometry[] = [];
  const addPlateauSlab = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    yTop = 0,
    thickness = 4
  ) => {
    slabs.push(new THREE.BoxGeometry(w, thickness, d).translate(cx, yTop - thickness * 0.5, cz));
    physics.addStaticBox([cx, yTop - thickness * 0.5, cz], [w * 0.5, thickness * 0.5, d * 0.5]);
  };

  // South Plateau: S60 Tunnel, Hub Plaza, Return Gantry (z ∈ [+24, +224])
  addPlateauSlab(0, 124, 500, 200, 0, 24);
  // West-Center Plateau: West Scenic Drive, Bridge West Landing, Tongling Gate (x ∈ [-134, -36], z ∈ [-112, +24])
  addPlateauSlab(-83, -44, 94, 136, 0, 24);
  // East Plateau: East Scenic Drive, Launch Parking, Bridge East Landing (x ∈ [+38, +250], z ∈ [-64, +24])
  addPlateauSlab(144, -20, 212, 88, 0, 24);
  // Far-East Overlook Plateau: Rainbow Waterfall Overlook Road & Cliff Deck (x ∈ [+140, +250], z ∈ [-198, -64])
  addPlateauSlab(195, -131, 110, 134, 0, 24);
  // Outer North Rim Backdrop (z ∈ [-252, -206])
  addPlateauSlab(-170, -229, 180, 46, 0, 24);
  addPlateauSlab(210, -229, 100, 46, 0, 24);

  // 六块台地保留各自的纹理坐标和碰撞体，渲染时只提交一次。
  const plateau = new THREE.Mesh(mergeGeometries(slabs), grassMat);
  plateau.name = '双峡台地';
  plateau.receiveShadow = true;
  root.add(plateau);
  for (const slab of slabs) slab.dispose();

  // World perimeter safety containment walls
  physics.addStaticBox([0, 8, 222], [250, 12, 2]);
  physics.addStaticBox([0, 8, -242], [260, 12, 2]);
  physics.addStaticBox([500, 24, -10], [2, 60, 280]);
  physics.addStaticBox([-244, 8, 127], [2, 12, 103]);
  physics.addStaticBox([-525, -10, -92], [2, 110, 116]);
  for (const z of [-208, 24]) physics.addStaticBox([-384, -10, z], [142, 110, 2]);

  // =========================================================================
  // 2. S60 合那高速山体隧道出口 (Entry Tunnel at z = +168)
  // =========================================================================
  const entryTunnel = new THREE.Group();
  entryTunnel.position.set(0, 0, 168);
  for (const sx of [-9.2, 9.2]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7.2, 14), concreteMat);
    wall.position.set(sx, 3.6, 0);
    wall.castShadow = true;
    entryTunnel.add(wall);
    physics.addStaticBox([sx, 3.6, 168], [1.3, 3.6, 7]);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(21.4, 2.8, 14), concreteMat);
  lintel.position.set(0, 8.2, 0);
  entryTunnel.add(lintel);

  const tunnelSignTex = makeCanvasSign(
    'S60 合那高速 · 古龙山隧道',
    'GULONGSHAN & TONGLING SCENIC EXPRESSWAY',
    '#065f46',
    '#facc15'
  );
  disposableTextures.push(tunnelSignTex);
  const tunnelBoard = new THREE.Mesh(
    new THREE.BoxGeometry(17.5, 2.4, 0.35),
    new THREE.MeshBasicMaterial({ map: tunnelSignTex })
  );
  tunnelBoard.position.set(0, 8.3, -7.2);
  entryTunnel.add(tunnelBoard);

  // 洞口拱券沿行车轴向放样，山岩只落在净空之外。
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(8, 8, 14, 28, 1, true, -Math.PI / 2, Math.PI),
    concreteMat.clone()
  );
  arch.material.side = THREE.DoubleSide;
  arch.rotation.x = -Math.PI / 2;
  arch.position.y = 0.3;
  entryTunnel.add(arch);
  physics.addStaticBox([0, 8.2, 168], [10.7, 1.4, 7]);
  physics.addStaticBox([0, 3.6, 174.5], [8, 3.6, 0.3]);
  const tunnelDarkBack = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 7.2),
    new THREE.MeshBasicMaterial({ color: 0x05080f })
  );
  tunnelDarkBack.position.set(0, 3.6, 6.2);
  tunnelDarkBack.rotation.y = Math.PI;
  entryTunnel.add(tunnelDarkBack);
  physics.addStaticBox([0, 3.6, 174], [12, 3.6, 1.5]);
  root.add(entryTunnel);

  // =========================================================================
  // 3. Complete Drivable Road Network + Hub Plaza (All road dashes instanced -> 1 DC!)
  // =========================================================================
  const dashTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
  const addFlatRoad = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    dashAxis: 'z' | 'x' | 'none' = 'none'
  ) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), asphaltMat);
    road.position.set(cx, 0.07, cz);
    physics.addStaticBox([cx, 0.07, cz], [w / 2, 0.07, d / 2]);
    road.receiveShadow = true;
    root.add(road);

    if (dashAxis === 'z') {
      for (let z = cz - d * 0.5 + 4; z <= cz + d * 0.5 - 4; z += 8) {
        dashTransforms.push({ x: cx, y: 0.155, z, rotY: 0 });
      }
    } else if (dashAxis === 'x') {
      for (let x = cx - w * 0.5 + 4; x <= cx + w * 0.5 - 4; x += 8) {
        dashTransforms.push({ x, y: 0.155, z: cz, rotY: Math.PI * 0.5 });
      }
    }
  };

  // Entry Avenue: z = +92 .. +166
  addFlatRoad(0, 129, 15.5, 76, 'z');

  // Hub Plaza: x ∈ [-52, +52], z ∈ [+28, +94]
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(104, 0.16, 66),
    new THREE.MeshLambertMaterial({ map: createGranitePlazaTexture(18, 11), color: 0x969893 })
  );
  plaza.position.set(0, 0.08, 61);
  plaza.receiveShadow = true;
  root.add(plaza);
  physics.addStaticBox([0, 0.08, 61], [52, 0.08, 33]);

  // Decorative Guanglv Teal Plaza Medallion
  const medallion = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.8, 0.19, 32), tealAccentMat);
  medallion.position.set(0, 0.09, 60);
  medallion.receiveShadow = true;
  root.add(medallion);
  const innerRing = new THREE.Mesh(
    new THREE.CylinderGeometry(9.6, 9.6, 0.21, 64),
    styleUnifier.getToonMaterial(0x727d72)
  );
  innerRing.position.set(0, 0.1, 60);
  innerRing.receiveShadow = true;
  root.add(innerRing);

  // 东岸低路止于桥下步道，向东接入山路。
  riverRoad(root, ctx, asphaltMat, laneWhiteMat, laneGoldMat, concreteMat);
  addFlatRoad(45, 6, 14, 28, 'none'); // Launch Pier Parking Lot

  buildRoads(root, ctx);
  addFlatRoad(156, -151, 26, 26);
  addFlatRoad(49, -30, 17, 17);
  addFlatRoad(-54, 70, 14, 34);

  // 西岸低路保留通灵停车区和接驳点。
  westDrive(root, ctx, asphaltMat, laneWhiteMat, laneGoldMat, concreteMat);
  const block = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    solid = false
  ) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    root.add(m);
    if (solid) physics.addStaticBox([x, y, z], [w / 2, h / 2, d / 2]);
  };
  // 车位面向车道，中央横道直达红门，候车亭避开接驳触发点。
  block(-114, 0.065, -34, 24, 0.13, 32, asphaltMat, true);
  block(-128, 0.07, -34, 4, 0.14, 5, graniteMat, true);
  block(-124, 0.147, -34, 8, 0.024, 4.8, graniteMat);
  for (let i = 0; i < 10; i++) block(-119 + i * 1.05, 0.156, -34, 0.54, 0.024, 3.6, laneWhiteMat);
  for (let i = 0; i <= 4; i++) block(-114, 0.154, -28 + i, 3, 0.02, 0.09, tealAccentMat);
  for (let i = 0; i <= 3; i++) block(-120 + i * 3.45, 0.154, -46, 0.12, 0.02, 5.8, laneWhiteMat);
  for (const z of [-48, -44])
    for (const x of [-127, -123]) block(x, 1.44, z, 0.2, 2.7, 0.2, woodMat, true);
  const canopy = eaves(6, 6, 1.15, roofDarkMat);
  canopy.position.set(-125, 2.78, -46);
  root.add(canopy);
  block(-126.6, 0.47, -46, 0.7, 0.68, 3.4, woodMat, true);
  for (const [x, z, d] of [
    [-113, 14, 12],
    [-95, 10, 36],
    [-95, -25, 12],
  ]) {
    block(x, 0.28, z, 0.64, 0.56, d, rockMat, true);
    block(x, 0.59, z, 0.78, 0.1, d, concreteMat);
  }

  // Return Highway Spur (South-West from Plaza to Return Gantry at x = -84, z = +126)
  block(-84, 0.065, 95, 14, 0.13, 74, asphaltMat, true);
  for (let z = 70; z < 132; z += 8) dashTransforms.push({ x: -84, y: 0.155, z, rotY: 0 });

  // Parking bay markings at Hub East Parking (+34, +68)
  for (let i = 0; i < 5; i++) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.19, 6.2), laneWhiteMat);
    line.position.set(22 + i * 5.2, 0.1, 74);
    root.add(line);
  }

  // =========================================================================
  // 4. 古龙山高空峡谷景观大桥 (Sky Bridge at z = -52, y = +6.5m over Emerald River!)
  // =========================================================================
  const bridgeY = 6.5;
  const bridgeW = 12.2;

  // Level Main Bridge Deck: x = +16 -> -28 (center x = -6, length = 44m)
  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(44.4, 1.1, bridgeW), asphaltMat);
  mainDeck.position.set(-6, bridgeY - 0.55, -52);
  mainDeck.receiveShadow = true;
  mainDeck.castShadow = true;
  root.add(mainDeck);
  physics.addStaticBox([-6, bridgeY - 0.55, -52], [22.2, 0.55, bridgeW * 0.5]);

  // Centerline dashes on bridge deck (added to shared InstancedMesh!)
  for (let x = -24; x <= 14; x += 6) {
    dashTransforms.push({ x, y: bridgeY + 0.05, z: -52, rotY: Math.PI * 0.5 });
  }

  // Emit ALL road & bridge centerline dashes as 1 single InstancedMesh Draw Call!
  if (dashTransforms.length > 0) {
    const dashGeo = new THREE.BoxGeometry(0.22, 0.018, 3.4);
    const dashInst = new THREE.InstancedMesh(dashGeo, laneGoldMat, dashTransforms.length);
    const dDummy = new THREE.Object3D();
    dashTransforms.forEach((d, idx) => {
      dDummy.position.set(d.x, d.y, d.z);
      dDummy.rotation.set(0, d.rotY, 0);
      dDummy.updateMatrix();
      dashInst.setMatrixAt(idx, dDummy.matrix);
    });
    dashInst.instanceMatrix.needsUpdate = true;
    root.add(dashInst);
  }

  // 临水侧留出扇形视野。栏杆碰撞连续，横杆下方可以看见漂流。
  const rail = (a: number, b: number, z: number) => {
    physics.addStaticBox([(a + b) / 2, 7.08, z], [(b - a) / 2, 0.58, 0.1]);
    for (const h of [0.36, 1.06]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.09, 0.1), tealAccentMat);
      bar.position.set((a + b) / 2, bridgeY + h, z);
      root.add(bar);
    }
    for (let x = a; x <= b; x += 1.8) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), bridgeRailMat);
      post.position.set(x, 7.05, z);
      root.add(post);
    }
  };
  for (const side of [-1, 1]) {
    const rz = -52 + side * 5.85;
    if (side > 0) rail(-28, 16, rz);
    else {
      rail(-28, 2, rz);
      rail(10, 16, rz);
      rail(2, 10, -63);
      addSlopedSlab(
        root,
        ctx,
        [6, 6.5, -58],
        [6, 6.5, -63.2],
        8,
        0.7,
        woodMat,
        'pbr-wood-boardwalk'
      );
      for (const x of [2, 10])
        addRoadGuardrail(root, ctx, [x, 6.5, -58], [x, 6.5, -63], 1, tealAccentMat);
    }
  }
  for (const z of [-58, -46]) {
    const girder = new THREE.Mesh(new THREE.BoxGeometry(44, 0.46, 0.46), tealAccentMat);
    girder.position.set(-6, 5.43, z);
    root.add(girder);
  }
  for (const x of [2.25, 9.75]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 6.4), redArchMat);
    beam.position.set(x, 5.6, -60);
    root.add(beam);
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 6.6), redArchMat);
    strut.rotation.x = 0.4;
    strut.position.set(x, 4.24, -59.5);
    root.add(strut);
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.33, 2.6, 0.33), tealAccentMat);
    brace.position.set(x, 4.17, -56.5);
    root.add(brace);
  }
  // Towering Karst Canyon Bridge Piers & Arch Pylons (video 01:04 hero silhouette!) + Instanced Cables (1 DC!)
  const cableInstances: Array<{ x: number; y: number; z: number; rotZ: number; len: number }> = [];
  for (const px of [-24, 20]) {
    for (const pz of [-56.4, -47.6]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 26, 2.2), concreteMat);
      pier.position.set(px, bridgeY - 13.5, pz);
      pier.castShadow = true;
      root.add(pier);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(1.74, 1.5, 1.74), tealAccentMat);
      collar.position.set(px, 4.68, pz);
      root.add(collar);
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 16, 1.5), bridgeRailMat);
      pylon.position.set(px, bridgeY + 8, pz);
      pylon.castShadow = true;
      root.add(pylon);
      physics.addStaticBox([px, 14.1, pz], [0.75, 8.4, 0.75]);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 11.4), tealAccentMat);
    crossBeam.position.set(px, bridgeY + 14.5, -52);
    root.add(crossBeam);

    for (const offset of [-14, -9, -4, 4, 9, 14]) {
      for (const pz of [-57.2, -46.8]) {
        const dx = offset;
        const dy = -13.5 - (Math.max(0, px + offset - 16, -28 - px - offset) * 6.36) / 36;
        const len = Math.hypot(dx, dy);
        cableInstances.push({
          x: px + dx * 0.5,
          y: bridgeY + 14.2 + dy * 0.5,
          z: pz,
          rotZ: Math.atan2(dx, -dy),
          len,
        });
      }
    }
  }
  if (cableInstances.length > 0) {
    const cableGeo = new THREE.CylinderGeometry(0.06, 0.06, 1, 5);
    const cableInst = new THREE.InstancedMesh(cableGeo, bridgeRailMat, cableInstances.length);
    const cDummy = new THREE.Object3D();
    cableInstances.forEach((c, idx) => {
      cDummy.position.set(c.x, c.y, c.z);
      cDummy.rotation.set(0, 0, c.rotZ);
      cDummy.scale.set(1, c.len, 1);
      cDummy.updateMatrix();
      cableInst.setMatrixAt(idx, cDummy.matrix);
    });
    cableInst.instanceMatrix.needsUpdate = true;
    root.add(cableInst);
  }

  // =========================================================================
  // 5. Iconic Scenic Architecture: 古龙山大峡谷门楼牌坊 & 广旅游客中心 & 观瀑木栈台
  // =========================================================================
  // 5A. 古龙山大峡谷传统飞檐牌坊大门 at (0, 0, +28) (video 00:57!)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0, 28);
  for (const gx of [-8.8, -4.4, 4.4, 8.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 8.6, 10), woodMat);
    col.position.set(gx, 4.3, 0);
    col.castShadow = true;
    gateGroup.add(col);
    physics.addStaticCylinder([gx, 4.3, 28], 4.3, 0.55);

    const baseStone = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.85, 0.9, 8), graniteMat);
    baseStone.position.set(gx, 0.45, 0);
    gateGroup.add(baseStone);
  }
  for (const [y, width, d, h] of [
    [8.4, 24, 6, 2],
    [10, 15, 4.6, 1.65],
  ]) {
    const roof = eaves(width, d, h, roofDarkMat);
    roof.position.y = y;
    gateGroup.add(roof);
    for (const z of [-1, 1]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.44, 1), redArchMat);
      beam.position.set(0, y - 0.15, z);
      gateGroup.add(beam);
      for (let x = -8; x <= 8; x += 2) {
        if (Math.abs(x) > width * 0.4) continue;
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.36, 3.2), woodMat);
        bracket.position.set(x, y + 0.07, z);
        gateGroup.add(bracket);
      }
    }
  }
  const gateSignTex = makeCanvasSign(
    '古 龙 山 大 峡 谷',
    'GUANGXI TOURISM · GULONGSHAN GRAND CANYON',
    '#1f2937',
    '#d97706',
    '#fef3c7',
    '#fbbf24'
  );
  disposableTextures.push(gateSignTex);
  const gatePlaque = new THREE.Mesh(
    new THREE.BoxGeometry(10.8, 2.3, 0.32),
    new THREE.MeshBasicMaterial({ map: gateSignTex })
  );
  gatePlaque.position.set(0, 7.1, 0.55);
  gateGroup.add(gatePlaque);
  const gatePlaqueBack = gatePlaque.clone();
  gatePlaqueBack.position.z = -0.55;
  gatePlaqueBack.rotation.y = Math.PI;
  gateGroup.add(gatePlaqueBack);
  root.add(gateGroup);

  // Carved Limestone Landmark Boulder beside the Gate (video 00:57 red stone carving!)
  const limestoneMat = styleUnifier.getToonMaterial(0x7c847e);
  const stoneMonument = new THREE.Mesh(new THREE.DodecahedronGeometry(2.8, 1), limestoneMat);
  stoneMonument.scale.set(1.2, 0.93, 0.69);
  stoneMonument.rotation.z = 0.24;
  stoneMonument.position.set(-14.5, 1.94, 34);
  stoneMonument.castShadow = true;
  root.add(stoneMonument);
  const boulderTex = makeCanvasSign(
    '古龙山',
    '4A 喀斯特暗河奇观',
    '#7c847e',
    '#b91c1c',
    '#dc2626',
    '#fef2f2'
  );
  disposableTextures.push(boulderTex);
  const boulderFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.6),
    new THREE.MeshBasicMaterial({ map: boulderTex })
  );
  boulderFace.position.set(-14.5, 2.24, 36.15);
  root.add(boulderFace);
  physics.addStaticBox([-14.5, 2.8, 34], [3.2, 3.0, 2.1]);

  // 5B. 广旅双峡游客服务中心 Pavilion at (-36, 0, +64)
  const visitorCenter = new THREE.Group();
  visitorCenter.position.set(-36, 0, 64);
  const vcBody = new THREE.Mesh(new THREE.BoxGeometry(18, 5.4, 12), graniteMat);
  vcBody.position.set(0, 2.7, 0);
  vcBody.castShadow = true;
  vcBody.receiveShadow = true;
  visitorCenter.add(vcBody);
  const vcRoof = eaves(23, 17, 3.3, roofDarkMat);
  vcRoof.position.y = 5.5;
  visitorCenter.add(vcRoof);
  for (let j = -2; j <= 2; j++) {
    const window = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.9, 2.08), tealAccentMat);
    window.position.set(9.04, 1.75, j * 2.32);
    visitorCenter.add(window);
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.26, 5.6, 0.23), woodMat);
      col.position.set(9.25, 2.8, j * 2.32 + side * 1.14);
      visitorCenter.add(col);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(3.1, 2.6, 0.2), tealAccentMat);
      glass.position.set(j * 3.5, 2.3, side * 6);
      visitorCenter.add(glass);
    }
  }
  const vcSignTex = makeCanvasSign(
    '广旅双峡游客中心',
    '古龙山漂流 · 通灵徒步 · 观光接驳站',
    '#0f766e',
    '#fbbf24'
  );
  disposableTextures.push(vcSignTex);
  // 只在前后大面印字，窄边采样纯底色，避免牌面内容挤到侧边。
  function signBoard(width: number, height: number, depth: number) {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    const uv = geometry.attributes.uv;
    for (const face of geometry.groups) {
      if ((face.materialIndex ?? 0) >= 4) continue;
      for (let i = face.start; i < face.start + face.count; i++) {
        uv.setXY(geometry.index!.getX(i), 0.003, 0.5);
      }
    }
    return geometry;
  }
  const vcSign = new THREE.Mesh(
    signBoard(11, 2.1, 0.25),
    new THREE.MeshBasicMaterial({ map: vcSignTex })
  );
  vcSign.position.set(9.49, 4.4, 0);
  vcSign.rotation.y = Math.PI * 0.5;
  visitorCenter.add(vcSign);
  root.add(visitorCenter);
  physics.addStaticBox([-36, 3.0, 64], [9.2, 3.0, 6.2]);

  // Visitor center rest benches (real interactive seats!)
  const addWoodenBench = (
    x: number,
    y: number,
    z: number,
    yaw: number,
    idPrefix: string,
    label: string
  ) => {
    const bench = new THREE.Group();
    bench.position.set(x, y, z);
    bench.rotation.y = yaw;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 0.62), woodMat);
    seat.position.y = 0.46;
    seat.castShadow = true;
    seat.userData.visualRole = 'pbr-wood-boardwalk';
    bench.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.48, 0.1), woodMat);
    back.position.set(0, 0.76, -0.26);
    bench.add(back);
    for (const lx of [-1.25, 1.25]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, 0.52), roofDarkMat);
      leg.position.set(lx, 0.23, 0);
      bench.add(leg);
    }
    root.add(bench);
    // 椅背在局部负 Z，角色面向也以负 Z 为前，坐下和起身均需朝向椅前。
    ctx.registerBenchSeats(idPrefix, label, x, z, y + 0.52, yaw + Math.PI, 3.0, 2, true);
  };

  addWoodenBench(-22, 0.16, 56, Math.PI * 0.5, 'gl-hub-bench-1', '游客广场休憩长椅');
  addWoodenBench(-22, 0.16, 68, Math.PI * 0.5, 'gl-hub-bench-2', '游客广场休憩长椅');
  addWoodenBench(-115, 0.03, 5, -Math.PI / 2, 'gl-creek-bench', '竹溪小憩');
  addWoodenBench(13, 0.16, 46, -Math.PI * 0.5, 'gl-hub-bench-3', '古龙山牌坊观景长椅');

  // 5C. Walkable Scenic Descent Boardwalk from Hub Gate / Launch Parking -> 古劳峡起漂码头 (+19.5, -5.6, +12)
  const deckMat = styleUnifier.getToonMaterial(0x9a6b3e);
  addSlopedSlab(
    root,
    ctx,
    [38, 0.15, 12],
    [25, -5.5, 12],
    5.4,
    0.48,
    deckMat,
    'pbr-wood-boardwalk'
  );
  for (const z of [9.5, 14.5])
    addRoadGuardrail(root, ctx, [38, 0.15, z], [25, -5.5, z], 1.05, woodMat);
  for (const z of [5.2, 18.8])
    addRoadGuardrail(root, ctx, [15.8, -5.5, z], [25, -5.5, z], 1, woodMat);
  physics.addStaticBox([15.75, -5.05, 12], [0.09, 0.5, 7]);
  // 上岸后向东沿水边绕至观瀑栏。
  addSlopedSlab(
    root,
    ctx,
    [99.95, -14.05, -159],
    [111, -14.05, -159],
    5,
    0.45,
    deckMat,
    'pbr-wood-boardwalk'
  );
  for (const z of [-161.4, -156.6])
    addRoadGuardrail(root, ctx, [100, -14.05, z], [111, -14.05, z], 1, woodMat);
  addRoadGuardrail(root, ctx, [110.8, -14.05, -161.4], [110.8, -14.05, -156.6], 1, woodMat);
  for (const x of [101, 105, 110])
    for (const z of [-161, -157]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.35, 11, 8), woodMat);
      post.position.set(x, -19.6, z);
      root.add(post);
    }
  // Floating/Piled Wooden Launch Pier at (+19.5, -5.6, +12) right beside the emerald river!
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.5, 14), deckMat);
  pierDeck.position.set(20.5, -5.75, 12);
  pierDeck.receiveShadow = true;
  pierDeck.castShadow = true;
  pierDeck.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(pierDeck);
  physics.addStaticBox([20.5, -5.75, 12], [4.75, 0.25, 7]);

  riverCamp(root, ctx, woodMat, roofDarkMat, redArchMat, goldTrimMat);
  const pierSignTex = makeCanvasSign(
    '古劳峡 · 暗河漂流起漂码头',
    '按 [F] 穿救生衣登艇 · 自己掌舵 / 随水漂流',
    '#0369a1',
    '#facc15'
  );
  disposableTextures.push(pierSignTex);
  const pierSign = new THREE.Mesh(
    signBoard(5.6, 1.5, 0.2),
    new THREE.MeshBasicMaterial({ map: pierSignTex })
  );
  pierSign.position.set(21.5, -3.5, 18.2);
  pierSign.rotation.y = Math.PI;
  root.add(pierSign);

  // 5D. Cantilevered 128m Rainbow Waterfall Overlook Deck at (+142, 0.12, -148)
  const overlookDeck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 18), deckMat);
  overlookDeck.position.set(142, 0.08, -148);
  overlookDeck.receiveShadow = true;
  overlookDeck.castShadow = true;
  overlookDeck.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(overlookDeck);
  physics.addStaticBox([142, 0.08, -148], [8, 0.25, 9]);
  addRoadGuardrail(root, ctx, [134.2, 0.3, -156.8], [134.2, 0.3, -139.2], 1.1, woodMat, true);
  addRoadGuardrail(root, ctx, [134.2, 0.3, -156.8], [149.8, 0.3, -156.8], 1.1, woodMat, true);
  addRoadGuardrail(root, ctx, [134.2, 0.3, -139.2], [149.8, 0.3, -139.2], 1.1, woodMat, true);
  addWoodenBench(140, 0.34, -144, -Math.PI * 0.5, 'gl-waterfall-bench', '彩虹瀑布观景长椅');

  // =========================================================================
  // 6. Auto-generated Return Highway Gantry -> Hub Port!
  // =========================================================================
  const hubMeta =
    ctx.allWorlds.find((w) => w.isHub) ??
    ctx.allWorlds.find((w) => w.id !== 'world-gulongshan' && !w.isPlaceholder);

  if (hubMeta) {
    const returnPortal: WorldPortalConfig = {
      id: `gulongshan-return-${hubMeta.id}`,
      targetWorldId: hubMeta.id,
      position: [-84, 0, 126],
      yaw: Math.PI,
      triggerWidth: 13.5,
      triggerHeight: 7,
      triggerDepth: 9,
      transitionType: hubMeta.defaultTransition,
      signTitle: `返程 · ${hubMeta.highwaySignTitle}`,
      signSubtitle: `RETURN TO ${hubMeta.highwaySignEn}`,
      roadCode: hubMeta.roadCode,
      distanceLabel: `${hubMeta.distanceKm.toFixed(1)} km`,
      accentColor: hubMeta.themeColor,
    };
    const returnGantry = createHighwayGantry(returnPortal, styleUnifier, physics);
    root.add(returnGantry);
    portals.push(returnPortal);
    ctx.registerPortal(returnPortal);
  }

  // =========================================================================
  // 7. 景区行道树与停车院绿化
  // =========================================================================
  const treePositions: Array<[number, number, number]> = [];
  const tryTree = (x: number, z: number) => {
    // Keep all roads, plazas, canyon gorges, and sinkhole clean
    if (Math.abs(x) < 12 && z > 26 && z < 175) return; // entry road
    if (Math.abs(x) < 58 && z > 24 && z < 98) return; // hub plaza
    if (Math.abs(x - shoreX(z)) < 11 && z > -60 && z < 66) return; // east road
    if (Math.abs(x + 104) < 14 && z > -60 && z < 66) return; // west road
    if (Math.abs(z - 58) < 10 && x > -115 && x < -45) return; // south-west road
    if (Math.abs(z + 52) < 11 && x > -112 && x < 64) return; // sky bridge corridor
    if (Math.abs(x + 84) < 12 && z > 54 && z < 138) return; // return highway
    if (Math.abs(z - 8) < 10 && x > 44 && x < 166) return; // overlook east spur
    if (Math.abs(x - 156) < 14 && z > -168 && z < 16) return; // overlook north spur
    if (x > -34 && x < 140 && z < 24) return; // gulong canyon gorge
    if (
      (x < -125 && z < 24) ||
      (z < -110 && x < 140) ||
      (z < 24 && x > -38 && x < 140) ||
      (z > 165 && Math.abs(x) < 20)
    )
      return; // tongling sinkhole
    treePositions.push([x, 0, z]);
  };

  for (let i = 0; i < 120; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const radius = 58 + ((i * 37) % 145);
    const tx = Math.cos(angle) * radius;
    const tz = 18 + Math.sin(angle) * radius;
    tryTree(tx, tz);
  }
  const palms: Vec3Tuple[] = [],
    beds: Vec3Tuple[] = [];
  for (const side of [-1, 1]) {
    for (const z of [90]) {
      const x = side * 19;
      const border = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 0.56, 24), concreteMat);
      border.position.set(x, 0.28, z);
      root.add(border);
      physics.addStaticCylinder([x, 0.28, z], 0.28, 2.7);
      palms.push([x, 0.56, z]);
      for (let i = 0; i < 8; i++)
        beds.push([x + 1.62 * Math.cos(i * 0.785), 0.55, z + 1.62 * Math.sin(i * 0.785)]);
    }
    treePositions.push([side * 13, 0, 25.6], [side * 42, 0, 25.3]);
    if (side > 0)
      for (let i = 0; i < 13; i += 3) {
        const z = -38 + i * 2.9;
        treePositions.push([shoreX(z) + 10 + 1.5 * Math.sin(i * 2.3), 0, z]);
      }
    for (let i = 0; i < 17; i++) {
      if (i % 3 !== 1 && (side > 0 || i > 5))
        treePositions.push([
          -104 + side * (12.5 + 1.6 * Math.sin(i * 5)),
          0,
          -11 + i * 3.15 + Math.cos(i),
        ]);
    }
  }
  // 终点栈道沿水留出接驳出入口，两侧栏柱阻止误入深潭。
  fenceEnd(88, -152, 100, -152);
  fenceEnd(100, -152, 100, -156.5);
  fenceEnd(100, -161.5, 100, -168);
  fenceEnd(100, -168, 88, -168);
  fenceEnd(88, -168, 88, -152);
  function fenceEnd(x: number, z: number, a: number, b: number) {
    const length = Math.hypot(a - x, b - z),
      angle = Math.atan2(a - x, b - z);
    for (let i = 0; i <= Math.ceil(length / 2.5); i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.08, 8), woodMat);
      const t = i / Math.ceil(length / 2.5);
      post.position.set(x + (a - x) * t, -13.5, z + (b - z) * t);
      root.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, length), woodMat);
    bar.position.set((x + a) / 2, -13, (z + b) / 2);
    bar.rotation.y = angle;
    root.add(bar);
    physics.addStaticBox([(x + a) / 2, -13.5, (b + z) / 2], [0.075, 0.55, length / 2], angle);
  }
  const palmsGroup = createNanningPalmTrees(styleUnifier, palms);
  const flowerGroup = createBougainvilleaBeds(styleUnifier, beds);
  flowerGroup.traverse((o) => (o.castShadow = false));
  // 让桥头和观景支路标牌前方留出净空，连同对应的树干碰撞一起移除。
  for (let i = treePositions.length - 1; i >= 0; i--) {
    const [x, , z] = treePositions[i];
    if (
      roadAt(x, z).d < 9 ||
      (x < -88 && x > -131 && z < -14 && z > -61) ||
      Math.hypot(x - 65, z + 42) < 5.5 ||
      Math.hypot(x - 144, z - 15) < 5.5
    )
      treePositions.splice(i, 1);
  }
  const grove = createInstancedTrees(styleUnifier, treePositions, 707);
  root.add(grove, palmsGroup, flowerGroup);
  // 林冠保留投影，细树干由接触阴影补足。
  if (grove.children[0]) grove.children[0].castShadow = false;
  // 观景台投影下两岸的林冠依地势起伏，外侧坡面留出断崖。
  const slopeTrees: Vec3Tuple[] = [];
  for (let i = 0; i < 115; i++) {
    const u = (i * 0.61803399) % 1,
      v = (i * 0.397823) % 1;
    const z = -62 - 24 * u;
    const x = i % 2 === 0 ? -9 - 21 * v : 17 + 6 * v;
    // 加宽河口后将坡林退到山脊，避开水道上方的悬空位置。
    if ((z < -75 && x > 0) || (x < -7 && z < -78) || (x < 0 ? x > -17 : x < 21)) continue;
    slopeTrees.push([x, -0.5, z]);
  }
  const fringe = createInstancedTrees(styleUnifier, slopeTrees, 731);
  fringe.traverse((o) => (o.castShadow = false));
  root.add(fringe);
  for (const [x, y, z] of [...palms, ...treePositions])
    physics.addStaticCylinder([x, y + 2, z], 2, 0.31);
  // 谷口护栏沿路基边缘收口，通向起漂台和桥面的缺口留空。
  const fence = (x: number, z: number, a: number, b: number) => {
    const n = Math.ceil(Math.hypot(a - x, b - z) / 2.6);
    for (let i = 0; i <= n; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 1.16, 7), woodMat);
      post.position.set(x + ((a - x) * i) / n, 0.57, z + ((b - z) * i) / n);
      root.add(post);
    }
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.13, 0.15, Math.hypot(a - x, b - z)),
      woodMat
    );
    bar.position.set((x + a) / 2, 1, (z + b) / 2);
    bar.rotation.y = Math.atan2(a - x, b - z);
    root.add(bar);
    physics.addStaticBox(
      [(x + a) / 2, 0.62, (b + z) / 2],
      [0.09, 0.62, Math.hypot(a - x, b - z) / 2],
      bar.rotation.y
    );
  };
  fence(-36, 24, 38, 24);
  fence(38, 24, 38, 14.6);
  fence(38, 9.4, 38, -28);
  fence(38, -32, 38, -45);
  // 低岸步道从停车侧袋折向桥腹，向北看桥塔和河道。
  addSlopedSlab(
    root,
    ctx,
    [38, 0.15, -30],
    [24, 0.15, -30],
    4,
    0.44,
    deckMat,
    'pbr-wood-boardwalk'
  );
  addSlopedSlab(
    root,
    ctx,
    [24, 0.15, -28],
    [24, 0.15, -44],
    4.1,
    0.44,
    deckMat,
    'pbr-wood-boardwalk'
  );
  addSlopedSlab(
    root,
    ctx,
    [21, 0.15, -42],
    [27, 0.15, -42],
    5,
    0.54,
    deckMat,
    'pbr-wood-boardwalk'
  );
  fence(38, -28, 22, -28);
  fence(38, -32, 26, -32);
  fence(26, -32, 26, -39.5);
  fence(22, -28, 22, -39.5);
  fence(21, -44.5, 27, -44.5);
  fence(21, -39.5, 21, -44.5);
  fence(27, -39.5, 27, -44.5);
  for (const z of [-30, -36, -43])
    for (const x of [22.5, 25.5]) block(x, -5, z, 0.39, 10, 0.4, woodMat);
  fence(-36, 24, -36, -45);
  block(-36, 0.17, -10.5, 0.48, 0.34, 69, rockMat);
  block(-36, 0.17, -86, 0.48, 0.34, 52, rockMat);
  fence(-36, -60, -36, -112);
  fence(38, -60, 38, -64);
  fence(38, -64, 140, -64);
  fence(140, -64, 140, -139);
  fence(140, -157, 140, -198);
  fence(-130, -112, -36, -112);
  fence(-130, -112, -130, -37);
  fence(-130, -31, -130, 24);
  fence(-243, 24, -130, 24);
  fence(140, -198, 244, -198);
  // 广场地面嵌入铜鼓放射纹。
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const ray = new THREE.Mesh(new THREE.ConeGeometry(0.48, 4, 3), goldTrimMat);
    ray.rotation.order = 'YXZ';
    ray.rotation.x = Math.PI / 2;
    ray.rotation.y = a;
    ray.scale.z = 0.025;
    ray.position.set(6.8 * Math.sin(a), 0.222, 60 + 6.8 * Math.cos(a));
    root.add(ray);
  }

  // =========================================================================
  // 8. Scenic NPCs (Safety Marshal, Guide, Shuttle Staff, Tourists) + Horn Wave!
  // =========================================================================
  const spawnNpc = (
    pos: Vec3Tuple,
    yaw: number,
    shirtHex: number,
    hatHex: number,
    bubbles: string[]
  ) => {
    const g = new THREE.Group();

    const legs = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.24, 0.85, 8),
      styleUnifier.getToonMaterial(0x1e293b)
    );
    legs.position.y = 0.42;
    g.add(legs);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.24, 0.72, 8),
      styleUnifier.getToonMaterial(shirtHex)
    );
    torso.position.y = 1.15;
    torso.castShadow = false;
    g.add(torso);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.23, 10, 8),
      styleUnifier.getToonMaterial(0xf5cfa8)
    );
    head.position.y = 1.68;
    g.add(head);

    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.29, 0.16, 10),
      styleUnifier.getToonMaterial(hatHex)
    );
    hat.position.y = 0.16;
    head.add(hat);
    // 局部坐标合批身体，帽子随头部响应鸣笛。
    batchStructures(g, new Set([head]));
    g.position.set(pos[0], pos[1], pos[2]);
    g.rotation.y = yaw;

    const bubbleMaps = bubbles.map(makeBubbleTexture);
    const bTex = bubbleMaps[0];
    disposableTextures.push(...bubbleMaps);
    const bMat = new THREE.SpriteMaterial({ map: bTex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(bMat);
    sprite.position.set(0, 2.55, 0);
    sprite.scale.set(3.6, 0.9, 1);
    g.add(sprite);

    root.add(g);
    npcs.push({
      root: g,
      head,
      baseYaw: yaw,
      waveTimer: 0,
      bubbleSprite: sprite,
      bubbleTimer: 4 + Math.random() * 4,
      bubbles,
      bubbleIndex: 0,
      bubbleMaps,
    });
  };

  spawnNpc([24, 0.16, 39.5], 0.5, 0x9d5244, 0xebce91, ['今天有新腌的酸芒果。']);
  spawnNpc([-31, 0.16, 42], 2.8, 0x553451, 0xe3ab6a, ['过桥以后，回头能看见整个镇子。']);
  spawnNpc([7, 0.16, 33], 0.3, 0x0f766e, 0xfacc15, [
    '欢迎来到古龙山·通灵大峡谷！',
    '沿镇西低路去通灵，往高空大桥看漂流。',
  ]);
  spawnNpc([-25, 0.16, 60], Math.PI * 0.45, 0x0284c7, 0xffffff, [
    '两座峡谷车程仅3分钟，一漂一走最地道！',
    '东边起漂码头可体验穿山暗河！',
  ]);
  spawnNpc([23.5, -5.5, 15], -Math.PI * 0.6, 0xf97316, 0xfacc15, [
    '走近皮划艇按 [F] 穿救生衣开漂啦！',
    '推荐趣味畅漂，也能随时切松弛观光模式！',
  ]);
  spawnNpc([139, 0.34, -146], -Math.PI * 0.5, 0xec4899, 0xfde047, [
    '哇！古龙山大瀑布阳光下真的有彩虹！',
    '快看下面，漂流艇刚从穿山溶洞穿出来！',
  ]);
  spawnNpc([-120, 0.16, -30], Math.PI * 0.5, 0x10b981, 0x065f46, [
    '欢迎走进通灵大峡谷“侏罗纪植物走廊”！',
    '按 P 拍下完整桫椤，收进双峡相册。',
  ]);

  const unsubHorn = ctx.onHorn((actorPos) => {
    for (const npc of npcs) {
      const dist = Math.hypot(npc.root.position.x - actorPos[0], npc.root.position.z - actorPos[2]);
      if (dist < 28) {
        npc.waveTimer = 2.4;
        npc.root.rotation.y = Math.atan2(
          actorPos[0] - npc.root.position.x,
          actorPos[2] - npc.root.position.z
        );
      }
    }
  });

  // Add subtle signage along the ring road directing drivers to Sky Bridge / Tongling / Waterfall Overlook
  const addRoadSignPost = (x: number, z: number, yaw: number, title: string, sub: string) => {
    const post = new THREE.Group();
    post.position.set(x, 0, z);
    post.rotation.y = yaw;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 3.45, 8), roofDarkMat);
    pole.position.y = 1.725;
    post.add(pole);
    const tex = makeCanvasSign(title, sub, '#065f46', '#facc15', '#ffffff', '#fde68a');
    disposableTextures.push(tex);
    const board = new THREE.Mesh(
      signBoard(4.8, 1.35, 0.18),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.set(0, 4.1, 0);
    post.add(board);
    root.add(post);
    physics.addStaticCylinder([x, 1.725, z], 1.725, 0.16);
    physics.addStaticBox([x, 4.1, z], [2.4, 0.675, 0.09], yaw);
  };

  addRoadSignPost(48, 36, -Math.PI * 0.15, '↑ 起漂码头 / 高空大桥', '东行 → 彩虹大瀑布观景台');
  addRoadSignPost(65, 16, -0.6, '东岭自驾 →', '峡谷大桥 · 观瀑台');
  addRoadSignPost(165, -39, -0.7, '← 通灵 · 峡谷大桥', '前方观瀑台 · 东岭长线');
  addRoadSignPost(168, -139, 0, '← 观瀑台', '东岭隧道 · 山顶茶亭 →');
  addRoadSignPost(-95, -14, -0.3, '← 通灵入口 · 停车', '原路返回至桥头岔口');
  addRoadSignPost(-123, -43, 1.2, '接驳候车', '前往起漂码头');
  addRoadSignPost(-119, -21, 0.92, '电驴停放 · 取车', '沿斑马线步行入谷');
  addRoadSignPost(-74, 42, 0, '↑ 峡谷大桥', '左侧低路 · 通灵入口');
  addRoadSignPost(-73, 49, 1.35, '通灵入口 ↗', '左转 · S60 返程');

  addRoadSignPost(-9.4, 99, 0.22, '← 通灵大峡谷', '雨林栈道  ·  水帘洞');
  addRoadSignPost(9.4, 99, -0.22, '古龙山漂流 →', '起漂码头  ·  跨谷桥');
  addRoadSignPost(-24, 71, 0.95, '双峡接驳站', '码头  ·  通灵雨林');
  addRoadSignPost(39, 7, 0.9, '↓ 起漂码头', '沿木栈道步行至河岸');
  batchStructures(root, new Set(npcs.map((n) => n.root)));
  // 固定路牌只算一次世界坐标，靠近时逐帧预上传，避免转身时集中上传画布。
  const signs: { mesh: THREE.Mesh; center: THREE.Vector3; range: number; map: THREE.Texture }[] = [];
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshBasicMaterial) || !mesh.material.map) return;
    signs.push({
      mesh, center: mesh.getWorldPosition(new THREE.Vector3()),
      range: mesh.geometry.parameters?.width > 8 ? 75 : 47, map: mesh.material.map,
    });
  });
  const prepared = new Set<THREE.Texture>();
  let pending: THREE.Texture | undefined;
  // 场景增强器在建场后替换材质。取替换后的贴图，按帧上传已解码的图层。
  // 即使从谷底进入、公路尚未可见，也能在回到红门之前完成准备。
  const afterScene = scene.onAfterRender;
  const surfaces: THREE.Mesh[] = [plateau, plaza];
  let layer = 0;
  scene.onAfterRender = function (...args) {
    afterScene.apply(this, args);
    const renderer = args[0];
    while (layer < surfaces.length * 3) {
      const material = surfaces[Math.floor(layer / 3)].material;
      if (!(material instanceof THREE.MeshStandardMaterial)) {
        layer += 3;
        continue;
      }
      const map = [material.map, material.normalMap, material.roughnessMap][layer % 3];
      if (map && !map.image?.width) break;
      layer++;
      if (map) {
        renderer.initTexture(map);
        return;
      }
    }
    if (!pending) return;
    renderer.initTexture(pending);
    prepared.add(pending);
    pending = undefined;
  };
  // Unused color reference check guard
  void redArchMat;
  void goldTrimMat;

  let elapsed = 0;
  let cover: THREE.Object3D | undefined;

  return {
    portals,
    update(dt: number, actorPos: Vec3Tuple) {
      elapsed += dt;

      root.visible =
        actorPos[2] > -315 && actorPos[0] > -154 && !(actorPos[1] < -8 && actorPos[2] > -144 && actorPos[2] < -85);
      pending = undefined;
      let nearest = Infinity;
      for (const { mesh, center, range, map } of signs) {
        const distance = center.distanceTo(ctx.camera.position);
        mesh.visible = distance < range;
        if (distance < range + 32 && distance < nearest && !prepared.has(map)) {
          pending = map;
          nearest = distance;
        }
      }
      // 车辆穿越山体时屏蔽隧道内部的雨丝。水路由原控制器独立接管。
      const tunnel =
        (actorPos[0] > 284 && actorPos[0] < 359 && Math.abs(actorPos[2] + 146) < 8) ||
        (Math.abs(actorPos[0]) < 8 && actorPos[2] > 161);
      if (tunnel) {
        cover ??= ctx.scene.getObjectByName('guanglv-weather-fx');
        if (cover) cover.visible = false;
      } else if (cover) {
        cover.visible = true;
        cover = undefined;
      }
      updateMarket();
      updateHabitat(elapsed);
      palmsGroup.visible = flowerGroup.visible = actorPos[2] > 8 && Math.abs(actorPos[0]) < 105;
      grove.visible = actorPos[1] > -9;
      fringe.visible = actorPos[2] < 3;

      for (const npc of npcs) {
        if (npc.waveTimer > 0) {
          npc.waveTimer = Math.max(0, npc.waveTimer - dt);
          npc.head.rotation.z = Math.sin(elapsed * 12) * 0.18;
          if (npc.waveTimer === 0) {
            npc.root.rotation.y = npc.baseYaw;
            npc.head.rotation.z = 0;
          }
        }
        npc.bubbleTimer -= dt;
        if (npc.bubbleTimer <= 0 && npc.bubbles.length > 1) {
          npc.bubbleTimer = 5.5 + Math.random() * 4;
          npc.bubbleIndex = (npc.bubbleIndex + 1) % npc.bubbles.length;
          const mat = npc.bubbleSprite.material as THREE.SpriteMaterial;
          mat.map = npc.bubbleMaps[npc.bubbleIndex];
        }
        // Only show speech bubble within 32m for crisp readability
        const dist = Math.hypot(
          npc.root.position.x - actorPos[0],
          npc.root.position.z - actorPos[2]
        );
        npc.root.visible = dist < 21;
        npc.bubbleSprite.visible = dist < 9 && dist > 3 && actorPos[1] > -4;
      }
    },
    dispose() {
      scene.onAfterRender = afterScene;
      if (cover) cover.visible = true;
      root.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
      unsubHorn();
      for (const tex of disposableTextures) {
        tex.dispose();
      }
      disposableTextures.length = 0;
    },
  };
}
