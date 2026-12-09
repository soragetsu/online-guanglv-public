import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GUANGLV_PALETTE } from '../palette';
import type { StyleUnifier } from '../style-unifier';

export interface KarstRingOptions {
  innerRadius?: number;
  outerRadius?: number;
  count?: number;
  seed?: number;
  /** Optional angular gaps (in radians) to keep highway corridors visually open. */
  clearAngles?: Array<{ angle: number; spread: number }>;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/**
 * Create a sculpted rounded-crest Karst peak cluster (main peak + shoulder peak)
 * instead of sharp geometric cones, for authentic Guilin/Nanning Qinglv ink-wash silhouettes!
 */
function createKarstPeakGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const mainPeak = new THREE.CylinderGeometry(0.18, 1.0, 1.0, 9, 4);
  mainPeak.translate(0, 0.5, 0);
  parts.push(mainPeak.toNonIndexed());
  mainPeak.dispose();

  const shoulder = new THREE.CylinderGeometry(0.14, 0.72, 0.68, 8, 3);
  shoulder.translate(0.55, 0.34, 0.18);
  parts.push(shoulder.toNonIndexed());
  shoulder.dispose();

  const cap = new THREE.IcosahedronGeometry(0.22, 1);
  cap.scale(1.0, 0.75, 1.0);
  cap.translate(0, 0.96, 0);
  parts.push(cap.toNonIndexed());
  cap.dispose();

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged?.computeVertexNormals();
  return merged ?? new THREE.ConeGeometry(1, 1, 8);
}

/**
 * Generates an iconic Guangxi Qinglv Karst mountain horizon ring
 * with 3 atmospheric depth bands (only 3 Draw Calls for 68+ sculpted peak clusters!).
 */
export function createKarstMountainRing(
  unifier: StyleUnifier,
  options: KarstRingOptions = {}
): THREE.Group {
  const {
    innerRadius = 155,
    outerRadius = 245,
    count = 44,
    seed = 42,
    clearAngles = [],
  } = options;

  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'karst-mountain-ring';

  const geo = createKarstPeakGeometry();

  const nearMat = unifier.getToonMaterial(0x3a816b);
  const midMat = unifier.getToonMaterial(0x529b87);
  const farMat = unifier.getToonMaterial(0x76b5ad);

  const buckets: THREE.Matrix4[][] = [[], [], []];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.1;
    const isBlocked = clearAngles.some((c) => angleDiff(angle, c.angle) < c.spread);
    if (isBlocked) continue;

    const band = i % 3;
    const bandT = band === 0 ? rng() * 0.32 : band === 1 ? 0.32 + rng() * 0.36 : 0.68 + rng() * 0.32;
    const radius = innerRadius + (outerRadius - innerRadius) * bandT;

    const baseWidth = 22 + rng() * 26;
    const height = band === 2 ? 52 + rng() * 54 : band === 1 ? 38 + rng() * 44 : 26 + rng() * 34;

    dummy.position.set(Math.sin(angle) * radius, -1.5, Math.cos(angle) * radius);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(baseWidth, height, baseWidth * (0.85 + rng() * 0.35));
    dummy.updateMatrix();
    buckets[band].push(dummy.matrix.clone());
  }

  const mats = [nearMat, midMat, farMat];
  buckets.forEach((transforms, idx) => {
    if (transforms.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mats[idx], transforms.length);
    transforms.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
  });

  return group;
}

/**
 * Instanced Low-Poly Qinglv stylized shade trees (only 2 draw calls for entire grove!).
 */
export function createInstancedTrees(
  unifier: StyleUnifier,
  positions: Array<[number, number, number]>,
  seed = 101
): THREE.Group {
  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'instanced-trees';

  if (positions.length === 0) return group;

  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.3, 6);
  trunkGeo.translate(0, 1.15, 0);

  // Layered subtropical broad-leaf canopy (2 merged spheres for lush Nanning banyan/camphor look!)
  const canopyParts: THREE.BufferGeometry[] = [];
  const mainCrown = new THREE.DodecahedronGeometry(1.75, 1);
  mainCrown.scale(1.15, 0.85, 1.15);
  mainCrown.translate(0, 3.35, 0);
  canopyParts.push(mainCrown.toNonIndexed());
  mainCrown.dispose();

  const topCrown = new THREE.DodecahedronGeometry(1.25, 1);
  topCrown.scale(1.05, 0.78, 1.05);
  topCrown.translate(0.35, 4.35, -0.2);
  canopyParts.push(topCrown.toNonIndexed());
  topCrown.dispose();

  const crownGeo = mergeGeometries(canopyParts, false) ?? new THREE.ConeGeometry(2.1, 4.6, 6);
  for (const p of canopyParts) p.dispose();
  crownGeo.computeVertexNormals();

  const trunkMat = unifier.getToonMaterial(0x7c5439);
  const crownMat = unifier.getToonMaterial(0x3a946b);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
  trunks.castShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  positions.forEach(([x, y, z], idx) => {
    const s = 0.82 + rng() * 0.52;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns.setMatrixAt(idx, dummy.matrix);
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  group.add(trunks, crowns);
  return group;
}

/**
 * Iconic Nanning Royal Palm Trees (大王椰 / 棕榈树) lining Minzu Avenue & Yongjiang Riverfront!
 * Batched into 2 InstancedMesh Draw Calls (segmented swollen trunks + radiating palm fronds).
 */
export function createNanningPalmTrees(
  unifier: StyleUnifier,
  positions: Array<[number, number, number]>,
  seed = 303
): THREE.Group {
  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'nanning-royal-palms';
  if (positions.length === 0) return group;

  // Royal palm trunk: signature grey-ivory ringed lower bole + slender emerald crownshaft
  const trunkParts: THREE.BufferGeometry[] = [];
  const bole = new THREE.CylinderGeometry(0.28, 0.42, 6.4, 7);
  bole.translate(0, 3.2, 0);
  trunkParts.push(bole.toNonIndexed());
  bole.dispose();
  const shaft = new THREE.CylinderGeometry(0.22, 0.28, 1.4, 7);
  shaft.translate(0, 7.0, 0);
  trunkParts.push(shaft.toNonIndexed());
  shaft.dispose();
  const trunkGeo = mergeGeometries(trunkParts, false) ?? new THREE.CylinderGeometry(0.26, 0.4, 7.4, 7);
  for (const p of trunkParts) p.dispose();
  trunkGeo.computeVertexNormals();

  // Radiating 7-frond arched palm crown merged into 1 Draw Call
  const frondParts: THREE.BufferGeometry[] = [];
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2;
    const f = new THREE.ConeGeometry(0.55, 3.6, 4);
    f.scale(1.0, 1.0, 0.28);
    f.rotateX(Math.PI * 0.38);
    f.translate(0, 0, 1.45);
    f.rotateY(ang);
    f.translate(0, 7.7, 0);
    frondParts.push(f.toNonIndexed());
    f.dispose();
  }
  // Upper upright young fronds
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.4;
    const f = new THREE.ConeGeometry(0.42, 2.5, 4);
    f.scale(1.0, 1.0, 0.28);
    f.rotateX(Math.PI * 0.2);
    f.translate(0, 0, 0.9);
    f.rotateY(ang);
    f.translate(0, 8.0, 0);
    frondParts.push(f.toNonIndexed());
    f.dispose();
  }
  const crownGeo = mergeGeometries(frondParts, false) ?? new THREE.SphereGeometry(2.2, 8, 6);
  for (const p of frondParts) p.dispose();
  crownGeo.computeVertexNormals();

  const trunkMat = unifier.getToonMaterial(0xbeb6a6);
  const frondMat = unifier.getToonMaterial(0x2f8f5b);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, frondMat, positions.length);
  trunks.castShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  positions.forEach(([x, y, z], idx) => {
    const s = 0.88 + rng() * 0.34;
    dummy.position.set(x, y, z);
    dummy.rotation.set((rng() - 0.5) * 0.04, rng() * Math.PI * 2, (rng() - 0.5) * 0.04);
    dummy.scale.set(s, s * (0.94 + rng() * 0.16), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns.setMatrixAt(idx, dummy.matrix);
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  group.add(trunks, crowns);
  return group;
}

/**
 * Nanning Vibrant Bougainvillea Flower Beds (三角梅花境) for medians, plaza borders & bridges!
 * Only 2 InstancedMesh Draw Calls total (foliage cushion + magenta-crimson blossom clusters).
 */
export function createBougainvilleaBeds(
  unifier: StyleUnifier,
  positions: Array<[number, number, number]>,
  seed = 404
): THREE.Group {
  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'nanning-bougainvillea';
  if (positions.length === 0) return group;

  const foliageGeo = new THREE.DodecahedronGeometry(0.95, 1);
  foliageGeo.scale(1.3, 0.62, 1.15);
  foliageGeo.translate(0, 0.38, 0);

  const blossomParts: THREE.BufferGeometry[] = [];
  for (const [bx, by, bz, r] of [
    [-0.45, 0.68, 0.25, 0.42],
    [0.42, 0.72, -0.18, 0.45],
    [0.05, 0.85, 0.15, 0.48],
    [-0.18, 0.62, -0.42, 0.38],
  ]) {
    const b = new THREE.IcosahedronGeometry(r, 0);
    b.translate(bx, by, bz);
    blossomParts.push(b.toNonIndexed());
    b.dispose();
  }
  const blossomGeo = mergeGeometries(blossomParts, false) ?? new THREE.IcosahedronGeometry(0.6, 0);
  for (const p of blossomParts) p.dispose();
  blossomGeo.computeVertexNormals();

  const foliageMat = unifier.getToonMaterial(GUANGLV_PALETTE.karstMid);
  const blossomMat = unifier.getToonMaterial(0xdb2777); // Vivid Nanning Bougainvillea magenta

  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, positions.length);
  const blossomInst = new THREE.InstancedMesh(blossomGeo, blossomMat, positions.length);
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;
  blossomInst.castShadow = true;

  const dummy = new THREE.Object3D();
  positions.forEach(([x, y, z], idx) => {
    const s = 0.85 + rng() * 0.4;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(idx, dummy.matrix);
    blossomInst.setMatrixAt(idx, dummy.matrix);
  });

  foliageInst.instanceMatrix.needsUpdate = true;
  blossomInst.instanceMatrix.needsUpdate = true;
  group.add(foliageInst, blossomInst);
  return group;
}
