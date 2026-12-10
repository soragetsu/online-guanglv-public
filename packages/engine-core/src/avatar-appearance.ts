import * as THREE from 'three';
import type { AvatarConfig, BackAccessoryId, HeadAccessoryId } from '@guanglv/shared-protocol';
import type { StyleUnifier } from './style-unifier';
import { cloneMaterialSafely } from './visual/shader-hooks';

const ACCESSORY_GROUP_NAME = '__guanglv-avatar-accessory';

export type AccessoryBuilderFn = (
  primaryHex: string,
  accentHex: string,
  unifier: StyleUnifier
) => THREE.Group;

function removeOldAccessories(root: THREE.Object3D): void {
  const toRemove: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj.name === ACCESSORY_GROUP_NAME || obj.name === '__guanglv-m5-extra-accessory') {
      toRemove.push(obj);
    }
  });
  for (const obj of toRemove) {
    obj.parent?.remove(obj);
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
  }
}

/**
 * Unified table-driven registry for head accessories (shared by both local player & remote multiplayer avatars).
 */
export const HEAD_ACCESSORY_BUILDERS: Partial<Record<HeadAccessoryId, AccessoryBuilderFn>> = {
  'hat-cap': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);

    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.14, 12), primaryMat);
    crown.position.set(0, 0.36, 0);
    crown.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.22), primaryMat);
    visor.position.set(0, 0.30, 0.17);
    visor.rotation.x = 0.08;
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.03), accentMat);
    badge.position.set(0, 0.35, 0.23);
    g.add(crown, visor, badge);
    return g;
  },
  'hat-bamboo': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);
    const strawMat = unifier.getToonMaterial(0xd6b97b);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.24, 14), strawMat);
    cone.position.set(0, 0.42, 0);
    cone.castShadow = true;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 6, 14), primaryMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 0.34, 0);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), accentMat);
    finial.position.set(0, 0.54, 0);
    g.add(cone, band, finial);
    return g;
  },
  'glasses-cool': (_primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const accentMat = unifier.getToonMaterial(accentHex);
    const darkMat = unifier.getToonMaterial(0x111827);
    for (const sx of [-0.085, 0.085]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.03), darkMat);
      lens.position.set(sx, 0.14, 0.21);
      g.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.025), accentMat);
    bridge.position.set(0, 0.15, 0.21);
    g.add(bridge);
    return g;
  },
  'hat-angler': (_primaryHex, _accentHex, unifier) => {
    const g = new THREE.Group();
    const strawMat = unifier.getToonMaterial(0xe5c37a);
    const ribbonMat = unifier.getToonMaterial(0x0d9488);
    const goldMat = unifier.getToonMaterial(0xfbbf24);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.04, 16), strawMat);
    brim.position.set(0, 0.34, 0);
    brim.castShadow = true;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.16, 14), strawMat);
    crown.position.set(0, 0.43, 0);
    crown.castShadow = true;
    const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.045, 14), ribbonMat);
    ribbon.position.set(0, 0.37, 0);
    const lurePin = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), goldMat);
    lurePin.position.set(0.24, 0.38, 0.08);
    g.add(brim, crown, ribbon, lurePin);
    return g;
  },
};

/**
 * Unified table-driven registry for back accessories (shared by both local player & remote multiplayer avatars).
 */
export const BACK_ACCESSORY_BUILDERS: Partial<Record<BackAccessoryId, AccessoryBuilderFn>> = {
  'pack-travel': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);
    const darkMat = unifier.getToonMaterial(0x1e293b);

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.16), primaryMat);
    body.position.set(0, 0.18, -0.17);
    body.castShadow = true;
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), accentMat);
    pocket.position.set(0, 0.11, -0.26);
    const topHandle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), darkMat);
    topHandle.position.set(0, 0.36, -0.16);
    g.add(body, pocket, topHandle);
    return g;
  },
  'scarf-zhuang': (primaryHex, accentHex, unifier) => {
    const g = new THREE.Group();
    const primaryMat = unifier.getToonMaterial(primaryHex);
    const accentMat = unifier.getToonMaterial(accentHex);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.04, 6, 14), primaryMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.31, 0);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.04), primaryMat);
    cape.position.set(0, 0.15, -0.15);
    cape.rotation.x = 0.16;
    cape.castShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.06, 0.046), accentMat);
    trim.position.set(0, -0.01, -0.18);
    trim.rotation.x = 0.16;
    g.add(collar, cape, trim);
    return g;
  },
  'basket-fish': (_primaryHex, _accentHex, unifier) => {
    const g = new THREE.Group();
    const bambooMat = unifier.getToonMaterial(0xc89d54);
    const rimMat = unifier.getToonMaterial(0x7c4a1d);
    const tealMat = unifier.getToonMaterial(0x0d9488);

    const creel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.36, 12), bambooMat);
    creel.position.set(0, 0.17, -0.19);
    creel.rotation.x = 0.14;
    creel.castShadow = true;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 6, 12), rimMat);
    rim.rotation.x = Math.PI / 2 + 0.14;
    rim.position.set(0, 0.34, -0.16);
    const fishTail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 4), tealMat);
    fishTail.position.set(0.04, 0.41, -0.17);
    fishTail.rotation.z = -0.35;
    g.add(creel, rim, fishTail);
    return g;
  },
  'pendant-xiuqiu': (_primaryHex, _accentHex, unifier) => {
    const g = new THREE.Group();
    const redMat = unifier.getToonMaterial(0xe11d48);
    const goldMat = unifier.getToonMaterial(0xfbbf24);
    const tealMat = unifier.getToonMaterial(0x0d9488);

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.18, 6), goldMat);
    cord.position.set(0, 0.28, -0.16);
    const orb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), redMat);
    orb.position.set(0, 0.14, -0.18);
    orb.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.135, 0.02, 6, 12), goldMat);
    ring.position.set(0, 0.14, -0.18);
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.16, 8), tealMat);
    tassel.position.set(0, -0.04, -0.18);
    g.add(cord, orb, ring, tassel);
    return g;
  },
};

function buildHeadAccessory(
  id: HeadAccessoryId,
  primaryHex: string,
  accentHex: string,
  unifier: StyleUnifier
): THREE.Group | null {
  const builder = HEAD_ACCESSORY_BUILDERS[id];
  if (!builder) return null;
  const g = builder(primaryHex, accentHex, unifier);
  g.name = ACCESSORY_GROUP_NAME;
  return g;
}

function buildBackAccessory(
  id: BackAccessoryId,
  primaryHex: string,
  accentHex: string,
  unifier: StyleUnifier
): THREE.Group | null {
  const builder = BACK_ACCESSORY_BUILDERS[id];
  if (!builder) return null;
  const g = builder(primaryHex, accentHex, unifier);
  g.name = ACCESSORY_GROUP_NAME;
  return g;
}

/**
 * Apply AvatarConfig outfit palette tint + bone-attached head/back accessories
 * onto a Kenney Mini-Character instance (`body-mesh`, `head-mesh`, `head`, `torso`).
 */
export function applyAvatarAppearance(
  characterRoot: THREE.Object3D,
  avatar: AvatarConfig,
  unifier: StyleUnifier
): void {
  removeOldAccessories(characterRoot);

  // Softly blend body-mesh material toward chosen Guanglv outfit palette (keeps head-mesh skin clean!)
  const tint = new THREE.Color(avatar.primaryColor);
  const softTint = new THREE.Color(0xffffff).lerp(tint, 0.72);

  let headBone: THREE.Object3D | null = null;
  let torsoBone: THREE.Object3D | null = null;

  characterRoot.traverse((obj) => {
    const n = obj.name.toLowerCase();
    if (n === 'head') headBone = obj;
    if (n === 'torso') torsoBone = obj;

    if (obj instanceof THREE.Mesh && n.includes('body')) {
      const srcMat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (srcMat instanceof THREE.MeshToonMaterial || srcMat instanceof THREE.MeshStandardMaterial) {
        const cloned = cloneMaterialSafely(srcMat);
        cloned.color.copy(softTint);
        // Preserve shared texture so disposeSubtree never frees cached GLB colormap
        if (cloned.map) {
          cloned.map.userData.__guanglvSharedTex = true;
        }
        obj.material = cloned;
      }
    }
  });

  if (headBone) {
    const headAcc = buildHeadAccessory(
      avatar.headAccessory,
      avatar.primaryColor,
      avatar.accentColor,
      unifier
    );
    if (headAcc) {
      (headBone as THREE.Object3D).add(headAcc);
    }
  }

  if (torsoBone) {
    const backAcc = buildBackAccessory(
      avatar.backAccessory,
      avatar.primaryColor,
      avatar.accentColor,
      unifier
    );
    if (backAcc) {
      (torsoBone as THREE.Object3D).add(backAcc);
    }
  }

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
      // Speech bubble on top half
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

    // Compact Qinglv frosted pill for nickname
    const yBase = emoteText ? 104 : 14;
    ctx.fillStyle = 'rgba(15, 41, 38, 0.78)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(96, yBase, 320, 66, 33);
    ctx.fill();
    ctx.stroke();

    // Small color dot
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
