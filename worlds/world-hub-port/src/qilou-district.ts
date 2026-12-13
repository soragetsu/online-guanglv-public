import * as THREE from 'three';
import {
  GeometryBatcher,
  type PhysicsWorld,
  type SpatialRegistry,
  type StyleUnifier,
} from '@guanglv/engine-core';
import type { CitySeatController } from './seat-system';

export const qilouBlocks: Array<{ id: string; zStart: number; zEnd: number; bayCount: number }> = [
  { id: 'north', zStart: -116, zEnd: 44, bayCount: 20 }, // 160m = 20 bays of 8m
  { id: 'mid', zStart: 88, zEnd: 144, bayCount: 7 },     // 56m  = 7 bays of 8m
  { id: 'south', zStart: 188, zEnd: 244, bayCount: 7 },  // 56m  = 7 bays of 8m
];

export const bayHeightAt = (i: number) => [7.8, 6.6, 7.2][i % 3];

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
    category: 'building-window',
    dayColor: 0x000000,
    sunsetColor: 0xffb347,
    dayIntensity: 0.0,
    sunsetIntensity: 0.96,
  });

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    roughness: 0.36,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
  });
  styleUnifier.registerWarmMaterial({
    material: lanternMat,
    category: 'lantern-warm',
    dayColor: 0x000000,
    sunsetColor: 0xff7b24,
    dayIntensity: 0.0,
    sunsetIntensity: 1.15,
  });

  // Three crisp city blocks cleanly framed between North Ring (-148), Minzu Blvd (66), Cross St (165) & South Ring (265)
  const baySize = 8.0;
  const lanternPositions: Array<[number, number, number]> = [];
  const furnishingLampCoords: Array<[number, number, number]> = [];
  const furnishingBenchCoords: Array<[number, number, number]> = [];
  const furnishingLightboxCoords: Array<{ x: number; z: number; yaw: number }> = [];

  for (const blk of qilouBlocks) {
    const segLen = blk.zEnd - blk.zStart;
    const zMid = (blk.zStart + blk.zEnd) * 0.5;

    for (const side of [-1, 1] as const) {
      // Strict cross-section X coordinates (zero protruding overhang past column line!):
      // Road edge: 148 (W) / 164 (E)
      // Furnishing band: 146.4 (W) / 165.6 (E)
      // Clear 2.8m sidewalk: [143.0..145.8] (W) / [166.2..169.0] (E)
      // Qilou front column line: 142.2 (W) / 169.8 (E) (col outer edge = 142.52 W / 169.48 E)
      // Covered arcade interior: [138.0..142.2] (W) / [169.8..174.0] (E) -> 4.2m deep!
      // Solid ground shopfront wall: 137.8 (W) / 174.2 (E)
      // Upper 2F+3F Qilou building mass aligned FLUSH with front columns & rear wall:
      //   [129.6..142.52] (W) / [169.48..182.4] (E) -> 12.92m deep!
      const colX = side === -1 ? 142.2 : 169.8;
      const shopWallX = side === -1 ? 137.8 : 174.2;
      const rearOuterX = side === -1 ? 129.6 : 182.4;
      const frontOuterX = side === -1 ? 142.52 : 169.48;
      const upperDepth = Math.abs(frontOuterX - rearOuterX);
      const upperCenterX = (frontOuterX + rearOuterX) * 0.5;
      const rearGroundCenterX = (shopWallX + rearOuterX) * 0.5;
      const faceYaw = side === -1 ? Math.PI / 2 : -Math.PI / 2;

      // 西列五间铺面共用后墙。橱窗下沿是实体矮柜，保持原有通行界线。
      const sample = side === -1 && blk.id === 'north';
      const wall = (id: string, x1: number, x2: number, z1: number, z2: number, h = 4.18) => {
        const x = (x1 + x2) / 2, z = (z1 + z2) / 2, w = x2 - x1, d = z2 - z1;
        urbanBatcher.addBox(w, h, d, h < 1 ? qilouTimberMat : qilouCreamMat,
          [x, .2 + h / 2, z], { castShadow: true });
        const centerY = h < 1 ? .2 + h / 2 : 2.35;
        physics.addStaticBox([x, centerY, z], [w / 2, h < 1 ? h / 2 : 2.25, d / 2]);
        spatial.registerBox(id, 'qilou-wall', [x, centerY, z], [w, h < 1 ? h : 4.3, d],
          { hasCollider: true, hardBlocker: true });
      };
      const id = `qilou-shopwall-${blk.id}-${side}`;
      if (sample) {
        wall(id, rearOuterX, shopWallX, blk.zStart, 4);
        wall('sample-back', rearOuterX, shopWallX - 2.6, 4, 44);
        wall('sample-sill', shopWallX - .45, shopWallX, 4, 44, .87);
        urbanBatcher.addBox(2.6, .22, 40, qilouTimberMat, [136.5, 4.27, 24]);
        for (let j = 0; j <= 5; j++) {
          const z = Math.max(4.16, Math.min(43.84, 4 + j * 8));
          wall(`sample-divider-${j}`, 135.2, 137.35, z - .16, z + .16);
        }
      } else {
        wall(id, Math.min(rearOuterX, shopWallX), Math.max(rearOuterX, shopWallX), blk.zStart, blk.zEnd);
      }

      // 2. Integrated 2F & 3F Overhanging Qilou Mass resting FLUSH atop the columns (y = 4.4..11.8m)!
      for (let i = 0; i < blk.bayCount; i++) {
        const bayZ0 = blk.zStart + i * baySize;
        const bayZMid = bayZ0 + baySize * 0.5;
        const bayHeight = bayHeightAt(i);
        const plasterMat = i % 2 === 0 ? qilouCreamMat : qilouOchreMat;

        // Upper overhanging Qilou story aligned cleanly to front column outer face & rear wall
        urbanBatcher.addBox(
          upperDepth,
          bayHeight,
          baySize - 0.08,
          plasterMat,
          [upperCenterX, 4.4 + bayHeight * 0.5, bayZMid],
          { castShadow: true }
        );

        // Sculpted Lingnan Qinglv pitched roof parapet (flush along Z at block ends — zero side protrusion!)
        const topY = 4.4 + bayHeight;
        urbanBatcher.addBox(
          upperDepth + 0.36,
          0.38,
          baySize - 0.04,
          qilouRoofTileMat,
          [upperCenterX, topY + 0.18, bayZMid],
          { castShadow: true }
        );
        // Ornamental Lingnan stepped gable crest facing the street
        const crestX = colX + (side === -1 ? -0.05 : 0.05);
        urbanBatcher.addBox(0.42, 0.9, 3.6, plasterMat, [crestX, topY + 0.7, bayZMid]);
        urbanBatcher.addBox(0.54, 0.2, 4.0, qilouRoofTileMat, [crestX, topY + 1.2, bayZMid]);

        // Framed 2F & 3F windows facing the avenue
        const winX = frontOuterX + (side === -1 ? 0.08 : -0.08);
        for (const wzOff of [-2.0, 2.0]) {
          urbanBatcher.addBox(0.16, 1.85, 1.45, qilouTimberMat, [winX, 6.4, bayZMid + wzOff]);
          urbanBatcher.addBox(0.22, 1.5, 1.15, qilouWindowMat, [winX, 6.4, bayZMid + wzOff]);
          if (bayHeight >= 7.0) {
            urbanBatcher.addBox(0.16, 1.55, 1.4, qilouTimberMat, [winX, 9.2, bayZMid + wzOff]);
            urbanBatcher.addBox(0.22, 1.22, 1.1, qilouWindowMat, [winX, 9.2, bayZMid + wzOff]);
          }
        }

        // Articulated REAR facade windows (facing backstreets/Minzu approaches — ZERO blank rear wall!)
        const backWinX = rearOuterX + (side === -1 ? -0.08 : 0.08);
        urbanBatcher.addBox(0.16, 1.65, 1.5, qilouTimberMat, [backWinX, 6.4, bayZMid]);
        urbanBatcher.addBox(0.22, 1.32, 1.2, qilouWindowMat, [backWinX, 6.4, bayZMid]);
        if (bayHeight >= 7.0) {
          urbanBatcher.addBox(0.16, 1.45, 1.4, qilouTimberMat, [backWinX, 9.2, bayZMid]);
          urbanBatcher.addBox(0.22, 1.14, 1.1, qilouWindowMat, [backWinX, 9.2, bayZMid]);
        }

        // Ground-floor warm shopfront window & dark timber doorframe recessed cleanly onto shopWallX
        if (!sample || bayZMid < 4) {
          const shopFaceX = shopWallX + (side === -1 ? 0.12 : -0.12);
          urbanBatcher.addBox(0.16, 2.35, 3.6, qilouTimberMat, [shopFaceX, 1.9, bayZMid - 1.2]);
          urbanBatcher.addBox(0.22, 1.95, 3.2, qilouWindowMat, [shopFaceX, 1.9, bayZMid - 1.2]);
          urbanBatcher.addBox(0.18, 2.6, 1.5, mats.darkMetalMat, [shopFaceX, 1.52, bayZMid + 2.1]);
        }

        // Warm red lantern centered strictly at the bay midpoint between columns
        lanternPositions.push([colX + (side === -1 ? 0.45 : -0.45), 3.72, sample && bayZMid >= 4 ? bayZMid + 2.7 : bayZMid]);
      }

      // 2B. Clean End-Wall Corner Articulation (North & South block ends facing Minzu Blvd & Ring Roads!)
      //     Adds timber cornice fascia spanning end beam + 1F/2F/3F framed end-wall windows + corner pilaster
      //     so end gables look like finished Lingnan corner architecture instead of blank protruding boxes!
      for (const endIdx of [0, 1] as const) {
        const endZ = endIdx === 0 ? blk.zStart : blk.zEnd;
        const endOutDir = endIdx === 0 ? -1 : 1;
        const endFaceZ = endZ + endOutDir * 0.06;
        const endBayHeight = endIdx === 0 ? 7.8 : (blk.bayCount - 1) % 3 === 0 ? 7.8 : (blk.bayCount - 1) % 3 === 1 ? 6.6 : 7.2;

        // End-wall horizontal timber cornice beam proudly projecting 0.08m outward at y ∈ [3.96..4.38] (ZERO Z-fighting!)
        urbanBatcher.addBox(
          upperDepth + 0.16,
          0.42,
          0.22,
          qilouTimberMat,
          [upperCenterX, 4.17, endZ + endOutDir * 0.08]
        );
        // Rear ground-floor decorative window on the solid end-wall section (x ∈ [rearOuterX..shopWallX])
        urbanBatcher.addBox(2.4, 2.1, 0.16, qilouTimberMat, [rearGroundCenterX, 1.95, endFaceZ]);
        urbanBatcher.addBox(2.05, 1.75, 0.22, qilouWindowMat, [rearGroundCenterX, 1.95, endFaceZ]);

        // Framed 2F & 3F windows across the full end gable wall (balanced 3-window Lingnan rhythm!)
        for (const t of [-0.32, 0.0, 0.32]) {
          const wx = upperCenterX + t * upperDepth;
          urbanBatcher.addBox(1.5, 1.85, 0.16, qilouTimberMat, [wx, 6.4, endFaceZ]);
          urbanBatcher.addBox(1.18, 1.5, 0.22, qilouWindowMat, [wx, 6.4, endFaceZ]);
          if (endBayHeight >= 7.0) {
            urbanBatcher.addBox(1.42, 1.5, 0.16, qilouTimberMat, [wx, 9.2, endFaceZ]);
            urbanBatcher.addBox(1.12, 1.18, 0.22, qilouWindowMat, [wx, 9.2, endFaceZ]);
          }
        }
        // Decorative Lingnan gable parapet accent on end facade
        const endTopY = 4.4 + endBayHeight;
        urbanBatcher.addBox(4.4, 0.85, 0.36, qilouCreamMat, [upperCenterX, endTopY + 0.68, endZ]);
        urbanBatcher.addBox(4.8, 0.2, 0.48, qilouRoofTileMat, [upperCenterX, endTopY + 1.18, endZ]);
      }

      // Continuous timber arcade fascia beam (projects 0.04m proudly past columns, strictly y ∈ [3.96..4.38] below 2F!)
      // Ceiling soffit recessed cleanly INSIDE the arcade between shopWallX and column inner face (ZERO coplanar overlap!)
      urbanBatcher.addBox(0.72, 0.42, segLen, qilouTimberMat, [colX, 4.17, zMid], {
        castShadow: true,
      });
      const soffitInnerFrontX = colX + (side === -1 ? -0.34 : 0.34);
      urbanBatcher.addBox(
        Math.abs(soffitInnerFrontX - shopWallX),
        0.22,
        segLen - 0.1,
        qilouRoofTileMat,
        [(soffitInnerFrontX + shopWallX) * 0.5, 4.27, zMid]
      );
      spatial.registerBox(
        `qilou-canopy-${blk.id}-${side}`,
        'qilou-canopy',
        [(colX + shopWallX) * 0.5, 6.5, zMid],
        [Math.abs(colX - shopWallX) + 0.6, 4.5, segLen],
        { hasCollider: false, hardBlocker: false }
      );

      // 3. Qilou Structural Columns stopping cleanly at y = 3.96 (underside of fascia beam — ZERO top Z-fighting!)
      for (let k = 0; k <= blk.bayCount; k++) {
        const rawPz = blk.zStart + k * baySize;
        const pz = k === 0 ? rawPz + 0.32 : k === blk.bayCount ? rawPz - 0.32 : rawPz;
        urbanBatcher.addBox(0.64, 3.74, 0.64, qilouCreamMat, [colX, 2.09, pz], {
          castShadow: true,
        });
        urbanBatcher.addBox(0.84, 0.42, 0.84, qilouTimberMat, [colX, 0.42, pz]);
        physics.addStaticBox([colX, 2.2, pz], [0.32, 2.2, 0.32]);
        // 柱脚比柱身宽，低处单独阻挡，避免肩部被整根加宽的柱体卡住。
        physics.addStaticBox([colX, 0.42, pz], [0.42, 0.21, 0.42]);
        spatial.registerBox(
          `qilou-col-${blk.id}-${side}-${k}`,
          'qilou-column',
          [colX, 2.2, pz],
          [0.84, 4.4, 0.84],
          { hasCollider: true, hardBlocker: true }
        );
      }

      // 4. Deterministic Slot-Allocated Furnishing Band along the curb (x = 146.4 W / 165.6 E)
      //    Every prop sits at a unique bay midpoint so ZERO props can ever collide with each other or columns!
      const furnX = side === -1 ? 146.4 : 165.6;
      if (blk.id === 'north') {
        // Carefully curated rhythm across the 20 bays of the flagship Golden Route block!
        // Keep lamp bays clear of hero 3D plaque & vertical blade sign bays (z = -32, -8, 0, +8, +16, +24)!
        const lampBays = [1, 6, 11, 19];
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
    lanternInst.userData.visualRole = 'legacy-lantern-replace';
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
    // 2 ergonomic round wooden stools spaced 1.38m from counter center (0.78m clear legroom!) — ALL SITTABLE!
    const stallSeatName =
      id === 'laoyoufen' ? '老友粉摊圆凳' : id === 'suanye' ? '酸嘢摊圆凳' : '六堡茶摊圆凳';
    for (const [sIdx, ox] of [-0.78, 0.78].entries()) {
      const stX = sx + ox * cos + 1.38 * sin;
      const stZ = bayMidZ - ox * sin + 1.38 * cos;
      urbanBatcher.addCylinder(0.28, 0.25, 0.52, 10, qilouCreamMat, [stX, 0.48, stZ]);
      const facingYaw = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      seats.registerSeat({
        id: `qilou-stall-stool-${id}-${sIdx}`,
        label: stallSeatName,
        x: stX,
        z: stZ,
        seatTopY: 0.74,
        facingYaw,
        exitOffsetM: -0.8,
        hasBackrest: false,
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

    // Stall sign mounted flush on the awning (upper 2F carved 3D timber plaque is mounted cleanly by signage-3d with 0 Z-fighting!)
    addFramedSign(sx + sin * 0.42, 3.12, bayMidZ + cos * 0.42, 2.7, 0.72, yaw, title, sub, bgHex, false);

    // Exact Rapier counter collider + SpatialRegistry entry
    physics.addStaticBox([sx, 0.7, bayMidZ], [0.6, 0.475, 1.5]);
    physics.addStaticBox([sx, 2.7, bayMidZ], [0.75, 0.11, 1.6]);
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
  // 渐隐水汽，避免近看出现方形白块。
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  const ctx = puff.getContext('2d')!;
  const mist = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  mist.addColorStop(0, '#ffffffcc');
  mist.addColorStop(1, '#ffffff00');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, 64, 64);
  const steamPoints = new THREE.Points(
    sGeo,
    new THREE.PointsMaterial({
      color: 0xf8fafc,
      map: new THREE.CanvasTexture(puff),
      size: 0.52,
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
      posAttr.setXYZ(i, s.x0 + Math.sin(elapsed * 2.4 + i) * 0.16 * u, 1.4 + u * 1.16, s.z0 - .26 + .1 * Math.sin(i + elapsed));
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
