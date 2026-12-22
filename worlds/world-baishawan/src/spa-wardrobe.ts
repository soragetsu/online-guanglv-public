import * as THREE from 'three';
import { CC0_ASSETS, createMetricBoneMount, findAvatarBone, type WorldRuntimeContext } from '@guanglv/engine-core';

// 只在本地角色骨架上叠加临时套装，不改个人档案或共享材质。
export async function prepareWardrobe(ctx: WorldRuntimeContext) {
  const root = ctx.player.root;
  async function loadParts(gender: 'male' | 'female') {
    const parts = CC0_ASSETS.characterParts[gender];
    const style = gender === 'male' ? 'resort' : 'casual';
    return Promise.all([parts.tops[style], parts.bottoms[style], parts.shoes[style]]
      .map(url => ctx.assetKit.loadRaw(url)));
  }
  const [male, female] = await Promise.all([loadParts('male'), loadParts('female')]);
  const outfits = { male, female };
  const hidden = new Set<THREE.Object3D>();
  const suit = new THREE.Group();
  suit.name = '白沙湾·水上运动装';
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.057, .057, .055, 12),
    new THREE.MeshBasicMaterial({ color: 0x18ebd7 }));
  const towel = new THREE.Mesh(new THREE.CylinderGeometry(.077, .077, .37, 12),
    new THREE.MeshLambertMaterial({ color: 0xfff3d9 }));
  towel.rotation.z = Math.PI / 2;
  towel.position.y = .08;

  function attach(item: THREE.Mesh, hand: 'leftHand' | 'rightHand') {
    const bone = findAvatarBone(root, hand);
    if (!bone) return;
    const mount = createMetricBoneMount(root, bone, '白沙湾·' + hand);
    bone.add(mount);
    mount.add(item);
  }
  function wear() {
    const sources = outfits[ctx.player.getAvatarConfig().gender];
    if (sources.some(source => !source)) return;
    const bones = new Map<string, THREE.Bone>();
    root.traverse(node => {
      if (node instanceof THREE.Bone) bones.set(node.name, node);
    });
    const host = root.getObjectByName('RootNode');
    if (!host || !bones.size) return;
    sources.forEach((source, index) => {
      source?.scene.traverse(node => {
        if (!(node instanceof THREE.SkinnedMesh) || node.material.name.includes('ad_logo')) return;
        const mesh = node.clone(false);
        const skeleton = node.skeleton;
        mesh.bind(new THREE.Skeleton(skeleton.bones.map(b => bones.get(b.name) ?? b),
          skeleton.boneInverses.map(matrix => matrix.clone())), node.bindMatrix);
        mesh.material = node.material.clone();
        if (mesh.material.name !== 'Skin') {
          mesh.material.color.set(mesh.material.name === 'White' && index === 1 ? 0xffebbd :
            index === 0 ? 0x14bdb6 : 0x07536a);
        }
        if (node.parent !== source?.scene && node.parent?.name !== 'RootNode' && node.parent) {
          mesh.applyMatrix4(node.parent.matrix);
        }
        suit.add(mesh);
      });
    });
    if (!suit.children.length) return;
    root.traverse(node => {
      if (!node.visible) return;
      if (['top', 'bottom', 'shoes'].includes(node.userData.__guanglvSlot)
        || node.name === '__guanglv-avatar-accessory' || node.name === '__guanglv-avatar-ad-decal') {
        hidden.add(node);
        node.visible = false;
      }
    });
    host.add(suit);
  }
  function restore() {
    hidden.forEach(node => { node.visible = true; });
    hidden.clear();
    suit.removeFromParent();
    suit.children.forEach(mesh => {
      if (mesh instanceof THREE.SkinnedMesh) {
        mesh.skeleton.dispose();
        mesh.material.dispose();
      }
    });
    suit.clear();
  }
  function update(pass: boolean, changed: boolean, swimming: boolean) {
    // 玩家在馆内切换角色时，旧模型和它的骨架会从场景脱离。
    if (pass && band.parent && !root.getObjectById(band.id)) {
      band.removeFromParent();
      towel.removeFromParent();
      restore();
    }
    if (pass && !band.parent) {
      attach(band, 'leftHand');
      attach(towel, 'rightHand');
    }
    band.visible = pass;
    towel.visible = changed && !swimming;
    if (changed && !suit.parent) wear();
    if (!changed && suit.parent) restore();
  }
  return { update, dispose() {
    restore();
    for (const item of [band, towel]) {
      item.parent?.removeFromParent();
      item.geometry.dispose();
      item.material.dispose();
    }
  } };
}
