import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import { lane, randomSeries } from './survey';
import type { Ground } from './terrain';
import type { Climate } from './climate';

export function finishGround(ctx: WorldRuntimeContext, ground: Ground, climate: Climate) {
  const random = randomSeries(81);
  const points: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  // 路缘端部收坡，为落客、取车和入口停车位留开口。
  for (const side of [-1, 1]) {
    for (let i = 0; i < 158; i++) {
      const start = i * 0.75;
      const gap = Math.min(Math.abs(start - 54) - 8, Math.abs(start - 9.8) - 4);
      // 外侧路缘在两处合流口断开，避免横穿新环线。
      if (side < 0 && (Math.abs(start - 55) < 10 || start < 33 || (start > 70 && start < 101))) continue;
      if (side > 0 && (Math.abs(start - 23) < 3 || Math.abs(start - 10) < 6)) continue;
      const color = new THREE.Color(0xc6bdab).multiplyScalar(0.84 + random() * 0.24);
      const first = points.length / 3;
      for (const t of [0, 0.742]) {
        const rise = side > 0 ? 1 : THREE.MathUtils.smoothstep(gap, 0, 2.6);
        for (const [offset, dz] of [
          [4.26, -0.07],
          [4.26, 0.094],
          [4.29, 0.12],
          [4.49, 0.12],
          [4.53, 0.09],
          [4.53, -0.12],
        ]) {
          const { x, z } = lane(start + t, offset * side);
          points.push(x, ground(x, z) + dz * rise, z);
          colors.push(color.r, color.g, color.b);
        }
      }
      for (let j = first; j < first + 5; j++) faces.push(j, j + 1, j + 6, j + 1, j + 7, j + 6);
    }
  }
  ctx.physics.addTerrain(new Float32Array(points), new Uint32Array(faces));
  // 沙面碎贝使用带中脊的扇形曲面，湿线以内逐渐稀疏。
  for (let i = 0; i < 7400; i++) {
    const x = random() * 139 - 87;
    const z = random() ** 1.6 * 8 - 0.4;
    const floor = ground(x, z);
    if (floor < 0.78 || floor > 1.8) continue;
    const radius = 0.009 + random() ** 3 * 0.038;
    const first = points.length / 3;
    const hue = new THREE.Color().setHSL(
      0.045 + 0.075 * random(),
      0.24 + random() * 0.21,
      0.49 + random() * 0.46,
    );
    const a = random() * 6.28;
    points.push(x, floor + 0.002, z);
    colors.push(hue.r * 0.62, hue.g * 0.62, hue.b * 0.62);
    for (let j = 0; j <= 6; j++) {
      const angle = a + j * 0.33;
      const px = x + radius * Math.cos(angle);
      const pz = z + radius * Math.sin(angle);
      points.push(px, ground(px, pz) + radius * (0.095 + 0.29 * Math.sin(j * 0.54)), pz);
      colors.push(hue.r, hue.g, hue.b);
      if (j) faces.push(first, first + j, first + j + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.mineral = climate.uniforms.mineral;
    shader.vertexShader =
      'varying vec3 grainPoint;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n grainPoint=position;');
    shader.fragmentShader =
      'varying vec3 grainPoint; uniform sampler2D mineral;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb*=.86+texture2D(mineral,grainPoint.xz*.3).r*.26;',
      );
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = '花岗岩路缘与退潮碎贝';
  mesh.receiveShadow = true;
  ctx.scene.add(mesh);
}
