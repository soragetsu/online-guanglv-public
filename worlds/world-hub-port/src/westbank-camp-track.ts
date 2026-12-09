import * as THREE from 'three';
import {
  GUANGLV_PALETTE,
  GeometryBatcher,
  type PhysicsWorld,
  type SpatialRegistry,
  type StyleUnifier,
} from '@guanglv/engine-core';
import type { CitySeatController } from './seat-system';

export interface WestbankBuildResult {
  windmillHubs: THREE.Object3D[];
  campfireGlow: THREE.Mesh;
  update: (dt: number, elapsed: number) => void;
  /** Safe decorative tree coordinates around west bank perimeter (zero overlap with tents/track). */
  perimeterTrees: Array<[number, number, number]>;
  /** Safe flower meadow coordinates for bougainvillea/wildflower beds. */
  meadowFlowers: Array<[number, number, number]>;
}

/**
 * District 5: 邕江西岸（x ∈ [-308, -245]）
 * - North (z ∈ [-130, 44]): 「广旅康养露营公园」(white geometric canopies, tents, picnic tables,
 *   campfire stone ring, flower meadow & 3 slowly turning scenic windmills, riverside selfie arch)
 * - South (z ∈ [86, 244]): 「开放越野/漂移试驾场」(gravel/dirt non-paved track loop, 6-strip
 *   speed-bump rumble test lane, 3 smooth undulating dirt hills with sloped Rapier colliders,
 *   instanced slalom cone course & wide drift skidpad with tire barriers)
 *
 * Strictly stays inside x ∈ [-308, -245] and avoids all roads (west-ring x=-320, north-ring z=-148,
 * minzu-blvd z=66, south-ring z=265) and west embankment (x=-238..241.25).
 */
export function buildWestbankCampAndTrack(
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
    yellowLineMat: THREE.Material;
    whiteLineMat: THREE.Material;
  }
): WestbankBuildResult {
  const canopyWhiteMat = mats.whiteLineMat;
  const tentCoralMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandCoral);
  const tentMintMat = mats.tealMat;
  const gravelMat = mats.plazaWarmMat;
  const dirtMoundMat = mats.woodMat;
  const coneOrangeMat = tentCoralMat;
  const tireMat = mats.darkMetalMat;
  const flowerPinkMat = tentCoralMat;

  const perimeterTrees: Array<[number, number, number]> = [];
  const meadowFlowers: Array<[number, number, number]> = [];
  const windmillHubs: THREE.Object3D[] = [];

  // =========================================================================
  // PART A: 广旅康养露营公园 (North West Bank: x ∈ [-305, -247], z ∈ [-128, 44])
  // =========================================================================

  // Winding gravel park spine & camping plaza pads (flush visual pads at y = 0.04, zero bump)
  urbanBatcher.addBox(5.2, 0.08, 152, gravelMat, [-276, 0.04, -42]);
  urbanBatcher.addBox(34, 0.08, 22, gravelMat, [-276, 0.05, 8]); // central camp gathering court
  urbanBatcher.addBox(18, 0.08, 4.4, gravelMat, [-296, 0.04, 8]); // entrance spur from west-ring
  urbanBatcher.addBox(16, 0.08, 4.4, gravelMat, [-258, 0.04, -30]); // riverside viewing path

  // Park Entrance Gate Sign (facing east-southeast toward Minzu Bridge & park visitors)
  addFramedSign(
    'sign-westbank-camp',
    -264,
    3.5,
    38,
    6.2,
    1.75,
    0.18,
    '广旅康养露营公园',
    '邕江西岸天幕草坪 · 星空篝火 · 亲子花海',
    '#0f766e',
    true,
    3.2,
    true
  );

  // 1. 4 Iconic White Geometric Glamping Canopies (天幕) + Tents + Picnic Tables
  const canopySpots: Array<{
    id: string;
    x: number;
    z: number;
    yaw: number;
    tentMat: THREE.Material;
    scale?: number;
  }> = [
    { id: 'camp-canopy-1', x: -260, z: 12, yaw: 0.2, tentMat: tentMintMat, scale: 1.15 },
    { id: 'camp-canopy-2', x: -292, z: -6, yaw: -0.25, tentMat: tentCoralMat, scale: 1.05 },
    { id: 'camp-canopy-3', x: -262, z: -48, yaw: 0.15, tentMat: tentCoralMat, scale: 1.0 },
    { id: 'camp-canopy-4', x: -290, z: -76, yaw: -0.18, tentMat: tentMintMat, scale: 1.1 },
  ];

  const roofPyramidGeo = new THREE.ConeGeometry(4.4, 1.35, 4);
  roofPyramidGeo.rotateY(Math.PI / 4);
  const tentPrismGeo = new THREE.ConeGeometry(2.15, 2.25, 4);
  tentPrismGeo.rotateY(Math.PI / 4);

  for (const c of canopySpots) {
    const s = c.scale ?? 1.0;
    const cos = Math.cos(c.yaw);
    const sin = Math.sin(c.yaw);
    // Exact Three.js Y-axis rotation: world = (cx + lx*cos + lz*sin, ly, cz - lx*sin + lz*cos)
    const cWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      c.x + lx * cos + lz * sin,
      ly,
      c.z - lx * sin + lz * cos,
    ];

    // Walkable wooden deck floor (top surface y = 0.16m)
    urbanBatcher.addBox(7.8 * s, 0.16, 6.8 * s, mats.woodMat, [c.x, 0.08, c.z], {
      rotationY: c.yaw,
    });

    // 4 slender steel canopy corner poles + individual pole colliders (walk right inside!)
    const pxOff = 3.25 * s;
    const pzOff = 2.75 * s;
    for (const lx of [-pxOff, pxOff]) {
      for (const lz of [-pzOff, pzOff]) {
        const [wx, , wz] = cWorld(lx, 0, lz);
        urbanBatcher.addCylinder(0.07, 0.08, 3.25, 6, mats.darkMetalMat, [wx, 1.72, wz]);
        physics.addStaticCylinder([wx, 1.7, wz], 1.7, 0.16);
        spatial.registerBox(`${c.id}-pole-${lx.toFixed(1)}-${lz.toFixed(1)}`, 'pavilion', [wx, 1.7, wz], [0.32, 3.4, 0.32], {
          hasCollider: true,
          hardBlocker: true,
        });
      }
    }
    // White pitched glamping sail roof
    urbanBatcher.add(
      roofPyramidGeo,
      canopyWhiteMat,
      { position: [c.x, 3.92, c.z], rotation: [0, c.yaw, 0], scale: [s * 1.06, 1, s * 0.94] },
      { cast: true, receive: true }
    );

    // Ergonomic camping picnic table (top y = 0.98m = 0.82m above deck) + table-only collider
    urbanBatcher.addBox(2.6, 0.12, 1.12, mats.woodMat, [c.x, 0.92, c.z], {
      rotationY: c.yaw,
      castShadow: true,
    });
    for (const lx of [-1.0, 1.0]) {
      urbanBatcher.addBox(0.14, 0.72, 0.88, mats.darkMetalMat, cWorld(lx, 0.52, 0), {
        rotationY: c.yaw,
      });
    }
    physics.addStaticBox([c.x, 0.56, c.z], [1.3, 0.42, 0.56], c.yaw);
    spatial.registerBox(`${c.id}-table`, 'bench', [c.x, 0.56, c.z], [2.6, 0.84, 1.14], {
      hasCollider: true,
      hardBlocker: true,
    });

    // 2 generous ergonomic picnic benches (seat top y = 0.68m = 0.52m above deck, depth 0.60m) — ALL SITTABLE!
    for (const side of [-1, 1]) {
      const bz = side * 1.42;
      const [bx, , bzz] = cWorld(0, 0, bz);
      urbanBatcher.addBox(2.6, 0.12, 0.6, mats.woodMat, [bx, 0.62, bzz], {
        rotationY: c.yaw,
        castShadow: true,
      });
      for (const lx of [-0.95, 0.95]) {
        urbanBatcher.addBox(0.12, 0.42, 0.46, mats.darkMetalMat, cWorld(lx, 0.36, bz), {
          rotationY: c.yaw,
        });
      }
      const facingYaw = side === 1 ? c.yaw : c.yaw + Math.PI;
      seats.registerBenchSeats(`${c.id}-bench-${side}`, '西岸露营天幕野餐座', bx, bzz, 0.68, facingYaw, 2.6, 2, false);
    }

    // Adjacent glamping A-frame / bell tent offset cleanly outside canopy
    const [tx, , tz] = cWorld(6.1 * s, 0, 0);
    if (tx > -304 && tx < -247) {
      urbanBatcher.add(
        tentPrismGeo,
        c.tentMat,
        { position: [tx, 1.18, tz], rotation: [0, c.yaw + 0.3, 0], scale: [s, 1, s] },
        { cast: true, receive: true }
      );
      urbanBatcher.addBox(1.1, 1.4, 0.12, canopyWhiteMat, [tx + Math.sin(c.yaw + 0.3) * 1.45, 0.72, tz + Math.cos(c.yaw + 0.3) * 1.45], {
        rotationY: c.yaw + 0.3,
      });
      physics.addStaticCylinder([tx, 1.0, tz], 1.0, 1.65 * s);
      spatial.registerBox(`${c.id}-tent`, 'pavilion', [tx, 1.1, tz], [3.4 * s, 2.2, 3.4 * s], {
        hasCollider: true,
        hardBlocker: true,
      });
    }
  }
  roofPyramidGeo.dispose();
  tentPrismGeo.dispose();

  // 2. Central Campfire Stone Ring + Timber Log Benches at (-276, 8)
  const fireX = -276;
  const fireZ = 8;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    urbanBatcher.addBox(0.55, 0.38, 0.45, mats.curbMat, [
      fireX + Math.cos(a) * 1.35,
      0.22,
      fireZ + Math.sin(a) * 1.35,
    ], { rotationY: -a });
  }
  // Crossed firewood logs
  urbanBatcher.addCylinder(0.12, 0.14, 1.5, 6, mats.woodMat, [fireX, 0.24, fireZ], {
    rotation: [0, 0.4, Math.PI / 2],
  });
  urbanBatcher.addCylinder(0.12, 0.14, 1.5, 6, mats.woodMat, [fireX, 0.26, fireZ], {
    rotation: [0, -0.8, Math.PI / 2],
  });
  physics.addStaticCylinder([fireX, 0.6, fireZ], 0.6, 1.55);
  spatial.registerBox('westbank-campfire', 'planter', [fireX, 0.6, fireZ], [3.2, 1.2, 3.2], {
    hasCollider: true,
    hardBlocker: true,
  });

  // Glowing stylized flame core (animated gently in update)
  const flameGeo = new THREE.ConeGeometry(0.42, 1.15, 7);
  const campfireGlow = new THREE.Mesh(
    flameGeo,
    new THREE.MeshBasicMaterial({ color: 0xff8c24 })
  );
  campfireGlow.position.set(fireX, 0.78, fireZ);
  scene.add(campfireGlow);

  // 4 surrounding ergonomic wooden log benches around the campfire (seat top y = 0.56m) — ALL SITTABLE!
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const lx = fireX + Math.cos(a) * 4.5;
    const lz = fireZ + Math.sin(a) * 4.5;
    urbanBatcher.addCylinder(0.28, 0.3, 2.6, 8, mats.woodMat, [lx, 0.3, lz], {
      rotation: [Math.PI / 2, 0, -a],
    });
    // Facing inward toward campfire (fireX - lx, fireZ - lz)
    const facingYaw = Math.atan2(-(fireX - lx), -(fireZ - lz));
    seats.registerBenchSeats(`westbank-campfire-log-${i}`, '西岸露营篝火原木座', lx, lz, 0.58, facingYaw, 2.6, 2, false);
  }

  // 3. Flower Meadow Strip + 3 Scenic Rotating Windmills (x ∈ [-302, -252], z ∈ [-118, -86])
  for (let fx = -298; fx <= -252; fx += 9) {
    for (let fz = -118; fz <= -92; fz += 11) {
      meadowFlowers.push([fx + ((fz & 1) ? 2 : -1), 0.06, fz]);
    }
  }
  // Low decorative timber border & flower strips
  urbanBatcher.addBox(46, 0.14, 1.4, flowerPinkMat, [-276, 0.08, -104]);
  urbanBatcher.addBox(42, 0.14, 1.4, mats.goldMat, [-276, 0.08, -110]);

  const windmillCoords: Array<[number, number, number]> = [
    [-292, -104, 9.6],
    [-274, -114, 11.2],
    [-256, -100, 8.8],
  ];
  const bladeGeo = new THREE.BoxGeometry(0.45, 3.4, 0.08);
  const sailFrameMat = styleUnifier.getToonMaterial(0xffffff);
  const hubGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.45, 8);
  hubGeo.rotateX(Math.PI / 2);

  windmillCoords.forEach(([wx, wz, h], idx) => {
    // Tapered tower body (batched!)
    urbanBatcher.addCylinder(0.45, 1.05, h, 8, canopyWhiteMat, [wx, h * 0.5, wz], {
      castShadow: true,
    });
    const capGeo = new THREE.ConeGeometry(0.75, 1.1, 8);
    urbanBatcher.add(capGeo, mats.tealMat, { position: [wx, h + 0.5, wz] }, { cast: true });
    capGeo.dispose();

    physics.addStaticCylinder([wx, h * 0.5, wz], h * 0.5, 1.08);
    spatial.registerBox(`westbank-windmill-${idx}`, 'building', [wx, h * 0.5, wz], [2.2, h, 2.2], {
      hasCollider: true,
      hardBlocker: true,
    });

    // Rotating 4-blade hub (1 single merged mesh per windmill -> 3 DC total!)
    const hub = new THREE.Group();
    hub.position.set(wx, h - 0.55, wz + 0.65);
    const bBatch = new GeometryBatcher();
    bBatch.add(hubGeo, sailFrameMat, {});
    for (let b = 0; b < 4; b++) {
      const ang = (b * Math.PI) / 2;
      bBatch.add(
        bladeGeo,
        sailFrameMat,
        {
          position: [Math.cos(ang) * 1.85, Math.sin(ang) * 1.85, 0.14],
          rotation: [0, 0, ang - Math.PI / 2],
        },
        { cast: true }
      );
    }
    hub.add(bBatch.flush(`windmill-blades-${idx}`));
    scene.add(hub);
    windmillHubs.push(hub);
  });
  bladeGeo.dispose();
  hubGeo.dispose();

  // 4. Riverside Scenic Photo Arch overlooking Yongjiang River at (-249, -18)
  const archX = -249;
  const archZ = -18;
  for (const dz of [-2.4, 2.4]) {
    urbanBatcher.addBox(0.45, 4.2, 0.45, mats.tealMat, [archX, 2.1, archZ + dz], { castShadow: true });
    physics.addStaticBox([archX, 2.1, archZ + dz], [0.3, 2.1, 0.3]);
    spatial.registerBox(`westbank-arch-leg-${dz}`, 'pavilion', [archX, 2.1, archZ + dz], [0.6, 4.2, 0.6], {
      hasCollider: true,
      hardBlocker: true,
    });
  }
  urbanBatcher.addBox(0.55, 0.55, 5.6, mats.goldMat, [archX, 4.25, archZ], { castShadow: true });

  // =========================================================================
  // PART B: 开放越野/漂移试驾场 (South West Bank: x ∈ [-306, -246], z ∈ [86, 246])
  // =========================================================================

  // 1. Non-paved gravel / dirt loop surface (y = 0.03 visual — clearly distinguishes off-road zone!)
  urbanBatcher.addBox(56, 0.06, 152, gravelMat, [-276, 0.03, 166]);
  // Inner crisp asphalt-style drift skidpad circle in south end (-276, 214)
  urbanBatcher.addCylinder(20, 20, 0.09, 28, mats.darkMetalMat, [-276, 0.045, 214], {
    castShadow: false,
  });
  urbanBatcher.addCylinder(20.6, 20.6, 0.07, 28, mats.whiteLineMat, [-276, 0.036, 214], {
    castShadow: false,
  });
  // Center drift donut marker
  urbanBatcher.addCylinder(3.2, 3.5, 0.25, 16, mats.goldMat, [-276, 0.14, 214]);
  urbanBatcher.addCylinder(2.6, 2.6, 0.32, 16, mats.tealMat, [-276, 0.16, 214]);
  physics.addStaticCylinder([-276, 0.35, 214], 0.35, 3.4);
  spatial.registerBox('track-drift-island', 'planter', [-276, 0.35, 214], [6.8, 0.7, 6.8], {
    hasCollider: true,
    hardBlocker: true,
  });

  // Entrance Gantry Archway at z = 92 (spanning 14m wide entrance from Minzu Blvd side!)
  const gateX = -276;
  const gateZ = 92;
  for (const gx of [-7.8, 7.8]) {
    urbanBatcher.addBox(0.85, 5.8, 0.85, mats.tealMat, [gateX + gx, 2.9, gateZ], { castShadow: true });
    physics.addStaticBox([gateX + gx, 2.9, gateZ], [0.5, 2.9, 0.5]);
    spatial.registerBox(`track-gate-post-${gx}`, 'building', [gateX + gx, 2.9, gateZ], [1.0, 5.8, 1.0], {
      hasCollider: true,
      hardBlocker: true,
    });
  }
  urbanBatcher.addBox(16.8, 1.15, 0.75, mats.darkMetalMat, [gateX, 5.85, gateZ], { castShadow: true });
  addFramedSign(
    'sign-track-entrance',
    gateX,
    5.85,
    gateZ - 0.45,
    10.5,
    1.15,
    Math.PI,
    '广旅综合越野 · 漂移试驾场',
    '减速带 · 连续土坡 · S弯绕桩 · 开放漂移区',
    '#0f766e',
    false
  );

  // 2. Speed-Bump Test Strip (West Lane x = -294, z ∈ [106, 146] — 6 yellow/black rumble strips!)
  for (let i = 0; i < 6; i++) {
    const bz = 108 + i * 7.2;
    const isEven = i % 2 === 0;
    urbanBatcher.addBox(9.2, 0.16, 0.9, isEven ? mats.yellowLineMat : mats.darkMetalMat, [
      -294,
      0.1,
      bz,
    ], { castShadow: true });
    // Gentle drivable physical bump (height 0.11m, sloped edges -> suspension kick without snagging!)
    physics.addStaticBox([-294, 0.04, bz - 0.35], [4.6, 0.05, 0.35], 0, 0.14);
    physics.addStaticBox([-294, 0.04, bz + 0.35], [4.6, 0.05, 0.35], 0, -0.14);
  }
  // Lane boundary marker stripes
  for (const lx of [-299, -289]) {
    urbanBatcher.addBox(0.24, 0.08, 48, mats.whiteLineMat, [lx, 0.07, 126]);
  }

  // 3. Three Continuous Undulating Dirt Hills / Mogul Ramps (East Lane x = -258, z ∈ [106, 174])
  //    Smooth 10-degree ramps (length 7.5m each side, peak 1.15m) so every car climbs cleanly!
  const hillCentersZ = [116, 140, 164];
  const rampLen = 7.4;
  const rampPitch = 0.165; // ~9.5 deg smooth off-road hill
  for (let i = 0; i < hillCentersZ.length; i++) {
    const hz = hillCentersZ[i];
    // Visual + physical upward ramp (-Z slope)
    const rampGeo = new THREE.BoxGeometry(10.5, 0.32, rampLen);
    urbanBatcher.add(
      rampGeo,
      dirtMoundMat,
      { position: [-258, 0.56, hz - 4.1], rotation: [rampPitch, 0, 0] },
      { cast: true, receive: true }
    );
    physics.addStaticBox([-258, 0.54, hz - 4.1], [5.25, 0.16, rampLen * 0.5], 0, rampPitch);

    // Flat crest deck
    urbanBatcher.addBox(10.5, 0.32, 2.2, dirtMoundMat, [-258, 1.14, hz], { castShadow: true });
    physics.addStaticBox([-258, 1.12, hz], [5.25, 0.16, 1.1]);

    // Visual + physical downward ramp (+Z slope)
    urbanBatcher.add(
      rampGeo,
      dirtMoundMat,
      { position: [-258, 0.56, hz + 4.1], rotation: [-rampPitch, 0, 0] },
      { cast: true, receive: true }
    );
    physics.addStaticBox([-258, 0.54, hz + 4.1], [5.25, 0.16, rampLen * 0.5], 0, -rampPitch);

    // Solid side earth skirts under crest so hill looks grounded (not hollow floating plank)
    urbanBatcher.addBox(10.3, 1.05, 8.2, dirtMoundMat, [-258, 0.52, hz]);
    rampGeo.dispose();
  }

  // 4. Instanced Red/White Slalom Cones (Center S-curve lane x = -276, z ∈ [106, 184] — 1 Draw Call!)
  const conePositions: Array<[number, number]> = [
    [-276, 108],
    [-276, 118],
    [-276, 128],
    [-276, 138],
    [-276, 148],
    [-276, 158],
    [-276, 168],
    [-276, 178],
    // Drift corner guide cones
    [-296, 198],
    [-256, 198],
    [-296, 230],
    [-256, 230],
  ];
  const coneGeo = new THREE.ConeGeometry(0.32, 0.85, 8);
  const coneInst = new THREE.InstancedMesh(coneGeo, coneOrangeMat, conePositions.length);
  coneInst.castShadow = true;
  const cDummy = new THREE.Object3D();
  conePositions.forEach(([cx, cz], idx) => {
    cDummy.position.set(cx, 0.45, cz);
    cDummy.updateMatrix();
    coneInst.setMatrixAt(idx, cDummy.matrix);
    // White reflective base collars batched into urbanBatcher
    urbanBatcher.addBox(0.7, 0.08, 0.7, mats.whiteLineMat, [cx, 0.06, cz]);
  });
  coneInst.instanceMatrix.needsUpdate = true;
  scene.add(coneInst);

  // 5. Tire Safety Barriers framing the South Drift Skidpad + Spectator Tent Canopy
  const barrierSegments: Array<{ x: number; z: number; len: number; yaw: number }> = [
    { x: -276, z: 242, len: 38, yaw: 0 },
    { x: -304, z: 214, len: 34, yaw: Math.PI / 2 },
    { x: -248, z: 214, len: 34, yaw: Math.PI / 2 },
  ];
  barrierSegments.forEach((seg, idx) => {
    const isZ = Math.abs(seg.yaw) > 0.5;
    const count = Math.floor(seg.len / 2.4);
    for (let k = 0; k < count; k++) {
      const off = -seg.len * 0.5 + 1.2 + k * 2.4;
      const tx = isZ ? seg.x : seg.x + off;
      const tz = isZ ? seg.z + off : seg.z;
      const mat = k % 2 === 0 ? tireMat : canopyWhiteMat;
      urbanBatcher.addCylinder(0.42, 0.44, 0.82, 8, mat, [tx, 0.44, tz], { castShadow: true });
    }
    physics.addStaticBox([seg.x, 0.55, seg.z], [seg.len * 0.5, 0.55, 0.55], seg.yaw);
    spatial.registerBox(
      `track-tire-barrier-${idx}`,
      'planter',
      [seg.x, 0.55, seg.z],
      [isZ ? 1.1 : seg.len, 1.1, isZ ? seg.len : 1.1],
      { hasCollider: true, hardBlocker: true }
    );
  });

  // Perimeter tree screen cleanly outside camping decks & track lanes
  for (let z = -124; z <= 36; z += 24) {
    perimeterTrees.push([-306, 0, z]);
    if (Math.abs(z - 12) > 16 && Math.abs(z + 48) > 16) {
      perimeterTrees.push([-247, 0, z + 6]);
    }
  }
  for (let z = 100; z <= 236; z += 28) {
    perimeterTrees.push([-307, 0, z]);
  }

  const update = (dt: number, elapsed: number) => {
    for (let i = 0; i < windmillHubs.length; i++) {
      windmillHubs[i].rotation.z -= dt * (0.75 + i * 0.14);
    }
    const pulse = 1 + Math.sin(elapsed * 8.5) * 0.12;
    campfireGlow.scale.set(1 + Math.sin(elapsed * 6.2) * 0.08, pulse, 1 + Math.cos(elapsed * 7.1) * 0.08);
  };

  return {
    windmillHubs,
    campfireGlow,
    update,
    perimeterTrees,
    meadowFlowers,
  };
}
