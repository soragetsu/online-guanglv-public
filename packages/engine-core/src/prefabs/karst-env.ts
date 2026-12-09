import * as THREE from 'three';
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
 * Generates an iconic Guangxi Guilin-style Qinglv Karst mountain horizon ring
 * using InstancedMesh (only 2 draw calls for 48+ stylized peaks!).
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

  const geo = new THREE.ConeGeometry(1, 1, 7);
  geo.translate(0, 0.5, 0);

  const nearMat = unifier.getToonMaterial(GUANGLV_PALETTE.karstMid);
  const farMat = unifier.getToonMaterial(GUANGLV_PALETTE.karstLight);

  const nearTransforms: THREE.Matrix4[] = [];
  const farTransforms: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.1;
    const isBlocked = clearAngles.some((c) => angleDiff(angle, c.angle) < c.spread);
    if (isBlocked) continue;

    const isFar = i % 2 === 1;
    const radius = isFar
      ? innerRadius + (outerRadius - innerRadius) * (0.55 + rng() * 0.45)
      : innerRadius + (outerRadius - innerRadius) * (rng() * 0.45);

    const baseWidth = 18 + rng() * 24;
    const height = isFar ? 44 + rng() * 52 : 28 + rng() * 36;

    dummy.position.set(Math.sin(angle) * radius, -1, Math.cos(angle) * radius);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(baseWidth, height, baseWidth * (0.85 + rng() * 0.35));
    dummy.updateMatrix();

    if (isFar) {
      farTransforms.push(dummy.matrix.clone());
    } else {
      nearTransforms.push(dummy.matrix.clone());
    }
  }

  if (nearTransforms.length > 0) {
    const nearInst = new THREE.InstancedMesh(geo, nearMat, nearTransforms.length);
    nearTransforms.forEach((m, idx) => nearInst.setMatrixAt(idx, m));
    nearInst.instanceMatrix.needsUpdate = true;
    group.add(nearInst);
  }

  if (farTransforms.length > 0) {
    const farInst = new THREE.InstancedMesh(geo, farMat, farTransforms.length);
    farTransforms.forEach((m, idx) => farInst.setMatrixAt(idx, m));
    farInst.instanceMatrix.needsUpdate = true;
    group.add(farInst);
  }

  return group;
}

/**
 * Instanced Low-Poly Qinglv stylized trees (only 2 draw calls for entire forest!).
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

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.2, 6);
  trunkGeo.translate(0, 1.1, 0);
  const crownGeo = new THREE.ConeGeometry(2.1, 4.6, 6);
  crownGeo.translate(0, 4.1, 0);

  const trunkMat = unifier.getToonMaterial(0x7c5439);
  const crownMat = unifier.getToonMaterial(GUANGLV_PALETTE.karstMid);

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
  trunks.castShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  positions.forEach(([x, y, z], idx) => {
    const s = 0.8 + rng() * 0.55;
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
