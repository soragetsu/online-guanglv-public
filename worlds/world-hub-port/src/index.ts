import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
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
  createBougainvilleaBeds,
  createGranitePlazaTexture,
  createGrassMeadowTexture,
  createGuanglvHQComplex,
  createHighwayGantry,
  createInstancedTrees,
  createKarstMountainRing,
  createNanningPalmTrees,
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

interface AiCruiser {
  root: THREE.Object3D;
  waypoints: Array<[number, number]>;
  segIdx: number;
  segProgress: number;
  maxSpeed: number;
  curSpeed: number;
  x: number;
  z: number;
  yaw: number;
}

interface FountainParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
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
  private extraBeacons: Array<{ obj: THREE.Object3D; baseY: number; phase: number }> = [];
  private riverTexture: THREE.CanvasTexture | null = null;
  private npcs: AnimatedNpc[] = [];
  private aiCruisers: AiCruiser[] = [];
  private cloudsMesh: THREE.Object3D | null = null;
  private updateFlagsFn: ((elapsedSec: number) => void) | null = null;
  private fountainPoints: THREE.Points | null = null;
  private fountainState: FountainParticle[] = [];
  private steamPoints: THREE.Points | null = null;
  private steamState: Array<{ x0: number; z0: number; phase: number }> = [];
  private riverBoats: Array<{ obj: THREE.Object3D; x: number; zMin: number; zMax: number; dir: number; speed: number; phase: number }> = [];
  private ewRedActive = false;
  private nsRedActive = true;
  private elapsed = 0;

  // Dynamic alternating traffic light materials (EW vs NS mutually exclusive phases)
  private signalMats: {
    ewRed: THREE.MeshBasicMaterial;
    ewAmber: THREE.MeshBasicMaterial;
    ewGreen: THREE.MeshBasicMaterial;
    nsRed: THREE.MeshBasicMaterial;
    nsAmber: THREE.MeshBasicMaterial;
    nsGreen: THREE.MeshBasicMaterial;
  } | null = null;

  public async preload(): Promise<void> {
    // Models are cached globally in AssetKit during mount
  }

  public async mount(ctx: WorldRuntimeContext): Promise<void> {
    const { scene, physics, styleUnifier, assetKit } = ctx;
    this.portals = [];
    this.npcs = [];
    this.aiCruisers = [];
    this.extraBeacons = [];
    this.fountainState = [];
    this.steamState = [];
    this.riverBoats = [];
    this.elapsed = 0;

    // Gradient sky dome + PMREM IBL + live time-of-day atmosphere preset
    styleUnifier.applyAtmosphere(scene, {
      shadowBounds: 260,
      useSkyDome: true,
    });
    const skyDome = scene.getObjectByName('guanglv-sky-dome');
    this.cloudsMesh = (skyDome?.userData.cloudsMesh as THREE.Object3D | undefined) ?? null;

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
    const plazaWarmMat = styleUnifier.getToonMaterial(0xe2d6be);
    const curbMat = styleUnifier.getToonMaterial(0xcbd5e1);
    const whiteLineMat = styleUnifier.getToonMaterial(0xf8fafc);
    const yellowLineMat = styleUnifier.getToonMaterial(0xfbbf24);
    const darkMetalMat = styleUnifier.getToonMaterial(0x223040);
    const manholeMat = darkMetalMat;
    const woodMat = styleUnifier.getToonMaterial(0x7c4a26);
    const tealMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);
    const goldMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);

    const ewRedMat = new THREE.MeshBasicMaterial({ color: 0x3f1515 });
    const ewAmberMat = new THREE.MeshBasicMaterial({ color: 0x3d2c0a });
    const ewGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const nsRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const nsAmberMat = new THREE.MeshBasicMaterial({ color: 0x3d2c0a });
    const nsGreenMat = new THREE.MeshBasicMaterial({ color: 0x10381e });
    this.signalMats = {
      ewRed: ewRedMat,
      ewAmber: ewAmberMat,
      ewGreen: ewGreenMat,
      nsRed: nsRedMat,
      nsAmber: nsAmberMat,
      nsGreen: nsGreenMat,
    };

    this.riverTexture = createWaterRippleTexture(6, 40);
    const waterMat = new THREE.MeshStandardMaterial({
      map: this.riverTexture,
      roughness: 0.12,
      metalness: 0.34,
      envMapIntensity: 1.65,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.14,
    });
    styleUnifier.registerWarmMaterial({
      material: waterMat,
      dayColor: 0x0284c7,
      sunsetColor: 0xd97706,
      dayIntensity: 0.14,
      sunsetIntensity: 0.24,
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
    // 2. Intersection-Aware Asphalt Road Network + Curbs + Double Yellow + Stop Lines
    //    Automatically trims curbs, double yellow lines & lane dashes at every intersection!
    // =========================================================================
    interface RoadDef {
      x: number;
      z: number;
      w: number;
      len: number;
      orientation: 'ns' | 'ew';
      doubleYellow: boolean;
    }

    const subtractIntervals = (
      start: number,
      end: number,
      cuts: Array<[number, number]>
    ): Array<[number, number]> => {
      let segs: Array<[number, number]> = [[start, end]];
      for (const [cMin, cMax] of cuts) {
        const next: Array<[number, number]> = [];
        for (const [s, e] of segs) {
          if (cMax <= s || cMin >= e) {
            next.push([s, e]);
          } else {
            if (cMin > s + 0.08) next.push([s, cMin]);
            if (cMax < e - 0.08) next.push([cMax, e]);
          }
        }
        segs = next;
      }
      return segs;
    };

    const roadDefs: RoadDef[] = [
      // Main East-West Boulevards
      { x: 0, z: 66, w: 20, len: 658, orientation: 'ew', doubleYellow: true }, // 民族广旅大道
      { x: 0, z: -148, w: 18, len: 658, orientation: 'ew', doubleYellow: true }, // 环城北路
      { x: 0, z: 265, w: 18, len: 658, orientation: 'ew', doubleYellow: true }, // 环城南路
      { x: 200, z: 165, w: 14, len: 240, orientation: 'ew', doubleYellow: false }, // 骑楼商业横街
      // Main North-South Avenues
      { x: 0, z: 165, w: 20, len: 200, orientation: 'ns', doubleYellow: true }, // 中轴迎宾南大道
      { x: 0, z: -246, w: 18, len: 204, orientation: 'ns', doubleYellow: true }, // 北向高速连接线 -> 龙门架
      { x: -76, z: -41, w: 14, len: 218, orientation: 'ns', doubleYellow: false }, // 总部西侧通道
      { x: 76, z: -41, w: 14, len: 218, orientation: 'ns', doubleYellow: false }, // 总部东侧通道
      { x: 156, z: 58, w: 16, len: 418, orientation: 'ns', doubleYellow: true }, // 东区骑楼商业主轴
      { x: -320, z: 58, w: 18, len: 430, orientation: 'ns', doubleYellow: true }, // 西环滨江快速路
      { x: 320, z: 58, w: 18, len: 430, orientation: 'ns', doubleYellow: true }, // 东环活力快速路
    ];

    const ewRoads = roadDefs.filter((r) => r.orientation === 'ew');
    const nsRoads = roadDefs.filter((r) => r.orientation === 'ns');

    interface IntersectionBox {
      cx: number;
      cz: number;
      minX: number;
      maxX: number;
      minZ: number;
      maxZ: number;
      ew: RoadDef;
      ns: RoadDef;
    }

    const intersections: IntersectionBox[] = [];
    for (const ew of ewRoads) {
      const ewMinX = ew.x - ew.len * 0.5;
      const ewMaxX = ew.x + ew.len * 0.5;
      const ewMinZ = ew.z - ew.w * 0.5;
      const ewMaxZ = ew.z + ew.w * 0.5;
      for (const ns of nsRoads) {
        const nsMinX = ns.x - ns.w * 0.5;
        const nsMaxX = ns.x + ns.w * 0.5;
        const nsMinZ = ns.z - ns.len * 0.5;
        const nsMaxZ = ns.z + ns.len * 0.5;
        if (ewMinX < nsMaxX && ewMaxX > nsMinX && ewMinZ < nsMaxZ && ewMaxZ > nsMinZ) {
          intersections.push({
            cx: ns.x,
            cz: ew.z,
            minX: Math.max(ewMinX, nsMinX),
            maxX: Math.min(ewMaxX, nsMaxX),
            minZ: Math.max(ewMinZ, nsMinZ),
            maxZ: Math.min(ewMaxZ, nsMaxZ),
            ew,
            ns,
          });
        }
      }
    }

    const curbT = 0.45;
    const curbH = 0.22;
    const riverBridgeCut: [number, number] = [-243, -147];

    for (const road of roadDefs) {
      const { x, z, w, len, orientation, doubleYellow } = road;
      const start = (orientation === 'ew' ? x : z) - len * 0.5;
      const end = (orientation === 'ew' ? x : z) + len * 0.5;

      // 2A. Non-overlapping Asphalt surface (NS segments trimmed cleanly at EW boxes; EW trimmed at river bridges)
      const asphaltCuts: Array<[number, number]> = [];
      if (orientation === 'ns') {
        for (const ix of intersections) {
          if (ix.ns === road) asphaltCuts.push([ix.minZ, ix.maxZ]);
        }
      } else if (z === 66 || z === -148) {
        asphaltCuts.push(riverBridgeCut);
      }
      for (const [s, e] of subtractIntervals(start, end, asphaltCuts)) {
        const segLen = e - s;
        const mid = (s + e) * 0.5;
        urbanBatcher.addBox(
          orientation === 'ns' ? w : segLen,
          0.08,
          orientation === 'ns' ? segLen : w,
          asphaltMat,
          [orientation === 'ns' ? x : mid, 0.04, orientation === 'ns' ? mid : z],
          { worldUvScale: 0.16 }
        );
      }

      // 2B. Intersection-Aware Curbs (break cleanly wherever perpendicular road or plaza axial opening crosses!)
      for (const side of [-1, 1]) {
        const curbPos = (orientation === 'ew' ? z : x) + side * (w * 0.5 + curbT * 0.5);
        const curbCuts: Array<[number, number]> = [];
        if (orientation === 'ew') {
          if (z === 66 || z === -148) curbCuts.push(riverBridgeCut);
          // Plaza axial runner entrance at (x=0, z=56)
          if (z === 66 && side === -1) curbCuts.push([-7.5, 7.5]);
          for (const ns of nsRoads) {
            const nsMinZ = ns.z - ns.len * 0.5 - curbT - 0.2;
            const nsMaxZ = ns.z + ns.len * 0.5 + curbT + 0.2;
            if (curbPos >= nsMinZ && curbPos <= nsMaxZ) {
              curbCuts.push([ns.x - ns.w * 0.5 - curbT, ns.x + ns.w * 0.5 + curbT]);
            }
          }
        } else {
          for (const ew of ewRoads) {
            const ewMinX = ew.x - ew.len * 0.5 - curbT - 0.2;
            const ewMaxX = ew.x + ew.len * 0.5 + curbT + 0.2;
            if (curbPos >= ewMinX && curbPos <= ewMaxX) {
              curbCuts.push([ew.z - ew.w * 0.5 - curbT, ew.z + ew.w * 0.5 + curbT]);
            }
          }
        }
        for (const [s, e] of subtractIntervals(start, end, curbCuts)) {
          const segLen = e - s;
          const mid = (s + e) * 0.5;
          urbanBatcher.addBox(
            orientation === 'ns' ? curbT : segLen,
            curbH,
            orientation === 'ns' ? segLen : curbT,
            curbMat,
            [orientation === 'ns' ? curbPos : mid, 0.11, orientation === 'ns' ? mid : curbPos]
          );
        }
      }

      // 2C. Double Yellow Lines (trimmed cleanly at every intersection + crosswalk setback + bridges)
      const markingCuts: Array<[number, number]> = [];
      if (orientation === 'ew') {
        if (z === 66 || z === -148) markingCuts.push(riverBridgeCut);
        for (const ix of intersections) {
          if (ix.ew === road) markingCuts.push([ix.minX - 6.8, ix.maxX + 6.8]);
        }
      } else {
        for (const ix of intersections) {
          if (ix.ns === road) markingCuts.push([ix.minZ - 6.8, ix.maxZ + 6.8]);
        }
        // Keep mid-block East Qilou pedestrian crosswalk (z=12) clean of yellow lines
        if (x === 156) markingCuts.push([9.2, 14.8]);
      }
      // Trim road endpoints slightly
      const trimStart = start + 8;
      const trimEnd = end - 8;

      if (doubleYellow) {
        for (const [s, e] of subtractIntervals(trimStart, trimEnd, markingCuts)) {
          const segLen = e - s;
          const mid = (s + e) * 0.5;
          for (const offset of [-0.3, 0.3]) {
            urbanBatcher.addBox(
              orientation === 'ns' ? 0.2 : segLen,
              0.09,
              orientation === 'ns' ? segLen : 0.2,
              yellowLineMat,
              [orientation === 'ns' ? x + offset : mid, 0.055, orientation === 'ns' ? mid : z + offset]
            );
          }
        }
      }

      // 2D. Dashed White Lane Dividers & Manhole Covers (never enter intersections or crosswalks!)
      if (w >= 16 && len >= 160) {
        const laneOff = w * 0.26;
        const step = 18;
        const half = len * 0.5 - 24;
        const center = orientation === 'ew' ? x : z;
        for (let p = -half; p <= half; p += step) {
          const segS = center + p - 2.6;
          const segE = center + p + 2.6;
          const blocked = markingCuts.some(([cMin, cMax]) => segE > cMin && segS < cMax);
          if (blocked) continue;
          for (const sideOff of [-laneOff, laneOff]) {
            if (orientation === 'ns') {
              urbanBatcher.addBox(0.16, 0.09, 5.2, whiteLineMat, [x + sideOff, 0.055, center + p]);
            } else {
              urbanBatcher.addBox(5.2, 0.09, 0.16, whiteLineMat, [center + p, 0.055, z + sideOff]);
            }
          }
          if (Math.abs(Math.round(p)) % 54 === 0) {
            const mx = orientation === 'ns' ? x + w * 0.38 : center + p;
            const mz = orientation === 'ns' ? center + p : z + w * 0.38;
            urbanBatcher.addCylinder(0.45, 0.45, 0.09, 10, manholeMat, [mx, 0.055, mz], {
              castShadow: false,
            });
          }
        }
      }
    }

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

    const addStopLine = (x: number, z: number, span: number, horizontal: boolean) => {
      urbanBatcher.addBox(
        horizontal ? 0.46 : span,
        0.105,
        horizontal ? span : 0.46,
        whiteLineMat,
        [x, 0.058, z]
      );
    };

    const addLaneArrow = (x: number, z: number, yaw: number) => {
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

    // Auto-generate crosswalks & right-hand traffic Stop Lines around every core intersection!
    for (const ix of intersections) {
      const { ew, ns, minX, maxX, minZ, maxZ } = ix;
      const ewSpanMin = ew.x - ew.len * 0.5;
      const ewSpanMax = ew.x + ew.len * 0.5;
      const nsSpanMin = ns.z - ns.len * 0.5;
      const nsSpanMax = ns.z + ns.len * 0.5;

      // North approach (traffic heading South on -X half)
      if (nsSpanMin < minZ - 14) {
        addCrosswalk(ns.x, minZ - 2.6, ns.w - 2.2, false);
        addStopLine(ns.x - ns.w * 0.25, minZ - 5.6, ns.w * 0.44, false);
      }
      // South approach (traffic heading North on +X half)
      if (nsSpanMax > maxZ + 14) {
        addCrosswalk(ns.x, maxZ + 2.6, ns.w - 2.2, false);
        addStopLine(ns.x + ns.w * 0.25, maxZ + 5.6, ns.w * 0.44, false);
      }
      // West approach (traffic heading East on +Z half)
      if (ewSpanMin < minX - 14) {
        addCrosswalk(minX - 2.6, ew.z, ew.w - 2.2, true);
        addStopLine(minX - 5.6, ew.z + ew.w * 0.25, ew.w * 0.44, true);
      }
      // East approach (traffic heading West on -Z half)
      if (ewSpanMax > maxX + 14) {
        addCrosswalk(maxX + 2.6, ew.z, ew.w - 2.2, true);
        addStopLine(maxX + 5.6, ew.z - ew.w * 0.25, ew.w * 0.44, true);
      }
    }
    // Plaza axial pedestrian crosswalk on North side of (0, 66) & mid-block Qilou crosswalk
    addCrosswalk(0, 53.5, 16, false);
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
    // Textured granite main plaza pad (with physical top surface collider at y=0.16!)
    urbanBatcher.addBox(132, 0.16, 188, granitePlazaMat, [0, 0.08, -40], { worldUvScale: 0.14 });
    physics.addStaticBox([0, 0.08, -40], [66, 0.08, 94]);
    // Ceremonial sandstone granite axial runner (with physical top surface collider at y=0.19!)
    urbanBatcher.addBox(14, 0.19, 78, axialStoneMat, [0, 0.095, 16], { worldUvScale: 0.22 });
    physics.addStaticBox([0, 0.095, 16], [7, 0.095, 39]);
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
    this.updateFlagsFn = hqResult.updateFlags;

    // Register externalized Guanglv Digital Exhibition Check-In Pillar for [F] interaction!
    ctx.registerInteractable({
      id: 'hq-exhibition-pillar',
      kind: 'exhibition-pillar',
      label: '参观广旅数字展厅 · 航拍风采与护照盖章',
      sublabel: '广西旅发集团总部打卡点',
      position: hqResult.checkinWorldPosition,
      radiusM: 5.5,
      stampId: 'hq-exhibition-pillar',
      rewardKey: 'landmark:hq-exhibition-pillar',
      rewardCoins: 100,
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
      // East Qilou Commercial Street: Real Official Guanglv Brand Flagships (positioned clearly curbside!)
      {
        url: CC0_ASSETS.logos.nanningHotelXiaodulai,
        caption: '中华老字号 · 南宁饭店 · 小嘟来美食馆',
        x: 145.6,
        z: 24,
        yaw: Math.PI / 2,
        dark: true,
        w: 4.8,
        h: 2.1,
      },
      {
        url: CC0_ASSETS.logos.gulongshanTonglingBadge,
        caption: '百色靖西 · 古龙山通灵大峡谷',
        x: 166.4,
        z: 24,
        yaw: -Math.PI / 2,
        w: 4.2,
        h: 2.6,
      },
      {
        url: CC0_ASSETS.logos.maoershan,
        caption: '桂林兴安 · 猫儿山华南之巅',
        x: 145.6,
        z: -16,
        yaw: Math.PI / 2,
        w: 4.2,
        h: 2.6,
      },
      {
        url: CC0_ASSETS.logos.danlushanCalligraphy,
        caption: '河池南丹 · 丹炉山 1603 文旅小镇',
        x: 166.4,
        z: -16,
        yaw: -Math.PI / 2,
        w: 4.2,
        h: 2.6,
      },
      {
        url: CC0_ASSETS.logos.tonglingGulongBanner,
        caption: '四峡三洞一水相连 · 广旅山水典范',
        x: 145.6,
        z: -56,
        yaw: Math.PI / 2,
        w: 5.2,
        h: 2.0,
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
      // Bridge deck collider + gentle approach ramps at x=-244..-240 & x=-150..-146
      physics.addStaticBox([-195, 0.23, bz], [46, 0.235, 11]);
      physics.addStaticBox([-242.5, 0.22, bz], [2.4, 0.08, 11], Math.PI * 0.5, 0.15);
      physics.addStaticBox([-147.5, 0.22, bz], [2.4, 0.08, 11], -Math.PI * 0.5, 0.15);
      for (const offset of [-0.3, 0.3]) {
        urbanBatcher.addBox(96, 0.04, 0.2, yellowLineMat, [-195, 0.475, bz + offset]);
      }
      for (const side of [-10.5, 10.5]) {
        urbanBatcher.addBox(94, 1.35, 0.7, curbMat, [-195, 1.0, bz + side], { castShadow: true });
        physics.addStaticBox([-195, 1.2, bz + side], [47, 1.2, 0.5]);
        urbanBatcher.add(archGeo, curbMat, { position: [-195, 0.6, bz + side] }, { cast: true });
      }
    }
    archGeo.dispose();

    // =========================================================================
    // 6. Golden 3-Minute Core Route Street Furniture Density (100% Batched!)
    //    Dynamic Alternating Traffic Lights, Park Benches, Dual Trash Bins & Bollards
    // =========================================================================
    const signalBatcher = new GeometryBatcher();
    const addTrafficLight = (x: number, z: number, yaw: number, axis: 'ns' | 'ew') => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      urbanBatcher.addCylinder(0.14, 0.18, 6.2, 6, darkMetalMat, [x, 3.1, z]);
      urbanBatcher.addBox(3.6, 0.22, 0.22, darkMetalMat, [x + cos * 1.6, 5.9, z - sin * 1.6], {
        rotationY: yaw,
      });
      urbanBatcher.addBox(1.55, 0.52, 0.36, darkMetalMat, [x + cos * 2.25, 5.55, z - sin * 2.25], {
        rotationY: yaw,
      });
      const rMat = axis === 'ew' ? ewRedMat : nsRedMat;
      const aMat = axis === 'ew' ? ewAmberMat : nsAmberMat;
      const gMat = axis === 'ew' ? ewGreenMat : nsGreenMat;
      signalBatcher.addBox(0.28, 0.28, 0.42, rMat, [x + cos * 1.75, 5.55, z - sin * 1.75], {
        rotationY: yaw,
      });
      signalBatcher.addBox(0.28, 0.28, 0.42, aMat, [x + cos * 2.25, 5.55, z - sin * 2.25], {
        rotationY: yaw,
      });
      signalBatcher.addBox(0.28, 0.28, 0.42, gMat, [x + cos * 2.75, 5.55, z - sin * 2.75], {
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

    // Traffic lights guarding core intersections (mutually exclusive NS vs EW phases!)
    addTrafficLight(-11, 55, 0, 'ns');
    addTrafficLight(11, 77, Math.PI, 'ns');
    addTrafficLight(-11, 77, Math.PI * 0.5, 'ew');
    addTrafficLight(146, 55, 0, 'ns');
    addTrafficLight(166, 77, Math.PI, 'ns');
    addTrafficLight(146, 77, Math.PI * 0.5, 'ew');
    addTrafficLight(166, 55, -Math.PI * 0.5, 'ew');
    addTrafficLight(-84, 55, 0, 'ns');
    addTrafficLight(84, 55, 0, 'ns');
    scene.add(signalBatcher.flush('hub-traffic-signal-bulbs'));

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
    // Warm sunlit ivory-sandstone tint on CC0 urban buildings + merge shared Kenney colormap into 1 DC!
    const buildingGeos: THREE.BufferGeometry[] = [];
    let sharedBuildingMat: THREE.MeshToonMaterial | null = null;
    batchedBuildings.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshToonMaterial) {
        if (!sharedBuildingMat) {
          sharedBuildingMat = obj.material.clone();
          sharedBuildingMat.color.multiply(new THREE.Color(0xfcefd9));
        }
        const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        for (const k of Object.keys(g.attributes)) {
          if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        }
        buildingGeos.push(g);
      }
    });
    if (sharedBuildingMat && buildingGeos.length > 0) {
      const mergedBuildings = mergeGeometries(buildingGeos, false);
      for (const g of buildingGeos) g.dispose();
      if (mergedBuildings) {
        batchedBuildings.clear();
        const m = new THREE.Mesh(mergedBuildings, sharedBuildingMat);
        m.castShadow = true;
        m.receiveShadow = true;
        batchedBuildings.add(m);
      }
    }
    scene.add(batchedBuildings, batchedProps);

    // =========================================================================
    // 4B. East Qilou (三街两巷骑楼化) Colonnades, Sloped Eaves, Warm Windows & Lanterns
    //     Batched into ~4 Draw Calls for the entire East Commercial Avenue!
    // =========================================================================
    const qilouCreamMat = plazaWarmMat;
    const qilouTimberMat = woodMat;
    const qilouEaveMat = styleUnifier.getToonMaterial(0x284e57);
    const qilouWindowMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.28,
      metalness: 0.1,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0.22,
    });
    styleUnifier.registerWarmMaterial({
      material: qilouWindowMat,
      dayColor: 0x3b6070,
      sunsetColor: 0xffb347,
      dayIntensity: 0.12,
      sunsetIntensity: 0.92,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.4,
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

    const lanternPositions: Array<[number, number, number]> = [];
    const qilouSpans: Array<[number, number]> = [
      [-120, 44],
      [88, 144],
      [188, 240],
    ];
    for (const [zStart, zEnd] of qilouSpans) {
      const segLen = zEnd - zStart;
      const zMid = (zStart + zEnd) * 0.5;
      for (const side of [-1, 1]) {
        const colX = side === -1 ? 144.2 : 167.8;
        const wallX = side === -1 ? 140.2 : 171.8;
        const eaveCenterX = (colX + wallX) * 0.5;
        const eaveW = Math.abs(colX - wallX) + 0.8;

        // Continuous Qilou timber frieze beam & Qinglv sloped canopy roof
        urbanBatcher.addBox(0.55, 0.55, segLen, qilouTimberMat, [colX, 4.45, zMid], {
          castShadow: true,
        });
        urbanBatcher.addBox(eaveW, 0.32, segLen, qilouEaveMat, [eaveCenterX, 4.88, zMid], {
          castShadow: true,
        });
        // Warm recessed backlit shopfront fascia strip behind arcade
        urbanBatcher.addBox(0.18, 1.35, segLen - 4, qilouWindowMat, [wallX, 2.35, zMid]);

        for (let pz = zStart + 2; pz <= zEnd - 2; pz += 8) {
          urbanBatcher.addBox(0.62, 4.3, 0.62, qilouCreamMat, [colX, 2.35, pz], {
            castShadow: true,
          });
          urbanBatcher.addBox(0.84, 0.42, 0.84, qilouTimberMat, [colX, 0.42, pz]);
          if (pz + 4 <= zEnd - 2) {
            lanternPositions.push([colX + (side === -1 ? 0.55 : -0.55), 3.85, pz + 4]);
          }
        }
      }
    }

    if (lanternPositions.length > 0) {
      const lanternGeo = new THREE.SphereGeometry(0.28, 8, 6);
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
    // 10. Nanning "Green City" Subtropical Flora: Royal Palms, Shade Trees, Bougainvillea & Karst
    // =========================================================================
    const treePositions: Array<[number, number, number]> = [];
    const palmPositions: Array<[number, number, number]> = [];
    const flowerPositions: Array<[number, number, number]> = [];

    // Framing plaza boulevard trees & royal palms in stone tree-pits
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
      palmPositions.push([tx, 0.18, tz]);
      urbanBatcher.addBox(2.4, 0.28, 2.4, curbMat, [tx, 0.22, tz]);
      flowerPositions.push([tx + 1.5, 0.18, tz], [tx - 1.5, 0.18, tz]);
    }

    // Iconic Nanning Royal Palm Avenue along Minzu Boulevard (z = 52 & z = 80)
    for (let x = -300; x <= 300; x += 24) {
      if (Math.abs(x) < 58) continue;
      if (Math.abs(x + 195) < 52) continue;
      if (Math.abs(x - 156) < 18 || Math.abs(x - 76) < 12 || Math.abs(x + 76) < 12) continue;
      palmPositions.push([x, 0, 52], [x, 0, 80]);
      if (Math.abs(x) % 48 === 0) {
        flowerPositions.push([x + 3, 0, 52], [x - 3, 0, 80]);
      }
    }
    // Riverfront Park tropical palms, shade trees & bougainvillea beds
    for (let z = -220; z <= 260; z += 22) {
      if (Math.abs(z - 66) < 18 || Math.abs(z + 148) < 18) continue;
      palmPositions.push([-128, 0, z]);
      treePositions.push([-256, 0, z], [-282, 0, z + 10]);
      if (z % 44 === 0) flowerPositions.push([-133, 0.16, z + 8]);
    }
    // Plaza & East Qilou corner bougainvillea accents
    for (const [fx, fy, fz] of [
      [-10, 0.16, 48],
      [10, 0.16, 48],
      [-10, 0.16, 2],
      [10, 0.16, 2],
      [145, 0.22, 50],
      [167, 0.22, 50],
      [145, 0.22, 82],
      [167, 0.22, 82],
      [-146, 0.2, 54],
      [-146, 0.2, 78],
    ] as Array<[number, number, number]>) {
      flowerPositions.push([fx, fy, fz]);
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
    scene.add(
      createInstancedTrees(styleUnifier, treePositions, 2026),
      createNanningPalmTrees(styleUnifier, palmPositions, 2027),
      createBougainvilleaBeds(styleUnifier, flowerPositions, 2028)
    );

    // Flush ALL batched roads, curbs, lines, arrows, crosswalks, plazas, sidewalks, bridges & street furniture!
    // =========================================================================
    // 11. Dynamic Living World Details (Fountain Spray, Micro-Stalls + Steam,
    //     Yongjiang Viewing Pavilion & Riverboats, 2 New Landmarks, AI Traffic)
    // =========================================================================

    // 11A. Plaza Fountain Dynamic Water Droplets (1 Draw Call!)
    const fCount = 72;
    const fPositions = new Float32Array(fCount * 3);
    for (let i = 0; i < fCount; i++) {
      const ang = (i / fCount) * Math.PI * 2 + (i % 5) * 0.2;
      const spd = 1.6 + (i % 4) * 0.45;
      this.fountainState.push({
        vx: Math.cos(ang) * spd,
        vy: 3.2 + (i % 3) * 0.65,
        vz: Math.sin(ang) * spd,
        life: (i / fCount) * 0.9,
        maxLife: 0.9,
      });
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPositions, 3));
    const fMat = new THREE.PointsMaterial({
      color: 0xe0f7ff,
      size: 0.24,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    this.fountainPoints = new THREE.Points(fGeo, fMat);
    scene.add(this.fountainPoints);

    // 11B. East Qilou Street Micro-Stalls:「老友粉」「广西酸嘢」「八桂茗茶」(batched into urbanBatcher!)
    const stallRedMat = styleUnifier.getToonMaterial(0xdc2626);
    const stallGreenMat = tealMat;
    const addStreetStall = (
      sx: number,
      sz: number,
      yaw: number,
      awningMat: THREE.Material,
      title: string,
      sub: string,
      bgHex: string
    ) => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      urbanBatcher.addBox(3.2, 0.95, 1.25, woodMat, [sx, 0.7, sz], { rotationY: yaw, castShadow: true });
      urbanBatcher.addBox(3.4, 0.22, 1.6, awningMat, [sx, 2.75, sz], { rotationY: yaw, castShadow: true });
      for (const lx of [-1.45, 1.45]) {
        for (const lz of [-0.55, 0.55]) {
          urbanBatcher.addCylinder(0.05, 0.06, 1.65, 6, darkMetalMat, [
            sx + lx * cos - lz * sin,
            1.95,
            sz - lx * sin + lz * cos,
          ]);
        }
      }
      // Two low stools beside stall
      for (const ox of [-0.75, 0.75]) {
        urbanBatcher.addCylinder(0.24, 0.24, 0.42, 8, qilouCreamMat, [
          sx + ox * cos + 1.05 * sin,
          0.42,
          sz - ox * sin + 1.05 * cos,
        ]);
      }
      addFramedSign(
        sx + sin * 0.4,
        3.25,
        sz + cos * 0.4,
        2.8,
        0.85,
        yaw,
        createCleanSignTexture(title, sub, bgHex, '#fef08a'),
        false
      );
    };
    addStreetStall(142.3, 6, Math.PI / 2, stallRedMat, '南宁老友粉摊', '现煮酸笋豆豉 · 热气腾腾', '#991b1b');
    addStreetStall(169.7, 2, -Math.PI / 2, stallGreenMat, '广西新鲜酸嘢', '青芒木瓜 · 脆甜开胃', '#166534');
    addStreetStall(142.3, -32, Math.PI / 2, tealMat, '八桂六堡茗茶', '非遗茶香 · 歇脚品茗', '#0f766e');

    // Warm rising steam particles above 老友粉 pot (1 Draw Call!)
    const sCount = 18;
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      this.steamState.push({
        x0: 142.6 + ((i % 3) - 1) * 0.25,
        z0: 6 + (Math.floor(i / 3) % 2 - 0.5) * 0.3,
        phase: (i / sCount) * 1.4,
      });
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.steamPoints = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xf8fafc, size: 0.34, transparent: true, opacity: 0.48, depthWrite: false })
    );
    scene.add(this.steamPoints);

    // 11C. West Yongjiang Waterfront Viewing Pavilion (观景凉亭, batched!) & 2 Riverboats
    const pavX = -134;
    const pavZ = -22;
    urbanBatcher.addCylinder(3.4, 3.6, 0.28, 6, plazaWarmMat, [pavX, 0.38, pavZ]);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      urbanBatcher.addCylinder(0.14, 0.16, 3.2, 6, qilouTimberMat, [
        pavX + Math.cos(a) * 2.75,
        2.1,
        pavZ + Math.sin(a) * 2.75,
      ]);
    }
    const pavRoofGeo = new THREE.ConeGeometry(4.1, 1.65, 6);
    urbanBatcher.add(pavRoofGeo, qilouEaveMat, { position: [pavX, 4.45, pavZ] }, { cast: true });
    pavRoofGeo.dispose();
    const pavFinialGeo = new THREE.SphereGeometry(0.24, 8, 6);
    urbanBatcher.add(pavFinialGeo, goldMat, { position: [pavX, 5.38, pavZ] });
    pavFinialGeo.dispose();

    // 2 Stylized Yongjiang Cruise Boats (2 single-mesh boats = 2 Draw Calls!)
    const buildCruiseBoat = (accentMat: THREE.Material) => {
      const b = new GeometryBatcher();
      b.addBox(3.4, 0.9, 10.5, qilouCreamMat, [0, 0.45, 0], { castShadow: true });
      b.addBox(2.8, 1.35, 6.4, tealMat, [0, 1.5, 0.4], { castShadow: true });
      b.addBox(3.1, 0.24, 7.0, accentMat, [0, 2.28, 0.4]);
      const g = b.flush('yongjiang-cruise-boat');
      scene.add(g);
      return g;
    };
    this.riverBoats.push(
      { obj: buildCruiseBoat(goldMat), x: -180, zMin: -125, zMax: 220, dir: 1, speed: 5.5, phase: 0 },
      { obj: buildCruiseBoat(qilouEaveMat), x: -210, zMin: -125, zMax: 220, dir: -1, speed: 4.8, phase: 2.1 }
    );

    // 11D. Two New Lightweight Landmark Check-In Pillars (completes 3/6 Hub Passport!)
    const addLandmarkPillar = (
      id: string,
      label: string,
      sublabel: string,
      px: number,
      py: number,
      pz: number,
      yaw: number,
      logoUrl: string
    ) => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      urbanBatcher.addBox(2.0, 0.26, 1.2, planterStoneMat, [px, py + 0.13, pz], { rotationY: yaw, castShadow: true });
      urbanBatcher.addBox(1.55, 2.9, 0.34, darkMetalMat, [px, py + 1.65, pz], { rotationY: yaw, castShadow: true });
      urbanBatcher.addBox(1.7, 0.16, 0.42, goldMat, [px, py + 3.16, pz], { rotationY: yaw });

      const tex = createOfficialLightboxTexture(logoUrl, `按 [F] ${sublabel}`, true);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(1.42, 2.15),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      );
      face.position.set(px + sin * 0.2, py + 1.65, pz + cos * 0.2);
      face.rotation.y = yaw;
      scene.add(face);

      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.42, 0),
        new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
      );
      beacon.position.set(px, py + 3.85, pz);
      scene.add(beacon);
      this.extraBeacons.push({ obj: beacon, baseY: py + 3.85, phase: px * 0.1 });

      physics.addStaticBox([px, py + 1.5, pz], [0.85, 1.5, 0.4], yaw);
      ctx.registerInteractable({
        id,
        kind: 'landmark',
        label,
        sublabel,
        position: [px, py, pz],
        radiusM: 5.5,
        stampId: id,
        rewardKey: `landmark:${id}`,
        rewardCoins: 100,
      });
    };

    const planterStoneMat = plazaWarmMat;
    addLandmarkPillar(
      'nanning-hotel-pillar',
      '打卡 · 中华老字号南宁饭店',
      '南宁饭店骑楼打卡点',
      143.5,
      0.22,
      20,
      Math.PI / 2,
      CC0_ASSETS.logos.nanningHotelXiaodulai
    );
    addLandmarkPillar(
      'yongjiang-bridge-pillar',
      '打卡 · 邕江观景桥滨水风光',
      '邕江观景桥打卡点',
      -143,
      0.2,
      53,
      Math.PI * 0.25,
      CC0_ASSETS.logos.guanglvChengyangCobrand
    );

    // 11E. Low-Cost AI Cruising Vehicles & E-Scooters (closed loop, red-light & player yield!)
    const buildMergedAiCar = async (url: string, targetLengthMeters: number) => {
      const inst = await assetKit.instantiate(url, styleUnifier, {
        targetLengthMeters,
        yawOffset: Math.PI,
        unifyToon: true,
        paletteBlend: 0,
      });
      if (!inst) return null;
      inst.root.updateMatrixWorld(true);
      const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
      inst.root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
        const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
        if (!mat) return;
        const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        g.applyMatrix4(obj.matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        for (const k of Object.keys(g.attributes)) {
          if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        }
        const arr = buckets.get(mat);
        if (arr) arr.push(g);
        else buckets.set(mat, [g]);
      });
      const group = new THREE.Group();
      for (const [mat, geos] of buckets.entries()) {
        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (merged) {
          const m = new THREE.Mesh(merged, mat);
          m.castShadow = true;
          group.add(m);
        }
      }
      return group;
    };

    const buildMergedAiScooter = (colorHex: number) => {
      const sb = new GeometryBatcher();
      const sBodyMat = styleUnifier.getToonMaterial(colorHex);
      sb.addBox(0.46, 0.56, 1.45, sBodyMat, [0, 0.52, 0], { castShadow: true });
      sb.addBox(0.42, 0.72, 0.35, tealMat, [0, 1.05, 0.1]); // rider torso
      const g = sb.flush('ai-escooter');
      return g;
    };

    const loopA: Array<[number, number]> = [
      [-72.5, 70.5],
      [160.0, 70.5],
      [160.0, -152.5],
      [-79.5, -152.5],
    ];
    const loopB: Array<[number, number]> = [
      [-315.5, 70.5],
      [152.0, 70.5],
      [152.0, 260.5],
      [-324.5, 260.5],
    ];

    const [aiTaxi, aiSuv, aiSedan] = await Promise.all([
      buildMergedAiCar(CC0_ASSETS.cars.taxi, 4.3),
      buildMergedAiCar(CC0_ASSETS.cars.suvLuxury, 4.55),
      buildMergedAiCar(CC0_ASSETS.cars.sedanSports, 4.4),
    ]);

    const spawnAi = (obj: THREE.Object3D | null, waypoints: Array<[number, number]>, segIdx: number, segProgress: number, maxSpeed: number) => {
      if (!obj) return;
      const a = waypoints[segIdx];
      const b = waypoints[(segIdx + 1) % waypoints.length];
      const x = a[0] + (b[0] - a[0]) * segProgress;
      const z = a[1] + (b[1] - a[1]) * segProgress;
      const yaw = Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]));
      obj.position.set(x, 0.08, z);
      obj.rotation.y = yaw;
      scene.add(obj);
      this.aiCruisers.push({ root: obj, waypoints, segIdx, segProgress, maxSpeed, curSpeed: maxSpeed, x, z, yaw });
    };

    spawnAi(aiTaxi, loopA, 0, 0.15, 11.5);
    spawnAi(aiSuv, loopA, 1, 0.45, 11.0);
    spawnAi(aiSedan, loopB, 0, 0.25, 13.0);
    spawnAi(buildMergedAiScooter(0x10b981), loopA, 0, 0.65, 8.8);
    spawnAi(buildMergedAiScooter(0xf59e0b), loopB, 1, 0.35, 8.6);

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

  public update(dt: number, ctx: WorldRuntimeContext): void {
    this.elapsed += dt;

    // Gentle drifting sky clouds (0 extra Draw Calls!)
    if (this.cloudsMesh) {
      this.cloudsMesh.rotation.y += dt * 0.0055;
    }

    // Waving HQ ceremonial flags
    this.updateFlagsFn?.(this.elapsed);

    // Cycle dynamic alternating traffic signals (24s period: 10s green, 2s amber, 12s red)
    if (this.signalMats) {
      const cycle = this.elapsed % 24;
      const ewGreen = cycle < 10;
      const ewAmber = cycle >= 10 && cycle < 12;
      const ewRed = cycle >= 12;
      const nsGreen = cycle >= 12 && cycle < 22;
      const nsAmber = cycle >= 22;
      const nsRed = cycle < 12;
      this.ewRedActive = ewRed || ewAmber;
      this.nsRedActive = nsRed || nsAmber;

      this.signalMats.ewGreen.color.setHex(ewGreen ? 0x22c55e : 0x10381e);
      this.signalMats.ewAmber.color.setHex(ewAmber ? 0xfbbf24 : 0x3d2c0a);
      this.signalMats.ewRed.color.setHex(ewRed ? 0xef4444 : 0x3f1515);
      this.signalMats.nsGreen.color.setHex(nsGreen ? 0x22c55e : 0x10381e);
      this.signalMats.nsAmber.color.setHex(nsAmber ? 0xfbbf24 : 0x3d2c0a);
      this.signalMats.nsRed.color.setHex(nsRed ? 0xef4444 : 0x3f1515);
    }

    if (this.fountainRing) {
      this.fountainRing.rotation.y += dt * 0.75;
      this.fountainRing.position.y = 3.2 + Math.sin(this.elapsed * 2.1) * 0.22;
    }
    if (this.checkinBeacon) {
      this.checkinBeacon.rotation.y += dt * 1.4;
      this.checkinBeacon.position.y = 4.95 + Math.sin(this.elapsed * 2.6) * 0.18;
    }
    for (const b of this.extraBeacons) {
      b.obj.rotation.y += dt * 1.4;
      b.obj.position.y = b.baseY + Math.sin(this.elapsed * 2.5 + b.phase) * 0.16;
    }
    if (this.riverTexture) {
      this.riverTexture.offset.y = (this.elapsed * 0.08) % 1;
    }

    // Update plaza fountain water spray particles
    if (this.fountainPoints) {
      const posAttr = this.fountainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.fountainState.length; i++) {
        const p = this.fountainState[i];
        p.life += dt;
        if (p.life >= p.maxLife) p.life -= p.maxLife;
        const t = p.life;
        const x = p.vx * t;
        const y = 3.65 + p.vy * t - 4.9 * t * t;
        const z = 14 + p.vz * t;
        posAttr.setXYZ(i, x, Math.max(0.82, y), z);
      }
      posAttr.needsUpdate = true;
    }

    // Update Qilou Laoyoufen stall steam wisps
    if (this.steamPoints) {
      const posAttr = this.steamPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.steamState.length; i++) {
        const s = this.steamState[i];
        s.phase = (s.phase + dt * 0.55) % 1.4;
        const u = s.phase / 1.4;
        posAttr.setXYZ(i, s.x0 + Math.sin(this.elapsed * 2.4 + i) * 0.18 * u, 1.35 + u * 1.65, s.z0);
      }
      posAttr.needsUpdate = true;
    }

    // Update Yongjiang tourist riverboats
    for (const boat of this.riverBoats) {
      const nextZ = boat.obj.position.z + boat.dir * boat.speed * dt;
      if (nextZ > boat.zMax) boat.dir = -1;
      else if (nextZ < boat.zMin) boat.dir = 1;
      boat.obj.position.set(boat.x, 0.12 + Math.sin(this.elapsed * 1.8 + boat.phase) * 0.05, nextZ);
      boat.obj.rotation.y = boat.dir > 0 ? Math.PI : 0;
    }

    // Update AI cruising traffic (yields to red traffic signals, active player/vehicle, and leading AI!)
    const activePos = ctx.getActiveActorPosition ? ctx.getActiveActorPosition() : ctx.player.getPosition();
    for (let i = 0; i < this.aiCruisers.length; i++) {
      const car = this.aiCruisers[i];
      const a = car.waypoints[car.segIdx];
      const b = car.waypoints[(car.segIdx + 1) % car.waypoints.length];
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const segLen = Math.hypot(dx, dz) || 1;
      const dirX = dx / segLen;
      const dirZ = dz / segLen;

      let shouldStop = false;

      // 1. Yield to active player or player vehicle ahead in lane
      const pDx = activePos[0] - car.x;
      const pDz = activePos[2] - car.z;
      const pFwd = pDx * dirX + pDz * dirZ;
      const pLat = Math.abs(pDx * dirZ - pDz * dirX);
      if (pFwd > 0 && pFwd < 11.5 && pLat < 3.0) {
        shouldStop = true;
      }

      // 2. Yield to leading AI vehicle
      for (let j = 0; j < this.aiCruisers.length; j++) {
        if (i === j) continue;
        const other = this.aiCruisers[j];
        const oDx = other.x - car.x;
        const oDz = other.z - car.z;
        const oFwd = oDx * dirX + oDz * dirZ;
        const oLat = Math.abs(oDx * dirZ - oDz * dirX);
        if (oFwd > 0 && oFwd < 9.5 && oLat < 2.2) {
          shouldStop = true;
          break;
        }
      }

      // 3. Obey red/amber traffic lights at major intersections (0,66) & (156,66)
      if (!shouldStop) {
        const stopPoints: Array<[number, number, boolean]> = [
          [-16, 70.5, this.ewRedActive],
          [142, 70.5, this.ewRedActive],
          [160, 82, this.nsRedActive],
          [152, 50, this.nsRedActive],
        ];
        for (const [sx, sz, isRed] of stopPoints) {
          if (!isRed) continue;
          const sDx = sx - car.x;
          const sDz = sz - car.z;
          const sFwd = sDx * dirX + sDz * dirZ;
          const sLat = Math.abs(sDx * dirZ - sDz * dirX);
          if (sFwd > 0.5 && sFwd < 12.0 && sLat < 3.0) {
            shouldStop = true;
            break;
          }
        }
      }

      const targetSpeed = shouldStop ? 0 : car.maxSpeed;
      car.curSpeed += (targetSpeed - car.curSpeed) * Math.min(1, dt * (shouldStop ? 6.5 : 3.2));
      car.segProgress += (car.curSpeed * dt) / segLen;
      while (car.segProgress >= 1) {
        car.segProgress -= 1;
        car.segIdx = (car.segIdx + 1) % car.waypoints.length;
      }

      const na = car.waypoints[car.segIdx];
      const nb = car.waypoints[(car.segIdx + 1) % car.waypoints.length];
      car.x = na[0] + (nb[0] - na[0]) * car.segProgress;
      car.z = na[1] + (nb[1] - na[1]) * car.segProgress;
      const targetYaw = Math.atan2(-(nb[0] - na[0]), -(nb[1] - na[1]));
      const yawDiff = Math.atan2(Math.sin(targetYaw - car.yaw), Math.cos(targetYaw - car.yaw));
      car.yaw += yawDiff * Math.min(1, dt * 8);

      const onBridge = Math.abs(car.z - 66) < 12 && car.x > -243 && car.x < -147;
      car.root.position.set(car.x, onBridge ? 0.47 : 0.08, car.z);
      car.root.rotation.y = car.yaw;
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
    this.aiCruisers = [];
    this.extraBeacons = [];
    this.fountainRing = null;
    this.checkinBeacon = null;
    this.fountainPoints = null;
    this.fountainState = [];
    this.steamPoints = null;
    this.steamState = [];
    this.riverBoats = [];
    this.cloudsMesh = null;
    this.updateFlagsFn = null;
    this.riverTexture = null;
    this.signalMats = null;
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
