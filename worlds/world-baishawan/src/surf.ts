import * as THREE from 'three';
import { seaLevel as SEA } from './survey';

// 原创平铺纹理，RG 存多尺度波面斜率，B 存扭曲后的细胞边缘。海床、海面和盐池共享。
export function createSurf() {
  const map = new THREE.TextureLoader().load(new URL('./surf.png', import.meta.url).href);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return { surfMap: { value: map }, tideTime: { value: 0 }, barTide: { value: 0 }, swell: { value: 1 }, sunlight: { value: 1 } };
}
export type Surf = ReturnType<typeof createSurf>;

// 最浅一段水随岸线整体进退。沿岸相位略微错开，避免波峰在平滩上切出孤立水片。
const swashWaves = [
  [.082, 1.17, .081, 1.32, .059],
  [.027, 1.83, -.132, .91, .17],
  [.014, .74, .263, .62, .28],
] as const;

export function swashAt(z: number, time: number) {
  let level = 0;
  for (const [amp, speed, frequency, bend, variation] of swashWaves) {
    level += amp * Math.sin(speed * time + frequency * z + bend * Math.sin(variation * z));
  }
  return level;
}

export const swash = swashWaves.map(([amp, speed, frequency, bend, variation]) =>
  `${amp} * sin(${speed} * time + ${frequency} * z + ${bend} * sin(${variation} * z))`).join(' + ');

export function tideOffset(x: number, z: number, tide: number) {
  return tide * (1 - THREE.MathUtils.smoothstep(Math.hypot(x - 210, z - 280), 70, 150));
}

export const optics = `
  uniform sampler2D surfMap;
  uniform float tideTime, sunlight, swell, barTide;
  float tideAt(vec2 p) {
    return barTide * (1.-smoothstep(70.,150.,distance(p,vec2(210.,280.))));
  }
  float swashAt(float z, float time) {
    return swell * (${swash});
  }
  float shelter(vec2 p) {
    return (1.-smoothstep(-370.,-30.,p.x))*smoothstep(545.,610.,p.y)*(1.-smoothstep(790.,860.,p.y));
  }
  float washPhase(vec2 p) {
    return p.y + .69*max(0.,p.x-150.) + .81*min(0.,p.x+30.);
  }
  float reefWeight(vec2 p) {
    float cape = smoothstep(175.,245.,p.x)*(1.-smoothstep(120.,210.,p.y));
    return max(cape,1.-smoothstep(60.,95.,distance(p,vec2(390.,132.))));
  }
  vec2 refraction(vec2 p) {
    return texture2D(surfMap,p*.19+vec2(.041,.023)*tideTime).rg-.5;
  }
  float caustics(vec2 p,vec2 slope) {
    vec2 uv=p*.21+slope*.032+vec2(.018,-.013)*tideTime;
    float a=texture2D(surfMap,uv).b;
    float b=texture2D(surfMap,uv.yx*1.39+vec2(.04,.01)*tideTime).b;
    return (.64*a+.36*b+a*b*.55)*sunlight;
  }
`;

// 用同一波场偏移浸水轮廓，避免额外一次全屏场景拷贝。
export function submerge(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>, surf: Surf) {
  mesh.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, surf);
    shader.vertexShader = optics + 'varying vec3 submerged;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      vec4 localPoint = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        localPoint = instanceMatrix * localPoint;
      #endif
      submerged = (modelMatrix * localPoint).xyz;
      float depth = max(0.,${SEA}+tideAt(submerged.xz)-submerged.y);
      if (depth > 0.) submerged.xz += refraction(submerged.xz)*min(.14,depth*.34);
      vec4 mvPosition = viewMatrix * vec4(submerged,1.);
      gl_Position = projectionMatrix * mvPosition;
    `);
    shader.fragmentShader = optics + 'varying vec3 submerged;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = submerged.xz;
      float depth = ${SEA}+tideAt(p)-submerged.y;
      if (depth > 0.) {
        diffuseColor.rgb *= .9 + caustics(p,refraction(p))*.8*exp(-depth*.65);
      }
    `);
  };
}
