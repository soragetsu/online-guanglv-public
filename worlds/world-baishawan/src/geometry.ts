import * as THREE from 'three';
import type { Vec3Tuple } from '@guanglv/shared-protocol';
import type { WorldRuntimeContext } from '@guanglv/engine-core';

// 同一片区的静态物件烘成一份顶点色网格，碰撞只为可抵达物体建立。
export class Shapes {
  private positions: number[] = [];
  private colors: number[] = [];

  triangle(a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, color: number) {
    const tint = new THREE.Color(color);
    this.positions.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) this.colors.push(tint.r, tint.g, tint.b);
  }

  quad(a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, d: Vec3Tuple, color: number) {
    this.triangle(a, b, c, color);
    this.triangle(a, c, d, color);
  }

  solid(geometry: THREE.BufferGeometry, center: Vec3Tuple, color: number, yaw = 0) {
    geometry.rotateY(yaw).translate(...center);
    const position = geometry.getAttribute('position');
    const tint = new THREE.Color(color);
    for (let i = 0; i < (geometry.index?.count ?? position.count); i++) {
      const k = geometry.index?.getX(i) ?? i;
      this.positions.push(position.getX(k), position.getY(k), position.getZ(k));
      this.colors.push(tint.r, tint.g, tint.b);
    }
    geometry.dispose();
  }

  box(center: Vec3Tuple, size: Vec3Tuple, color: number, yaw = 0) {
    this.solid(new THREE.BoxGeometry(...size), center, color, yaw);
  }

  column(center: Vec3Tuple, top: number, bottom: number, height: number, color: number, sides = 12) {
    this.solid(new THREE.CylinderGeometry(top, bottom, height, sides), center, color);
  }

  mound(center: Vec3Tuple, size: Vec3Tuple, color: number, yaw = 0) {
    this.solid(new THREE.DodecahedronGeometry().scale(...size), center, color, yaw);
  }

  mount(ctx: WorldRuntimeContext, name: string, terrain = false, luminous = false, castShadow = false) {
    const geometry = new THREE.BufferGeometry();
    const vertices = new Float32Array(this.positions);
    geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.computeVertexNormals();
    if (terrain) {
      ctx.physics.addTerrain(vertices, Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i));
    }
    const options = { vertexColors: true, side: THREE.DoubleSide };
    const material = luminous ? new THREE.MeshBasicMaterial(options) : new THREE.MeshLambertMaterial(options);
    const mesh = new THREE.Mesh(geometry, material);
    // 大批次按南北条带重排绘制索引，行驶时只提交视野覆盖的路段、树木和栈桥。
    if (vertices.length > 90000) {
      const bands: number[][] = Array.from({ length: 36 }, () => []);
      for (let i = 0; i < vertices.length; i += 9) {
        const band = Math.floor((vertices[i + 2] + 1800) / 100);
        bands[band].push(i / 3, i / 3 + 1, i / 3 + 2);
      }
      const rows = [-1800], starts = [0];
      const indices = new Uint32Array(vertices.length / 3);
      for (const band of bands) {
        const start = starts[starts.length - 1];
        indices.set(band, start);
        starts.push(start + band.length);
        rows.push(rows[rows.length - 1] + 100);
      }
      geometry.setIndex(new THREE.BufferAttribute(indices, 1));
      cropRows(mesh, rows, starts, 1, 24);
    }
    mesh.name = name;
    mesh.receiveShadow = !luminous;
    mesh.castShadow = castShadow;
    ctx.scene.add(mesh);
    return mesh;
  }
}

// 地形与水面按相机可见锥在 Z 轴的投影提交连续行。裁剪只影响绘制，不改变碰撞和高度采样。
export function cropRows(mesh: THREE.Mesh, rows: number[], starts: number[], direction: 1 | -1, margin = 0) {
  mesh.onBeforeRender = (_, scene, camera) => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const basis = camera.matrixWorld.elements;
    const projection = camera.projectionMatrix.elements;
    const depth = scene.fog instanceof THREE.Fog ? Math.min(camera.far, scene.fog.far) : camera.far;
    const spread = Math.abs(basis[2] / projection[0]) + Math.abs(basis[6] / projection[5]);
    const origin = direction * basis[14];
    const forward = -direction * basis[10];
    const first = gridCell(rows, origin - margin + Math.min(0, forward - spread) * depth);
    const last = gridCell(rows, origin + margin + Math.max(0, forward + spread) * depth);
    mesh.geometry.setDrawRange(starts[first], starts[last + 1] - starts[first]);
  };
}

export function gridCell(axis: number[], value: number) {
  let low = 0, high = axis.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (axis[mid] <= value) low = mid;
    else high = mid;
  }
  return low;
}
