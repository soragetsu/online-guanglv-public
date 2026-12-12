import * as THREE from 'three';
import type { AcousticZoneDef, Vec3Tuple } from '@guanglv/shared-protocol';
import { GUANGLV_PALETTE, type WorldRuntimeContext } from '@guanglv/engine-core';

export interface RiverSample {
  t: number;
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  halfWidth: number;
  flowSpeed: number;
  caveFactor: number; // 0 = open canyon, 1 = inside dark cave
  starlightFactor: number; // 0..1 inside Starlight Cave (Act 4)
  rapidFactor: number; // 0..1 whitewater intensity
  actIndex: number;
  actTitle: string;
  actSubtitle: string;
}

export interface RiverObstacle {
  id: string;
  t: number;
  lateralOffset: number;
  radius: number;
  position: THREE.Vector3;
}

export interface RiverBoostPad {
  id: string;
  t: number;
  lateralOffset: number;
  radius: number;
  position: THREE.Vector3;
}

export interface RiverBadge {
  id: string;
  t: number;
  lateralOffset: number;
  position: THREE.Vector3;
  mesh: THREE.Mesh;
  collected: boolean;
}

export interface GulongCanyonHandle {
  curve: THREE.CatmullRomCurve3;
  totalLengthM: number;
  sampleAt(t: number): RiverSample;
  obstacles: RiverObstacle[];
  boostPads: RiverBoostPad[];
  badges: RiverBadge[];
  acousticZones: AcousticZoneDef[];
  resetBadges(): void;
  update(dt: number, elapsed: number): void;
  dispose(): void;
}

const RIVER_WATER_VERT = /* glsl */ `
  attribute float aCave;
  attribute float aStarlight;
  attribute float aRapid;
  attribute float aBankEdge;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vCave;
  varying float vStarlight;
  varying float vRapid;
  varying float vBankEdge;

  uniform float uTime;

  void main() {
    vUv = uv;
    vCave = aCave;
    vStarlight = aStarlight;
    vRapid = aRapid;
    vBankEdge = aBankEdge;

    vec3 pos = position;
    float waveAmp = mix(0.08, 0.24, aRapid) * (1.0 - aBankEdge * 0.65);
    pos.y += sin(uv.y * 55.0 - uTime * (4.2 + aRapid * 5.0) + uv.x * 9.0) * waveAmp;
    pos.y += cos(uv.y * 32.0 - uTime * 3.1 - uv.x * 13.0) * waveAmp * 0.45;

    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RIVER_WATER_FRAG = /* glsl */ `
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vCave;
  varying float vStarlight;
  varying float vRapid;
  varying float vBankEdge;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float flowRate = mix(0.55, 1.45, vRapid);
    vec2 flowUv1 = vec2(vUv.x * 5.2, vUv.y * 42.0 - uTime * flowRate * 1.45);
    vec2 flowUv2 = vec2(vUv.x * 9.5 + 0.3, vUv.y * 74.0 - uTime * flowRate * 2.15);

    float n1 = vnoise(flowUv1);
    float n2 = vnoise(flowUv2);
    float ripple = n1 * 0.6 + n2 * 0.4;

    // Sunlit Guangxi emerald-jade river colors
    vec3 shallowEmerald = vec3(0.11, 0.56, 0.50);
    vec3 deepEmerald = vec3(0.03, 0.25, 0.30);
    vec3 outdoorCol = mix(deepEmerald, shallowEmerald, vBankEdge * 0.72 + ripple * 0.28);

    // Dark subterranean river in Welcome Cave
    vec3 caveBase = vec3(0.02, 0.07, 0.12) + vec3(0.03, 0.11, 0.16) * ripple;

    // Dreamy colorful reflections inside "永夜星河" Starlight Cave (amber / magenta / cyan)
    float colorWave = sin(vUv.y * 28.0 + uTime * 0.7 + ripple * 3.0);
    vec3 starReflA = vec3(0.10, 0.55, 0.85);
    vec3 starReflB = vec3(0.75, 0.22, 0.62);
    vec3 starReflC = vec3(0.92, 0.45, 0.14);
    vec3 starCol = mix(starReflA, starReflB, smoothstep(-0.6, 0.6, colorWave));
    starCol = mix(starCol, starReflC, smoothstep(0.3, 0.95, sin(vUv.x * 6.0 + vUv.y * 19.0)));
    float starGlint = smoothstep(0.76, 0.96, vnoise(vec2(vUv.x * 26.0, vUv.y * 160.0 - uTime * 0.5)));

    vec3 waterCol = mix(outdoorCol, caveBase, vCave);
    waterCol += starCol * vStarlight * (0.28 + ripple * 0.42);
    waterCol += vec3(0.85, 0.96, 1.45) * starGlint * vStarlight * 0.9;

    // Fresnel sky/cavern sheen
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = normalize(vec3((n1 - 0.5) * 0.36, 1.0, (n2 - 0.5) * 0.36));
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);
    vec3 sheenCol = mix(vec3(0.55, 0.84, 0.90), vec3(0.28, 0.58, 0.88), vCave);
    waterCol = mix(waterCol, sheenCol, clamp(fresnel * 0.55, 0.0, 0.62));

    // Whitewater rapids foam streaks & shoreline froth
    float bankFoam = smoothstep(0.74, 0.98, vBankEdge + (ripple - 0.5) * 0.22);
    float rapidFoam = smoothstep(0.52, 0.84, ripple) * vRapid;
    float foamMask = clamp(bankFoam * 0.65 + rapidFoam * 0.88, 0.0, 1.0);
    vec3 foamCol = mix(vec3(0.92, 0.98, 0.99), vec3(0.72, 0.90, 0.98), vCave * 0.55);
    waterCol = mix(waterCol, foamCol, foamMask);

    gl_FragColor = vec4(waterCol, 0.94);
  }
`;

const WATERFALL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WATERFALL_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float s1 = vnoise(vec2(vUv.x * 16.0, vUv.y * 8.0 + uTime * 2.6));
    float s2 = vnoise(vec2(vUv.x * 34.0, vUv.y * 14.0 + uTime * 4.4));
    float streaks = s1 * 0.55 + s2 * 0.45;
    float edgeFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);
    float bottomMist = smoothstep(0.0, 0.24, vUv.y);

    vec3 waterCyan = vec3(0.66, 0.90, 0.96);
    vec3 pureFoam = vec3(1.12, 1.16, 1.22);
    vec3 col = mix(waterCyan, pureFoam, smoothstep(0.32, 0.78, streaks) + (1.0 - bottomMist) * 0.55);
    float alpha = edgeFade * (0.62 + streaks * 0.34);
    gl_FragColor = vec4(col, alpha);
  }
`;

const STARLIGHT_VERT = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uTime;
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vColor = aColor;
    vTwinkle = 0.58 + 0.42 * sin(uTime * (1.4 + mod(aPhase, 2.3)) + aPhase * 6.2831);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (240.0 / max(1.0, -mvPos.z)), 2.0, 14.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const STARLIGHT_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vTwinkle;

  void main() {
    vec2 p = gl_PointCoord - vec2(0.5);
    float d = length(p);
    if (d > 0.5) discard;
    float core = smoothstep(0.5, 0.06, d);
    // HDR > 1.0 triggers subtle Selective Bloom glow!
    vec3 glow = vColor * (0.95 + core * 1.15) * vTwinkle;
    gl_FragColor = vec4(glow, core * 0.92);
  }
`;

const RAINBOW_FRAG = /* glsl */ `
  varying vec2 vUv;
  void main() {
    float band = vUv.y;
    vec3 r = vec3(1.0, 0.25, 0.20);
    vec3 o = vec3(1.0, 0.58, 0.15);
    vec3 y = vec3(1.0, 0.92, 0.25);
    vec3 g = vec3(0.24, 0.88, 0.45);
    vec3 c = vec3(0.20, 0.78, 1.0);
    vec3 b = vec3(0.42, 0.38, 1.0);

    vec3 col = r;
    col = mix(col, o, smoothstep(0.05, 0.22, band));
    col = mix(col, y, smoothstep(0.22, 0.38, band));
    col = mix(col, g, smoothstep(0.38, 0.55, band));
    col = mix(col, c, smoothstep(0.55, 0.74, band));
    col = mix(col, b, smoothstep(0.74, 0.94, band));

    float archFade = sin(vUv.x * 3.14159) * smoothstep(0.0, 0.18, band) * smoothstep(1.0, 0.82, band);
    gl_FragColor = vec4(col * 1.15, archFade * 0.42);
  }
`;

function smoothWindow(t: number, a: number, b: number, edge = 0.035): number {
  const up = THREE.MathUtils.smoothstep(t, a - edge, a + edge);
  const down = 1.0 - THREE.MathUtils.smoothstep(t, b - edge, b + edge);
  return up * down;
}

function makeWaterfallPlaqueTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 768);
    ctx.fillStyle = 'rgba(185, 28, 28, 0.92)';
    ctx.font = '900 84px "KaiTi", "STKaiti", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = ['古', '龙', '山', '大', '瀑', '布'];
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, 128, 86 + idx * 116);
    });
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildGulongCanyonRiver(ctx: WorldRuntimeContext): GulongCanyonHandle {
  const { scene, physics, styleUnifier } = ctx;
  const root = new THREE.Group();
  root.name = 'gulongshan-canyon-river';
  scene.add(root);

  // =========================================================================
  // 1. Master 5-Act 3D Spline River Course (zero overlap with roads/bridges/Tongling!)
  // =========================================================================
  const controlPoints = [
    // Act 1: 迎宾翡翠明河 (Launch Pier -> passes RIGHT UNDERNEATH Sky Bridge at z = -52!)
    new THREE.Vector3(12, -6.0, 12),
    new THREE.Vector3(8, -6.3, -12),
    new THREE.Vector3(-2, -6.8, -36),
    new THREE.Vector3(-6, -7.2, -56), // directly beneath Sky Bridge (y = +6.5m)
    // Act 2: 幽暗迎宾溶洞 (curves N-NE inside hollow karst cavern)
    new THREE.Vector3(-2, -7.6, -82),
    new THREE.Vector3(12, -8.0, -104),
    new THREE.Vector3(32, -8.5, -114),
    // Act 3: 古龙峡激流险滩 (bursts into sunlight + 3.5m whitewater chute drop!)
    new THREE.Vector3(52, -9.8, -112),
    new THREE.Vector3(68, -11.9, -102), // rapid drop
    new THREE.Vector3(82, -12.7, -92),
    // Act 4: 现实版「永夜星河」溶洞 (grand bioluminescent cavern!)
    new THREE.Vector3(98, -13.2, -98),
    new THREE.Vector3(111, -13.8, -116),
    new THREE.Vector3(117, -14.2, -136),
    // Act 5: 128m 古龙山彩虹大瀑布终点潭
    new THREE.Vector3(117, -14.6, -156),
    new THREE.Vector3(112, -14.7, -168),
  ];

  const curve = new THREE.CatmullRomCurve3(controlPoints, false, 'catmullrom', 0.45);
  const totalLengthM = curve.getLength();
  const upVec = new THREE.Vector3(0, 1, 0);

  const sampleAt = (rawT: number): RiverSample => {
    const t = THREE.MathUtils.clamp(rawT, 0, 1);
    const point = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, upVec).normalize();

    const welcomeCave = smoothWindow(t, 0.25, 0.42, 0.03);
    const starlightCave = smoothWindow(t, 0.64, 0.85, 0.032);
    const caveFactor = Math.max(welcomeCave, starlightCave);
    const rapidFactor = smoothWindow(t, 0.44, 0.62, 0.035);

    // River widens in the Starlight Cavern and at the Waterfall Plunge Pool
    let halfWidth = 8.4;
    if (t > 0.62 && t < 0.86) halfWidth = 10.6;
    if (t >= 0.86) halfWidth = THREE.MathUtils.lerp(9.5, 19.5, (t - 0.86) / 0.14);

    // Natural water current speed (m/s)
    let flowSpeed = 5.4;
    if (rapidFactor > 0.1) flowSpeed += rapidFactor * 4.8; // exhilarating chute!
    if (starlightCave > 0.2) flowSpeed = THREE.MathUtils.lerp(flowSpeed, 4.3, starlightCave); // relaxed awe!
    if (t > 0.92) flowSpeed = THREE.MathUtils.lerp(flowSpeed, 2.2, (t - 0.92) / 0.08);

    let actIndex = 1;
    let actTitle = '第 1 段 · 迎宾翡翠明河';
    let actSubtitle = '穿过古龙山高空峡谷大桥，熟悉划桨控向';
    if (t >= 0.23 && t < 0.43) {
      actIndex = 2;
      actTitle = '第 2 段 · 幽暗迎宾溶洞';
      actSubtitle = '头灯自动开启 · 穿越钟乳石地下暗河';
    } else if (t >= 0.43 && t < 0.63) {
      actIndex = 3;
      actTitle = '第 3 段 · 古龙峡激流险滩';
      actSubtitle = '冲下激流滑道 · 抢加速带收集漂流徽章！';
    } else if (t >= 0.63 && t < 0.85) {
      actIndex = 4;
      actTitle = '第 4 段 · 永夜星河溶洞';
      actSubtitle = '现实版荧光星海溶洞 · 适合拍照打卡！';
    } else if (t >= 0.85) {
      actIndex = 5;
      actTitle = '第 5 段 · 128m 古龙彩虹大瀑布';
      actSubtitle = '抵达终点翡翠潭 · 仰望三叠飞瀑与七色彩虹';
    }

    return {
      t,
      point,
      tangent,
      right,
      halfWidth,
      flowSpeed,
      caveFactor,
      starlightFactor: starlightCave,
      rapidFactor,
      actIndex,
      actTitle,
      actSubtitle,
    };
  };

  // =========================================================================
  // 2. Procedural River Water Ribbon + Canyon Walls + Cave Roofs (Ultra-Low Draw Calls!)
  // =========================================================================
  const segs = 160;
  const across = 8;

  // 2A. Water Ribbon Geometry (1 Draw Call!)
  const waterPositions: number[] = [];
  const waterUvs: number[] = [];
  const waterCaveAttr: number[] = [];
  const waterStarAttr: number[] = [];
  const waterRapidAttr: number[] = [];
  const waterBankAttr: number[] = [];
  const waterIndices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const s = sampleAt(t);
    for (let j = 0; j <= across; j++) {
      const u = j / across; // 0..1 across river
      const side = (u - 0.5) * 2.0; // -1..+1
      const p = s.point.clone().addScaledVector(s.right, side * (s.halfWidth + 1.4));
      waterPositions.push(p.x, p.y, p.z);
      waterUvs.push(u, t);
      waterCaveAttr.push(s.caveFactor);
      waterStarAttr.push(s.starlightFactor);
      waterRapidAttr.push(s.rapidFactor);
      waterBankAttr.push(Math.abs(side));
    }
  }
  const stride = across + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < across; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + j + 1;
      const d = i * stride + j + 1;
      waterIndices.push(a, b, d, b, c, d);
    }
  }
  const waterGeo = new THREE.BufferGeometry();
  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(waterPositions, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(waterUvs, 2));
  waterGeo.setAttribute('aCave', new THREE.Float32BufferAttribute(waterCaveAttr, 1));
  waterGeo.setAttribute('aStarlight', new THREE.Float32BufferAttribute(waterStarAttr, 1));
  waterGeo.setAttribute('aRapid', new THREE.Float32BufferAttribute(waterRapidAttr, 1));
  waterGeo.setAttribute('aBankEdge', new THREE.Float32BufferAttribute(waterBankAttr, 1));
  waterGeo.setIndex(waterIndices);
  waterGeo.computeVertexNormals();

  const waterMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: RIVER_WATER_VERT,
    fragmentShader: RIVER_WATER_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.userData.visualRole = 'skip-enhancer';
  root.add(waterMesh);

  // 2B. Sculpted Karst Canyon Walls & Riverbed Basin (1 Draw Call with Vertex Colors!)
  // Cross-section profile from far left cliff rim -> left cliff wall -> riverbed -> right cliff wall -> right cliff rim
  const profileSamples = [
    { latMul: -2.4, yOff: 18.5, col: 0x3b7a57 }, // left mossy rim
    { latMul: -1.65, yOff: 13.5, col: 0x5c6f6c }, // upper karst rock
    { latMul: -1.16, yOff: 5.5, col: 0x50615f }, // mid cliff
    { latMul: -1.02, yOff: -1.8, col: 0x264442 }, // wet shoreline
    { latMul: 0.0, yOff: -2.6, col: 0x163235 }, // riverbed center
    { latMul: 1.02, yOff: -1.8, col: 0x264442 }, // right wet shoreline
    { latMul: 1.16, yOff: 5.5, col: 0x50615f }, // right mid cliff
    { latMul: 1.65, yOff: 13.5, col: 0x5c6f6c }, // right upper karst
    { latMul: 2.4, yOff: 18.5, col: 0x3b7a57 }, // right mossy rim
  ];

  const wallPos: number[] = [];
  const wallCol: number[] = [];
  const wallIdx: number[] = [];
  const pCols = profileSamples.length;
  const tmpColor = new THREE.Color();

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const s = sampleAt(t);
    for (let j = 0; j < pCols; j++) {
      const pr = profileSamples[j];
      // Leave launch pier right bank lower & open so players walk smoothly onto pier!
      let yExtra = pr.yOff;
      let lat = pr.latMul * s.halfWidth;
      if (t < 0.06 && pr.latMul > 0.8) {
        yExtra = Math.min(yExtra, 2.2);
      }
      // Leave plunge pool open toward overlook deck
      if (t > 0.88 && pr.latMul > 0.8) {
        yExtra = Math.min(yExtra, 12.0);
      }
      // Lower rim under Sky Bridge (z ~ -52, t ~ 0.16..0.24) so bridge deck sits cleanly above cliff shoulders
      if (t > 0.14 && t < 0.25 && Math.abs(pr.latMul) > 1.4) {
        yExtra = Math.min(yExtra, 12.5);
      }
      // Organic karst rock crag noise
      const crag =
        Math.sin(i * 0.45 + j * 1.9) * 1.35 + Math.cos(i * 0.9 - j * 2.3) * 0.75;
      if (Math.abs(pr.latMul) > 0.9) {
        lat += crag * 0.8;
        yExtra += Math.sin(i * 0.35 + j) * 1.4;
      }

      const p = s.point.clone().addScaledVector(s.right, lat);
      p.y += yExtra;
      wallPos.push(p.x, p.y, p.z);

      tmpColor.setHex(pr.col);
      // Tint cave walls darker & add Starlight Cave theatrical uplighting colors!
      if (s.caveFactor > 0.05) {
        tmpColor.lerp(new THREE.Color(0x1b232e), s.caveFactor * 0.72);
      }
      if (s.starlightFactor > 0.08 && Math.abs(pr.latMul) > 0.9) {
        const hueMix = 0.5 + 0.5 * Math.sin(i * 0.28 + j * 1.1);
        const uplight =
          hueMix < 0.35
            ? new THREE.Color(0x22d3ee)
            : hueMix < 0.7
              ? new THREE.Color(0xc026d3)
              : new THREE.Color(0xf97316);
        tmpColor.lerp(uplight, s.starlightFactor * 0.45);
      }
      wallCol.push(tmpColor.r, tmpColor.g, tmpColor.b);
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < pCols - 1; j++) {
      const a = i * pCols + j;
      const b = (i + 1) * pCols + j;
      const c = (i + 1) * pCols + j + 1;
      const d = i * pCols + j + 1;
      wallIdx.push(a, d, b, b, d, c);
    }
  }
  const wallGeo = new THREE.BufferGeometry();
  wallGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  wallGeo.setAttribute('color', new THREE.Float32BufferAttribute(wallCol, 3));
  wallGeo.setIndex(wallIdx);
  wallGeo.computeVertexNormals();

  const wallMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const wallMesh = new THREE.Mesh(wallGeo, wallMat);
  wallMesh.receiveShadow = true;
  wallMesh.userData.visualRole = 'skip-enhancer';
  root.add(wallMesh);

  // 2C. Vaulted Karst Cave Tunnel Shells for Act 2 (Welcome Cave) & Act 4 (Starlight Cave!)
  const buildCaveVault = (
    tStart: number,
    tEnd: number,
    vaultHeight: number,
    isStarlight: boolean
  ) => {
    const cSegs = 42;
    const arcSegs = 12;
    const cPos: number[] = [];
    const cCol: number[] = [];
    const cIdx: number[] = [];

    for (let i = 0; i <= cSegs; i++) {
      const u = i / cSegs;
      const t = THREE.MathUtils.lerp(tStart, tEnd, u);
      const s = sampleAt(t);
      const radiusX = s.halfWidth * 1.42;
      for (let j = 0; j <= arcSegs; j++) {
        const ang = (j / arcSegs) * Math.PI; // 0 (right) -> PI (left) over the top
        const lx = Math.cos(ang) * radiusX;
        const ly = Math.sin(ang) * vaultHeight;
        const crag = Math.sin(i * 0.7 + j * 1.6) * 0.95 + Math.cos(i * 1.3 - j * 2.1) * 0.55;
        const p = s.point.clone().addScaledVector(s.right, lx + crag * 0.45);
        p.y += ly + crag * 0.5 - 2.4;
        cPos.push(p.x, p.y, p.z);

        if (isStarlight) {
          // Deep starry indigo ceiling + glowing magenta/orange/cyan theatrical karst ribs (video 01:17!)
          const topness = Math.sin(ang);
          const col = new THREE.Color(0x0b1224);
          if (topness < 0.72) {
            const wave = Math.sin(i * 0.35 + (j > arcSegs / 2 ? 2.1 : 0));
            const tint =
              wave > 0.25
                ? new THREE.Color(0xd946ef)
                : wave < -0.25
                  ? new THREE.Color(0xf97316)
                  : new THREE.Color(0x0ea5e9);
            col.lerp(tint, (1.0 - topness) * 0.58);
          }
          cCol.push(col.r, col.g, col.b);
        } else {
          const col = new THREE.Color(0x1c2530).offsetHSL(0, 0, Math.sin(i + j) * 0.03);
          cCol.push(col.r, col.g, col.b);
        }
      }
    }
    const rStride = arcSegs + 1;
    for (let i = 0; i < cSegs; i++) {
      for (let j = 0; j < arcSegs; j++) {
        const a = i * rStride + j;
        const b = (i + 1) * rStride + j;
        const c = (i + 1) * rStride + j + 1;
        const d = i * rStride + j + 1;
        cIdx.push(a, b, d, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(cPos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cCol, 3));
    geo.setIndex(cIdx);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.05,
      emissive: isStarlight ? new THREE.Color(0x162244) : new THREE.Color(0x070c14),
      emissiveIntensity: isStarlight ? 0.85 : 0.35,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.userData.visualRole = 'skip-enhancer';
    root.add(mesh);

    // Sculpted Karst Ridge Cap positioned cleanly ABOVE the cave vault (never overhanging Sky Bridge or Plunge Pool!)
    const midS = sampleAt((tStart + tEnd) * 0.5);
    const outerPeak = new THREE.Mesh(
      new THREE.CylinderGeometry(7, isStarlight ? 17 : 15, 22, 9),
      styleUnifier.getToonMaterial(0x3a6e58)
    );
    outerPeak.position.set(midS.point.x, midS.point.y + vaultHeight + 10.5, midS.point.z);
    root.add(outerPeak);
  };

  buildCaveVault(0.24, 0.43, 13.5, false); // Act 2: Welcome Cave
  buildCaveVault(0.63, 0.86, 17.5, true); // Act 4: Starlight Cave (永夜星河溶洞!)

  // 2D. Glowing LED Cave Guide Strip (video 01:11!) + Illuminated Starlight Boardwalk (video 01:26!)
  const addCaveLedStrip = (tStart: number, tEnd: number, sideSign: number, colorHex: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 28; i++) {
      const s = sampleAt(THREE.MathUtils.lerp(tStart, tEnd, i / 28));
      const p = s.point.clone().addScaledVector(s.right, sideSign * (s.halfWidth * 0.92));
      p.y += 3.2 + Math.sin(i * 0.5) * 0.35;
      pts.push(p);
    }
    const stripCurve = new THREE.CatmullRomCurve3(pts);
    const stripMesh = new THREE.Mesh(
      new THREE.TubeGeometry(stripCurve, 36, 0.14, 6, false),
      new THREE.MeshBasicMaterial({ color: colorHex })
    );
    stripMesh.userData.visualRole = 'skip-enhancer';
    root.add(stripMesh);
  };
  addCaveLedStrip(0.245, 0.425, 1, 0x99f6e4);
  addCaveLedStrip(0.64, 0.85, -1, 0x38bdf8);
  addCaveLedStrip(0.64, 0.85, 1, 0xf472b6);

  // 2E. Instanced Stalactites hanging from both cave ceilings (1 Draw Call!)
  const stalGeo = new THREE.ConeGeometry(0.65, 3.6, 6);
  stalGeo.rotateX(Math.PI); // point downward!
  const stalMat = new THREE.MeshStandardMaterial({
    color: 0x7c8ea6,
    roughness: 0.72,
    metalness: 0.08,
    emissive: 0x1e293b,
    emissiveIntensity: 0.35,
  });
  const stalCount = 130;
  const stalInst = new THREE.InstancedMesh(stalGeo, stalMat, stalCount);
  stalInst.userData.visualRole = 'skip-enhancer';
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < stalCount; i++) {
    const inStar = i >= 55;
    const u = ((i * 19.37) % 100) / 100;
    const t = inStar
      ? THREE.MathUtils.lerp(0.645, 0.85, u)
      : THREE.MathUtils.lerp(0.25, 0.42, u);
    const s = sampleAt(t);
    const ang = 0.25 * Math.PI + (((i * 31.7) % 100) / 100) * 0.5 * Math.PI;
    const rx = Math.cos(ang) * s.halfWidth * 1.08;
    const ry = Math.sin(ang) * (inStar ? 16.2 : 12.4);
    const pos = s.point.clone().addScaledVector(s.right, rx);
    pos.y += ry - 1.5;
    dummy.position.copy(pos);
    const sc = 0.65 + ((i * 13) % 10) * 0.14;
    dummy.scale.set(sc * 0.85, sc * 1.4, sc * 0.85);
    dummy.rotation.set(0, (i * 1.3) % 6.28, 0);
    dummy.updateMatrix();
    stalInst.setMatrixAt(i, dummy.matrix);

    if (inStar) {
      const pick = i % 3;
      cTmp.setHex(pick === 0 ? 0x38bdf8 : pick === 1 ? 0xe879f9 : 0xfb923c);
    } else {
      cTmp.setHex(0x64748b);
    }
    stalInst.setColorAt(i, cTmp);
  }
  stalInst.instanceMatrix.needsUpdate = true;
  if (stalInst.instanceColor) stalInst.instanceColor.needsUpdate = true;
  root.add(stalInst);

  // =========================================================================
  // 3. 现实版「永夜星河」溶洞 — 1,500 Bioluminescent Starlight Particles + Glowing Water Column!
  // =========================================================================
  const starCount = 1500;
  const starPos = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starSize = new Float32Array(starCount);
  const starColor = new Float32Array(starCount * 3);
  const starPalette = [
    new THREE.Color(0x93c5fd),
    new THREE.Color(0x5eead4),
    new THREE.Color(0xfef08a),
    new THREE.Color(0xf0abfc),
    new THREE.Color(0xffffff),
  ];

  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    const t = THREE.MathUtils.lerp(0.64, 0.855, u);
    const s = sampleAt(t);
    const ang = 0.12 * Math.PI + Math.random() * 0.76 * Math.PI;
    const rx = Math.cos(ang) * s.halfWidth * (0.95 + Math.random() * 0.22);
    const ry = Math.sin(ang) * (14.5 + Math.random() * 2.2);
    const p = s.point.clone().addScaledVector(s.right, rx);
    p.y += ry - 1.1;
    starPos[i * 3] = p.x;
    starPos[i * 3 + 1] = p.y;
    starPos[i * 3 + 2] = p.z;
    starPhase[i] = Math.random() * 10;
    starSize[i] = 1.6 + Math.random() * 2.6;
    const sc = starPalette[i % starPalette.length];
    starColor[i * 3] = sc.r;
    starColor[i * 3 + 1] = sc.g;
    starColor[i * 3 + 2] = sc.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
  starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColor, 3));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: STARLIGHT_VERT,
    fragmentShader: STARLIGHT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.userData.visualRole = 'skip-enhancer';
  root.add(starPoints);

  // Luminous Subterranean Water Column pouring from ceiling (video 01:21!)
  const wfMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: WATERFALL_VERT,
    fragmentShader: WATERFALL_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const caveColSample = sampleAt(0.74);
  const caveWaterCol = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.05, 14.5, 12, 1, true), wfMat);
  const colPos = caveColSample.point.clone().addScaledVector(caveColSample.right, -5.2);
  caveWaterCol.position.set(colPos.x, colPos.y + 7.2, colPos.z);
  caveWaterCol.userData.visualRole = 'skip-enhancer';
  root.add(caveWaterCol);

  // =========================================================================
  // 4. Act 5: 128m 古龙山彩虹大瀑布 + Plunge Pool + Finish Wooden Pier (video 01:14 & 01:54!)
  // =========================================================================
  const endPoolCenter = new THREE.Vector3(114, -14.7, -166);
  const plungePool = new THREE.Mesh(new THREE.CylinderGeometry(28, 28, 0.25, 32), waterMat);
  plungePool.position.copy(endPoolCenter);
  plungePool.userData.visualRole = 'skip-enhancer';
  root.add(plungePool);

  // Sculpted Layered Karst Cliff Wall & Mossy Crown behind the Gulong Rainbow Waterfall
  const wfCliff = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 34, 72, 10),
    styleUnifier.getToonMaterial(0x4a5e5a)
  );
  wfCliff.scale.set(1.25, 1, 0.45);
  wfCliff.position.set(114, 19, -204);
  root.add(wfCliff);
  const wfCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 30, 12, 10),
    styleUnifier.getToonMaterial(0x2d6a4f)
  );
  wfCrown.scale.set(1.25, 1, 0.48);
  wfCrown.position.set(114, 56, -204);
  root.add(wfCrown);

  // Three-tiered soaring waterfall curtains (128m visual majesty!)
  const mainCurtain = new THREE.Mesh(new THREE.PlaneGeometry(16, 66), wfMat);
  mainCurtain.position.set(114, 18, -189.2);
  mainCurtain.userData.visualRole = 'skip-enhancer';
  root.add(mainCurtain);

  const leftCurtain = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 58), wfMat);
  leftCurtain.position.set(99, 14, -188.8);
  leftCurtain.userData.visualRole = 'skip-enhancer';
  root.add(leftCurtain);

  const rightCurtain = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 54), wfMat);
  rightCurtain.position.set(128, 12, -188.6);
  rightCurtain.userData.visualRole = 'skip-enhancer';
  root.add(rightCurtain);

  // Translucent 7-color Rainbow Arc spanning across the waterfall mist!
  const rainbowGeo = new THREE.PlaneGeometry(34, 7.5, 24, 2);
  const rbPos = rainbowGeo.attributes.position;
  for (let i = 0; i < rbPos.count; i++) {
    const x = rbPos.getX(i);
    const y = rbPos.getY(i);
    const normX = x / 17;
    const archY = Math.cos(normX * Math.PI * 0.5) * 14;
    rbPos.setY(i, y + archY);
  }
  const rainbowMat = new THREE.ShaderMaterial({
    vertexShader: WATERFALL_VERT,
    fragmentShader: RAINBOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const rainbowMesh = new THREE.Mesh(rainbowGeo, rainbowMat);
  rainbowMesh.position.set(114, -6, -182);
  rainbowMesh.userData.visualRole = 'skip-enhancer';
  root.add(rainbowMesh);

  // Cliff-side Red Carved Inscription "古龙山大瀑布" (video 01:54!)
  const plaqueTex = makeWaterfallPlaqueTexture();
  const plaqueMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 16.5),
    new THREE.MeshBasicMaterial({ map: plaqueTex, transparent: true, depthWrite: false })
  );
  plaqueMesh.position.set(137, 8, -188.2);
  plaqueMesh.userData.visualRole = 'skip-enhancer';
  root.add(plaqueMesh);

  // Rising Mist Clouds at Waterfall Base
  const mistPuffs: THREE.Mesh[] = [];
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xe0f7fa,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  for (let i = 0; i < 10; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(4.5 + (i % 3) * 1.8, 10, 8), mistMat);
    puff.position.set(96 + i * 4.1, -13.2 + (i % 2) * 1.8, -185 + (i % 3) * 2.2);
    puff.userData.baseY = puff.position.y;
    puff.userData.phase = i * 0.9;
    puff.userData.visualRole = 'skip-enhancer';
    root.add(puff);
    mistPuffs.push(puff);
  }

  // Finish Landing Wooden Pier at (+94, -14.2, -160) with shuttle interactable back to Hub/Launch!
  const finishPierMat = styleUnifier.getToonMaterial(0x9a6b3e);
  const finishPier = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 16), finishPierMat);
  finishPier.position.set(94, -14.3, -160);
  finishPier.receiveShadow = true;
  finishPier.userData.visualRole = 'pbr-wood-boardwalk';
  root.add(finishPier);
  physics.addStaticBox([94, -14.3, -160], [6, 0.25, 8]);
  ctx.registerBenchSeats('gl-finish-bench', '彩虹大瀑布终点观景椅', 92, -162, -13.55, 0, 3.0, 2, true);
  ctx.registerInteractable({
    id: 'gulong-finish-shuttle',
    kind: 'activity',
    label: '🚐 乘景区接驳车返回起漂码头 / 游客广场',
    sublabel: '古龙大瀑布终点接驳站',
    position: [92, -14.0, -155],
    radiusM: 5.5,
    payload: { gulongAction: 'shuttle-to-launch' },
  });

  // =========================================================================
  // 5. Interactive Rapids Gameplay Props: River Boulders, Rapid Boost Pads, Collectible Badges!
  // =========================================================================
  const obstacles: RiverObstacle[] = [];
  const obstacleDefs: Array<[number, number, number]> = [
    [0.11, -3.0, 1.55],
    [0.18, 2.8, 1.5],
    [0.31, -2.5, 1.4],
    [0.38, 3.1, 1.45],
    [0.47, -2.8, 1.65],
    [0.52, 2.9, 1.7],
    [0.57, -1.6, 1.6],
    [0.69, 3.6, 1.5],
    [0.77, -3.5, 1.5],
  ];
  const boulderMat = styleUnifier.getToonMaterial(0x526561);
  obstacleDefs.forEach(([t, lat, rad], idx) => {
    const s = sampleAt(t);
    const p = s.point.clone().addScaledVector(s.right, lat);
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rad, 1), boulderMat);
    rock.position.set(p.x, p.y + rad * 0.28, p.z);
    rock.scale.set(1.1, 0.78, 1.0);
    rock.castShadow = true;
    root.add(rock);
    obstacles.push({ id: `rock-${idx}`, t, lateralOffset: lat, radius: rad, position: p });
  });

  const boostPads: RiverBoostPad[] = [];
  const boostMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const boostDefs: Array<[number, number]> = [
    [0.15, 0.5],
    [0.45, 0.8],
    [0.54, -1.2],
    [0.61, 1.5],
  ];
  boostDefs.forEach(([t, lat], idx) => {
    const s = sampleAt(t);
    const p = s.point.clone().addScaledVector(s.right, lat);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 7.2), boostMat);
    pad.position.set(p.x, p.y + 0.12, p.z);
    pad.rotation.x = -Math.PI / 2;
    pad.rotation.z = -Math.atan2(s.tangent.x, s.tangent.z);
    pad.userData.visualRole = 'skip-enhancer';
    root.add(pad);
    boostPads.push({ id: `boost-${idx}`, t, lateralOffset: lat, radius: 2.8, position: p });
  });

  const badges: RiverBadge[] = [];
  const badgeGeo = new THREE.OctahedronGeometry(0.85, 0);
  const badgeMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.75,
    roughness: 0.2,
    metalness: 0.85,
  });
  const badgeDefs: Array<[number, number]> = [
    [0.08, 1.8],
    [0.16, -0.4],
    [0.29, 2.2],
    [0.36, -1.8],
    [0.46, 1.6],
    [0.53, -2.0],
    [0.59, 1.2],
    [0.71, -2.2],
    [0.76, 1.6],
    [0.82, 0.0],
  ];
  badgeDefs.forEach(([t, lat], idx) => {
    const s = sampleAt(t);
    const p = s.point.clone().addScaledVector(s.right, lat);
    p.y += 1.25;
    const mesh = new THREE.Mesh(badgeGeo, badgeMat);
    mesh.position.copy(p);
    mesh.userData.baseY = p.y;
    mesh.userData.visualRole = 'skip-enhancer';
    root.add(mesh);
    badges.push({ id: `badge-${idx}`, t, lateralOffset: lat, position: p, mesh, collected: false });
  });

  // Acoustic zones for AudioManager (river + 2 caves + waterfall!)
  const welcomeMid = sampleAt(0.33).point;
  const starMid = sampleAt(0.75).point;
  const acousticZones: AcousticZoneDef[] = [
    {
      id: 'gulong-emerald-river',
      kind: 'river',
      shape: 'box',
      center: [45, -10, -85],
      halfExtents: [85, 105],
      falloffM: 35,
      intensity: 1.0,
    },
    {
      id: 'gulong-welcome-cave',
      kind: 'cave',
      shape: 'sphere',
      center: [welcomeMid.x, welcomeMid.y, welcomeMid.z],
      radiusM: 22,
      falloffM: 14,
      intensity: 1.0,
    },
    {
      id: 'gulong-starlight-cave',
      kind: 'cave',
      shape: 'sphere',
      center: [starMid.x, starMid.y, starMid.z],
      radiusM: 28,
      falloffM: 16,
      intensity: 1.15,
    },
    {
      id: 'gulong-rainbow-waterfall',
      kind: 'waterfall',
      shape: 'sphere',
      center: [114, -14, -182],
      radiusM: 32,
      falloffM: 48,
      intensity: 1.2,
    },
  ];

  return {
    curve,
    totalLengthM,
    sampleAt,
    obstacles,
    boostPads,
    badges,
    acousticZones,
    resetBadges() {
      for (const b of badges) {
        b.collected = false;
        b.mesh.visible = true;
      }
    },
    update(dt: number, elapsed: number) {
      waterMat.uniforms.uTime.value = elapsed;
      wfMat.uniforms.uTime.value = elapsed;
      starMat.uniforms.uTime.value = elapsed;

      for (const b of badges) {
        if (!b.collected) {
          b.mesh.rotation.y += dt * 2.2;
          b.mesh.position.y = (b.mesh.userData.baseY as number) + Math.sin(elapsed * 2.8 + b.t * 20) * 0.28;
        }
      }
      for (const puff of mistPuffs) {
        const ph = (puff.userData.phase as number) ?? 0;
        const baseY = (puff.userData.baseY as number) ?? -13;
        puff.position.y = baseY + Math.sin(elapsed * 1.1 + ph) * 1.3;
        const s = 0.92 + Math.sin(elapsed * 0.8 + ph) * 0.14;
        puff.scale.setScalar(s);
      }
    },
    dispose() {
      plaqueTex.dispose();
    },
  };
}
