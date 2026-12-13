import * as THREE from 'three';
import type { QualityProfileSpec, Vec3Tuple } from '@guanglv/shared-protocol';
import type { ResolvedAtmosphereState } from './environment-cycle';
import { attachMaterialShaderHook, GLOBAL_VISUAL_UNIFORMS } from './shader-hooks';

// 红通道记录地面厘米数（偏移一米），绿通道记录屋面分米数，零表示露天。
const rainLookup = `
  uniform sampler2D uRainMap;
  uniform vec4 uRainBounds;
  vec2 rainProfile(vec2 p) {
    vec2 st = (p - uRainBounds.xy) / uRainBounds.zw;
    if (any(lessThan(st, vec2(0.))) || any(greaterThanEqual(st, vec2(1.))))
      return vec2(.13, 0.);
    return texture2D(uRainMap, st).rg * vec2(2.55, 25.5) - vec2(1., 0.);
  }
`;

export interface RainMap {
  texture: THREE.DataTexture;
  bounds: THREE.Vector4;
}

// 复用铺装的原有绘制，在低洼处叠加随视角变化的天光。檐内保持干燥。
export function addWetPaving(material: THREE.Material, map: RainMap): void {
  attachMaterialShaderHook(material, 'wet-paving', shader => {
    shader.uniforms.uPavingWet = GLOBAL_VISUAL_UNIFORMS.uWetness;
    shader.uniforms.uPavingSky = GLOBAL_VISUAL_UNIFORMS.uFogHorizonColor;
    shader.uniforms.uRainMap = { value: map.texture };
    shader.uniforms.uRainBounds = { value: map.bounds };
    shader.vertexShader = 'varying vec3 vPaving;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvPaving = (modelMatrix * vec4(transformed, 1.)).xyz;'
    );
    shader.fragmentShader = `varying vec3 vPaving;
      uniform float uPavingWet;
      uniform vec3 uPavingSky;
      ${rainLookup}
      float pavingHash(vec2 p) {
        vec3 q = fract(p.xyx * .1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float pavingNoise(vec2 p) {
        vec2 i = floor(p), f = smoothstep(0., 1., fract(p));
        return mix(mix(pavingHash(i), pavingHash(i + vec2(1., 0.)), f.x),
                   mix(pavingHash(i + vec2(0., 1.)), pavingHash(i + vec2(1.)), f.x), f.y);
      }
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      if (uPavingWet > 0.24 && distance(cameraPosition, vPaving) < 80.) {
        vec2 p = vPaving.xz;
        float exposed = step(rainProfile(p).y, vPaving.y + .01);
        float hollows = .68 * pavingNoise(p * vec2(.24, .44))
          + .23 * pavingNoise(p * 1.13) + .09 * pavingNoise(p * 4.7);
        float pool = smoothstep(.54, .68, hollows + .23 * (uPavingWet - .82));
        float grazing = 1. - abs(normalize(cameraPosition - vPaving).y);
        float sheen = exposed * (1. - smoothstep(45., 80., distance(cameraPosition, vPaving))) * smoothstep(.24, .92, uPavingWet) * (.11 + pool * .42);
        outgoingLight = mix(outgoingLight, uPavingSky, sheen * grazing * grazing);
      }
      #include <opaque_fragment>
    `);
  });
}

// 每 16 个实例共用一个批次中的 15 条雨丝和 1 圈水花，按画质截取前缀。
const MAX_PARTICLES = 3840;
const WHITE = new THREE.Color(0xffffff);

export class WeatherFxLayer {
  private readonly group = new THREE.Group();
  private readonly particles: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private attachedScene: THREE.Scene | null = null;
  private timeSec = 0;
  private readonly travel = new THREE.Vector3();
  constructor() {
    this.group.name = 'guanglv-weather-fx';
    const geometry = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry();
    geometry.setIndex(quad.index);
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('uv', quad.attributes.uv);
    const seeds = new Float32Array(MAX_PARTICLES * 4);
    let rng = 908213;
    for (let i = 0; i < seeds.length; i++) {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      seeds[i] = rng / 4294967296;
    }
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uFocus: { value: new THREE.Vector3() },
        uOpacity: { value: 0 },
        uSplash: { value: 0 },
        uWind: { value: new THREE.Vector2() },
        uColor: { value: new THREE.Color() },
        uTravel: { value: this.travel },
        uRainMap: { value: null },
        uRainBounds: { value: new THREE.Vector4(1e6, 1e6, 1, 1) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime, uSplash;
        uniform vec3 uFocus, uTravel;
        uniform vec2 uWind;
        ${rainLookup}
        varying vec2 vUv;
        varying float vAlpha, vRing;

        void main() {
          vUv = uv;
          vec3 pos;
          vRing = (gl_InstanceID % 16 == 0 && uSplash > 0.) ? 1. : 0.;
          if (vRing > .5) {
            float t = aSeed.y + uTime * (1.3 + aSeed.w);
            float life = fract(t);
            vec2 offset = vec2(sin(floor(t) * 12.7 + aSeed.z), cos(floor(t) * 9.3 + aSeed.x));
            vec2 rel = mod(aSeed.xz * 30. + offset * 2.5 - uFocus.xz + 15., 30.) - 15.;
            vec2 point = uFocus.xz + rel;
            vec2 profile = rainProfile(point);
            float topY = profile.x + .009;
            pos = vec3(point.x, topY, point.y);
            pos.xz += position.xy * .24 * (.16 + life * 1.1);
            float fade = (1. - life) * smoothstep(0., .14, life);
            vAlpha = profile.y > 0. || abs(uFocus.y - topY) > 2.5 ? 0. : (1. - smoothstep(10., 15., length(rel))) * fade * uSplash;
          } else {
            float rate = .78 + aSeed.w * .45;
            vec3 drift = aSeed.xyz * vec3(44., 24., 44.) + uTravel * rate;
            vec2 rel = mod(drift.xz - uFocus.xz + 22., 44.) - 22.;
            vec3 center = vec3(uFocus.x + rel.x, uFocus.y - 2. + mod(drift.y, 24.), uFocus.z + rel.y);
            vec3 direction = normalize(vec3(uWind.x, -1., uWind.y));
            vec3 axis = cross(direction, cameraPosition - center);
            vec3 right = length(axis) < .001 ? vec3(1., 0., 0.) : normalize(axis);
            pos = center + right * position.x * .016 - direction * position.y * .59 * (.24 + rate * rate * .58);
            float fade = (1. - smoothstep(14., 22., length(rel))) * smoothstep(-.8, 1.1, pos.y - uFocus.y);
            vec2 profile = rainProfile(center.xz);
            bool inside = center.y < max(profile.x, profile.y) + .28;
            vAlpha = inside ? 0. : fade * smoothstep(.65, 2.75, length(cameraPosition - center));
          }
          gl_Position = projectionMatrix * viewMatrix * vec4(pos, 1.);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAlpha, vRing;
        void main() {
          float alpha;
          if (vRing > .5) {
            float r = length(vUv * 2. - 1.);
            alpha = smoothstep(.55, .78, r) * (1. - smoothstep(.82, 1., r));
          } else {
            float width = 1. - abs(vUv.x * 2. - 1.);
            alpha = width * smoothstep(0., .25, vUv.y) * (1. - smoothstep(.35, 1., vUv.y)) * uOpacity;
          }
          if (alpha * vAlpha < .01) discard;
          gl_FragColor = vec4(uColor, alpha * vAlpha);
        }
      `,
    });
    this.particles = new THREE.Mesh(geometry, material);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 16;
    this.particles.userData.visualRole = 'skip-enhancer';
    this.particles.userData.skipCsm = true;
    this.particles.visible = false;
    this.group.add(this.particles);
  }

  public attachToScene(scene: THREE.Scene): void {
    this.detachFromScene();
    this.attachedScene = scene;
    const map: RainMap | undefined = scene.userData.rainMap;
    const uniforms = this.particles.material.uniforms;
    uniforms.uRainMap.value = map?.texture ?? null;
    uniforms.uRainBounds.value.copy(map?.bounds ?? new THREE.Vector4(1e6, 1e6, 1, 1));
    scene.add(this.group);
  }

  public detachFromScene(): void {
    if (this.attachedScene) {
      this.attachedScene.remove(this.group);
      this.attachedScene = null;
      this.particles.material.uniforms.uRainMap.value = null;
    }
  }

  public update(
    dt: number,
    focusPos: Vec3Tuple,
    atmosphere: ResolvedAtmosphereState,
    quality: QualityProfileSpec,
    suppressed = false
  ): void {
    const rain = suppressed ? 0 : atmosphere.rainIntensity;
    this.particles.visible = rain > .02;
    if (!this.particles.visible) return;
    this.timeSec += Math.min(dt, .05);
    const scale = quality.tier === 'ultra' ? 1 : quality.tier === 'balanced' ? .65 :
      quality.tier === 'mobile-60' ? .36 : .18;
    this.particles.geometry.instanceCount = Math.round(MAX_PARTICLES * scale * (.28 + rain * .72));
    const uniforms = this.particles.material.uniforms;
    uniforms.uFocus.value.set(...focusPos);
    uniforms.uTime.value = this.timeSec;
    uniforms.uSplash.value = quality.tier === 'battery' ? 0 : Math.min(.42, rain * .55);
    // 积分位移，风向和雨速渐变时不会让整片雨丝突然跳动。
    const speed = 12 + rain * 6;
    const x = atmosphere.windStrength * (1.22 + .32 * Math.sin(this.timeSec * .47));
    const z = atmosphere.windStrength * (.44 + .21 * Math.cos(this.timeSec * .33));
    const step = Math.min(dt, .05);
    this.travel.x += x * step;
    this.travel.y -= speed * step;
    this.travel.z += z * step;
    uniforms.uOpacity.value = Math.min(.66, rain * 1.04 + atmosphere.lightningPulse * .14);
    uniforms.uWind.value.set(x / speed, z / speed);
    uniforms.uColor.value
      .setHex(atmosphere.nightFactor > 0.5 ? 0x8bb8e8 : 0xdaf0ff)
      .lerp(WHITE, atmosphere.lightningPulse * 0.6);
  }

  public dispose(): void {
    this.detachFromScene();
    this.particles.geometry.dispose();
    this.particles.material.dispose();
  }
}
