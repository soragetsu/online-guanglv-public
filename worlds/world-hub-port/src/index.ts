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
  GeometryBatcher,
  buildBatchedCC0Group,
  createAsphaltTexture,
  createGranitePlazaTexture,
  createGrassMeadowTexture,
  createGuanglvHQComplex,
  createHighwayGantry,
  createInstancedTrees,
  createKarstMountainRing,
  createSidewalkTileTexture,
  createWaterRippleTexture,
  type StaticCC0Placement,
  type WorldRuntimeContext,
} from '@guanglv/engine-core';

import { HUB_PORT_META } from './meta';
export { HUB_PORT_META };

interface AnimatedNpc {
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer | null;
  patrol?: {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    speed: number;
    phase: number;
  };
  baseYaw: number;
  wavePhase: number;
}

function createCleanSignTexture(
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
    ctx.font = '900 54px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 256, 66);
    ctx.fillStyle = accentColor;
    ctx.font = '700 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(subtitle, 256, 120);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a crisp cultural-tourism street lightbox face combining a REAL official Guanglv logo
 * from /assets/logos/ with a refined Qinglv / warm-ivory frame.
 */
function createOfficialLightboxTexture(
  logoUrl: string,
  caption: string,
  darkBackdrop = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = (img?: HTMLImageElement) => {
    if (!ctx) return;
    ctx.fillStyle = darkBackdrop ? '#0f2730' : '#fcfbf7';
    ctx.fillRect(0, 0, 512, 320);

    // Subtle Guanglv Qinglv bottom ribbon
    ctx.fillStyle = darkBackdrop ? '#0d9488' : '#0f766e';
    ctx.fillRect(0, 254, 512, 66);

    ctx.strokeStyle = darkBackdrop ? '#2dd4bf' : '#0d9488';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 504, 312);

    if (img && img.naturalWidth > 0) {
      const pad = 26;
      const maxW = 512 - pad * 2;
      const maxH = 246 - pad * 1.5;
      const ratio = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      ctx.drawImage(img, (512 - dw) * 0.5, (250 - dh) * 0.5, dw, dh);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 28px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(caption, 256, 288);
    tex.needsUpdate = true;
  };

  draw();
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => draw(img);
    img.src = logoUrl;
  }
  return tex;
}

class HubPortWorld implements IWorldModule<WorldRuntimeContext> {
  public readonly meta = HUB_PORT_META;

  private portals: WorldPortalConfig[] = [];
  private videoElement: HTMLVideoElement | null = null;
  private fountainRing: THREE.Object3D | null = null;
  private checkinBeacon: THREE.Object3D | null = null;
  private riverTexture: THREE.CanvasTexture | null = null;
  private npcs: AnimatedNpc[] = [];
  private elapsed = 0;

  public async preload(): Promise<void> {
    // Models are cached globally in AssetKit during mount
  }

  public async mount(ctx: WorldRuntimeContext): Promise<void> {
    const { scene, physics, styleUnifier, assetKit } = ctx;
    this.portals = [];
    this.npcs = [];
    this.elapsed = 0;

    // Gradient sky dome + soft cumulus clouds + crisp warm sunlight & subtropical sky fill
    styleUnifier.applyAtmosphere(scene, {
      skyColor: GUANGLV_PALETTE.skyHorizon,
      fogColor: 0xdff2f7,
      fogNear: 250,
      fogFar: 920,
      sunPosition: [145, 220, 125],
      sunIntensity: 1.68,
      hemiIntensity: 1.02,
      shadowBounds: 260,
      useSkyDome: true,
    });

    // Preload curated CC0 models in parallel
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
      CC0_ASSETS.props.parasolA,
      CC0_ASSETS.props.parasolB,
      CC0_ASSETS.props.planter,
      CC0_ASSETS.characters.femaleA,
      CC0_ASSETS.characters.maleA,
    ]);

    // Procedural high-detail urban surface materials (eliminates flat whiteboard/plastic surfaces!)
    const meadowMat = new THREE.MeshLambertMaterial({
      map: createGrassMeadowTexture(54, 54),
    });
    const asphaltMat = new THREE.MeshLambertMaterial({
      map: createAsphaltTexture(1, 1),
    });
    const sidewalkMat = new THREE.MeshLambertMaterial({
      map: createSidewalkTileTexture(1, 1),
    });
    const granitePlazaMat = new THREE.MeshLambertMaterial({
      map: createGranitePlazaTexture(1, 1),
    });
    const axialStoneMat = new THREE.MeshLambertMaterial({
      color: 0xf4e6cc,
      map: createGranitePlazaTexture(1, 1),
    });
    const plazaWarmMat = styleUnifier.getToonMaterial(0xe5d8c0);
    const curbMat = styleUnifier.getToonMaterial(0xcbd5e1);
    const whiteLineMat = styleUnifier.getToonMaterial(0xf8fafc);
    const yellowLineMat = styleUnifier.getToonMaterial(0xfbbf24);
    const manholeMat = styleUnifier.getToonMaterial(0x1e293b);
    const darkMetalMat = styleUnifier.getToonMaterial(0x263445);
    const woodMat = styleUnifier.getToonMaterial(0xa16227);
    const tealMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);
    const goldMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);
    const redLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    this.riverTexture = createWaterRippleTexture(6, 40);
    const waterMat = new THREE.MeshLambertMaterial({
      map: this.riverTexture,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.16,
    });

    // Master GeometryBatcher for ALL static roads, markings, curbs, sidewalks, bridges & street furniture!
    const urbanBatcher = new GeometryBatcher();

    // =========================================================================
    // 1. 1000m x 1000m Lush Subtropical Terrain Base + Perimeter Containment
    // =========================================================================
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1080, 1080), meadowMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    physics.addStaticBox([0, -1, 0], [540, 1, 540]);

    physics.addStaticBox([0, 5, -490], [500, 5, 3]);
    physics.addStaticBox([0, 5, 490], [500, 5, 3]);
    physics.addStaticBox([-490, 5, 0], [3, 5, 500]);
    physics.addStaticBox([490, 5, 0], [3, 5, 500]);

    // =========================================================================
    // 2. Granular Asphalt Road Network + Curbs + Double Yellow + Arrows + Manholes
    //    (100% batched into urbanBatcher -> collapses ~88 DCs down to ~5 DCs!)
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
      urbanBatcher.addBox(bw, 0.08, bd, asphaltMat, [x, 0.04, z], { worldUvScale: 0.16 });

      // Raised concrete road curbs along both outer edges (eliminates flat grass/road cut!)
      const curbT = 0.45;
      const curbH = 0.22;
      if (orientation === 'ns') {
        urbanBatcher.addBox(curbT, curbH, len, curbMat, [x - w * 0.5 - curbT * 0.5, 0.11, z]);
        urbanBatcher.addBox(curbT, curbH, len, curbMat, [x + w * 0.5 + curbT * 0.5, 0.11, z]);
      } else {
        urbanBatcher.addBox(len, curbH, curbT, curbMat, [x, 0.11, z - w * 0.5 - curbT * 0.5]);
        urbanBatcher.addBox(len, curbH, curbT, curbMat, [x, 0.11, z + w * 0.5 + curbT * 0.5]);
      }

      if (doubleYellow) {
        const lineW = orientation === 'ns' ? 0.2 : len - 16;
        const lineD = orientation === 'ns' ? len - 16 : 0.2;
        for (const offset of [-0.3, 0.3]) {
          urbanBatcher.addBox(lineW, 0.09, lineD, yellowLineMat, [
            orientation === 'ns' ? x + offset : x,
            0.055,
            orientation === 'ns' ? z : z + offset,
          ]);
        }
      }

      // Subtle dashed white lane dividers & cast-iron manhole covers on major boulevards
      if (w >= 16 && len >= 160) {
        const laneOff = w * 0.26;
        const step = 18;
        const half = len * 0.5 - 24;
        for (let p = -half; p <= half; p += step) {
          for (const side of [-laneOff, laneOff]) {
            if (orientation === 'ns') {
              urbanBatcher.addBox(0.16, 0.09, 5.2, whiteLineMat, [x + side, 0.055, z + p]);
            } else {
              urbanBatcher.addBox(5.2, 0.09, 0.16, whiteLineMat, [x + p, 0.055, z + side]);
            }
          }
          // Periodic cast-iron storm manhole cover near curb
          if (Math.abs(Math.round(p)) % 54 === 0) {
            const mx = orientation === 'ns' ? x + w * 0.38 : x + p;
            const mz = orientation === 'ns' ? z + p : z + w * 0.38;
            urbanBatcher.addCylinder(0.45, 0.45, 0.09, 10, manholeMat, [mx, 0.055, mz], {
              castShadow: false,
            });
          }
        }
      }
    };

    const addCrosswalk = (x: number, z: number, width: number, horizontal: boolean) => {
      const stripes = 6;
      const step = width / stripes;
      for (let i = 0; i < stripes; i++) {
        const offset = -width / 2 + step * (i + 0.5);
        urbanBatcher.addBox(
          horizontal ? 3.2 : step * 0.54,
          0.1,
          horizontal ? step * 0.54 : 3.2,
          whiteLineMat,
          [horizontal ? x : x + offset, 0.058, horizontal ? z + offset : z]
        );
      }
    };

    const addLaneArrow = (x: number, z: number, yaw: number) => {
      // Crisp road directional arrow shaft + chevron head
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      urbanBatcher.addBox(0.42, 0.09, 3.2, whiteLineMat, [x, 0.058, z], { rotationY: yaw });
      urbanBatcher.addBox(1.3, 0.09, 0.42, whiteLineMat, [x - sin * 1.4, 0.058, z - cos * 1.4], {
        rotationY: yaw,
      });
    };

    const addSpeedBump = (x: number, z: number, width: number, horizontal: boolean) => {
      urbanBatcher.addBox(
        horizontal ? 0.55 : width,
        0.13,
        horizontal ? width : 0.55,
        yellowLineMat,
        [x, 0.07, z]
      );
    };

    // Main East-West Boulevards
    addRoad(0, 66, 20, 658, 'ew', true); // 民族广旅大道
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

    // Zebra crosswalks, directional lane arrows & speed bumps at key core-route nodes
    addCrosswalk(0, 54, 18, false);
    addCrosswalk(0, 78, 18, false);
    addCrosswalk(76, 54, 12, false);
    addCrosswalk(-76, 54, 12, false);
    addCrosswalk(156, 54, 14, false);
    addCrosswalk(156, 78, 14, false);
    addCrosswalk(144, 66, 18, true);
    addCrosswalk(168, 66, 18, true);
    addCrosswalk(156, 12, 14, false);

    addLaneArrow(151.5, 34, 0);
    addLaneArrow(160.5, 34, Math.PI);
    addLaneArrow(42, 61.5, Math.PI / 2);
    addLaneArrow(42, 70.5, -Math.PI / 2);
    addLaneArrow(-42, 61.5, Math.PI / 2);
    addLaneArrow(-42, 70.5, -Math.PI / 2);
    addLaneArrow(0, -190, 0);

    addSpeedBump(156, 46, 14.5, false);
    addSpeedBump(76, 44, 12.5, false);
    addSpeedBump(-76, 44, 12.5, false);

    // =========================================================================
    // 3. District 1: Majestic 108m 广西旅发集团总部大楼 + Tightened Granite Forecourt
    // =========================================================================
    // Textured granite main plaza pad (replaces flat beige slab!)
    urbanBatcher.addBox(132, 0.16, 188, granitePlazaMat, [0, 0.08, -40], { worldUvScale: 0.14 });
    // Ceremonial sandstone granite axial runner (textured stone pavers, ZERO flat untextured strip!)
    urbanBatcher.addBox(14, 0.19, 78, axialStoneMat, [0, 0.095, 16], { worldUvScale: 0.22 });
    // Subtle decorative center stone medallions along the ceremonial walkway
    for (let mz = 44; mz >= -10; mz -= 14) {
      urbanBatcher.addBox(4.2, 0.205, 0.45, tealMat, [0, 0.102, mz]);
    }
    // Decorative perimeter plaza curb borders flanking the central axial walk
    for (const bx of [-7.3, 7.3]) {
      urbanBatcher.addBox(0.5, 0.21, 78, curbMat, [bx, 0.105, 16]);
    }

    const hqResult = createGuanglvHQComplex(styleUnifier, physics, [0, 0, -44]);
    scene.add(hqResult.group);
    this.videoElement = hqResult.videoElement;
    this.checkinBeacon = hqResult.checkinBeacon;

    // Register externalized Guanglv Digital Exhibition Check-In Pillar for [F] interaction!
    ctx.registerInteractable({
      id: 'hq-exhibition-pillar',
      kind: 'exhibition-pillar',
      label: '参观广旅数字展厅 · 航拍风采与护照盖章',
      sublabel: '广西旅发集团总部打卡点',
      position: hqResult.checkinWorldPosition,
      radiusM: 5.5,
    });

    // Grand Central Circular Fountain & Qinglv Sculpture (tightened closer to spawn axis at z = 14)
    urbanBatcher.addCylinder(7.0, 7.6, 0.65, 28, plazaWarmMat, [0, 0.4, 14]);
    urbanBatcher.addCylinder(6.0, 6.0, 0.14, 24, waterMat, [0, 0.73, 14], { castShadow: false });
    const spireGeo = new THREE.ConeGeometry(1.05, 3.4, 8);
    urbanBatcher.add(spireGeo, tealMat, { position: [0, 2.35, 14] }, { cast: true });
    spireGeo.dispose();

    const fountainRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.6, 0.15, 8, 24),
      goldMat
    );
    fountainRing.position.set(0, 3.2, 14);
    fountainRing.rotation.x = Math.PI * 0.35;
    scene.add(fountainRing);
    this.fountainRing = fountainRing;
    physics.addStaticCylinder([0, 1.5, 14], 1.5, 7.2);

    // Helper: sleek 2-DC signboard / cultural lightbox (frame batched + 1 double-sided textured plane!)
    const addFramedSign = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      yaw: number,
      tex: THREE.CanvasTexture,
      withPoles = true,
      poleHeight = 3.2
    ) => {
      urbanBatcher.addBox(w + 0.24, h + 0.24, 0.22, darkMetalMat, [x, y, z], {
        rotationY: yaw,
        castShadow: true,
      });
      if (withPoles) {
        const cos = Math.cos(yaw);
        const sin = Math.sin(yaw);
        for (const offset of [-w * 0.38, w * 0.38]) {
          urbanBatcher.addCylinder(0.11, 0.13, poleHeight, 6, darkMetalMat, [
            x + offset * cos,
            poleHeight * 0.5,
            z - offset * sin,
          ]);
        }
      }
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      );
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      plane.position.set(x + sin * 0.14, y, z + cos * 0.14);
      plane.rotation.y = yaw;
      scene.add(plane);
    };

    // E-Scooter Sharing Station Pad + Canopy Frame (12m left of player spawn)
    urbanBatcher.addBox(12, 0.2, 16, sidewalkMat, [-16, 0.1, 39], { worldUvScale: 0.25 });
    urbanBatcher.addBox(12.4, 0.12, 0.35, tealMat, [-16, 0.2, 31.1]);
    urbanBatcher.addBox(12.4, 0.12, 0.35, tealMat, [-16, 0.2, 46.9]);
    addFramedSign(
      -16,
      3.4,
      30.8,
      5.4,
      1.65,
      0,
      createCleanSignTexture('南宁共享小电驴', '走近按 [F] 立即骑行 · 绿城漫游', '#0f766e', '#fde047')
    );

    // Guanglv Showroom Vehicle Test-Drive Deck (14m right of player spawn)
    urbanBatcher.addBox(20, 0.2, 20, sidewalkMat, [20, 0.1, 38], { worldUvScale: 0.22 });
    urbanBatcher.addBox(20.4, 0.12, 0.35, goldMat, [20, 0.2, 28.1]);
    urbanBatcher.addBox(20.4, 0.12, 0.35, goldMat, [20, 0.2, 47.9]);
    addFramedSign(
      20,
      3.4,
      27.8,
      6.0,
      1.65,
      0,
      createCleanSignTexture('广旅名车试驾广场', '跑车 · 越野SUV · 接驳车 自由换乘', '#115e59', '#fef08a')
    );

    // =========================================================================
    // 4. District 2: East Qilou Commercial Street & Batched CC0 Skyline Blocks
    // =========================================================================
    const eastBlocks: Array<{ x: number; z: number; w: number; d: number }> = [
      { x: 116, z: -41, w: 58, d: 192 },
      { x: 238, z: -41, w: 142, d: 192 },
      { x: 116, z: 116, w: 58, d: 76 },
      { x: 238, z: 116, w: 142, d: 76 },
      { x: 116, z: 214, w: 58, d: 78 },
      { x: 238, z: 214, w: 142, d: 78 },
      { x: -48, z: 168, w: 58, d: 166 },
      { x: 48, z: 168, w: 58, d: 166 },
    ];
    for (const b of eastBlocks) {
      urbanBatcher.addBox(b.w, 0.22, b.d, sidewalkMat, [b.x, 0.11, b.z], { worldUvScale: 0.18 });
    }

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

    const buildingSpecs: Array<{ url: string; x: number; z: number; yaw: number; height: number }> = [
      // West side of East Commercial Avenue
      { url: commercialPool[0], x: 116, z: -110, yaw: Math.PI / 2, height: 18 },
      { url: commercialPool[1], x: 116, z: -76, yaw: Math.PI / 2, height: 22 },
      { url: commercialPool[2], x: 116, z: -42, yaw: Math.PI / 2, height: 17 },
      { url: commercialPool[3], x: 116, z: -8, yaw: Math.PI / 2, height: 24 },
      { url: commercialPool[4], x: 116, z: 26, yaw: Math.PI / 2, height: 19 },
      { url: commercialPool[5], x: 116, z: 102, yaw: Math.PI / 2, height: 20 },
      { url: commercialPool[6], x: 116, z: 134, yaw: Math.PI / 2, height: 16 },
      { url: commercialPool[7], x: 116, z: 200, yaw: Math.PI / 2, height: 21 },
      { url: commercialPool[0], x: 116, z: 232, yaw: Math.PI / 2, height: 18 },

      // East side of East Commercial Avenue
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

      // District 3: South Grand Boulevard Skyline Blocks
      { url: CC0_ASSETS.buildings.skyscraperB, x: 46, z: 118, yaw: -Math.PI / 2, height: 38 },
      { url: CC0_ASSETS.buildings.skyscraperC, x: 46, z: 176, yaw: -Math.PI / 2, height: 44 },
      { url: CC0_ASSETS.buildings.skyscraperD, x: 46, z: 226, yaw: -Math.PI / 2, height: 35 },
      { url: CC0_ASSETS.buildings.skyscraperA, x: -46, z: 118, yaw: Math.PI / 2, height: 40 },
      { url: CC0_ASSETS.buildings.skyscraperD, x: -46, z: 176, yaw: Math.PI / 2, height: 34 },
      { url: CC0_ASSETS.buildings.skyscraperB, x: -46, z: 226, yaw: Math.PI / 2, height: 42 },
    ];

    const cc0BuildingPlacements: StaticCC0Placement[] = buildingSpecs.map((bp) => ({
      url: bp.url,
      position: [bp.x, 0.22, bp.z],
      yaw: bp.yaw,
      targetHeightMeters: bp.height,
      onCalibrated: (size) => {
        const hx = Math.max(4, size.x * 0.46);
        const hz = Math.max(4, size.z * 0.46);
        physics.addStaticBox([bp.x, bp.height * 0.5, bp.z], [hx, bp.height * 0.5, hz], bp.yaw);
      },
    }));

    // Real Official Guanglv Cultural Lightboxes & Authentic Nanning Street Signs along the Golden Route!
    const officialLightboxes: Array<{
      url: string;
      caption: string;
      x: number;
      z: number;
      yaw: number;
      dark?: boolean;
      w?: number;
      h?: number;
    }> = [
      // HQ Forecourt West/East cultural wayfinding lightboxes (anchor right inside plaza view!)
      {
        url: CC0_ASSETS.logos.baishawanColor,
        caption: '防城港 · 广旅白沙湾国际康养度假区',
        x: -38,
        z: 36,
        yaw: Math.PI * 0.16,
      },
      {
        url: CC0_ASSETS.logos.chengyangBazhai,
        caption: '柳州三江 · 程阳八寨国家级5A景区',
        x: 42,
        z: 36,
        yaw: -Math.PI * 0.16,
      },
      // East Qilou Commercial Street: Real Official Guanglv Brand Flagships!
      {
        url: CC0_ASSETS.logos.nanningHotelXiaodulai,
        caption: '中华老字号 · 南宁饭店 · 小嘟来美食馆',
        x: 141,
        z: 22,
        yaw: Math.PI / 2,
        dark: true,
        w: 5.4,
        h: 2.3,
      },
      {
        url: CC0_ASSETS.logos.gulongshanTonglingBadge,
        caption: '百色靖西 · 古龙山通灵大峡谷',
        x: 171,
        z: 24,
        yaw: -Math.PI / 2,
        w: 4.4,
        h: 2.8,
      },
      {
        url: CC0_ASSETS.logos.maoershan,
        caption: '桂林兴安 · 猫儿山华南之巅',
        x: 141,
        z: -16,
        yaw: Math.PI / 2,
        w: 4.4,
        h: 2.8,
      },
      {
        url: CC0_ASSETS.logos.danlushanCalligraphy,
        caption: '河池南丹 · 丹炉山 1603 文旅小镇',
        x: 171,
        z: -18,
        yaw: -Math.PI / 2,
        w: 4.4,
        h: 2.8,
      },
      {
        url: CC0_ASSETS.logos.tonglingGulongBanner,
        caption: '四峡三洞一水相连 · 广旅山水典范',
        x: 141,
        z: -56,
        yaw: Math.PI / 2,
        w: 5.8,
        h: 2.2,
      },
      // West Yongjiang Scenic Promenade lightbox
      {
        url: CC0_ASSETS.logos.guanglvChengyangCobrand,
        caption: '邕江滨水观景廊 · 畅游八桂山水',
        x: -130,
        z: 42,
        yaw: Math.PI * 0.25,
        w: 5.2,
        h: 2.4,
      },
    ];

    for (const lb of officialLightboxes) {
      const tex = createOfficialLightboxTexture(lb.url, lb.caption, Boolean(lb.dark));
      addFramedSign(lb.x, 3.3, lb.z, lb.w ?? 4.6, lb.h ?? 2.6, lb.yaw, tex, true, 2.2);
    }

    // Authentic local Nanning street signs (batched 2-DC framed signs)
    addFramedSign(
      138,
      5.4,
      4,
      4.8,
      1.5,
      Math.PI / 2,
      createCleanSignTexture('南宁老友粉', '酸笋豆豉 · 骑楼老字号', '#b91c1c'),
      false
    );
    addFramedSign(
      174,
      5.4,
      2,
      4.8,
      1.5,
      -Math.PI / 2,
      createCleanSignTexture('广西酸嘢铺', '青芒芭乐 · 现拌酸甜', '#15803d'),
      false
    );

    // =========================================================================
    // 5. District 4: West 邕江风情滨水公园 & Two Scenic Cross-River Bridges
    // =========================================================================
    const riverMesh = new THREE.Mesh(new THREE.PlaneGeometry(84, 860), waterMat);
    riverMesh.rotation.x = -Math.PI / 2;
    riverMesh.position.set(-195, 0.08, 40);
    scene.add(riverMesh);

    for (const bankX of [-152, -238]) {
      urbanBatcher.addBox(8, 0.7, 620, plazaWarmMat, [bankX, 0.35, 55], { castShadow: true });
    }
    // Scenic Wooden Waterfront Promenade & Viewing Deck on East Riverbank
    urbanBatcher.addBox(16, 0.28, 190, woodMat, [-138, 0.16, -15]);

    // Two grand white-arch cross-river bridges at z = 66 and z = -148 (batched!)
    const archGeo = new THREE.TorusGeometry(36, 0.72, 8, 28, Math.PI);
    for (const bz of [66, -148]) {
      urbanBatcher.addBox(96, 0.45, 22, asphaltMat, [-195, 0.24, bz], { worldUvScale: 0.16 });
      for (const side of [-10.5, 10.5]) {
        urbanBatcher.addBox(94, 1.35, 0.7, curbMat, [-195, 1.0, bz + side], { castShadow: true });
        physics.addStaticBox([-195, 1.2, bz + side], [47, 1.2, 0.5]);
        urbanBatcher.add(archGeo, curbMat, { position: [-195, 0.6, bz + side] }, { cast: true });
      }
    }
    archGeo.dispose();

    // =========================================================================
    // 6. Golden 3-Minute Core Route Street Furniture Density (100% Batched!)
    //    Traffic Lights, Park Benches, Dual Trash Bins, Tree Pits & Bollards
    // =========================================================================
    const addTrafficLight = (x: number, z: number, yaw: number) => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      urbanBatcher.addCylinder(0.14, 0.18, 6.2, 6, darkMetalMat, [x, 3.1, z]);
      urbanBatcher.addBox(3.4, 0.22, 0.22, darkMetalMat, [x + cos * 1.5, 5.9, z - sin * 1.5], {
        rotationY: yaw,
      });
      urbanBatcher.addBox(1.25, 0.52, 0.36, darkMetalMat, [x + cos * 2.2, 5.55, z - sin * 2.2], {
        rotationY: yaw,
      });
      urbanBatcher.addBox(0.28, 0.28, 0.4, redLightMat, [x + cos * 1.85, 5.55, z - sin * 1.85], {
        rotationY: yaw,
      });
      urbanBatcher.addBox(0.28, 0.28, 0.4, greenLightMat, [x + cos * 2.55, 5.55, z - sin * 2.55], {
        rotationY: yaw,
      });
    };

    const addBenchAndBin = (x: number, z: number, yaw: number) => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      // Warm slatted wooden bench with dark iron legs
      urbanBatcher.addBox(2.2, 0.14, 0.68, woodMat, [x, 0.55, z], { rotationY: yaw, castShadow: true });
      urbanBatcher.addBox(2.2, 0.52, 0.12, woodMat, [x - sin * 0.28, 0.88, z - cos * 0.28], {
        rotationY: yaw,
        castShadow: true,
      });
      for (const leg of [-0.85, 0.85]) {
        urbanBatcher.addBox(0.14, 0.52, 0.62, darkMetalMat, [x + cos * leg, 0.28, z - sin * leg], {
          rotationY: yaw,
        });
      }
      // Dual-compartment sorting trash bin right beside bench
      const bx = x + cos * 1.85;
      const bz = z - sin * 1.85;
      urbanBatcher.addBox(0.75, 0.92, 0.46, tealMat, [bx, 0.5, bz], { rotationY: yaw, castShadow: true });
      urbanBatcher.addBox(0.8, 0.1, 0.5, darkMetalMat, [bx, 0.98, bz], { rotationY: yaw });
    };

    // Traffic lights guarding core intersections along the Golden Route
    addTrafficLight(-11, 55, 0);
    addTrafficLight(11, 77, Math.PI);
    addTrafficLight(146, 55, 0);
    addTrafficLight(166, 77, Math.PI);
    addTrafficLight(-84, 55, 0);
    addTrafficLight(84, 55, 0);

    // Street benches & sorting bins placed every 25–35m along Plaza -> East Qilou -> West Riverfront!
    const benchSpots: Array<[number, number, number]> = [
      [-12, 24, Math.PI / 2],
      [12, 24, -Math.PI / 2],
      [-24, 51, 0],
      [24, 51, 0],
      [145, 36, Math.PI / 2],
      [167, 36, -Math.PI / 2],
      [145, 6, Math.PI / 2],
      [167, 6, -Math.PI / 2],
      [145, -34, Math.PI / 2],
      [167, -34, -Math.PI / 2],
      [-132, 24, -Math.PI / 2],
      [-132, -8, -Math.PI / 2],
      [-132, -40, -Math.PI / 2],
    ];
    for (const [bx, bz, byaw] of benchSpots) {
      addBenchAndBin(bx, bz, byaw);
    }

    // Batched CC0 Street Lamps, Café Parasols & Planters (collapsed into ~3 Draw Calls!)
    const cc0PropPlacements: StaticCC0Placement[] = [];
    const lampCoords: Array<[number, number, number]> = [
      [-12, 54, 0],
      [12, 54, 0],
      [-42, 54, 0],
      [42, 54, 0],
      [96, 54, 0],
      [136, 54, 0],
      [182, 54, 0],
      [-108, 54, 0],
      [146, -80, Math.PI / 2],
      [146, -42, Math.PI / 2],
      [146, -6, Math.PI / 2],
      [146, 28, Math.PI / 2],
      [146, 110, Math.PI / 2],
      [166, -60, -Math.PI / 2],
      [166, -20, -Math.PI / 2],
      [166, 16, -Math.PI / 2],
      [-12, 120, Math.PI / 2],
      [12, 120, -Math.PI / 2],
      [-12, 195, Math.PI / 2],
      [12, 195, -Math.PI / 2],
      [-130, 32, Math.PI / 2],
      [-130, -16, Math.PI / 2],
    ];
    for (const [lx, lz, yaw] of lampCoords) {
      cc0PropPlacements.push({
        url: CC0_ASSETS.props.lightCurved,
        position: [lx, 0.18, lz],
        yaw,
        targetHeightMeters: 6.4,
      });
    }

    const parasolCoords: Array<[number, number, string]> = [
      [-28, 12, CC0_ASSETS.props.parasolA],
      [-28, 22, CC0_ASSETS.props.parasolB],
      [34, 12, CC0_ASSETS.props.parasolB],
      [34, 22, CC0_ASSETS.props.parasolA],
      [142, 14, CC0_ASSETS.props.parasolA],
      [142, -2, CC0_ASSETS.props.parasolB],
      [170, 12, CC0_ASSETS.props.parasolB],
      [170, -8, CC0_ASSETS.props.parasolA],
      [-136, 16, CC0_ASSETS.props.parasolA],
      [-136, -2, CC0_ASSETS.props.parasolB],
      [-136, -24, CC0_ASSETS.props.parasolA],
    ];
    for (const [px, pz, url] of parasolCoords) {
      cc0PropPlacements.push({
        url,
        position: [px, 0.2, pz],
        yaw: 0,
        targetHeightMeters: 3.1,
      });
    }

    // Build batched CC0 buildings & props in parallel!
    const [batchedBuildings, batchedProps] = await Promise.all([
      buildBatchedCC0Group(assetKit, styleUnifier, cc0BuildingPlacements, 'batched-cc0-buildings'),
      buildBatchedCC0Group(assetKit, styleUnifier, cc0PropPlacements, 'batched-cc0-street-props'),
    ]);
    scene.add(batchedBuildings, batchedProps);

    // =========================================================================
    // 7. Lively Animated NPCs (NO T-Pose! Real skeletal idle/walk/wave animations!)
    // =========================================================================
    const npcConfigs: Array<{
      url: string;
      x: number;
      z: number;
      yaw: number;
      patrol?: { ax: number; az: number; bx: number; bz: number; speed: number };
    }> = [
      // Plaza tourists admiring Guanglv HQ & waving
      { url: CC0_ASSETS.characters.femaleA, x: -9.5, z: 22, yaw: 0.45 },
      { url: CC0_ASSETS.characters.maleA, x: 9.5, z: 21, yaw: -0.55 },
      // Strolling tourist along the ceremonial plaza walkway
      {
        url: CC0_ASSETS.characters.femaleA,
        x: -10,
        z: 30,
        yaw: 0,
        patrol: { ax: -10, az: 26, bx: -10, bz: 4, speed: 1.5 },
      },
      // East Qilou Street shoppers strolling along sidewalk
      {
        url: CC0_ASSETS.characters.maleA,
        x: 144,
        z: 30,
        yaw: 0,
        patrol: { ax: 144, az: 38, bx: 144, bz: -12, speed: 1.7 },
      },
      {
        url: CC0_ASSETS.characters.femaleA,
        x: 168,
        z: 10,
        yaw: Math.PI,
        patrol: { ax: 168, az: -16, bx: 168, bz: 34, speed: 1.6 },
      },
      // West Yongjiang Riverfront sightseer
      { url: CC0_ASSETS.characters.femaleA, x: -135, z: 4, yaw: 1.55 },
    ];

    await Promise.all(
      npcConfigs.map(async (cfg, idx) => {
        const npc = await assetKit.instantiate(cfg.url, styleUnifier, {
          targetHeightMeters: 1.72,
          yawOffset: Math.PI,
          unifyToon: true,
        });
        if (!npc) return;
        npc.root.position.set(cfg.x, 0.18, cfg.z);
        npc.root.rotation.y = cfg.yaw;
        scene.add(npc.root);

        let mixer: THREE.AnimationMixer | null = null;
        if (npc.animations.length > 0) {
          mixer = new THREE.AnimationMixer(npc.root);
          const wanted = cfg.patrol ? ['walk', 'idle'] : ['idle', 'interact-right', 'static'];
          let clip: THREE.AnimationClip | undefined;
          for (const w of wanted) {
            clip = npc.animations.find((c) => c.name.toLowerCase() === w);
            if (clip) break;
          }
          if (!clip) clip = npc.animations[0];
          const action = mixer.clipAction(clip);
          action.time = idx * 0.43; // desync animations so crowd feels organic
          action.play();
        }

        this.npcs.push({
          root: npc.root,
          mixer,
          baseYaw: cfg.yaw,
          wavePhase: idx * 1.1,
          patrol: cfg.patrol ? { ...cfg.patrol, phase: idx * 0.7 } : undefined,
        });
      })
    );

    // =========================================================================
    // 8. GTA-Style Freely Drivable Fleet (9 Parked Vehicles Along Core Route)
    // =========================================================================
    const vehicleSpawns: WorldVehicleSpawnConfig[] = [
      // 3 Nanning Soul E-Scooters (12m left of player spawn!)
      {
        id: 'hub-escooter-mint',
        kind: 'escooter',
        name: '南宁灵魂小电驴 · 青绿款',
        position: [-14, 0.2, 43],
        yaw: -Math.PI * 0.15,
        bodyColor: GUANGLV_PALETTE.brandTeal,
        accentColor: GUANGLV_PALETTE.brandGold,
      },
      {
        id: 'hub-escooter-mango',
        kind: 'escooter',
        name: '南宁灵魂小电驴 · 芒果黄',
        position: [-14, 0.2, 39],
        yaw: -Math.PI * 0.12,
        bodyColor: GUANGLV_PALETTE.brandGold,
        accentColor: GUANGLV_PALETTE.brandCoral,
      },
      {
        id: 'hub-escooter-coral',
        kind: 'escooter',
        name: '南宁灵魂小电驴 · 珊瑚橙',
        position: [-14, 0.2, 35],
        yaw: -Math.PI * 0.1,
        bodyColor: GUANGLV_PALETTE.brandCoral,
        accentColor: GUANGLV_PALETTE.plazaIvory,
      },
      // Right side of Grand Plaza: Guanglv Showroom Fleet
      {
        id: 'hub-convertible-1',
        kind: 'convertible',
        name: '广旅敞篷观光跑车',
        position: [15, 0.2, 41],
        yaw: Math.PI * 0.18,
      },
      {
        id: 'hub-suv-1',
        kind: 'suv',
        name: '广旅越野 SUV',
        position: [23, 0.2, 36],
        yaw: Math.PI * 0.12,
      },
      {
        id: 'hub-bus-1',
        kind: 'bus',
        name: '广旅文旅接驳车',
        position: [30, 0.15, 53],
        yaw: Math.PI * 0.5,
      },
      {
        id: 'hub-taxi-1',
        kind: 'taxi',
        name: '南宁街头出租车',
        position: [-26, 0.15, 53],
        yaw: -Math.PI * 0.5,
      },
      // East Commercial Street & West Riverfront vehicles
      {
        id: 'east-escooter-1',
        kind: 'escooter',
        name: '骑楼街共享电驴',
        position: [145, 0.2, 22],
        yaw: 0,
        bodyColor: 0x38bdf8,
        accentColor: GUANGLV_PALETTE.brandGold,
      },
      {
        id: 'west-convertible-2',
        kind: 'convertible',
        name: '滨江观光跑车',
        position: [-122, 0.15, 48],
        yaw: Math.PI * 0.5,
      },
    ];

    await Promise.all(vehicleSpawns.map((cfg) => ctx.spawnVehicle(cfg)));

    // =========================================================================
    // 9. Auto-Generated Outbound Expressway Gantries from World Registry
    // =========================================================================
    const outboundWorlds = ctx.allWorlds.filter(
      (w) => w.id !== this.meta.id && !w.isPlaceholder
    );

    const gantrySlots: Array<{ pos: [number, number, number]; yaw: number }> = [
      { pos: [0, 0, -326], yaw: 0 },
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
    // 10. Nanning "Green City" Tree Canopy in Stone Tree-Pits & Karst Horizon
    // =========================================================================
    const treePositions: Array<[number, number, number]> = [];
    // Framing plaza boulevard trees in stone tree-pits (every 20m, closing empty voids!)
    for (const [tx, tz] of [
      [-32, 48],
      [-50, 48],
      [34, 48],
      [52, 48],
      [-48, 22],
      [50, 22],
      [144, 46],
      [168, 46],
      [144, -26],
      [168, -26],
    ] as Array<[number, number]>) {
      treePositions.push([tx, 0.18, tz]);
      urbanBatcher.addBox(2.4, 0.28, 2.4, curbMat, [tx, 0.22, tz]);
    }

    // Avenue tree lines along Main East-West Boulevard (z = 52 & z = 80)
    for (let x = -300; x <= 300; x += 26) {
      if (Math.abs(x) < 58) continue;
      if (Math.abs(x + 195) < 52) continue;
      if (Math.abs(x - 156) < 18 || Math.abs(x - 76) < 12 || Math.abs(x + 76) < 12) continue;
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
      if (Math.abs(tx) < 28 && tz < -260) continue;
      treePositions.push([tx, 0, tz]);
    }
    scene.add(createInstancedTrees(styleUnifier, treePositions, 2026));

    // Flush ALL batched roads, curbs, lines, arrows, crosswalks, plazas, sidewalks, bridges & street furniture!
    scene.add(urbanBatcher.flush('hub-urban-batched'));

    // Majestic Guangxi Karst Mountain Ring framing the city!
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
      this.fountainRing.rotation.y += dt * 0.75;
      this.fountainRing.position.y = 3.2 + Math.sin(this.elapsed * 2.1) * 0.22;
    }
    if (this.checkinBeacon) {
      this.checkinBeacon.rotation.y += dt * 1.4;
      this.checkinBeacon.position.y = 4.95 + Math.sin(this.elapsed * 2.6) * 0.18;
    }
    if (this.riverTexture) {
      this.riverTexture.offset.y = (this.elapsed * 0.08) % 1;
    }

    // Update animated NPCs (strolling & lively idle sway — zero frozen T-poses!)
    for (const npc of this.npcs) {
      npc.mixer?.update(dt);
      if (npc.patrol) {
        const p = npc.patrol;
        const dist = Math.hypot(p.bx - p.ax, p.bz - p.az) || 1;
        p.phase += (dt * p.speed) / dist;
        // Ping-pong smooth patrol [0..1..0]
        const cycle = p.phase % 2;
        const t = cycle <= 1 ? cycle : 2 - cycle;
        const forward = cycle <= 1;
        const nx = p.ax + (p.bx - p.ax) * t;
        const nz = p.az + (p.bz - p.az) * t;
        npc.root.position.x = nx;
        npc.root.position.z = nz;
        const dx = forward ? p.bx - p.ax : p.ax - p.bx;
        const dz = forward ? p.bz - p.az : p.az - p.bz;
        npc.root.rotation.y = Math.atan2(-dx, -dz);
      } else {
        // Gentle friendly turning toward passersby
        npc.root.rotation.y = npc.baseYaw + Math.sin(this.elapsed * 0.9 + npc.wavePhase) * 0.22;
      }
    }
  }

  public unmount(): void {
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.removeAttribute('src');
      this.videoElement.load();
      this.videoElement = null;
    }
    for (const npc of this.npcs) {
      npc.mixer?.stopAllAction();
    }
    this.npcs = [];
    this.fountainRing = null;
    this.checkinBeacon = null;
    this.riverTexture = null;
    this.portals = [];
  }

  public getPortals(): WorldPortalConfig[] {
    return this.portals;
  }

  public getSpawnPoint(fromWorldId?: string): WorldSpawnPoint {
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
