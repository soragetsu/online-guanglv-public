import * as THREE from 'three';
import type { AcousticZoneDef, Vec3Tuple } from '@guanglv/shared-protocol';
import { GUANGLV_PALETTE, type WorldRuntimeContext } from '@guanglv/engine-core';
import { TONGLING_BOTANY_GUIDES } from './meta';

export interface TonglingValleyHandle {
  acousticZones: AcousticZoneDef[];
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

const TONGLING_WF_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TONGLING_WF_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }
  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float s1 = vnoise(vec2(vUv.x * 14.0, vUv.y * 10.0 + uTime * 3.1));
    float s2 = vnoise(vec2(vUv.x * 30.0, vUv.y * 18.0 + uTime * 5.2));
    float body = s1 * 0.55 + s2 * 0.45;
    float edge = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
    float splash = 1.0 - smoothstep(0.0, 0.22, vUv.y);
    vec3 col = mix(vec3(0.62, 0.90, 0.96), vec3(1.14, 1.18, 1.24), smoothstep(0.3, 0.78, body) + splash * 0.55);
    gl_FragColor = vec4(col, edge * (0.68 + body * 0.3));
  }
`;

function makeRedGateSign(title: string, sub: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#991b1b';
    ctx.fillRect(0, 0, 1024, 256);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.strokeRect(14, 14, 996, 228);

    ctx.fillStyle = '#fde68a';
    ctx.font = '800 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sub, 512, 72);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 84px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.fillText(title, 512, 162);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeBotanyPlaqueTexture(title: string, tag: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#059669';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, 492, 236);

    ctx.fillStyle = '#065f46';
    ctx.font = '800 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 256, 72);

    ctx.fillStyle = '#0f2926';
    ctx.font = '900 38px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(title, 256, 142);

    ctx.fillStyle = '#047857';
    ctx.font = '700 22px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText('按 [F] 解锁 1.8 亿年植物研学解说', 256, 206);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addWalkwayRamp(
  parent: THREE.Group,
  ctx: WorldRuntimeContext,
  start: Vec3Tuple,
  end: Vec3Tuple,
  width: number,
  mat: THREE.Material,
  railMat: THREE.Material
): void {
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const dz = end[2] - start[2];
  const horiz = Math.hypot(dx, dz);
  const fullLen = Math.hypot(horiz, dy);
  const yaw = Math.atan2(dx, dz);
  const pitch = -Math.atan2(dy, horiz);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
  const thick = 0.45;
  const down = new THREE.Vector3(0, -thick * 0.5, 0).applyQuaternion(q);
  const mid: Vec3Tuple = [
    (start[0] + end[0]) * 0.5 + down.x,
    (start[1] + end[1]) * 0.5 + down.y,
    (start[2] + end[2]) * 0.5 + down.z,
  ];

  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, thick, fullLen), mat);
  deck.position.set(mid[0], mid[1], mid[2]);
  deck.quaternion.copy(q);
  deck.receiveShadow = true;
  deck.castShadow = true;
  deck.userData.visualRole = 'pbr-wood-boardwalk';
  parent.add(deck);
  ctx.physics.addStaticBox(mid, [width * 0.5, thick * 0.5, fullLen * 0.5], yaw, pitch);

  // Vine-carved wooden guardrails on both sides
  const sideOffset = new THREE.Vector3(width * 0.5 - 0.14, 0.52, 0);
  for (const s of [-1, 1]) {
    const off = sideOffset.clone().setX(s * (width * 0.5 - 0.14)).applyQuaternion(q);
    const railPos: Vec3Tuple = [
      (start[0] + end[0]) * 0.5 + off.x,
      (start[1] + end[1]) * 0.5 + off.y,
      (start[2] + end[2]) * 0.5 + off.z,
    ];
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.96, fullLen), railMat);
    rail.position.set(railPos[0], railPos[1], railPos[2]);
    rail.quaternion.copy(q);
    parent.add(rail);
    ctx.physics.addStaticBox(railPos, [0.14, 0.52, fullLen * 0.5], yaw, pitch);
  }
}

export function buildTonglingGrandCanyon(ctx: WorldRuntimeContext): TonglingValleyHandle {
  const { scene, physics, styleUnifier } = ctx;
  const root = new THREE.Group();
  root.name = 'tongling-grand-canyon';
  scene.add(root);

  const disposableTextures: THREE.Texture[] = [];

  const woodMat = styleUnifier.getToonMaterial(0x8a5a32);
  const vineRailMat = styleUnifier.getToonMaterial(0x6c4c2e);
  const roofDarkMat = styleUnifier.getToonMaterial(0x232d36);
  const redWoodMat = styleUnifier.getToonMaterial(0x9b2226);
  const cliffMat = styleUnifier.getToonMaterial(0x465d54);
  const mossFloorMat = styleUnifier.getToonMaterial(0x2d6a4f);
  const fernLeafMat = styleUnifier.getToonMaterial(0x1f7a4c);
  const fiddleheadMat = styleUnifier.getToonMaterial(0x4ade80);
  const blossomMat = styleUnifier.getToonMaterial(0xe11d48);

  // =========================================================================
  // 1. 通灵大峡谷古风红牌坊大门 (video 00:28!) at (-130, 0, -34)
  // =========================================================================
  const gate = new THREE.Group();
  gate.position.set(-130, 0, -34);
  gate.rotation.y = Math.PI * 0.5;
  for (const gx of [-5.2, 5.2]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 5.8, 8), redWoodMat);
    col.position.set(gx, 2.9, 0);
    col.castShadow = true;
    gate.add(col);
    physics.addStaticCylinder([-130, 2.9, -34 + gx], 2.9, 0.45);
  }
  const gateRoof = new THREE.Mesh(new THREE.BoxGeometry(13.2, 0.85, 3.6), roofDarkMat);
  gateRoof.position.set(0, 6.0, 0);
  gateRoof.castShadow = true;
  gate.add(gateRoof);

  const redSignTex = makeRedGateSign('通 灵 大 峡 谷', 'TONGLING GRAND CANYON · 1.8 亿年侏罗纪秘境');
  disposableTextures.push(redSignTex);
  const redBoard = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 1.9, 0.28),
    new THREE.MeshBasicMaterial({ map: redSignTex })
  );
  redBoard.position.set(0, 4.7, 0.32);
  gate.add(redBoard);
  const redBoardBack = redBoard.clone();
  redBoardBack.position.z = -0.32;
  redBoardBack.rotation.y = Math.PI;
  gate.add(redBoardBack);
  root.add(gate);

  // =========================================================================
  // 2. 三角梅红木月亮门花廊 (video 01:49!) at (-142, 0, -36)
  // =========================================================================
  const moonGate = new THREE.Group();
  moonGate.position.set(-142, 0, -36);
  moonGate.rotation.y = Math.PI * 0.5;
  for (const mx of [-2.8, 2.8]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.2, 0.35), redWoodMat);
    post.position.set(mx, 2.1, 0);
    moonGate.add(post);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.45, 0.55), redWoodMat);
  topBeam.position.set(0, 4.3, 0);
  moonGate.add(topBeam);

  // Magenta bougainvillea blossom clusters draped over the moon gate
  for (let i = 0; i < 18; i++) {
    const ang = (i / 17) * Math.PI;
    const bx = Math.cos(ang) * 3.1;
    const by = 2.0 + Math.sin(ang) * 2.5;
    const cluster = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45 + (i % 3) * 0.12, 0), blossomMat);
    cluster.position.set(bx, by, (i % 2 === 0 ? 1 : -1) * 0.25);
    moonGate.add(cluster);
  }
  root.add(moonGate);

  // =========================================================================
  // 3. 盘山仿树藤生态木栈道下行至“地心”天坑 (y = 0 -> y = -11.5m!)
  // =========================================================================
  // Entry landing pad (-130..-144, y=0)
  const topPad = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 10), woodMat);
  topPad.position.set(-136, -0.15, -35);
  topPad.receiveShadow = true;
  topPad.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(topPad);
  physics.addStaticBox([-136, -0.15, -35], [8, 0.25, 5]);

  // 3 smooth walkable descending boardwalk flights + intermediate rest landings
  addWalkwayRamp(root, ctx, [-143, 0.08, -36], [-159, -3.8, -56], 4.8, woodMat, vineRailMat);
  const land1 = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.45, 7.5), woodMat);
  land1.position.set(-160, -4.0, -58);
  land1.receiveShadow = true;
  land1.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(land1);
  physics.addStaticBox([-160, -4.0, -58], [3.75, 0.22, 3.75]);

  addWalkwayRamp(root, ctx, [-160, -3.8, -60], [-164, -7.8, -82], 4.8, woodMat, vineRailMat);
  const land2 = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.45, 7.5), woodMat);
  land2.position.set(-165, -8.0, -84);
  land2.receiveShadow = true;
  land2.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(land2);
  physics.addStaticBox([-165, -8.0, -84], [3.75, 0.22, 3.75]);

  addWalkwayRamp(root, ctx, [-166, -7.8, -86], [-178, -11.3, -104], 4.8, woodMat, vineRailMat);

  // Sunken Sinkhole Viewing Floor & Yuanyang Pool Viewing Deck (y = -11.5m)
  const sinkholeFloor = new THREE.Mesh(new THREE.CylinderGeometry(48, 52, 1.2, 24), mossFloorMat);
  sinkholeFloor.position.set(-196, -12.4, -126);
  sinkholeFloor.receiveShadow = true;
  root.add(sinkholeFloor);
  physics.addStaticBox([-196, -12.4, -126], [46, 0.6, 46]);

  const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 18), woodMat);
  lowerDeck.position.set(-184, -11.55, -110);
  lowerDeck.receiveShadow = true;
  lowerDeck.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(lowerDeck);
  physics.addStaticBox([-184, -11.55, -110], [10, 0.25, 9]);

  // Viewing benches at the Yuanyang Pool waterfall deck!
  ctx.registerBenchSeats('tl-pool-bench', '通灵大瀑布观瀑长椅', -182, -108, -10.8, 0.6, 3.0, 2, true);

  // Shuttle back up to Tongling Parking Lot so walkers don't have to climb back up unless they want to!
  ctx.registerInteractable({
    id: 'tongling-return-shuttle',
    kind: 'activity',
    label: '🚐 乘峡谷观光车返回通灵停车场（继续自驾）',
    sublabel: '通灵大峡谷谷底接驳站',
    position: [-177, -11.2, -104],
    radiusM: 5.5,
    payload: { gulongAction: 'shuttle-to-tongling-gate' },
  });

  // =========================================================================
  // 4. 水帘洞悬崖画框隧道 (video 00:07!) + 天坑绝壁群
  // =========================================================================
  const caveArch = new THREE.Mesh(
    new THREE.TorusGeometry(6.8, 2.2, 8, 16, Math.PI),
    styleUnifier.getToonMaterial(0x303e3a)
  );
  caveArch.position.set(-181, -11.6, -106);
  caveArch.rotation.y = -Math.PI * 0.25;
  root.add(caveArch);

  // Towering Vertical Sinkhole Cliffs framing Tongling Valley (kept cleanly BEHIND the z=-154 waterfall curtain!)
  const cliffCoords: Array<[number, number, number, number]> = [
    [-238, -124, 22, 68],
    [-234, -166, 24, 82],
    [-202, -182, 24, 96], // Main sheer cliff wall cleanly behind 188.6m Waterfall (front face at z = -158)!
    [-162, -168, 22, 74],
    [-226, -78, 20, 62],
  ];
  for (const [cx, cz, rad, h] of cliffCoords) {
    const cliff = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.72, rad, h, 9), cliffMat);
    cliff.position.set(cx, -12 + h * 0.5, cz);
    root.add(cliff);
  }

  // =========================================================================
  // 5. 188.6m 通灵单级大瀑布 + 碧绿鸳鸯潭 (video 00:20–00:26 & 00:42!)
  // =========================================================================
  const poolMat = new THREE.MeshStandardMaterial({
    color: 0x0d9488,
    emissive: 0x0f766e,
    emissiveIntensity: 0.28,
    roughness: 0.18,
    metalness: 0.12,
  });
  const yuanyangPool = new THREE.Mesh(new THREE.CylinderGeometry(24, 24, 0.3, 28), poolMat);
  yuanyangPool.position.set(-200, -11.65, -138);
  root.add(yuanyangPool);

  const wfMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: TONGLING_WF_VERT,
    fragmentShader: TONGLING_WF_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Dramatic tall single-drop waterfall plunging down the vertical sinkhole cliff!
  const mainFall = new THREE.Mesh(new THREE.PlaneGeometry(14, 86), wfMat);
  mainFall.position.set(-201, 31, -154);
  mainFall.rotation.y = 0.22;
  mainFall.userData.visualRole = 'skip-enhancer';
  root.add(mainFall);

  const sideFall = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 76), wfMat);
  sideFall.position.set(-212, 26, -151);
  sideFall.rotation.y = 0.34;
  sideFall.userData.visualRole = 'skip-enhancer';
  root.add(sideFall);

  // Billowing mist clouds over Yuanyang Pool
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdcfce7,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const mistPuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(4.2 + (i % 3) * 1.4, 8, 8), mistMat);
    puff.position.set(-210 + i * 3.8, -10.2 + (i % 2) * 1.6, -150 + (i % 3) * 2.4);
    puff.userData.baseY = puff.position.y;
    puff.userData.phase = i * 0.85;
    puff.userData.visualRole = 'skip-enhancer';
    root.add(puff);
    mistPuffs.push(puff);
  }

  // =========================================================================
  // 6. 侏罗纪四维植物研学走廊: Sculpted 桫椤 Tree Ferns, 观音莲座蕨, 4×[F] Plaques!
  // =========================================================================
  // Instanced Jurassic Tree Ferns (桫椤) lining the descent boardwalk (2 Draw Calls!)
  const fernSpots: Vec3Tuple[] = [
    [-147, -0.8, -42],
    [-152, -2.1, -46],
    [-156, -3.4, -52],
    [-166, -4.4, -58],
    [-155, -5.5, -68],
    [-168, -6.8, -76],
    [-158, -8.2, -84],
    [-172, -9.5, -94],
    [-176, -11.4, -114],
    [-194, -11.4, -118],
    [-172, -11.4, -120],
    [-188, -11.4, -100],
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 3.8, 7);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, vineRailMat, fernSpots.length);
  const canopyGeo = new THREE.ConeGeometry(2.6, 1.15, 9);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, fernLeafMat, fernSpots.length);
  const dummy = new THREE.Object3D();
  fernSpots.forEach((p, idx) => {
    const sc = 0.85 + (idx % 3) * 0.24;
    dummy.position.set(p[0], p[1] + 1.9 * sc, p[2]);
    dummy.scale.set(sc, sc, sc);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(p[0], p[1] + 3.9 * sc, p[2]);
    dummy.scale.set(sc * 1.15, sc * 0.85, sc * 1.15);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(idx, dummy.matrix);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  root.add(trunkInst, canopyInst);

  // Iconic Coiled Fiddlehead Ferns (观音莲座蕨, video 00:37!) beside Study Plaque #2
  for (let i = 0; i < 6; i++) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.35 + (i % 3) * 0.25, 6), fiddleheadMat);
    const ox = -163.5 + (i - 2.5) * 0.52;
    const oz = -81.5 + (i % 2) * 0.48;
    stem.position.set(ox, -7.2, oz);
    root.add(stem);
    const coil = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.06, 6, 12, Math.PI * 1.65), fiddleheadMat);
    coil.position.set(ox, -6.45 + (i % 3) * 0.14, oz);
    root.add(coil);
  }

  // Register 4 Botanical Study Plaques with [F] interaction -> opens Botany Guide Card + grants Coins!
  const plaqueSpots: Array<{ pos: Vec3Tuple; yaw: number; guideIndex: number }> = [
    { pos: [-151, -1.6, -48], yaw: 0.8, guideIndex: 0 }, // 桫椤
    { pos: [-161, -4.0, -59], yaw: 0.4, guideIndex: 1 }, // 观音莲座蕨
    { pos: [-166, -8.0, -85], yaw: 0.5, guideIndex: 2 }, // 千年古藤
    { pos: [-180, -11.4, -108], yaw: 0.3, guideIndex: 3 }, // 通灵天坑
  ];

  for (const ps of plaqueSpots) {
    const guide = TONGLING_BOTANY_GUIDES[ps.guideIndex];
    const plaqueGroup = new THREE.Group();
    plaqueGroup.position.set(ps.pos[0], ps.pos[1], ps.pos[2]);
    plaqueGroup.rotation.y = ps.yaw;

    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.35, 6), woodMat);
    stand.position.y = 0.68;
    plaqueGroup.add(stand);

    const tex = makeBotanyPlaqueTexture(guide.title, guide.eraTag);
    disposableTextures.push(tex);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(1.55, 0.82, 0.08),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    board.position.set(0, 1.48, 0);
    board.rotation.x = -0.25;
    plaqueGroup.add(board);
    root.add(plaqueGroup);

    ctx.registerInteractable({
      id: guide.id,
      kind: 'activity',
      label: `🌿 植物研学 · ${guide.title}`,
      sublabel: `${guide.eraTag} · 按 [F] 聆听解说（+50 广旅币）`,
      position: ps.pos,
      radiusM: 4.8,
      rewardKey: `botany:${guide.id}`,
      rewardCoins: 50,
      payload: {
        gulongAction: 'open-botany',
        botanyGuide: guide,
      },
    });
  }

  // Acoustic zones for Tongling Grand Waterfall + Forest Sinkhole
  const acousticZones: AcousticZoneDef[] = [
    {
      id: 'tongling-grand-waterfall-zone',
      kind: 'waterfall',
      shape: 'sphere',
      center: [-200, -11, -144],
      radiusM: 34,
      falloffM: 52,
      intensity: 1.25,
    },
    {
      id: 'tongling-water-curtain-cave',
      kind: 'cave',
      shape: 'sphere',
      center: [-181, -11, -106],
      radiusM: 10,
      falloffM: 8,
      intensity: 0.85,
    },
  ];

  void GUANGLV_PALETTE;

  return {
    acousticZones,
    update(_dt: number, elapsed: number) {
      wfMat.uniforms.uTime.value = elapsed;
      for (const puff of mistPuffs) {
        const ph = (puff.userData.phase as number) ?? 0;
        const by = (puff.userData.baseY as number) ?? -10;
        puff.position.y = by + Math.sin(elapsed * 1.05 + ph) * 1.4;
      }
    },
    dispose() {
      for (const t of disposableTextures) t.dispose();
      disposableTextures.length = 0;
    },
  };
}
