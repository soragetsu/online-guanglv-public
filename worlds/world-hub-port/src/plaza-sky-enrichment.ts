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
import type { CitySeatController } from './seat-system';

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
  /** Additional static CC0 car placements to merge in a single batched group (~1 DC for 18 cars!) */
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
 *    - 2 detailed timber-pergola plaza seating lounges (-48, 32) & (52, 34) with real legs, benches & planters
 *    - Nanning E-Scooter Cantilever Canopy at (-16.2, 39.8) with 45° steel braces & generous clearance from signboard
 *    - Detailed Retro Guanglv Coffee & Creative Pop-up Food Truck at (42, 18) with cab, windshield, headlights & serving window
 * 2. Vertical Skyline Landmarks:
 *    - 3 slow-floating Guanglv Hot Air Balloons framing the HQ & Yongjiang skyline
 * 3. South Boulevard, Qilou Backstreet & North Expressway Enrichment:
 *    - Authentic 2-story Lingnan courtyard shophouses (plinth, doors, framed windows, cornice eaves & gables — zero plain boxes!)
 *    - 4 modern glass bus shelters on stone platforms with real bench legs & standalone transit signposts
 *    - 18 batched parked vehicles (merged into 1 shared Draw Call with exact Rapier colliders)
 *    - Low decorative shrub hedges along sidewalks
 *    - North Expressway (z ∈ [-318, -164]) side guardrails, highway kilometer signs & green buffer trees
 */
export function buildPlazaSkyAndCorridors(
  scene: THREE.Scene,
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
): PlazaSkyEnrichmentResult {
  const hedgeGreenMat = mats.qilouEaveMat;
  const creamMat = mats.plazaWarmMat;
  const coralMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandCoral);
  const warmWindowMat = styleUnifier.getToonMaterial(0xfef3c7);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xa5dff2,
    roughness: 0.12,
    metalness: 0.25,
    transparent: true,
    opacity: 0.44,
  });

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
    urbanBatcher.addCylinder(0.85, 0.62, 0.9, 10, mats.tealMat, [ix, 1.02, iz], { castShadow: true });
    corridorFlowers.push([ix - 2.1, 0.78, iz], [ix + 2.1, 0.78, iz], [ix, 1.46, iz]);

    physics.addStaticBox([ix, 0.55, iz], [3.85, 0.55, 2.25]);
    spatial.registerBox(`plaza-flower-island-${idx}`, 'planter', [ix, 0.6, iz], [7.7, 1.2, 4.5], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 1B. Nanning Shared E-Scooter Cantilever Canopy at (-16.2, 39.8)
  //     Cleanly spaced 2.6m south of the "南宁共享小电驴" sign (z=30.8) & 0.85m higher -> ZERO overlap!
  //     Twin rear structural steel columns on west edge (x=-21.2) + flange bases + 45° steel knee braces.
  const canopyZ = 39.8;
  for (const pz of [35.4, 44.2]) {
    // Column base flange plate + vertical steel column
    urbanBatcher.addBox(0.68, 0.16, 0.68, mats.darkMetalMat, [-21.2, 0.24, pz]);
    urbanBatcher.addCylinder(0.16, 0.2, 4.05, 8, mats.tealMat, [-21.2, 2.24, pz], { castShadow: true });
    // Cantilever horizontal roof girder beam
    urbanBatcher.addBox(9.2, 0.2, 0.24, mats.darkMetalMat, [-16.8, 4.2, pz], { castShadow: true });
    // 45° diagonal steel knee brace giving authentic architectural structural stability!
    const braceGeo = new THREE.BoxGeometry(2.6, 0.14, 0.16);
    urbanBatcher.add(
      braceGeo,
      mats.darkMetalMat,
      { position: [-20.0, 3.32, pz], rotation: [0, 0, Math.PI * 0.24] },
      { cast: true }
    );
    braceGeo.dispose();

    physics.addStaticCylinder([-21.2, 2.1, pz], 2.1, 0.26);
    spatial.registerBox(`escooter-canopy-post-${pz}`, 'pavilion', [-21.2, 2.1, pz], [0.52, 4.2, 0.52], {
      hasCollider: true,
      hardBlocker: true,
    });
  }
  // Sleek thin architectural roof fascia (z ∈ [33.5..46.1], y = 4.34m) — completely clears signboard at z=30.8!
  urbanBatcher.addBox(10.0, 0.12, 12.6, mats.whiteLineMat, [-16.4, 4.34, canopyZ], { castShadow: true });
  urbanBatcher.addBox(10.2, 0.16, 0.26, mats.goldMat, [-16.4, 4.36, canopyZ - 6.3]);
  urbanBatcher.addBox(10.2, 0.16, 0.26, mats.goldMat, [-16.4, 4.36, canopyZ + 6.3]);
  urbanBatcher.addBox(0.24, 0.16, 12.8, mats.tealMat, [-11.35, 4.36, canopyZ]);

  // 1C. Two Walk-In Architectural Timber-Pergola Plaza Lounges at (-48, 32) & (52, 34)
  //     Uses exact Three.js Y-axis rotation: world = (cx + lx*cos + lz*sin, ly, cz - lx*sin + lz*cos)
  //     Zero interior air-wall: individual post & table colliders so players walk right in & sit down!
  const lounges: Array<{ id: string; label: string; x: number; z: number; yaw: number }> = [
    { id: 'plaza-lounge-west', label: '总部广场西侧凉亭', x: -48, z: 32, yaw: 0.25 },
    { id: 'plaza-lounge-east', label: '总部广场东侧凉亭', x: 52, z: 34, yaw: -0.25 },
  ];
  for (const lg of lounges) {
    const cos = Math.cos(lg.yaw);
    const sin = Math.sin(lg.yaw);
    const localToWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      lg.x + lx * cos + lz * sin,
      ly,
      lg.z - lx * sin + lz * cos,
    ];

    // Walkable low stepped stone border + warm wooden terrace deck (top surface y = 0.24m)
    urbanBatcher.addBox(7.8, 0.1, 6.2, mats.curbMat, [lg.x, 0.13, lg.z], { rotationY: lg.yaw });
    urbanBatcher.addBox(7.2, 0.12, 5.6, mats.woodMat, [lg.x, 0.18, lg.z], { rotationY: lg.yaw });

    // 4 solid timber pergola corner posts (with individual post colliders — wide open entry on all 4 sides!)
    for (const lx of [-3.15, 3.15]) {
      for (const lz of [-2.35, 2.35]) {
        const [px, , pz] = localToWorld(lx, 0, lz);
        urbanBatcher.addBox(0.4, 0.32, 0.4, mats.curbMat, [px, 0.36, pz], { rotationY: lg.yaw });
        urbanBatcher.addBox(0.24, 3.1, 0.24, mats.woodMat, [px, 1.92, pz], {
          rotationY: lg.yaw,
          castShadow: true,
        });
        physics.addStaticBox([px, 1.8, pz], [0.22, 1.8, 0.22], lg.yaw);
        spatial.registerBox(`${lg.id}-post-${lx}-${lz}`, 'pavilion', [px, 1.8, pz], [0.46, 3.6, 0.46], {
          hasCollider: true,
          hardBlocker: true,
        });
      }
    }

    // Perimeter pergola fascia beams (exact rotation match -> crisp aligned corners!)
    for (const lz of [-2.35, 2.35]) {
      urbanBatcher.addBox(6.8, 0.24, 0.24, mats.tealMat, localToWorld(0, 3.44, lz), {
        rotationY: lg.yaw,
        castShadow: true,
      });
    }
    for (const lx of [-3.15, 3.15]) {
      urbanBatcher.addBox(0.24, 0.24, 5.1, mats.tealMat, localToWorld(lx, 3.44, 0), {
        rotationY: lg.yaw,
        castShadow: true,
      });
    }
    // Slatted wooden shade louvers spanning along X inside the teal frame
    for (let s = -1.92; s <= 1.93; s += 0.64) {
      urbanBatcher.addBox(6.4, 0.1, 0.2, mats.woodMat, localToWorld(0, 3.58, s), {
        rotationY: lg.yaw,
        castShadow: true,
      });
    }

    // Ergonomic center café table (top y = 1.06m = 0.82m above deck y=0.24m) + exact table-only collider
    urbanBatcher.addBox(2.8, 0.1, 1.15, mats.woodMat, localToWorld(0, 1.01, 0), {
      rotationY: lg.yaw,
      castShadow: true,
    });
    for (const tx of [-1.1, 1.1]) {
      for (const tz of [-0.42, 0.42]) {
        urbanBatcher.addBox(0.1, 0.72, 0.1, mats.darkMetalMat, localToWorld(tx, 0.6, tz), {
          rotationY: lg.yaw,
        });
      }
    }
    urbanBatcher.addCylinder(0.18, 0.14, 0.22, 8, mats.tealMat, localToWorld(0, 1.16, 0));
    urbanBatcher.addCylinder(0.24, 0.16, 0.22, 8, hedgeGreenMat, localToWorld(0, 1.34, 0));
    physics.addStaticBox([lg.x, 0.66, lg.z], [1.4, 0.42, 0.58], lg.yaw);
    spatial.registerBox(`${lg.id}-table`, 'bench', [lg.x, 0.66, lg.z], [2.8, 0.84, 1.2], {
      hasCollider: true,
      hardBlocker: true,
    });

    // Two generous ergonomic 2-person wooden benches facing the table (seat top y = 0.76m = 0.52m above deck!)
    for (const side of [-1, 1]) {
      const bz = side * 1.48; // 0.58m comfortable legroom gap between table edge (0.58) & bench edge (1.16)
      const [bx, , bzz] = localToWorld(0, 0, bz);
      urbanBatcher.addBox(2.7, 0.12, 0.64, mats.woodMat, [bx, 0.7, bzz], {
        rotationY: lg.yaw,
        castShadow: true,
      });
      urbanBatcher.addBox(2.7, 0.46, 0.1, mats.woodMat, localToWorld(0, 1.02, bz + side * 0.28), {
        rotationY: lg.yaw,
        castShadow: true,
      });
      for (const lx of [-1.05, 1.05]) {
        urbanBatcher.addBox(0.12, 0.44, 0.54, mats.darkMetalMat, localToWorld(lx, 0.46, bz), {
          rotationY: lg.yaw,
        });
      }
      // Side=+1 sits at +Z looking toward -Z (facingYaw = lg.yaw); Side=-1 sits at -Z looking toward +Z (lg.yaw + PI)
      const facingYaw = side === 1 ? lg.yaw : lg.yaw + Math.PI;
      seats.registerBenchSeats(`${lg.id}-bench-${side}`, lg.label, bx, bzz, 0.76, facingYaw, 2.7, 2);
    }
  }

  // 1D. Detailed Retro Guanglv Coffee & Creative Pop-Up Food Truck at (42, 18)
  //     Features: sculpted cab with windshield & headlights, recessed dark serving window,
  //     coffee machine & cup props, striped awning with diagonal struts, wheels with rims, stools!
  const ftX = 42;
  const ftZ = 18;
  const ftYaw = -Math.PI * 0.45;
  const ftCos = Math.cos(ftYaw);
  const ftSin = Math.sin(ftYaw);
  const ftWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    ftX + lx * ftCos + lz * ftSin,
    ly,
    ftZ - lx * ftSin + lz * ftCos,
  ];

  // Chassis bumpers (front +Z, rear -Z)
  urbanBatcher.addBox(2.55, 0.24, 0.28, mats.darkMetalMat, ftWorld(0, 0.56, 2.86), { rotationY: ftYaw });
  urbanBatcher.addBox(2.55, 0.24, 0.28, mats.darkMetalMat, ftWorld(0, 0.56, -2.72), { rotationY: ftYaw });

  // Lower Qinglv body shell + ivory upper serving cabin + golden trim roof cap
  urbanBatcher.addBox(2.42, 0.95, 5.4, mats.tealMat, ftWorld(0, 0.95, 0.05), {
    rotationY: ftYaw,
    castShadow: true,
  });
  urbanBatcher.addBox(2.38, 1.2, 4.1, mats.whiteLineMat, ftWorld(0, 2.02, -0.58), {
    rotationY: ftYaw,
    castShadow: true,
  });
  urbanBatcher.addBox(2.52, 0.18, 4.3, mats.goldMat, ftWorld(0, 2.7, -0.58), { rotationY: ftYaw });

  // Front driver cab hood (+Z nose), sloped panoramic windshield, headlights & radiator grille!
  urbanBatcher.addBox(2.34, 0.72, 1.15, mats.tealMat, ftWorld(0, 1.48, 2.15), {
    rotationY: ftYaw,
    castShadow: true,
  });
  urbanBatcher.addBox(2.14, 0.78, 0.14, glassMat, ftWorld(0, 2.02, 1.56), { rotationY: ftYaw });
  urbanBatcher.addBox(2.26, 0.14, 0.85, mats.goldMat, ftWorld(0, 2.48, 1.82), { rotationY: ftYaw });
  urbanBatcher.addBox(1.1, 0.34, 0.12, mats.darkMetalMat, ftWorld(0, 0.98, 2.77), { rotationY: ftYaw });
  for (const hx of [-0.82, 0.82]) {
    urbanBatcher.addCylinder(0.16, 0.16, 0.12, 10, warmWindowMat, ftWorld(hx, 1.05, 2.77), {
      rotation: [Math.PI / 2, ftYaw, 0],
    });
  }

  // Recessed dark café serving window opening facing plaza center (-X local) + espresso machine & cups!
  urbanBatcher.addBox(0.14, 1.02, 2.85, mats.darkMetalMat, ftWorld(-1.22, 1.88, -0.65), {
    rotationY: ftYaw,
  });
  urbanBatcher.addBox(0.28, 0.34, 0.42, mats.goldMat, ftWorld(-1.12, 1.56, -0.25), { rotationY: ftYaw }); // espresso machine
  urbanBatcher.addCylinder(0.08, 0.06, 0.16, 8, coralMat, ftWorld(-1.26, 1.48, -0.95)); // coffee cup 1
  urbanBatcher.addCylinder(0.08, 0.06, 0.16, 8, mats.whiteLineMat, ftWorld(-1.26, 1.48, -1.25)); // coffee cup 2

  // Timber serving counter shelf + coral hinged awning + two sleek awning support struts + 2 café stools
  urbanBatcher.addBox(0.56, 0.1, 3.05, mats.woodMat, ftWorld(-1.42, 1.32, -0.65), {
    rotationY: ftYaw,
    castShadow: true,
  });
  urbanBatcher.addBox(1.42, 0.1, 3.15, coralMat, ftWorld(-1.82, 2.44, -0.65), {
    rotationY: ftYaw,
    castShadow: true,
  });
  for (const sz of [-1.95, 0.65]) {
    urbanBatcher.addCylinder(0.035, 0.035, 1.15, 6, mats.darkMetalMat, ftWorld(-1.62, 1.88, sz));
  }
  for (const [sIdx, sz] of [-1.25, -0.05].entries()) {
    // Generous 0.72m distance from counter edge (-1.70) so character sits comfortably without touching the truck!
    const [sx, , szz] = ftWorld(-2.42, 0, sz);
    urbanBatcher.addCylinder(0.28, 0.28, 0.1, 10, mats.woodMat, [sx, 0.64, szz]);
    urbanBatcher.addCylinder(0.06, 0.08, 0.46, 6, mats.darkMetalMat, [sx, 0.38, szz]);
    seats.registerSeat({
      id: `coffee-truck-stool-${sIdx}`,
      label: '广旅咖啡快闪车吧台凳',
      x: sx,
      z: szz,
      seatTopY: 0.69,
      facingYaw: ftYaw - Math.PI / 2,
      exitOffsetM: -0.82,
      hasBackrest: false,
    });
  }

  // 4 full tires + white hubcaps
  const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.26, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.29, 10);
  rimGeo.rotateZ(Math.PI / 2);
  for (const lx of [-1.18, 1.18]) {
    for (const lz of [-1.65, 1.65]) {
      urbanBatcher.add(
        wheelGeo,
        mats.darkMetalMat,
        { position: ftWorld(lx, 0.48, lz), rotation: [0, ftYaw, 0] },
        { cast: true }
      );
      urbanBatcher.add(rimGeo, mats.whiteLineMat, { position: ftWorld(lx, 0.48, lz), rotation: [0, ftYaw, 0] });
    }
  }
  wheelGeo.dispose();
  rimGeo.dispose();

  // Well-proportioned rooftop menu signboard sitting flush atop the golden roof cap (matches 768x200 aspect!)
  addFramedSign(
    'sign-plaza-coffee-truck',
    ftX - ftCos * 0.15,
    3.38,
    ftZ + ftSin * 0.15,
    4.0,
    1.05,
    ftYaw - Math.PI / 2,
    '广旅咖啡 · 文创快闪车',
    '按 [F] 参与鼓楼叠叠乐赢广旅币',
    '#0f766e',
    false
  );

  physics.addStaticBox([ftX, 1.4, ftZ], [1.55, 1.4, 2.95], ftYaw);
  spatial.registerBox('plaza-coffee-truck', 'stall', [ftX, 1.5, ftZ], [6.0, 3.0, 3.4], {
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

    bBatch.add(envSphereGeo, pMat, { position: [0, 7.6, 0], scale: [1, 1.12, 1] }, { cast: false });
    bBatch.add(equatorGeo, sMat, { position: [0, 8.2, 0] }, { cast: false });
    bBatch.add(equatorGeo, sMat, { position: [0, 5.8, 0], scale: [0.82, 0.82, 0.82] }, { cast: false });
    bBatch.add(envCollarGeo, sMat, { position: [0, 2.3, 0] }, { cast: false });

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

  // 3A. 4 Modern Glass Bus Shelters centered cleanly MIDWAY between Royal Palms (x=-60/-36 & x=84/108 -> ZERO tree clipping!)
  const busShelters: Array<{ id: string; x: number; z: number; yaw: number }> = [
    { id: 'bus-shelter-minzu-w', x: -48, z: 79.5, yaw: Math.PI },
    { id: 'bus-shelter-minzu-e', x: 96, z: 79.5, yaw: Math.PI },
    { id: 'bus-shelter-south-w', x: -14.5, z: 152, yaw: Math.PI / 2 },
    { id: 'bus-shelter-south-e', x: 14.5, z: 152, yaw: -Math.PI / 2 },
  ];
  for (const sh of busShelters) {
    const cos = Math.cos(sh.yaw);
    const sin = Math.sin(sh.yaw);
    const shPos = (lx: number, ly: number, lz: number): [number, number, number] => [
      sh.x + lx * cos + lz * sin,
      ly,
      sh.z - lx * sin + lz * cos,
    ];

    // Raised paved granite waiting platform so shelter sits solidly on stone instead of grass!
    urbanBatcher.addBox(6.6, 0.18, 2.6, mats.curbMat, shPos(0.25, 0.09, 0), { rotationY: sh.yaw });
    // Cantilevered teal roof canopy with gold trim accent
    urbanBatcher.addBox(5.4, 0.16, 2.05, mats.tealMat, shPos(0, 2.82, 0), {
      rotationY: sh.yaw,
      castShadow: true,
    });
    urbanBatcher.addBox(5.5, 0.08, 0.12, mats.goldMat, shPos(0, 2.84, 1.02), { rotationY: sh.yaw });

    // 3 grounded structural rear columns + transparent glass back wall + top/bottom aluminum rails
    for (const lx of [-2.4, 0, 2.4]) {
      urbanBatcher.addCylinder(0.075, 0.085, 2.68, 6, mats.darkMetalMat, shPos(lx, 1.5, -0.78));
    }
    urbanBatcher.addBox(4.8, 0.08, 0.1, mats.darkMetalMat, shPos(0, 0.34, -0.78), { rotationY: sh.yaw });
    urbanBatcher.addBox(4.8, 0.08, 0.1, mats.darkMetalMat, shPos(0, 2.62, -0.78), { rotationY: sh.yaw });
    urbanBatcher.addBox(4.74, 2.2, 0.06, glassMat, shPos(0, 1.48, -0.78), {
      rotationY: sh.yaw,
      castShadow: false,
    });

    // Grounded ergonomic wooden waiting bench (seat top y = 0.72m = 0.54m above stone platform y = 0.18m!)
    const [benchX, , benchZ] = shPos(0, 0, -0.24);
    urbanBatcher.addBox(3.6, 0.12, 0.62, mats.woodMat, [benchX, 0.66, benchZ], {
      rotationY: sh.yaw,
      castShadow: true,
    });
    urbanBatcher.addBox(3.6, 0.36, 0.08, mats.woodMat, shPos(0, 0.94, -0.54), { rotationY: sh.yaw });
    for (const bx of [-1.45, 0, 1.45]) {
      urbanBatcher.addBox(0.09, 0.44, 0.5, mats.darkMetalMat, shPos(bx, 0.38, -0.24), {
        rotationY: sh.yaw,
      });
    }
    // Facing +Z local (toward street!) -> Three.js forward -Z rotated by (sh.yaw + PI) faces +Z local!
    seats.registerBenchSeats(`${sh.id}-bench`, '公交候车亭长椅', benchX, benchZ, 0.72, sh.yaw + Math.PI, 3.6, 2);

    // Standalone grounded bus-stop signpost beside the shelter
    urbanBatcher.addCylinder(0.055, 0.07, 2.75, 6, mats.darkMetalMat, shPos(3.05, 1.52, 0.15));
    urbanBatcher.addBox(0.56, 0.88, 0.12, mats.tealMat, shPos(3.05, 2.38, 0.15), { rotationY: sh.yaw });
    urbanBatcher.addBox(0.46, 0.52, 0.14, mats.whiteLineMat, shPos(3.05, 2.32, 0.15), { rotationY: sh.yaw });
    urbanBatcher.addBox(0.62, 0.12, 0.16, mats.goldMat, shPos(3.05, 2.86, 0.15), { rotationY: sh.yaw });

    // Collider ONLY on rear glass wall + signpost so players walk right into the shelter and sit on the bench!
    const [wallX, , wallZ] = shPos(0, 1.45, -0.78);
    physics.addStaticBox([wallX, 1.45, wallZ], [2.5, 1.45, 0.16], sh.yaw);
    const [poleX, , poleZ] = shPos(3.05, 1.45, 0.15);
    physics.addStaticCylinder([poleX, 1.45, poleZ], 1.45, 0.16);
    const sx = Math.abs(cos) * 5.7 + Math.abs(sin) * 2.1;
    const sz = Math.abs(sin) * 5.7 + Math.abs(cos) * 2.1;
    spatial.registerBox(sh.id, 'pavilion', [sh.x, 1.4, sh.z], [sx, 2.8, sz], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 3B. Detailed 2-Story Lingnan Shophouses — ONLY where generous >= 12m building-to-building clearance exists!
  //     (Removed cramped qilou-back-w* that previously crowded CC0 building doors at x=112!)
  const courtyards: Array<{ id: string; x: number; z: number; w: number; d: number; h: number }> = [
    { id: 'south-court-w1', x: -25.5, z: 102, w: 8.8, d: 13.5, h: 6.4 },
    { id: 'south-court-w2', x: -25.5, z: 148, w: 8.8, d: 13.5, h: 6.0 },
    { id: 'south-court-w3', x: -25.5, z: 200, w: 8.8, d: 13.5, h: 6.6 },
    { id: 'south-court-e1', x: 25.5, z: 102, w: 8.8, d: 13.5, h: 6.2 },
    { id: 'south-court-e2', x: 25.5, z: 148, w: 8.8, d: 13.5, h: 6.4 },
    { id: 'south-court-e3', x: 25.5, z: 200, w: 8.8, d: 13.5, h: 6.0 },
    { id: 'qilou-back-e1', x: 232, z: -76, w: 10, d: 18, h: 6.4 },
    { id: 'qilou-back-e2', x: 232, z: -12, w: 10, d: 18, h: 6.0 },
    { id: 'qilou-back-e3', x: 232, z: 116, w: 10, d: 18, h: 6.2 },
  ];

  // Open Pocket-Park Benches & Planters along Qilou West Backstreet (x = 92, generous clearance from x=112 doors!)
  for (const [pIdx, pz] of [-84, -40, 6, 116].entries()) {
    urbanBatcher.addBox(3.4, 0.12, 0.64, mats.woodMat, [92.5, 0.62, pz], {
      rotationY: Math.PI / 2,
      castShadow: true,
    });
    urbanBatcher.addBox(3.4, 0.42, 0.08, mats.woodMat, [92.82, 0.92, pz], {
      rotationY: Math.PI / 2,
      castShadow: true,
    });
    for (const lz of [-1.3, 1.3]) {
      urbanBatcher.addBox(0.54, 0.44, 0.12, mats.darkMetalMat, [92.5, 0.36, pz + lz]);
    }
    urbanBatcher.addBox(1.8, 0.48, 1.8, mats.curbMat, [92.5, 0.36, pz + 3.4], { castShadow: true });
    corridorFlowers.push([92.5, 0.64, pz + 3.4]);
    physics.addStaticBox([92.5, 0.42, pz + 3.4], [0.95, 0.42, 0.95]);
    spatial.registerBox(`qilou-pocket-planter-${pIdx}`, 'planter', [92.5, 0.42, pz + 3.4], [1.9, 0.84, 1.9], {
      hasCollider: true,
      hardBlocker: true,
    });
    seats.registerBenchSeats(`qilou-pocket-bench-${pIdx}`, '街角口袋公园长椅', 92.5, pz, 0.68, Math.PI / 2, 3.4, 2);
  }
  for (const cy of courtyards) {
    const hw = cy.w * 0.5;
    const hd = cy.d * 0.5;

    // 1. Granite base plinth + main 2-story warm Lingnan plaster volume + mid-floor cornice band
    urbanBatcher.addBox(cy.w + 0.35, 0.65, cy.d + 0.35, mats.curbMat, [cy.x, 0.42, cy.z], {
      castShadow: true,
    });
    urbanBatcher.addBox(cy.w, cy.h, cy.d, creamMat, [cy.x, cy.h * 0.5 + 0.2, cy.z], {
      castShadow: true,
    });
    urbanBatcher.addBox(cy.w + 0.45, 0.24, cy.d + 0.45, mats.woodMat, [cy.x, 3.45, cy.z]);

    // 2. Sculpted Qinglv overhanging tiled roof + stepped Lingnan gable parapet crest + ridge beam
    const roofY = cy.h + 0.36;
    urbanBatcher.addBox(cy.w + 1.2, 0.36, cy.d + 1.2, mats.qilouEaveMat, [cy.x, roofY, cy.z], {
      castShadow: true,
    });
    urbanBatcher.addBox(cy.w * 0.72, 0.95, cy.d * 0.86, mats.qilouEaveMat, [cy.x, roofY + 0.62, cy.z], {
      castShadow: true,
    });
    urbanBatcher.addBox(0.32, 0.32, cy.d * 0.9, mats.goldMat, [cy.x, roofY + 1.18, cy.z]);

    // 3. Articulated storefront doors, awnings & 2F timber-framed windows on BOTH East & West long facades!
    for (const side of [-1, 1]) {
      const fx = cy.x + side * (hw + 0.08);
      // Center ground-floor entrance door + timber lintel awning
      urbanBatcher.addBox(0.18, 2.35, 1.75, mats.darkMetalMat, [fx, 1.5, cy.z]);
      urbanBatcher.addBox(0.24, 2.0, 1.35, mats.woodMat, [fx, 1.46, cy.z]);
      urbanBatcher.addBox(1.05, 0.16, 3.2, mats.tealMat, [cy.x + side * (hw + 0.52), 2.86, cy.z], {
        castShadow: true,
      });

      // Ground-floor flanking shopfront windows + 3 upper-story framed windows along Z
      for (const dz of [-4.2, 4.2]) {
        urbanBatcher.addBox(0.16, 1.75, 2.2, mats.woodMat, [fx, 1.75, cy.z + dz]);
        urbanBatcher.addBox(0.22, 1.4, 1.85, warmWindowMat, [fx, 1.75, cy.z + dz]);
      }
      for (const dz of [-4.2, 0, 4.2]) {
        urbanBatcher.addBox(0.16, 1.55, 1.75, mats.woodMat, [fx, 4.78, cy.z + dz]);
        urbanBatcher.addBox(0.22, 1.24, 1.42, warmWindowMat, [fx, 4.78, cy.z + dz]);
      }
    }

    // 4. North & South gable-end windows so ZERO blank wall faces exist from any driving angle!
    for (const endSide of [-1, 1]) {
      const fz = cy.z + endSide * (hd + 0.08);
      for (const dx of [-2.2, 2.2]) {
        urbanBatcher.addBox(1.55, 1.45, 0.16, mats.woodMat, [cy.x + dx, 4.78, fz]);
        urbanBatcher.addBox(1.24, 1.14, 0.22, warmWindowMat, [cy.x + dx, 4.78, fz]);
      }
    }

    physics.addStaticBox([cy.x, cy.h * 0.5, cy.z], [hw, cy.h * 0.5, hd]);
    spatial.registerBox(cy.id, 'building', [cy.x, cy.h * 0.5, cy.z], [cy.w, cy.h, cy.d], {
      hasCollider: true,
      hardBlocker: true,
    });
  }

  // 3C. Low Shrub Flower Hedges along South Blvd & Minzu Blvd edges (strictly clear of bus shelters & palms!)
  const hedgeRuns: Array<[number, number, number, number]> = [
    [-16, 112, 1.2, 20],
    [-16, 178, 1.2, 22],
    [16, 112, 1.2, 20],
    [16, 178, 1.2, 22],
    [-28, 81, 14, 1.2],
    [40, 81, 20, 1.2],
    [118, 81, 14, 1.2],
    [206, 81, 24, 1.2],
  ];
  hedgeRuns.forEach(([hx, hz, hw, hd], idx) => {
    urbanBatcher.addBox(hw, 0.72, hd, hedgeGreenMat, [hx, 0.44, hz], { castShadow: true });
    urbanBatcher.addBox(hw + 0.24, 0.24, hd + 0.24, mats.curbMat, [hx, 0.14, hz]);
    physics.addStaticBox([hx, 0.45, hz], [hw * 0.5 + 0.1, 0.45, hd * 0.5 + 0.1]);
    spatial.registerBox(`corridor-hedge-${idx}`, 'planter', [hx, 0.45, hz], [hw + 0.2, 0.9, hd + 0.2], {
      hasCollider: true,
      hardBlocker: true,
    });
    corridorFlowers.push([hx, 0.82, hz]);
  });

  // 3D. 18 Batched Static Parked Cars (merged via buildBatchedCC0Group -> 1 DC total!)
  const carPool = [
    CC0_ASSETS.cars.sedanSports,
    CC0_ASSETS.cars.hatchbackSports,
    CC0_ASSETS.cars.suvLuxury,
    CC0_ASSETS.cars.taxi,
    CC0_ASSETS.cars.delivery,
  ];
  const parkedCarCoords: Array<[number, number, number, number]> = [
    [-19.5, 96, 0, 0],
    [-19.5, 104, 0, 1],
    [-19.5, 128, 0, 2],
    [-19.5, 136, 0, 3],
    [-19.5, 218, 0, 0],
    [-19.5, 226, 0, 4],
    [19.5, 96, Math.PI, 2],
    [19.5, 104, Math.PI, 0],
    [19.5, 128, Math.PI, 1],
    [19.5, 136, Math.PI, 3],
    [19.5, 218, Math.PI, 2],
    [19.5, 226, Math.PI, 1],
    [87.0, -64, 0, 1],
    [87.0, -56, 0, 0],
    [87.0, -18, 0, 3],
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
  // =========================================================================
  for (const side of [-1, 1]) {
    const gx = side * 11.2;
    // 山麓路口两侧各留出转弯余量，实体护栏和绿篱共用断面。
    for (const [start, end] of [[-313, -250], [-222, -167]]) {
      const length = end - start;
      const mid = (start + end) / 2;
      urbanBatcher.addBox(0.24, 0.42, length, mats.curbMat, [gx, 0.78, mid], { castShadow: true });
      for (let gz = start + 1; gz < end; gz += 8) {
        urbanBatcher.addBox(0.16, 0.95, 0.16, mats.darkMetalMat, [gx, 0.48, gz]);
      }
      physics.addStaticBox([gx, 0.65, mid], [0.25, 0.65, length / 2]);
      spatial.registerBox(`north-exp-rail-${side}-${start}`, 'planter', [gx, 0.65, mid], [0.5, 1.3, length], {
        hasCollider: true,
        hardBlocker: true,
      });
      urbanBatcher.addBox(9.5, 0.9, length, hedgeGreenMat, [side * 18.5, 0.42, mid]);
    }
    for (let tz = -308; tz <= -172; tz += 18) {
      if (Math.abs(tz + 236) > 14) corridorTrees.push([side * 22.5, 0, tz]);
      if (Math.abs(tz + 244) > 14) corridorTrees.push([side * 34, 0, tz + 8]);
    }
  }

  const milestones: Array<{ z: number; km: string; sub: string }> = [
    { z: -186, km: 'G75 · 1.5 KM', sub: '广旅八桂山水快线' },
    { z: -258, km: 'G75 · 1.0 KM', sub: '前方进入景区隧道' },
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
