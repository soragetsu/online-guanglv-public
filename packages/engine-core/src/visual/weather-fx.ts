import * as THREE from 'three';
import type { QualityProfileSpec, Vec3Tuple } from '@guanglv/shared-protocol';
import type { ResolvedAtmosphereState } from './environment-cycle';

const MAX_RAIN_DROPS = 2200;
const MAX_SPLASH_RINGS = 240;

/**
 * High-performance GPU-animated Precipitation Layer (Rain streaks + Ground splash rings):
 * - 0 Draw Calls when clear/cloudy/misty (`visible = false`).
 * - At most 2 Draw Calls during rain/storm (1 InstancedMesh rain volume + 1 InstancedMesh splash rings).
 * - Scales drop count automatically across all 4 QualityProfileSpec tiers.
 * - 100% deterministic disposal on world unmount / engine teardown.
 */
export class WeatherFxLayer {
  private readonly group = new THREE.Group();
  private readonly rainMesh: THREE.InstancedMesh;
  private readonly rainMat: THREE.ShaderMaterial;
  private readonly splashMesh: THREE.InstancedMesh;
  private readonly splashMat: THREE.ShaderMaterial;
  private attachedScene: THREE.Scene | null = null;
  private timeSec = 0;

  constructor() {
    this.group.name = 'guanglv-weather-fx';

    // -------------------------------------------------------------------------
    // 1. Toroidal Camera/Player-Centered GPU Rain Streak Volume (1 Draw Call)
    // -------------------------------------------------------------------------
    const dropGeo = new THREE.PlaneGeometry(0.036, 1.15);
    const seedAttr = new Float32Array(MAX_RAIN_DROPS * 4); // (rx, ry, rz, speedSeed)
    let rng = 908213;
    const rand = () => {
      rng = (rng * 1664525 + 1013904223) >>> 0;
      return rng / 4294967296;
    };

    const dummy = new THREE.Object3D();
    for (let i = 0; i < MAX_RAIN_DROPS; i++) {
      seedAttr[i * 4 + 0] = (rand() - 0.5) * 44.0;
      seedAttr[i * 4 + 1] = rand() * 24.0;
      seedAttr[i * 4 + 2] = (rand() - 0.5) * 44.0;
      seedAttr[i * 4 + 3] = 0.78 + rand() * 0.45;
    }
    dropGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seedAttr, 4));

    this.rainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uFocus: { value: new THREE.Vector3(0, 0, 0) },
        uOpacity: { value: 0 },
        uWind: { value: new THREE.Vector2(1.4, 0.6) },
        uColor: { value: new THREE.Color(0xc8e4ff) },
        uSpeed: { value: 24.0 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform vec3 uFocus;
        uniform vec2 uWind;
        uniform float uSpeed;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          vUv = uv;
          float volW = 44.0;
          float volH = 24.0;

          // Toroidal wrap relative to active player/camera position so rain never runs out
          float fallSpeed = uSpeed * aSeed.w;
          float wx = aSeed.x + uTime * uWind.x * aSeed.w;
          float wz = aSeed.z + uTime * uWind.y * aSeed.w;
          float wy = aSeed.y - uTime * fallSpeed;

          vec3 rel;
          rel.x = mod(wx - uFocus.x + volW * 0.5, volW) - volW * 0.5;
          rel.z = mod(wz - uFocus.z + volW * 0.5, volW) - volW * 0.5;
          rel.y = mod(wy, volH);

          vec3 centerWorld = vec3(uFocus.x + rel.x, max(0.25, uFocus.y - 2.0) + rel.y, uFocus.z + rel.z);

          // Camera-facing horizontal billboard axis + wind-slanted raindrop axis
          vec3 dropDir = normalize(vec3(uWind.x * 0.085, -1.0, uWind.y * 0.085));
          vec3 toCam = normalize(cameraPosition - centerWorld);
          vec3 rightAxis = normalize(cross(dropDir, toCam));
          if (length(rightAxis) < 0.01) rightAxis = vec3(1.0, 0.0, 0.0);

          float lenScale = 0.72 + aSeed.w * 0.45;
          vec3 worldPos = centerWorld
            + rightAxis * position.x
            - dropDir * (position.y * lenScale);

          float horizDist = length(rel.xz);
          float distFade = 1.0 - smoothstep(14.0, 22.0, horizDist);
          float groundFade = smoothstep(0.05, 1.4, worldPos.y);
          vAlpha = distFade * groundFade;

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          float edgeX = 1.0 - abs(vUv.x * 2.0 - 1.0);
          float streakY = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
          float a = edgeX * streakY * vAlpha * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });

    this.rainMesh = new THREE.InstancedMesh(dropGeo, this.rainMat, MAX_RAIN_DROPS);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.renderOrder = 16;
    this.rainMesh.userData.visualRole = 'skip-enhancer';
    this.rainMesh.userData.skipCsm = true;
    for (let i = 0; i < MAX_RAIN_DROPS; i++) {
      this.rainMesh.setMatrixAt(i, dummy.matrix);
    }
    this.rainMesh.instanceMatrix.needsUpdate = true;
    this.rainMesh.visible = false;
    this.group.add(this.rainMesh);

    // -------------------------------------------------------------------------
    // 2. Ground Raindrop Splash Ripple Rings (1 Draw Call when raining)
    // -------------------------------------------------------------------------
    const splashGeo = new THREE.PlaneGeometry(0.46, 0.46);
    splashGeo.rotateX(-Math.PI / 2);
    const splashSeed = new Float32Array(MAX_SPLASH_RINGS * 4);
    for (let i = 0; i < MAX_SPLASH_RINGS; i++) {
      splashSeed[i * 4 + 0] = (rand() - 0.5) * 30.0;
      splashSeed[i * 4 + 1] = rand();
      splashSeed[i * 4 + 2] = (rand() - 0.5) * 30.0;
      splashSeed[i * 4 + 3] = 0.7 + rand() * 0.6;
    }
    splashGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(splashSeed, 4));

    this.splashMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uFocus: { value: new THREE.Vector3(0, 0, 0) },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0xd8eeff) },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform vec3 uFocus;
        varying vec2 vUv;
        varying float vLife;
        varying float vDistFade;

        void main() {
          vUv = uv;
          float span = 30.0;
          float cycle = fract(aSeed.y + uTime * (1.75 * aSeed.w));
          vLife = cycle;

          // Quantize cycle id so each ring pops up at a slightly shifted spot
          float id = floor(aSeed.y + uTime * (1.75 * aSeed.w));
          float ox = aSeed.x + sin(id * 12.7 + aSeed.z) * 2.5;
          float oz = aSeed.z + cos(id * 9.3 + aSeed.x) * 2.5;

          float rx = mod(ox - uFocus.x + span * 0.5, span) - span * 0.5;
          float rz = mod(oz - uFocus.z + span * 0.5, span) - span * 0.5;
          vDistFade = 1.0 - smoothstep(10.0, 15.0, length(vec2(rx, rz)));

          float radiusScale = 0.3 + cycle * 1.1;
          vec3 worldPos = vec3(
            uFocus.x + rx + position.x * radiusScale,
            max(0.11, uFocus.y * 0.0 + 0.14),
            uFocus.z + rz + position.z * radiusScale
          );
          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vLife;
        varying float vDistFade;

        void main() {
          vec2 p = vUv * 2.0 - 1.0;
          float r = length(p);
          float ring = smoothstep(0.55, 0.78, r) * (1.0 - smoothstep(0.82, 1.0, r));
          float fade = (1.0 - vLife) * smoothstep(0.0, 0.14, vLife);
          float a = ring * fade * vDistFade * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });

    this.splashMesh = new THREE.InstancedMesh(splashGeo, this.splashMat, MAX_SPLASH_RINGS);
    this.splashMesh.frustumCulled = false;
    this.splashMesh.renderOrder = 15;
    this.splashMesh.userData.visualRole = 'skip-enhancer';
    this.splashMesh.userData.skipCsm = true;
    for (let i = 0; i < MAX_SPLASH_RINGS; i++) {
      this.splashMesh.setMatrixAt(i, dummy.matrix);
    }
    this.splashMesh.instanceMatrix.needsUpdate = true;
    this.splashMesh.visible = false;
    this.group.add(this.splashMesh);
  }

  public attachToScene(scene: THREE.Scene): void {
    this.detachFromScene();
    this.attachedScene = scene;
    scene.add(this.group);
  }

  public detachFromScene(): void {
    if (this.attachedScene) {
      this.attachedScene.remove(this.group);
      this.attachedScene = null;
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
    if (rain <= 0.02) {
      this.rainMesh.visible = false;
      this.splashMesh.visible = false;
      return;
    }

    this.timeSec += Math.min(dt, 0.05);

    const tierScale =
      quality.tier === 'ultra'
        ? 1.0
        : quality.tier === 'balanced'
          ? 0.65
          : quality.tier === 'mobile-60'
            ? 0.36
            : 0.18;

    const dropCount = Math.max(
      120,
      Math.min(MAX_RAIN_DROPS, Math.round(MAX_RAIN_DROPS * tierScale * (0.28 + rain * 0.72)))
    );
    this.rainMesh.count = dropCount;
    this.rainMesh.visible = true;

    this.rainMat.uniforms.uTime.value = this.timeSec;
    this.rainMat.uniforms.uFocus.value.set(focusPos[0], focusPos[1], focusPos[2]);
    this.rainMat.uniforms.uOpacity.value = Math.min(0.74, 0.24 + rain * 0.42 + atmosphere.lightningPulse * 0.22);
    this.rainMat.uniforms.uWind.value.set(
      1.2 + atmosphere.windStrength * 1.45,
      0.5 + atmosphere.windStrength * 0.65
    );
    this.rainMat.uniforms.uSpeed.value = 21.0 + rain * 9.5;
    // Tint rain softly cooler at night, crisp silver-white in daylight
    this.rainMat.uniforms.uColor.value
      .setHex(atmosphere.nightFactor > 0.5 ? 0x8bb8e8 : 0xdaf0ff)
      .lerp(new THREE.Color(0xffffff), atmosphere.lightningPulse * 0.6);

    if (quality.tier === 'battery') {
      this.splashMesh.visible = false;
    } else {
      const splashCount = Math.max(
        36,
        Math.min(MAX_SPLASH_RINGS, Math.round(MAX_SPLASH_RINGS * tierScale * rain))
      );
      this.splashMesh.count = splashCount;
      this.splashMesh.visible = true;
      this.splashMat.uniforms.uTime.value = this.timeSec;
      this.splashMat.uniforms.uFocus.value.set(focusPos[0], focusPos[1], focusPos[2]);
      this.splashMat.uniforms.uOpacity.value = Math.min(0.42, 0.12 + rain * 0.26);
    }
  }

  public dispose(): void {
    this.detachFromScene();
    this.rainMesh.geometry.dispose();
    this.rainMat.dispose();
    this.splashMesh.geometry.dispose();
    this.splashMat.dispose();
  }
}
