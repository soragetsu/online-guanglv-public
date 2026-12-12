import * as THREE from 'three';
import type { Vec3Tuple, WorldPortalConfig } from '@guanglv/shared-protocol';
import {
  GUANGLV_PALETTE,
  createHighwayGantry,
  createInstancedTrees,
  createKarstMountainRing,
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
    ctx.fillText(subtitle, 512, 74);

    ctx.fillStyle = titleHex;
    ctx.font = '900 76px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(title, 512, 162);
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

  ctx.physics.addStaticBox(
    mid,
    [width * 0.5, thickness * 0.5, fullLen * 0.5],
    yaw,
    pitch
  );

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

  const grassMat = styleUnifier.getToonMaterial(0x4b8f5c);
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
  const addPlateauSlab = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    yTop = 0,
    thickness = 4
  ) => {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w, thickness, d), grassMat);
    slab.position.set(cx, yTop - thickness * 0.5, cz);
    slab.receiveShadow = true;
    root.add(slab);
    physics.addStaticBox([cx, yTop - thickness * 0.5, cz], [w * 0.5, thickness * 0.5, d * 0.5]);
  };

  // South Plateau: S60 Tunnel, Hub Plaza, Return Gantry (z ∈ [+24, +224])
  addPlateauSlab(0, 124, 500, 200, 0, 4);
  // West-Center Plateau: West Scenic Drive, Bridge West Landing, Tongling Gate (x ∈ [-134, -36], z ∈ [-112, +24])
  addPlateauSlab(-85, -44, 98, 136, 0, 4);
  // East Plateau: East Scenic Drive, Launch Parking, Bridge East Landing (x ∈ [+38, +250], z ∈ [-64, +24])
  addPlateauSlab(144, -20, 212, 88, 0, 4);
  // Far-East Overlook Plateau: Rainbow Waterfall Overlook Road & Cliff Deck (x ∈ [+140, +250], z ∈ [-198, -64])
  addPlateauSlab(195, -131, 110, 134, 0, 4);
  // Outer North Rim Backdrop (z ∈ [-252, -206])
  addPlateauSlab(0, -229, 520, 46, 0, 4);

  // World perimeter safety containment walls
  physics.addStaticBox([0, 8, 222], [250, 12, 2]);
  physics.addStaticBox([0, 8, -242], [260, 12, 2]);
  physics.addStaticBox([244, 8, -10], [2, 12, 240]);
  physics.addStaticBox([-244, 8, -10], [2, 12, 240]);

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

  const hillCap = new THREE.Mesh(new THREE.ConeGeometry(24, 26, 8), rockMat);
  hillCap.position.set(0, 17, 6);
  entryTunnel.add(hillCap);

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
    road.receiveShadow = true;
    root.add(road);

    if (dashAxis === 'z') {
      for (let z = cz - d * 0.5 + 4; z <= cz + d * 0.5 - 4; z += 8) {
        dashTransforms.push({ x: cx, y: 0.09, z, rotY: 0 });
      }
    } else if (dashAxis === 'x') {
      for (let x = cx - w * 0.5 + 4; x <= cx + w * 0.5 - 4; x += 8) {
        dashTransforms.push({ x, y: 0.09, z: cz, rotY: Math.PI * 0.5 });
      }
    }
  };

  // Entry Avenue: z = +92 .. +166
  addFlatRoad(0, 129, 15.5, 76, 'z');

  // Hub Plaza: x ∈ [-52, +52], z ∈ [+28, +94]
  const plaza = new THREE.Mesh(new THREE.BoxGeometry(104, 0.16, 66), graniteMat);
  plaza.position.set(0, 0.08, 61);
  plaza.receiveShadow = true;
  root.add(plaza);

  // Decorative Guanglv Teal Plaza Medallion
  const medallion = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.8, 0.19, 32), tealAccentMat);
  medallion.position.set(0, 0.09, 60);
  medallion.receiveShadow = true;
  root.add(medallion);
  const innerRing = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 9.6, 0.21, 32), graniteMat);
  innerRing.position.set(0, 0.1, 60);
  innerRing.receiveShadow = true;
  root.add(innerRing);

  // East Scenic Road (x = +56, z = -54 .. +64) + Launch Pier Parking Pad
  addFlatRoad(56, 5, 12.5, 122, 'z');
  addFlatRoad(44, 6, 18, 28, 'none'); // Launch Pier Parking Lot

  // Rainbow Waterfall Overlook Road Spur: East (+56 -> +156 at z = +8), then North (+156, z = +8 -> -150)
  addFlatRoad(106, 8, 108, 11.5, 'x');
  addFlatRoad(156, -71, 11.5, 166, 'z');
  addFlatRoad(156, -152, 26, 26, 'none'); // Overlook Parking Pad

  // West Scenic Road: West Bridge Landing (-64, -52) -> Tongling Gate Parking (-106, -34) -> South to Plaza
  addFlatRoad(-86, -52, 46, 12.5, 'x');
  addFlatRoad(-104, 3, 12.5, 118, 'z');
  addFlatRoad(-78, 58, 60, 12.5, 'x');
  addFlatRoad(-114, -34, 24, 32, 'none'); // Tongling Gate Parking Lot

  // Return Highway Spur (South-West from Plaza to Return Gantry at x = -84, z = +126)
  addFlatRoad(-84, 96, 14, 72, 'z');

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

  // East Approach Ramp: x = +52 (y=0.14) -> x = +16 (y=6.5)
  addSlopedSlab(root, ctx, [52, 0.14, -52], [16, bridgeY, -52], bridgeW, 0.8, asphaltMat);
  // West Approach Ramp: x = -28 (y=6.5) -> x = -64 (y=0.14)
  addSlopedSlab(root, ctx, [-28, bridgeY, -52], [-64, 0.14, -52], bridgeW, 0.8, asphaltMat);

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
    const dashGeo = new THREE.BoxGeometry(0.28, 0.12, 3.4);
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

  // Guardrails along ramps & bridge deck (keeps vehicles safe while giving unobstructed river views!)
  for (const side of [-1, 1]) {
    const rz = -52 + side * (bridgeW * 0.5 - 0.25);
    addRoadGuardrail(root, ctx, [52, 0.14, rz], [16, bridgeY, rz], 1.15, bridgeRailMat);
    addRoadGuardrail(root, ctx, [16, bridgeY, rz], [-28, bridgeY, rz], 1.15, bridgeRailMat);
    addRoadGuardrail(root, ctx, [-28, bridgeY, rz], [-64, 0.14, rz], 1.15, bridgeRailMat);
  }

  // Towering Karst Canyon Bridge Piers & Arch Pylons (video 01:04 hero silhouette!) + Instanced Cables (1 DC!)
  const cableInstances: Array<{ x: number; y: number; z: number; rotZ: number; len: number }> = [];
  for (const px of [-24, 12]) {
    for (const pz of [-56.4, -47.6]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.2, 26, 2.2), concreteMat);
      pier.position.set(px, bridgeY - 13.5, pz);
      pier.castShadow = true;
      root.add(pier);

      const pylon = new THREE.Mesh(new THREE.BoxGeometry(1.5, 16, 1.5), bridgeRailMat);
      pylon.position.set(px, bridgeY + 8, pz);
      pylon.castShadow = true;
      root.add(pylon);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 11.4), tealAccentMat);
    crossBeam.position.set(px, bridgeY + 14.5, -52);
    root.add(crossBeam);

    for (const offset of [-14, -9, -4, 4, 9, 14]) {
      for (const pz of [-57.2, -46.8]) {
        const dx = offset;
        const dy = -13.5;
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
  const mainEave = new THREE.Mesh(new THREE.BoxGeometry(22.5, 0.85, 4.6), roofDarkMat);
  mainEave.position.set(0, 8.8, 0);
  mainEave.castShadow = true;
  gateGroup.add(mainEave);
  // Symmetrical double-tiered Guangxi scenic pavilion roof (clean ridge silhouette)
  const upperTier = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.0, 3.6), roofDarkMat);
  upperTier.position.set(0, 9.85, 0);
  upperTier.castShadow = true;
  gateGroup.add(upperTier);
  const topRidge = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.65, 1.4), goldTrimMat);
  topRidge.position.set(0, 10.65, 0);
  gateGroup.add(topRidge);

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
  stoneMonument.scale.set(1.25, 1.45, 0.72);
  stoneMonument.position.set(-14.5, 2.8, 34);
  stoneMonument.castShadow = true;
  root.add(stoneMonument);
  const boulderTex = makeCanvasSign('古龙山', '4A 喀斯特暗河奇观', '#7c847e', '#b91c1c', '#dc2626', '#fef2f2');
  disposableTextures.push(boulderTex);
  const boulderFace = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 1.6),
    new THREE.MeshBasicMaterial({ map: boulderTex })
  );
  boulderFace.position.set(-14.5, 3.0, 36.15);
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
  const vcRoof = new THREE.Mesh(new THREE.BoxGeometry(21, 1.0, 14.5), roofDarkMat);
  vcRoof.position.set(0, 5.8, 0);
  vcRoof.castShadow = true;
  visitorCenter.add(vcRoof);
  const vcSignTex = makeCanvasSign(
    '广旅双峡游客中心',
    '古龙山漂流 · 通灵徒步 · 观光接驳站',
    '#0f766e',
    '#fbbf24'
  );
  disposableTextures.push(vcSignTex);
  const vcSign = new THREE.Mesh(
    new THREE.BoxGeometry(11, 2.1, 0.25),
    new THREE.MeshBasicMaterial({ map: vcSignTex })
  );
  vcSign.position.set(9.2, 4.4, 0);
  vcSign.rotation.y = Math.PI * 0.5;
  visitorCenter.add(vcSign);
  root.add(visitorCenter);
  physics.addStaticBox([-36, 3.0, 64], [9.2, 3.0, 6.2]);

  // Visitor center rest benches (real interactive seats!)
  const addWoodenBench = (x: number, y: number, z: number, yaw: number, idPrefix: string, label: string) => {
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
    ctx.registerBenchSeats(idPrefix, label, x, z, y + 0.52, yaw, 3.0, 2, true);
  };

  addWoodenBench(-22, 0.16, 56, Math.PI * 0.5, 'gl-hub-bench-1', '游客广场休憩长椅');
  addWoodenBench(-22, 0.16, 68, Math.PI * 0.5, 'gl-hub-bench-2', '游客广场休憩长椅');
  addWoodenBench(20, 0.16, 42, -Math.PI * 0.5, 'gl-hub-bench-3', '古龙山牌坊观景长椅');

  // 5C. Walkable Scenic Descent Boardwalk from Hub Gate / Launch Parking -> 古劳峡起漂码头 (+19.5, -5.6, +12)
  // Upper landing pad at (+36, 0, +16) -> slopes down smoothly to (+21, -5.6, +12)
  const deckMat = styleUnifier.getToonMaterial(0x9a6b3e);
  addSlopedSlab(
    root,
    ctx,
    [40, 0.08, 22],
    [22, -5.5, 14],
    5.4,
    0.55,
    deckMat,
    'pbr-wood-boardwalk'
  );
  // Handrails on the launch descent walkway
  addRoadGuardrail(root, ctx, [40, 0.1, 24.5], [22, -5.5, 16.5], 1.05, woodMat, true);
  addRoadGuardrail(root, ctx, [40, 0.1, 19.5], [22, -5.5, 11.5], 1.05, woodMat, true);

  // Floating/Piled Wooden Launch Pier at (+19.5, -5.6, +12) right beside the emerald river!
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.5, 14), deckMat);
  pierDeck.position.set(20.5, -5.75, 12);
  pierDeck.receiveShadow = true;
  pierDeck.castShadow = true;
  pierDeck.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(pierDeck);
  physics.addStaticBox([20.5, -5.75, 12], [4.75, 0.25, 7]);

  const pierSignTex = makeCanvasSign(
    '古劳峡 · 暗河漂流起漂码头',
    '按 [F] 穿救生衣登艇 · 趣味畅漂 / 松弛观光漂',
    '#0369a1',
    '#facc15'
  );
  disposableTextures.push(pierSignTex);
  const pierSign = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 1.5, 0.2),
    new THREE.MeshBasicMaterial({ map: pierSignTex })
  );
  pierSign.position.set(21.5, -3.5, 18.2);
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
  // 7. Guangxi Karst Mountain Horizon Ring + Subtropical Trees along Scenic Drives
  // =========================================================================
  // Push distant horizon Karst ring outside r >= 285m so it NEVER invades Tongling Sinkhole or Gulong Waterfall!
  root.add(
    createKarstMountainRing(styleUnifier, {
      innerRadius: 285,
      outerRadius: 365,
      count: 48,
      seed: 917,
      clearAngles: [{ angle: Math.PI * 0.5, spread: 0.16 }],
    })
  );

  const treePositions: Array<[number, number, number]> = [];
  const tryTree = (x: number, z: number) => {
    // Keep all roads, plazas, canyon gorges, and sinkhole clean
    if (Math.abs(x) < 12 && z > 26 && z < 175) return; // entry road
    if (Math.abs(x) < 58 && z > 24 && z < 98) return; // hub plaza
    if (Math.abs(x - 56) < 11 && z > -60 && z < 66) return; // east road
    if (Math.abs(x + 104) < 14 && z > -60 && z < 66) return; // west road
    if (Math.abs(z - 58) < 10 && x > -115 && x < -45) return; // south-west road
    if (Math.abs(z + 52) < 11 && x > -112 && x < 64) return; // sky bridge corridor
    if (Math.abs(x + 84) < 12 && z > 54 && z < 138) return; // return highway
    if (Math.abs(z - 8) < 10 && x > 44 && x < 166) return; // overlook east spur
    if (Math.abs(x - 156) < 14 && z > -168 && z < 16) return; // overlook north spur
    if (x > -34 && x < 140 && z < 24) return; // gulong canyon gorge
    if (x < -128 && z < 20) return; // tongling sinkhole
    treePositions.push([x, 0, z]);
  };

  for (let i = 0; i < 120; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const radius = 58 + ((i * 37) % 145);
    const tx = Math.cos(angle) * radius;
    const tz = 18 + Math.sin(angle) * radius;
    tryTree(tx, tz);
  }
  // Avenue trees flanking the entry highway
  for (let z = 98; z <= 156; z += 14) {
    treePositions.push([-14, 0, z], [14, 0, z]);
  }
  root.add(createInstancedTrees(styleUnifier, treePositions, 707));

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
    g.position.set(pos[0], pos[1], pos[2]);
    g.rotation.y = yaw;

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
    torso.castShadow = true;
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
    hat.position.y = 1.84;
    g.add(hat);

    const bTex = makeBubbleTexture(bubbles[0]);
    disposableTextures.push(bTex);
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
    });
  };

  spawnNpc([7, 0.16, 33], 0.3, 0x0f766e, 0xfacc15, [
    '欢迎来到古龙山·通灵大峡谷！',
    '开车过前面的高空大桥就能到通灵峡谷哦~',
  ]);
  spawnNpc([-25, 0.16, 60], Math.PI * 0.45, 0x0284c7, 0xffffff, [
    '两座峡谷车程仅3分钟，一漂一走最地道！',
    '东边起漂码头可体验现实版永夜星河溶洞！',
  ]);
  spawnNpc([23.5, -5.5, 15], -Math.PI * 0.6, 0xf97316, 0xfacc15, [
    '走近皮划艇按 [F] 穿救生衣开漂啦！',
    '推荐趣味畅漂，也能随时切松弛观光模式！',
  ]);
  spawnNpc([139, 0.34, -146], -Math.PI * 0.5, 0xec4899, 0xfde047, [
    '哇！古龙山大瀑布阳光下真的有彩虹！',
    '快看下面，漂流艇刚从星河溶洞穿出来！',
  ]);
  spawnNpc([-120, 0.16, -30], Math.PI * 0.5, 0x10b981, 0x065f46, [
    '欢迎走进通灵大峡谷“侏罗纪植物走廊”！',
    '记得按 [F] 解锁桫椤和观音莲座蕨科普牌哦！',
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
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 4.6, 8), roofDarkMat);
    pole.position.y = 2.3;
    post.add(pole);
    const tex = makeCanvasSign(title, sub, '#065f46', '#facc15', '#ffffff', '#fde68a');
    disposableTextures.push(tex);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(4.8, 1.35, 0.18),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.set(0, 4.1, 0);
    post.add(board);
    root.add(post);
  };

  addRoadSignPost(48, 36, -Math.PI * 0.15, '↑ 起漂码头 / 高空大桥', '东行 → 彩虹大瀑布观景台');
  addRoadSignPost(65, -42, -Math.PI * 0.5, '← 古龙高空峡谷大桥', '直通通灵大峡谷（车程3分钟）');
  addRoadSignPost(-95, -46, Math.PI * 0.25, '← 通灵大峡谷景区', '侏罗纪植物研学 · 188.6m 巨瀑');
  addRoadSignPost(144, 15, Math.PI, '↑ 128m 古龙彩虹瀑布', '悬崖观景台 & 生态停车场');
  addRoadSignPost(-62, 68, Math.PI * 0.2, '← S60 合那高速返程', '前往广旅环桂出发港');

  // Unused color reference check guard
  void redArchMat;
  void goldTrimMat;

  let elapsed = 0;

  return {
    portals,
    update(dt: number, actorPos: Vec3Tuple) {
      elapsed += dt;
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
          const oldMap = mat.map;
          const nextMap = makeBubbleTexture(npc.bubbles[npc.bubbleIndex]);
          mat.map = nextMap;
          mat.needsUpdate = true;
          if (oldMap) {
            oldMap.dispose();
            const idx = disposableTextures.indexOf(oldMap);
            if (idx >= 0) disposableTextures.splice(idx, 1);
          }
          disposableTextures.push(nextMap);
        }
        // Only show speech bubble within 32m for crisp readability
        const dist = Math.hypot(npc.root.position.x - actorPos[0], npc.root.position.z - actorPos[2]);
        npc.bubbleSprite.visible = dist < 34;
      }
    },
    dispose() {
      unsubHorn();
      for (const tex of disposableTextures) {
        tex.dispose();
      }
      disposableTextures.length = 0;
    },
  };
}
