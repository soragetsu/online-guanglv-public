import * as THREE from 'three';
import type { GeometryBatcher } from '@guanglv/engine-core';

// 按相机到街段的最短距离切换，保留街头和街尾的近景细节。
export class ArcadeDetails extends THREE.LOD {
  private eye = new THREE.Vector3();

  override update(camera: THREE.Camera): void {
    camera.getWorldPosition(this.eye);
    const z = THREE.MathUtils.clamp(this.eye.z, -116, 244);
    const zoom = camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera
      ? camera.zoom : 1;
    const distance = Math.hypot(this.eye.x - this.position.x, this.eye.y, this.eye.z - z) / zoom;
    const detail = this.levels[0].object;
    detail.visible = distance < (detail.visible ? 130 : 120);
    this.levels[1].object.visible = !detail.visible;
  }
}

// 每页最多 16 张店招，共享材质。留白隔开相邻图片，避免远处多级纹理串色。
export class SignAtlas {
  private readonly entries: { geo: THREE.BufferGeometry; texture: THREE.CanvasTexture }[] = [];

  add(geo: THREE.BufferGeometry, texture: THREE.CanvasTexture, x: number, y: number, z: number, yaw: number): void {
    geo.rotateY(yaw);
    geo.translate(x, y, z);
    this.entries.push({ geo, texture });
  }

  flush(batch: GeometryBatcher): void {
    while (this.entries.length) {
      const page = this.entries.splice(0, 16);
      const cols = Math.min(4, page.length);
      const rows = Math.ceil(page.length / cols);
      const canvas = document.createElement('canvas');
      canvas.width = cols * 784;
      canvas.height = rows * 272;
      const ctx = canvas.getContext('2d')!;
      const atlas = new THREE.CanvasTexture(canvas);
      atlas.colorSpace = THREE.SRGBColorSpace;
      atlas.anisotropy = 4;
      const material = new THREE.MeshBasicMaterial({ map: atlas });
      page.forEach(({ geo, texture }, i) => {
        const left = (i % cols) * 784 + 8;
        const top = Math.floor(i / cols) * 272 + 8;
        ctx.drawImage(texture.image, left, top, 768, 256);
        const uv = geo.getAttribute('uv');
        for (let j = 0; j < uv.count; j++) {
          uv.setXY(j, (left + uv.getX(j) * 768) / canvas.width,
            1 - (top + (1 - uv.getY(j)) * 256) / canvas.height);
        }
        batch.add(geo, material, {}, { cast: false, receive: false });
        geo.dispose();
        texture.dispose();
      });
    }
  }
}
