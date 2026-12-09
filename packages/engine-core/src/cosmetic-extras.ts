import * as THREE from 'three';
import type { AvatarConfig } from '@guanglv/shared-protocol';
import type { StyleUnifier } from './style-unifier';

const EXTRA_ACCESSORY_NAME = '__guanglv-m5-extra-accessory';

function removeOldExtras(root: THREE.Object3D): void {
  const stale: THREE.Object3D[] = [];
  root.traverse((obj) => {
    if (obj.name === EXTRA_ACCESSORY_NAME) stale.push(obj);
  });
  for (const obj of stale) {
    obj.parent?.remove(obj);
    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    });
  }
}

/**
 * Attaches M5 unlockable Guangxi cultural-tourism accessories (`hat-angler`, `basket-fish`,
 * `pendant-xiuqiu`) onto the player's GLB `head` / `torso` bones without modifying `avatar-appearance.ts`
 * (zero merge conflict with M1).
 */
export function applyExtraAvatarAccessories(
  characterRoot: THREE.Object3D,
  avatar: AvatarConfig,
  unifier: StyleUnifier
): void {
  removeOldExtras(characterRoot);

  let headBone: THREE.Object3D | null = null;
  let torsoBone: THREE.Object3D | null = null;

  characterRoot.traverse((obj) => {
    const n = obj.name.toLowerCase();
    if (n === 'head') headBone = obj;
    if (n === 'torso') torsoBone = obj;
  });

  if (headBone && avatar.headAccessory === 'hat-angler') {
    const g = new THREE.Group();
    g.name = EXTRA_ACCESSORY_NAME;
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
    (headBone as THREE.Object3D).add(g);
  }

  if (torsoBone && avatar.backAccessory === 'basket-fish') {
    const g = new THREE.Group();
    g.name = EXTRA_ACCESSORY_NAME;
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
    (torsoBone as THREE.Object3D).add(g);
  } else if (torsoBone && avatar.backAccessory === 'pendant-xiuqiu') {
    const g = new THREE.Group();
    g.name = EXTRA_ACCESSORY_NAME;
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
    (torsoBone as THREE.Object3D).add(g);
  }
}
