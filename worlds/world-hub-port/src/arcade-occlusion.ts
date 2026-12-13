import * as THREE from 'three';
import { qilouBlocks } from './qilou-district';

// 骑楼底层是连续实墙。只有包围盒的八个角都被同一段墙挡住，才跳过这次绘制。
// 保留街口、屋顶上方、反向观察及高空机位。动态物体每帧按当前矩阵判断。
export function installArcadeOcclusion(scene: THREE.Scene) {
  const hidden: THREE.Object3D[] = [];
  const eye = new THREE.Vector3();
  const box = new THREE.Box3();
  const before = scene.onBeforeRender;
  const after = scene.onAfterRender;
  const restore = () => {
    for (const object of hidden) object.visible = true;
    hidden.length = 0;
  };
  scene.onBeforeRender = function (...args) {
    restore();
    before.apply(this, args);
    const camera = args[2];
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    camera.getWorldPosition(eye);
    if (eye.y < .3 || eye.y > 7 || eye.x <= 138 || eye.x >= 174) return;
    const block = qilouBlocks.find(b => eye.z > b.zStart && eye.z < b.zEnd);
    if (!block) return;
    const check = (obj: THREE.Object3D) => {
      if (!(obj instanceof THREE.Mesh) || obj instanceof THREE.SkinnedMesh || obj instanceof THREE.InstancedMesh ||
          obj.children.length || !obj.frustumCulled || obj.morphTargetInfluences) return;
      const geo = obj.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      if (!geo.boundingBox || geo.boundingBox.isEmpty()) return;
      box.copy(geo.boundingBox).applyMatrix4(obj.matrixWorld);
      // 北段西列的橱窗退入楼内，按连续后墙剔除，保留货架与吊灯。
      const west = block.id === 'north' ? 135.2 : 137.8;
      const wall = box.max.x < west - .1 ? west : box.min.x > 174.3 ? 174.2 : 0;
      if (!wall) return;
      // 近端投影范围包含远端，因观察点也在墙的纵向范围内。
      const x = wall < eye.x ? box.max.x : box.min.x;
      const t = (wall - eye.x) / (x - eye.x);
      if (eye.y + (box.max.y - eye.y) * t > 10.9 ||
          eye.y + (box.min.y - eye.y) * t < .21 ||
          eye.z + (box.min.z - eye.z) * t < block.zStart + .05 ||
          eye.z + (box.max.z - eye.z) * t > block.zEnd - .05) return;
      hidden.push(obj);
      obj.visible = false;
    };
    scene.traverseVisible(check);
  };
  scene.onAfterRender = function (...args) {
    restore();
    after.apply(this, args);
  };
}
