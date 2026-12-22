import * as THREE from 'three';
import type { WorldRuntimeContext } from '@guanglv/engine-core';
import type { Ground } from './terrain';
import { randomSeries, reefAxis, reefPath, seaLevel } from './survey';
import { reflectedLayer } from './water';
import type { Climate } from './climate';

export function buildHeadland(ctx: WorldRuntimeContext, ground: Ground, climate: Climate) {
  const random = randomSeries(731);
  const vertices: number[] = [];
  const colors: number[] = [];
  const faces: number[] = [];
  const spray: number[] = [];
  function rock(x: number, z: number, size: number, intertidal = false) {
    if (reefPath(x, z) < 1.67 + size || Math.hypot(x - 55, z + 75) < 3.1 + size) return;
    const floor = ground(x, z);
    const y = Math.max(floor - 0.24 * size, seaLevel - 0.46 * size);
    if (floor < y - size * 1.15 || floor > 2.38) return;
    const tall =
      size *
      (0.56 + 0.61 * random()) *
      (0.45 + 0.55 * THREE.MathUtils.smoothstep(Math.hypot(x - 59, z + 49), 4, 12));
    const sides = size > 0.6 ? 11 : 7;
    const rings = [-1.6, -0.45, 0.08, 0.55, 0.9, 1];
    const widths = [0.49, 0.93, 1, 0.86, 0.53, 0.01];
    const angle = random() * 6.28;
    const tilt = random() * 0.47 - 0.24;
    const tone = 0.041 + random() * 0.075;
    for (let i = 0; i < rings.length; i++) {
      const offset = vertices.length / 3;
      for (let j = 0; j < sides; j++) {
        const a = angle + (Math.PI * 2 * j) / sides + 0.13 * random();
        const radius = widths[i] * size * (0.79 + 0.31 * random());
        const dx = radius * Math.cos(a);
        const dz = radius * Math.sin(a);
        const height =
          i === 0
            ? Math.min(floor, y - tall) - 0.14
            : y + tall * (rings[i] + 0.18 * (random() - 0.5)) + dz * tilt;
        vertices.push(x + dx + tilt * size * rings[i], height, z + dz * 0.87);
        const c = tone * (0.7 + 0.4 * random());
        const moss = intertidal && height < 1.02;
        colors.push(c * 0.77, c * (moss ? 1.48 : 0.92), c * (moss ? 0.77 : 1.12));
        const k = offset + j;
        const next = offset + ((j + 1) % sides);
        if (i) faces.push(k - sides, k, next, next, next - sides, k - sides);
      }
    }
    const top = vertices.length / 3 - sides;
    for (let j = 1; j < sides - 1; j++) faces.push(top, top + j + 1, top + j);
    if (!intertidal && y < 1.04 && size > 0.73) {
      for (let j = 0; j < 28; j++) spray.push(x + size * 0.56, random() * 4, z - 0.44 * size);
    }
  }
  for (let i = 0; i < 690; i++) {
    const y = 1 + random() * 80;
    const x = reefAxis(y) + random() * 22 - 11;
    rock(x, -y, 0.23 + random() ** 1.52 * 2.21);
  }
  // 峭岸外沿的浪蚀碎石打破主岩体的连续轮廓。
  for (let i = 0; i < 460; i++) {
    const y = 5 + random() * 72;
    const x = reefAxis(y) - 7.3 - random() * 5.2;
    rock(x, -y, 0.28 + random() * 0.98);
  }
  for (let i = 0; i < 270; i++) {
    const y = 40 + random() * 41;
    const x = reefAxis(y) - 9 + random() * 8;
    rock(x, -y, 0.22 + random() * 0.81);
  }
  for (let i = 0; i < 183; i++) {
    const angle = random() * 6.28;
    const r = 0.74 + random() * 0.36;
    rock(111 + 17 * Math.cos(angle) * r, -14 + 11 * Math.sin(angle) * r, 0.09 + random() ** 2 * 0.52, true);
  }
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(vertices);
  const indices = new Uint32Array(faces);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  ctx.physics.addTerrain(positions, indices);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.69, flatShading: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, climate.uniforms);
    shader.vertexShader =
      'varying vec3 rockPos;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n rockPos=position;');
    shader.fragmentShader =
      `
      varying vec3 rockPos;
      uniform float flood, rain;
      uniform sampler2D mineral;
    ` +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      vec2 strata=vec2(rockPos.x+.74*rockPos.z,rockPos.y-.21*rockPos.x+.13*rockPos.z);
      vec3 faults=texture2D(mineral,strata*.28).rgb-.5;
      faults+=.35*(texture2D(mineral,strata*.88).rgb-.5);
      float crack=smoothstep(.0,.023,abs(faults.b+.21*faults.g));
      float mica=sin(strata.y*42.+faults.b*4.+faults.g*6.);
      float wet=max(rain,1.-smoothstep(.84,1.43,rockPos.y-flood+.16*faults.g));
      diffuseColor.rgb*=(.6+.4*crack)*(.96+faults.r*.66+faults.g*.75+mica*.095)*(1.-wet*.61);
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(.73-.48*wet+.24*faults.r,.17,.94);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      #include <normal_fragment_maps>
      normal=normalize(normal+faults*.22);
    `,
        );
  };
  const rocks = new THREE.Mesh(geo, material);
  rocks.name = '黑礁·风化岩与藻带';
  rocks.castShadow = true;
  rocks.receiveShadow = true;
  rocks.layers.enable(reflectedLayer);
  ctx.scene.add(rocks);

  const mist = new THREE.BufferGeometry();
  mist.setAttribute('position', new THREE.Float32BufferAttribute(spray, 3));
  const drops = new THREE.Points(
    mist,
    new THREE.ShaderMaterial({
      uniforms: climate.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float seconds,flood;
      varying float intensity;
      void main(){
        float seed=position.y;
        float age=fract(seconds*.27+position.x*.095+position.z*.023+seed*.039);
        float life=clamp(age*3.,0.,1.);
        vec3 p=vec3(position.x,.8+flood,position.z);
        p.y+=4.*life*(1.-life)*(.6+seed*.43);
        p.xz+=life*vec2(sin(53.*seed)*1.72,cos(71.*seed)*1.35);
        intensity=(1.-life)*smoothstep(.0,.1,life);
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_PointSize=clamp((21.+seed*17.)/max(.1,-mv.z),1.,43.);
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader: `
      uniform float night;
      varying float intensity;
      void main(){
        float falloff=1.-smoothstep(.04,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(vec3(.91,.98,1.)*(1.-night*.86),intensity*falloff*.54);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  drops.renderOrder = 4;
  drops.name = '礁缘撞浪水雾';
  ctx.scene.add(drops);
}
