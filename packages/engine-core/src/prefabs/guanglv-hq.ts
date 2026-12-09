import * as THREE from 'three';
import { CC0_ASSETS } from '../asset-kit';
import { GUANGLV_PALETTE } from '../palette';
import type { PhysicsWorld } from '../physics';
import type { StyleUnifier } from '../style-unifier';

function createGuanglvGlassFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Base sunlit airy teal-silver reflective glass (bright & crisp without envMap!)
    const bgGrad = ctx.createLinearGradient(0, 0, 0, 1024);
    bgGrad.addColorStop(0, '#c6dce8');
    bgGrad.addColorStop(0.45, '#99bacb');
    bgGrad.addColorStop(0.55, '#59828f');
    bgGrad.addColorStop(1, '#3d6b75');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, 1024, 1024);

    // Signature staggered pixel/checkerboard silver & teal-blue glass panes (faithful to real DJI HQ photo!)
    const cols = 32;
    const rows = 36;
    const cw = 1024 / cols;
    const rh = 1024 / rows;

    let seed = 42026;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let r = 0; r < rows; r++) {
      const upperHalf = r < 17;
      for (let c = 0; c < cols; c++) {
        const n = rand();
        const checker = (r + c) % 2 === 0;
        let fill: string;
        if (upperHalf) {
          if (checker && n > 0.2) {
            fill = n > 0.62 ? '#e2edf4' : '#bfd4e2';
          } else if (n > 0.7) {
            fill = '#eff6ff';
          } else {
            fill = '#7d9db0';
          }
        } else {
          if (n > 0.9) {
            fill = '#bae6fd';
          } else if (checker && n > 0.3) {
            fill = '#4c7b87';
          } else {
            fill = '#38626e';
          }
        }

        ctx.fillStyle = fill;
        ctx.fillRect(c * cw + 1.5, r * rh + 1.5, cw - 3, rh - 3);

        // Subtle sky reflection gradient streak inside each pane
        ctx.fillStyle = upperHalf ? 'rgba(255,255,255,0.12)' : 'rgba(148,210,224,0.08)';
        ctx.fillRect(c * cw + 2, r * rh + 2, cw - 4, rh * 0.32);
      }
    }

    // Crisp aluminum mullion grid
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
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

    // Mid-height dark architectural mechanical floor band (~54% height in real photo)
    const bandY = Math.round(1024 * 0.52);
    ctx.fillStyle = '#263038';
    ctx.fillRect(0, bandY, 1024, 24);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, bandY, 1024, 3);
    ctx.fillRect(0, bandY + 21, 1024, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  tex.needsUpdate = true;
  return tex;
}

function createGuanglvTopSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Official circular Guangxi Tourism Group emblem (blue circle, white border, emerald/white diamond-leaf)
    const cx = 148;
    const cy = 112;
    const r = 64;

    ctx.beginPath();
    ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#1d4ed8';
    ctx.fill();

    // Inner stylized diamond mountain-water mark
    ctx.beginPath();
    ctx.moveTo(cx, cy - 36);
    ctx.lineTo(cx + 34, cy);
    ctx.lineTo(cx, cy + 36);
    ctx.lineTo(cx - 34, cy);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(cx + 2, cy - 18);
    ctx.lineTo(cx + 22, cy + 4);
    ctx.lineTo(cx + 2, cy + 22);
    ctx.lineTo(cx - 14, cy + 4);
    ctx.closePath();
    ctx.fillStyle = '#10b981';
    ctx.fill();

    // Bold white-outlined royal-blue Chinese calligraphy signage: 广西旅发集团
    ctx.font = '900 108px "Microsoft YaHei", "PingFang SC", "SimHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText('广西旅发集团', 240, 116);

    ctx.fillStyle = '#1e40af';
    ctx.fillText('广西旅发集团', 240, 116);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSideTowerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Vertical warm beige stone fins alternating with dark sleek glass strips (faithful to DJI photo neighbors)
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 512, 512);
    const finCount = 16;
    const step = 512 / finCount;
    for (let i = 0; i < finCount; i++) {
      ctx.fillStyle = '#e7dec8';
      ctx.fillRect(i * step, 0, step * 0.42, 512);
      ctx.fillStyle = '#334155';
      for (let r = 0; r < 24; r++) {
        ctx.fillRect(i * step + step * 0.44, r * 21.3 + 2, step * 0.52, 16);
      }
    }
    // Dark crown band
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
 * Create the sculpted elliptical tower geometry with the real Guanglv HQ's slanted diagonal roof crown.
 */
function createSlantedEllipticalTowerGeo(
  radiusX: number,
  radiusZ: number,
  baseHeight: number,
  slopeDelta: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 36, 12, false);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i);
    const uy = pos.getY(i); // -0.5 .. +0.5
    const uz = pos.getZ(i);

    const x = ux * radiusX;
    const z = uz * radiusZ;
    const t = uy + 0.5; // 0 at ground, 1 at roof
    // Higher on right (+X), sweeping smoothly down toward left (-X), matching real DJI aerial!
    const roofH = baseHeight + (ux * 0.5 + 0.5) * slopeDelta;
    const y = t * roofH;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

export interface GuanglvHQBuildResult {
  group: THREE.Group;
  videoElement: HTMLVideoElement | null;
}

/**
 * Iconic Landmark Complex modeled directly from the real DJI aerial footage of
 * 广西旅发集团总部大楼 (Guangxi Tourism Group Headquarters):
 * - 62m curved slanted-crown checkerboard glass tower with illuminated "广西旅发集团" top signage
 * - 3-story right-side glass podium wing + curved porte-cochère entrance canopy
 * - Flanking modern vertical-fin CBD companion towers
 * - Landmark plaza giant LED screen playing the real DJI aerial video / HD poster
 */
export function createGuanglvHQComplex(
  styleUnifier: StyleUnifier,
  physics: PhysicsWorld,
  origin: [number, number, number] = [0, 0, -28]
): GuanglvHQBuildResult {
  const group = new THREE.Group();
  group.name = 'guanglv-hq-complex';
  group.position.set(origin[0], origin[1], origin[2]);

  const [ox, oy, oz] = origin;

  // 1. Sculpted Main Guanglv HQ Tower (Curved Elliptical Glass Curtain Wall + Slanted Crown)
  const towerGeo = createSlantedEllipticalTowerGeo(14.5, 9.2, 52, 11.5);
  const glassTex = createGuanglvGlassFacadeTexture();
  const towerMat = new THREE.MeshLambertMaterial({
    map: glassTex,
    emissive: new THREE.Color(0x3b6e82),
    emissiveIntensity: 0.22,
  });

  const mainTower = new THREE.Mesh(towerGeo, towerMat);
  mainTower.castShadow = true;
  mainTower.receiveShadow = true;
  group.add(mainTower);

  // Subtle architectural glass parapet rim & two rooftop maintenance davits (visible in DJI photo!)
  const darkMetalMat = styleUnifier.getToonMaterial(0x1e293b);
  const silverMetalMat = styleUnifier.getToonMaterial(0xcbd5e1);
  for (const [dx, dy] of [
    [-5.5, 56.2],
    [8.2, 61.5],
  ]) {
    const boom = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 0.45), silverMetalMat);
    boom.position.set(dx, dy + 1.2, 1.2);
    boom.rotation.z = 0.25;
    group.add(boom);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.32, 1.8, 6), darkMetalMat);
    mast.position.set(dx - 1.2, dy + 0.6, 1.2);
    group.add(mast);
  }

  // 2. Curved Illuminated Top Signage: "[Logo] 广西旅发集团" on Front (+Z) & Back (-Z) Facade
  const signTex = createGuanglvTopSignTexture();
  const signMat = new THREE.MeshBasicMaterial({
    map: signTex,
    transparent: true,
    side: THREE.DoubleSide,
  });

  // Curved arc hugging the elliptical front facade right below the slanted roof
  const signArcFront = new THREE.Mesh(
    new THREE.CylinderGeometry(14.95, 14.95, 4.8, 24, 1, true, -Math.PI * 0.28, Math.PI * 0.56),
    signMat
  );
  signArcFront.scale.set(1, 1, 9.65 / 14.95);
  signArcFront.position.set(0, 48.2, 0);
  group.add(signArcFront);

  // Physics collider for main HQ tower
  physics.addStaticBox([ox, oy + 28, oz], [14.5, 28, 9.2]);

  // 3. Ground-Level Curved Entrance Canopy (Porte-Cochère) + Lobby Glass + Lower Sign
  const canopyArc = new THREE.Mesh(
    new THREE.CylinderGeometry(16.6, 16.6, 0.55, 28, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
    darkMetalMat
  );
  canopyArc.scale.set(1, 1, 11.4 / 16.6);
  canopyArc.position.set(0, 5.4, 0.8);
  canopyArc.castShadow = true;
  group.add(canopyArc);

  const lowerSign = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.55), signMat);
  lowerSign.position.set(0, 6.55, 11.85);
  group.add(lowerSign);

  // Lobby glowing warm interior entrance
  const lobbyGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
  const lobbyDoor = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.4, 0.6), lobbyGlowMat);
  lobbyDoor.position.set(0, 2.2, 9.1);
  group.add(lobbyDoor);

  // 4. Right-Side 3-Story Glass Podium Wing (Faithful to DJI video right side!)
  const podiumGlassMat = new THREE.MeshLambertMaterial({
    map: glassTex,
    emissive: new THREE.Color(0x3b6e82),
    emissiveIntensity: 0.18,
  });
  const rightPodium = new THREE.Mesh(new THREE.BoxGeometry(22, 11.5, 15.5), podiumGlassMat);
  rightPodium.position.set(22, 5.75, 1.5);
  rightPodium.castShadow = true;
  rightPodium.receiveShadow = true;
  group.add(rightPodium);

  const podiumTrim = new THREE.Mesh(new THREE.BoxGeometry(22.4, 1.2, 15.9), silverMetalMat);
  podiumTrim.position.set(22, 11.8, 1.5);
  group.add(podiumTrim);
  physics.addStaticBox([ox + 22, oy + 6, oz + 1.5], [11, 6, 7.8]);

  // Left-side warm limestone cultural pavilion wing (matches left podium in DJI footage)
  const stoneMat = styleUnifier.getToonMaterial(0xe7dec8);
  const leftPodium = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 14), stoneMat);
  leftPodium.position.set(-21, 5, 1.2);
  leftPodium.castShadow = true;
  leftPodium.receiveShadow = true;
  group.add(leftPodium);
  physics.addStaticBox([ox - 21, oy + 5, oz + 1.2], [8, 5, 7]);

  // 5. Flanking Companion CBD Towers (Left & Right Vertical-Fin Office Towers from DJI footage)
  const sideTowerTex = createSideTowerTexture();
  const sideTowerMat = new THREE.MeshLambertMaterial({
    map: sideTowerTex,
    emissive: new THREE.Color(0x334155),
    emissiveIntensity: 0.12,
  });

  const leftCompanion = new THREE.Mesh(new THREE.BoxGeometry(18, 44, 18), sideTowerMat);
  leftCompanion.position.set(-44, 22, -6);
  leftCompanion.castShadow = true;
  leftCompanion.receiveShadow = true;
  group.add(leftCompanion);
  physics.addStaticBox([ox - 44, oy + 22, oz - 6], [9, 22, 9]);

  const rightCompanion = new THREE.Mesh(new THREE.BoxGeometry(20, 48, 20), sideTowerMat);
  rightCompanion.position.set(45, 24, -2);
  rightCompanion.castShadow = true;
  rightCompanion.receiveShadow = true;
  group.add(rightCompanion);
  physics.addStaticBox([ox + 45, oy + 24, oz - 2], [10, 24, 10]);

  // 6. Stepped Granite Forecourt Plaza Platform & Landscaped Shrubs
  const graniteMat = styleUnifier.getToonMaterial(0xdbe3ea);
  const forecourt = new THREE.Mesh(new THREE.BoxGeometry(92, 0.24, 34), graniteMat);
  forecourt.position.set(0, 0.12, 22);
  forecourt.receiveShadow = true;
  group.add(forecourt);

  const bushMat = styleUnifier.getToonMaterial(GUANGLV_PALETTE.karstLight);
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i) <= 1) continue; // Keep grand center walkway wide open
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(1.35, 1), bushMat);
    bush.position.set(i * 4.4, 1.15, 34.5);
    bush.scale.set(1, 0.85, 1);
    bush.castShadow = true;
    group.add(bush);
  }

  // 7. Giant Plaza Real-Footage Aerial Promo LED Screen (East of Forecourt, facing players!)
  const screenGroup = new THREE.Group();
  screenGroup.position.set(27, 0, 32);
  screenGroup.rotation.y = -Math.PI * 0.2;

  for (const lx of [-7.2, 7.2]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 7.5, 8), darkMetalMat);
    pillar.position.set(lx, 3.75, 0);
    pillar.castShadow = true;
    screenGroup.add(pillar);
  }
  const frame = new THREE.Mesh(new THREE.BoxGeometry(17.4, 10.2, 0.75), darkMetalMat);
  frame.position.set(0, 10.2, 0);
  frame.castShadow = true;
  screenGroup.add(frame);

  // Load real DJI aerial poster immediately, then upgrade seamlessly to looping MP4 video texture!
  const texLoader = new THREE.TextureLoader();
  const posterTex = texLoader.load(CC0_ASSETS.media.guanglvHqAerialImg);
  posterTex.colorSpace = THREE.SRGBColorSpace;
  const screenMat = new THREE.MeshBasicMaterial({ map: posterTex });

  let videoEl: HTMLVideoElement | null = null;
  if (typeof document !== 'undefined') {
    videoEl = document.createElement('video');
    videoEl.src = CC0_ASSETS.media.guanglvHqAerialClip;
    videoEl.crossOrigin = 'anonymous';
    videoEl.loop = true;
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.autoplay = true;

    videoEl.addEventListener(
      'canplay',
      () => {
        if (!videoEl) return;
        const vidTex = new THREE.VideoTexture(videoEl);
        vidTex.colorSpace = THREE.SRGBColorSpace;
        screenMat.map = vidTex;
        screenMat.needsUpdate = true;
        void videoEl.play().catch(() => {
          // Keep sharp aerial JPG poster if browser blocks autoplay
        });
      },
      { once: true }
    );
  }

  const screenFace = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 9.2), screenMat);
  screenFace.position.set(0, 10.2, 0.42);
  screenGroup.add(screenFace);

  // Gold header trim above screen
  const screenBadge = new THREE.Mesh(
    new THREE.BoxGeometry(6.8, 0.9, 0.3),
    styleUnifier.getToonMaterial(GUANGLV_PALETTE.brandGold)
  );
  screenBadge.position.set(0, 15.6, 0.15);
  screenGroup.add(screenBadge);

  group.add(screenGroup);
  physics.addStaticBox([ox + 27, oy + 4, oz + 32], [8.5, 4, 1.4], -Math.PI * 0.2);

  return { group, videoElement: videoEl };
}
