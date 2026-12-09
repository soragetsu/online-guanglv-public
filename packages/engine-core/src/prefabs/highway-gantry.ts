import * as THREE from 'three';
import type { WorldPortalConfig } from '@guanglv/shared-protocol';
import { GUANGLV_PALETTE } from '../palette';
import type { PhysicsWorld } from '../physics';
import type { StyleUnifier } from '../style-unifier';

function createRoadSignTexture(portal: WorldPortalConfig): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Classic Chinese expressway green backdrop
    ctx.fillStyle = '#0b7a4b';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Crisp outer white reflective border
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 14;
    ctx.strokeRect(18, 18, canvas.width - 36, canvas.height - 36);

    // Top route code pill (yellow/green expressway badge)
    ctx.fillStyle = '#facc15';
    ctx.fillRect(52, 46, 268, 62);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(portal.roadCode, 186, 78);

    // Distance pill on top right
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(canvas.width - 280, 46, 224, 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(portal.distanceLabel, canvas.width - 168, 78);

    // Main Chinese destination title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(portal.signTitle, canvas.width / 2, 186);

    // English / subtitle line
    ctx.fillStyle = '#d1fae5';
    ctx.font = '600 32px "Segoe UI", "Microsoft YaHei", sans-serif';
    ctx.fillText(portal.signSubtitle, canvas.width / 2, 256);

    // Downward lane arrows (2 lanes)
    ctx.fillStyle = '#ffffff';
    for (const ax of [canvas.width * 0.32, canvas.width * 0.68]) {
      ctx.beginPath();
      ctx.moveTo(ax, 344);
      ctx.lineTo(ax - 24, 310);
      ctx.lineTo(ax - 9, 310);
      ctx.lineTo(ax - 9, 286);
      ctx.lineTo(ax + 9, 286);
      ctx.lineTo(ax + 9, 310);
      ctx.lineTo(ax + 24, 310);
      ctx.closePath();
      ctx.fill();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Builds an authentic Chinese Expressway Gantry + Mountain Tunnel Mouth
 * and automatically registers its Rapier physics side-pillars and portal trigger zone.
 */
export function createHighwayGantry(
  portal: WorldPortalConfig,
  unifier: StyleUnifier,
  physics: PhysicsWorld
): THREE.Group {
  const group = new THREE.Group();
  group.name = `highway-gantry-${portal.id}`;
  group.position.set(portal.position[0], portal.position[1], portal.position[2]);
  group.rotation.y = portal.yaw;

  const steelMat = unifier.getToonMaterial(0xdbe4ee);
  const concreteMat = unifier.getToonMaterial(0x94a3b8);
  const rockMat = unifier.getToonMaterial(GUANGLV_PALETTE.karstMid);
  const rockDarkMat = unifier.getToonMaterial(GUANGLV_PALETTE.karstDeep);
  const roadMat = unifier.getToonMaterial(GUANGLV_PALETTE.asphaltDark);
  const stripeMat = unifier.getToonMaterial(GUANGLV_PALETTE.laneYellow);
  const darkVoidMat = new THREE.MeshBasicMaterial({ color: 0x050914 });
  const glowLampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const roadWidth = Math.max(12, portal.triggerWidth + 2);

  // 1. Approach expressway road deck leading into the tunnel
  const roadDeck = new THREE.Mesh(new THREE.BoxGeometry(roadWidth, 0.16, 32), roadMat);
  roadDeck.position.set(0, 0.08, 6);
  roadDeck.receiveShadow = true;
  group.add(roadDeck);

  // Center dashed yellow guidance lines
  for (let z = 18; z >= -8; z -= 5) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.19, 2.5), stripeMat);
    dash.position.set(0, 0.08, z);
    group.add(dash);
  }

  // 2. Green Expressway Steel Gantry Frame (in front of tunnel mouth at local z = +9)
  const gantryZ = 9.5;
  const halfSpan = roadWidth * 0.5 + 0.9;
  const gantryHeight = 8.4;

  for (const sx of [-halfSpan, halfSpan]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, gantryHeight, 8), steelMat);
    pillar.position.set(sx, gantryHeight * 0.5, gantryZ);
    pillar.castShadow = true;
    group.add(pillar);
  }

  const topBeam = new THREE.Mesh(
    new THREE.BoxGeometry(halfSpan * 2 + 0.8, 0.45, 0.45),
    steelMat
  );
  topBeam.position.set(0, gantryHeight - 0.3, gantryZ);
  group.add(topBeam);

  // Expressway green sign board
  const signTexture = createRoadSignTexture(portal);
  const signFrontMat = new THREE.MeshBasicMaterial({ map: signTexture });
  const signBackMat = unifier.getToonMaterial(0x64748b);
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(11.4, 4.25, 0.24), [
    signBackMat,
    signBackMat,
    signBackMat,
    signBackMat,
    signFrontMat, // +Z faces oncoming driver
    signBackMat,
  ]);
  signBoard.position.set(0, 6.9, gantryZ + 0.25);
  signBoard.castShadow = true;
  group.add(signBoard);

  // 3. Concrete Tunnel Portal Arch & Karst Mountain Brow (at local z = -1 .. -14)
  const archSpan = roadWidth + 1.6;
  const archWallHeight = 6.2;

  for (const sx of [-(archSpan * 0.5 + 1.2), archSpan * 0.5 + 1.2]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(2.4, archWallHeight, 14), concreteMat);
    sideWall.position.set(sx, archWallHeight * 0.5, -7);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(archSpan + 5.2, 2.6, 14), concreteMat);
  lintel.position.set(0, archWallHeight + 1.2, -7);
  lintel.castShadow = true;
  group.add(lintel);

  // Glowing tunnel-mouth entry lamps (gives depth cue to drive straight in!)
  for (let i = -3; i <= 3; i++) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.3), glowLampMat);
    lamp.position.set(i * 1.65, archWallHeight - 0.2, 0.12);
    group.add(lamp);
  }

  // Dark tunnel interior void backdrop
  const voidPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(archSpan, archWallHeight + 0.4),
    darkVoidMat
  );
  voidPlane.position.set(0, archWallHeight * 0.5, -8.5);
  group.add(voidPlane);

  // Stylized Guangxi Karst mountain hood embracing the tunnel entrance
  const hillMain = new THREE.Mesh(new THREE.ConeGeometry(16, 18, 7), rockMat);
  hillMain.position.set(0, 14, -12);
  hillMain.scale.set(1.25, 0.9, 0.95);
  hillMain.castShadow = true;
  group.add(hillMain);

  const hillLeft = new THREE.Mesh(new THREE.ConeGeometry(11, 13, 6), rockDarkMat);
  hillLeft.position.set(-11, 8, -9);
  hillLeft.castShadow = true;
  group.add(hillLeft);

  const hillRight = new THREE.Mesh(new THREE.ConeGeometry(11, 14, 6), rockDarkMat);
  hillRight.position.set(11, 8.5, -10);
  hillRight.castShadow = true;
  group.add(hillRight);

  // 4. Register Rapier static colliders for the side walls & gantry pillars (in world coordinates)
  const cos = Math.cos(portal.yaw);
  const sin = Math.sin(portal.yaw);
  const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
    portal.position[0] + lx * cos + lz * sin,
    portal.position[1] + ly,
    portal.position[2] - lx * sin + lz * cos,
  ];

  // Side walls flanking the tunnel entrance so player funnels cleanly into the portal
  physics.addStaticBox(toWorld(-(archSpan * 0.5 + 1.2), 3, -7), [1.3, 3.2, 7.2], portal.yaw);
  physics.addStaticBox(toWorld(archSpan * 0.5 + 1.2, 3, -7), [1.3, 3.2, 7.2], portal.yaw);
  physics.addStaticBox(toWorld(-halfSpan, 4, gantryZ), [0.5, 4, 0.5], portal.yaw);
  physics.addStaticBox(toWorld(halfSpan, 4, gantryZ), [0.5, 4, 0.5], portal.yaw);

  // 5. Register Portal Trigger Zone right at the tunnel mouth (local z = -2.2)
  physics.addTriggerZone({
    id: `portal:${portal.id}`,
    position: toWorld(0, portal.triggerHeight * 0.5, -2.0),
    halfExtents: [
      portal.triggerWidth * 0.5,
      portal.triggerHeight * 0.5,
      portal.triggerDepth * 0.5,
    ],
    yaw: portal.yaw,
    metadata: {
      kind: 'world-portal',
      portal,
    },
  });

  return group;
}
