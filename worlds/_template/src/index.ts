import * as THREE from 'three';
import type {
  AcousticZoneDef,
  IWorldModule,
  Vec3Tuple,
  VehicleSurfaceKind,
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

import { TEMPLATE_WORLD_META } from './meta';
export { TEMPLATE_WORLD_META };

function createWelcomeArchSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 12;
    ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

    ctx.fillStyle = '#fef08a';
    ctx.font = '800 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WELCOME TO GUANGLV PEER WORLD', 512, 76);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 72px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('欢迎驶入 · 示范样板世界', 512, 162);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

class TemplateWorld implements IWorldModule<WorldRuntimeContext> {
  public readonly meta = TEMPLATE_WORLD_META;

  private portals: WorldPortalConfig[] = [];
  private beaconGem: THREE.Object3D | null = null;
  private beaconY = 11;
  private elapsed = 0;

  public async preload(): Promise<void> {
    // Place async asset / .glb preload logic here so it runs smoothly inside the tunnel
  }

  public async mount(ctx: WorldRuntimeContext): Promise<void> {
    const { scene, physics, styleUnifier } = ctx;
    this.portals = [];
    this.elapsed = 0;

    // Slightly warmer sunlit Qinglv valley atmosphere to distinguish from Hub Port
    styleUnifier.applyAtmosphere(scene, {
      skyColor: 0xc8f0ff,
      fogColor: 0xdff6ec,
      fogNear: 100,
      fogFar: 410,
      sunPosition: [-85, 135, 90],
      sunIntensity: 1.65,
    });

    // 1. 380m x 380m Valley Ground + Rapier Floor Collider
    const groundMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.meadowSoft);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(380, 380), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    physics.addStaticBox([0, -1, 0], [190, 1, 190]);

    // Perimeter containment colliders
    physics.addStaticBox([0, 4, -188], [190, 4, 2]);
    physics.addStaticBox([0, 4, 188], [190, 4, 2]);
    physics.addStaticBox([-188, 4, 0], [2, 4, 190]);
    physics.addStaticBox([188, 4, 0], [2, 4, 190]);

    // 2. Decorative Entry Tunnel Exit Arch behind Spawn Point (at z = +104)
    // Gives spatial continuity: you literally burst out of this mountain tunnel!
    const concreteMat = styleUnifier.getToonMaterial(0x94a3b8);
    const rockMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.karstMid);
    const asphaltMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.asphaltDark);
    const whiteMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.laneWhite);
    const goldMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);
    const ivoryMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.plazaIvory);
    const waterMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.waterCyan, {
      emissive: 0x0284c7,
      emissiveIntensity: 0.14,
    });

    const entryTunnelGroup = new THREE.Group();
    entryTunnelGroup.position.set(0, 0, 108);
    for (const sx of [-8.5, 8.5]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 6.5, 10), concreteMat);
      wall.position.set(sx, 3.25, 0);
      wall.castShadow = true;
      entryTunnelGroup.add(wall);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(19.6, 2.5, 10), concreteMat);
    lintel.position.set(0, 7.6, 0);
    entryTunnelGroup.add(lintel);

    const entryHill = new THREE.Mesh(new THREE.ConeGeometry(18, 20, 7), rockMat);
    entryHill.position.set(0, 14, 5);
    entryTunnelGroup.add(entryHill);

    const backBlocker = new THREE.Mesh(
      new THREE.PlaneGeometry(15, 6.6),
      new THREE.MeshBasicMaterial({ color: 0x070b14 })
    );
    backBlocker.position.set(0, 3.3, 4.5);
    backBlocker.rotation.y = Math.PI;
    entryTunnelGroup.add(backBlocker);
    scene.add(entryTunnelGroup);
    physics.addStaticBox([0, 3.5, 113], [11, 3.5, 2]);

    // 3. Welcome Boulevard Spine from Entry Tunnel (z = +106) -> Central Plaza -> Return Gantry (z = -104)
    const boulevard = new THREE.Mesh(new THREE.BoxGeometry(15, 0.1, 210), asphaltMat);
    boulevard.position.set(0, 0.05, 0);
    boulevard.receiveShadow = true;
    scene.add(boulevard);

    for (let z = 94; z >= -92; z -= 8) {
      if (Math.abs(z) < 28) continue;
      const dash = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.12, 3.4), whiteMat);
      dash.position.set(0, 0.06, z);
      scene.add(dash);
    }

    // Welcome Archway Banner over the boulevard at z = +54
    const archGroup = new THREE.Group();
    archGroup.position.set(0, 0, 54);
    for (const sx of [-9.2, 9.2]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 9.5, 8), goldMat);
      col.position.set(sx, 4.75, 0);
      col.castShadow = true;
      archGroup.add(col);
      physics.addStaticCylinder([sx, 4.5, 54], 4.5, 0.65);
    }
    const bannerTex = createWelcomeArchSignTexture();
    const bannerBoard = new THREE.Mesh(
      new THREE.BoxGeometry(18.6, 3.4, 0.35),
      [
        goldMat,
        goldMat,
        goldMat,
        goldMat,
        new THREE.MeshBasicMaterial({ map: bannerTex }),
        new THREE.MeshBasicMaterial({ map: bannerTex }),
      ]
    );
    bannerBoard.position.set(0, 8.6, 0);
    bannerBoard.castShadow = true;
    archGroup.add(bannerBoard);
    scene.add(archGroup);

    // 4. Central Scenic Roundabout Plaza & Floating Beacon
    const plaza = new THREE.Mesh(new THREE.CylinderGeometry(28, 29, 0.14, 32), ivoryMat);
    plaza.position.set(0, 0.07, 0);
    plaza.receiveShadow = true;
    scene.add(plaza);

    const roundaboutRoad = new THREE.Mesh(new THREE.RingGeometry(15, 26.5, 36), asphaltMat);
    roundaboutRoad.rotation.x = -Math.PI / 2;
    roundaboutRoad.position.set(0, 0.09, 0);
    roundaboutRoad.receiveShadow = true;
    scene.add(roundaboutRoad);

    // Central landscaped island with low-poly scenic pavilion & floating golden gem
    const island = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 10.5, 0.8, 12), groundMat);
    island.position.set(0, 0.4, 0);
    island.receiveShadow = true;
    scene.add(island);
    physics.addStaticCylinder([0, 2.5, 0], 2.5, 9.5);

    const pavilionRoof = new THREE.Mesh(
      new THREE.ConeGeometry(6.2, 3.2, 6),
      styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandCoral)
    );
    pavilionRoof.position.set(0, 6.2, 0);
    pavilionRoof.castShadow = true;
    styleUnifier.attachOutline(pavilionRoof, 1.03);
    scene.add(pavilionRoof);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 4.4, 6), ivoryMat);
      pillar.position.set(Math.cos(a) * 4.2, 2.8, Math.sin(a) * 4.2);
      pillar.castShadow = true;
      scene.add(pillar);
    }

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.6, 0), goldMat);
    gem.position.set(0, this.beaconY, 0);
    gem.castShadow = true;
    styleUnifier.attachOutline(gem, 1.05);
    scene.add(gem);
    this.beaconGem = gem;

    // Sample unified reward interactable demonstrating how child worlds plug into coins/stamps!
    ctx.registerInteractable({
      id: 'template-pavilion-checkin',
      kind: 'activity',
      label: '打卡 · 样板世界观景亭（广旅币 +60）',
      sublabel: '样板世界探索打卡',
      position: [0, 0.2, 13.5],
      radiusM: 5.5,
      rewardKey: 'activity:template-pavilion-checkin',
      rewardCoins: 60,
    });

    // 5. Scenic Emerald Lake on the West & East Side of the Valley
    const westLake = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 0.1, 24), waterMat);
    westLake.position.set(-64, 0.06, 6);
    westLake.scale.set(0.85, 1, 1.45);
    scene.add(westLake);

    const eastParkPad = new THREE.Mesh(new THREE.BoxGeometry(36, 0.16, 48), ivoryMat);
    eastParkPad.position.set(54, 0.08, 4);
    eastParkPad.receiveShadow = true;
    scene.add(eastParkPad);

    // Fun slalom marker cones in the east test-drive pad
    const coneMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandCoral);
    for (let row = 0; row < 4; row++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.4, 8), coneMat);
      cone.position.set(54 + (row % 2 === 0 ? -5 : 5), 0.78, -12 + row * 9);
      cone.castShadow = true;
      scene.add(cone);
    }

    // 6. Auto-generated Return Highway Gantry back to Guanglv Hub Port!
    const hubMeta =
      ctx.allWorlds.find((w) => w.isHub) ??
      ctx.allWorlds.find((w) => w.id !== this.meta.id && !w.isPlaceholder);

    if (hubMeta) {
      const returnPortal: WorldPortalConfig = {
        id: `template-return-${hubMeta.id}`,
        targetWorldId: hubMeta.id,
        position: [0, 0, -102],
        yaw: 0,
        triggerWidth: 13.5,
        triggerHeight: 7,
        triggerDepth: 9,
        transitionType: hubMeta.defaultTransition,
        signTitle: `返程 · ${hubMeta.highwaySignTitle}`,
        signSubtitle: `RETURN TO ${hubMeta.highwaySignEn}`,
        roadCode: hubMeta.roadCode,
        distanceLabel: `${hubMeta.distanceKm.toFixed(1)} km`,
        accentColor: hubMeta.themeColor,
      };

      const returnGantry = createHighwayGantry(returnPortal, styleUnifier, physics);
      scene.add(returnGantry);
      this.portals.push(returnPortal);
      ctx.registerPortal(returnPortal);
    }

    // 7. Guangxi Karst Mountain Ring & Instanced Trees
    //    Note: engine-core automatically applies `ctx.quality` (shadow mode, shader LOD, DPR, anisotropy,
    //    and `userData.perfRole` shadow/culling rules) across every mounted world with zero extra boilerplate!
    scene.add(
      createKarstMountainRing(styleUnifier, {
        innerRadius: 145,
        outerRadius: 205,
        count: 38,
        seed: 888,
        clearAngles: [
          { angle: Math.PI, spread: 0.28 },
          { angle: 0, spread: 0.28 },
        ],
      })
    );

    const treePositions: Array<[number, number, number]> = [];
    for (let i = 0; i < 34; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const x = side * (24 + ((i * 19) % 72));
      const z = -88 + ((i * 29) % 176);
      if (Math.hypot(x + 64, z - 6) < 42) continue; // Keep lake clear
      if (Math.abs(x - 54) < 22 && Math.abs(z - 4) < 28) continue; // Keep test pad clear
      if (Math.hypot(x, z) < 34) continue; // Keep central plaza clear
      treePositions.push([x, 0, z]);
    }
    scene.add(createInstancedTrees(styleUnifier, treePositions, 303));

    // Park 2 local vehicles on the east test-drive pad so players who arrive or walk can switch freely!
    await Promise.all([
      ctx.spawnVehicle({
        id: 'tpl-escooter-1',
        kind: 'escooter',
        name: '景区共享小电驴',
        position: [44, 0.16, 10],
        yaw: -Math.PI * 0.35,
      }),
      ctx.spawnVehicle({
        id: 'tpl-convertible-1',
        kind: 'convertible',
        name: '样板世界观光跑车',
        position: [44, 0.16, -4],
        yaw: -Math.PI * 0.2,
      }),
    ]);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    if (this.beaconGem) {
      this.beaconGem.rotation.y += dt * 1.1;
      this.beaconGem.position.y = this.beaconY + Math.sin(this.elapsed * 2.2) * 0.65;
    }
  }

  public unmount(): void {
    this.beaconGem = null;
    this.portals = [];
  }

  public getPortals(): WorldPortalConfig[] {
    return this.portals;
  }

  public getSpawnPoint(): WorldSpawnPoint {
    return this.meta.spawnPoint;
  }

  /** Example World Zone contract: clean central highway + open meadow, zero Hub Port leakage! */
  public querySurface(pos: Vec3Tuple, slopeRad = 0): VehicleSurfaceKind {
    if (Math.abs(slopeRad) > 0.08 || pos[1] > 0.6) return 'offroad-ramp';
    if (Math.abs(pos[0]) <= 12) return 'asphalt';
    if (Math.hypot(pos[0], pos[2]) <= 36) return 'granite';
    return 'grass';
  }

  public getAcousticZones(): readonly AcousticZoneDef[] {
    return [
      {
        id: 'template-main-highway',
        kind: 'highway-corridor',
        shape: 'box',
        center: [0, 0, 0],
        halfExtents: [14, 180],
      },
    ];
  }
}

export function createTemplateWorld(): IWorldModule<WorldRuntimeContext> {
  return new TemplateWorld();
}

export default createTemplateWorld;
