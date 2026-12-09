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
  repeatY: number
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Ceremonial Guanglv Plaza Granite Paver Texture:
 * Warm ivory & sandstone granite slabs with subtle micro-tonal variation, recessed grout lines,
 * and subtle mineral speckle — eliminates flat "whiteboard" plaza surfaces.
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

        // Subtle bevel highlight on top/left edge
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(x + 2, y + 2, cell - 4, 2);
        ctx.fillRect(x + 2, y + 2, 2, cell - 4);

        // Subtle stone speckle
        for (let k = 0; k < 28; k++) {
          const sx = x + 4 + rand() * (cell - 8);
          const sy = y + 4 + rand() * (cell - 8);
          ctx.fillStyle = rand() > 0.5 ? 'rgba(92,84,72,0.09)' : 'rgba(255,255,255,0.14)';
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
    }

    // Crisp mortar joints
    ctx.strokeStyle = 'rgba(115, 108, 96, 0.38)';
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
  return configureRepeatTexture(canvas, repeatX, repeatY);
}

/**
 * Urban Sidewalk Paving Texture (warm grey-ivory interlocking pedestrian tiles).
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
        ctx.strokeStyle = 'rgba(100,116,139,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
      }
    }
    for (let k = 0; k < 320; k++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(71,85,105,0.06)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY);
}

/**
 * Granular Urban Asphalt Road Texture with fine mineral aggregate and subtle tire wear tracks.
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

    // Subtle tonal patches so asphalt doesn't look flat plastic
    for (let i = 0; i < 45; i++) {
      const rx = rand() * size;
      const ry = rand() * size;
      const rad = 24 + rand() * 58;
      const g = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
      g.addColorStop(0, rand() > 0.5 ? 'rgba(82,92,107,0.14)' : 'rgba(24,30,40,0.14)');
      g.addColorStop(1, 'rgba(59,67,79,0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
    }

    // Fine asphalt stone aggregate grain
    for (let i = 0; i < 4200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const bright = rand();
      ctx.fillStyle =
        bright > 0.65
          ? 'rgba(180,192,208,0.13)'
          : bright > 0.3
            ? 'rgba(15,23,42,0.16)'
            : 'rgba(148,163,184,0.08)';
      ctx.fillRect(x, y, 2, 2);
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY);
}

/**
 * Subtropical Nanning Lush Lawn Texture with warm/cool dappled patches & soft grass strokes.
 */
export function createGrassMeadowTexture(repeatX = 48, repeatY = 48): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const rand = createRng(77211);
    ctx.fillStyle = '#73b868';
    ctx.fillRect(0, 0, size, size);

    // Organic sunlit & shaded lawn mottling
    for (let i = 0; i < 70; i++) {
      const rx = rand() * size;
      const ry = rand() * size;
      const rad = 28 + rand() * 72;
      const g = ctx.createRadialGradient(rx, ry, 4, rx, ry, rad);
      g.addColorStop(0, rand() > 0.45 ? 'rgba(148, 208, 112, 0.28)' : 'rgba(54, 128, 78, 0.24)');
      g.addColorStop(1, 'rgba(115, 184, 104, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
    }

    // Fine stylized grass blades
    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(190, 232, 138, 0.24)' : 'rgba(42, 108, 66, 0.22)';
      ctx.fillRect(x, y, 2, 5 + rand() * 4);
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY);
}

/**
 * Yongjiang Turquoise River Water Texture with gentle sun shimmer ripples.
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
    grad.addColorStop(0, '#1e90b8');
    grad.addColorStop(0.25, '#29b6d8');
    grad.addColorStop(0.5, '#38c7e4');
    grad.addColorStop(0.75, '#29b6d8');
    grad.addColorStop(1, '#1e90b8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Painted stylized water ripples
    for (let i = 0; i < 180; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 18 + rand() * 48;
      ctx.fillStyle = rand() > 0.35 ? 'rgba(224, 247, 255, 0.22)' : 'rgba(14, 116, 144, 0.16)';
      ctx.beginPath();
      ctx.ellipse(x, y, w, 2.5 + rand() * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return configureRepeatTexture(canvas, repeatX, repeatY);
}

/**
 * Smooth Atmospheric Gradient Sky Dome + Instanced Stylized Soft Clouds (2 Draw Calls total!).
 * Replaces flat solid-color sky background cleanly.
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
    zenithColor = 0x3b96d4,
    midColor = 0x8ad0f2,
    horizonColor = 0xe8f6f8,
    sunGlowColor = 0xfff5db,
  } = options ?? {};

  const group = new THREE.Group();
  group.name = 'guanglv-sky-dome';

  const skyGeo = new THREE.SphereGeometry(radius, 28, 18);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color(zenithColor) },
      uMid: { value: new THREE.Color(midColor) },
      uHorizon: { value: new THREE.Color(horizonColor) },
      uSunGlow: { value: new THREE.Color(sunGlowColor) },
      uSunDir: { value: new THREE.Vector3(140, 210, 120).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunGlow;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
        col = mix(col, uZenith, smoothstep(0.28, 0.92, h));
        float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunGlow * pow(sunAmt, 14.0) * 0.24;
        col += uSunGlow * pow(sunAmt, 96.0) * 0.32;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(skyGeo, skyMat);
  dome.renderOrder = -20;
  group.add(dome);

  // Soft low-poly stylized cumulus cloud puffs (1 single InstancedMesh draw call!)
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
    fog: false,
    depthWrite: false,
  });

  const rand = createRng(99812);
  const matrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (let c = 0; c < 22; c++) {
    const angle = (c / 22) * Math.PI * 2 + (rand() - 0.5) * 0.22;
    const dist = 360 + rand() * 340;
    const baseY = 145 + rand() * 110;
    const cx = Math.sin(angle) * dist;
    const cz = Math.cos(angle) * dist;
    const puffs = 3 + Math.floor(rand() * 2);

    for (let p = 0; p < puffs; p++) {
      const ox = (p - (puffs - 1) * 0.5) * (16 + rand() * 10);
      const oy = (p === 1 ? 5 : 0) + (rand() - 0.5) * 4;
      const oz = (rand() - 0.5) * 10;
      const sx = 18 + rand() * 16;
      const sy = 6.5 + rand() * 5.5;
      const sz = 12 + rand() * 10;

      dummy.position.set(cx + ox, baseY + oy, cz + oz);
      dummy.rotation.set(0, angle, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
    }
  }

  const clouds = new THREE.InstancedMesh(puffGeo, cloudMat, matrices.length);
  matrices.forEach((m, i) => clouds.setMatrixAt(i, m));
  clouds.instanceMatrix.needsUpdate = true;
  clouds.frustumCulled = false;
  clouds.renderOrder = -10;
  group.add(clouds);

  group.userData.skyMaterial = skyMat;
  group.userData.cloudMaterial = cloudMat;
  group.userData.cloudsMesh = clouds;

  return group;
}
