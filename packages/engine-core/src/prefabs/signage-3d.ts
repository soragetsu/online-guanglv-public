import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBatcher } from '../batching';
import type { StyleUnifier } from '../style-unifier';
import { patchStylizedPbrMaterial } from '../visual/stylized-pbr';

interface CarvedPlaqueSpec {
  id: string;
  position: [number, number, number];
  yaw: number;
  width: number;
  height: number;
  title: string;
  subtitle: string;
  theme: 'lacquer-red' | 'jade-teal' | 'ink-gold' | 'neon-amber';
  verticalHanging: {
    offsetSide: number;
    text: string;
    neonHex: string;
  };
}

const QILOU_PLAQUE_SPECS: CarvedPlaqueSpec[] = [
  {
    id: 'laoyoufen-hero',
    position: [142.92, 4.76, 8],
    yaw: Math.PI / 2,
    width: 4.8,
    height: 0.96,
    title: '老友粉',
    subtitle: '三街两巷 · 百年老字号',
    theme: 'lacquer-red',
    verticalHanging: { offsetSide: 0.88, text: '老友粉', neonHex: '#ff7a2e' },
  },
  {
    id: 'suanye-hero',
    position: [169.08, 4.76, 0],
    yaw: -Math.PI / 2,
    width: 4.8,
    height: 0.96,
    title: '八桂酸嘢',
    subtitle: '现拌青芒木瓜 · 邕城风味',
    theme: 'jade-teal',
    verticalHanging: { offsetSide: -0.88, text: '鲜酸嘢', neonHex: '#34d399' },
  },
  {
    id: 'liubao-tea',
    position: [142.92, 4.76, -32],
    yaw: Math.PI / 2,
    width: 4.8,
    height: 0.96,
    title: '六堡茗茶',
    subtitle: '非遗黑茶 · 骑楼茶寮',
    theme: 'ink-gold',
    verticalHanging: { offsetSide: 0.88, text: '六堡茶', neonHex: '#fbbf24' },
  },
  {
    id: 'sanjie-arch-sign',
    position: [142.92, 4.76, 24],
    yaw: Math.PI / 2,
    width: 4.9,
    height: 0.98,
    title: '三街两巷',
    subtitle: '南宁老城历史文化街区',
    theme: 'lacquer-red',
    verticalHanging: { offsetSide: 0.88, text: '邕城巷', neonHex: '#ff9f43' },
  },
  {
    id: 'guanglv-wenchuang',
    position: [169.08, 4.76, 16],
    yaw: -Math.PI / 2,
    width: 4.8,
    height: 0.96,
    title: '广旅文创馆',
    subtitle: '壮锦绣球 · 山水好礼',
    theme: 'jade-teal',
    verticalHanging: { offsetSide: -0.88, text: '广旅礼', neonHex: '#38bdf8' },
  },
  {
    id: 'nanning-hotel-bistro',
    position: [142.92, 4.76, -8],
    yaw: Math.PI / 2,
    width: 4.8,
    height: 0.96,
    title: '小嘟来茶点',
    subtitle: '南宁饭店 · 桂味早茶',
    theme: 'neon-amber',
    verticalHanging: { offsetSide: 0.88, text: '桂味轩', neonHex: '#f59e0b' },
  },
];

/**
 * Packs ALL 6 carved Lingnan lacquer timber plaques into a single 1024x1024 atlas (2 cols x 3 rows)
 * so all 6 plaques render in ONE single Draw Call!
 */
function createPlaqueAtlasTextures(): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const atlasW = 1024;
  const atlasH = 1024;
  const cols = 2;
  const rows = 3;
  const cw = atlasW / cols;
  const ch = atlasH / rows;

  const c = document.createElement('canvas');
  c.width = atlasW;
  c.height = atlasH;
  const ctx = c.getContext('2d');

  const ec = document.createElement('canvas');
  ec.width = atlasW;
  ec.height = atlasH;
  const ectx = ec.getContext('2d');
  if (ectx) {
    ectx.fillStyle = '#000000';
    ectx.fillRect(0, 0, atlasW, atlasH);
  }

  const palettes = {
    'lacquer-red': { bg0: '#4a0d0e', bg1: '#6e1416', gold: '#f3c969', sub: '#f5dec2' },
    'jade-teal': { bg0: '#0a2e30', bg1: '#124a4c', gold: '#ecd07c', sub: '#c8f0e6' },
    'ink-gold': { bg0: '#161b22', bg1: '#232b36', gold: '#f5cc66', sub: '#dbe7f0' },
    'neon-amber': { bg0: '#1b1424', bg1: '#2c1e3a', gold: '#ffcf6b', sub: '#ffdcb0' },
  };

  QILOU_PLAQUE_SPECS.forEach((spec, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const ox = col * cw;
    const oy = row * ch;
    const pal = palettes[spec.theme];

    if (ctx) {
      const grad = ctx.createLinearGradient(ox, oy, ox + cw, oy + ch);
      grad.addColorStop(0, pal.bg0);
      grad.addColorStop(0.5, pal.bg1);
      grad.addColorStop(1, pal.bg0);
      ctx.fillStyle = grad;
      ctx.fillRect(ox, oy, cw, ch);

      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      for (let y = 0; y < ch; y += 6) {
        ctx.fillRect(ox, oy + y, cw, 2);
      }

      ctx.strokeStyle = pal.gold;
      ctx.lineWidth = 5;
      ctx.strokeRect(ox + 12, oy + 14, cw - 24, ch - 28);
      ctx.lineWidth = 2;
      ctx.strokeRect(ox + 22, oy + 24, cw - 44, ch - 48);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 72px "STKaiti", "KaiTi", "Songti SC", "SimSun", serif';
      ctx.fillStyle = 'rgba(0,0,0,0.58)';
      ctx.fillText(spec.title, ox + cw * 0.5 + 3, oy + ch * 0.42 + 3);
      ctx.fillStyle = pal.gold;
      ctx.fillText(spec.title, ox + cw * 0.5, oy + ch * 0.42);

      ctx.font = '600 28px "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = pal.sub;
      ctx.fillText(spec.subtitle, ox + cw * 0.5, oy + ch * 0.74);
    }

    if (ectx) {
      ectx.strokeStyle = pal.gold;
      ectx.lineWidth = 3;
      ectx.strokeRect(ox + 12, oy + 14, cw - 24, ch - 28);
      ectx.textAlign = 'center';
      ectx.textBaseline = 'middle';
      ectx.font = '900 72px "STKaiti", "KaiTi", "Songti SC", "SimSun", serif';
      ectx.fillStyle = pal.gold;
      ectx.fillText(spec.title, ox + cw * 0.5, oy + ch * 0.42);
    }
  });

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 4;
  emissiveMap.needsUpdate = true;

  return { map, emissiveMap };
}

/**
 * Packs ALL 6 vertical hanging neon blade signs into ONE single 1024x512 atlas (6 cols x 1 row)
 * so all 12 blade faces render in ONE single Draw Call!
 */
function createNeonBladeAtlasTexture(): THREE.CanvasTexture {
  const atlasW = 1024;
  const atlasH = 512;
  const cols = 6;
  const cw = atlasW / cols;

  const c = document.createElement('canvas');
  c.width = atlasW;
  c.height = atlasH;
  const ctx = c.getContext('2d');

  if (ctx) {
    QILOU_PLAQUE_SPECS.forEach((spec, idx) => {
      const ox = idx * cw;
      const glowHex = spec.verticalHanging.neonHex;

      ctx.fillStyle = '#0e1522';
      ctx.fillRect(ox, 0, cw, atlasH);
      ctx.strokeStyle = glowHex;
      ctx.lineWidth = 7;
      ctx.strokeRect(ox + 10, 12, cw - 20, atlasH - 24);

      ctx.save();
      ctx.font = '900 76px "STKaiti", "KaiTi", "PingFang SC", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = glowHex;
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#fff9ec';
      const chars = Array.from(spec.verticalHanging.text);
      const step = (atlasH - 84) / Math.max(1, chars.length);
      chars.forEach((ch, ci) => {
        ctx.fillText(ch, ox + cw * 0.5, 42 + step * (ci + 0.5));
      });
      ctx.restore();
    });
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function remapPlaneUv(
  geo: THREE.PlaneGeometry,
  u0: number,
  v0: number,
  u1: number,
  v1: number
): void {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
  }
  uv.needsUpdate = true;
}

/**
 * Builds the Hero-Grade 3D Carved Timber Plaques & Wrought-Iron Hanging Neon Blade Signs
 * along Nanning's East Qilou Street ("三街两巷老友粉" Hero Shot ②!) —
 * Fully atlas-batched into just 5 Draw Calls total (3 frame buckets + 1 plaque atlas + 1 neon atlas)!
 */
export function createQilou3DSignageSuite(styleUnifier: StyleUnifier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'qilou-3d-carved-signage';

  const frameBatcher = new GeometryBatcher();
  const darkIronMat = styleUnifier.getStylizedPbrMaterial(0x1b2430, {
    roughness: 0.34,
    metalness: 0.78,
    envMapIntensity: 1.3,
  });
  const carvedWoodFrameMat = styleUnifier.getStylizedPbrMaterial(0x4c2815, {
    roughness: 0.58,
    metalness: 0.08,
    envMapIntensity: 0.85,
  });
  const goldTrimMat = styleUnifier.getStylizedPbrMaterial(0xe0a938, {
    roughness: 0.26,
    metalness: 0.82,
    envMapIntensity: 1.45,
  });

  const plaqueGeos: THREE.BufferGeometry[] = [];
  const neonGeos: THREE.BufferGeometry[] = [];

  QILOU_PLAQUE_SPECS.forEach((spec, idx) => {
    const [px, py, pz] = spec.position;

    // 3D beveled carved timber plaque casing (strictly y = 4.20..5.35, below 2F window sill y=5.39!)
    frameBatcher.addBox(spec.width + 0.24, spec.height + 0.16, 0.22, carvedWoodFrameMat, [px, py, pz], {
      rotationY: spec.yaw,
      castShadow: true,
    });
    frameBatcher.addBox(spec.width + 0.36, 0.09, 0.30, goldTrimMat, [px, py + spec.height * 0.5 + 0.09, pz], {
      rotationY: spec.yaw,
    });
    frameBatcher.addBox(spec.width + 0.34, 0.08, 0.28, darkIronMat, [px, py - spec.height * 0.5 - 0.08, pz], {
      rotationY: spec.yaw,
    });

    // Atlas-mapped horizontal carved plaque face
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const u0 = col * 0.5;
    const u1 = u0 + 0.5;
    // Canvas row 0 is top -> Three.js V = 1 - y
    const v1 = 1.0 - row / 3;
    const v0 = 1.0 - (row + 1) / 3;

    const pGeo = new THREE.PlaneGeometry(spec.width, spec.height);
    remapPlaneUv(pGeo, u0, v0, u1, v1);
    const outX = Math.sin(spec.yaw);
    const outZ = Math.cos(spec.yaw);
    pGeo.rotateY(spec.yaw);
    pGeo.translate(px + outX * 0.13, py, pz + outZ * 0.13);
    plaqueGeos.push(pGeo.toNonIndexed());
    pGeo.dispose();

    // Vertical wrought-iron hanging neon blade sign bolted directly onto the structural column pilaster (pz + 3.92)!
    const vh = spec.verticalHanging;
    const wallMountX = px - outX * 0.30; // anchors cleanly into the 2F structural pilaster
    const bladeX = px + vh.offsetSide;
    const bladeY = 5.60;
    const bladeZ = pz + 3.92;
    const bracketSpan = Math.abs(bladeX - wallMountX);

    frameBatcher.addBox(bracketSpan, 0.07, 0.07, darkIronMat, [
      (wallMountX + bladeX) * 0.5,
      bladeY + 0.96,
      bladeZ,
    ]);
    frameBatcher.addBox(bracketSpan, 0.07, 0.07, darkIronMat, [
      (wallMountX + bladeX) * 0.5,
      bladeY - 0.96,
      bladeZ,
    ]);
    frameBatcher.addBox(0.86, 2.24, 0.15, darkIronMat, [bladeX, bladeY, bladeZ], {
      castShadow: true,
    });

    const nu0 = idx / 6;
    const nu1 = (idx + 1) / 6;

    const bFront = new THREE.PlaneGeometry(0.76, 2.10);
    remapPlaneUv(bFront, nu0, 0, nu1, 1);
    bFront.translate(bladeX, bladeY, bladeZ + 0.09);
    neonGeos.push(bFront.toNonIndexed());
    bFront.dispose();

    const bBack = new THREE.PlaneGeometry(0.76, 2.10);
    remapPlaneUv(bBack, nu0, 0, nu1, 1);
    bBack.rotateY(Math.PI);
    bBack.translate(bladeX, bladeY, bladeZ - 0.09);
    neonGeos.push(bBack.toNonIndexed());
    bBack.dispose();
  });

  // 1 Draw Call for all 6 carved timber plaques!
  const { map: plaqueAtlas, emissiveMap: plaqueEmissive } = createPlaqueAtlasTextures();
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueAtlas,
    emissive: new THREE.Color(0xffdfa0),
    emissiveMap: plaqueEmissive,
    emissiveIntensity: 0.75,
    roughness: 0.32,
    metalness: 0.18,
    envMapIntensity: 1.1,
  });
  patchStylizedPbrMaterial(plaqueMat, { hueShiftStrength: 0.14, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: plaqueMat,
    category: 'neon-signage',
    dayColor: 0xffe4b5,
    sunsetColor: 0xffb84d,
    dayIntensity: 0.5,
    sunsetIntensity: 1.9,
  });
  const mergedPlaques = mergeGeometries(plaqueGeos, false);
  for (const g of plaqueGeos) g.dispose();
  if (mergedPlaques) {
    group.add(new THREE.Mesh(mergedPlaques, plaqueMat));
  }

  // 1 Draw Call for all 12 vertical glowing neon blade faces!
  const neonAtlas = createNeonBladeAtlasTexture();
  const neonMat = new THREE.MeshStandardMaterial({
    map: neonAtlas,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: neonAtlas,
    emissiveIntensity: 0.95,
    roughness: 0.25,
    metalness: 0.2,
  });
  patchStylizedPbrMaterial(neonMat, { hueShiftStrength: 0.1, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: neonMat,
    category: 'neon-signage',
    dayColor: 0xffffff,
    sunsetColor: 0xffecd2,
    dayIntensity: 0.65,
    sunsetIntensity: 2.2,
  });
  const mergedNeon = mergeGeometries(neonGeos, false);
  for (const g of neonGeos) g.dispose();
  if (mergedNeon) {
    group.add(new THREE.Mesh(mergedNeon, neonMat));
  }

  group.add(frameBatcher.flush('qilou-3d-plaque-frames'));
  return group;
}

/**
 * Generates an architectural brushed-metal & glass wayfinding totem face texture to replace
 * flat 2D bright-yellow-border signs (e.g., "广旅名车试驾广场" in Hero Shot ① & Diag Shot ⑥).
 */
export function createArchitecturalSignTexture(
  title: string,
  subtitle: string,
  accentHex = '#2dd4bf'
): THREE.CanvasTexture {
  const w = 1024;
  const h = 320;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f262e');
    bg.addColorStop(0.55, '#153842');
    bg.addColorStop(1, '#0b1c24');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = accentHex;
    ctx.fillRect(36, 48, 12, h - 96);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(0, 0, w, 5);
    ctx.fillStyle = 'rgba(245, 198, 96, 0.55)';
    ctx.fillRect(36, h - 18, w - 72, 3);

    ctx.fillStyle = 'rgba(255,255,255,0.045)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(w * 0.24, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 88px "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(title, 82, 126, w - 130);

    ctx.fillStyle = '#b9e6df';
    ctx.font = '500 38px "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
    ctx.fillText(subtitle, 84, 224, w - 130);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
