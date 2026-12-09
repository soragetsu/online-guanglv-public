import * as THREE from 'three';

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

  const skyGeo = new THREE.SphereGeometry(radius, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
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
      uTime: { value: 0 },
      uSunsetFactor: { value: 0.15 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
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
      uniform float uTime;
      uniform float uSunsetFactor;
      varying vec3 vWorldDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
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

      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Smooth Rayleigh vertical gradient with warm subtropical horizon glow
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.30, h));
        col = mix(col, uZenith, smoothstep(0.24, 0.90, h));

        // Atmospheric horizon aerial scatter band
        float horizonBand = exp(-abs(d.y) * 9.5);
        col = mix(col, uHorizon * 1.04, horizonBand * 0.42);

        // Mie forward scattering & crisp solar disc (drives HDR Selective Bloom gently!)
        vec3 sDir = normalize(uSunDir);
        float sunAmt = max(dot(d, sDir), 0.0);
        col += uSunGlow * pow(sunAmt, 5.0) * (0.20 + 0.42 * uSunsetFactor);
        col += uSunGlow * pow(sunAmt, 42.0) * (0.48 + 0.55 * uSunsetFactor);
        col += uSunGlow * smoothstep(0.9982, 0.9997, sunAmt) * (2.2 + 1.6 * uSunsetFactor);

        // Soft layered subtropical FBM cumulus clouds projected onto high-altitude plane
        if (d.y > 0.03) {
          vec2 cloudUV = (d.xz / (d.y + 0.14)) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
          float c1 = fbm(cloudUV * 1.1);
          float c2 = fbm(cloudUV * 2.35 + vec2(c1 * 0.65, -uTime * 0.005));
          float density = smoothstep(0.49, 0.78, c1 * 0.65 + c2 * 0.35);
          // Fade softly near the horizon so clouds merge organically into distant mist
          float horizFade = smoothstep(0.03, 0.22, d.y) * (1.0 - smoothstep(0.75, 0.98, d.y) * 0.45);
          density *= horizFade * 0.82;

          // Silver-lining & sun-side cloud illumination
          vec2 sunOffset = sDir.xz * 0.12;
          float litSample = fbm((cloudUV + sunOffset) * 1.1);
          float selfLit = clamp((c1 - litSample) * 2.6 + 0.58, 0.0, 1.0);
          vec3 cloudShaded = mix(uCloudShadow, uCloudColor, selfLit);
          // Warm sunset rim glow on cloud bellies facing the sun
          cloudShaded += uSunGlow * pow(sunAmt, 4.0) * (0.35 + 0.65 * uSunsetFactor) * (1.0 - density * 0.35);
          col = mix(col, cloudShaded, density);
        }

        // Subtle below-horizon bounce so reflections look cohesive
        if (d.y < 0.0) {
          col = mix(uHorizon * 0.82, uCloudShadow * 0.55, smoothstep(0.0, -0.35, d.y));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(skyGeo, skyMat);
  dome.renderOrder = -20;
  group.add(dome);

  // Dummy lightweight node preserved for HubPortWorld compatibility (clouds now animate inside shader!)
  const cloudAnchor = new THREE.Object3D();
  cloudAnchor.name = 'procedural-cloud-anchor';
  group.add(cloudAnchor);

  group.userData.skyMaterial = skyMat;
  group.userData.cloudsMesh = cloudAnchor;

  return group;
}
