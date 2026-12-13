import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';

type Point = [number, number, number];

// 北环外侧保留两个入口之间的视线。两块坡地在边界处平滑接回草坪。
const slopes = [
  { left: -142, right: -42, north: -336, south: -250, height: 9 },
  { left: 42, right: 226, north: -346, south: -250, height: 14 },
];

export function insideFoothills(x: number, z: number): boolean {
  return slopes.some(s => x >= s.left && x <= s.right && z >= s.north && z <= s.south);
}

export function buildFoothills(ctx: WorldRuntimeContext, trees: Point[]): void {
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const grass = new THREE.Color(0x77a950);
  const grove = new THREE.Color(0x39764c);
  const trail = new THREE.Color(0xe6c891);
  const tint = new THREE.Color();
  for (const s of slopes) {
    const cols = (s.right - s.left) / 2;
    const rows = (s.south - s.north) / 2;
    const start = vertices.length / 3;
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const z = s.south - j * 2;
      const path = s.left + (s.right - s.left) * 0.4 + 9 * Math.sin(v * Math.PI * 2);
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const x = s.left + i * 2;
        const envelope = Math.sin(Math.PI * u) ** 2 * Math.sin(Math.PI * v) ** 2;
        const relief = 0.92 + 0.17 * Math.cos(u * 13 + v * 3) + 0.12 * Math.sin(v * 8 - u * 5);
        const y = envelope * relief * s.height;
        const offset = Math.abs(x - path);
        vertices.push(x, y + 0.015, z);
        tint.copy(grass).lerp(grove, 0.28 + 0.23 * Math.cos(x * 0.23 + z * 0.07))
          .lerp(trail, 1 - THREE.MathUtils.smoothstep(offset, 1.4, 3.2));
        colors.push(tint.r, tint.g, tint.b);
        if (j > 0 && i > 0) {
          const d = start + j * (cols + 1) + i;
          const a = d - cols - 2;
          indices.push(a, a + 1, d, a, d, d - 1);
        }
        // 选取真实顶点种树，避开脊线步道并留出山顶观景空间。
        if (offset > 6 && j > 2 && j < rows - 2 && i > 2 && i < cols - 2 &&
            (i * 31 + j * 17 + i * j) % 41 === 3 && y < s.height * 0.76) {
          trees.push([x, y, z]);
          ctx.physics.addStaticCylinder([x, y + 1.5, z], 1.6, 0.36);
        }
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const hill = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  hill.name = 'hub-foothills';
  hill.receiveShadow = true;
  ctx.scene.add(hill);
  ctx.physics.addTerrain(new Float32Array(vertices), new Uint32Array(indices));
}
