import * as THREE from 'three';
import type {
  IWorldModule,
  WorldMeta,
  WorldPortalConfig,
  WorldSpawnPoint,
} from '@guanglv/shared-protocol';
import {
  GUANGLV_PALETTE,
  createHighwayGantry,
  createInstancedTrees,
  createKarstMountainRing,
  type WorldRuntimeContext,
} from '@guanglv/engine-core';

import { HUB_PORT_META } from './meta';
export { HUB_PORT_META };

function createBillboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Stylized Guangxi sunrise over Qinglv mountains
    const grad = ctx.createLinearGradient(0, 0, 1024, 512);
    grad.addColorStop(0, '#0f766e');
    grad.addColorStop(0.55, '#0d9488');
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Distant karst silhouettes
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 512);
    ctx.lineTo(140, 290);
    ctx.lineTo(270, 405);
    ctx.lineTo(420, 250);
    ctx.lineTo(590, 390);
    ctx.lineTo(760, 235);
    ctx.lineTo(920, 370);
    ctx.lineTo(1024, 290);
    ctx.lineTo(1024, 512);
    ctx.closePath();
    ctx.fill();

    // Brand badge
    ctx.fillStyle = '#facc15';
    ctx.fillRect(58, 48, 224, 50);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('广西旅游发展集团', 170, 74);

    // Main title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('网上广旅 · 环桂出发港', 58, 186);

    ctx.fillStyle = '#e0f2fe';
    ctx.font = '600 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('自由驾驶环游八桂山水 · 沿北向高速驶入龙门架切换产业世界', 58, 260);

    // Bottom info pills
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(58, 340, 908, 112);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(58, 340, 908, 112);

    ctx.fillStyle = '#fef08a';
    ctx.font = '800 32px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('实景航拍宣传巨幕位（支持一键替换景区高清航拍图 / 视频）', 92, 396);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

class HubPortWorld implements IWorldModule<WorldRuntimeContext> {
  public readonly meta = HUB_PORT_META;

  private portals: WorldPortalConfig[] = [];
  private rotatingCrest: THREE.Object3D | null = null;
  private floatingRings: THREE.Object3D | null = null;

  public async preload(): Promise<void> {
    // Ready for future .glb / aerial texture preloading
  }

  public mount(ctx: WorldRuntimeContext): void {
    const { scene, physics, styleUnifier } = ctx;
    this.portals = [];

    styleUnifier.applyAtmosphere(scene, {
      skyColor: GUANGLV_PALETTE.skyHorizon,
      fogColor: GUANGLV_PALETTE.fogDay,
      fogNear: 120,
      fogFar: 460,
    });

    // 1. 500m x 500m Sunlit Meadow Ground + Rapier Floor Collider
    const groundMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.meadowSunlit);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(500, 500), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    physics.addStaticBox([0, -1, 0], [250, 1, 250]);

    // Soft perimeter boundary walls so players never fall off the 500x500 world edge
    physics.addStaticBox([0, 4, -248], [250, 4, 2]);
    physics.addStaticBox([0, 4, 248], [250, 4, 2]);
    physics.addStaticBox([-248, 4, 0], [2, 4, 250]);
    physics.addStaticBox([248, 4, 0], [2, 4, 250]);

    // 2. Central Guanglv Brand Plaza (Circular Ivory Plaza around [0, 0, 0])
    const plazaMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
    const plazaBorderMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.plazaSand);
    const asphaltMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.asphaltDark);
    const whiteLineMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.laneWhite);
    const goldMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);
    const tealMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);

    const plazaBase = new THREE.Mesh(new THREE.CylinderGeometry(34, 35, 0.16, 36), plazaMat);
    plazaBase.position.set(0, 0.08, 0);
    plazaBase.receiveShadow = true;
    scene.add(plazaBase);

    const innerRing = new THREE.Mesh(new THREE.RingGeometry(15, 16.4, 36), tealMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.set(0, 0.18, 0);
    scene.add(innerRing);

    // 3. Test-Drive Loop Road (Ring around plaza, radius 46..62)
    const loopRoad = new THREE.Mesh(new THREE.RingGeometry(42, 58, 48), asphaltMat);
    loopRoad.rotation.x = -Math.PI / 2;
    loopRoad.position.set(0, 0.05, 0);
    loopRoad.receiveShadow = true;
    scene.add(loopRoad);

    const loopCenterDash = new THREE.Mesh(new THREE.RingGeometry(49.7, 50.3, 48), whiteLineMat);
    loopCenterDash.rotation.x = -Math.PI / 2;
    loopCenterDash.position.set(0, 0.07, 0);
    scene.add(loopCenterDash);

    // 4. Northbound Expressway Spine leading straight to the Highway Gantries
    const northRoad = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, 120), asphaltMat);
    northRoad.position.set(0, 0.05, -100);
    northRoad.receiveShadow = true;
    scene.add(northRoad);

    for (let z = -52; z >= -140; z -= 8) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 3.6), whiteLineMat);
      dash.position.set(0, 0.06, z);
      scene.add(dash);
    }

    // Southern entrance spur (where player starts at z = 54 facing North)
    const southSpur = new THREE.Mesh(new THREE.BoxGeometry(14, 0.1, 48), asphaltMat);
    southSpur.position.set(0, 0.05, 68);
    southSpur.receiveShadow = true;
    scene.add(southSpur);

    // 5. Guanglv Iconic Center Landmark Monument (at [0, 0, 0])
    const monument = new THREE.Group();
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 7.2, 1.4, 8), plazaBorderMat);
    pedestal.position.y = 0.7;
    pedestal.castShadow = true;
    pedestal.receiveShadow = true;
    monument.add(pedestal);

    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 13.5, 6), tealMat);
    spire.position.y = 8.1;
    spire.castShadow = true;
    styleUnifier.attachOutline(spire, 1.03);
    monument.add(spire);

    const ringGroup = new THREE.Group();
    ringGroup.position.y = 10.2;
    const torus = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.36, 8, 24), goldMat);
    torus.rotation.x = Math.PI * 0.35;
    ringGroup.add(torus);
    monument.add(ringGroup);
    this.floatingRings = ringGroup;

    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(1.85, 0), goldMat);
    crest.position.y = 16.4;
    crest.castShadow = true;
    styleUnifier.attachOutline(crest, 1.05);
    monument.add(crest);
    this.rotatingCrest = crest;

    scene.add(monument);
    physics.addStaticCylinder([0, 3.5, 0], 3.5, 6.2);

    // 6. Giant Guanglv Aerial Promo Billboard Screen (East of plaza, facing the ring road)
    const billboardGroup = new THREE.Group();
    billboardGroup.position.set(32, 0, -18);
    billboardGroup.rotation.y = -Math.PI * 0.28;

    const legMat = styleUnifier.getToonMaterial(0x475569);
    for (const lx of [-8.5, 8.5]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 11, 8), legMat);
      leg.position.set(lx, 5.5, 0);
      leg.castShadow = true;
      billboardGroup.add(leg);
    }

    const screenTex = createBillboardTexture();
    const screenFrame = new THREE.Mesh(new THREE.BoxGeometry(22.6, 11.6, 0.7), legMat);
    screenFrame.position.set(0, 12.2, 0);
    screenFrame.castShadow = true;
    billboardGroup.add(screenFrame);

    const screenFace = new THREE.Mesh(
      new THREE.PlaneGeometry(21.4, 10.6),
      new THREE.MeshBasicMaterial({ map: screenTex })
    );
    screenFace.position.set(0, 12.2, 0.38);
    billboardGroup.add(screenFace);
    scene.add(billboardGroup);
    physics.addStaticBox([32, 5, -18], [10.5, 5, 1.5], -Math.PI * 0.28);

    // 7. Showroom Vehicle Display Bays (West of plaza)
    const bayColors = [
      GUANGLV_PALETTE.brandCoral,
      GUANGLV_PALETTE.brandGold,
      GUANGLV_PALETTE.waterCyan,
    ];
    bayColors.forEach((col, i) => {
      const zPos = -14 + i * 14;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(8, 0.25, 10), plazaBorderMat);
      pad.position.set(-28, 0.14, zPos);
      pad.receiveShadow = true;
      scene.add(pad);

      // Stylized display car silhouette
      const carMat = styleUnifier.getToonMaterial(col);
      const displayCar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.15, 4.1), carMat);
      displayCar.position.set(-28, 0.9, zPos);
      displayCar.rotation.y = Math.PI * 0.18;
      displayCar.castShadow = true;
      scene.add(displayCar);
      physics.addStaticBox([-28, 1.0, zPos], [1.4, 1.0, 2.3], Math.PI * 0.18);
    });

    // 8. Auto-generate Outbound Expressway Gantries from World Registry!
    const outboundWorlds = ctx.allWorlds.filter(
      (w) => w.id !== this.meta.id && !w.isPlaceholder
    );

    const gantrySlots: Array<{ pos: [number, number, number]; yaw: number }> = [
      // Primary straight-ahead northbound highway gantry!
      { pos: [0, 0, -138], yaw: 0 },
      // Secondary slots automatically populated as more industry worlds register
      { pos: [122, 0, -68], yaw: -Math.PI * 0.32 },
      { pos: [-122, 0, -68], yaw: Math.PI * 0.32 },
      { pos: [132, 0, 52], yaw: -Math.PI * 0.65 },
    ];

    outboundWorlds.forEach((targetMeta, index) => {
      const slot = gantrySlots[index % gantrySlots.length];
      const portal: WorldPortalConfig = {
        id: `hub-to-${targetMeta.id}`,
        targetWorldId: targetMeta.id,
        position: slot.pos,
        yaw: slot.yaw,
        triggerWidth: 13.5,
        triggerHeight: 7,
        triggerDepth: 9,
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

    // 9. Scenic Karst Mountain Horizon & Instanced Qinglv Trees
    const karstRing = createKarstMountainRing(styleUnifier, {
      innerRadius: 175,
      outerRadius: 245,
      count: 46,
      seed: 2026,
      clearAngles: [{ angle: Math.PI, spread: 0.25 }], // keep north corridor clean
    });
    scene.add(karstRing);

    const treePositions: Array<[number, number, number]> = [];
    for (let i = 0; i < 42; i++) {
      const angle = (i / 42) * Math.PI * 2;
      // Leave north expressway & south spur clear
      const x = Math.sin(angle) * (76 + (i % 4) * 14);
      const z = Math.cos(angle) * (76 + (i % 4) * 14);
      if (Math.abs(x) < 22 && z < -30) continue;
      if (Math.abs(x) < 16 && z > 35) continue;
      treePositions.push([x, 0, z]);
    }
    scene.add(createInstancedTrees(styleUnifier, treePositions, 77));
  }

  public update(dt: number): void {
    if (this.rotatingCrest) {
      this.rotatingCrest.rotation.y += dt * 0.85;
    }
    if (this.floatingRings) {
      this.floatingRings.rotation.y -= dt * 0.45;
      this.floatingRings.rotation.z += dt * 0.2;
    }
  }

  public unmount(): void {
    this.rotatingCrest = null;
    this.floatingRings = null;
    this.portals = [];
  }

  public getPortals(): WorldPortalConfig[] {
    return this.portals;
  }

  public getSpawnPoint(fromWorldId?: string): WorldSpawnPoint {
    // Returning from an industry world: emerge smoothly southbound onto the Hub approach road!
    if (fromWorldId && fromWorldId !== this.meta.id) {
      return {
        position: [0, 0.2, -92],
        yaw: Math.PI, // Facing South toward the Guanglv Brand Plaza
        entrySpeed: 15,
      };
    }
    return this.meta.spawnPoint;
  }
}

export function createHubPortWorld(): IWorldModule<WorldRuntimeContext> {
  return new HubPortWorld();
}

export default createHubPortWorld;
