import * as THREE from 'three';
import {
  GUANGLV_PALETTE,
  GeometryBatcher,
  type PhysicsWorld,
  type SpatialRegistry,
  type StyleUnifier,
} from '@guanglv/engine-core';
import type { CitySeatController } from './seat-system';

export interface HqWestParkResult {
  parkTrees: Array<[number, number, number]>;
  parkFlowers: Array<[number, number, number]>;
}

/**
 * District 6: 总部西侧绿地（x ∈ [-124, -87]）→「八桂微缩文旅园 & 街头活力角」
 * - North (z ∈ [-128, -32]): Shaded gravel promenade, timber flower pergola corridor,
 *   mini Dong Wind-and-Rain Bridge (风雨桥) over a tranquil reflecting stream, sculpted karst rocks
 * - South (z ∈ [-22, 42]): Half-court street basketball arena (Qinglv + Coral court, hoops,
 *   backboard fence, spectator bleachers) + 3 colorful Guanglv cultural market pop-up pavilions
 *
 * Strictly clears hq-west-lane (x ∈ [-83, -69]), Yongjiang promenade (x ∈ [-148.75, -134.25]),
 * river palm row (x = -128), Minzu Blvd (z ∈ [56, 76]), North Ring (z ∈ [-157, -139]),
 * and parked convertible at (-122, 48).
 */
export function buildHqWestCulturalPark(
  _scene: THREE.Scene,
  urbanBatcher: GeometryBatcher,
  physics: PhysicsWorld,
  styleUnifier: StyleUnifier,
  spatial: SpatialRegistry,
  seats: CitySeatController,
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
): HqWestParkResult {
  const pathStoneMat = mats.plazaWarmMat;
  const streamWaterMat = mats.tealMat;
  const courtTealMat = mats.tealMat;
  const courtCoralMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandCoral);
  const tentIvoryMat = mats.whiteLineMat;
  const karstRockMat = mats.curbMat;
  const pergolaVineMat = mats.qilouEaveMat;

  const parkTrees: Array<[number, number, number]> = [];
  const parkFlowers: Array<[number, number, number]> = [];

  // =========================================================================
  // PART A: 八桂微缩文旅园 (x ∈ [-122, -88], z ∈ [-126, -34])
  // =========================================================================

  // North-South shaded walkway spine connecting market -> basketball -> pergola -> Wind-Rain Bridge
  urbanBatcher.addBox(3.8, 0.08, 160, pathStoneMat, [-105, 0.04, -44]);
  // East-West connecting garden spur paths
  urbanBatcher.addBox(28, 0.08, 3.2, pathStoneMat, [-105, 0.04, -84]);
  urbanBatcher.addBox(28, 0.08, 3.2, pathStoneMat, [-105, 0.04, -36]);

  // 1. Timber Flower Pergola Corridor (花架长廊: x = -105, z ∈ [-64, -38])
  const pergX = -105;
  for (let pz = -62; pz <= -40; pz += 5.5) {
    for (const dx of [-2.4, 2.4]) {
      urbanBatcher.addBox(0.26, 3.4, 0.26, mats.woodMat, [pergX + dx, 1.7, pz], { castShadow: true });
      physics.addStaticBox([pergX + dx, 1.7, pz], [0.18, 1.7, 0.18]);
      spatial.registerBox(`westpark-pergola-col-${pz}-${dx}`, 'pavilion', [pergX + dx, 1.7, pz], [0.36, 3.4, 0.36], {
        hasCollider: true,
        hardBlocker: true,
      });
    }
    // Overhead crossbeam
    urbanBatcher.addBox(5.6, 0.24, 0.28, mats.woodMat, [pergX, 3.42, pz], { castShadow: true });
  }
  // Longitudinal pergola rafters & lush vine canopy tufts
  for (const dx of [-2.0, 0, 2.0]) {
    urbanBatcher.addBox(0.18, 0.18, 25, mats.woodMat, [pergX + dx, 3.62, -51]);
  }
  for (let pz = -60; pz <= -42; pz += 6) {
    urbanBatcher.addBox(4.8, 0.28, 2.2, pergolaVineMat, [pergX, 3.78, pz]);
    parkFlowers.push([pergX - 3.3, 0.08, pz], [pergX + 3.3, 0.08, pz]);
  }

  // 2. Mini Dong Wind-and-Rain Bridge (迷你程阳八寨风雨桥) over a tranquil stream at (-105, -86)
  const brX = -105;
  const brZ = -86;
  // Shallow stone-lined reflecting brook running E-W under the bridge
  urbanBatcher.addBox(32, 0.1, 9.6, mats.curbMat, [brX, 0.05, brZ]);
  urbanBatcher.addBox(31.2, 0.12, 8.4, streamWaterMat, [brX, 0.07, brZ], { castShadow: false });

  // Bridge raised timber walkway deck (playable gentle walk-on bridge along Z!)
  urbanBatcher.addBox(4.8, 0.28, 11.4, mats.woodMat, [brX, 0.36, brZ], { castShadow: true });
  // Smooth entry/exit wooden ramps
  const rampGeo = new THREE.BoxGeometry(4.8, 0.16, 2.4);
  urbanBatcher.add(rampGeo, mats.woodMat, { position: [brX, 0.24, brZ - 6.7], rotation: [0.14, 0, 0] });
  urbanBatcher.add(rampGeo, mats.woodMat, { position: [brX, 0.24, brZ + 6.7], rotation: [-0.14, 0, 0] });
  rampGeo.dispose();

  // Bridge side pillars + red/wood railings + 3-tier Dong drum-tower pagoda roofs!
  for (const dx of [-2.2, 2.2]) {
    // Low side railing
    urbanBatcher.addBox(0.18, 0.85, 10.6, mats.woodMat, [brX + dx, 0.92, brZ]);
    physics.addStaticBox([brX + dx, 1.8, brZ], [0.22, 1.8, 5.4]);
    spatial.registerBox(`windrain-bridge-rail-${dx}`, 'pavilion', [brX + dx, 1.8, brZ], [0.44, 3.6, 10.8], {
      hasCollider: true,
      hardBlocker: true,
    });
    for (const dz of [-4.6, 0, 4.6]) {
      urbanBatcher.addCylinder(0.14, 0.16, 3.6, 6, mats.woodMat, [brX + dx, 2.25, brZ + dz], {
        castShadow: true,
      });
    }
  }
  // Covered bridge main tiled roof + central 2-tier mini Dong pagoda spire
  urbanBatcher.addBox(5.8, 0.34, 12.2, mats.qilouEaveMat, [brX, 4.18, brZ], { castShadow: true });
  const tier1Geo = new THREE.ConeGeometry(3.4, 1.4, 4);
  tier1Geo.rotateY(Math.PI / 4);
  urbanBatcher.add(tier1Geo, mats.qilouEaveMat, { position: [brX, 5.15, brZ] }, { cast: true });
  tier1Geo.dispose();
  const tier2Geo = new THREE.ConeGeometry(2.2, 1.35, 4);
  tier2Geo.rotateY(Math.PI / 4);
  urbanBatcher.add(tier2Geo, mats.qilouEaveMat, { position: [brX, 6.45, brZ] }, { cast: true });
  tier2Geo.dispose();
  urbanBatcher.addCylinder(0.08, 0.14, 1.1, 6, mats.goldMat, [brX, 7.55, brZ]);

  // 3. Sculpted Mini Guilin Karst Rockery Garden North of the Bridge (z ∈ [-122, -104])
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 0);
  const rocks: Array<[number, number, number, number]> = [
    [-116, -112, 3.2, 4.8],
    [-108, -118, 4.0, 6.2],
    [-97, -114, 2.8, 4.1],
    [-94, -104, 2.0, 2.7],
  ];
  rocks.forEach(([rx, rz, rw, rh], idx) => {
    urbanBatcher.add(
      rockGeo,
      karstRockMat,
      { position: [rx, rh * 0.42, rz], rotation: [0.1, idx * 0.9, 0], scale: [rw, rh * 0.55, rw * 0.85] },
      { cast: true, receive: true }
    );
    physics.addStaticCylinder([rx, rh * 0.45, rz], rh * 0.45, rw * 0.85);
    spatial.registerBox(`westpark-rock-${idx}`, 'planter', [rx, rh * 0.45, rz], [rw * 1.7, rh * 0.9, rw * 1.7], {
      hasCollider: true,
      hardBlocker: true,
    });
  });
  rockGeo.dispose();

  // =========================================================================
  // PART B: 街头活力角 · 街头篮球半场 + 文创市集快闪篷 (x ∈ [-122, -88], z ∈ [-22, 42])
  // =========================================================================

  // 1. Street Basketball Half-Court at (-106, -4), size 18m (X) × 15m (Z)
  const courtX = -106;
  const courtZ = -4;
  // Court outer apron & vivid Qinglv/Coral painted floor
  urbanBatcher.addBox(20, 0.1, 17, mats.plazaWarmMat, [courtX, 0.05, courtZ]);
  urbanBatcher.addBox(17.6, 0.13, 14.6, courtTealMat, [courtX, 0.065, courtZ]);
  // Painted key / free-throw lane in vibrant Coral + white boundary lines
  urbanBatcher.addBox(5.2, 0.145, 5.8, courtCoralMat, [courtX - 6.0, 0.072, courtZ]);
  urbanBatcher.addBox(17.6, 0.15, 0.16, mats.whiteLineMat, [courtX, 0.075, courtZ - 7.2]);
  urbanBatcher.addBox(17.6, 0.15, 0.16, mats.whiteLineMat, [courtX, 0.075, courtZ + 7.2]);
  urbanBatcher.addBox(0.16, 0.15, 14.6, mats.whiteLineMat, [courtX - 8.75, 0.075, courtZ]);
  urbanBatcher.addBox(0.16, 0.15, 14.6, mats.whiteLineMat, [courtX + 8.75, 0.075, courtZ]);
  // Center tip-off circle
  urbanBatcher.addCylinder(2.1, 2.1, 0.145, 20, courtCoralMat, [courtX + 6.4, 0.072, courtZ], {
    castShadow: false,
  });

  // Basketball hoop stanchion, backboard & orange rim on west baseline (-115.2, -4)
  const hoopX = courtX - 9.2;
  urbanBatcher.addBox(0.32, 3.6, 0.32, mats.darkMetalMat, [hoopX, 1.8, courtZ], { castShadow: true });
  urbanBatcher.addBox(1.2, 0.24, 0.24, mats.darkMetalMat, [hoopX + 0.55, 3.4, courtZ]);
  urbanBatcher.addBox(0.12, 1.25, 1.95, mats.whiteLineMat, [hoopX + 1.12, 3.55, courtZ], { castShadow: true });
  const rimGeo = new THREE.TorusGeometry(0.28, 0.04, 6, 14);
  rimGeo.rotateX(Math.PI / 2);
  urbanBatcher.add(rimGeo, courtCoralMat, { position: [hoopX + 1.46, 3.12, courtZ] });
  rimGeo.dispose();
  physics.addStaticBox([hoopX, 1.8, courtZ], [0.45, 1.8, 0.45]);
  spatial.registerBox('westpark-bball-hoop', 'building', [hoopX, 1.8, courtZ], [0.9, 3.6, 0.9], {
    hasCollider: true,
    hardBlocker: true,
  });

  // Low ball-stop fence posts along west & north court edges + spectator wooden bleacher on south side
  for (let fz = -11; fz <= 3; fz += 3.5) {
    urbanBatcher.addCylinder(0.06, 0.07, 3.2, 6, mats.darkMetalMat, [courtX - 9.9, 1.6, fz]);
  }
  urbanBatcher.addBox(0.08, 0.12, 15.2, mats.darkMetalMat, [courtX - 9.9, 3.15, courtZ]);
  physics.addStaticBox([courtX - 9.9, 1.6, courtZ], [0.22, 1.6, 7.8]);
  spatial.registerBox('westpark-bball-fence', 'building', [courtX - 9.9, 1.6, courtZ], [0.44, 3.2, 15.6], {
    hasCollider: true,
    hardBlocker: true,
  });

  // Ergonomic spectator bleacher bench on east side of court (-94.8, -4) — 3 SITTABLE court-facing seats!
  urbanBatcher.addBox(0.75, 0.54, 7.6, mats.woodMat, [courtX + 11.1, 0.27, courtZ], { castShadow: true });
  urbanBatcher.addBox(0.68, 0.98, 7.6, mats.woodMat, [courtX + 11.82, 0.49, courtZ], { castShadow: true });
  physics.addStaticBox([courtX + 11.82, 0.5, courtZ], [0.36, 0.5, 3.8]);
  spatial.registerBox('westpark-bleacher', 'bench', [courtX + 11.5, 0.5, courtZ], [1.5, 1.0, 7.6], {
    hasCollider: true,
    hardBlocker: true,
  });
  // Faces west (-X) toward the basketball court -> Three.js yaw = +PI/2 faces -X!
  seats.registerBenchSeats('westpark-bball-bleacher', '街头篮球场观赛看台', courtX + 11.1, courtZ, 0.56, Math.PI / 2, 6.2, 3);

  // 2. Guanglv Cultural Market Pop-Up Pavilions (文创市集快闪篷: z ∈ [16, 36], x ∈ [-118, -92])
  urbanBatcher.addBox(30, 0.12, 24, mats.plazaWarmMat, [-105, 0.06, 26]);

  const marketBooths: Array<{ id: string; x: number; z: number; roofMat: THREE.Material }> = [
    { id: 'market-booth-1', x: -114, z: 22, roofMat: mats.tealMat },
    { id: 'market-booth-2', x: -105, z: 30, roofMat: courtCoralMat },
    { id: 'market-booth-3', x: -95, z: 21, roofMat: mats.goldMat },
  ];
  const boothPeakGeo = new THREE.ConeGeometry(2.9, 1.25, 4);
  boothPeakGeo.rotateY(Math.PI / 4);

  for (const mb of marketBooths) {
    // 4 slender white corner posts
    for (const dx of [-1.75, 1.75]) {
      for (const dz of [-1.75, 1.75]) {
        urbanBatcher.addCylinder(0.055, 0.06, 2.7, 6, tentIvoryMat, [mb.x + dx, 1.4, mb.z + dz]);
      }
    }
    // Colorful pointed market canopy + ivory skirt
    urbanBatcher.add(boothPeakGeo, mb.roofMat, { position: [mb.x, 3.35, mb.z] }, { cast: true });
    urbanBatcher.addBox(3.75, 0.25, 3.75, tentIvoryMat, [mb.x, 2.68, mb.z]);
    // Wooden display counter inside booth
    urbanBatcher.addBox(2.6, 0.9, 0.9, mats.woodMat, [mb.x, 0.52, mb.z - 0.5], { castShadow: true });
    physics.addStaticBox([mb.x, 1.2, mb.z], [1.85, 1.2, 1.85]);
    spatial.registerBox(mb.id, 'stall', [mb.x, 1.6, mb.z], [3.8, 3.2, 3.8], {
      hasCollider: true,
      hardBlocker: true,
    });
  }
  boothPeakGeo.dispose();

  // Park Entrance Landmark Sign near Minzu Blvd side (-105, 44)
  addFramedSign(
    'sign-hq-west-park',
    -105,
    3.3,
    44,
    5.8,
    1.65,
    0,
    '八桂微缩文旅园 · 街头活力角',
    '迷你风雨桥 · 文创市集 · 街头篮球',
    '#115e59',
    true,
    3.1,
    true
  );

  // Harmonious garden trees & flower pockets along edges (away from roads/paths/court)
  const treeCoords: Array<[number, number]> = [
    [-90, -118],
    [-120, -98],
    [-90, -72],
    [-120, -64],
    [-90, -44],
    [-120, -32],
    [-90, 12],
    [-120, 36],
  ];
  for (const [tx, tz] of treeCoords) {
    parkTrees.push([tx, 0, tz]);
    physics.addStaticCylinder([tx, 2.6, tz], 2.6, 0.42);
    spatial.registerBox(`westpark-tree-${tx}-${tz}`, 'tree', [tx, 3.0, tz], [0.9, 6.0, 0.9], {
      hasCollider: true,
      hardBlocker: true,
    });
  }
  parkFlowers.push(
    [-94, 0.08, -80],
    [-116, 0.08, -80],
    [-94, 0.08, -92],
    [-116, 0.08, -92],
    [-96, 0.08, 38],
    [-114, 0.08, 38]
  );

  return { parkTrees, parkFlowers };
}
