import * as THREE from 'three';
import { CC0_ASSETS } from '../asset-kit';
import { GeometryBatcher } from '../batching';
import { GUANGLV_PALETTE } from '../palette';
import type { PhysicsWorld } from '../physics';
import { createGranitePlazaTexture, createWaterRippleTexture } from '../procedural-textures';
import type { SpatialRegistry } from '../spatial-registry';
import type { StyleUnifier } from '../style-unifier';
import { patchStylizedPbrMaterial } from '../visual/stylized-pbr';

/**
 * Generates paired PBR Roughness + Normal maps for Guanglv HQ curtain wall:
 * mirror-smooth glass panes (roughness ~0.07) vs matte brushed aluminum mullions (roughness ~0.58)
 * with subtle beveled window recess normals for dramatic IBL sky reflections!
 */
function createGlassFacadePbrMaps(): {
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d');

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d');

  const cols = 32;
  const rows = 44;
  const cw = size / cols;
  const rh = size / rows;

  if (rCtx) {
    // Glossy glass base (roughness ~0.08 -> RGB ~22)
    rCtx.fillStyle = '#181818';
    rCtx.fillRect(0, 0, size, size);
    // Matte aluminum mullion grid (roughness ~0.62 -> RGB ~160)
    rCtx.strokeStyle = '#a0a0a0';
    rCtx.lineWidth = 2;
    for (let c = 0; c <= cols; c++) {
      rCtx.beginPath();
      rCtx.moveTo(c * cw, 0);
      rCtx.lineTo(c * cw, size);
      rCtx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      rCtx.beginPath();
      rCtx.moveTo(0, r * rh);
      rCtx.lineTo(size, r * rh);
      rCtx.stroke();
    }
    // Mechanical floor band (matte louver grille)
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, Math.round(size * 0.53), size, 12);
  }

  if (nCtx) {
    // Neutral flat OpenGL normal (128, 128, 255)
    nCtx.fillStyle = 'rgb(128, 128, 255)';
    nCtx.fillRect(0, 0, size, size);
    // Subtle raised bevel edges along mullions
    for (let c = 0; c < cols; c++) {
      nCtx.fillStyle = 'rgb(168, 128, 245)';
      nCtx.fillRect(c * cw, 0, 1.5, size);
      nCtx.fillStyle = 'rgb(88, 128, 245)';
      nCtx.fillRect((c + 1) * cw - 1.5, 0, 1.5, size);
    }
    for (let r = 0; r < rows; r++) {
      nCtx.fillStyle = 'rgb(128, 168, 245)';
      nCtx.fillRect(0, r * rh, size, 1.2);
    }
  }

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(2, 1);
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.ClampToEdgeWrapping;
  normalMap.repeat.set(2, 1);
  normalMap.anisotropy = 8;
  normalMap.needsUpdate = true;

  return { roughnessMap, normalMap };
}

function createGuanglvGlassFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich sunlit sky-to-emerald-teal gradient faithful to real DJI aerial photo
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 1024);
    bgGrad.addColorStop(0, '#c2dce9');
    bgGrad.addColorStop(0.36, '#8ab2c5');
    bgGrad.addColorStop(0.50, '#44727e');
    bgGrad.addColorStop(0.75, '#295761');
    bgGrad.addColorStop(1, '#1d444d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Signature staggered silver-blue upper checkerboard & deep reflective emerald lower panes
    const cols = 32;
    const rows = 44;
    const cw = 1024 / cols;
    const rh = 1024 / rows;

    let seed = 42026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let r = 0; r < rows; r++) {
      const upperHalf = r < 21;
      for (let c = 0; c < cols; c++) {
        const n = rand();
        const checker = (r + c) % 2 === 0;
        let fill: string;
        if (upperHalf) {
          if (checker && n > 0.18) {
            fill = n > 0.60 ? '#e5f0f7' : '#bcd5e4';
          } else if (n > 0.72) {
            fill = '#f0f7ff';
          } else {
            fill = '#6b94a8';
          }
        } else {
          if (n > 0.91) {
            fill = '#9ad8eb';
          } else if (checker && n > 0.25) {
            fill = '#386c78';
          } else {
            fill = '#244d57';
          }
        }

        ctx.fillStyle = fill;
        ctx.fillRect(c * cw + 1.5, r * rh + 1.5, cw - 3, rh - 3);

        // Diagonal subtle sky reflection sheen inside panes
        ctx.fillStyle = upperHalf ? 'rgba(255,255,255,0.16)' : 'rgba(125,211,252,0.09)';
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh * 0.34);
      }
    }

    // Subtle reflected skyline silhouette band across middle floors (authentic to real glass!)
    ctx.fillStyle = 'rgba(15, 38, 48, 0.24)';
    const reflHeights = [72, 110, 58, 134, 90, 64, 146, 82, 118, 66, 94, 128, 70, 88, 104, 62];
    const segW = 1024 / reflHeights.length;
    reflHeights.forEach((h, idx) => {
      ctx.fillRect(idx * segW + 2, 535 - h, segW - 6, h);
    });

    // Crisp aluminum curtain-wall mullion grid
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.52)';
    ctx.lineWidth = 2;
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 0);
      ctx.lineTo(c * cw, 1024);
      ctx.stroke();
    }
    for (let r = 0; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rh);
      ctx.lineTo(1024, r * rh);
      ctx.stroke();
    }

    // Mid-height dark architectural mechanical floor band (~53% height in DJI photo)
    const bandY = Math.round(1024 * 0.53);
    ctx.fillStyle = '#1f2b33';
    ctx.fillRect(0, bandY, 1024, 20);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, bandY, 1024, 3);
    ctx.fillRect(0, bandY + 17, 1024, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure black-backed sparse office window emissive map for Guanglv HQ main tower:
 * - Curtain-wall mullions, mechanical floor, and unlit glass are strictly #000000 (zero daytime bleed / yellow pillar bug!)
 * - ~31% individual office panes lit in realistic horizontal office suites (warm gold + crisp white LED mix)
 * - Subtle interior vertical ceiling-to-desk luminance gradient + restrained slanted-crown contour strip
 */
function createHqNightWindowEmissiveMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Strictly pitch-black background so only genuine lit office panes emit light at night
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 1024, 1024);

    const cols = 32;
    const rows = 44;
    const cw = 1024 / cols;
    const rh = 1024 / rows;

    let seed = 884217;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const mechRow = Math.round(rows * 0.53); // ~row 23 mechanical louver floor stays dark

    for (let r = 1; r < rows; r++) {
      if (r === mechRow || r === mechRow + 1) continue;

      // Build realistic office suites (contiguous 2-5 window runs) + scattered individual late offices
      const litMask = new Uint8Array(cols);
      const suiteCount = r <= 3 ? 3 : r >= rows - 3 ? 4 : 2 + Math.floor(rand() * 3);
      for (let s = 0; s < suiteCount; s++) {
        const startC = Math.floor(rand() * cols);
        const span = 2 + Math.floor(rand() * 3);
        for (let k = 0; k < span; k++) {
          if (rand() > 0.14) {
            litMask[(startC + k) % cols] = 1;
          }
        }
      }
      // Cap per-floor fill around 28%-35% while allowing occasional isolated desk lights
      for (let c = 0; c < cols; c++) {
        if (!litMask[c] && rand() > 0.91) {
          litMask[c] = 1;
        }
      }

      for (let c = 0; c < cols; c++) {
        if (!litMask[c]) continue;

        const toneRng = rand();
        const bright = 0.62 + rand() * 0.38;
        let topCol: string;
        let botCol: string;

        if (r >= rows - 2) {
          // Ground-adjacent atrium mezzanine: welcoming warm golden glow
          topCol = `rgba(255, 224, 162, ${(0.88 * bright).toFixed(2)})`;
          botCol = `rgba(214, 148, 72, ${(0.56 * bright).toFixed(2)})`;
        } else if (toneRng < 0.44) {
          // Warm golden-ivory executive / lounge lighting
          topCol = `rgba(255, 226, 168, ${(0.95 * bright).toFixed(2)})`;
          botCol = `rgba(222, 164, 88, ${(0.52 * bright).toFixed(2)})`;
        } else if (toneRng < 0.78) {
          // Clean neutral-warm modern office lighting
          topCol = `rgba(255, 242, 214, ${(0.92 * bright).toFixed(2)})`;
          botCol = `rgba(205, 184, 148, ${(0.48 * bright).toFixed(2)})`;
        } else {
          // Crisp cool-white LED office bays
          topCol = `rgba(218, 238, 255, ${(0.92 * bright).toFixed(2)})`;
          botCol = `rgba(148, 186, 224, ${(0.46 * bright).toFixed(2)})`;
        }

        const x = c * cw + 3.0;
        const y = r * rh + 3.0;
        const pw = cw - 6.0;
        const ph = rh - 6.0;
        const grad = ctx.createLinearGradient(x, y, x, y + ph);
        grad.addColorStop(0, topCol);
        grad.addColorStop(0.72, botCol);
        grad.addColorStop(1, 'rgba(30, 24, 18, 0.25)');
        ctx.fillStyle = grad;
        ctx.fillRect(x, y, pw, ph);

        // Occasional subtle interior blind/divider shadow inside a pane
        if (rand() > 0.68) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
          ctx.fillRect(x, y + ph * 0.68, pw, ph * 0.32);
        }
      }
    }

    // Restrained architectural sky-crown contour LED line right along the top crown rim
    const crownGrad = ctx.createLinearGradient(0, 2, 0, 12);
    crownGrad.addColorStop(0, 'rgba(255, 232, 184, 0.85)');
    crownGrad.addColorStop(0.55, 'rgba(255, 212, 138, 0.55)');
    crownGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = crownGrad;
    ctx.fillRect(0, 2, 1024, 10);

    // Re-stamp crisp pitch-black aluminum mullions over entire map so grid lines never bleed
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    for (let c = 0; c <= cols; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cw, 12);
      ctx.lineTo(c * cw, 1024);
      ctx.stroke();
    }
    for (let r = 1; r <= rows; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * rh);
      ctx.lineTo(1024, r * rh);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure black-backed warm architectural atrium emissive map for the ground lobby curtain wall.
 * Illuminates recessed ceiling coves & interior depth behind pitch-black vertical aluminum mullions.
 */
function createLobbyNightEmissiveMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 1024, 512);

    const cols = 8;
    const colW = 1024 / cols;
    for (let c = 0; c < cols; c++) {
      const bx = c * colW + 10;
      const bw = colW - 20;
      const cove = ctx.createLinearGradient(bx, 32, bx, 480);
      cove.addColorStop(0.0, 'rgba(255, 228, 168, 0.82)');
      cove.addColorStop(0.28, 'rgba(255, 206, 132, 0.56)');
      cove.addColorStop(0.68, 'rgba(218, 152, 84, 0.24)');
      cove.addColorStop(1.0, 'rgba(32, 22, 14, 0.08)');
      ctx.fillStyle = cove;
      ctx.fillRect(bx, 24, bw, 468);
    }

    // Dark interior structural columns & crisp sealed mullions stay unlit
    ctx.fillStyle = '#000000';
    for (let x = 90; x < 1024; x += 170) {
      ctx.fillRect(x, 60, 38, 452);
    }
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 12;
    for (let c = 0; c <= cols; c++) {
      const x = c * colW;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (const y of [18, 180, 345, 502]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure black-backed sparse office window emissive map for the flanking CBD companion towers.
 */
function createSideTowerNightEmissiveMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 512, 512);

    const finCount = 16;
    const step = 512 / finCount;
    let seed = 319421;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let r = 2; r < 24; r++) {
      const floorBias = rand() > 0.35 ? 0.34 : 0.16;
      for (let i = 0; i < finCount; i++) {
        if (rand() > floorBias) continue;
        const warm = rand() < 0.65;
        ctx.fillStyle = warm
          ? rand() < 0.5
            ? '#ffd996'
            : '#ffe8be'
          : '#d6ecff';
        ctx.fillRect(i * step + step * 0.46, r * 21.3 + 3, step * 0.48, 14);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft-Denial Closed Reflective Ground Lobby Curtain Wall:
 * Dark tinted reflective glass + faux parallax interior atrium depth behind sleek vertical mullions.
 * Communicates "grand architectural landmark — exterior view only" in 0.5s with zero misleading white hole!
 */
function createClosedLobbyCurtainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Deep reflective smoked teal-slate glass base
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#132d35');
    grad.addColorStop(0.45, '#1b404b');
    grad.addColorStop(0.72, '#10272f');
    grad.addColorStop(1, '#0c1c24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    // Subtle faux recessed interior atrium depth (dim distant columns + soft ceiling cove glow)
    const coveGrad = ctx.createRadialGradient(512, 130, 30, 512, 160, 420);
    coveGrad.addColorStop(0, 'rgba(253, 230, 138, 0.22)');
    coveGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.10)');
    coveGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = coveGrad;
    ctx.fillRect(0, 0, 1024, 512);

    // Distant interior structural columns (parallax depth cue behind tinted glass)
    ctx.fillStyle = 'rgba(12, 24, 32, 0.55)';
    for (let x = 90; x < 1024; x += 170) {
      ctx.fillRect(x, 60, 38, 452);
    }

    // Diagonal glass sky-reflection sheen stripes across closed panes
    ctx.save();
    ctx.fillStyle = 'rgba(203, 238, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(110, 0);
    ctx.lineTo(250, 0);
    ctx.lineTo(90, 512);
    ctx.lineTo(-40, 512);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(640, 0);
    ctx.lineTo(790, 0);
    ctx.lineTo(620, 512);
    ctx.lineTo(480, 512);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Heavy architectural aluminum curtain-wall mullions (clearly sealed glass bays)
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 8;
    const cols = 8;
    for (let c = 0; c <= cols; c++) {
      const x = (c * 1024) / cols;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 512);
      ctx.stroke();
    }
    for (const y of [18, 180, 345, 502]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Illuminated curved top signage using the genuine official Guanglv emblem (loaded asynchronously
 * from /assets/logos/guanglv-group.png with crisp vector match during initial frame).
 */
function createGuanglvTopSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 240;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const drawSign = (logoImg?: HTMLImageElement) => {
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const cx = 172;
    const cy = 120;
    const r = 74;

    // White backing halo so official blue/green emblem pops sharply against glass curtain wall
    ctx.beginPath();
    ctx.arc(cx, cy, r + 9, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    if (logoImg) {
      // Crop just the circular emblem (top 54% of guanglv-group.png) inside the white ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r + 2, 0, Math.PI * 2);
      ctx.clip();
      const srcH = Math.round(logoImg.naturalHeight * 0.56);
      const srcW = Math.round(logoImg.naturalWidth * 0.62);
      const sx = Math.round((logoImg.naturalWidth - srcW) * 0.5);
      ctx.drawImage(logoImg, sx, 0, srcW, srcH, cx - r - 4, cy - r - 4, (r + 4) * 2, (r + 4) * 2);
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#005fa8';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 42);
      ctx.lineTo(cx + 38, cy);
      ctx.lineTo(cx, cy + 42);
      ctx.lineTo(cx - 38, cy);
      ctx.closePath();
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 26);
      ctx.lineTo(cx + 24, cy - 2);
      ctx.lineTo(cx - 4, cy - 2);
      ctx.closePath();
      ctx.fillStyle = '#47a936';
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy + 26);
      ctx.lineTo(cx + 24, cy + 2);
      ctx.lineTo(cx - 4, cy + 2);
      ctx.closePath();
      ctx.fillStyle = '#00aeef';
      ctx.fill();
    }

    // Crisp white-outlined royal blue calligraphy signage matching the real HQ building
    ctx.font = '900 124px "Microsoft YaHei", "PingFang SC", "SimHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 18;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('广西旅发集团', 284, 124);

    ctx.fillStyle = '#154699';
    ctx.fillText('广西旅发集团', 284, 124);
    tex.needsUpdate = true;
  };

  drawSign();

  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => drawSign(img);
    img.src = CC0_ASSETS.logos.guanglvGroup;
  }

  return tex;
}

/**
 * Modern Architectural Brand Wall Texture for Left Cultural Pavilion Wing:
 * Loads real official sub-brand logos from /assets/logos/ onto a sleek warm-ivory & teal display wall!
 */
function createOfficialBrandWallTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const brandUrls = [
    { url: CC0_ASSETS.logos.baishawanColor, title: '广旅·白沙湾', darkCard: false },
    { url: CC0_ASSETS.logos.chengyangBazhai, title: '程阳八寨', darkCard: false },
    { url: CC0_ASSETS.logos.gulongshanTonglingMark, title: '古龙山通灵大峡谷', darkCard: false },
    { url: CC0_ASSETS.logos.maoershan, title: '猫儿山旅游', darkCard: false },
    { url: CC0_ASSETS.logos.nanningHotelXiaodulai, title: '南宁饭店·小嘟来', darkCard: true },
    { url: CC0_ASSETS.logos.danlushanCalligraphy, title: '丹炉山 1603', darkCard: false },
  ];

  const loadedImages: Array<HTMLImageElement | null> = brandUrls.map(() => null);

  const renderWall = () => {
    if (!ctx) return;
    // Deep architectural glass-slate backdrop with subtle gold header trim
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#13313a');
    bg.addColorStop(1, '#1d4652');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1024, 512);

    // Architectural top banner strip
    ctx.fillStyle = '#0f2930';
    ctx.fillRect(0, 0, 1024, 78);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 74, 1024, 4);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 32px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('广西旅游发展集团 · 旗下文旅品牌矩阵', 512, 39);

    // 3x2 grid of crisp backlit display cards carrying real official logos
    const cols = 3;
    const rows = 2;
    const padX = 28;
    const padY = 22;
    const startY = 98;
    const cardW = (1024 - padX * (cols + 1)) / cols;
    const cardH = (512 - startY - padY * (rows + 1)) / rows;

    brandUrls.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (cardW + padX);
      const y = startY + row * (cardH + padY);

      ctx.fillStyle = item.darkCard ? '#0f1f26' : '#fbfaf7';
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, cardH, 14);
      ctx.fill();
      ctx.strokeStyle = item.darkCard ? 'rgba(45,212,191,0.55)' : 'rgba(13,148,136,0.28)';
      ctx.lineWidth = 3;
      ctx.stroke();

      const img = loadedImages[idx];
      if (img && img.naturalWidth > 0) {
        const innerPad = 16;
        const maxW = cardW - innerPad * 2;
        const maxH = cardH - innerPad * 2;
        const ratio = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
        const dw = img.naturalWidth * ratio;
        const dh = img.naturalHeight * ratio;
        ctx.drawImage(img, x + (cardW - dw) * 0.5, y + (cardH - dh) * 0.5, dw, dh);
      } else {
        ctx.fillStyle = item.darkCard ? '#e2e8f0' : '#0f2926';
        ctx.font = '700 24px "Microsoft YaHei", sans-serif';
        ctx.fillText(item.title, x + cardW * 0.5, y + cardH * 0.5);
      }
    });

    tex.needsUpdate = true;
  };

  renderWall();

  if (typeof Image !== 'undefined') {
    brandUrls.forEach((item, idx) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        loadedImages[idx] = img;
        renderWall();
      };
      img.src = item.url;
    });
  }

  return tex;
}

function createSideTowerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 512);
    const finCount = 16;
    const step = 512 / finCount;
    for (let i = 0; i < finCount; i++) {
      ctx.fillStyle = '#e6dec9';
      ctx.fillRect(i * step, 0, step * 0.42, 512);
      ctx.fillStyle = '#334155';
      for (let r = 0; r < 24; r++) {
        ctx.fillRect(i * step + step * 0.44, r * 21.3 + 2, step * 0.52, 16);
      }
    }
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 512, 42);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Create the sculpted elliptical tower geometry with the real Guanglv HQ's tall proportions
 * (~96m–108m) and smooth slanted diagonal roof crown.
 */
function createSlantedEllipticalTowerGeo(
  radiusX: number,
  radiusZ: number,
  baseHeight: number,
  slopeDelta: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 36, 14, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i);
    const uz = pos.getZ(i);

    const x = ux * radiusX;
    const z = uz * radiusZ;
    const t = uy + 0.5;
    // Higher on right (+X), sweeping smoothly down toward left (-X)
    const roofH = baseHeight + (ux * 0.5 + 0.5) * slopeDelta;
    const y = t * roofH;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

function createCheckInTotemTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const draw = (logoImg?: HTMLImageElement) => {
    if (!ctx) return;
    const bg = ctx.createLinearGradient(0, 0, 0, 768);
    bg.addColorStop(0, '#0f3d42');
    bg.addColorStop(0.55, '#0d6b66');
    bg.addColorStop(1, '#092d34');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 768);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 18, 476, 732);

    // White medallion for crisp official Guanglv logo
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(76, 56, 360, 260, 24);
    ctx.fill();

    if (logoImg && logoImg.naturalWidth > 0) {
      const ratio = Math.min(310 / logoImg.naturalWidth, 220 / logoImg.naturalHeight);
      const dw = logoImg.naturalWidth * ratio;
      const dh = logoImg.naturalHeight * ratio;
      ctx.drawImage(logoImg, 256 - dw * 0.5, 186 - dh * 0.5, dw, dh);
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('广旅数字展厅', 256, 404);

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '700 26px "Microsoft YaHei", sans-serif';
    ctx.fillText('航拍风采 · 景区矩阵 · 探索盖章', 256, 466);

    // Prominent [F] action badge
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.roundRect(96, 550, 320, 96, 48);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 36px "Microsoft YaHei", sans-serif';
    ctx.fillText('按 [F] 打卡参观', 256, 598);

    tex.needsUpdate = true;
  };

  draw();
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => draw(img);
    img.src = CC0_ASSETS.logos.guanglvGroup;
  }
  return tex;
}

export interface GuanglvHQBuildResult {
  group: THREE.Group;
  videoElement: HTMLVideoElement | null;
  checkinBeacon: THREE.Object3D;
  checkinWorldPosition: [number, number, number];
  updateFlags: (elapsedSec: number) => void;
}

/**
 * Iconic Landmark Complex modeled directly from the real DJI aerial footage of
 * 广西旅发集团总部大楼 (Guangxi Tourism Group Headquarters):
 * - Towering 96m–108m sculpted slanted-crown glass skyscraper dominating the CBD skyline
 * - Soft-Denial closed dark reflective ground lobby curtain wall + cantilevered canopy (NO fake glowing doorway!)
 * - Left architectural glass & official sub-brand matrix pavilion wing (eliminates blank beige box!)
 * - Ceremonial stepped granite forecourt, mirror reflecting pool, symmetric flag阵 & landscaped terraces
 * - Externalized glowing「广旅数字展厅打卡柱」on the grand central axis for [F] exhibition + passport stamping
 * - Heavily batched via GeometryBatcher (~16–18 Draw Calls total for the entire landmark complex!)
 */
export function createGuanglvHQComplex(
  styleUnifier: StyleUnifier,
  physics: PhysicsWorld,
  origin: [number, number, number] = [0, 0, -44],
  spatial?: SpatialRegistry
): GuanglvHQBuildResult {
  const group = new THREE.Group();
  group.name = 'guanglv-hq-complex';
  group.userData.perfRole = 'hero';
  group.position.set(origin[0], origin[1], origin[2]);

  const [ox, oy, oz] = origin;
  const batcher = new GeometryBatcher();

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b2836,
    roughness: 0.34,
    metalness: 0.72,
    envMapIntensity: 1.15,
  });
  const silverMetalMat = new THREE.MeshStandardMaterial({
    color: 0xd4dde7,
    roughness: 0.24,
    metalness: 0.78,
    envMapIntensity: 1.35,
  });
  const goldMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold);
  const tealMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandTeal);
  const planterStoneMat = styleUnifier.getToonMaterial(0xd8d2c5);
  const bushMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.karstMid);
  const bushBrightMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.karstLight);

  // ===========================================================================
  // 1. Towering 96m–108m Sculpted Main Guanglv HQ Tower (PMREM HDRI Reflective Glass!)
  // ===========================================================================
  const towerGeo = createSlantedEllipticalTowerGeo(15.2, 9.4, 96, 12);
  const glassTex = createGuanglvGlassFacadeTexture();
  const hqNightWindowTex = createHqNightWindowEmissiveMap();
  const glassPbrMaps = createGlassFacadePbrMaps();
  const towerMat = new THREE.MeshPhysicalMaterial({
    map: glassTex,
    roughnessMap: glassPbrMaps.roughnessMap,
    normalMap: glassPbrMaps.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.92,
    metalness: 0.62,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.95,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: hqNightWindowTex,
    emissiveIntensity: 0.0,
  });
  patchStylizedPbrMaterial(towerMat, { hueShiftStrength: 0.14, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: towerMat,
    category: 'building-window',
    dayColor: 0x000000,
    sunsetColor: 0xffffff,
    dayIntensity: 0.0,
    sunsetIntensity: 1.55,
    phaseOffset: 0.42,
  });

  const mainTower = new THREE.Mesh(towerGeo, towerMat);
  mainTower.castShadow = true;
  mainTower.receiveShadow = true;
  group.add(mainTower);

  // Rooftop sky-crown trim & two authentic DJI rooftop maintenance davits (batched!)
  for (const [dx, dy] of [
    [-6.0, 100.2],
    [8.6, 106.0],
  ]) {
    const boomGeo = new THREE.BoxGeometry(4.6, 0.5, 0.5);
    batcher.add(boomGeo, silverMetalMat, { position: [dx, dy + 1.5, 1.2], rotation: [0, 0, 0.22] });
    boomGeo.dispose();
    batcher.addCylinder(0.28, 0.36, 2.2, 6, darkMetalMat, [dx - 1.3, dy + 0.8, 1.2]);
  }
  // Subtle right-edge architectural fin accent (visible on right side of real HQ tower)
  batcher.addBox(1.2, 104, 5.4, darkMetalMat, [15.4, 52, -1.2], { castShadow: true });

  // 2. Curved Illuminated Top Signage: "[官方徽标] 广西旅发集团" near top crown (y = 85.5m)
  const signTex = createGuanglvTopSignTexture();
  const signMat = new THREE.MeshBasicMaterial({
    map: signTex,
    transparent: true,
    side: THREE.DoubleSide,
  });

  const signArcFront = new THREE.Mesh(
    new THREE.CylinderGeometry(15.7, 15.7, 6.2, 26, 1, true, -Math.PI * 0.29, Math.PI * 0.58),
    signMat
  );
  signArcFront.scale.set(1, 1, 9.9 / 15.7);
  signArcFront.position.set(0, 85.5, 0);
  group.add(signArcFront);

  // Physics collider for main HQ tower
  physics.addStaticBox([ox, oy + 52, oz], [15.6, 52, 9.8]);

  // ===========================================================================
  // 3. Soft-Denial Closed Reflective Ground Lobby Curtain Wall + Cantilever Canopy
  //    (Physically shaded smoked glass — reflects real HDRI sky/sun without fake orange tint!)
  // ===========================================================================
  const lobbyCurtainTex = createClosedLobbyCurtainTexture();
  const lobbyNightEmissiveTex = createLobbyNightEmissiveMap();
  const closedLobbyMat = new THREE.MeshPhysicalMaterial({
    map: lobbyCurtainTex,
    roughness: 0.12,
    metalness: 0.56,
    clearcoat: 0.88,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.65,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: lobbyNightEmissiveTex,
    emissiveIntensity: 0.04,
  });
  patchStylizedPbrMaterial(closedLobbyMat, { hueShiftStrength: 0.14, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: closedLobbyMat,
    category: 'building-window',
    dayColor: 0x0b1f26,
    sunsetColor: 0xfff0d4,
    dayIntensity: 0.04,
    sunsetIntensity: 1.15,
    phaseOffset: 0.3,
  });
  const lobbyCurtain = new THREE.Mesh(
    new THREE.CylinderGeometry(15.45, 15.45, 7.6, 28, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
    closedLobbyMat
  );
  lobbyCurtain.scale.set(1, 1, 9.75 / 15.45);
  lobbyCurtain.position.set(0, 4.1, 0);
  group.add(lobbyCurtain);

  // Sleek dark-steel cantilevered curved entrance canopy (Porte-Cochère)
  const canopyGeo = new THREE.CylinderGeometry(
    17.4,
    17.4,
    0.58,
    28,
    1,
    false,
    -Math.PI * 0.37,
    Math.PI * 0.74
  );
  batcher.add(
    canopyGeo,
    darkMetalMat,
    { position: [0, 6.8, 0.8], scale: [1, 1, 11.8 / 17.4] },
    { cast: true, receive: true }
  );
  canopyGeo.dispose();

  // Slender architectural support columns flanking the canopy (visual + matching collider!)
  for (const cx of [-9.2, -4.4, 4.4, 9.2]) {
    batcher.addCylinder(0.26, 0.3, 6.4, 8, silverMetalMat, [cx, 3.5, 10.6], { castShadow: true });
    physics.addStaticCylinder([ox + cx, oy + 3.5, oz + 10.6], 3.2, 0.34);
    spatial?.registerBox(
      `hq-canopy-col-${cx}`,
      'qilou-column',
      [ox + cx, oy + 3.5, oz + 10.6],
      [0.68, 6.4, 0.68],
      { hasCollider: true, hardBlocker: true }
    );
  }

  // Refined prominent lower building crest above canopy (crisp & immediately readable from plaza!)
  const lowerSign = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 2.05), signMat);
  lowerSign.position.set(0, 8.2, 12.7);
  group.add(lowerSign);

  // ===========================================================================
  // 4. Right Glass Podium Wing & Left Architectural Official Brand-Wall Pavilion
  //    (Dedicated uniform smoked-teal architectural curtain wall — NO skyscraper gradient split
  //     and NO artificial orange tint across Day/Golden/Sunset!)
  // ===========================================================================
  const podiumGlassMat = new THREE.MeshPhysicalMaterial({
    map: lobbyCurtainTex,
    roughness: 0.14,
    metalness: 0.52,
    clearcoat: 0.86,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.6,
    emissive: new THREE.Color(0x0d242c),
    emissiveMap: lobbyNightEmissiveTex,
    emissiveIntensity: 0.04,
  });
  patchStylizedPbrMaterial(podiumGlassMat, { hueShiftStrength: 0.14, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: podiumGlassMat,
    category: 'building-window',
    dayColor: 0x0d242c,
    sunsetColor: 0xffe4b8,
    dayIntensity: 0.04,
    sunsetIntensity: 0.65,
    phaseOffset: 0.36,
  });
  batcher.addBox(22, 13.0, 15.5, podiumGlassMat, [23, 6.5, 1.5], { castShadow: true });
  batcher.addBox(22.6, 1.1, 16.1, silverMetalMat, [23, 13.2, 1.5], { castShadow: true });
  batcher.addBox(22.6, 0.55, 16.0, darkMetalMat, [23, 6.6, 1.5]);
  physics.addStaticBox([ox + 23, oy + 6.5, oz + 1.5], [11.2, 6.5, 7.9]);

  // Official white Guanglv logo mounted on right glass podium fascia
  const texLoader = new THREE.TextureLoader();
  const whiteLogoTex = texLoader.load(CC0_ASSETS.logos.guanglvGroupWhite);
  whiteLogoTex.colorSpace = THREE.SRGBColorSpace;
  const rightFasciaLogo = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 2.1),
    new THREE.MeshBasicMaterial({ map: whiteLogoTex, transparent: true })
  );
  rightFasciaLogo.position.set(23, 10.6, 9.45);
  group.add(rightFasciaLogo);

  // LEFT PAVILION: Modern dark-glass & mullion gallery wing with REAL Official Sub-Brand Wall!
  batcher.addBox(19, 12.2, 14.5, podiumGlassMat, [-22.5, 6.1, 1.4], { castShadow: true });

  // Architectural roof cornice, vertical aluminum fins recessed onto glass plane (z=8.65 -> front 8.79)
  // Cleanly separated (>= 0.30m) behind the foreground Brand Wall (z=9.09) to eliminate all Z-fighting!
  batcher.addBox(19.6, 1.1, 15.1, silverMetalMat, [-22.5, 12.4, 1.4], { castShadow: true });
  batcher.addBox(19.4, 0.6, 14.9, darkMetalMat, [-22.5, 1.0, 1.4]);
  for (let fx = -31; fx <= -14; fx += 3.4) {
    batcher.addBox(0.32, 11.4, 0.28, silverMetalMat, [fx, 6.2, 8.65]);
  }
  physics.addStaticBox([ox - 22.5, oy + 6.1, oz + 1.4], [9.6, 6.1, 7.6]);

  // Dedicated cantilevered dark-metal display backing frame + foreground Official Brand Matrix Wall
  batcher.addBox(17.1, 8.75, 0.14, darkMetalMat, [-22.5, 6.4, 9.01], { castShadow: true });
  const brandWallMat = new THREE.MeshBasicMaterial({ map: createOfficialBrandWallTexture() });
  const brandWall = new THREE.Mesh(new THREE.PlaneGeometry(16.6, 8.3), brandWallMat);
  brandWall.position.set(-22.5, 6.4, 9.10);
  group.add(brandWall);

  // ===========================================================================
  // 5. Flanking Companion CBD Towers (44m & 48m — batched into 1 Draw Call!)
  // ===========================================================================
  const sideTowerTex = createSideTowerTexture();
  const sideTowerNightTex = createSideTowerNightEmissiveMap();
  const sideTowerMat = new THREE.MeshStandardMaterial({
    map: sideTowerTex,
    roughness: 0.36,
    metalness: 0.32,
    envMapIntensity: 1.05,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: sideTowerNightTex,
    emissiveIntensity: 0.0,
  });
  patchStylizedPbrMaterial(sideTowerMat, { hueShiftStrength: 0.16, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: sideTowerMat,
    category: 'building-window',
    dayColor: 0x000000,
    sunsetColor: 0xffffff,
    dayIntensity: 0.0,
    sunsetIntensity: 1.35,
    phaseOffset: 0.58,
  });

  batcher.addBox(18, 44, 18, sideTowerMat, [-48, 22, -6], { castShadow: true });
  physics.addStaticBox([ox - 48, oy + 22, oz - 6], [9, 22, 9]);

  batcher.addBox(20, 48, 20, sideTowerMat, [49, 24, -2], { castShadow: true });
  physics.addStaticBox([ox + 49, oy + 24, oz - 2], [10, 24, 10]);

  // ===========================================================================
  // 6. Ceremonial Stepped Granite Forecourt, Mirror Reflecting Pool & Flag Array
  //    (Natural Soft-Denial spatial hierarchy welcoming players to the Check-In Pillar!)
  // ===========================================================================
  const graniteMat = new THREE.MeshLambertMaterial({
    map: createGranitePlazaTexture(14, 6),
  });
  // Three ceremonial granite terrace tiers rising gently toward the HQ building
  batcher.addBox(86, 0.24, 24, graniteMat, [0, 0.12, 18], { worldUvScale: 0.12 });
  batcher.addBox(58, 0.22, 14, graniteMat, [0, 0.34, 13.5], { worldUvScale: 0.12 });
  batcher.addBox(36, 0.22, 9, graniteMat, [0, 0.56, 10.5], { worldUvScale: 0.12 });

  // Matching physical colliders with smooth beveled riser ramps on south/east/west edges
  // bridging plaza(0.16)->tier1(0.24)->tier2(0.45)->tier3(0.67) with zero vertical snag lips!
  physics.addBeveledPlatform({
    position: [ox, oy + 0.12, oz + 18],
    halfExtents: [43, 0.12, 12],
    baseY: oy + 0.16,
    rampRunM: 1.15,
    sides: { south: true, east: true, west: true, north: false },
  });
  physics.addBeveledPlatform({
    position: [ox, oy + 0.34, oz + 13.5],
    halfExtents: [29, 0.11, 7],
    baseY: oy + 0.24,
    rampRunM: 1.35,
    sides: { south: true, east: true, west: true, north: false },
  });
  physics.addBeveledPlatform({
    position: [ox, oy + 0.56, oz + 10.5],
    halfExtents: [18, 0.11, 4.5],
    baseY: oy + 0.45,
    rampRunM: 1.35,
    sides: { south: true, east: true, west: true, north: false },
  });

  // Mirror reflecting cascade basin right in front of the lobby curtain wall (natural soft-denial!)
  batcher.addBox(20.6, 0.52, 5.2, planterStoneMat, [0, 0.72, 14.5], { castShadow: true });
  const poolWaterMat = new THREE.MeshStandardMaterial({
    map: createWaterRippleTexture(4, 2),
    roughness: 0.1,
    metalness: 0.35,
    envMapIntensity: 1.75,
    emissive: new THREE.Color(0x0284c7),
    emissiveIntensity: 0.18,
  });
  const reflectingPool = new THREE.Mesh(new THREE.PlaneGeometry(19.4, 4.1), poolWaterMat);
  reflectingPool.rotation.x = -Math.PI / 2;
  reflectingPool.position.set(0, 1.0, 14.5);
  group.add(reflectingPool);
  // Subtle collider around reflecting pool so players walk around/stop cleanly at the pillar
  physics.addStaticBox([ox, oy + 0.9, oz + 14.5], [10.4, 0.9, 2.7]);

  // Symmetric Ceremonial Flagpole Array (3 Left + 3 Right) with animated wind-flutter InstancedMesh (1 DC!)
  const flagGeo = new THREE.BoxGeometry(2.2, 1.35, 0.08);
  flagGeo.translate(1.12, 0, 0); // Pivot cleanly at flagpole mast
  const flagMat = styleUnifier.getToonMaterial(0xffffff);
  const flagInst = new THREE.InstancedMesh(flagGeo, flagMat, 6);
  flagInst.castShadow = true;
  const flagPalette = [
    new THREE.Color(0xdc2626),
    new THREE.Color(GUANGLV_PALETTE.brandTeal),
    new THREE.Color(GUANGLV_PALETTE.brandGold),
  ];
  const flagAnchors: Array<{ fx: number; fy: number; fz: number; phase: number }> = [];
  const fDummy = new THREE.Object3D();
  let flagIdx = 0;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const fx = side * (14.5 + i * 3.4);
      const fz = 21.5 + i * 1.4;
      batcher.addCylinder(0.45, 0.55, 0.65, 8, planterStoneMat, [fx, 0.45, fz]);
      batcher.addCylinder(0.08, 0.12, 10.5, 6, silverMetalMat, [fx, 5.8, fz]);
      physics.addStaticCylinder([ox + fx, oy + 2.5, oz + fz], 2.5, 0.52);
      spatial?.registerBox(
        `hq-flagpole-${side}-${i}`,
        'flagpole',
        [ox + fx, oy + 2.5, oz + fz],
        [1.04, 5.0, 1.04],
        { hasCollider: true, hardBlocker: true }
      );
      flagAnchors.push({ fx, fy: 10.1, fz, phase: flagIdx * 0.95 });
      fDummy.position.set(fx, 10.1, fz);
      fDummy.rotation.set(0, 0, 0);
      fDummy.updateMatrix();
      flagInst.setMatrixAt(flagIdx, fDummy.matrix);
      flagInst.setColorAt(flagIdx, flagPalette[i % flagPalette.length]);
      flagIdx++;
    }
  }
  flagInst.instanceMatrix.needsUpdate = true;
  if (flagInst.instanceColor) flagInst.instanceColor.needsUpdate = true;
  group.add(flagInst);

  const updateFlags = (elapsedSec: number) => {
    for (let i = 0; i < flagAnchors.length; i++) {
      const a = flagAnchors[i];
      const waveYaw = Math.sin(elapsedSec * 2.8 + a.phase) * 0.18 + Math.sin(elapsedSec * 5.2 + a.phase) * 0.06;
      const waveRoll = Math.sin(elapsedSec * 3.4 + a.phase) * 0.04;
      fDummy.position.set(a.fx, a.fy, a.fz);
      fDummy.rotation.set(waveRoll, waveYaw, 0);
      fDummy.updateMatrix();
      flagInst.setMatrixAt(i, fDummy.matrix);
    }
    flagInst.instanceMatrix.needsUpdate = true;
  };

  // Sculpted Architectural Planter Boxes + Lush Layered Shrubbery (visual + matching colliders!)
  const bushGeo = new THREE.DodecahedronGeometry(1.05, 1);
  for (const px of [-28, -20, -13, 13, 20, 28]) {
    batcher.addBox(5.2, 0.72, 2.2, planterStoneMat, [px, 0.48, 25.5], { castShadow: true });
    physics.addStaticBox([ox + px, oy + 0.85, oz + 25.5], [2.65, 0.85, 1.15]);
    spatial?.registerBox(
      `hq-planter-${px}`,
      'planter',
      [ox + px, oy + 0.85, oz + 25.5],
      [5.3, 1.7, 2.3],
      { hasCollider: true, hardBlocker: true }
    );
    for (const dx of [-1.5, 0, 1.5]) {
      batcher.add(
        bushGeo,
        dx === 0 ? bushBrightMat : bushMat,
        { position: [px + dx, 1.25, 25.5], scale: [1.0, 0.78, 0.9] },
        { cast: true, receive: true }
      );
    }
  }
  bushGeo.dispose();

  // ===========================================================================
  // 7. Externalized Core Interaction: Glowing「广旅数字展厅打卡柱」on Grand Axis
  // ===========================================================================
  const pillarZ = 22.0; // world z = oz + 22 = -22 (on Tier 1 surface y=0.24!)
  const checkinWorldPosition: [number, number, number] = [ox, oy + 0.24, oz + pillarZ];

  // Totem sleek pedestal & brushed-metal frame (batched!)
  batcher.addBox(2.6, 0.32, 1.6, planterStoneMat, [0, 0.38, pillarZ], { castShadow: true });
  batcher.addBox(2.15, 3.6, 0.42, darkMetalMat, [0, 2.25, pillarZ], { castShadow: true });
  batcher.addBox(2.3, 0.18, 0.52, goldMat, [0, 4.12, pillarZ], { castShadow: true });

  // Glowing ground ring halo cleanly lifted above Tier 1 granite surface (y=0.265 > 0.24)
  const haloRing = new THREE.Mesh(
    new THREE.RingGeometry(1.75, 2.25, 32),
    new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  haloRing.rotation.x = -Math.PI / 2;
  haloRing.position.set(0, 0.265, pillarZ);
  group.add(haloRing);

  // Backlit official Guanglv Digital Exhibition Check-In Totem Face (front & back)
  const totemFaceMat = new THREE.MeshBasicMaterial({
    map: createCheckInTotemTexture(),
    side: THREE.DoubleSide,
  });
  const totemFront = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 2.88), totemFaceMat);
  totemFront.position.set(0, 2.32, pillarZ + 0.24);
  group.add(totemFront);

  // Floating rotating golden-teal beacon diamond above the check-in pillar (HDR emissive for Selective Bloom!)
  const checkinBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: new THREE.Color(0xffb830),
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.72,
  });
  styleUnifier.registerWarmMaterial({
    material: checkinBeaconMat,
    category: 'landmark-beacon',
    dayColor: 0xd97706,
    sunsetColor: 0xffc845,
    dayIntensity: 0.95,
    sunsetIntensity: 2.1,
  });
  const checkinBeacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), checkinBeaconMat);
  checkinBeacon.position.set(0, 4.95, pillarZ);
  group.add(checkinBeacon);
  physics.addStaticBox([ox, oy + 2.0, oz + pillarZ], [1.1, 2.0, 0.45]);

  // ===========================================================================
  // 8. Giant Plaza Real-Footage Aerial Promo LED Screen (East of Forecourt)
  // ===========================================================================
  const screenGroup = new THREE.Group();
  screenGroup.position.set(30, 0, 28);
  screenGroup.rotation.y = -Math.PI * 0.22;

  const screenYaw = -Math.PI * 0.22;
  const scCos = Math.cos(screenYaw);
  const scSin = Math.sin(screenYaw);
  for (const lx of [-7.2, 7.2]) {
    const legLocalX = 30 + lx * scCos;
    const legLocalZ = 28 - lx * scSin;
    batcher.addCylinder(0.42, 0.52, 7.5, 8, darkMetalMat, [
      legLocalX,
      3.75,
      legLocalZ,
    ]);
    // Exact per-leg collider ONLY — leaves 14.4m wide x 5.1m tall drive-through archway 100% open!
    physics.addStaticCylinder([ox + legLocalX, oy + 3.75, oz + legLocalZ], 3.75, 0.54);
    spatial?.registerBox(
      `hq-led-leg-${lx}`,
      'led-leg',
      [ox + legLocalX, oy + 3.75, oz + legLocalZ],
      [1.08, 7.5, 1.08],
      { hasCollider: true, hardBlocker: true }
    );
  }
  batcher.addBox(17.4, 10.2, 0.75, darkMetalMat, [30, 10.2, 28], {
    castShadow: true,
    rotationY: screenYaw,
  });
  batcher.addBox(6.8, 0.9, 0.3, goldMat, [30 + scSin * 0.15, 15.6, 28 + scCos * 0.15], {
    rotationY: screenYaw,
  });

  const posterTex = texLoader.load(CC0_ASSETS.media.guanglvHqAerialImg);
  posterTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshStandardMaterial({
    map: posterTex,
    emissive: new THREE.Color(0xffffff),
    emissiveMap: posterTex,
    emissiveIntensity: 0.78,
    roughness: 0.22,
    metalness: 0.1,
  });

  let videoEl: HTMLVideoElement | null = null;
  let disposedScreen = false;
  if (typeof document !== 'undefined' && styleUnifier.getQualityProfile().enableVideoTextures) {
    videoEl = document.createElement('video');
    videoEl.src = CC0_ASSETS.media.guanglvHqAerialClip;
    videoEl.crossOrigin = 'anonymous';
    videoEl.loop = true;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.autoplay = true;

    videoEl.addEventListener(
      'timeupdate',
      () => {
        if (disposedScreen || !videoEl || videoEl.currentTime < 0.08 || videoEl.readyState < 2) return;
        const vidTex = new THREE.VideoTexture(videoEl);
        vidTex.colorSpace = THREE.SRGBColorSpace;
        screenMat.map = vidTex;
        screenMat.emissiveMap = vidTex;
        screenMat.needsUpdate = true;
        posterTex.dispose();
      },
      { once: true }
    );
    void videoEl.play().catch(() => {
      // Keep crisp DJI aerial JPG poster cleanly when autoplay is paused/headless
    });
  }

  const screenFace = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 9.2), screenMat);
  screenFace.position.set(0, 10.2, 0.42);
  screenFace.userData.__onDispose = () => {
    disposedScreen = true;
    if (videoEl) {
      videoEl.pause();
      videoEl.removeAttribute('src');
      videoEl.load();
      videoEl = null;
    }
    posterTex.dispose();
  };
  screenGroup.add(screenFace);

  group.add(screenGroup);
  // Overhead collider ONLY for the elevated LED screen box (y = 5.1m..15.3m) — ZERO ground air-wall!
  physics.addStaticBox([ox + 30, oy + 10.2, oz + 28], [8.7, 5.1, 0.45], -Math.PI * 0.22);
  spatial?.registerBox(
    'hq-led-overhead-cabinet',
    'led-screen',
    [ox + 30, oy + 10.2, oz + 28],
    [17.4, 10.2, 1.4],
    { hasCollider: true, hardBlocker: true }
  );

  // Flush all batched HQ architectural trims, steps, planters, flags, canopy & totem frame!
  group.add(batcher.flush('hq-architectural-batched'));

  return { group, videoElement: videoEl, checkinBeacon, checkinWorldPosition, updateFlags };
}
