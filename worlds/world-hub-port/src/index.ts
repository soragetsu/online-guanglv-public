import * as THREE from 'three';
import type {
  IWorldModule,
  WorldPortalConfig,
  WorldSpawnPoint,
  WorldVehicleSpawnConfig,
} from '@guanglv/shared-protocol';
import {
  CC0_ASSETS,
  GUANGLV_PALETTE,
  createGuanglvHQComplex,
  createHighwayGantry,
  createInstancedTrees,
  createKarstMountainRing,
  type WorldRuntimeContext,
} from '@guanglv/engine-core';

import { HUB_PORT_META } from './meta';
export { HUB_PORT_META };

function createStreetShopSignTexture(
  title: string,
  subtitle: string,
  bgColor: string,
  accentColor = '#fef08a'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 512, 160);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 496, 144);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 56px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 68);
    ctx.fillStyle = accentColor;
    ctx.font = '700 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(subtitle, 256, 122);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

class HubPortWorld implements IWorldModule<WorldRuntimeContext> {
  public readonly meta = HUB_PORT_META;

  private portals: WorldPortalConfig[] = [];
  private videoElement: HTMLVideoElement | null = null;
  private fountainRing: THREE.Object3D | null = null;
  private elapsed = 0;

  public async preload(): Promise<void> {
    // Models are cached globally in AssetKit during mount
  }

  public async mount(ctx: WorldRuntimeContext): Promise<void> {
    const { scene, physics, styleUnifier, assetKit } = ctx;
    this.portals = [];
    this.elapsed = 0;

    // Bright subtropical Nanning green-city sky & distant karst haze for 1km scale
    styleUnifier.applyAtmosphere(scene, {
      skyColor: GUANGLV_PALETTE.skyHorizon,
      fogColor: GUANGLV_PALETTE.fogDay,
      fogNear: 230,
      fogFar: 880,
      sunPosition: [140, 210, 120],
      sunIntensity: 1.62,
      hemiIntensity: 1.12,
      shadowBounds: 260,
    });

    // Preload curated CC0 models in parallel (fast cached HTTP/memory fetch)
    await assetKit.preloadMany([
      CC0_ASSETS.buildings.a,
      CC0_ASSETS.buildings.b,
      CC0_ASSETS.buildings.c,
      CC0_ASSETS.buildings.d,
      CC0_ASSETS.buildings.e,
      CC0_ASSETS.buildings.f,
      CC0_ASSETS.buildings.g,
      CC0_ASSETS.buildings.h,
      CC0_ASSETS.buildings.skyscraperA,
      CC0_ASSETS.buildings.skyscraperB,
      CC0_ASSETS.buildings.skyscraperC,
      CC0_ASSETS.buildings.skyscraperD,
      CC0_ASSETS.props.lightCurved,
      CC0_ASSETS.props.lightCurvedDouble,
      CC0_ASSETS.props.parasolA,
      CC0_ASSETS.props.parasolB,
      CC0_ASSETS.props.planter,
      CC0_ASSETS.props.bushLarge,
      CC0_ASSETS.props.flowerYellow,
      CC0_ASSETS.props.flowerRed,
      CC0_ASSETS.characters.femaleA,
    ]);

    const meadowMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.meadowSunlit);
    const asphaltMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.asphaltDark);
    const sidewalkMat = styleUnifier.getToonMaterial(0xe2e8f0);
    const plazaMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
    const plazaWarmMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.plazaSand);
    const whiteLineMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.laneWhite);
    const yellowLineMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.laneYellow);
    const waterMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.waterCyan, {
      emissive: 0x0284c7,
      emissiveIntensity: 0.16,
    });
    const tealMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);
    const coralMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandCoral);

    // =========================================================================
    // 1. 1000m x 1000m World Terrain Base + Perimeter Containment
    // =========================================================================
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1080, 1080), meadowMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    physics.addStaticBox([0, -1, 0], [540, 1, 540]);

    // Soft outer boundaries at +-490m
    physics.addStaticBox([0, 5, -490], [500, 5, 3]);
    physics.addStaticBox([0, 5, 490], [500, 5, 3]);
    physics.addStaticBox([-490, 5, 0], [3, 5, 500]);
    physics.addStaticBox([490, 5, 0], [3, 5, 500]);

    // =========================================================================
    // 2. Urban Asphalt Road Grid + Outer 1km Scenic Ring Boulevard
    // =========================================================================
    const addRoad = (
      x: number,
      z: number,
      w: number,
      len: number,
      orientation: 'ns' | 'ew',
      doubleYellow = true
    ) => {
      const bw = orientation === 'ns' ? w : len;
      const bd = orientation === 'ns' ? len : w;
      const road = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.08, bd), asphaltMat);
      road.position.set(x, 0.04, z);
      road.receiveShadow = true;
      scene.add(road);

      if (doubleYellow) {
        const lineW = orientation === 'ns' ? 0.22 : len - 14;
        const lineD = orientation === 'ns' ? len - 14 : 0.22;
        for (const offset of [-0.32, 0.32]) {
          const line = new THREE.Mesh(new THREE.BoxGeometry(lineW, 0.09, lineD), yellowLineMat);
          line.position.set(
            orientation === 'ns' ? x + offset : x,
            0.05,
            orientation === 'ns' ? z : z + offset
          );
          scene.add(line);
        }
      }
    };

    const addCrosswalk = (x: number, z: number, width: number, horizontal: boolean) => {
      const stripes = 6;
      const step = width / stripes;
      for (let i = 0; i < stripes; i++) {
        const offset = -width / 2 + step * (i + 0.5);
        const stripe = new THREE.Mesh(
          new THREE.BoxGeometry(horizontal ? 3.2 : step * 0.55, 0.1, horizontal ? step * 0.55 : 3.2),
          whiteLineMat
        );
        stripe.position.set(horizontal ? x : x + offset, 0.055, horizontal ? z + offset : z);
        scene.add(stripe);
      }
    };

    // Main East-West Boulevards
    addRoad(0, 66, 20, 658, 'ew', true); // 民族广旅大道 (Main front boulevard)
    addRoad(0, -148, 18, 658, 'ew', true); // 环城北路
    addRoad(0, 265, 18, 658, 'ew', true); // 环城南路
    addRoad(200, 165, 14, 240, 'ew', false); // 骑楼商业横街

    // Main North-South Avenues
    addRoad(0, 165, 20, 200, 'ns', true); // 中轴迎宾南大道
    addRoad(0, -246, 18, 204, 'ns', true); // 北向高速连接线 -> 龙门架
    addRoad(-76, -41, 14, 218, 'ns', false); // 总部西侧通道
    addRoad(76, -41, 14, 218, 'ns', false); // 总部东侧通道
    addRoad(156, 58, 16, 418, 'ns', true); // 东区骑楼商业主轴
    addRoad(-320, 58, 18, 430, 'ns', true); // 西环滨江快速路
    addRoad(320, 58, 18, 430, 'ns', true); // 东环活力快速路

    // Crisp zebra crosswalks at key intersections
    addCrosswalk(0, 54, 18, false);
    addCrosswalk(0, 78, 18, false);
    addCrosswalk(76, 54, 12, false);
    addCrosswalk(-76, 54, 12, false);
    addCrosswalk(156, 54, 14, false);
    addCrosswalk(156, 78, 14, false);
    addCrosswalk(144, 66, 18, true);
    addCrosswalk(168, 66, 18, true);

    // =========================================================================
    // 3. District 1: Real-Footage Iconic 广西旅发集团总部大楼 + Grand Plaza
    // =========================================================================
    const hqPlazaPad = new THREE.Mesh(new THREE.BoxGeometry(136, 0.16, 196), plazaMat);
    hqPlazaPad.position.set(0, 0.08, -41);
    hqPlazaPad.receiveShadow = true;
    scene.add(hqPlazaPad);

    const hqResult = createGuanglvHQComplex(styleUnifier, physics, [0, 0, -44]);
    scene.add(hqResult.group);
    this.videoElement = hqResult.videoElement;

    // Grand Central Circular Fountain & Guanglv Check-in Plaza right in front of player spawn!
    const fountainBase = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.2, 0.65, 28), plazaWarmMat);
    fountainBase.position.set(0, 0.4, 20);
    fountainBase.receiveShadow = true;
    scene.add(fountainBase);

    const fountainWater = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 0.14, 24), waterMat);
    fountainWater.position.set(0, 0.72, 20);
    scene.add(fountainWater);

    const fountainSpire = new THREE.Mesh(new THREE.ConeGeometry(1.1, 3.6, 8), tealMat);
    fountainSpire.position.set(0, 2.4, 20);
    fountainSpire.castShadow = true;
    scene.add(fountainSpire);

    const fountainRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.8, 0.16, 8, 24),
      styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold)
    );
    fountainRing.position.set(0, 3.3, 20);
    fountainRing.rotation.x = Math.PI * 0.35;
    scene.add(fountainRing);
    this.fountainRing = fountainRing;
    physics.addStaticCylinder([0, 1.5, 20], 1.5, 7.6);

    // E-Scooter Sharing Station Pad + Green Sign (12m left of player spawn — immediately visible!)
    const scooterPad = new THREE.Mesh(
      new THREE.BoxGeometry(11, 0.18, 16),
      styleUnifier.getToonMaterial(0xdcfce7)
    );
    scooterPad.position.set(-16, 0.12, 40);
    scooterPad.receiveShadow = true;
    scene.add(scooterPad);

    const scooterSignTex = createStreetShopSignTexture(
      '南宁共享小电驴',
      '走近按 [F] 立即骑行 · 绿城漫游',
      '#15803d',
      '#fef08a'
    );
    const scooterSignBoard = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 1.8, 0.25),
      [
        tealMat,
        tealMat,
        tealMat,
        tealMat,
        new THREE.MeshBasicMaterial({ map: scooterSignTex }),
        new THREE.MeshBasicMaterial({ map: scooterSignTex }),
      ]
    );
    scooterSignBoard.position.set(-16, 3.5, 31.5);
    scene.add(scooterSignBoard);
    for (const px of [-18.2, -13.8]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.14, 3.4, 6),
        styleUnifier.getToonMaterial(0x334155)
      );
      pole.position.set(px, 1.7, 31.5);
      scene.add(pole);
    }

    // Showroom Vehicle Test-Drive Deck (14m right of player spawn — immediately visible!)
    const showroomPad = new THREE.Mesh(new THREE.BoxGeometry(20, 0.18, 20), plazaWarmMat);
    showroomPad.position.set(20, 0.12, 38);
    showroomPad.receiveShadow = true;
    scene.add(showroomPad);

    const carSignTex = createStreetShopSignTexture(
      '广旅名车试驾广场',
      '跑车 · 越野SUV · 接驳车 自由换乘',
      '#0f766e',
      '#fde047'
    );
    const carSignBoard = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 1.8, 0.25),
      [
        tealMat,
        tealMat,
        tealMat,
        tealMat,
        new THREE.MeshBasicMaterial({ map: carSignTex }),
        new THREE.MeshBasicMaterial({ map: carSignTex }),
      ]
    );
    carSignBoard.position.set(20, 3.5, 28);
    scene.add(carSignBoard);
    for (const px of [17.4, 22.6]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.14, 3.4, 6),
        styleUnifier.getToonMaterial(0x334155)
      );
      pole.position.set(px, 1.7, 28);
      scene.add(pole);
    }

    // =========================================================================
    // 4. District 2: East 《网上南宁》 Commercial & Qilou Night-Market District
    // =========================================================================
    const eastBlocks: Array<{ x: number; z: number; w: number; d: number }> = [
      { x: 116, z: -41, w: 58, d: 192 },
      { x: 238, z: -41, w: 142, d: 192 },
      { x: 116, z: 116, w: 58, d: 76 },
      { x: 238, z: 116, w: 142, d: 76 },
      { x: 116, z: 214, w: 58, d: 78 },
      { x: 238, z: 214, w: 142, d: 78 },
    ];
    for (const b of eastBlocks) {
      const pad = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.22, b.d), sidewalkMat);
      pad.position.set(b.x, 0.11, b.z);
      pad.receiveShadow = true;
      scene.add(pad);
    }

    // Place 24 real CC0 Kenney Commercial Buildings along East Street Blocks!
    const commercialPool = [
      CC0_ASSETS.buildings.a,
      CC0_ASSETS.buildings.b,
      CC0_ASSETS.buildings.c,
      CC0_ASSETS.buildings.d,
      CC0_ASSETS.buildings.e,
      CC0_ASSETS.buildings.f,
      CC0_ASSETS.buildings.g,
      CC0_ASSETS.buildings.h,
    ];

    const buildingPlacements: Array<{
      url: string;
      x: number;
      z: number;
      yaw: number;
      height: number;
    }> = [
      // West side of East Commercial Avenue (facing East toward the street)
      { url: commercialPool[0], x: 116, z: -110, yaw: Math.PI / 2, height: 18 },
      { url: commercialPool[1], x: 116, z: -76, yaw: Math.PI / 2, height: 22 },
      { url: commercialPool[2], x: 116, z: -42, yaw: Math.PI / 2, height: 17 },
      { url: commercialPool[3], x: 116, z: -8, yaw: Math.PI / 2, height: 24 },
      { url: commercialPool[4], x: 116, z: 26, yaw: Math.PI / 2, height: 19 },
      { url: commercialPool[5], x: 116, z: 102, yaw: Math.PI / 2, height: 20 },
      { url: commercialPool[6], x: 116, z: 134, yaw: Math.PI / 2, height: 16 },
      { url: commercialPool[7], x: 116, z: 200, yaw: Math.PI / 2, height: 21 },
      { url: commercialPool[0], x: 116, z: 232, yaw: Math.PI / 2, height: 18 },

      // East side of East Commercial Avenue (facing West toward the street)
      { url: commercialPool[3], x: 192, z: -110, yaw: -Math.PI / 2, height: 22 },
      { url: commercialPool[4], x: 192, z: -74, yaw: -Math.PI / 2, height: 18 },
      { url: commercialPool[5], x: 192, z: -38, yaw: -Math.PI / 2, height: 26 },
      { url: commercialPool[6], x: 192, z: -2, yaw: -Math.PI / 2, height: 20 },
      { url: commercialPool[7], x: 192, z: 32, yaw: -Math.PI / 2, height: 18 },
      { url: commercialPool[1], x: 192, z: 104, yaw: -Math.PI / 2, height: 21 },
      { url: commercialPool[2], x: 192, z: 136, yaw: -Math.PI / 2, height: 17 },
      { url: commercialPool[4], x: 192, z: 202, yaw: -Math.PI / 2, height: 23 },
      { url: commercialPool[0], x: 192, z: 234, yaw: -Math.PI / 2, height: 19 },

      // Outer East Skyline Towers
      { url: CC0_ASSETS.buildings.skyscraperA, x: 264, z: -92, yaw: -Math.PI / 2, height: 42 },
      { url: CC0_ASSETS.buildings.skyscraperB, x: 264, z: -30, yaw: -Math.PI / 2, height: 36 },
      { url: CC0_ASSETS.buildings.skyscraperC, x: 264, z: 24, yaw: -Math.PI / 2, height: 46 },
      { url: CC0_ASSETS.buildings.skyscraperD, x: 264, z: 116, yaw: -Math.PI / 2, height: 38 },
      { url: CC0_ASSETS.buildings.skyscraperA, x: 264, z: 214, yaw: -Math.PI / 2, height: 40 },

      // District 3: South Grand Boulevard Modern Skyline Blocks (x = -56 and +56)
      { url: CC0_ASSETS.buildings.skyscraperB, x: 46, z: 118, yaw: -Math.PI / 2, height: 38 },
      { url: CC0_ASSETS.buildings.skyscraperC, x: 46, z: 176, yaw: -Math.PI / 2, height: 44 },
      { url: CC0_ASSETS.buildings.skyscraperD, x: 46, z: 226, yaw: -Math.PI / 2, height: 35 },
      { url: CC0_ASSETS.buildings.skyscraperA, x: -46, z: 118, yaw: Math.PI / 2, height: 40 },
      { url: CC0_ASSETS.buildings.skyscraperD, x: -46, z: 176, yaw: Math.PI / 2, height: 34 },
      { url: CC0_ASSETS.buildings.skyscraperB, x: -46, z: 226, yaw: Math.PI / 2, height: 42 },
    ];

    // South skyline sidewalk pads
    for (const sx of [-48, 48]) {
      const sPad = new THREE.Mesh(new THREE.BoxGeometry(58, 0.22, 166), sidewalkMat);
      sPad.position.set(sx, 0.11, 168);
      sPad.receiveShadow = true;
      scene.add(sPad);
    }

    await Promise.all(
      buildingPlacements.map(async (bp) => {
        const inst = await assetKit.instantiate(bp.url, styleUnifier, {
          targetHeightMeters: bp.height,
          unifyToon: true,
          paletteBlend: 0,
        });
        if (!inst) return;
        inst.root.position.set(bp.x, 0.22, bp.z);
        inst.root.rotation.y = bp.yaw;
        scene.add(inst.root);
        // Bounding box collider
        const hx = Math.max(4, inst.size.x * 0.46);
        const hz = Math.max(4, inst.size.z * 0.46);
        physics.addStaticBox([bp.x, bp.height * 0.5, bp.z], [hx, bp.height * 0.5, hz], bp.yaw);
      })
    );

    // Authentic Guangxi / Nanning Street Shop Signboards along East Commercial Street!
    const shopSigns: Array<{ title: string; sub: string; bg: string; x: number; z: number; yaw: number }> = [
      { title: '南宁老友粉', sub: '酸笋豆豉 · 八桂必吃', bg: '#b91c1c', x: 138, z: -22, yaw: Math.PI / 2 },
      { title: '广西酸嘢铺', sub: '青芒芭乐 · 现拌酸甜', bg: '#15803d', x: 138, z: 18, yaw: Math.PI / 2 },
      { title: '广旅文创馆', sub: '一键游广西 · 打卡盖章', bg: '#0f766e', x: 174, z: -4, yaw: -Math.PI / 2 },
      { title: '青秀茗茶社', sub: '茉莉花茶 · 露天茶座', bg: '#b45309', x: 174, z: 34, yaw: -Math.PI / 2 },
      { title: '八桂夜食集', sub: '烟火绿城 · 24H开放', bg: '#7c2d12', x: 138, z: 112, yaw: Math.PI / 2 },
    ];
    for (const s of shopSigns) {
      const tex = createStreetShopSignTexture(s.title, s.sub, s.bg);
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(5.2, 1.65, 0.24),
        [
          coralMat,
          coralMat,
          coralMat,
          coralMat,
          new THREE.MeshBasicMaterial({ map: tex }),
          new THREE.MeshBasicMaterial({ map: tex }),
        ]
      );
      board.position.set(s.x, 5.2, s.z);
      board.rotation.y = s.yaw;
      scene.add(board);
    }

    // =========================================================================
    // 5. District 4: West 邕江风情滨水公园 & Two Scenic Cross-River Bridges
    // =========================================================================
    // Wide turquoise Yongjiang-inspired scenic river running North-South at x = -195
    const riverMesh = new THREE.Mesh(new THREE.BoxGeometry(82, 0.12, 860), waterMat);
    riverMesh.position.set(-195, 0.05, 40);
    scene.add(riverMesh);

    // Raised stone waterfront embankments along both riverbanks
    for (const bankX of [-152, -238]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(8, 0.65, 620), plazaWarmMat);
      bank.position.set(bankX, 0.32, 55);
      bank.receiveShadow = true;
      scene.add(bank);
    }

    // Scenic Wooden Waterfront Promenade & Viewing Pavilion on the East Riverbank (x = -126)
    const woodMat = styleUnifier.getToonMaterial(0xb45309);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.28, 180), woodMat);
    deck.position.set(-138, 0.16, -20);
    deck.receiveShadow = true;
    scene.add(deck);

    // Two grand white-arch cross-river bridges at z = 66 and z = -148!
    for (const bz of [66, -148]) {
      const bridgeDeck = new THREE.Mesh(new THREE.BoxGeometry(96, 0.45, 22), asphaltMat);
      bridgeDeck.position.set(-195, 0.24, bz);
      bridgeDeck.receiveShadow = true;
      scene.add(bridgeDeck);

      for (const side of [-10.5, 10.5]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(94, 1.35, 0.7), sidewalkMat);
        rail.position.set(-195, 1.0, bz + side);
        rail.castShadow = true;
        scene.add(rail);
        physics.addStaticBox([-195, 1.2, bz + side], [47, 1.2, 0.5]);

        // Iconic white steel suspension arch over the river (Nanning Yongjiang bridge vibe!)
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(36, 0.75, 8, 28, Math.PI),
          sidewalkMat
        );
        arch.position.set(-195, 0.6, bz + side);
        arch.castShadow = true;
        scene.add(arch);
      }
    }

    // =========================================================================
    // 6. Street Furniture: CC0 Street Lamps, Café Parasols, Flowerbeds & NPCs
    // =========================================================================
    const lampCoords: Array<[number, number, number]> = [
      [-12, 55, 0],
      [12, 55, 0],
      [-45, 55, 0],
      [45, 55, 0],
      [105, 55, 0],
      [185, 55, 0],
      [146, -80, Math.PI / 2],
      [146, -20, Math.PI / 2],
      [146, 30, Math.PI / 2],
      [146, 115, Math.PI / 2],
      [-12, 120, Math.PI / 2],
      [12, 120, -Math.PI / 2],
      [-12, 195, Math.PI / 2],
      [12, 195, -Math.PI / 2],
    ];
    await Promise.all(
      lampCoords.map(async ([lx, lz, yaw]) => {
        const lamp = await assetKit.instantiate(CC0_ASSETS.props.lightCurved, styleUnifier, {
          targetHeightMeters: 6.4,
          unifyToon: true,
        });
        if (lamp) {
          lamp.root.position.set(lx, 0.16, lz);
          lamp.root.rotation.y = yaw;
          scene.add(lamp.root);
        }
      })
    );

    // Outdoor plaza & street café parasols
    const parasolCoords: Array<[number, number, string]> = [
      [-28, 16, CC0_ASSETS.props.parasolA],
      [-28, 26, CC0_ASSETS.props.parasolB],
      [34, 16, CC0_ASSETS.props.parasolB],
      [34, 26, CC0_ASSETS.props.parasolA],
      [142, 4, CC0_ASSETS.props.parasolA],
      [142, 14, CC0_ASSETS.props.parasolB],
      [170, -14, CC0_ASSETS.props.parasolA],
      [-136, -10, CC0_ASSETS.props.parasolB],
      [-136, 10, CC0_ASSETS.props.parasolA],
    ];
    await Promise.all(
      parasolCoords.map(async ([px, pz, url]) => {
        const p = await assetKit.instantiate(url, styleUnifier, {
          targetHeightMeters: 3.1,
          unifyToon: true,
        });
        if (p) {
          p.root.position.set(px, 0.18, pz);
          scene.add(p.root);
        }
      })
    );

    // Friendly plaza tourists / city NPCs for 《网上南宁》 lively street vibe!
    const npcSpots: Array<[number, number, number]> = [
      [-8, 25, 0.6],
      [9, 24, -0.8],
      [143, 8, -1.4],
      [-135, 0, 1.5],
    ];
    await Promise.all(
      npcSpots.map(async ([nx, nz, yaw]) => {
        const npc = await assetKit.instantiate(CC0_ASSETS.characters.femaleA, styleUnifier, {
          targetHeightMeters: 1.72,
          yawOffset: Math.PI,
          unifyToon: true,
        });
        if (npc) {
          npc.root.position.set(nx, 0.16, nz);
          npc.root.rotation.y = yaw;
          scene.add(npc.root);
        }
      })
    );

    // =========================================================================
    // 7. GTA-Style Freely Drivable Fleet (10 Parked Vehicles Across the 1km City!)
    // =========================================================================
    const vehicleSpawns: WorldVehicleSpawnConfig[] = [
      // Right beside player spawn: 3 Nanning Soul E-Scooters (12m left of spawn!)
      {
        id: 'hub-escooter-mint',
        kind: 'escooter',
        name: '南宁灵魂小电驴 · 青绿款',
        position: [-14, 0.15, 43],
        yaw: -Math.PI * 0.15,
        bodyColor: GUANGLV_PALETTE.brandTeal,
        accentColor: GUANGLV_PALETTE.brandGold,
      },
      {
        id: 'hub-escooter-mango',
        kind: 'escooter',
        name: '南宁灵魂小电驴 · 芒果黄',
        position: [-14, 0.15, 39],
        yaw: -Math.PI * 0.12,
        bodyColor: GUANGLV_PALETTE.brandGold,
        accentColor: GUANGLV_PALETTE.brandCoral,
      },
      {
        id: 'hub-escooter-coral',
        kind: 'escooter',
        name: '南宁灵魂小电驴 · 珊瑚橙',
        position: [-14, 0.15, 35],
        yaw: -Math.PI * 0.1,
        bodyColor: GUANGLV_PALETTE.brandCoral,
        accentColor: GUANGLV_PALETTE.plazaIvory,
      },

      // Right side of Grand Plaza: Guanglv Showroom Fleet (15m right of spawn!)
      {
        id: 'hub-convertible-1',
        kind: 'convertible',
        name: '广旅敞篷观光跑车',
        position: [15, 0.15, 41],
        yaw: Math.PI * 0.18,
      },
      {
        id: 'hub-suv-1',
        kind: 'suv',
        name: '广旅越野 SUV',
        position: [23, 0.15, 36],
        yaw: Math.PI * 0.12,
      },
      {
        id: 'hub-bus-1',
        kind: 'bus',
        name: '广旅文旅接驳车',
        position: [30, 0.12, 53],
        yaw: Math.PI * 0.5,
      },
      {
        id: 'hub-taxi-1',
        kind: 'taxi',
        name: '南宁街头出租车',
        position: [-26, 0.12, 53],
        yaw: -Math.PI * 0.5,
      },

      // Additional street vehicles across East Commercial Street & West Riverfront
      {
        id: 'east-escooter-1',
        kind: 'escooter',
        name: '骑楼街共享电驴',
        position: [144, 0.15, 24],
        yaw: 0,
        bodyColor: 0x38bdf8,
        accentColor: GUANGLV_PALETTE.brandGold,
      },
      {
        id: 'east-taxi-2',
        kind: 'taxi',
        name: '东盟商圈出租车',
        position: [164, 0.1, 88],
        yaw: Math.PI,
      },
      {
        id: 'west-convertible-2',
        kind: 'convertible',
        name: '滨江观光跑车',
        position: [-122, 0.12, 48],
        yaw: Math.PI * 0.5,
      },
    ];

    await Promise.all(vehicleSpawns.map((cfg) => ctx.spawnVehicle(cfg)));

    // =========================================================================
    // 8. Auto-Generated Outbound Expressway Gantries from World Registry
    // =========================================================================
    const outboundWorlds = ctx.allWorlds.filter(
      (w) => w.id !== this.meta.id && !w.isPlaceholder
    );

    const gantrySlots: Array<{ pos: [number, number, number]; yaw: number }> = [
      // Primary straight-ahead Northbound Expressway Gantry
      { pos: [0, 0, -326], yaw: 0 },
      // East, West & South Expressway slots ready as more worlds register
      { pos: [365, 0, 66], yaw: -Math.PI / 2 },
      { pos: [-365, 0, 66], yaw: Math.PI / 2 },
      { pos: [0, 0, 345], yaw: Math.PI },
    ];

    outboundWorlds.forEach((targetMeta, index) => {
      const slot = gantrySlots[index % gantrySlots.length];
      const portal: WorldPortalConfig = {
        id: `hub-to-${targetMeta.id}`,
        targetWorldId: targetMeta.id,
        position: slot.pos,
        yaw: slot.yaw,
        triggerWidth: 15,
        triggerHeight: 7.5,
        triggerDepth: 10,
        transitionType: targetMeta.defaultTransition,
        signTitle: targetMeta.highwaySignTitle,
        signSubtitle: targetMeta.highwaySignEn,
        roadCode: targetMeta.roadCode,
        distanceLabel: `${targetMeta.distanceKm.toFixed(1)} km`,
        accentColor: targetMeta.themeColor,
      };

      const gantry = createHighwayGantry(portal, styleUnifier, physics);
      scene.add(gantry);
      this.portals.push(portal);
      ctx.registerPortal(portal);
    });

    // =========================================================================
    // 9. Nanning "Green City" Lush Tree Canopy (InstancedMesh) & Karst Horizon
    // =========================================================================
    const treePositions: Array<[number, number, number]> = [];
    // Avenue tree lines along Main East-West Boulevard (z = 52 & z = 80)
    for (let x = -300; x <= 300; x += 24) {
      if (Math.abs(x) < 42) continue;
      if (Math.abs(x + 195) < 52) continue; // keep river bridges open
      if (Math.abs(x - 156) < 16 || Math.abs(x - 76) < 12 || Math.abs(x + 76) < 12) continue;
      treePositions.push([x, 0, 52], [x, 0, 80]);
    }
    // Riverfront Park green belt trees
    for (let z = -220; z <= 260; z += 22) {
      if (Math.abs(z - 66) < 18 || Math.abs(z + 148) < 18) continue;
      treePositions.push([-124, 0, z], [-256, 0, z], [-282, 0, z + 10]);
    }
    // Outer greenbelt ring trees framing the 1km city
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r = 365 + (i % 3) * 20;
      const tx = Math.sin(a) * r;
      const tz = Math.cos(a) * r;
      if (Math.abs(tx) < 28 && tz < -260) continue; // Keep north expressway clear
      treePositions.push([tx, 0, tz]);
    }
    scene.add(createInstancedTrees(styleUnifier, treePositions, 2026));

    // Majestic Guangxi Karst Mountain Ring framing the 1km city!
    scene.add(
      createKarstMountainRing(styleUnifier, {
        innerRadius: 435,
        outerRadius: 545,
        count: 68,
        seed: 2026,
        clearAngles: [{ angle: Math.PI, spread: 0.16 }],
      })
    );
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.fountainRing) {
      this.fountainRing.rotation.y += dt * 0.7;
      this.fountainRing.position.y = 3.3 + Math.sin(this.elapsed * 2.1) * 0.25;
    }
  }

  public unmount(): void {
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.removeAttribute('src');
      this.videoElement.load();
      this.videoElement = null;
    }
    this.fountainRing = null;
    this.portals = [];
  }

  public getPortals(): WorldPortalConfig[] {
    return this.portals;
  }

  public getSpawnPoint(fromWorldId?: string): WorldSpawnPoint {
    // Returning from an industry world via Northbound/Southbound Highway Tunnel:
    // emerge smoothly southbound onto the North Expressway approaching Guanglv HQ!
    if (fromWorldId && fromWorldId !== this.meta.id) {
      return {
        position: [0, 0.2, -268],
        yaw: Math.PI,
        entrySpeed: 18,
      };
    }
    return this.meta.spawnPoint;
  }
}

export function createHubPortWorld(): IWorldModule<WorldRuntimeContext> {
  return new HubPortWorld();
}

export default createHubPortWorld;
