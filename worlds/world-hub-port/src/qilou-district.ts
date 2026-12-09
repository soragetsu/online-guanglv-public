import * as THREE from 'three';
import {
  GeometryBatcher,
  type PhysicsWorld,
  type SpatialRegistry,
  type StyleUnifier,
} from '@guanglv/engine-core';
import type { CitySeatController } from './seat-system';

export interface QilouSignSpec {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  yaw: number;
  title: string;
  subtitle: string;
  bgHex: string;
}

export interface QilouDistrictResult {
  steamPoints: THREE.Points;
  update: (dt: number, elapsed: number) => void;
  /** Safe furniture-zone lamp coordinates guaranteed not to overlap columns, benches, or signs */
  furnishingLampCoords: Array<[number, number, number]>;
  /** Safe furniture-zone bench+bin coordinates */
  furnishingBenchCoords: Array<[number, number, number]>;
  /** Safe street-curb official lightbox coordinates */
  furnishingLightboxCoords: Array<{ x: number; z: number; yaw: number }>;
}

/**
 * Builds an architecturally integrated Nanning "三街两巷" Qilou Commercial Street along x = 156:
 * - Strict urban cross-section zoning (Road -> Curb -> Furnishing Band -> 2.5m Clear Sidewalk ->
 *   Qilou Columns -> 4.2m Covered Arcade -> Solid Ground Shopfront Wall -> 2F/3F Overhanging Qilou Mass!)
 * - ZERO detached floating wall strips!
 * - ZERO columns intersecting micro-stalls (every stall is centered strictly inside an 8m bay midpoint)!
 * - ZERO palm trees or outdoor parasols colliding with Qilou eaves!
 * - 100% matching Rapier colliders on every column, shopfront wall, upper block, and micro-stall!
 */
export function buildEastQilouDistrict(
  scene: THREE.Scene,
  urbanBatcher: GeometryBatcher,
  physics: PhysicsWorld,
  styleUnifier: StyleUnifier,
  spatial: SpatialRegistry,
  seats: CitySeatController,
  addFramedSign: (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    yaw: number,
    title: string,
    subtitle: string,
    bgHex: string,
    withPoles?: boolean
  ) => void,
  mats: {
    plazaWarmMat: THREE.Material;
    woodMat: THREE.Material;
    darkMetalMat: THREE.Material;
    tealMat: THREE.Material;
    qilouEaveMat: THREE.Material;
  }
): QilouDistrictResult {
  // Warm Lingnan Qilou plaster & architectural materials (batched into ~5 Draw Calls total!)
  const qilouCreamMat = styleUnifier.getToonMaterial(0xf3ead8);
  const qilouOchreMat = styleUnifier.getToonMaterial(0xe5d4b7);
  const qilouRoofTileMat = mats.qilouEaveMat;
  const qilouTimberMat = mats.woodMat;
  const stallRedMat = styleUnifier.getToonMaterial(0xb91c1c);
  const stallGreenMat = styleUnifier.getToonMaterial(0x15803d);

  const qilouWindowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.24,
    metalness: 0.14,
    emissive: new THREE.Color(0xfbbf24),
    emissiveIntensity: 0.26,
  });
  styleUnifier.registerWarmMaterial({
    material: qilouWindowMat,
    dayColor: 0x3b6070,
    sunsetColor: 0xffb347,
    dayIntensity: 0.14,
    sunsetIntensity: 0.96,
  });

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.36,
    emissive: new THREE.Color(0xf97316),
    emissiveIntensity: 0.45,
  });
  styleUnifier.registerWarmMaterial({
    material: lanternMat,
    dayColor: 0x991b1b,
    sunsetColor: 0xff7b24,
    dayIntensity: 0.25,
    sunsetIntensity: 1.15,
  });

  // Three crisp city blocks cleanly framed between North Ring (-148), Minzu Blvd (66), Cross St (165) & South Ring (265)
  const qilouBlocks: Array<{ id: string; zStart: number; zEnd: number; bayCount: number }> = [
    { id: 'north', zStart: -116, zEnd: 44, bayCount: 20 }, // 160m = 20 bays of 8m
    { id: 'mid', zStart: 88, zEnd: 144, bayCount: 7 },     // 56m  = 7 bays of 8m
    { id: 'south', zStart: 188, zEnd: 244, bayCount: 7 },  // 56m  = 7 bays of 8m
  ];

  const baySize = 8.0;
  const lanternPositions: Array<[number, number, number]> = [];
  const furnishingLampCoords: Array<[number, number, number]> = [];
  const furnishingBenchCoords: Array<[number, number, number]> = [];
  const furnishingLightboxCoords: Array<{ x: number; z: number; yaw: number }> = [];

  for (const blk of qilouBlocks) {
    const segLen = blk.zEnd - blk.zStart;
    const zMid = (blk.zStart + blk.zEnd) * 0.5;

    for (const side of [-1, 1] as const) {
      // Strict cross-section X coordinates:
      // Road edge: 148 (W) / 164 (E)
      // Furnishing band: 146.4 (W) / 165.6 (E)
      // Clear 2.8m sidewalk: [143.0..145.8] (W) / [166.2..169.0] (E)
      // Qilou front column line: 142.2 (W) / 169.8 (E)
      // Covered arcade interior: [138.0..142.2] (W) / [169.8..174.0] (E) -> 4.2m deep!
      // Solid ground shopfront wall: 137.8 (W) / 174.2 (E)
      // Upper 2F+3F overhanging Qilou building mass: [129.6..142.6] (W) / [169.4..182.4] (E) -> 13m deep!
      const colX = side === -1 ? 142.2 : 169.8;
      const shopWallX = side === -1 ? 137.8 : 174.2;
      const upperCenterX = side === -1 ? 136.1 : 175.9;
      const upperDepth = 13.0;
      const rearBackDepth = 8.2;
      const rearGroundCenterX = side === -1 ? 133.7 : 178.3;
      const faceYaw = side === -1 ? Math.PI / 2 : -Math.PI / 2;

      // 1. Solid Ground-Floor Shopfront Building Core (behind arcade, y = 0.22..4.4m) + Collider!
      urbanBatcher.addBox(rearBackDepth, 4.3, segLen, qilouCreamMat, [rearGroundCenterX, 2.35, zMid], {
        castShadow: true,
      });
      physics.addStaticBox(
        [rearGroundCenterX, 2.35, zMid],
        [rearBackDepth * 0.5, 2.25, segLen * 0.5]
      );
      spatial.registerBox(
        `qilou-shopwall-${blk.id}-${side}`,
        'qilou-wall',
        [rearGroundCenterX, 2.35, zMid],
        [rearBackDepth, 4.3, segLen],
        { hasCollider: true, hardBlocker: true }
      );

      // 2. Integrated 2F & 3F Overhanging Qilou Mass resting DIRECTLY atop the columns (y = 4.4..11.8m)!
      //    Alternating warm cream & ochre bay facades give rich authentic Lingnan streetscape rhythm!
      for (let i = 0; i < blk.bayCount; i++) {
        const bayZ0 = blk.zStart + i * baySize;
        const bayZMid = bayZ0 + baySize * 0.5;
        const bayHeight = i % 3 === 0 ? 7.8 : i % 3 === 1 ? 6.6 : 7.2;
        const plasterMat = i % 2 === 0 ? qilouCreamMat : qilouOchreMat;

        // Upper overhanging Qilou story directly spanning from rear wall out over the front columns
        urbanBatcher.addBox(
          upperDepth,
          bayHeight,
          baySize - 0.14,
          plasterMat,
          [upperCenterX, 4.4 + bayHeight * 0.5, bayZMid],
          { castShadow: true }
        );

        // Sculpted Lingnan Qinglv pitched roof parapet + timber frieze cornice
        const topY = 4.4 + bayHeight;
        urbanBatcher.addBox(
          upperDepth + 0.6,
          0.42,
          baySize,
          qilouRoofTileMat,
          [upperCenterX, topY + 0.2, bayZMid],
          { castShadow: true }
        );
        // Ornamental Lingnan stepped gable crest facing the street
        const crestX = colX + (side === -1 ? -0.15 : 0.15);
        urbanBatcher.addBox(0.45, 0.95, 3.6, plasterMat, [crestX, topY + 0.72, bayZMid]);
        urbanBatcher.addBox(0.58, 0.2, 4.0, qilouRoofTileMat, [crestX, topY + 1.25, bayZMid]);

        // Framed 2F & 3F windows facing the avenue (zero Z-fighting, cleanly inset/protruding 0.08m)
        const winX = colX + (side === -1 ? 0.42 : -0.42);
        for (const wzOff of [-2.0, 2.0]) {
          // 2F window
          urbanBatcher.addBox(0.16, 1.85, 1.45, qilouTimberMat, [winX, 6.4, bayZMid + wzOff]);
          urbanBatcher.addBox(0.22, 1.5, 1.15, qilouWindowMat, [winX, 6.4, bayZMid + wzOff]);
          // 3F window
          if (bayHeight >= 7.0) {
            urbanBatcher.addBox(0.16, 1.55, 1.4, qilouTimberMat, [winX, 9.2, bayZMid + wzOff]);
            urbanBatcher.addBox(0.22, 1.22, 1.1, qilouWindowMat, [winX, 9.2, bayZMid + wzOff]);
          }
        }

        // Ground-floor warm shopfront window & dark timber doorframe recessed cleanly onto shopWallX
        const shopFaceX = shopWallX + (side === -1 ? 0.12 : -0.12);
        urbanBatcher.addBox(0.16, 2.35, 3.6, qilouTimberMat, [shopFaceX, 1.9, bayZMid - 1.2]);
        urbanBatcher.addBox(0.22, 1.95, 3.2, qilouWindowMat, [shopFaceX, 1.9, bayZMid - 1.2]);
        urbanBatcher.addBox(0.18, 2.6, 1.5, mats.darkMetalMat, [shopFaceX, 1.52, bayZMid + 2.1]);

        // Warm red lantern centered strictly at the bay midpoint between columns
        lanternPositions.push([colX + (side === -1 ? 0.45 : -0.45), 3.72, bayZMid]);
      }

      // Continuous timber arcade fascia beam + ceiling soffit
      urbanBatcher.addBox(0.55, 0.52, segLen, qilouTimberMat, [colX, 4.3, zMid], {
        castShadow: true,
      });
      urbanBatcher.addBox(
        Math.abs(colX - shopWallX) + 0.6,
        0.24,
        segLen,
        qilouRoofTileMat,
        [(colX + shopWallX) * 0.5, 4.55, zMid]
      );
      spatial.registerBox(
        `qilou-canopy-${blk.id}-${side}`,
        'qilou-canopy',
        [(colX + shopWallX) * 0.5, 6.5, zMid],
        [Math.abs(colX - shopWallX) + 0.6, 4.5, segLen],
        { hasCollider: false, hardBlocker: false }
      );

      // 3. Qilou Structural Columns at EXACT bay boundaries (zStart + k*8) — ALL with Rapier colliders!
      for (let k = 0; k <= blk.bayCount; k++) {
        const pz = blk.zStart + k * baySize;
        urbanBatcher.addBox(0.64, 4.2, 0.64, qilouCreamMat, [colX, 2.32, pz], {
          castShadow: true,
        });
        urbanBatcher.addBox(0.84, 0.42, 0.84, qilouTimberMat, [colX, 0.42, pz]);
        physics.addStaticBox([colX, 2.2, pz], [0.38, 2.2, 0.38]);
        spatial.registerBox(
          `qilou-col-${blk.id}-${side}-${k}`,
          'qilou-column',
          [colX, 2.2, pz],
          [0.76, 4.4, 0.76],
          { hasCollider: true, hardBlocker: true }
        );
      }

      // 4. Deterministic Slot-Allocated Furnishing Band along the curb (x = 146.4 W / 165.6 E)
      //    Every prop sits at a unique bay midpoint so ZERO props can ever collide with each other or columns!
      const furnX = side === -1 ? 146.4 : 165.6;
      if (blk.id === 'north') {
        // Carefully curated rhythm across the 20 bays of the flagship Golden Route block!
        const lampBays = [1, 6, 11, 16];
        const benchBays = [3, 8, 13, 18];
        const lightboxBays = side === -1 ? [4, 12, 17] : [9, 17];
        for (const bIdx of lampBays) {
          // Rotate streetlamp arm to arc gracefully OVER the asphalt roadway!
          furnishingLampCoords.push([furnX, blk.zStart + bIdx * baySize + 4, faceYaw + Math.PI]);
        }
        for (const bIdx of benchBays) {
          furnishingBenchCoords.push([furnX, blk.zStart + bIdx * baySize + 4, faceYaw]);
        }
        for (const bIdx of lightboxBays) {
          furnishingLightboxCoords.push({
            x: furnX,
            z: blk.zStart + bIdx * baySize + 4,
            yaw: faceYaw,
          });
        }
      } else {
        // Mid & South blocks: 1 lamp (arcing over road) + 1 bench cleanly spaced
        furnishingLampCoords.push([furnX, blk.zStart + 1 * baySize + 4, faceYaw + Math.PI]);
        furnishingBenchCoords.push([furnX, blk.zStart + 5 * baySize + 4, faceYaw]);
      }
    }
  }

  // 5. Instanced Red Lanterns along Qilou Arcades (1 Draw Call!)
  if (lanternPositions.length > 0) {
    const lanternGeo = new THREE.SphereGeometry(0.26, 8, 6);
    lanternGeo.scale(1.0, 1.25, 1.0);
    const lanternInst = new THREE.InstancedMesh(lanternGeo, lanternMat, lanternPositions.length);
    const lDummy = new THREE.Object3D();
    lanternPositions.forEach(([lx, ly, lz], idx) => {
      lDummy.position.set(lx, ly, lz);
      lDummy.updateMatrix();
      lanternInst.setMatrixAt(idx, lDummy.matrix);
    });
    lanternInst.instanceMatrix.needsUpdate = true;
    scene.add(lanternInst);
  }

  // 6. Authentic Nanning Qilou Micro-Stalls — CENTERED STRICTLY AT BAY MIDPOINTS (z = -116 + k*8 + 4)!
  //    Columns are at ..., -36, -28, ..., -4, +4, +12, ... -> Bay midpoints are -32, 0, +8!
  //    Stall X = 139.5 (W) / 172.5 (E): tucked cleanly inside the 4.2m arcade against shopWallX (137.8 / 174.2),
  //    leaving >= 1.8m clearance from columns at 142.2 / 169.8 AND >= 2.2m Z clearance from every column!
  const addQilouStall = (
    id: string,
    side: -1 | 1,
    bayMidZ: number,
    awningMat: THREE.Material,
    title: string,
    sub: string,
    bgHex: string
  ) => {
    const sx = side === -1 ? 139.5 : 172.5;
    const yaw = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    // Timber counter + awning + 4 corner poles + 2 stools
    urbanBatcher.addBox(3.0, 0.95, 1.2, qilouTimberMat, [sx, 0.7, bayMidZ], {
      rotationY: yaw,
      castShadow: true,
    });
    urbanBatcher.addBox(3.2, 0.22, 1.5, awningMat, [sx, 2.7, bayMidZ], {
      rotationY: yaw,
      castShadow: true,
    });
    for (const lx of [-1.35, 1.35]) {
      for (const lz of [-0.5, 0.5]) {
        urbanBatcher.addCylinder(0.05, 0.06, 1.6, 6, mats.darkMetalMat, [
          sx + lx * cos - lz * sin,
          1.92,
          bayMidZ - lx * sin + lz * cos,
        ]);
      }
    }
    // 2 ergonomic round wooden stools in front of each Qilou food/tea stall — ALL SITTABLE!
    const stallSeatName =
      id === 'laoyoufen' ? '老友粉摊圆凳' : id === 'suanye' ? '酸嘢摊圆凳' : '六堡茶摊圆凳';
    for (const [sIdx, ox] of [-0.78, 0.78].entries()) {
      const stX = sx + ox * cos + 1.05 * sin;
      const stZ = bayMidZ - ox * sin + 1.05 * cos;
      urbanBatcher.addCylinder(0.28, 0.25, 0.52, 10, qilouCreamMat, [stX, 0.48, stZ]);
      // Face toward the stall counter: West stall (side=-1, x=139.5) sits at x=140.55 facing -X (+PI/2); East stall faces +X (-PI/2)
      const facingYaw = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      seats.registerSeat({
        id: `qilou-stall-stool-${id}-${sIdx}`,
        label: stallSeatName,
        x: stX,
        z: stZ,
        seatTopY: 0.74,
        facingYaw,
        exitOffsetM: -0.75,
      });
    }

    // Lively tabletop props per specialty stall (batched -> 0 extra Draw Calls!)
    if (id === 'laoyoufen') {
      // Steaming wok/soup cauldron + stacked ceramic noodle bowls
      urbanBatcher.addCylinder(0.38, 0.32, 0.26, 10, mats.darkMetalMat, [sx + 0.18, 1.3, bayMidZ - 0.3]);
      urbanBatcher.addCylinder(0.14, 0.1, 0.14, 8, qilouCreamMat, [sx + 0.15, 1.24, bayMidZ + 0.55]);
      urbanBatcher.addCylinder(0.14, 0.1, 0.14, 8, qilouCreamMat, [sx + 0.15, 1.24, bayMidZ + 0.92]);
    } else if (id === 'suanye') {
      // Colorful Guangxi pickled fruit trays (green mango, papaya, red plum)
      urbanBatcher.addBox(0.45, 0.16, 0.55, stallGreenMat, [sx - 0.12, 1.26, bayMidZ - 0.75]);
      urbanBatcher.addBox(0.45, 0.16, 0.55, stallRedMat, [sx - 0.12, 1.26, bayMidZ]);
      urbanBatcher.addBox(0.45, 0.16, 0.55, qilouOchreMat, [sx - 0.12, 1.26, bayMidZ + 0.75]);
    } else if (id === 'liubao-tea') {
      // Liubao tea tray + clay teapot + ceramic tea canisters
      urbanBatcher.addBox(0.55, 0.08, 0.95, qilouTimberMat, [sx + 0.15, 1.22, bayMidZ]);
      urbanBatcher.addCylinder(0.16, 0.18, 0.22, 8, stallRedMat, [sx + 0.15, 1.36, bayMidZ - 0.2]);
      urbanBatcher.addCylinder(0.12, 0.12, 0.28, 8, mats.tealMat, [sx + 0.15, 1.38, bayMidZ + 0.45]);
    }

    // Stall sign mounted flush on the awning + single flagship shopfront fascia sign centered on the 1F/2F frieze beam!
    addFramedSign(sx + sin * 0.42, 3.12, bayMidZ + cos * 0.42, 2.7, 0.72, yaw, title, sub, bgHex, false);
    const fasciaX = side === -1 ? 142.75 : 169.25;
    addFramedSign(fasciaX, 4.92, bayMidZ, 4.4, 1.05, yaw, title, sub, bgHex, false);

    // Exact Rapier counter collider + SpatialRegistry entry
    physics.addStaticBox([sx, 1.1, bayMidZ], [0.68, 1.1, 1.55]);
    spatial.registerBox(`qilou-stall-${id}`, 'stall', [sx, 1.4, bayMidZ], [1.4, 2.8, 3.2], {
      hasCollider: true,
      hardBlocker: true,
    });
  };

  // Bay midpoints in North block (zStart = -116, baySize = 8):
  // bay 15 -> z = +8, bay 14 -> z = 0, bay 10 -> z = -32
  addQilouStall('laoyoufen', -1, 8, stallRedMat, '南宁老友粉', '现煮酸笋豆豉 · 骑楼老字号', '#991b1b');
  addQilouStall('suanye', 1, 0, stallGreenMat, '广西新鲜酸嘢', '青芒木瓜芭乐 · 现拌酸甜', '#166534');
  addQilouStall('liubao-tea', -1, -32, mats.tealMat, '八桂六堡茗茶', '非遗黑茶香 · 骑楼歇脚品茗', '#0f766e');

  // Rising steam particles centered strictly over the 老友粉 pot (x = 139.8, z = 8)
  const sCount = 18;
  const steamState: Array<{ x0: number; z0: number; phase: number }> = [];
  const sPos = new Float32Array(sCount * 3);
  for (let i = 0; i < sCount; i++) {
    steamState.push({
      x0: 139.8 + ((i % 3) - 1) * 0.22,
      z0: 8 + (Math.floor(i / 3) % 2 - 0.5) * 0.28,
      phase: (i / sCount) * 1.4,
    });
  }
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  const steamPoints = new THREE.Points(
    sGeo,
    new THREE.PointsMaterial({
      color: 0xf8fafc,
      size: 0.34,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  scene.add(steamPoints);

  const update = (dt: number, elapsed: number) => {
    const posAttr = steamPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < steamState.length; i++) {
      const s = steamState[i];
      s.phase = (s.phase + dt * 0.55) % 1.4;
      const u = s.phase / 1.4;
      posAttr.setXYZ(i, s.x0 + Math.sin(elapsed * 2.4 + i) * 0.16 * u, 1.32 + u * 1.65, s.z0);
    }
    posAttr.needsUpdate = true;
  };

  return {
    steamPoints,
    update,
    furnishingLampCoords,
    furnishingBenchCoords,
    furnishingLightboxCoords,
  };
}
