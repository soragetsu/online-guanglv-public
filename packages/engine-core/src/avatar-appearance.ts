import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  getCosmeticById,
  normalizeAvatarConfig,
  type AdDecalId,
  type AvatarConfig,
  type AvatarGender,
  type BackAccessoryId,
  type BottomStyleId,
  type HairStyleId,
  type HeadAccessoryId,
  type ShoesStyleId,
  type TopStyleId,
} from '@guanglv/shared-protocol';
import { CC0_ASSETS, type AssetKit } from './asset-kit';
import type { StyleUnifier } from './style-unifier';
import { cloneMaterialSafely } from './visual/shader-hooks';

const ACCESSORY_GROUP_NAME = '__guanglv-avatar-accessory';
const AD_DECAL_GROUP_NAME = '__guanglv-avatar-ad-decal';

export type AvatarBoneSlot = 'head' | 'chest' | 'rightHand' | 'leftHand';
export type ModularSlot = 'head' | 'top' | 'bottom' | 'shoes';

const BONE_ALIASES: Record<AvatarBoneSlot, readonly string[]> = {
  head: ['head', 'mixamorighead', 'head_end'],
  chest: ['chest', 'spine2', 'torso', 'spine1', 'mixamorigspine2', 'mixamorigspine1'],
  rightHand: ['wristr', 'wrist.r', 'handr', 'hand.r', 'righthand', 'mixamorigrighthand', 'arm-right'],
  leftHand: ['wristl', 'wrist.l', 'handl', 'hand.l', 'lefthand', 'mixamoriglefthand', 'arm-left'],
};

const SKIN_NAMES = new Set(['skin', 'skin_darker']);
const EYE_NAMES = new Set(['eye', 'eyebrows', 'moustache']);
const HAIR_NAMES = new Set(['hair', 'hair_blond', 'hair_brown']);

export type AccessoryBuilderFn = (
  primaryHex: string,
  accentHex: string,
  unifier: StyleUnifier
) => THREE.Group;

/**
 * Finds a standardized humanoid bone (Quaternius / Mixamo / legacy Kenney) using alias matching.
 */
export function findAvatarBone(root: THREE.Object3D, slot: AvatarBoneSlot): THREE.Object3D | null {
  const aliases = BONE_ALIASES[slot];
  const candidates = new Map<string, THREE.Object3D>();
  root.traverse((obj) => {
    if (obj.name === ACCESSORY_GROUP_NAME || obj.name === AD_DECAL_GROUP_NAME) return;
    const lower = obj.name.toLowerCase();
    if (!candidates.has(lower)) {
      candidates.set(lower, obj);
    }
  });
  for (const alias of aliases) {
    const hit = candidates.get(alias);
    if (hit) return hit;
  }
  return null;
}

/**
 * Creates a metric-calibrated mount group attached to a bone so child props always render
 * in true 1:1 meters (compensating for FBX->GLB 100x armature scale when present).
 */
export function createMetricBoneMount(
  characterRoot: THREE.Object3D,
  bone: THREE.Object3D,
  groupName = ACCESSORY_GROUP_NAME
): THREE.Group {
  characterRoot.updateMatrixWorld(true);
  const rootScale = new THREE.Vector3();
  const boneScale = new THREE.Vector3();
  characterRoot.getWorldScale(rootScale);
  bone.getWorldScale(boneScale);

  const rootAvg = Math.max(0.001, (rootScale.x + rootScale.y + rootScale.z) / 3);
  const boneAvg = Math.max(0.001, (boneScale.x + boneScale.y + boneScale.z) / 3);
  const relScale = boneAvg / rootAvg;

  const mount = new THREE.Group();
  mount.name = groupName;
  if (relScale > 0.001) {
    mount.scale.setScalar(1 / relScale);
  }
  return mount;
}

function disposeTempObject(obj: THREE.Object3D): void {
  const seenMats = new Set<THREE.Material>();
  obj.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.geometry && !child.geometry.userData?.__guanglvSharedGeo) {
      child.geometry.dispose();
    }
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (!m || seenMats.has(m)) continue;
      if ((m as unknown as Record<string, boolean>).__guanglvSharedMat) continue;
      const std = m as THREE.MeshStandardMaterial;
      if (std.map && !std.map.userData?.__guanglvSharedTex) {
        std.map.dispose();
      }
      m.dispose();
      seenMats.add(m);
    }
  });
}

function removeTaggedGroups(root: THREE.Object3D, names: readonly string[]): void {
  const nameSet = new Set(names);
  const toRemove: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (nameSet.has(obj.name)) {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) {
    obj.parent?.remove(obj);
    disposeTempObject(obj);
  }
}

/**
 * Unified Head Accessory Socket Standard:
 * - Every head accessory (procedural OR any future .glb model) uses canonical local origin (0,0,0)
 *   and declares a semantic `mode` ('hat-crown' | 'hat-top' | 'face-eyes').
 * - `measureHeadFitMetrics()` auto-measures the currently mounted head/hair SkinnedMeshes in
 *   bind-pose metric space, and `fitHeadAccessoryToSocket()` auto-scales & auto-seats the prop
 *   with ZERO per-hairstyle magic coordinate tweaking!
 */
export type HeadAccessorySocketMode = 'hat-crown' | 'hat-top' | 'face-eyes';

export interface HeadAccessorySocketSpec {
  mode: HeadAccessorySocketMode;
  glbUrl?: string;
  /** Target width ratio relative to measured head/hair width. */
  widthRatio?: number;
  /** Optional subtle vertical seating adjustment (meters, negative seats lower). */
  seatOffsetY?: number;
  /** Optional subtle forward/back adjustment (meters, positive shifts toward face +Z). */
  seatOffsetZ?: number;
  /** Optional yaw rotation in radians for imported GLB orientation alignment. */
  yawOffset?: number;
  /** Keep local Z=0 as crown center (prevents forward visors from pulling the hat backward). */
  preserveCrownCenterZ?: boolean;
}

export interface HeadFitMetrics {
  centerX: number;
  centerZ: number;
  hairCenterZ: number;
  headWidth: number;
  hairWidth: number;
  hairDepth: number;
  eyeY: number;
  browY: number;
  hairTopY: number;
  faceFrontZ: number;
}

export const HEAD_ACCESSORY_SOCKETS: Partial<Record<HeadAccessoryId, HeadAccessorySocketSpec>> = {
  'hat-cap': {
    mode: 'hat-crown',
    widthRatio: 1.2,
    seatOffsetY: -0.015,
    seatOffsetZ: 0.01,
    preserveCrownCenterZ: true,
  },
  'hat-bamboo': {
    mode: 'hat-top',
    widthRatio: 2.85,
    seatOffsetY: 0.012,
  },
  'hat-angler': {
    mode: 'hat-crown',
    widthRatio: 2.15,
    seatOffsetY: -0.008,
  },
  'glasses-cool': {
    mode: 'face-eyes',
    glbUrl: CC0_ASSETS.characterAccessories.glassesCool,
    widthRatio: 1.02,
    seatOffsetZ: 0.01,
  },
};

const DEFAULT_HEAD_METRICS: HeadFitMetrics = {
  centerX: 0,
  centerZ: -0.045,
  hairCenterZ: -0.045,
  headWidth: 0.215,
  hairWidth: 0.228,
  hairDepth: 0.245,
  eyeY: 0.14,
  browY: 0.195,
  hairTopY: 0.305,
  faceFrontZ: 0.088,
};

/**
 * Measures the currently mounted head + hair SkinnedMesh bounding boxes in Head-bone bind-pose
 * metric coordinates (1 unit = 1 meter, completely invariant to active animation frame!).
 */
export function measureHeadFitMetrics(
  characterRoot: THREE.Object3D,
  headBone: THREE.Object3D
): HeadFitMetrics {
  characterRoot.updateMatrixWorld(true);
  const rootScale = new THREE.Vector3();
  const boneScale = new THREE.Vector3();
  characterRoot.getWorldScale(rootScale);
  headBone.getWorldScale(boneScale);
  const relScale =
    Math.max(0.001, (boneScale.x + boneScale.y + boneScale.z) / 3) /
    Math.max(0.001, (rootScale.x + rootScale.y + rootScale.z) / 3);

  const skinBox = new THREE.Box3();
  const hairBox = new THREE.Box3();
  const allBox = new THREE.Box3();
  const tmpV = new THREE.Vector3();
  const matMeshToHead = new THREE.Matrix4();

  characterRoot.traverse((obj) => {
    if (!(obj instanceof THREE.SkinnedMesh) || !obj.skeleton) return;
    if (obj.userData.__guanglvSlot !== 'head') return;
    const boneIdx = obj.skeleton.bones.indexOf(headBone as THREE.Bone);
    if (boneIdx < 0 || !obj.skeleton.boneInverses[boneIdx]) return;

    // Bind-pose transform: vertex(mesh local) -> bindMatrix -> boneInverse(head local) -> * relScale (meters!)
    matMeshToHead.multiplyMatrices(obj.skeleton.boneInverses[boneIdx], obj.bindMatrix);
    const pos = obj.geometry.attributes.position;
    if (!pos) return;

    const firstMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    const role = firstMat ? inferMaterialRole(firstMat, obj.name) : 'neutral';

    for (let i = 0; i < pos.count; i++) {
      tmpV.fromBufferAttribute(pos, i).applyMatrix4(matMeshToHead).multiplyScalar(relScale);
      allBox.expandByPoint(tmpV);
      if (role === 'skin') {
        skinBox.expandByPoint(tmpV);
      } else if (role === 'hair' || role === 'accent') {
        hairBox.expandByPoint(tmpV);
      }
    }
  });

  if (allBox.isEmpty()) {
    return { ...DEFAULT_HEAD_METRICS };
  }
  const refSkin = skinBox.isEmpty() ? allBox : skinBox;
  const refHair = hairBox.isEmpty() ? allBox : hairBox;

  const skinH = Math.max(0.16, refSkin.max.y - refSkin.min.y);
  const headWidth = Math.max(0.16, refSkin.max.x - refSkin.min.x);
  const hairWidth = Math.max(headWidth, refHair.max.x - refHair.min.x);
  const hairDepth = Math.max(0.18, allBox.max.z - allBox.min.z);

  return {
    centerX: (refSkin.min.x + refSkin.max.x) * 0.5,
    centerZ: (refSkin.min.z + refSkin.max.z) * 0.5,
    hairCenterZ: (allBox.min.z + allBox.max.z) * 0.5,
    headWidth,
    hairWidth,
    hairDepth,
    eyeY: refSkin.min.y + skinH * 0.54,
    // Forehead / temple headband line (~74% of skull height, right above eyebrows)
    browY: refSkin.min.y + skinH * 0.74,
    hairTopY: allBox.max.y,
    faceFrontZ: refSkin.max.z,
  };
}

/**
 * Auto-normalizes, scales, and seats ANY head accessory (procedural or imported .glb)
 * onto the measured head/hair metrics with ZERO manual coordinate guesswork.
 */
export function fitHeadAccessoryToSocket(
  prop: THREE.Object3D,
  spec: HeadAccessorySocketSpec,
  metrics: HeadFitMetrics
): THREE.Group {
  const container = new THREE.Group();
  const pivot = new THREE.Group();
  pivot.add(prop);
  if (spec.yawOffset) {
    pivot.rotation.y = spec.yawOffset;
  }
  container.add(pivot);
  container.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(container);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  if (size.x < 1e-4 && size.y < 1e-4 && size.z < 1e-4) {
    return container;
  }

  // Normalize pivot: center X, bottom Y = 0 (for hats) or center Y (for glasses), center Z = 0 (unless preserveCrownCenterZ)
  pivot.position.x -= center.x;
  if (!spec.preserveCrownCenterZ) {
    pivot.position.z -= center.z;
  }
  if (spec.mode === 'face-eyes') {
    pivot.position.y -= center.y;
  } else {
    pivot.position.y -= box.min.y;
  }
  container.updateMatrixWorld(true);

  if (spec.mode === 'hat-crown') {
    // Scale cleanly to measured hair width; clamp vertical scale so tall mohawks never turn caps into giant helmets
    const targetWidth = Math.max(metrics.headWidth, metrics.hairWidth) * (spec.widthRatio ?? 1.18);
    const scaleByW = targetWidth / Math.max(0.05, size.x);
    const requiredCrownH = Math.max(0.08, metrics.hairTopY - metrics.browY + 0.014);
    const scaleByH = requiredCrownH / Math.max(0.05, size.y);
    const cappedHScale = Math.min(Math.max(scaleByW, scaleByH), scaleByW * 1.18);
    container.scale.set(scaleByW, cappedHScale, scaleByW);
    container.position.set(
      metrics.centerX,
      metrics.browY + (spec.seatOffsetY ?? 0),
      metrics.hairCenterZ + (spec.seatOffsetZ ?? 0)
    );
  } else if (spec.mode === 'hat-top') {
    // Wide-brim conical / top-resting hats: seat cleanly onto upper hair crown without floating
    const targetWidth = metrics.headWidth * (spec.widthRatio ?? 2.85);
    const uniformScale = targetWidth / Math.max(0.05, size.x);
    container.scale.setScalar(uniformScale);
    container.position.set(
      metrics.centerX,
      Math.max(metrics.browY + 0.02, metrics.hairTopY - 0.068) + (spec.seatOffsetY ?? 0),
      metrics.hairCenterZ + (spec.seatOffsetZ ?? 0)
    );
  } else {
    // 'face-eyes': snap glasses squarely onto eye bridge in front of nose/face surface
    const targetWidth = metrics.headWidth * (spec.widthRatio ?? 1.02);
    const uniformScale = targetWidth / Math.max(0.05, size.x);
    container.scale.setScalar(uniformScale);
    const scaledDepth = size.z * uniformScale;
    container.position.set(
      metrics.centerX,
      metrics.eyeY + (spec.seatOffsetY ?? 0),
      metrics.faceFrontZ - scaledDepth * 0.36 + (spec.seatOffsetZ ?? 0.01)
    );
  }

  return container;
}

/**
 * Canonical procedural head accessories built at local origin (0, 0, 0) with min.y = 0.
 * Zero character-specific offsets here — `fitHeadAccessoryToSocket()` handles exact sizing & seating!
 */
export const HEAD_ACCESSORY_BUILDERS: Partial<Record<HeadAccessoryId, AccessoryBuilderFn>> = {
  'hat-cap': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);

    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.132, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      primaryMat
    );
    crown.position.set(0, 0.008, 0);
    crown.scale.set(1.0, 0.96, 1.08);
    crown.castShadow = true;

    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.133, 0.135, 0.024, 18), primaryMat);
    rim.position.set(0, 0.012, 0);
    rim.scale.set(1.0, 1, 1.07);

    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.135, 0.012, 14, 1, false, -0.82, 1.64),
      primaryMat
    );
    visor.position.set(0, 0.008, 0.105);
    visor.rotation.x = 0.12;
    visor.scale.set(0.92, 1, 1.18);
    visor.castShadow = true;

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.034, 0.016), accentMat);
    badge.position.set(0, 0.058, 0.142);

    const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), accentMat);
    button.position.set(0, 0.136, 0);

    g.add(crown, rim, visor, badge, button);
    return g;
  },
  'hat-bamboo': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);
    const strawMat = unifier.getToonMaterial(0xd8bc7e);
    const darkBambooMat = unifier.getToonMaterial(0x9a7538);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.15, 22), strawMat);
    cone.position.set(0, 0.075, 0);
    cone.castShadow = true;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.318, 0.012, 6, 24), darkBambooMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.004, 0);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.018, 6, 18), primaryMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.016, 0);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), accentMat);
    finial.position.set(0, 0.154, 0);

    g.add(cone, rim, band, finial);
    return g;
  },
  'glasses-cool': (_primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const accentMat = unifier.getToonMaterial(accentHex);
    const darkMat = unifier.getToonMaterial(0x111827);
    for (const sx of [-0.048, 0.048]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.04, 0.014), darkMat);
      lens.position.set(sx, 0, 0.068);
      g.add(lens);
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.14), accentMat);
      temple.position.set(sx * 1.72, 0.005, 0);
      g.add(temple);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.012, 0.012), accentMat);
    bridge.position.set(0, 0.006, 0.068);
    g.add(bridge);
    return g;
  },
  'hat-angler': (_primaryHex, _accentHex, unifier) => {
    const g = new THREE.Group();
    const strawMat = unifier.getToonMaterial(0xe5c37a);
    const ribbonMat = unifier.getToonMaterial(0x0d9488);
    const goldMat = unifier.getToonMaterial(0xfbbf24);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.018, 22), strawMat);
    brim.position.set(0, 0.01, 0);
    brim.castShadow = true;

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.142, 0.115, 18), strawMat);
    crown.position.set(0, 0.068, 0);
    crown.castShadow = true;

    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.144, 0.146, 0.026, 18), ribbonMat);
    ribbon.position.set(0, 0.028, 0);

    const lurePin = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), goldMat);
    lurePin.position.set(0.145, 0.034, 0.03);

    g.add(brim, crown, ribbon, lurePin);
    return g;
  },
};

/**
 * Metric-calibrated procedural back accessories (attached to Quaternius Chest bone).
 * Chest bone is at y ≈ 1.34m, front chest is +Z, back surface is z ≈ -0.12m.
 */
export const BACK_ACCESSORY_BUILDERS: Partial<Record<BackAccessoryId, AccessoryBuilderFn>> = {
  'pack-travel': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);
    const darkMat = unifier.getToonMaterial(0x1e293b);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.14), primaryMat);
    body.position.set(0, -0.02, -0.185);
    body.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, 0.05), accentMat);
    pocket.position.set(0, -0.09, -0.265);
    const topHandle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.032, 0.032), darkMat);
    topHandle.position.set(0, 0.165, -0.175);
    g.add(body, pocket, topHandle);
    return g;
  },
  'scarf-zhuang': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.028, 8, 18), primaryMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.135, 0.0);

    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.026), primaryMat);
    cape.position.set(0, -0.075, -0.155);
    cape.rotation.x = 0.12;
    cape.castShadow = true;

    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.328, 0.055, 0.032), accentMat);
    trim.position.set(0, -0.25, -0.178);
    trim.rotation.x = 0.12;

    const pattern = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.032), accentMat);
    pattern.position.set(0, -0.04, -0.158);
    pattern.rotation.x = 0.12;

    g.add(collar, cape, trim, pattern);
    return g;
  },
  'basket-fish': (_primaryHex, _accentHex, unifier) => {
    const g = new THREE.Group();
    const bambooMat = unifier.getToonMaterial(0xc89d54);
    const rimMat = unifier.getToonMaterial(0x7c4a1d);
    const tealMat = unifier.getToonMaterial(0x0d9488);

    const creel = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.105, 0.34, 14), bambooMat);
    creel.position.set(0, -0.02, -0.205);
    creel.rotation.x = 0.1;
    creel.castShadow = true;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.018, 6, 14), rimMat);
    rim.rotation.x = Math.PI / 2 + 0.1;
    rim.position.set(0, 0.148, -0.188);

    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.124, 0.012, 6, 14), rimMat);
    belt.rotation.x = Math.PI / 2 + 0.1;
    belt.position.set(0, -0.02, -0.205);

    const fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 4), tealMat);
    fishTail.position.set(0.035, 0.21, -0.19);
    fishTail.rotation.z = -0.35;

    g.add(creel, rim, belt, fishTail);
    return g;
  },
  'pendant-xiuqiu': (_primaryHex, _accentHex, unifier) => {
    const g = new THREE.Group();
    const redMat = unifier.getToonMaterial(0xe11d48);
    const goldMat = unifier.getToonMaterial(0xfbbf24);
    const tealMat = unifier.getToonMaterial(0x0d9488);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.15, 6), goldMat);
    cord.position.set(0, 0.075, -0.155);
    const orb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), redMat);
    orb.position.set(0, -0.035, -0.165);
    orb.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 6, 12), goldMat);
    ring.position.set(0, -0.035, -0.165);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.13, 8), tealMat);
    tassel.position.set(0, -0.165, -0.165);

    g.add(cord, orb, ring, tassel);
    return g;
  },
};

// ---------------------------------------------------------------------------
// Shared Brand Ad Decal Texture Cache & Curved Cloth Patch Geometry
// ---------------------------------------------------------------------------

const adDecalTextureCache = new Map<string, THREE.CanvasTexture>();
const loadedLogoImages = new Map<string, Promise<HTMLImageElement | null>>();
let sharedChestPatchGeo: THREE.BufferGeometry | null = null;

function getSharedCurvedPatchGeometry(): THREE.BufferGeometry {
  if (sharedChestPatchGeo) return sharedChestPatchGeo;
  const geo = new THREE.PlaneGeometry(1, 1, 8, 4);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Gentle horizontal wrap curvature to hug chest/back cloth contour cleanly
    const curveZ = -Math.pow(x * 1.15, 2) * 0.14;
    pos.setZ(i, curveZ);
  }
  geo.computeVertexNormals();
  geo.userData.__guanglvSharedGeo = true;
  sharedChestPatchGeo = geo;
  return geo;
}

function loadLogoImage(url: string): Promise<HTMLImageElement | null> {
  const existing = loadedLogoImages.get(url);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  loadedLogoImages.set(url, p);
  return p;
}

function drawAdBadgeCanvas(
  canvas: HTMLCanvasElement,
  title: string,
  tagline: string,
  accentHex: string,
  logoImg: HTMLImageElement | null
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Crisp translucent silkscreen print backing pill so logo pops on both light & dark shirts
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.roundRect(24, 24, w - 48, h - 48, 56);
  ctx.fill();
  ctx.stroke();

  if (logoImg && logoImg.naturalWidth > 0 && logoImg.naturalHeight > 0) {
    const maxW = w - 120;
    const maxH = h - 185;
    const scale = Math.min(maxW / logoImg.naturalWidth, maxH / logoImg.naturalHeight);
    const dw = logoImg.naturalWidth * scale;
    const dh = logoImg.naturalHeight * scale;
    ctx.drawImage(logoImg, (w - dw) * 0.5, 62 + (maxH - dh) * 0.5, dw, dh);
  } else {
    ctx.fillStyle = accentHex;
    ctx.font = '900 58px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title.slice(0, 6), w * 0.5, h * 0.42);
  }

  // Brand / scenic spot tagline banner
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(68, h - 118, w - 136, 62, 28);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tagline.slice(0, 12), w * 0.5, h - 86);
  ctx.restore();
}

function getOrBuildAdDecalTexture(adDecalId: AdDecalId): THREE.CanvasTexture | null {
  if (adDecalId === 'none') return null;
  const cached = adDecalTextureCache.get(adDecalId);
  if (cached) return cached;

  const def = getCosmeticById(`ad-decal:${adDecalId}`);
  if (!def) return null;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const accent = def.primaryColor ?? '#0d9488';
  const tagline = def.adTagline ?? def.name;
  drawAdBadgeCanvas(canvas, def.name, tagline, accent, null);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false; // Match glTF 2.0 top-left UV convention on baked mat_ad_logo_slot primitives
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  tex.userData.__guanglvSharedTex = true;
  adDecalTextureCache.set(adDecalId, tex);

  if (def.logoUrl) {
    void loadLogoImage(def.logoUrl).then((img) => {
      if (!img) return;
      drawAdBadgeCanvas(canvas, def.name, tagline, accent, img);
      tex.needsUpdate = true;
    });
  }
  return tex;
}

// ---------------------------------------------------------------------------
// Role-Based Clothing Tint (Guarantees Skin, Eyes & Hair Are NEVER Tinted!)
// ---------------------------------------------------------------------------

function inferMaterialRole(mat: THREE.Material, meshName: string): string {
  const udRole = mat.userData?.guanglvRole as string | undefined;
  if (udRole) return udRole;
  const mLow = (mat.name || '').toLowerCase();
  if (SKIN_NAMES.has(mLow)) return 'skin';
  if (EYE_NAMES.has(mLow)) return 'eye';
  if (HAIR_NAMES.has(mLow)) return 'hair';
  const objLow = meshName.toLowerCase();
  if (objLow.includes('head')) return 'neutral';
  if (objLow.includes('body')) return 'primary';
  if (objLow.includes('leg') || objLow.includes('pant')) return 'bottom';
  if (objLow.includes('feet') || objLow.includes('shoe')) return 'shoes';
  return 'neutral';
}

function tintMaterialByRole(
  srcMat: THREE.Material,
  role: string,
  primaryColor: THREE.Color,
  accentColor: THREE.Color
): THREE.Material {
  if (
    role === 'skin' ||
    role === 'eye' ||
    role === 'hair' ||
    role === 'neutral' ||
    role === 'ad-logo-slot'
  ) {
    return srcMat;
  }
  if (!(srcMat instanceof THREE.MeshStandardMaterial || srcMat instanceof THREE.MeshToonMaterial)) {
    return srcMat;
  }

  let mat = srcMat;
  if (!mat.userData.__guanglvAvatarMatCloned) {
    mat = cloneMaterialSafely(srcMat);
    mat.userData.__guanglvAvatarMatCloned = true;
    mat.userData.__guanglvOrigColor = srcMat.color.clone();
    mat.userData.guanglvRole = role;
    if (mat.map) {
      mat.map.userData.__guanglvSharedTex = true;
    }
  }

  const origColor = (mat.userData.__guanglvOrigColor as THREE.Color | undefined) ?? mat.color.clone();
  if (role === 'primary') {
    // Clean, vibrant outfit recolor while keeping stylized shading richness
    const base = new THREE.Color(0xffffff).lerp(origColor, 0.14);
    mat.color.copy(base).lerp(primaryColor, 0.86);
  } else if (role === 'accent') {
    mat.color.copy(origColor).lerp(accentColor, 0.72);
  } else if (role === 'bottom') {
    // Subtle dark-harmony bottom coordination (keeps crisp separation from top!)
    const deepTint = primaryColor.clone().multiplyScalar(0.32);
    mat.color.copy(origColor).lerp(deepTint, 0.22);
  } else if (role === 'shoes') {
    mat.color.copy(origColor).lerp(accentColor, 0.16);
  }
  return mat;
}

/**
 * Applies role-aware outfit tint onto NPC characters without ever tinting skin, eyes, or hair.
 */
export function applyNpcSubtleTint(root: THREE.Object3D, hex: number): void {
  const tint = new THREE.Color(hex);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    if (obj.name === ACCESSORY_GROUP_NAME || obj.name === AD_DECAL_GROUP_NAME) return;
    const applyOne = (m: THREE.Material): THREE.Material => {
      const role = inferMaterialRole(m, obj.name);
      if (role !== 'primary' && role !== 'bottom') return m;
      if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshToonMaterial)) return m;
      const cloned = cloneMaterialSafely(m);
      if (role === 'primary') {
        cloned.color.lerp(tint, 0.42);
      } else {
        cloned.color.lerp(tint, 0.14);
      }
      if (cloned.map) cloned.map.userData.__guanglvSharedTex = true;
      return cloned;
    };
    obj.material = Array.isArray(obj.material) ? obj.material.map(applyOne) : applyOne(obj.material);
  });
}

// ---------------------------------------------------------------------------
// Modular Part Resolution & Shared-Skeleton Hot-Swapping
// ---------------------------------------------------------------------------

function inferInitialSlot(meshName: string): ModularSlot | null {
  const low = meshName.toLowerCase();
  if (low.includes('head')) return 'head';
  if (low.includes('body')) return 'top';
  if (low.includes('leg') || low.includes('pant')) return 'bottom';
  if (low.includes('feet') || low.includes('shoe')) return 'shoes';
  return null;
}

function tagBaseSlots(characterRoot: THREE.Object3D): void {
  if (characterRoot.userData.__baseSlotsTagged) return;
  const mounted: Record<ModularSlot, string> = {
    head: 'casual',
    top: 'casual',
    bottom: 'casual',
    shoes: 'casual',
  };
  characterRoot.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh) {
      const slot =
        inferInitialSlot(obj.name) ??
        (obj.parent ? inferInitialSlot(obj.parent.name) : null);
      if (slot && !obj.userData.__guanglvSlot) {
        obj.userData.__guanglvSlot = slot;
        obj.userData.__guanglvPartId = 'casual';
      }
      if (
        slot &&
        obj.parent &&
        !(obj.parent instanceof THREE.Scene) &&
        inferInitialSlot(obj.parent.name) === slot
      ) {
        obj.parent.userData.__guanglvSlotGroup = slot;
      }
    }
  });
  characterRoot.userData.__mountedParts = mounted;
  characterRoot.userData.__baseSlotsTagged = true;
}

function resolvePartUrl(
  gender: AvatarGender,
  slot: ModularSlot,
  styleId: string
): string | null {
  const bank = CC0_ASSETS.characterParts[gender];
  if (slot === 'head') {
    return bank.hair[styleId as HairStyleId] ?? bank.hair.casual;
  }
  if (slot === 'top') {
    return bank.tops[styleId as TopStyleId] ?? bank.tops.casual;
  }
  if (slot === 'bottom') {
    return bank.bottoms[styleId as BottomStyleId] ?? bank.bottoms.casual;
  }
  if (slot === 'shoes') {
    return bank.shoes[styleId as ShoesStyleId] ?? bank.shoes.casual;
  }
  return null;
}

function disposeOldSkinnedPart(
  oldMesh: THREE.SkinnedMesh,
  characterRoot: THREE.Object3D
): void {
  const oldSkeleton = oldMesh.skeleton;
  oldMesh.parent?.remove(oldMesh);

  // Only dispose skeleton if no surviving SkinnedMesh on characterRoot references it
  if (oldSkeleton) {
    let stillShared = false;
    characterRoot.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj !== oldMesh && obj.skeleton === oldSkeleton) {
        stillShared = true;
      }
    });
    if (!stillShared) {
      oldSkeleton.dispose();
    }
  }

  // Geometry is shared with AssetKit cache (__guanglvSharedGeo); never dispose shared geo
  if (oldMesh.geometry && !oldMesh.geometry.userData?.__guanglvSharedGeo) {
    oldMesh.geometry.dispose();
  }
  const mats = Array.isArray(oldMesh.material) ? oldMesh.material : [oldMesh.material];
  for (const m of mats) {
    if (!m) continue;
    if ((m as unknown as Record<string, boolean>).__guanglvSharedMat) continue;
    const std = m as THREE.MeshStandardMaterial;
    if (std.map && !std.map.userData?.__guanglvSharedTex) {
      std.map.dispose();
    }
    m.dispose();
  }
}

async function syncModularSlotsAsync(
  characterRoot: THREE.Object3D,
  avatar: AvatarConfig,
  assetKit: AssetKit,
  expectedGen: number
): Promise<boolean> {
  tagBaseSlots(characterRoot);
  const mounted = characterRoot.userData.__mountedParts as Record<ModularSlot, string>;
  const desired: Record<ModularSlot, string> = {
    head: avatar.hairId ?? 'casual',
    top: avatar.topId ?? 'casual',
    bottom: avatar.bottomId ?? 'casual',
    shoes: avatar.shoesId ?? 'casual',
  };

  const toSwap = (['head', 'top', 'bottom', 'shoes'] as const).filter(
    (slot) => mounted[slot] !== desired[slot]
  );
  if (toSwap.length === 0) return false;

  // Collect master skeleton bones & the RootNode sibling host of CharacterArmature
  const masterBones = new Map<string, THREE.Bone>();
  let armatureHost: THREE.Object3D | null = null;
  let fallbackMeshHost: THREE.Object3D | null = null;
  let castShadow = true;
  let receiveShadow = true;

  characterRoot.traverse((obj) => {
    if (obj.name === ACCESSORY_GROUP_NAME || obj.name === AD_DECAL_GROUP_NAME) return;
    if (obj.name.toLowerCase().includes('armature') && obj.parent && !armatureHost) {
      armatureHost = obj.parent;
    }
    if (obj instanceof THREE.Bone && !masterBones.has(obj.name)) {
      masterBones.set(obj.name, obj);
    }
    if (obj instanceof THREE.SkinnedMesh && !fallbackMeshHost) {
      fallbackMeshHost = obj.parent?.userData?.__guanglvSlotGroup ? obj.parent.parent : obj.parent;
      castShadow = obj.castShadow;
      receiveShadow = obj.receiveShadow;
    }
  });

  const meshHost = armatureHost ?? fallbackMeshHost;
  if (masterBones.size === 0 || !meshHost) return false;

  const loadedGltfs = await Promise.all(
    toSwap.map(async (slot) => {
      const url = resolvePartUrl(avatar.gender, slot, desired[slot]);
      if (!url) return { slot, partId: desired[slot], gltf: null };
      const gltf = await assetKit.loadRaw(url);
      return { slot, partId: desired[slot], gltf };
    })
  );

  // Abort cleanly if a newer appearance change superseded this async batch
  if (characterRoot.userData.__appearanceGen !== expectedGen) return false;

  const clonePartMat = (m: THREE.Material): THREE.Material => {
    if (m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshToonMaterial) {
      const c = cloneMaterialSafely(m);
      c.userData = { ...m.userData };
      if (c.map) c.map.userData.__guanglvSharedTex = true;
      return c;
    }
    return m.clone();
  };

  let swappedAny = false;
  for (const { slot, partId, gltf } of loadedGltfs) {
    if (!gltf) continue;
    const clonedScene = SkeletonUtils.clone(gltf.scene);

    // Three.js GLTFLoader turns a multi-primitive mesh (e.g. Skin+Eye+Hair or Skin+Shorts+String)
    // into a parent Group containing MULTIPLE sibling SkinnedMesh primitives!
    // Collect ALL SkinnedMeshes and preserve their transform container!
    const partSkinnedMeshes: THREE.SkinnedMesh[] = [];
    clonedScene.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh) {
        partSkinnedMeshes.push(obj);
      }
    });
    if (partSkinnedMeshes.length === 0) continue;

    // Identify the top-level part node under RootNode (either the multi-primitive Group or the single SkinnedMesh)
    const firstMesh = partSkinnedMeshes[0];
    let partContainer: THREE.Object3D = firstMesh;
    if (
      firstMesh.parent &&
      firstMesh.parent !== clonedScene &&
      firstMesh.parent.name !== 'RootNode' &&
      !firstMesh.parent.children.some((c) => c.name.toLowerCase().includes('armature'))
    ) {
      partContainer = firstMesh.parent;
    }

    // Rebind EVERY SkinnedMesh primitive in this part onto the character's master animated bones!
    const oldSkeletonsToDispose = new Set<THREE.Skeleton>();
    for (const pm of partSkinnedMeshes) {
      const oldSkel = pm.skeleton;
      oldSkeletonsToDispose.add(oldSkel);
      const reboundBones = oldSkel.bones.map((b) => masterBones.get(b.name) ?? b);
      const boneInverses = oldSkel.boneInverses.map((m) => m.clone());
      const boundSkeleton = new THREE.Skeleton(reboundBones, boneInverses);

      pm.material = Array.isArray(pm.material)
        ? pm.material.map(clonePartMat)
        : clonePartMat(pm.material);
      pm.castShadow = castShadow;
      pm.receiveShadow = receiveShadow;
      pm.bind(boundSkeleton, pm.bindMatrix.clone());
      pm.userData.__guanglvSlot = slot;
      pm.userData.__guanglvPartId = partId;
    }

    // Detach the complete multi-primitive container from clonedScene & dispose discarded temp skeletons
    partContainer.parent?.remove(partContainer);
    partContainer.userData.__guanglvSlotGroup = slot;
    for (const sk of oldSkeletonsToDispose) {
      sk.dispose();
    }

    // Remove ALL existing SkinnedMeshes & slot Groups belonging to this slot cleanly
    const oldMeshes: THREE.SkinnedMesh[] = [];
    const oldGroups: THREE.Object3D[] = [];
    characterRoot.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj.userData.__guanglvSlot === slot) {
        oldMeshes.push(obj);
      } else if (obj.userData?.__guanglvSlotGroup === slot) {
        oldGroups.push(obj);
      }
    });
    for (const oldMesh of oldMeshes) {
      disposeOldSkinnedPart(oldMesh, characterRoot);
    }
    for (const oldGrp of oldGroups) {
      oldGrp.parent?.remove(oldGrp);
    }

    (meshHost as THREE.Object3D).add(partContainer);
    mounted[slot] = partId;
    swappedAny = true;
  }

  return swappedAny;
}

// ---------------------------------------------------------------------------
// Brand Ad Decal Attachment (Supports Native mat_ad_logo_slot + Curved Chest/Back Patches)
// ---------------------------------------------------------------------------

function applyBrandAdDecal(
  characterRoot: THREE.Object3D,
  avatar: AvatarConfig,
  unifier: StyleUnifier
): void {
  removeTaggedGroups(characterRoot, [AD_DECAL_GROUP_NAME]);

  const adDecalId = avatar.adDecalId ?? 'none';
  const tex = getOrBuildAdDecalTexture(adDecalId);

  // 1. Bind directly onto baked skin-weighted `mat_ad_logo_slot_front` / `mat_ad_logo_slot_back` primitives!
  //    Because these sub-meshes inherit exact cloth bone weights, they deform in 100% lockstep with
  //    breathing, walking, sitting, and jumping — ZERO breathing clipping!
  let foundNativeSlot = false;
  characterRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    let isAdSlotMesh = false;
    let isBackSlot = false;

    const updatedMats = mats.map((m) => {
      const mName = (m.name || '').toLowerCase();
      const role = m.userData?.guanglvRole as string | undefined;
      if (!mName.includes('mat_ad_logo_slot') && role !== 'ad-logo-slot') {
        return m;
      }
      isAdSlotMesh = true;
      foundNativeSlot = true;
      if (mName.includes('back') || m.userData?.guanglvAdSide === 'back') {
        isBackSlot = true;
      }
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;
      let mat = m;
      if (!mat.userData.__guanglvAdMatCloned) {
        mat = cloneMaterialSafely(m);
        mat.userData = { ...m.userData, __guanglvAdMatCloned: true, guanglvRole: 'ad-logo-slot' };
      }
      mat.color.setHex(0xffffff);
      mat.map = tex;
      mat.transparent = true;
      mat.alphaTest = 0.08;
      mat.depthWrite = false;
      mat.roughness = 0.74;
      mat.metalness = 0.0;
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -2;
      mat.polygonOffsetUnits = -2;
      mat.needsUpdate = true;
      return mat;
    });

    if (isAdSlotMesh) {
      obj.material = Array.isArray(obj.material) ? updatedMats : updatedMats[0];
      obj.castShadow = false;
      obj.receiveShadow = true;
      obj.visible = Boolean(tex) && (!isBackSlot || avatar.backAccessory === 'none');
    }
  });

  if (foundNativeSlot) {
    unifier.registerDynamicSubtree(characterRoot);
    return;
  }

  if (!tex) return;

  // 2. Fallback only for legacy rigs lacking baked `mat_ad_logo_slot` primitives
  const chestBone = findAvatarBone(characterRoot, 'chest');
  if (!chestBone) return;

  const mount = createMetricBoneMount(characterRoot, chestBone, AD_DECAL_GROUP_NAME);
  const patchGeo = getSharedCurvedPatchGeometry();
  const patchMat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.08,
    roughness: 0.72,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const isFemale = avatar.gender === 'female';
  const frontPatch = new THREE.Mesh(patchGeo, patchMat);
  frontPatch.name = 'ad-decal-front';
  frontPatch.scale.set(isFemale ? 0.142 : 0.155, isFemale ? 0.142 : 0.155, 1);
  frontPatch.position.set(0, isFemale ? -0.028 : -0.025, isFemale ? 0.148 : 0.144);
  frontPatch.rotation.x = isFemale ? 0.04 : -0.05;
  frontPatch.castShadow = false;
  frontPatch.receiveShadow = true;
  mount.add(frontPatch);

  if (avatar.backAccessory === 'none') {
    const backPatch = new THREE.Mesh(patchGeo, patchMat);
    backPatch.name = 'ad-decal-back';
    backPatch.scale.set(0.185, 0.185, 1);
    backPatch.position.set(0, -0.015, isFemale ? -0.118 : -0.13);
    backPatch.rotation.y = Math.PI;
    backPatch.rotation.x = 0.06;
    backPatch.castShadow = false;
    backPatch.receiveShadow = true;
    mount.add(backPatch);
  }

  chestBone.add(mount);
  unifier.registerDynamicSubtree(mount);
}

// ---------------------------------------------------------------------------
// Head & Back Accessory Mounting (Prefers CC0 GLB Accessories, Falls Back to Sculpted Builders)
// ---------------------------------------------------------------------------

function buildHeadAccessorySync(
  id: HeadAccessoryId,
  primaryHex: string,
  accentHex: string,
  unifier: StyleUnifier
): THREE.Group | null {
  const builder = HEAD_ACCESSORY_BUILDERS[id];
  if (!builder) return null;
  return builder(primaryHex, accentHex, unifier);
}

function buildBackAccessorySync(
  id: BackAccessoryId,
  primaryHex: string,
  accentHex: string,
  unifier: StyleUnifier
): THREE.Group | null {
  const builder = BACK_ACCESSORY_BUILDERS[id];
  if (!builder) return null;
  return builder(primaryHex, accentHex, unifier);
}

async function mountAccessoriesAsync(
  characterRoot: THREE.Object3D,
  avatar: AvatarConfig,
  unifier: StyleUnifier,
  assetKit?: AssetKit,
  expectedGen?: number
): Promise<void> {
  removeTaggedGroups(characterRoot, [ACCESSORY_GROUP_NAME, '__guanglv-m5-extra-accessory']);

  const headBone = findAvatarBone(characterRoot, 'head');
  const chestBone = findAvatarBone(characterRoot, 'chest');

  // Head Accessory (Unified Auto-Fitting Head Socket: automatically adapts to any hairstyle/gender/GLB!)
  if (headBone && avatar.headAccessory !== 'none') {
    const socketSpec: HeadAccessorySocketSpec = HEAD_ACCESSORY_SOCKETS[avatar.headAccessory] ?? {
      mode: 'hat-crown',
    };
    const headMetrics = measureHeadFitMetrics(characterRoot, headBone);
    let rawHeadProp: THREE.Object3D | null = null;

    if (socketSpec.glbUrl && assetKit) {
      const inst = await assetKit.instantiate(socketSpec.glbUrl, unifier, {
        scale: 1,
        groundToZero: false,
        centerXZ: false,
        unifyToon: false,
        castShadow: socketSpec.mode !== 'face-eyes',
        receiveShadow: true,
      });
      if (expectedGen !== undefined && characterRoot.userData.__appearanceGen !== expectedGen) {
        if (inst) disposeTempObject(inst.root);
        return;
      }
      if (inst) {
        rawHeadProp = inst.root;
      }
    }
    if (!rawHeadProp) {
      rawHeadProp = buildHeadAccessorySync(
        avatar.headAccessory,
        avatar.primaryColor,
        avatar.accentColor,
        unifier
      );
    }
    if (rawHeadProp) {
      const fittedProp = fitHeadAccessoryToSocket(rawHeadProp, socketSpec, headMetrics);
      const mount = createMetricBoneMount(characterRoot, headBone, ACCESSORY_GROUP_NAME);
      mount.add(fittedProp);
      headBone.add(mount);
      unifier.registerDynamicSubtree(mount);
    }
  }

  // Back Accessory
  if (chestBone && avatar.backAccessory !== 'none') {
    let backProp: THREE.Object3D | null = null;
    if (avatar.backAccessory === 'pack-travel' && assetKit) {
      const inst = await assetKit.instantiate(CC0_ASSETS.characterAccessories.packTravel, unifier, {
        targetHeightMeters: 0.42,
        groundToZero: false,
        centerXZ: true,
        yawOffset: Math.PI,
        unifyToon: false,
        castShadow: true,
        receiveShadow: true,
      });
      if (expectedGen !== undefined && characterRoot.userData.__appearanceGen !== expectedGen) {
        if (inst) disposeTempObject(inst.root);
        return;
      }
      if (inst) {
        const primary = new THREE.Color(avatar.primaryColor);
        const accent = new THREE.Color(avatar.accentColor);
        inst.root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.material) return;
          const tint = (m: THREE.Material) =>
            tintMaterialByRole(m, inferMaterialRole(m, 'backpack'), primary, accent);
          obj.material = Array.isArray(obj.material) ? obj.material.map(tint) : tint(obj.material);
        });
        inst.root.position.set(0, -0.045, avatar.gender === 'female' ? -0.2 : -0.215);
        backProp = inst.root;
      }
    }
    if (!backProp) {
      backProp = buildBackAccessorySync(
        avatar.backAccessory,
        avatar.primaryColor,
        avatar.accentColor,
        unifier
      );
    }
    if (backProp) {
      const mount = createMetricBoneMount(characterRoot, chestBone, ACCESSORY_GROUP_NAME);
      mount.add(backProp);
      chestBone.add(mount);
      unifier.registerDynamicSubtree(mount);
    }
  }
}

function applyRoleTintToCharacter(characterRoot: THREE.Object3D, avatar: AvatarConfig): void {
  const primary = new THREE.Color(avatar.primaryColor);
  const accent = new THREE.Color(avatar.accentColor);

  characterRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    if (obj.name === ACCESSORY_GROUP_NAME || obj.name === AD_DECAL_GROUP_NAME) return;
    // Skip children inside accessory or decal mount groups
    let cur: THREE.Object3D | null = obj.parent;
    while (cur && cur !== characterRoot) {
      if (cur.name === ACCESSORY_GROUP_NAME || cur.name === AD_DECAL_GROUP_NAME) return;
      cur = cur.parent;
    }

    const processMat = (m: THREE.Material): THREE.Material => {
      const role = inferMaterialRole(m, obj.name);
      return tintMaterialByRole(m, role, primary, accent);
    };

    obj.material = Array.isArray(obj.material)
      ? obj.material.map(processMat)
      : processMat(obj.material);
  });
}

/**
 * Synchronous appearance application (immediate outfit role-tinting, procedural accessories & ad decals).
 */
export function applyAvatarAppearance(
  characterRoot: THREE.Object3D,
  rawAvatar: AvatarConfig,
  unifier: StyleUnifier
): void {
  const avatar = normalizeAvatarConfig(rawAvatar);
  tagBaseSlots(characterRoot);
  applyRoleTintToCharacter(characterRoot, avatar);
  removeTaggedGroups(characterRoot, [ACCESSORY_GROUP_NAME, '__guanglv-m5-extra-accessory']);

  const headBone = findAvatarBone(characterRoot, 'head');
  if (headBone && avatar.headAccessory !== 'none') {
    const socketSpec: HeadAccessorySocketSpec = HEAD_ACCESSORY_SOCKETS[avatar.headAccessory] ?? {
      mode: 'hat-crown',
    };
    const headMetrics = measureHeadFitMetrics(characterRoot, headBone);
    const prop = buildHeadAccessorySync(
      avatar.headAccessory,
      avatar.primaryColor,
      avatar.accentColor,
      unifier
    );
    if (prop) {
      const fitted = fitHeadAccessoryToSocket(prop, socketSpec, headMetrics);
      const mount = createMetricBoneMount(characterRoot, headBone, ACCESSORY_GROUP_NAME);
      mount.add(fitted);
      headBone.add(mount);
    }
  }

  const chestBone = findAvatarBone(characterRoot, 'chest');
  if (chestBone && avatar.backAccessory !== 'none') {
    const prop = buildBackAccessorySync(
      avatar.backAccessory,
      avatar.primaryColor,
      avatar.accentColor,
      unifier
    );
    if (prop) {
      const mount = createMetricBoneMount(characterRoot, chestBone, ACCESSORY_GROUP_NAME);
      mount.add(prop);
      chestBone.add(mount);
    }
  }

  applyBrandAdDecal(characterRoot, avatar, unifier);
  unifier.registerDynamicSubtree(characterRoot);
}

/**
 * Full v0.7 asynchronous modular appearance assembler:
 * 1. Hot-swaps Hair / Top / Bottom / Shoes SkinnedMeshes onto the shared master skeleton
 * 2. Applies skin-safe role-based outfit tinting
 * 3. Mounts CC0 3D GLB accessories (with metric bone scaling & procedural fallback)
 * 4. Applies chest/back Brand & Scenic Spot Ad Decals
 */
export async function applyAvatarAppearanceAsync(
  characterRoot: THREE.Object3D,
  rawAvatar: AvatarConfig,
  unifier: StyleUnifier,
  assetKit?: AssetKit
): Promise<void> {
  const avatar = normalizeAvatarConfig(rawAvatar);
  const nextGen = ((characterRoot.userData.__appearanceGen as number | undefined) ?? 0) + 1;
  characterRoot.userData.__appearanceGen = nextGen;

  if (assetKit) {
    await syncModularSlotsAsync(characterRoot, avatar, assetKit, nextGen);
    if (characterRoot.userData.__appearanceGen !== nextGen) return;
  }

  applyRoleTintToCharacter(characterRoot, avatar);
  await mountAccessoriesAsync(characterRoot, avatar, unifier, assetKit, nextGen);
  if (characterRoot.userData.__appearanceGen !== nextGen) return;

  applyBrandAdDecal(characterRoot, avatar, unifier);
  unifier.registerDynamicSubtree(characterRoot);
}

/**
 * Creates a crisp canvas-backed floating nameplate + optional emote speech bubble sprite.
 */
export function updateNameplateSprite(
  existing: THREE.Sprite | null,
  nickname: string,
  emoteText?: string | null,
  accentColor = '#0d9488'
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = emoteText ? 192 : 96;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (emoteText) {
      ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(42, 12, 428, 72, 34);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0f2926';
      ctx.font = '800 30px "Microsoft YaHei", "PingFang SC", sans-serif';
      ctx.fillText(emoteText.slice(0, 16), 256, 48);
    }

    const yBase = emoteText ? 104 : 14;
    ctx.fillStyle = 'rgba(15, 41, 38, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(96, yBase, 320, 66, 33);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.arc(130, yBase + 33, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 30px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(nickname.slice(0, 12), 266, yBase + 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  if (existing) {
    const mat = existing.material as THREE.SpriteMaterial;
    mat.map?.dispose();
    mat.map = tex;
    mat.needsUpdate = true;
    existing.scale.set(2.4, emoteText ? 0.92 : 0.46, 1);
    return existing;
  }

  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, emoteText ? 0.92 : 0.46, 1);
  sprite.renderOrder = 20;
  return sprite;
}
