import * as THREE from 'three';
import {
  CC0_ASSETS,
  GUANGLV_PALETTE,
  GeometryBatcher,
  type PhysicsWorld,
  type SpatialRegistry,
  type StaticCC0Placement,
  type StyleUnifier,
} from '@guanglv/engine-core';

export interface HotAirBalloonAgent {
  group: THREE.Group;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  orbitR: number;
  speed: number;
}

export interface PlazaSkyEnrichmentResult {
  balloons: HotAirBalloonAgent[];
  update: (dt: number, elapsed: number) => void;
  /** Additional static CC0 car placements to merge in a single batched group (~2 DC for 18 cars!) */
  parkedCarPlacements: StaticCC0Placement[];
  /** Extra trees along North Expressway & South Blvd edges */
  corridorTrees: Array<[number, number, number]>;
  /** Extra flower beds for plaza islands & street hedges */
  corridorFlowers: Array<[number, number, number]>;
}

/**
 * Builds:
 * 1. HQ Forecourt Mid-ground Enrichment:
 *    - 2 symmetric stepped landscape flower islands (-24, 4) & (24, 4)
 *    - 2 outdoor shaded pergola seating lounges (-46, 34) & (50, 36)
 *    - Nanning E-Scooter Sharing Station weather canopy framing (-16, 39)
 *    - Guanglv Coffee & Creative Pop-up Food Truck at (42, 18)
 * 2. Vertical Skyline Landmarks:
 *    - 3 slow-floating Guanglv Hot Air Balloons (visible from every district & hero camera!)
 * 3. South Boulevard, Qilou Backstreet & North Expressway Enrichment:
 *    - Low-rise Lingnan courtyard walls/pavilions along South Blvd & Qilou backstreets
 *    - 4 modern glass bus shelters along Minzu Blvd & South Axis
 *    - 18 batched parked vehicles (merged via buildBatchedCC0Group with exact Rapier colliders)
 *    - Low decorative shrub hedges along sidewalks
 *    - North Expressway (z ∈ [-318, -164]) side guardrails, highway kilometer signs & green buffer trees
 */
export function buildPlazaSkyAndCorridors(
  scene: THREE.Scene,
  urbanBatcher: GeometryBatcher,
  physics: PhysicsWorld,
  styleUnifier: StyleUnifier,
  spatial: SpatialRegistry,
  addFramedSign: (
    id: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    yaw: number,
    title: string,
    subtitle: string,
    bgHex: string,
    withPoles?: boolean,
    poleHeight?: number,
    registerAsLightbox?: boolean
  ) => void,
  mats: {
    plazaWarmMat: THREE.Material;
    curbMat: THREE.Material;
    woodMat: THREE.Material;
    darkMetalMat: THREE.Material;
    tealMat: THREE.Material;
    goldMat: THREE.Material;
    qilouEaveMat: THREE.Material;
    whiteLineMat: THREE.Material;
  }
): PlazaSkyEnrichmentResult {
  const hedgeGreenMat = mats.qilouEaveMat;
  const creamMat = mats.plazaWarmMat;
  const coralMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandCoral);
  const skyBlueSignMat = mats.tealMat;
  const glassMat = mats.curbMat;

  // Reuse global urbanBatcher so all shared city materials merge into 0 extra Draw Calls!
  const corridorBatcher = urbanBatcher;

  const corridorTrees: Array<[number, number, number]> = [];
  const corridorFlowers: Array<[number, number, number]> = [];
  const parkedCarPlacements: StaticCC0Placement[] = [];

  // =========================================================================
  // 1. HQ FORECOURT MID-GROUND ENRICHMENT
  // =========================================================================

  // 1A. Symmetric Stepped Landscape Flower Islands at (-24, 4) & (24, 4)
  for (const [idx, ix] of [-24, 24].entries()) {
    const iz = 4;
    urbanBatcher.addBox(7.6, 0.38, 4.4, mats.curbMat, [ix, 0.28, iz], { castShadow: true });
    urbanBatcher.addBox(6.8, 0.32, 3.6, hedgeGreenMat, [ix, 0.62, iz], { castShadow: true });
    // Sculpted ornamental teal planter centerpiece
    urbanBatcher.addCylinder(0.85, 0.62, 0.9, 10, mats.tealMat, [ix, 1.02, iz], { castShadow: true });
    corridorFlowers.push([ix - 2.1, 0.78, iz], [ix + 2.1, 0.78, iz], [ix, 1.46, iz]);

    physics.addStaticBox([ix, 0.55, iz], [3.85, 0.55, 2.25]);
    spatial.registerBox(`plaza-flower-island-${idx}`, 'planter', [ix, 0.6, iz], [7.7, 1.2, 4.5], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 1B. Nanning Shared E-Scooter Cantilever Canopy at (-16, 39)
  //     Rear-mounted twin structural columns on the west edge (x = -21.3) keep the front view
  //     and "南宁共享小电驴" signboard 100% unobstructed from the plaza center!
  for (const pz of [34.5, 43.5]) {
    urbanBatcher.addCylinder(0.15, 0.18, 3.55, 8, mats.tealMat, [-21.3, 1.88, pz], { castShadow: true });
    // Cantilever support arm projecting east across the scooter deck
    urbanBatcher.addBox(9.2, 0.18, 0.24, mats.darkMetalMat, [-16.9, 3.6, pz], { castShadow: true });
    physics.addStaticCylinder([-21.3, 1.88, pz], 1.8, 0.22);
    spatial.registerBox(`escooter-canopy-post-${pz}`, 'pavilion', [-21.3, 1.88, pz], [0.44, 3.6, 0.44], {
      hasCollider: true,
      hardBlocker: true,
    });
  }
  // Curved modern lightweight cantilevered roof slab (y = 3.76m, 100% walk-under & ride-under clearance!)
  urbanBatcher.addBox(10.6, 0.16, 12.2, mats.plazaWarmMat, [-16.6, 3.76, 39], { castShadow: true });
  urbanBatcher.addBox(10.8, 0.14, 0.32, mats.goldMat, [-16.6, 3.8, 32.9]);
  urbanBatcher.addBox(10.8, 0.14, 0.32, mats.goldMat, [-16.6, 3.8, 45.1]);

  // 1C. Two Shaded Plaza Seating Lounges at (-46, 34) & (50, 36)
  const lounges: Array<{ id: string; x: number; z: number; yaw: number }> = [
    { id: 'plaza-lounge-west', x: -48, z: 32, yaw: 0.25 },
    { id: 'plaza-lounge-east', x: 52, z: 34, yaw: -0.25 },
  ];
  for (const lg of lounges) {
    const cos = Math.cos(lg.yaw);
    const sin = Math.sin(lg.yaw);
    urbanBatcher.addBox(6.2, 0.18, 4.6, mats.woodMat, [lg.x, 0.18, lg.z], { rotationY: lg.yaw });
    for (const lx of [-2.7, 2.7]) {
      for (const lz of [-1.9, 1.9]) {
        const wx = lg.x + lx * cos - lz * sin;
        const wz = lg.z + lx * sin + lz * cos;
        urbanBatcher.addBox(0.18, 3.0, 0.18, mats.darkMetalMat, [wx, 1.68, wz], { rotationY: lg.yaw });
      }
    }
    // Slatted timber shade roof
    for (let s = -1.8; s <= 1.81; s += 0.72) {
      urbanBatcher.addBox(6.0, 0.14, 0.26, mats.woodMat, [lg.x - sin * s, 3.22, lg.z + cos * s], {
        rotationY: lg.yaw,
        castShadow: true,
      });
    }
    // Lounge table
    urbanBatcher.addBox(2.2, 0.76, 1.1, creamMat, [lg.x, 0.58, lg.z], { rotationY: lg.yaw, castShadow: true });
    physics.addStaticBox([lg.x, 1.2, lg.z], [2.8, 1.2, 2.0], lg.yaw);
    spatial.registerBox(lg.id, 'pavilion', [lg.x, 1.6, lg.z], [5.8, 3.2, 4.4], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 1D. Guanglv Coffee & Cultural Pop-Up Food Truck (广旅咖啡文创快闪餐车) at (42, 18)
  const ftX = 42;
  const ftZ = 18;
  const ftYaw = -Math.PI * 0.45;
  const ftCos = Math.cos(ftYaw);
  const ftSin = Math.sin(ftYaw);

  // Retro curved-feel van chassis + teal lower wrap + cream upper cab + raised serving awning
  urbanBatcher.addBox(2.4, 1.1, 5.4, mats.tealMat, [ftX, 0.92, ftZ], { rotationY: ftYaw, castShadow: true });
  urbanBatcher.addBox(2.35, 1.15, 5.2, creamMat, [ftX, 2.02, ftZ], { rotationY: ftYaw, castShadow: true });
  urbanBatcher.addBox(2.48, 0.22, 5.5, mats.goldMat, [ftX, 2.66, ftZ], { rotationY: ftYaw });
  // Open service hatch awning projecting toward plaza center (-X local)
  urbanBatcher.addBox(1.5, 0.12, 3.2, coralMat, [ftX - ftCos * 1.65, 2.38, ftZ + ftSin * 1.65], {
    rotationY: ftYaw,
    castShadow: true,
  });
  // Serving shelf counter
  urbanBatcher.addBox(0.55, 0.1, 3.0, mats.woodMat, [ftX - ftCos * 1.38, 1.28, ftZ + ftSin * 1.38], {
    rotationY: ftYaw,
  });
  // 4 wheels
  const wheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.24, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const lx of [-1.15, 1.15]) {
    for (const lz of [-1.65, 1.65]) {
      urbanBatcher.add(
        wheelGeo,
        mats.darkMetalMat,
        {
          position: [ftX + lx * ftCos + lz * ftSin, 0.46, ftZ - lx * ftSin + lz * ftCos],
          rotation: [0, ftYaw, 0],
        },
        { cast: true }
      );
    }
  }
  wheelGeo.dispose();

  addFramedSign(
    'sign-plaza-coffee-truck',
    ftX - ftCos * 0.2,
    3.28,
    ftZ + ftSin * 0.2,
    3.8,
    0.95,
    ftYaw - Math.PI / 2,
    '广旅咖啡 · 文创快闪车',
    '按 [F] 参与广旅鼓楼叠叠乐领积分',
    '#0f766e',
    false
  );

  physics.addStaticBox([ftX, 1.4, ftZ], [1.45, 1.4, 2.85], ftYaw);
  spatial.registerBox('plaza-coffee-truck', 'stall', [ftX, 1.5, ftZ], [5.8, 3.0, 3.2], {
    hasCollider: true,
    hardBlocker: true,
  });

  // =========================================================================
  // 2. VERTICAL SKYLINE ANCHORS: 3 SLOW-FLOATING GUANGLV HOT AIR BALLOONS
  // =========================================================================
  const balloonSpecs: Array<{
    x: number;
    y: number;
    z: number;
    primaryMat: THREE.Material;
    stripeMat: THREE.Material;
    scale: number;
    phase: number;
    orbitR: number;
  }> = [
    // Right sky gap between HQ main tower and east wing — visible directly in Hero Cam01!
    {
      x: 22,
      y: 48,
      z: -95,
      primaryMat: mats.tealMat,
      stripeMat: mats.goldMat,
      scale: 1.05,
      phase: 0.4,
      orbitR: 2.8,
    },
    // Visible over Yongjiang Sunset & West Bank in Hero Cam03 & Cam04!
    {
      x: -188,
      y: 52,
      z: 18,
      primaryMat: coralMat,
      stripeMat: mats.whiteLineMat,
      scale: 1.05,
      phase: 2.3,
      orbitR: 5.5,
    },
    // Left sky gap between HQ main tower and west wing — visible in Hero Cam01 & Cam05!
    {
      x: -24,
      y: 44,
      z: -102,
      primaryMat: coralMat,
      stripeMat: mats.goldMat,
      scale: 0.96,
      phase: 4.1,
      orbitR: 3.0,
    },
  ];

  const balloons: HotAirBalloonAgent[] = [];
  const envSphereGeo = new THREE.SphereGeometry(5.6, 16, 12);
  const envCollarGeo = new THREE.ConeGeometry(4.8, 4.6, 14);
  envCollarGeo.rotateX(Math.PI);
  const equatorGeo = new THREE.TorusGeometry(5.55, 0.52, 8, 20);
  equatorGeo.rotateX(Math.PI / 2);

  balloonSpecs.forEach((bs, idx) => {
    const bBatch = new GeometryBatcher();
    const pMat = bs.primaryMat;
    const sMat = bs.stripeMat;

    // Sculpted balloon envelope + gold/ivory equatorial band + lower tapered skirt + wicker basket (only 3 DC/balloon!)
    bBatch.add(envSphereGeo, pMat, { position: [0, 7.6, 0], scale: [1, 1.12, 1] }, { cast: false });
    bBatch.add(equatorGeo, sMat, { position: [0, 8.2, 0] }, { cast: false });
    bBatch.add(equatorGeo, sMat, { position: [0, 5.8, 0], scale: [0.82, 0.82, 0.82] }, { cast: false });
    bBatch.add(envCollarGeo, sMat, { position: [0, 2.3, 0] }, { cast: false });

    // 4 suspension ropes + woven wicker gondola basket (sharing woodMat)
    for (const rx of [-0.75, 0.75]) {
      for (const rz of [-0.75, 0.75]) {
        bBatch.addCylinder(0.05, 0.05, 2.8, 4, mats.woodMat, [rx, -1.5, rz], {
          castShadow: false,
        });
      }
    }
    bBatch.addBox(2.1, 1.5, 2.1, mats.woodMat, [0, -3.5, 0], { castShadow: false });
    bBatch.addBox(2.25, 0.25, 2.25, sMat, [0, -2.75, 0], { castShadow: false });

    const group = bBatch.flush(`guanglv-hot-air-balloon-${idx}`);
    group.position.set(bs.x, bs.y, bs.z);
    group.scale.setScalar(bs.scale);
    scene.add(group);
    balloons.push({
      group,
      baseX: bs.x,
      baseY: bs.y,
      baseZ: bs.z,
      phase: bs.phase,
      orbitR: bs.orbitR,
      speed: 0.14 + idx * 0.03,
    });
  });
  envSphereGeo.dispose();
  envCollarGeo.dispose();
  equatorGeo.dispose();

  // =========================================================================
  // 3. SOUTH BOULEVARD, QILOU BACKSTREET & BUS SHELTERS ENRICHMENT
  // =========================================================================

  // 3A. 4 Modern Glass Bus Shelters (strictly outside road-clearance & street lamps!)
  const busShelters: Array<{ id: string; x: number; z: number; yaw: number }> = [
    { id: 'bus-shelter-minzu-w', x: -58, z: 79.5, yaw: Math.PI },
    { id: 'bus-shelter-minzu-e', x: 108, z: 79.5, yaw: Math.PI },
    { id: 'bus-shelter-south-w', x: -14.5, z: 152, yaw: Math.PI / 2 },
    { id: 'bus-shelter-south-e', x: 14.5, z: 152, yaw: -Math.PI / 2 },
  ];
  for (const sh of busShelters) {
    const cos = Math.cos(sh.yaw);
    const sin = Math.sin(sh.yaw);
    // Steel frame back + cantilevered teal roof + glass backdrop + wooden bench
    corridorBatcher.addBox(5.2, 0.18, 2.0, mats.tealMat, [sh.x, 2.75, sh.z], {
      rotationY: sh.yaw,
      castShadow: true,
    });
    for (const lx of [-2.3, 0, 2.3]) {
      corridorBatcher.addCylinder(0.08, 0.09, 2.7, 6, mats.darkMetalMat, [
        sh.x + lx * cos - -0.75 * sin,
        1.38,
        sh.z - lx * sin + -0.75 * cos,
      ]);
    }
    corridorBatcher.addBox(4.8, 2.1, 0.08, glassMat, [sh.x + sin * 0.75, 1.45, sh.z - cos * 0.75], {
      rotationY: sh.yaw,
      castShadow: false,
    });
    corridorBatcher.addBox(3.4, 0.14, 0.52, mats.woodMat, [sh.x + sin * 0.35, 0.58, sh.z - cos * 0.35], {
      rotationY: sh.yaw,
    });
    // Bus stop pole sign
    corridorBatcher.addBox(0.52, 0.85, 0.14, skyBlueSignMat, [
      sh.x + 2.85 * cos,
      2.2,
      sh.z - 2.85 * sin,
    ], { rotationY: sh.yaw });

    physics.addStaticBox([sh.x, 1.4, sh.z], [2.65, 1.4, 0.95], sh.yaw);
    const sx = Math.abs(cos) * 5.3 + Math.abs(sin) * 1.9;
    const sz = Math.abs(sin) * 5.3 + Math.abs(cos) * 1.9;
    spatial.registerBox(sh.id, 'pavilion', [sh.x, 1.4, sh.z], [sx, 2.8, sz], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 3B. Low-rise Lingnan Courtyard Pavilions & Walls along South Blvd (x = ±27) & Qilou Backstreet (x = 95 / 224)
  const courtyards: Array<{ id: string; x: number; z: number; w: number; d: number; h: number }> = [
    // South Blvd East & West human-scale streetfront between towers (x=±46) and road (x=±10)
    { id: 'south-court-w1', x: -27, z: 102, w: 10, d: 14, h: 5.2 },
    { id: 'south-court-w2', x: -27, z: 148, w: 10, d: 14, h: 4.8 },
    { id: 'south-court-w3', x: -27, z: 200, w: 10, d: 14, h: 5.4 },
    { id: 'south-court-e1', x: 27, z: 102, w: 10, d: 14, h: 5.0 },
    { id: 'south-court-e2', x: 27, z: 148, w: 10, d: 14, h: 5.2 },
    { id: 'south-court-e3', x: 27, z: 200, w: 10, d: 14, h: 4.8 },
    // Qilou West Backstreet courtyards (x = 95, cleanly between hq-east-lane x=83 and backdrop buildings x=112)
    { id: 'qilou-back-w1', x: 94, z: -86, w: 9, d: 16, h: 4.6 },
    { id: 'qilou-back-w2', x: 94, z: -42, w: 9, d: 16, h: 5.0 },
    { id: 'qilou-back-w3', x: 94, z: 4, w: 9, d: 16, h: 4.8 },
    { id: 'qilou-back-w4', x: 94, z: 116, w: 9, d: 16, h: 4.8 },
    // Qilou East Backstreet courtyards (x = 228, between east backdrop x=204 and towers x=264)
    { id: 'qilou-back-e1', x: 228, z: -76, w: 10, d: 18, h: 5.2 },
    { id: 'qilou-back-e2', x: 228, z: -12, w: 10, d: 18, h: 4.8 },
    { id: 'qilou-back-e3', x: 228, z: 116, w: 10, d: 18, h: 5.0 },
  ];
  for (const cy of courtyards) {
    corridorBatcher.addBox(cy.w, cy.h, cy.d, creamMat, [cy.x, cy.h * 0.5 + 0.12, cy.z], {
      castShadow: true,
    });
    // Qinglv tiled pitched cornice eave
    corridorBatcher.addBox(cy.w + 1.0, 0.42, cy.d + 1.0, mats.qilouEaveMat, [cy.x, cy.h + 0.32, cy.z], {
      castShadow: true,
    });
    // Courtyard garden wall extension
    corridorBatcher.addBox(cy.w + 1.4, 1.75, 0.38, mats.plazaWarmMat, [cy.x, 1.0, cy.z + cy.d * 0.5 + 3.2]);
    physics.addStaticBox([cy.x, cy.h * 0.5, cy.z], [cy.w * 0.5, cy.h * 0.5, cy.d * 0.5]);
    spatial.registerBox(cy.id, 'building', [cy.x, cy.h * 0.5, cy.z], [cy.w, cy.h, cy.d], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 3C. Low Shrub Flower Hedges along South Blvd & Minzu Blvd edges (zero road intrusion!)
  const hedgeRuns: Array<[number, number, number, number]> = [
    [-16, 112, 1.2, 20],
    [-16, 178, 1.2, 22],
    [16, 112, 1.2, 20],
    [16, 178, 1.2, 22],
    [-40, 81, 20, 1.2],
    [40, 81, 20, 1.2],
    [104, 81, 18, 1.2],
    [206, 81, 24, 1.2],
  ];
  hedgeRuns.forEach(([hx, hz, hw, hd], idx) => {
    corridorBatcher.addBox(hw, 0.72, hd, hedgeGreenMat, [hx, 0.44, hz], { castShadow: true });
    corridorBatcher.addBox(hw + 0.24, 0.24, hd + 0.24, mats.curbMat, [hx, 0.14, hz]);
    physics.addStaticBox([hx, 0.45, hz], [hw * 0.5 + 0.1, 0.45, hd * 0.5 + 0.1]);
    spatial.registerBox(`corridor-hedge-${idx}`, 'planter', [hx, 0.45, hz], [hw + 0.2, 0.9, hd + 0.2], {
      hasCollider: true,
      hardBlocker: true,
    });
    corridorFlowers.push([hx, 0.82, hz]);
  });

  // 3D. 18 Batched Static Parked Cars (merged via buildBatchedCC0Group -> ~2 DC total!)
  //     Strictly outside all road-clearance zones, benches, lamps & buildings.
  const carPool = [
    CC0_ASSETS.cars.sedanSports,
    CC0_ASSETS.cars.hatchbackSports,
    CC0_ASSETS.cars.suvLuxury,
    CC0_ASSETS.cars.taxi,
    CC0_ASSETS.cars.delivery,
  ];
  const parkedCarCoords: Array<[number, number, number, number]> = [
    // South Blvd West parking bay (x = -19.5, road ends at -10, courtyard starts at -22)
    [-19.5, 96, 0, 0],
    [-19.5, 104, 0, 1],
    [-19.5, 128, 0, 2],
    [-19.5, 136, 0, 3],
    [-19.5, 218, 0, 0],
    [-19.5, 226, 0, 4],
    // South Blvd East parking bay (x = +19.5)
    [19.5, 96, Math.PI, 2],
    [19.5, 104, Math.PI, 0],
    [19.5, 128, Math.PI, 1],
    [19.5, 136, Math.PI, 3],
    [19.5, 218, Math.PI, 2],
    [19.5, 226, Math.PI, 1],
    // Qilou West Backstreet parking strip (x = 87.5, road hq-east-lane ends at 83, courtyard starts at 89.5)
    [87.0, -64, 0, 1],
    [87.0, -56, 0, 0],
    [87.0, -18, 0, 3],
    // West Bank Camp/Track visitor parking pad (x = -296, z ∈ [26, 42])
    [-296, 26, Math.PI / 2, 2],
    [-296, 33, Math.PI / 2, 1],
    [-296, 40, Math.PI / 2, 0],
  ];

  parkedCarCoords.forEach(([cx, cz, yaw, poolIdx], idx) => {
    parkedCarPlacements.push({
      url: carPool[poolIdx % carPool.length],
      position: [cx, 0.16, cz],
      yaw,
      targetHeightMeters: 1.55,
      onCalibrated: (size) => {
        const hx = Math.max(0.95, size.x * 0.48);
        const hz = Math.max(1.9, size.z * 0.48);
        physics.addStaticBox([cx, size.y * 0.5, cz], [hx, size.y * 0.5, hz], yaw);
        const cos = Math.abs(Math.cos(yaw));
        const sin = Math.abs(Math.sin(yaw));
        const sx = cos * hx * 2 + sin * hz * 2;
        const sz = sin * hx * 2 + cos * hz * 2;
        spatial.registerBox(`parked-car-${idx}`, 'building', [cx, size.y * 0.5, cz], [sx, size.y, sz], {
          hasCollider: true,
          hardBlocker: true,
        });
      },
    });
  });

  // =========================================================================
  // 4. NORTH OUTBOUND EXPRESSWAY ENRICHMENT (x = 0, z ∈ [-318, -164])
  //    Road width is 18m (x ∈ [-9, +9]); guardrails sit cleanly at x = ±11.2!
  // =========================================================================
  for (const side of [-1, 1]) {
    const gx = side * 11.2;
    // Continuous galvanized W-beam highway guardrail
    urbanBatcher.addBox(0.24, 0.42, 146, mats.curbMat, [gx, 0.78, -240], { castShadow: true });
    for (let gz = -310; gz <= -170; gz += 10) {
      urbanBatcher.addBox(0.16, 0.95, 0.16, mats.darkMetalMat, [gx, 0.48, gz]);
    }
    physics.addStaticBox([gx, 0.65, -240], [0.25, 0.65, 73]);
    spatial.registerBox(`north-exp-rail-${side}`, 'planter', [gx, 0.65, -240], [0.5, 1.3, 146], {
      hasCollider: true,
      hardBlocker: true,
    });

    // Green landscaped embankment berms flanking the expressway
    urbanBatcher.addBox(9.5, 0.9, 142, hedgeGreenMat, [side * 18.5, 0.42, -240]);

    // Scenic transition tree rows framing the highway corridor toward the Karst gateway
    for (let tz = -308; tz <= -172; tz += 18) {
      corridorTrees.push([side * 22.5, 0, tz]);
      corridorTrees.push([side * 34, 0, tz + 8]);
    }
  }

  // Highway distance milestone signs (里程牌) on east shoulder (x = 13.5)
  const milestones: Array<{ z: number; km: string; sub: string }> = [
    { z: -186, km: 'G75 · 1.5 KM', sub: '广旅八桂山水快线' },
    { z: -242, km: 'G75 · 1.0 KM', sub: '前方进入景区隧道' },
    { z: -294, km: 'G75 · 0.5 KM', sub: '桂林喀斯特 · 程阳八寨' },
  ];
  milestones.forEach((ms, idx) => {
    addFramedSign(
      `exp-milestone-${idx}`,
      14.5,
      3.1,
      ms.z,
      4.4,
      1.45,
      0,
      ms.km,
      ms.sub,
      '#0369a1',
      true,
      2.9,
      true
    );
  });

  const update = (dt: number, elapsed: number) => {
    for (const b of balloons) {
      const a = elapsed * b.speed + b.phase;
      b.group.position.x = b.baseX + Math.cos(a) * b.orbitR;
      b.group.position.z = b.baseZ + Math.sin(a) * b.orbitR;
      b.group.position.y = b.baseY + Math.sin(elapsed * 0.55 + b.phase) * 2.8;
      b.group.rotation.y += dt * 0.08;
    }
  };

  return {
    balloons,
    update,
    parkedCarPlacements,
    corridorTrees,
    corridorFlowers,
  };
}
