import * as THREE from 'three';
import { patchStylizedPbrMaterial } from '../visual/stylized-pbr';

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createFallenLeafClusterTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const rand = createRng(88412);
    ctx.clearRect(0, 0, size, size);
    const leafColors = ['#6b8c42', '#94a848', '#b88b3b', '#8d5b2d', '#4d7338', '#c73a76'];
    for (let i = 0; i < 42; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = Math.pow(rand(), 0.7) * 96;
      const x = 128 + Math.cos(ang) * dist;
      const y = 128 + Math.sin(ang) * dist;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rand() * Math.PI * 2);
      ctx.fillStyle = leafColors[Math.floor(rand() * leafColors.length)];
      ctx.globalAlpha = 0.55 + rand() * 0.38;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8 + rand() * 10, 3.5 + rand() * 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createWeatheringPatchTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const rand = createRng(41902);
    ctx.clearRect(0, 0, size, size);
    for (let i = 0; i < 18; i++) {
      const rx = 50 + rand() * 156;
      const ry = 50 + rand() * 156;
      const rad = 28 + rand() * 54;
      const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
      g.addColorStop(0, 'rgba(32, 38, 44, 0.24)');
      g.addColorStop(0.65, 'rgba(40, 48, 52, 0.09)');
      g.addColorStop(1, 'rgba(32, 38, 44, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight Instanced Ground Detail Decal Layer (only 2 Draw Calls total!):
 * - Fallen subtropical leaves & bougainvillea petals scattered along Qilou curbs, HQ plaza edges,
 *   and Yongjiang promenade
 * - Subtle stone weathering, curb grime & wet shoreline darkening patches breaking flat ground planes!
 */
export function createGroundDecalLayer(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ground-detail-decals';

  const rand = createRng(61029);
  const quadGeo = new THREE.PlaneGeometry(1, 1);
  quadGeo.rotateX(-Math.PI / 2);

  // 1. Fallen leaves & petals (Qilou sidewalks, HQ plaza borders, Yongjiang riverfront)
  const leafMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  // Along East Qilou Street curbs (Hero Shot ②)
  for (let z = -110; z <= 140; z += 7.5) {
    for (const xBase of [144.2, 167.8]) {
      const s = 1.6 + rand() * 2.0;
      dummy.position.set(xBase + (rand() - 0.5) * 2.2, 0.255, z + (rand() - 0.5) * 4.0);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, 1, s);
      dummy.updateMatrix();
      leafMatrices.push(dummy.matrix.clone());
    }
  }
  // Along HQ Plaza edges & Showroom border (Hero Shot ① & Diag Shot ⑥)
  for (let i = 0; i < 40; i++) {
    const x = (rand() - 0.5) * 116;
    const z = -16 + rand() * 72;
    const s = 1.5 + rand() * 2.4;
    dummy.position.set(x, 0.195, z);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(s, 1, s);
    dummy.updateMatrix();
    leafMatrices.push(dummy.matrix.clone());
  }
  // Along Yongjiang East/West embankments (Hero Shot ③ & Diag Shot ④⑤)
  for (let z = -130; z <= 220; z += 11) {
    for (const xBase of [-142, -246]) {
      const s = 2.0 + rand() * 2.6;
      dummy.position.set(xBase + (rand() - 0.5) * 6.0, 0.045, z + (rand() - 0.5) * 5.0);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(s, 1, s);
      dummy.updateMatrix();
      leafMatrices.push(dummy.matrix.clone());
    }
  }

  const leafMat = new THREE.MeshStandardMaterial({
    map: createFallenLeafClusterTexture(),
    transparent: true,
    depthWrite: false,
    roughness: 0.84,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  patchStylizedPbrMaterial(leafMat, { hueShiftStrength: 0.2, heightFog: true });

  const leafInst = new THREE.InstancedMesh(quadGeo, leafMat, leafMatrices.length);
  leafMatrices.forEach((m, i) => leafInst.setMatrixAt(i, m));
  leafInst.instanceMatrix.needsUpdate = true;
  leafInst.receiveShadow = true;
  group.add(leafInst);

  // 2. Subtle Ground Weathering / Curb Dampness / Tire Wear Patches (1 Draw Call!)
  const wearMatrices: THREE.Matrix4[] = [];
  for (let z = -120; z <= 220; z += 14) {
    for (const rx of [151.5, 160.5, -148.0, -241.0]) {
      const sx = 3.2 + rand() * 3.8;
      const sz = 5.5 + rand() * 7.5;
      const y = rx > 0 ? 0.095 : 0.035;
      dummy.position.set(rx + (rand() - 0.5) * 2.0, y, z + (rand() - 0.5) * 5.0);
      dummy.rotation.set(0, (rand() - 0.5) * 0.4, 0);
      dummy.scale.set(sx, 1, sz);
      dummy.updateMatrix();
      wearMatrices.push(dummy.matrix.clone());
    }
  }
  // Plaza subtle weathered stone tonal breakup decals
  for (let i = 0; i < 28; i++) {
    const sx = 4.5 + rand() * 6.5;
    const sz = 4.5 + rand() * 6.5;
    dummy.position.set((rand() - 0.5) * 105, 0.188, -8 + rand() * 62);
    dummy.rotation.set(0, rand() * Math.PI * 2, 0);
    dummy.scale.set(sx, 1, sz);
    dummy.updateMatrix();
    wearMatrices.push(dummy.matrix.clone());
  }

  const wearMat = new THREE.MeshStandardMaterial({
    map: createWeatheringPatchTexture(),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    roughness: 0.48,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  patchStylizedPbrMaterial(wearMat, { hueShiftStrength: 0.15, heightFog: true });

  const wearInst = new THREE.InstancedMesh(quadGeo, wearMat, wearMatrices.length);
  wearMatrices.forEach((m, i) => wearInst.setMatrixAt(i, m));
  wearInst.instanceMatrix.needsUpdate = true;
  wearInst.receiveShadow = true;
  group.add(wearInst);

  return group;
}
