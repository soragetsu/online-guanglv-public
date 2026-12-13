import * as THREE from 'three';
import { GLOBAL_VISUAL_UNIFORMS } from './visual/shader-hooks';

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureRepeatTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  pbrSurfaceKind?: string
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  if (pbrSurfaceKind) {
    tex.userData.__pbrSurfaceKind = pbrSurfaceKind;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ceremonial Guanglv Plaza Granite Paver Texture (tagged for automatic CC0 PBR + Macro-Variation upgrade).
 */
export function createGranitePlazaTexture(repeatX = 24, repeatY = 24): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const rand = createRng(10086);
    ctx.fillStyle = '#ddd6c7';
    ctx.fillRect(0, 0, size, size);

    const grid = 4;
    const cell = size / grid;
    const tones = ['#ebe5d8', '#e5ded0', '#ded7c7', '#efeae0', '#e1dac9'];

    for (let r = 0; r < grid; r++) {
      for (let c = 0; c < grid; c++) {
        const isAccent = (r === 0 && c === 0) || (r === 2 && c === 2);
        ctx.fillStyle = isAccent ? '#d4cbb8' : tones[Math.floor(rand() * tones.length)];
        const x = c * cell;
        const y = r * cell;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }

    ctx.strokeStyle = 'rgba(115, 108, 96, 0.36)';
    ctx.lineWidth = 3;
    for (let i = 0; i <= grid; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cell, 0);
      ctx.lineTo(i * cell, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * cell);
      ctx.lineTo(size, i * cell);
      ctx.stroke();
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY, 'granite_plaza');
}

/**
 * Urban Sidewalk Paving Texture (tagged for automatic CC0 PBR + Macro-Variation upgrade).
 */
export function createSidewalkTileTexture(repeatX = 16, repeatY = 16): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const rand = createRng(20261);
    ctx.fillStyle = '#cbd5dc';
    ctx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const cw = size / cols;
    const ch = size / rows;
    const shades = ['#e3e8ec', '#dde3e8', '#d7dfe5', '#e8ecef'];

    for (let r = 0; r < rows; r++) {
      const stagger = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + stagger;
        const y = r * ch;
        ctx.fillStyle = shades[Math.floor(rand() * shades.length)];
        ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      }
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY, 'sidewalk_tile');
}

/**
 * Granular Urban Asphalt Road Texture (tagged for automatic CC0 PBR + Macro-Variation upgrade).
 */
export function createAsphaltTexture(repeatX = 18, repeatY = 18): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const rand = createRng(30419);
    ctx.fillStyle = '#3b434f';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(180,192,208,0.12)' : 'rgba(15,23,42,0.16)';
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY, 'asphalt');
}

/**
 * Subtropical Nanning Lush Lawn Texture (tagged for automatic CC0 PBR + Macro-Variation upgrade).
 */
export function createGrassMeadowTexture(repeatX = 48, repeatY = 48): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#6eb464';
    ctx.fillRect(0, 0, size, size);
  }
  return configureRepeatTexture(canvas, repeatX, repeatY, 'grass_meadow');
}

/**
 * Yongjiang Turquoise River Water Texture (used for pools/fountains).
 */
export function createWaterRippleTexture(repeatX = 6, repeatY = 36): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const rand = createRng(55109);
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, '#1e8cb0');
    grad.addColorStop(0.5, '#34c0dc');
    grad.addColorStop(1, '#1e8cb0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 180; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 18 + rand() * 48;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(224, 247, 255, 0.24)' : 'rgba(14, 116, 144, 0.16)';
      ctx.beginPath();
      ctx.ellipse(x, y, w, 2.5 + rand() * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY, 'water');
}

/**
 * Cinematic Atmospheric Rayleigh + Mie Gradient Sky Dome with Procedural Soft Volumetric
 * Subtropical Cumulus Cloud Deck (1 Draw Call for entire sky + layered illuminated clouds!).
 * Replaces flat cartoon icosahedron puffs cleanly!
 */
export function createGradientSkyDome(options?: {
  radius?: number;
  zenithColor?: number;
  midColor?: number;
  horizonColor?: number;
  sunGlowColor?: number;
}): THREE.Group {
  const {
    radius = 960,
    zenithColor = 0x2a76bd,
    midColor = 0x7ac3e8,
    horizonColor = 0xe8f5f7,
    sunGlowColor = 0xfff5db,
  } = options ?? {};

  const group = new THREE.Group();
  group.name = 'guanglv-sky-dome';

  const skyGeo = new THREE.SphereGeometry(radius, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithColor) },
      uMid: { value: new THREE.Color(midColor) },
      uHorizon: { value: new THREE.Color(horizonColor) },
      uSunGlow: { value: new THREE.Color(sunGlowColor) },
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uCloudShadow: { value: new THREE.Color(0x9cb9d4) },
      uSunDir: { value: new THREE.Vector3(140, 210, 120).normalize() },
      uMoonDir: { value: new THREE.Vector3(-140, 180, 95).normalize() },
      uTime: { value: 0 },
      uSunsetFactor: { value: 0.15 },
      uCloudCoverage: { value: 0.24 },
      uStarVisibility: { value: 0.0 },
      uMoonVisibility: { value: 0.0 },
      uShaderLod: GLOBAL_VISUAL_UNIFORMS.uShaderLod,
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        // Camera-centered far-plane sky projection (z = w * 0.99999):
        // 1. Renders AFTER opaque geometry so Early-Z skips 100% of occluded sky pixels!
        // 2. Never clips regardless of mobile camera.far reduction!
        vec4 clipPos = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
        gl_Position = vec4(clipPos.xy, clipPos.w * 0.99999, clipPos.w);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunGlow;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShadow;
      uniform vec3 uSunDir;
      uniform vec3 uMoonDir;
      uniform float uTime;
      uniform float uSunsetFactor;
      uniform float uCloudCoverage;
      uniform float uStarVisibility;
      uniform float uMoonVisibility;
      uniform float uShaderLod;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      vec3 hash33(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }

      vec3 starColorFromTemp(float t) {
        if (t < 0.28) return vec3(0.70, 0.86, 1.00); // Blue-white Vega/Rigel
        if (t < 0.62) return vec3(0.96, 0.98, 1.00); // Crisp pure white
        if (t < 0.85) return vec3(1.00, 0.91, 0.74); // Pale golden Capella
        return vec3(1.00, 0.74, 0.50);               // Warm amber-orange giant
      }

      vec3 evalStarLayer(
        vec3 dir,
        float scale,
        float threshold,
        float coreSharp,
        float haloWeight,
        float timeSec
      ) {
        vec3 p = dir * scale;
        vec3 cell = floor(p);
        vec3 f = fract(p);
        vec3 rnd = hash33(cell);
        vec3 rnd2 = hash33(cell + vec3(19.17, 43.29, 7.61));
        if (rnd2.x < threshold) return vec3(0.0);

        // Random 3D jitter strictly inside [0.18, 0.82] prevents grid alignment & cell-edge clipping
        vec3 starCenter = 0.18 + rnd * 0.64;
        float dist = length(f - starCenter);
        float cellMask = smoothstep(0.26, 0.04, dist);
        if (cellMask <= 0.001) return vec3(0.0);

        float mag = smoothstep(threshold, 1.0, rnd2.x);
        float core = exp(-dist * dist * mix(coreSharp * 1.45, coreSharp * 0.72, mag));
        float halo = haloWeight * exp(-dist * 7.8) * (0.35 + 0.65 * mag) * cellMask;
        float twSpeed = 1.5 + rnd2.y * 4.2;
        float twinkle = (1.0 - 0.30 * rnd2.y) + 0.30 * rnd2.y * sin(timeSec * twSpeed + rnd2.z * 62.8318);
        vec3 sCol = starColorFromTemp(rnd.z);
        return sCol * (core + halo) * (0.42 + 0.88 * mag) * twinkle;
      }

      float noise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise2D(p);
          p = rot * p * 2.04 + vec2(11.3, 7.1);
          a *= 0.5;
        }
        return v;
      }

      float fbmLite(vec2 p) {
        float v = 0.62 * noise2D(p);
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        v += 0.38 * noise2D(rot * p * 2.08 + vec2(11.3, 7.1));
        return v;
      }

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Smooth Rayleigh vertical gradient with warm subtropical horizon glow
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.30, h));
        col = mix(col, uZenith, smoothstep(0.24, 0.90, h));

        // Atmospheric horizon aerial scatter band
        float horizonBand = exp(-abs(d.y) * 9.5);
        col = mix(col, uHorizon * 1.04, horizonBand * 0.42);

        // Mie forward scattering & crisp solar disc (attenuated by overcast/night)
        vec3 sDir = normalize(uSunDir);
        float sunAbove = smoothstep(-0.08, 0.06, sDir.y);
        float clearSunMask = sunAbove * (1.0 - smoothstep(0.54, 0.84, uCloudCoverage));
        float sunAmt = max(dot(d, sDir), 0.0);
        col += uSunGlow * pow(sunAmt, 5.0) * (0.20 + 0.42 * uSunsetFactor) * clearSunMask;
        col += uSunGlow * pow(sunAmt, 42.0) * (0.48 + 0.55 * uSunsetFactor) * clearSunMask;
        col += uSunGlow * smoothstep(0.9982, 0.9997, sunAmt) * (2.2 + 1.6 * uSunsetFactor) * clearSunMask;

        // True 3D spherical multi-magnitude starfield + restrained cyan-blue Milky Way band (+0 Draw Calls!)
        vec3 mDir = normalize(uMoonDir);
        float moonAmt = max(dot(d, mDir), 0.0);
        if (uStarVisibility > 0.01 && d.y > 0.03) {
          float starElev = smoothstep(0.04, 0.30, d.y);
          float moonMask = 1.0 - smoothstep(0.985, 0.9985, moonAmt) * 0.92 * uMoonVisibility;

          // Tilted galactic plane basis for subtle Milky Way nebula band & dust concentration
          vec3 galNormal = normalize(vec3(0.56, 0.50, -0.66));
          vec3 galU = normalize(cross(vec3(0.0, 1.0, 0.0), galNormal));
          vec3 galV = cross(galNormal, galU);
          float galLat = dot(d, galNormal);
          float galLon = atan(dot(d, galV), dot(d, galU));
          float galBand = exp(-galLat * galLat * 14.5);

          vec2 galUv = vec2(galLon * 2.15, galLat * 4.8);
          float mwWisp = uShaderLod > 0.5 ? fbmLite(galUv) : fbm(galUv);
          float mwRift = uShaderLod > 0.5 ? 0.55 : fbm(galUv * 2.1 + vec2(4.7, -2.3));
          float darkLane = 1.0 - 0.44 * exp(-galLat * galLat * 125.0) * smoothstep(0.32, 0.72, mwRift);
          vec3 mwCol = mix(vec3(0.09, 0.20, 0.35), vec3(0.20, 0.29, 0.44), mwWisp);
          col += mwCol * galBand * smoothstep(0.26, 0.85, mwWisp) * darkLane * starElev * uStarVisibility * 0.46;

          // Decorrelate star layers with orthogonal 3D rotations so magnitudes never stack
          mat3 rotL2 = mat3(
             0.78,  0.34, -0.52,
            -0.46,  0.88, -0.10,
             0.42,  0.32,  0.85
          );
          mat3 rotL3 = mat3(
            -0.55,  0.64,  0.53,
             0.79,  0.22,  0.57,
             0.26,  0.73, -0.63
          );

          // Layer 1: Hero 1st-magnitude bright stars with color temperature & delicate micro-halo
          vec3 stars = evalStarLayer(d, 48.0, 0.946, 78.0, 0.26, uTime) * 1.45;
          // Layer 2: Scattered 2nd-3rd magnitude medium stars
          stars += evalStarLayer(rotL2 * d, 112.0, 0.934, 118.0, 0.05, uTime) * 0.95;
          // Layer 3 (desktop full LOD only): Delicate stardust enriched along the Milky Way
          if (uShaderLod < 0.5) {
            float dustThresh = mix(0.922, 0.848, galBand);
            stars += evalStarLayer(rotL3 * d, 224.0, dustThresh, 145.0, 0.0, uTime) * (0.48 + 0.32 * galBand);
          }

          col += stars * starElev * moonMask * uStarVisibility;
        }
        if (uMoonVisibility > 0.01) {
          col += vec3(0.55, 0.72, 1.0) * pow(moonAmt, 14.0) * 0.24 * uMoonVisibility;
          col += vec3(0.88, 0.94, 1.0) * smoothstep(0.9986, 0.9995, moonAmt) * 1.65 * uMoonVisibility;
        }

        // Soft layered subtropical cumulus / overcast cloud deck (dynamic uCloudCoverage)
        if (d.y > 0.03) {
          vec2 cloudUV = (d.xz / (d.y + 0.14)) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
          float horizFade = smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.75, 0.98, d.y) * 0.45);
          float covLow = mix(0.54, 0.14, clamp(uCloudCoverage, 0.0, 1.0));
          float covHigh = mix(0.79, 0.58, clamp(uCloudCoverage, 0.0, 1.0));
          float maxOpacity = mix(0.74, 0.94, clamp(uCloudCoverage, 0.0, 1.0));
          if (uShaderLod > 0.5) {
            // Mobile-60 fast path: 2-octave single-pass clouds (~75% fewer ALU ops, crisp look!)
            float c1 = fbmLite(cloudUV * 1.12);
            float density = smoothstep(covLow, covHigh, c1) * horizFade * maxOpacity;
            float selfLit = clamp(0.54 + (c1 - 0.5) * 1.45 + sunAmt * 0.24 * clearSunMask, 0.0, 1.0);
            vec3 cloudShaded = mix(uCloudShadow, uCloudColor, selfLit);
            cloudShaded += uSunGlow * pow(sunAmt, 4.0) * (0.30 + 0.55 * uSunsetFactor) * clearSunMask * (1.0 - density * 0.35);
            col = mix(col, cloudShaded, density);
          } else {
            float c1 = fbm(cloudUV * 1.1);
            float c2 = fbm(cloudUV * 2.35 + vec2(c1 * 0.65, -uTime * 0.005));
            float density = smoothstep(covLow, covHigh, c1 * 0.65 + c2 * 0.35);
            density *= horizFade * maxOpacity;

            vec2 sunOffset = sDir.xz * 0.12;
            float litSample = fbm((cloudUV + sunOffset) * 1.1);
            float selfLit = clamp((c1 - litSample) * 2.6 + 0.58, 0.0, 1.0);
            vec3 cloudShaded = mix(uCloudShadow, uCloudColor, selfLit);
            cloudShaded += uSunGlow * pow(sunAmt, 4.0) * (0.35 + 0.65 * uSunsetFactor) * clearSunMask * (1.0 - density * 0.35);
            col = mix(col, cloudShaded, density);
          }
        }

        // 阴雨时低云遮住蓝天，同时保留云底明暗和远处的雾带。
        float deck = smoothstep(.66, .94, uCloudCoverage);
        col = mix(col, mix(uHorizon, uCloudShadow, smoothstep(.0, .55, h)), deck * .46);
        if (d.y < 0.0) {
          col = mix(uHorizon * 0.82, uCloudShadow * 0.55, smoothstep(0.0, -0.35, d.y));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(skyGeo, skyMat);
  dome.renderOrder = 999;
  dome.frustumCulled = false;
  dome.userData.perfRole = 'ambient';
  group.add(dome);

  // Dummy lightweight node preserved for HubPortWorld compatibility (clouds now animate inside shader!)
  const cloudAnchor = new THREE.Object3D();
  cloudAnchor.name = 'procedural-cloud-anchor';
  group.add(cloudAnchor);

  group.userData.skyMaterial = skyMat;
  group.userData.cloudsMesh = cloudAnchor;

  return group;
}
