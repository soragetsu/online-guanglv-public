import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GUANGLV_PALETTE } from '../palette';
import type { StyleUnifier } from '../style-unifier';
import { patchStylizedPbrMaterial } from '../visual/stylized-pbr';

export interface KarstRingOptions {
  innerRadius?: number;
  outerRadius?: number;
  count?: number;
  seed?: number;
  /** Optional angular gaps (in radians) to keep highway corridors visually open. */
  clearAngles?: Array<{ angle: number; spread: number }>;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/**
 * Deterministic sculpted Guangxi Karst limestone pinnacle cluster (main tower + two asymmetric
 * shoulder ridges + stratified crag displacement + vertex-color limestone cliff vs moss canopy).
 * Completely eliminates smooth cartoon cones while remaining 1 Draw Call per depth band!
 */
function createSculptedKarstPeakGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const buildRidge = (
    topR: number,
    botR: number,
    h: number,
    ox: number,
    oz: number,
    radSegs: number,
    heightSegs: number,
    phase: number
  ) => {
    const g = new THREE.CylinderGeometry(topR, botR, h, radSegs, heightSegs, false);
    g.translate(0, h * 0.5, 0);
    const pos = g.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const t = THREE.MathUtils.clamp(y / Math.max(0.01, h), 0, 1);
      const ang = Math.atan2(z, x);

      // Vertical limestone flutings + asymmetric craggy shoulders
      const ridgeFlute =
        1.0 +
        0.24 * Math.sin(ang * 3.0 + phase) +
        0.14 * Math.cos(ang * 5.0 - phase * 1.4 + t * 2.2) +
        0.09 * Math.sin(ang * 7.0 + t * 5.5);

      // Authentic steep Karst tower profile: flared talus base -> steep cliff -> rounded dome crest
      const profile = t < 0.25 ? 1.12 - t * 0.45 : t > 0.84 ? 1.0 - Math.pow((t - 0.84) / 0.16, 1.8) * 0.55 : 1.0;
      const scaleXZ = ridgeFlute * profile;
      x *= scaleXZ;
      z *= scaleXZ;

      // Craggy summit contour undulation
      if (t > 0.72) {
        y += Math.sin(ang * 2.0 + phase) * 0.055 * h * ((t - 0.72) / 0.28);
      }

      pos.setXYZ(i, x + ox, y, z + oz);
    }

    const nonIdx = g.toNonIndexed();
    g.dispose();
    nonIdx.computeVertexNormals();

    // Add vertex colors: pale grey-jade limestone cliffs on steep sides, deep Qinglv moss on upper slopes
    const nPos = nonIdx.attributes.position;
    const nNorm = nonIdx.attributes.normal;
    const colors = new Float32Array(nPos.count * 3);
    const rockCol = new THREE.Color(0x6d7f7c);
    const mossDeep = new THREE.Color(0x2c6e5c);
    const mossLit = new THREE.Color(0x529b7a);
    const baseMist = new THREE.Color(0x3a6e66);
    const tmp = new THREE.Color();

    for (let i = 0; i < nPos.count; i++) {
      const py = nPos.getY(i);
      const ny = nNorm.getY(i);
      const t = THREE.MathUtils.clamp(py / Math.max(0.01, h), 0, 1);
      const slopeMoss = THREE.MathUtils.smoothstep(ny, 0.22, 0.72);
      tmp.copy(rockCol).lerp(mossDeep, slopeMoss * 0.78);
      tmp.lerp(mossLit, THREE.MathUtils.smoothstep(t, 0.45, 0.96) * 0.52);
      tmp.lerp(baseMist, (1.0 - THREE.MathUtils.smoothstep(t, 0.0, 0.28)) * 0.35);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return nonIdx;
  };

  parts.push(buildRidge(0.24, 0.96, 1.04, 0.0, 0.0, 12, 7, 0.4));
  parts.push(buildRidge(0.18, 0.70, 0.72, 0.56, 0.22, 10, 5, 2.1));
  parts.push(buildRidge(0.16, 0.62, 0.56, -0.48, -0.26, 9, 5, 4.3));

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  merged?.computeVertexNormals();
  return merged ?? new THREE.ConeGeometry(1, 1, 8);
}

/**
 * Generates an iconic Guangxi Qinglv Karst mountain horizon ring
 * with 3 atmospheric depth bands (only 3 Draw Calls for sculpted limestone crags!).
 */
export function createKarstMountainRing(
  unifier: StyleUnifier,
  options: KarstRingOptions = {}
): THREE.Group {
  const {
    innerRadius = 155,
    outerRadius = 245,
    count = 44,
    seed = 42,
    clearAngles = [],
  } = options;

  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'karst-mountain-ring';
  group.userData.perfRole = 'ambient';

  const geo = createSculptedKarstPeakGeometry();

  // Vertex-colored Stylized PBR karst bands (near emerald-crag -> mid jade -> far misty cyan)
  const makeBandMat = (tintHex: number, roughness: number) => {
    const mat = new THREE.MeshStandardMaterial({
      color: tintHex,
      vertexColors: true,
      roughness,
      metalness: 0.02,
      envMapIntensity: 0.72,
    });
    patchStylizedPbrMaterial(mat, { hueShiftStrength: 0.36, heightFog: true });
    return mat;
  };

  const nearMat = makeBandMat(0x9bc4b4, 0.88);
  const midMat = makeBandMat(0x96c2bd, 0.90);
  const farMat = makeBandMat(0xa5ced1, 0.92);

  const buckets: THREE.Matrix4[][] = [[], [], []];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.1;
    const isBlocked = clearAngles.some((c) => angleDiff(angle, c.angle) < c.spread);
    if (isBlocked) continue;

    const band = i % 3;
    const bandT = band === 0 ? rng() * 0.32 : band === 1 ? 0.32 + rng() * 0.36 : 0.68 + rng() * 0.32;
    const radius = innerRadius + (outerRadius - innerRadius) * bandT;

    const baseWidth = 24 + rng() * 28;
    const height = band === 2 ? 56 + rng() * 58 : band === 1 ? 40 + rng() * 44 : 28 + rng() * 34;

    dummy.position.set(Math.sin(angle) * radius, -2.0, Math.cos(angle) * radius);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(baseWidth, height, baseWidth * (0.82 + rng() * 0.38));
    dummy.updateMatrix();
    buckets[band].push(dummy.matrix.clone());
  }

  const mats = [nearMat, midMat, farMat];
  buckets.forEach((transforms, idx) => {
    if (transforms.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mats[idx], transforms.length);
    transforms.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.instanceMatrix.needsUpdate = true;
    inst.receiveShadow = true;
    group.add(inst);
  });

  return group;
}

/**
 * Instanced Subtropical Nanning Banyan / Camphor Shade Trees (南宁大榕树/香樟):
 * Flared buttress trunk + forked main limbs + multi-tier sculpted organic foliage clusters
 * with live subtropical Wind Sway Vertex Shader (only 2 Draw Calls for entire grove!).
 */
export function createInstancedTrees(
  unifier: StyleUnifier,
  positions: Array<[number, number, number]>,
  seed = 101
): THREE.Group {
  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'instanced-trees';
  group.userData.perfRole = 'foliage';

  if (positions.length === 0) return group;

  const isMobileLod = unifier.getQualityProfile().shaderLod === 'mobile';
  // Sculpted flaring banyan trunk + 3 structural main limbs
  const trunkParts: THREE.BufferGeometry[] = [];
  const mainBole = new THREE.CylinderGeometry(0.24, 0.48, 2.35, isMobileLod ? 6 : 8, isMobileLod ? 1 : 3);
  mainBole.translate(0, 1.15, 0);
  trunkParts.push(mainBole.toNonIndexed());
  mainBole.dispose();

  for (const [ang, tilt, len] of [
    [0.4, 0.42, 1.6],
    [2.5, 0.38, 1.5],
    [4.6, 0.45, 1.45],
  ]) {
    const limb = new THREE.CylinderGeometry(0.11, 0.21, len, isMobileLod ? 5 : 6);
    limb.translate(0, len * 0.5, 0);
    limb.rotateZ(tilt);
    limb.rotateY(ang);
    limb.translate(0, 1.95, 0);
    trunkParts.push(limb.toNonIndexed());
    limb.dispose();
  }
  const trunkGeo = mergeGeometries(trunkParts, false) ?? new THREE.CylinderGeometry(0.24, 0.42, 2.4, 7);
  for (const p of trunkParts) p.dispose();
  trunkGeo.computeVertexNormals();

  // Multi-lobe organic subtropical banyan canopy (adaptive subdivision for mobile-60!)
  const canopyParts: THREE.BufferGeometry[] = [];
  const lobes: Array<[number, number, number, number, number, number]> = [
    [0.0, 3.65, 0.0, 1.85, 1.25, 1.75],
    [1.15, 3.25, 0.45, 1.38, 0.98, 1.28],
    [-1.1, 3.32, -0.35, 1.42, 1.02, 1.35],
    [0.25, 3.18, -1.05, 1.28, 0.92, 1.25],
    [-0.15, 4.45, 0.2, 1.32, 0.95, 1.24],
  ];
  const lobeDetail = isMobileLod ? 0 : 1;
  for (const [lx, ly, lz, sx, sy, sz] of lobes) {
    const lobe = new THREE.IcosahedronGeometry(1.0, lobeDetail);
    const p = lobe.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const jitter = 0.88 + 0.22 * Math.sin(vx * 4.3 + vy * 3.1 + vz * 5.2);
      p.setXYZ(i, vx * sx * jitter + lx, vy * sy * jitter + ly, vz * sz * jitter + lz);
    }
    canopyParts.push(lobe.index ? lobe.toNonIndexed() : lobe.clone());
    lobe.dispose();
  }
  const crownGeo = mergeGeometries(canopyParts, false) ?? new THREE.DodecahedronGeometry(1.8, 1);
  for (const p of canopyParts) p.dispose();
  crownGeo.computeVertexNormals();

  const trunkMat = unifier.getStylizedPbrMaterial(0x6e4b34, {
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.65,
  });
  const crownMat = unifier.getStylizedPbrMaterial(0x368c60, {
    roughness: 0.76,
    metalness: 0.02,
    envMapIntensity: 0.78,
    hueShiftStrength: 0.38,
    windSway: { amplitude: 0.11, frequency: 1.5, baseHeight: 2.2 },
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, positions.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const colorVar = new THREE.Color();
  positions.forEach(([x, y, z], idx) => {
    const s = 0.86 + rng() * 0.54;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s * (0.94 + rng() * 0.16), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns.setMatrixAt(idx, dummy.matrix);

    // Subtle per-tree subtropical foliage tint variation (sunlit jade -> deep banyan green)
    colorVar.setHSL(0.39 + (rng() - 0.5) * 0.05, 0.42 + rng() * 0.12, 0.36 + rng() * 0.10);
    crowns.setColorAt(idx, colorVar);
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);
  return group;
}

/**
 * Iconic Nanning Royal Palm Trees (大王椰 / 棕榈树) lining Minzu Avenue & Yongjiang Riverfront!
 * Upgraded with ringed swollen concrete-grey lower bole, emerald crownshaft, and gracefully
 * arched drooping curved palm fronds + live subtropical Wind Sway Shader (only 2 Draw Calls!).
 */
export function createNanningPalmTrees(
  unifier: StyleUnifier,
  positions: Array<[number, number, number]>,
  seed = 303
): THREE.Group {
  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'nanning-royal-palms';
  group.userData.perfRole = 'foliage';
  if (positions.length === 0) return group;

  const isMobileLod = unifier.getQualityProfile().shaderLod === 'mobile';
  // Authentic Royal Palm (Roystonea regia) silhouette: flared root base -> subtly swollen mid-bole -> ringed upper trunk
  const trunkParts: THREE.BufferGeometry[] = [];
  const bole = new THREE.CylinderGeometry(0.24, 0.42, 6.4, isMobileLod ? 7 : 10, isMobileLod ? 5 : 12);
  bole.translate(0, 3.2, 0);
  const bPos = bole.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const t = y / 6.4;
    // Signature Royal Palm mid-height swelling + bark growth rings
    const swell = 1.0 + 0.16 * Math.sin(t * Math.PI) + 0.035 * Math.sin(t * 28.0);
    // Slight natural graceful curve
    const bendX = Math.sin(t * Math.PI * 0.85) * 0.14;
    bPos.setXYZ(i, x * swell + bendX, y, z * swell);
  }
  trunkParts.push(bole.toNonIndexed());
  bole.dispose();

  const shaft = new THREE.CylinderGeometry(0.21, 0.25, 1.45, isMobileLod ? 6 : 9);
  shaft.translate(0.06, 7.02, 0);
  trunkParts.push(shaft.toNonIndexed());
  shaft.dispose();

  const trunkGeo = mergeGeometries(trunkParts, false) ?? new THREE.CylinderGeometry(0.26, 0.4, 7.4, 7);
  for (const p of trunkParts) p.dispose();
  trunkGeo.computeVertexNormals();

  // Build gracefully arched drooping pinnate palm frond (adaptive segments per quality LOD)
  const buildArchedFrond = (
    length: number,
    width: number,
    archUp: number,
    droopTip: number,
    yaw: number,
    baseY: number
  ): THREE.BufferGeometry => {
    const segs = isMobileLod ? 3 : 5;
    const verts: number[] = [];
    const uvs: number[] = [];

    const sampleCenter = (t: number) => {
      const z = t * length;
      const y = baseY + Math.sin(t * Math.PI * 0.65) * archUp - Math.pow(t, 2.2) * droopTip;
      return { y, z };
    };

    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      lx * cosY + lz * sinY + 0.06,
      ly,
      -lx * sinY + lz * cosY,
    ];

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const c0 = sampleCenter(t0);
      const c1 = sampleCenter(t1);
      // Leaflets widen quickly then taper smoothly to a feather tip
      const w0 = width * Math.sin(Math.pow(t0, 0.65) * Math.PI);
      const w1 = width * Math.sin(Math.pow(t1, 0.65) * Math.PI);
      // V-shaped midrib fold for crisp sun/shadow contrast on every frond!
      const drop0 = w0 * 0.34;
      const drop1 = w1 * 0.34;

      const m0 = toWorld(0, c0.y, c0.z);
      const m1 = toWorld(0, c1.y, c1.z);
      const l0 = toWorld(-w0, c0.y - drop0, c0.z);
      const l1 = toWorld(-w1, c1.y - drop1, c1.z);
      const r0 = toWorld(w0, c0.y - drop0, c0.z);
      const r1 = toWorld(w1, c1.y - drop1, c1.z);

      // Left leaflet blade (double-sided visual via top & underside or DoubleSide material)
      verts.push(...m0, ...l0, ...l1, ...m0, ...l1, ...m1);
      // Right leaflet blade
      verts.push(...m0, ...m1, ...r1, ...m0, ...r1, ...r0);
      for (let k = 0; k < 12; k++) uvs.push(t0, 0.5);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  };

  const frondParts: THREE.BufferGeometry[] = [];
  // Lower sweeping outer ring (9 arched fronds)
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2;
    frondParts.push(buildArchedFrond(3.85, 0.72, 1.05, 1.85, ang, 7.62));
  }
  // Middle lush tier (6 gracefully lifted fronds)
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.35;
    frondParts.push(buildArchedFrond(3.1, 0.62, 1.55, 0.95, ang, 7.75));
  }
  // Upper crown young upright fronds (4 fronds)
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + 0.75;
    frondParts.push(buildArchedFrond(2.15, 0.45, 1.9, 0.3, ang, 7.82));
  }

  const crownGeo = mergeGeometries(frondParts, false) ?? new THREE.SphereGeometry(2.2, 8, 6);
  for (const p of frondParts) p.dispose();
  crownGeo.computeVertexNormals();

  const trunkMat = unifier.getStylizedPbrMaterial(0xbcb5a6, {
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.7,
  });
  const frondMat = unifier.getStylizedPbrMaterial(0x2f8a55, {
    roughness: 0.54,
    metalness: 0.04,
    envMapIntensity: 0.92,
    side: THREE.DoubleSide,
    hueShiftStrength: 0.36,
    windSway: { amplitude: 0.16, frequency: 1.85, baseHeight: 7.2 },
  });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, positions.length);
  const crowns = new THREE.InstancedMesh(crownGeo, frondMat, positions.length);
  trunks.castShadow = true;
  trunks.receiveShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const frondTint = new THREE.Color();
  positions.forEach(([x, y, z], idx) => {
    const s = 0.88 + rng() * 0.34;
    dummy.position.set(x, y, z);
    dummy.rotation.set((rng() - 0.5) * 0.04, rng() * Math.PI * 2, (rng() - 0.5) * 0.04);
    dummy.scale.set(s, s * (0.94 + rng() * 0.16), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    crowns.setMatrixAt(idx, dummy.matrix);

    frondTint.setHSL(0.38 + (rng() - 0.5) * 0.04, 0.48 + rng() * 0.12, 0.36 + rng() * 0.08);
    crowns.setColorAt(idx, frondTint);
  });

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);
  return group;
}

/**
 * Nanning Vibrant Bougainvillea Flower Beds (三角梅花境) for medians, plaza borders & bridges!
 * Only 2 InstancedMesh Draw Calls total (lush sculpted foliage + magenta/coral blossoms with breeze sway).
 */
export function createBougainvilleaBeds(
  unifier: StyleUnifier,
  positions: Array<[number, number, number]>,
  seed = 404
): THREE.Group {
  const rng = seededRandom(seed);
  const group = new THREE.Group();
  group.name = 'nanning-bougainvillea';
  group.userData.perfRole = 'foliage';
  if (positions.length === 0) return group;

  const isMobileLod = unifier.getQualityProfile().shaderLod === 'mobile';
  const flowerDetail = isMobileLod ? 0 : 1;

  const foliageParts: THREE.BufferGeometry[] = [];
  for (const [fx, fy, fz, sx, sy, sz] of [
    [0, 0.36, 0, 1.32, 0.62, 1.15],
    [0.52, 0.3, 0.24, 0.78, 0.48, 0.74],
    [-0.48, 0.32, -0.22, 0.82, 0.5, 0.76],
  ]) {
    const f = new THREE.IcosahedronGeometry(0.82, flowerDetail);
    f.scale(sx, sy, sz);
    f.translate(fx, fy, fz);
    foliageParts.push(f.index ? f.toNonIndexed() : f.clone());
    f.dispose();
  }
  const foliageGeo = mergeGeometries(foliageParts, false) ?? new THREE.DodecahedronGeometry(0.95, 1);
  for (const p of foliageParts) p.dispose();
  foliageGeo.computeVertexNormals();

  const blossomParts: THREE.BufferGeometry[] = [];
  for (const [bx, by, bz, r] of [
    [-0.52, 0.66, 0.28, 0.38],
    [0.48, 0.70, -0.18, 0.42],
    [0.05, 0.84, 0.14, 0.44],
    [-0.22, 0.60, -0.44, 0.36],
    [0.64, 0.52, 0.36, 0.30],
    [-0.64, 0.54, -0.06, 0.32],
  ]) {
    const b = new THREE.IcosahedronGeometry(r, flowerDetail);
    b.scale(1.15, 0.78, 1.1);
    b.translate(bx, by, bz);
    blossomParts.push(b.index ? b.toNonIndexed() : b.clone());
    b.dispose();
  }
  const blossomGeo = mergeGeometries(blossomParts, false) ?? new THREE.IcosahedronGeometry(0.6, 0);
  for (const p of blossomParts) p.dispose();
  blossomGeo.computeVertexNormals();

  const foliageMat = unifier.getStylizedPbrMaterial(GUANGLV_PALETTE.karstMid, {
    roughness: 0.76,
    windSway: { amplitude: 0.04, frequency: 2.1, baseHeight: 0.1 },
  });
  const blossomMat = unifier.getStylizedPbrMaterial(0xd92672, {
    roughness: 0.56,
    metalness: 0.02,
    envMapIntensity: 0.88,
    windSway: { amplitude: 0.05, frequency: 2.2, baseHeight: 0.2 },
  });

  const foliageInst = new THREE.InstancedMesh(foliageGeo, foliageMat, positions.length);
  const blossomInst = new THREE.InstancedMesh(blossomGeo, blossomMat, positions.length);
  foliageInst.castShadow = true;
  foliageInst.receiveShadow = true;
  blossomInst.castShadow = true;
  blossomInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const blossomTint = new THREE.Color();
  positions.forEach(([x, y, z], idx) => {
    const s = 0.85 + rng() * 0.4;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    foliageInst.setMatrixAt(idx, dummy.matrix);
    blossomInst.setMatrixAt(idx, dummy.matrix);

    blossomTint.setHSL(0.92 + (rng() - 0.5) * 0.05, 0.72 + rng() * 0.14, 0.48 + rng() * 0.08);
    blossomInst.setColorAt(idx, blossomTint);
  });

  foliageInst.instanceMatrix.needsUpdate = true;
  blossomInst.instanceMatrix.needsUpdate = true;
  if (blossomInst.instanceColor) blossomInst.instanceColor.needsUpdate = true;
  group.add(foliageInst, blossomInst);
  return group;
}
