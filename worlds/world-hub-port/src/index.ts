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
  SpatialRegistry,
  TIME_OF_DAY_CONFIGS,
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
  type SpatialAuditReport,
  type StaticCC0Placement,
  type WorldRuntimeContext,
} from '@guanglv/engine-core';

import {
  spawnAiTrafficFleet,
  updateAiTrafficFleet,
  type AiCruiserAgent,
} from './ai-traffic';
import { buildHqWestCulturalPark } from './hq-west-park';
import { HUB_PORT_META } from './meta';
import {
  spawnHubNpcCrowd,
  type NpcCrowdController,
  type NpcCrowdTelemetry,
} from './npc-crowd';
import {
  buildPlazaSkyAndCorridors,
  type PlazaSkyEnrichmentResult,
} from './plaza-sky-enrichment';
import { buildEastQilouDistrict, type QilouDistrictResult } from './qilou-district';
import {
  createCitySeatSystem,
  type CitySeatController,
  type SeatSystemTelemetry,
} from './seat-system';
import {
  buildWestbankCampAndTrack,
  type WestbankBuildResult,
} from './westbank-camp-track';
import {
  buildYongjiangWaterfront,
  type WaterfrontBuildResult,
} from './yongjiang-waterfront';

export { HUB_PORT_META };

export interface HubM2Diagnostics {
  interactableIds: string[];
  miniGameSlotMap: Record<string, string>;
  balloonsCount: number;
  parkedCarsCount: number;
  getNpcTelemetry: () => NpcCrowdTelemetry;
  triggerHornTest: (origin?: [number, number, number]) => number;
  getSeatTelemetry: () => SeatSystemTelemetry;
  sitAtNearest: () => boolean;
  standUp: () => void;
}

declare global {
  interface Window {
    __guanglvSpatialAudit?: SpatialAuditReport;
    __guanglvHubM2?: HubM2Diagnostics;
  }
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
  canvas.width = 768;
  canvas.height = 200;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, 768, 200);
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 748, 180);

    // Auto-fit title font size so long Chinese titles NEVER clip or distort!
    const maxTitleW = 688;
    let titleSize = 62;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    while (titleSize > 30) {
      ctx.font = `900 ${titleSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      if (ctx.measureText(title).width <= maxTitleW) break;
      titleSize -= 4;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title, 384, 78, maxTitleW);

    const maxSubW = 688;
    let subSize = 30;
    while (subSize > 18) {
      ctx.font = `700 ${subSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
      if (ctx.measureText(subtitle).width <= maxSubW) break;
      subSize -= 2;
    }
    ctx.fillStyle = accentColor;
    ctx.fillText(subtitle, 384, 148, maxSubW);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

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
  private instancedBeacons: THREE.InstancedMesh | null = null;
  private instancedBeaconMeta: Array<{ x: number; baseY: number; z: number; phase: number }> = [];
  private readonly beaconDummy = new THREE.Object3D();
  private npcCrowd: NpcCrowdController | null = null;
  private seatSystem: CitySeatController | null = null;
  private aiCruisers: AiCruiserAgent[] = [];
  private cloudsMesh: THREE.Object3D | null = null;
  private updateFlagsFn: ((elapsedSec: number) => void) | null = null;
  private fountainPoints: THREE.Points | null = null;
  private fountainState: FountainParticle[] = [];
  private waterfront: WaterfrontBuildResult | null = null;
  private qilou: QilouDistrictResult | null = null;
  private westbank: WestbankBuildResult | null = null;
  private plazaSky: PlazaSkyEnrichmentResult | null = null;
  private ewRedActive = false;
  private nsRedActive = true;
  private elapsed = 0;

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
    this.npcCrowd?.dispose();
    this.npcCrowd = null;
    this.seatSystem?.dispose();
    this.seatSystem = createCitySeatSystem();
    this.aiCruisers = [];
    this.extraBeacons = [];
    this.instancedBeacons = null;
    this.instancedBeaconMeta = [];
    this.fountainState = [];
    this.waterfront = null;
    this.qilou = null;
    this.westbank = null;
    this.plazaSky = null;
    this.elapsed = 0;

    // Single-Source-of-Truth Spatial & Collision Registry for automated layout QA!
    const spatial = new SpatialRegistry();

    styleUnifier.applyAtmosphere(scene, {
      shadowBounds: 260,
      useSkyDome: true,
    });
    const skyDome = scene.getObjectByName('guanglv-sky-dome');
    this.cloudsMesh = (skyDome?.userData.cloudsMesh as THREE.Object3D | undefined) ?? null;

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
      CC0_ASSETS.cars.sedanSports,
      CC0_ASSETS.cars.hatchbackSports,
      CC0_ASSETS.cars.suvLuxury,
      CC0_ASSETS.cars.taxi,
      CC0_ASSETS.cars.delivery,
    ]);

    const meadowEastMat = new THREE.MeshLambertMaterial({
      map: createGrassMeadowTexture(35, 54),
    });
    const meadowWestMat = new THREE.MeshLambertMaterial({
      map: createGrassMeadowTexture(16, 54),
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
    const woodMat = styleUnifier.getToonMaterial(0x7c4a26);
    const tealMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);
    const goldMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);
    const qilouEaveMat = styleUnifier.getToonMaterial(0x284e57);

    const fountainWaterMat = new THREE.MeshStandardMaterial({
      map: createWaterRippleTexture(2, 2),
      roughness: 0.14,
      metalness: 0.34,
      envMapIntensity: 1.5,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.16,
    });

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

    const urbanBatcher = new GeometryBatcher();

    // =========================================================================
    // 1. Split East/West Subtropical Terrain leaving a REAL Sunken Yongjiang River Channel!
    //    River channel: x ∈ [-237, -153] (84m wide) — true sunken riverbed & GLSL water below y=0!
    // =========================================================================
    const eastMeadow = new THREE.Mesh(new THREE.PlaneGeometry(693, 1080), meadowEastMat);
    eastMeadow.rotation.x = -Math.PI / 2;
    eastMeadow.position.set(193.5, 0, 0); // covers x ∈ [-153, +540]
    eastMeadow.receiveShadow = true;
    scene.add(eastMeadow);

    const westMeadow = new THREE.Mesh(new THREE.PlaneGeometry(303, 1080), meadowWestMat);
    westMeadow.rotation.x = -Math.PI / 2;
    westMeadow.position.set(-388.5, 0, 0); // covers x ∈ [-540, -237]
    westMeadow.receiveShadow = true;
    scene.add(westMeadow);

    // Continuous level physics floor at y=0 (bridges sit seamlessly flush at y=0.08 visual -> ZERO lockup!)
    physics.addStaticBox([0, -1, 0], [540, 1, 540]);
    physics.addStaticBox([0, 5, -490], [500, 5, 3]);
    physics.addStaticBox([0, 5, 490], [500, 5, 3]);
    physics.addStaticBox([-490, 5, 0], [3, 5, 500]);
    physics.addStaticBox([490, 5, 0], [3, 5, 500]);

    // =========================================================================
    // 2. Intersection-Aware Asphalt Road Network + Spatial Clearance Registration
    // =========================================================================
    interface RoadDef {
      id: string;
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
      { id: 'minzu-blvd', x: 0, z: 66, w: 20, len: 658, orientation: 'ew', doubleYellow: true },
      { id: 'north-ring', x: 0, z: -148, w: 18, len: 658, orientation: 'ew', doubleYellow: true },
      { id: 'south-ring', x: 0, z: 265, w: 18, len: 658, orientation: 'ew', doubleYellow: true },
      { id: 'qilou-cross', x: 200, z: 165, w: 14, len: 240, orientation: 'ew', doubleYellow: false },
      { id: 'south-axis', x: 0, z: 165, w: 20, len: 200, orientation: 'ns', doubleYellow: true },
      { id: 'north-express', x: 0, z: -246, w: 18, len: 204, orientation: 'ns', doubleYellow: true },
      { id: 'hq-west-lane', x: -76, z: -41, w: 14, len: 218, orientation: 'ns', doubleYellow: false },
      { id: 'hq-east-lane', x: 76, z: -41, w: 14, len: 218, orientation: 'ns', doubleYellow: false },
      { id: 'qilou-ave', x: 156, z: 58, w: 16, len: 418, orientation: 'ns', doubleYellow: true },
      { id: 'west-ring', x: -320, z: 58, w: 18, len: 430, orientation: 'ns', doubleYellow: true },
      { id: 'east-ring', x: 320, z: 58, w: 18, len: 430, orientation: 'ns', doubleYellow: true },
    ];

    for (const r of roadDefs) {
      spatial.registerBox(
        `road-${r.id}`,
        'road-clearance',
        [r.x, 2.0, r.z],
        [r.orientation === 'ew' ? r.len : r.w, 4.0, r.orientation === 'ew' ? r.w : r.len],
        { hasCollider: false, hardBlocker: false }
      );
    }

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

      const asphaltCuts: Array<[number, number]> = [];
      if (orientation === 'ns') {
        for (const ix of intersections) {
          if (ix.ns === road) asphaltCuts.push([ix.minZ, ix.maxZ]);
        }
      } else if (z === 66 || z === -148 || z === 265) {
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

      for (const side of [-1, 1]) {
        const curbPos = (orientation === 'ew' ? z : x) + side * (w * 0.5 + curbT * 0.5);
        const curbCuts: Array<[number, number]> = [];
        if (orientation === 'ew') {
          if (z === 66 || z === -148 || z === 265) curbCuts.push(riverBridgeCut);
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

      const markingCuts: Array<[number, number]> = [];
      if (orientation === 'ew') {
        if (z === 66 || z === -148 || z === 265) markingCuts.push(riverBridgeCut);
        for (const ix of intersections) {
          if (ix.ew === road) markingCuts.push([ix.minX - 6.8, ix.maxX + 6.8]);
        }
      } else {
        for (const ix of intersections) {
          if (ix.ns === road) markingCuts.push([ix.minZ - 6.8, ix.maxZ + 6.8]);
        }
        if (x === 156) markingCuts.push([9.2, 14.8]);
      }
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

      if (w >= 16 && len >= 160) {
        const laneOff = w * 0.26;
        const step = 18;
        const half = len * 0.5 - 24;
        const center = orientation === 'ew' ? x : z;
        for (let p = -half; p <= half; p += step) {
          const segS = center + p - 2.6;
          const segE = center + p + 2.6;
          if (markingCuts.some(([cMin, cMax]) => segE > cMin && segS < cMax)) continue;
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
            urbanBatcher.addCylinder(0.45, 0.45, 0.09, 10, darkMetalMat, [mx, 0.055, mz], {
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

    for (const ix of intersections) {
      const { ew, ns, minX, maxX, minZ, maxZ } = ix;
      if (ns.z - ns.len * 0.5 < minZ - 14) {
        addCrosswalk(ns.x, minZ - 2.6, ns.w - 2.2, false);
        addStopLine(ns.x - ns.w * 0.25, minZ - 5.6, ns.w * 0.44, false);
      }
      if (ns.z + ns.len * 0.5 > maxZ + 14) {
        addCrosswalk(ns.x, maxZ + 2.6, ns.w - 2.2, false);
        addStopLine(ns.x + ns.w * 0.25, maxZ + 5.6, ns.w * 0.44, false);
      }
      if (ew.x - ew.len * 0.5 < minX - 14) {
        addCrosswalk(minX - 2.6, ew.z, ew.w - 2.2, true);
        addStopLine(minX - 5.6, ew.z + ew.w * 0.25, ew.w * 0.44, true);
      }
      if (ew.x + ew.len * 0.5 > maxX + 14) {
        addCrosswalk(maxX + 2.6, ew.z, ew.w - 2.2, true);
        addStopLine(maxX + 5.6, ew.z - ew.w * 0.25, ew.w * 0.44, true);
      }
    }
    addCrosswalk(0, 53.5, 16, false);
    addCrosswalk(156, 12, 14, false);

    addLaneArrow(151.5, 34, 0);
    addLaneArrow(160.5, 34, Math.PI);
    addLaneArrow(42, 61.5, Math.PI / 2);
    addLaneArrow(42, 70.5, -Math.PI / 2);
    addLaneArrow(-42, 61.5, Math.PI / 2);
    addLaneArrow(-42, 70.5, -Math.PI / 2);
    addLaneArrow(0, -190, 0);

    // =========================================================================
    // 3. District 1: 108m 广西旅发集团总部大楼 + Plaza Forecourt (Zero LED Air-Wall!)
    // =========================================================================
    urbanBatcher.addBox(132, 0.16, 188, granitePlazaMat, [0, 0.08, -40], { worldUvScale: 0.14 });
    physics.addStaticBox([0, 0.08, -40], [66, 0.08, 94]);
    urbanBatcher.addBox(14, 0.19, 78, axialStoneMat, [0, 0.095, 16], { worldUvScale: 0.22 });
    physics.addStaticBox([0, 0.095, 16], [7, 0.095, 39]);
    for (let mz = 44; mz >= -10; mz -= 14) {
      urbanBatcher.addBox(4.2, 0.205, 0.45, tealMat, [0, 0.102, mz]);
    }
    for (const bx of [-7.3, 7.3]) {
      urbanBatcher.addBox(0.5, 0.21, 78, curbMat, [bx, 0.105, 16]);
    }

    const hqResult = createGuanglvHQComplex(styleUnifier, physics, [0, 0, -44], spatial);
    scene.add(hqResult.group);
    this.videoElement = hqResult.videoElement;
    this.checkinBeacon = hqResult.checkinBeacon;
    this.updateFlagsFn = hqResult.updateFlags;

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

    // Grand Central Circular Fountain & Dynamic Spray
    urbanBatcher.addCylinder(7.0, 7.6, 0.65, 28, plazaWarmMat, [0, 0.4, 14]);
    urbanBatcher.addCylinder(6.0, 6.0, 0.14, 24, fountainWaterMat, [0, 0.73, 14], { castShadow: false });
    const spireGeo = new THREE.ConeGeometry(1.05, 3.4, 8);
    urbanBatcher.add(spireGeo, tealMat, { position: [0, 2.35, 14] }, { cast: true });
    spireGeo.dispose();

    const fountainRing = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.15, 8, 24), goldMat);
    fountainRing.position.set(0, 3.2, 14);
    fountainRing.rotation.x = Math.PI * 0.35;
    scene.add(fountainRing);
    this.fountainRing = fountainRing;
    physics.addStaticCylinder([0, 1.5, 14], 1.5, 7.2);

    // Helper: 2-DC framed signboard / lightbox WITH automatic matching pole colliders when freestanding!
    const addFramedSign = (
      id: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      yaw: number,
      tex: THREE.CanvasTexture,
      withPoles = true,
      poleHeight = 3.2,
      registerAsLightbox = false
    ) => {
      urbanBatcher.addBox(w + 0.24, h + 0.24, 0.22, darkMetalMat, [x, y, z], {
        rotationY: yaw,
        castShadow: true,
      });
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      if (withPoles) {
        for (const offset of [-w * 0.38, w * 0.38]) {
          const px = x + offset * cos;
          const pz = z - offset * sin;
          urbanBatcher.addCylinder(0.11, 0.13, poleHeight, 6, darkMetalMat, [
            px,
            poleHeight * 0.5,
            pz,
          ]);
          physics.addStaticCylinder([px, poleHeight * 0.5, pz], poleHeight * 0.5, 0.2);
        }
        if (registerAsLightbox) {
          const sx = Math.abs(cos) * w + Math.abs(sin) * 0.45;
          const sz = Math.abs(sin) * w + Math.abs(cos) * 0.45;
          spatial.registerBox(id, 'lightbox', [x, poleHeight * 0.5, z], [sx, poleHeight, sz], {
            hasCollider: true,
            hardBlocker: true,
          });
        }
      }
      const faceMat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide });
      const frontGeo = new THREE.PlaneGeometry(w, h);
      const isDoubleSided = withPoles || id === 'sign-plaza-coffee-truck' || id === 'sign-track-entrance';
      if (isDoubleSided) {
        // Double-sided signboard merged into 1 single Mesh (1 DC total — zero ugly black backs!)
        const backGeo = new THREE.PlaneGeometry(w, h);
        backGeo.rotateY(Math.PI);
        frontGeo.translate(0, 0, 0.14);
        backGeo.translate(0, 0, -0.14);
        const mergedFace = mergeGeometries([frontGeo, backGeo], false);
        frontGeo.dispose();
        backGeo.dispose();
        if (mergedFace) {
          const plane = new THREE.Mesh(mergedFace, faceMat);
          plane.position.set(x, y, z);
          plane.rotation.y = yaw;
          scene.add(plane);
        }
      } else {
        const plane = new THREE.Mesh(frontGeo, faceMat);
        plane.position.set(x + sin * 0.14, y, z + cos * 0.14);
        plane.rotation.y = yaw;
        scene.add(plane);
      }
    };

    // E-Scooter Sharing Station Pad + Showroom Test-Drive Deck
    urbanBatcher.addBox(12, 0.2, 16, sidewalkMat, [-16, 0.1, 39], { worldUvScale: 0.25 });
    urbanBatcher.addBox(12.4, 0.12, 0.35, tealMat, [-16, 0.2, 31.1]);
    urbanBatcher.addBox(12.4, 0.12, 0.35, tealMat, [-16, 0.2, 46.9]);
    addFramedSign(
      'sign-escooter-deck',
      -16,
      3.4,
      30.8,
      5.4,
      1.65,
      0,
      createCleanSignTexture('南宁共享小电驴', '走近按 [F] 立即骑行 · 绿城漫游', '#0f766e', '#fde047'),
      true,
      3.2,
      true
    );

    urbanBatcher.addBox(20, 0.2, 20, sidewalkMat, [20, 0.1, 38], { worldUvScale: 0.22 });
    urbanBatcher.addBox(20.4, 0.12, 0.35, goldMat, [20, 0.2, 28.1]);
    urbanBatcher.addBox(20.4, 0.12, 0.35, goldMat, [20, 0.2, 47.9]);
    addFramedSign(
      'sign-showroom-deck',
      20,
      3.4,
      27.8,
      6.0,
      1.65,
      0,
      createCleanSignTexture('广旅名车试驾广场', '跑车 · 越野SUV · 接驳车 自由换乘', '#115e59', '#fef08a'),
      true,
      3.2,
      true
    );

    // =========================================================================
    // 4. District 2: Architecturally Integrated East Qilou Commercial Street & Background Skyline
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

    // Build genuine integrated上楼下廊 Qilou District with deterministic slot zoning!
    this.qilou = buildEastQilouDistrict(
      scene,
      urbanBatcher,
      physics,
      styleUnifier,
      spatial,
      this.seatSystem,
      (x, y, z, w, h, yaw, title, sub, bgHex, withPoles = false) => {
        addFramedSign(
          `qilou-sign-${x}-${z}`,
          x,
          y,
          z,
          w,
          h,
          yaw,
          createCleanSignTexture(title, sub, bgHex, '#fef08a'),
          withPoles
        );
      },
      { plazaWarmMat, woodMat, darkMetalMat, tealMat, qilouEaveMat }
    );

    // Background CC0 Skyline Blocks positioned cleanly BEHIND the Qilou rooftops (x=112 W / x=202 E)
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
      // West backdrop behind West Qilou block
      { url: commercialPool[0], x: 112, z: -102, yaw: Math.PI / 2, height: 22 },
      { url: commercialPool[1], x: 112, z: -66, yaw: Math.PI / 2, height: 26 },
      { url: commercialPool[2], x: 112, z: -30, yaw: Math.PI / 2, height: 21 },
      { url: commercialPool[3], x: 112, z: 8, yaw: Math.PI / 2, height: 28 },
      { url: commercialPool[5], x: 112, z: 114, yaw: Math.PI / 2, height: 24 },
      { url: commercialPool[7], x: 112, z: 214, yaw: Math.PI / 2, height: 24 },

      // East backdrop behind East Qilou block
      { url: commercialPool[3], x: 204, z: -102, yaw: -Math.PI / 2, height: 26 },
      { url: commercialPool[4], x: 204, z: -64, yaw: -Math.PI / 2, height: 22 },
      { url: commercialPool[5], x: 204, z: -26, yaw: -Math.PI / 2, height: 30 },
      { url: commercialPool[6], x: 204, z: 12, yaw: -Math.PI / 2, height: 24 },
      { url: commercialPool[1], x: 204, z: 116, yaw: -Math.PI / 2, height: 25 },
      { url: commercialPool[4], x: 204, z: 214, yaw: -Math.PI / 2, height: 26 },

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

    const cc0BuildingPlacements: StaticCC0Placement[] = buildingSpecs.map((bp, idx) => ({
      url: bp.url,
      position: [bp.x, 0.22, bp.z],
      yaw: bp.yaw,
      targetHeightMeters: bp.height,
      onCalibrated: (size) => {
        const hx = Math.max(4, size.x * 0.46);
        const hz = Math.max(4, size.z * 0.46);
        physics.addStaticBox([bp.x, bp.height * 0.5, bp.z], [hx, bp.height * 0.5, hz], bp.yaw);
        spatial.registerBox(
          `cc0-building-${idx}`,
          'building',
          [bp.x, bp.height * 0.5, bp.z],
          [hx * 2, bp.height, hz * 2],
          { hasCollider: true, hardBlocker: true }
        );
      },
    }));

    // Official Guanglv Cultural Lightboxes placed ONLY in slot-verified furnishing spots + Plaza + Waterfront!
    const qilouLightboxAssets = [
      { url: CC0_ASSETS.logos.nanningHotelXiaodulai, caption: '中华老字号 · 南宁饭店 · 小嘟来', dark: true },
      { url: CC0_ASSETS.logos.maoershan, caption: '桂林兴安 · 猫儿山华南之巅' },
      { url: CC0_ASSETS.logos.tonglingGulongBanner, caption: '四峡三洞一水相连 · 广旅山水典范' },
      { url: CC0_ASSETS.logos.gulongshanTonglingBadge, caption: '百色靖西 · 古龙山通灵大峡谷' },
      { url: CC0_ASSETS.logos.danlushanCalligraphy, caption: '河池南丹 · 丹炉山 1603 文旅小镇' },
    ];

    const officialLightboxes: Array<{
      id: string;
      url: string;
      caption: string;
      x: number;
      z: number;
      yaw: number;
      dark?: boolean;
      w?: number;
      h?: number;
    }> = [
      {
        id: 'lb-plaza-west',
        url: CC0_ASSETS.logos.baishawanColor,
        caption: '防城港 · 广旅白沙湾国际康养度假区',
        x: -38,
        z: 36,
        yaw: Math.PI * 0.16,
      },
      {
        id: 'lb-plaza-east',
        url: CC0_ASSETS.logos.chengyangBazhai,
        caption: '柳州三江 · 程阳八寨国家级5A景区',
        x: 42,
        z: 36,
        yaw: -Math.PI * 0.16,
      },
      {
        id: 'lb-waterfront',
        url: CC0_ASSETS.logos.guanglvChengyangCobrand,
        caption: '邕江滨水观景廊 · 畅游八桂山水',
        x: -135,
        z: 34,
        yaw: Math.PI * 0.25,
        w: 4.8,
        h: 2.3,
      },
      ...this.qilou.furnishingLightboxCoords.map((spot, idx) => {
        const asset = qilouLightboxAssets[idx % qilouLightboxAssets.length];
        return {
          id: `lb-qilou-${idx}`,
          url: asset.url,
          caption: asset.caption,
          x: spot.x,
          z: spot.z,
          yaw: spot.yaw,
          dark: asset.dark,
          w: 3.8,
          h: 2.3,
        };
      }),
    ];

    for (const lb of officialLightboxes) {
      const tex = createOfficialLightboxTexture(lb.url, lb.caption, Boolean(lb.dark));
      addFramedSign(lb.id, lb.x, 3.15, lb.z, lb.w ?? 4.6, lb.h ?? 2.6, lb.yaw, tex, true, 2.1, true);
    }

    // =========================================================================
    // 5. District 4: Rebuilt West Yongjiang Waterfront, GLSL Water, Smooth Arch Bridges & Cruise Boats
    // =========================================================================
    this.waterfront = buildYongjiangWaterfront(
      scene,
      urbanBatcher,
      physics,
      styleUnifier,
      spatial,
      {
        asphaltMat,
        plazaWarmMat,
        curbMat,
        yellowLineMat,
        woodMat,
        darkMetalMat,
        qilouEaveMat,
        goldMat,
        tealMat,
      }
    );

    // =========================================================================
    // 5B. Districts 5–7 (M2 World Density Enrichment):
    //     - West Bank: Guanglv Wellness Camping Park + Open Off-Road / Drift Test Track
    //     - HQ West Greenfield: Bagui Miniature Cultural Park & Street Basketball / Market Corner
    //     - HQ Forecourt Mid-ground, 3 Floating Hot Air Balloons, South Blvd, Qilou Backstreet & North Expressway
    // =========================================================================
    const addTextFramedSign = (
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
      withPoles = true,
      poleHeight = 3.2,
      registerAsLightbox = false
    ) => {
      addFramedSign(
        id,
        x,
        y,
        z,
        w,
        h,
        yaw,
        createCleanSignTexture(title, subtitle, bgHex, '#fef08a'),
        withPoles,
        poleHeight,
        registerAsLightbox
      );
    };

    this.westbank = buildWestbankCampAndTrack(
      scene,
      urbanBatcher,
      physics,
      styleUnifier,
      spatial,
      this.seatSystem,
      addTextFramedSign,
      {
        plazaWarmMat,
        curbMat,
        woodMat,
        darkMetalMat,
        tealMat,
        goldMat,
        yellowLineMat,
        whiteLineMat,
      }
    );

    const hqWestPark = buildHqWestCulturalPark(
      scene,
      urbanBatcher,
      physics,
      styleUnifier,
      spatial,
      this.seatSystem,
      addTextFramedSign,
      {
        plazaWarmMat,
        curbMat,
        woodMat,
        darkMetalMat,
        tealMat,
        goldMat,
        qilouEaveMat,
        whiteLineMat,
      }
    );

    this.plazaSky = buildPlazaSkyAndCorridors(
      scene,
      urbanBatcher,
      physics,
      styleUnifier,
      spatial,
      this.seatSystem,
      addTextFramedSign,
      {
        plazaWarmMat,
        curbMat,
        woodMat,
        darkMetalMat,
        tealMat,
        goldMat,
        qilouEaveMat,
        whiteLineMat,
      }
    );

    // =========================================================================
    // 6. Street Furniture (Traffic Lights, Benches+Bins, Lamps, Parasols) — ALL WITH COLLIDERS!
    // =========================================================================
    const signalBatcher = new GeometryBatcher();
    const addTrafficLight = (id: string, x: number, z: number, yaw: number, axis: 'ns' | 'ew') => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      urbanBatcher.addCylinder(0.14, 0.18, 6.2, 6, darkMetalMat, [x, 3.1, z]);
      physics.addStaticCylinder([x, 3.1, z], 3.1, 0.24);
      spatial.registerBox(id, 'traffic-light', [x, 3.1, z], [0.48, 6.2, 0.48], {
        hasCollider: true,
        hardBlocker: true,
      });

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

    const addBenchAndBin = (id: string, x: number, z: number, yaw: number) => {
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      // Ergonomic full-size city bench (2.45m wide x 0.70m deep, seat top y = 0.64m) — ALL SITTABLE!
      urbanBatcher.addBox(2.45, 0.14, 0.7, woodMat, [x, 0.57, z], { rotationY: yaw, castShadow: true });
      urbanBatcher.addBox(2.45, 0.52, 0.12, woodMat, [x - sin * 0.31, 0.9, z - cos * 0.31], {
        rotationY: yaw,
        castShadow: true,
      });
      for (const leg of [-0.95, 0.95]) {
        urbanBatcher.addBox(0.14, 0.52, 0.62, darkMetalMat, [x + cos * leg, 0.28, z - sin * leg], {
          rotationY: yaw,
        });
      }
      const bx = x + cos * 1.75;
      const bz = z - sin * 1.75;
      urbanBatcher.addBox(0.75, 0.92, 0.46, tealMat, [bx, 0.5, bz], { rotationY: yaw, castShadow: true });
      urbanBatcher.addBox(0.8, 0.1, 0.5, darkMetalMat, [bx, 0.98, bz], { rotationY: yaw });

      // Collider on trash bin + backrest spine so players can approach closely from front & sit cleanly!
      physics.addStaticBox([bx, 0.52, bz], [0.42, 0.52, 0.28], yaw);
      physics.addStaticBox([x - sin * 0.31, 0.58, z - cos * 0.31], [1.22, 0.58, 0.12], yaw);
      const cx = x + cos * 0.45;
      const cz = z - sin * 0.45;
      const sx = Math.abs(cos) * 3.5 + Math.abs(sin) * 0.9;
      const sz = Math.abs(sin) * 3.5 + Math.abs(cos) * 0.9;
      spatial.registerBox(id, 'bench', [cx, 0.55, cz], [sx, 1.1, sz], {
        hasCollider: true,
        hardBlocker: true,
      });

      const seatLabel =
        x < -120 ? '邕江观景木栈道长椅' : x > 120 ? '三街两巷骑楼街长椅' : '总部广场休憩长椅';
      this.seatSystem?.registerBenchSeats(id, seatLabel, x, z, 0.64, yaw + Math.PI, 2.45, 2);
    };

    const trafficLights: Array<[number, number, number, 'ns' | 'ew']> = [
      [-11, 55, 0, 'ns'],
      [11, 77, Math.PI, 'ns'],
      [-11, 77, Math.PI * 0.5, 'ew'],
      [146, 55, 0, 'ns'],
      [166, 77, Math.PI, 'ns'],
      [146, 77, Math.PI * 0.5, 'ew'],
      [166, 55, -Math.PI * 0.5, 'ew'],
      [-84, 55, 0, 'ns'],
      [84, 55, 0, 'ns'],
    ];
    trafficLights.forEach(([tx, tz, yaw, axis], idx) => {
      addTrafficLight(`traffic-light-${idx}`, tx, tz, yaw, axis);
    });
    scene.add(signalBatcher.flush('hub-traffic-signal-bulbs'));

    const benchSpots: Array<[number, number, number]> = [
      [-12, 24, Math.PI / 2],
      [12, 24, -Math.PI / 2],
      [-24, 51, 0],
      [24, 51, 0],
      [-136, 22, -Math.PI / 2],
      [-136, -8, -Math.PI / 2],
      [-136, -46, -Math.PI / 2],
      ...this.qilou.furnishingBenchCoords,
    ];
    benchSpots.forEach(([bx, bz, byaw], idx) => {
      addBenchAndBin(`bench-${idx}`, bx, bz, byaw);
    });

    const cc0PropPlacements: StaticCC0Placement[] = [];
    const lampCoords: Array<[number, number, number]> = [
      [-12, 54, 0],
      [12, 54, 0],
      [-42, 54, 0],
      [42, 54, 0],
      [96, 54, 0],
      [130, 54, 0],
      [182, 54, 0],
      [-108, 54, 0],
      [-12, 120, Math.PI / 2],
      [12, 120, -Math.PI / 2],
      [-12, 195, Math.PI / 2],
      [12, 195, -Math.PI / 2],
      [-135, 10, Math.PI / 2],
      [-135, -34, Math.PI / 2],
      ...this.qilou.furnishingLampCoords,
    ];
    lampCoords.forEach(([lx, lz, yaw], idx) => {
      cc0PropPlacements.push({
        url: CC0_ASSETS.props.lightCurved,
        position: [lx, 0.18, lz],
        yaw,
        targetHeightMeters: 6.4,
      });
      physics.addStaticCylinder([lx, 3.2, lz], 3.2, 0.22);
      spatial.registerBox(`lamp-${idx}`, 'lamp', [lx, 3.2, lz], [0.44, 6.4, 0.44], {
        hasCollider: true,
        hardBlocker: true,
      });
    });

    // Outdoor Cafe Parasols ONLY in open-air Plaza & Yongjiang Waterfront Deck (NEVER under Qilou roofs!)
    const parasolCoords: Array<[number, number, string]> = [
      [-28, 12, CC0_ASSETS.props.parasolA],
      [-28, 22, CC0_ASSETS.props.parasolB],
      [34, 12, CC0_ASSETS.props.parasolB],
      [34, 22, CC0_ASSETS.props.parasolA],
      [-142, 16, CC0_ASSETS.props.parasolA],
      [-142, -2, CC0_ASSETS.props.parasolB],
      [-142, -38, CC0_ASSETS.props.parasolA],
    ];
    parasolCoords.forEach(([px, pz, url], idx) => {
      cc0PropPlacements.push({
        url,
        position: [px, 0.2, pz],
        yaw: 0,
        targetHeightMeters: 3.1,
      });
      physics.addStaticCylinder([px, 1.1, pz], 1.1, 0.65);
      spatial.registerBox(`parasol-${idx}`, 'parasol', [px, 1.5, pz], [1.4, 3.0, 1.4], {
        hasCollider: true,
        hardBlocker: true,
      });
    });

    const [batchedBuildings, batchedProps, batchedParkedCars] = await Promise.all([
      buildBatchedCC0Group(assetKit, styleUnifier, cc0BuildingPlacements, 'batched-cc0-buildings'),
      buildBatchedCC0Group(assetKit, styleUnifier, cc0PropPlacements, 'batched-cc0-street-props'),
      buildBatchedCC0Group(
        assetKit,
        styleUnifier,
        this.plazaSky.parkedCarPlacements,
        'batched-cc0-parked-cars'
      ),
    ]);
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
    // Merge all 18 static parked cars into 1 shared-material Draw Call (all Kenney cars share colormap layout!)
    const carGeos: THREE.BufferGeometry[] = [];
    let sharedCarMat: THREE.MeshToonMaterial | null = null;
    batchedParkedCars.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshToonMaterial) {
        if (!sharedCarMat) {
          sharedCarMat = obj.material;
        }
        const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) {
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        }
        for (const k of Object.keys(g.attributes)) {
          if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
        }
        carGeos.push(g);
      }
    });
    if (sharedCarMat && carGeos.length > 0) {
      const mergedCars = mergeGeometries(carGeos, false);
      for (const g of carGeos) g.dispose();
      if (mergedCars) {
        batchedParkedCars.clear();
        const m = new THREE.Mesh(mergedCars, sharedCarMat);
        m.castShadow = true;
        m.receiveShadow = true;
        batchedParkedCars.add(m);
      }
    }
    scene.add(batchedBuildings, batchedProps, batchedParkedCars);

    // =========================================================================
    // 7. Lively Animated NPC Crowd (25 Scene-Specific NPCs + Local Speech Bubbles + Horn Micro-Reaction!)
    // =========================================================================
    this.npcCrowd = await spawnHubNpcCrowd(scene, assetKit, styleUnifier);

    // =========================================================================
    // 8. GTA-Style Freely Drivable Fleet
    // =========================================================================
    const vehicleSpawns: WorldVehicleSpawnConfig[] = [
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
      {
        id: 'east-escooter-1',
        kind: 'escooter',
        name: '骑楼街共享电驴',
        position: [144.4, 0.22, 44],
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
      {
        id: 'westbank-suv-track',
        kind: 'suv',
        name: '西岸试驾越野 SUV',
        position: [-276, 0.16, 86],
        yaw: Math.PI,
      },
      {
        id: 'westbank-escooter-camp',
        kind: 'escooter',
        name: '西岸露营共享电驴',
        position: [-282, 0.18, 22],
        yaw: -Math.PI * 0.25,
        bodyColor: GUANGLV_PALETTE.brandTeal,
        accentColor: GUANGLV_PALETTE.brandCoral,
      },
    ];

    await Promise.all(vehicleSpawns.map((cfg) => ctx.spawnVehicle(cfg)));

    // =========================================================================
    // 9. Auto-Generated Outbound Expressway Gantries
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
      scene.add(createHighwayGantry(portal, styleUnifier, physics));
      this.portals.push(portal);
      ctx.registerPortal(portal);
    });

    // =========================================================================
    // 10. Nanning Green City Flora (ZERO trees inside Qilou eaves or roads; ALL core trunks have colliders!)
    // =========================================================================
    const treePositions: Array<[number, number, number]> = [];
    const palmPositions: Array<[number, number, number]> = [];
    const flowerPositions: Array<[number, number, number]> = [];

    const addCorePalm = (id: string, px: number, py: number, pz: number, withTreePit = false) => {
      palmPositions.push([px, py, pz]);
      if (withTreePit) {
        urbanBatcher.addBox(2.2, 0.26, 2.2, curbMat, [px, py + 0.04, pz]);
      }
      physics.addStaticCylinder([px, py + 3.0, pz], 3.0, 0.42);
      spatial.registerBox(id, 'palm', [px, py + 3.8, pz], [0.88, 7.6, 0.88], {
        hasCollider: true,
        hardBlocker: true,
      });
    };

    // Plaza framing palms + open Qilou corner palms (>= 6m clear of any Qilou roof!)
    const plazaPalms: Array<[number, number]> = [
      [-32, 48],
      [-50, 48],
      [34, 48],
      [52, 48],
      [-48, 22],
      [50, 22],
      [134, 51],
      [178, 51],
    ];
    plazaPalms.forEach(([tx, tz], idx) => {
      addCorePalm(`plaza-palm-${idx}`, tx, 0.18, tz, true);
      flowerPositions.push([tx + 1.4, 0.18, tz], [tx - 1.4, 0.18, tz]);
    });

    // Minzu Boulevard Royal Palm Avenue (strictly outside plaza, river/promenade, Qilou & intersections!)
    let blvdIdx = 0;
    for (let x = -300; x <= 300; x += 24) {
      if (Math.abs(x) < 58) continue;
      if (x > -256 && x < -122) continue; // Keep river & promenade decks clear!
      if (Math.abs(x - 156) < 28 || Math.abs(x - 76) < 14 || Math.abs(x + 76) < 14) continue;
      addCorePalm(`blvd-palm-n-${blvdIdx}`, x, 0, 52);
      addCorePalm(`blvd-palm-s-${blvdIdx}`, x, 0, 80);
      if (Math.abs(x) % 48 === 0) {
        flowerPositions.push([x + 3, 0, 52], [x - 3, 0, 80]);
      }
      blvdIdx++;
    }

    // Riverfront Park palms (strictly outside both bridge zones z=66 & z=-148!)
    // West Bank trees are curated in westbank.perimeterTrees so ZERO trees clip camping tents or test tracks!
    let rfIdx = 0;
    for (let z = -220; z <= 260; z += 26) {
      if (Math.abs(z - 66) < 22 || Math.abs(z + 148) < 22 || Math.abs(z - 265) < 18) continue;
      addCorePalm(`river-palm-${rfIdx}`, -128, 0, z);
      if (rfIdx % 2 === 0) flowerPositions.push([-131, 0.16, z + 6]);
      rfIdx++;
    }

    treePositions.push(
      ...this.westbank.perimeterTrees,
      ...hqWestPark.parkTrees,
      ...this.plazaSky.corridorTrees
    );
    flowerPositions.push(
      ...this.westbank.meadowFlowers,
      ...hqWestPark.parkFlowers,
      ...this.plazaSky.corridorFlowers
    );

    for (const [fx, fy, fz] of [
      [-10, 0.16, 48],
      [10, 0.16, 48],
      [-10, 0.16, 2],
      [10, 0.16, 2],
      [-146, 0.16, 48],
      [-146, 0.16, 84],
    ] as Array<[number, number, number]>) {
      flowerPositions.push([fx, fy, fz]);
    }

    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const r = 365 + (i % 3) * 20;
      const tx = Math.sin(a) * r;
      const tz = Math.cos(a) * r;
      if (Math.abs(tx) < 28 && tz < -260) continue;
      if (tx > -245 && tx < -145) continue;
      treePositions.push([tx, 0, tz]);
    }

    scene.add(
      createInstancedTrees(styleUnifier, treePositions, 2026),
      createNanningPalmTrees(styleUnifier, palmPositions, 2027),
      createBougainvilleaBeds(styleUnifier, flowerPositions, 2028)
    );

    // =========================================================================
    // 11. Fountain Spray Particles, 2 Landmark Check-In Pillars & Smooth AI Traffic
    // =========================================================================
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
    this.fountainPoints = new THREE.Points(
      fGeo,
      new THREE.PointsMaterial({
        color: 0xe0f7ff,
        size: 0.24,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      })
    );
    scene.add(this.fountainPoints);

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
      urbanBatcher.addBox(2.0, 0.26, 1.2, plazaWarmMat, [px, py + 0.13, pz], {
        rotationY: yaw,
        castShadow: true,
      });
      urbanBatcher.addBox(1.55, 2.9, 0.34, darkMetalMat, [px, py + 1.65, pz], {
        rotationY: yaw,
        castShadow: true,
      });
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

      physics.addStaticBox([px, py + 1.5, pz], [0.85, 1.5, 0.45], yaw);
      spatial.registerBox(id, 'landmark-pillar', [px, py + 1.6, pz], [1.7, 3.2, 1.0], {
        hasCollider: true,
        hardBlocker: true,
      });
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

    // Placed cleanly in bay-19 furnishing slot & north edge of Yongjiang promenade (0 overlap!)
    addLandmarkPillar(
      'nanning-hotel-pillar',
      '打卡 · 中华老字号南宁饭店',
      '南宁饭店骑楼打卡点',
      146.2,
      0.22,
      40,
      Math.PI / 2,
      CC0_ASSETS.logos.nanningHotelXiaodulai
    );
    addLandmarkPillar(
      'yongjiang-bridge-pillar',
      '打卡 · 邕江观景桥滨水风光',
      '邕江观景桥打卡点',
      -142.5,
      0.16,
      44,
      Math.PI * 0.25,
      CC0_ASSETS.logos.guanglvChengyangCobrand
    );

    // =========================================================================
    // 11B. Full-City Landmark & Activity [F] Interactables (with M5 Mini-Game & Fishing Mount Slots!)
    // =========================================================================
    const sharedBeaconGeo = new THREE.OctahedronGeometry(0.34, 0);
    const sharedActivityBeaconMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

    const m2Interactables: Array<{
      id: string;
      kind: 'activity' | 'landmark';
      label: string;
      sublabel: string;
      position: [number, number, number];
      radiusM: number;
      rewardCoins: number;
      beaconY: number;
      miniGameSlot: string;
      extraPayload?: Record<string, unknown>;
    }> = [
      {
        id: 'qilou-stall-laoyoufen',
        kind: 'activity',
        label: '品尝南宁老友粉 · 玩《八桂风物叠层三消》',
        sublabel: '骑楼老友粉摊位',
        position: [141.6, 0.22, 8],
        radiusM: 4.8,
        rewardCoins: 60,
        beaconY: 3.45,
        miniGameSlot: 'bagui-match3',
      },
      {
        id: 'qilou-stall-suanye',
        kind: 'activity',
        label: '品尝广西新鲜酸嘢 · 玩《合成广西大水果》',
        sublabel: '骑楼酸嘢水果摊位',
        position: [170.4, 0.22, 0],
        radiusM: 4.8,
        rewardCoins: 60,
        beaconY: 3.45,
        miniGameSlot: 'fruit-merge',
      },
      {
        id: 'qilou-stall-liubao-tea',
        kind: 'landmark',
        label: '打卡 · 八桂非遗六堡茗茶品鉴',
        sublabel: '骑楼六堡茶摊位',
        position: [141.6, 0.22, -32],
        radiusM: 4.8,
        rewardCoins: 60,
        beaconY: 3.45,
        miniGameSlot: 'tea-tasting',
      },
      {
        id: 'yongjiang-pier-north',
        kind: 'activity',
        label: '邕江北木码头 · 3D 实景垂钓位',
        sublabel: '邕江北木码头（预留 M5 钓鱼入口）',
        position: [-156.8, 0.14, 34],
        radiusM: 5.2,
        rewardCoins: 80,
        beaconY: 2.15,
        miniGameSlot: 'yongjiang-fishing',
        extraPayload: { pierId: 'north', waterY: -0.58, castDirX: -1 },
      },
      {
        id: 'yongjiang-pier-south',
        kind: 'activity',
        label: '邕江南木码头 · 3D 实景垂钓位',
        sublabel: '邕江南木码头（预留 M5 钓鱼入口）',
        position: [-156.8, 0.14, 102],
        radiusM: 5.2,
        rewardCoins: 80,
        beaconY: 2.15,
        miniGameSlot: 'yongjiang-fishing',
        extraPayload: { pierId: 'south', waterY: -0.58, castDirX: -1 },
      },
      {
        id: 'plaza-creative-kiosk',
        kind: 'activity',
        label: '广旅咖啡文创餐车 · 玩《建造广旅大厦/鼓楼叠叠乐》',
        sublabel: '总部广场文创快闪亭',
        position: [39.2, 0.2, 18],
        radiusM: 5.2,
        rewardCoins: 60,
        beaconY: 3.95,
        miniGameSlot: 'drum-tower-stack',
      },
      {
        id: 'westbank-camping-hub',
        kind: 'landmark',
        label: '打卡 · 广旅康养露营公园天幕营地',
        sublabel: '邕江西岸露营公园打卡点',
        position: [-271, 0.16, 11],
        radiusM: 5.8,
        rewardCoins: 100,
        beaconY: 2.65,
        miniGameSlot: 'camping-checkin',
      },
      {
        id: 'hq-west-cultural-park',
        kind: 'landmark',
        label: '打卡 · 八桂微缩文旅园迷你风雨桥',
        sublabel: '总部西侧文旅园打卡点',
        position: [-105, 0.36, -80],
        radiusM: 5.5,
        rewardCoins: 80,
        beaconY: 4.85,
        miniGameSlot: 'cultural-park-checkin',
      },
    ];

    const registeredInteractableIds: string[] = [
      'hq-exhibition-pillar',
      'nanning-hotel-pillar',
      'yongjiang-bridge-pillar',
    ];
    const miniGameSlotMap: Record<string, string> = {};

    // Render all 8 M2 floating beacons in ONE InstancedMesh (1 Draw Call total!)
    this.instancedBeacons = new THREE.InstancedMesh(
      sharedBeaconGeo,
      sharedActivityBeaconMat,
      m2Interactables.length
    );
    const beaconCol = new THREE.Color();

    m2Interactables.forEach((item, idx) => {
      ctx.registerInteractable({
        id: item.id,
        kind: item.kind,
        label: item.label,
        sublabel: item.sublabel,
        position: item.position,
        radiusM: item.radiusM,
        stampId: item.kind === 'landmark' ? item.id : undefined,
        rewardKey: `hub-m2:${item.id}`,
        rewardCoins: item.rewardCoins,
        payload: {
          miniGameSlot: item.miniGameSlot,
          ...(item.extraPayload ?? {}),
        },
      });
      registeredInteractableIds.push(item.id);
      miniGameSlotMap[item.id] = item.miniGameSlot;

      this.instancedBeaconMeta.push({
        x: item.position[0],
        baseY: item.beaconY,
        z: item.position[2],
        phase: item.position[0] * 0.08 + item.position[2] * 0.05,
      });
      this.beaconDummy.position.set(item.position[0], item.beaconY, item.position[2]);
      this.beaconDummy.rotation.set(0, 0, 0);
      this.beaconDummy.updateMatrix();
      this.instancedBeacons?.setMatrixAt(idx, this.beaconDummy.matrix);
      beaconCol.setHex(item.kind === 'activity' ? 0xfde047 : 0x2dd4bf);
      this.instancedBeacons?.setColorAt(idx, beaconCol);
    });
    this.instancedBeacons.instanceMatrix.needsUpdate = true;
    if (this.instancedBeacons.instanceColor) {
      this.instancedBeacons.instanceColor.needsUpdate = true;
    }
    scene.add(this.instancedBeacons);

    // Spawn smooth AI Traffic Fleet with full detailed Nanning E-Scooters + riders!
    this.aiCruisers = await spawnAiTrafficFleet(scene, assetKit, styleUnifier);

    scene.add(urbanBatcher.flush('hub-urban-batched'));

    scene.add(
      createKarstMountainRing(styleUnifier, {
        innerRadius: 435,
        outerRadius: 545,
        count: 68,
        seed: 2026,
        clearAngles: [{ angle: Math.PI, spread: 0.16 }],
      })
    );

    // Run automated spatial & collision audit right on mount and expose for CI/Playwright QA!
    const auditReport = spatial.runAudit();
    if (typeof window !== 'undefined') {
      window.__guanglvSpatialAudit = auditReport;
      window.__guanglvHubM2 = {
        interactableIds: registeredInteractableIds,
        miniGameSlotMap,
        balloonsCount: this.plazaSky.balloons.length,
        parkedCarsCount: this.plazaSky.parkedCarPlacements.length,
        getNpcTelemetry: () =>
          this.npcCrowd?.getTelemetry() ?? {
            totalCount: 0,
            byDistrict: {},
            hornEventsTriggered: 0,
            hornReactionsCount: 0,
            activeBubblesCount: 0,
            lastHornReactionNpcIds: [],
          },
        triggerHornTest: (origin) => {
          const pos =
            origin ??
            (ctx.getActiveActorPosition ? ctx.getActiveActorPosition() : ctx.player.getPosition());
          return this.npcCrowd?.triggerHornAt(pos) ?? 0;
        },
        getSeatTelemetry: () =>
          this.seatSystem?.getTelemetry() ?? {
            totalSeats: 0,
            isSeated: false,
            activeSeatId: null,
            activeSeatLabel: null,
            sitActionsCount: 0,
          },
        sitAtNearest: () => this.seatSystem?.sitAtNearest() ?? false,
        standUp: () => this.seatSystem?.standUp(),
      };
    }
    if (!auditReport.passed) {
      console.warn('[HubPortWorld SpatialAudit] Violations found:', auditReport.violations);
    }
  }

  public update(dt: number, ctx: WorldRuntimeContext): void {
    this.elapsed += dt;

    if (this.cloudsMesh) {
      this.cloudsMesh.rotation.y += dt * 0.0055;
    }
    this.updateFlagsFn?.(this.elapsed);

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
    if (this.instancedBeacons && this.instancedBeaconMeta.length > 0) {
      for (let i = 0; i < this.instancedBeaconMeta.length; i++) {
        const m = this.instancedBeaconMeta[i];
        this.beaconDummy.position.set(m.x, m.baseY + Math.sin(this.elapsed * 2.5 + m.phase) * 0.16, m.z);
        this.beaconDummy.rotation.set(0, this.elapsed * 1.4 + m.phase, 0);
        this.beaconDummy.updateMatrix();
        this.instancedBeacons.setMatrixAt(i, this.beaconDummy.matrix);
      }
      this.instancedBeacons.instanceMatrix.needsUpdate = true;
    }

    if (this.fountainPoints) {
      const posAttr = this.fountainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.fountainState.length; i++) {
        const p = this.fountainState[i];
        p.life += dt;
        if (p.life >= p.maxLife) p.life -= p.maxLife;
        const t = p.life;
        posAttr.setXYZ(i, p.vx * t, Math.max(0.82, 3.65 + p.vy * t - 4.9 * t * t), 14 + p.vz * t);
      }
      posAttr.needsUpdate = true;
    }

    const sunsetFactor = TIME_OF_DAY_CONFIGS[ctx.styleUnifier.getTimeOfDay()].warmGlowFactor;
    this.waterfront?.update(dt, this.elapsed, sunsetFactor);
    this.qilou?.update(dt, this.elapsed);
    this.westbank?.update(dt, this.elapsed);
    this.plazaSky?.update(dt, this.elapsed);

    const activePos = ctx.getActiveActorPosition ? ctx.getActiveActorPosition() : ctx.player.getPosition();
    updateAiTrafficFleet(this.aiCruisers, dt, activePos, this.ewRedActive, this.nsRedActive);
    this.npcCrowd?.update(dt, this.elapsed, activePos);

    // Check if local player is currently on-foot (not inside a vehicle) so sitting activates seamlessly
    const engMode =
      typeof window !== 'undefined'
        ? (window as unknown as { __guanglvEngine?: { controlMode?: string } }).__guanglvEngine?.controlMode
        : 'on-foot';
    this.seatSystem?.update(dt, ctx.player, engMode !== 'driving');
  }

  public unmount(): void {
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.removeAttribute('src');
      this.videoElement.load();
      this.videoElement = null;
    }
    this.npcCrowd?.dispose();
    this.npcCrowd = null;
    this.seatSystem?.dispose();
    this.seatSystem = null;
    if (typeof window !== 'undefined') {
      delete window.__guanglvHubM2;
    }
    this.aiCruisers = [];
    this.extraBeacons = [];
    this.instancedBeacons = null;
    this.instancedBeaconMeta = [];
    this.fountainRing = null;
    this.checkinBeacon = null;
    this.fountainPoints = null;
    this.fountainState = [];
    this.waterfront = null;
    this.qilou = null;
    this.westbank = null;
    this.plazaSky = null;
    this.cloudsMesh = null;
    this.updateFlagsFn = null;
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
