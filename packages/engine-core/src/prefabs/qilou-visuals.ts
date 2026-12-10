import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBatcher } from '../batching';
import type { StyleUnifier } from '../style-unifier';
import { getPbrTextureSet } from '../visual/pbr-texture-sets';
import { patchStylizedPbrMaterial } from '../visual/stylized-pbr';

const QILOU_BLOCKS = [
  { id: 'north', zStart: -116, zEnd: 44, bayCount: 20 },
  { id: 'mid', zStart: 88, zEnd: 144, bayCount: 7 },
  { id: 'south', zStart: 188, zEnd: 244, bayCount: 7 },
] as const;

const BAY_SIZE = 8.0;

/**
 * Exact (side, bayZMid) bays occupied by hero 3D carved timber plaques (`signage-3d.ts`),
 * where the plaque fascia replaces the 2F balcony balustrade to prevent ANY railing/plaque clipping.
 */
const HERO_PLAQUE_BAY_KEYS = new Set<string>([
  '-1:8',   // 老友粉
  '1:0',    // 八桂酸嘢
  '-1:-32', // 六堡茗茶
  '-1:24',  // 三街两巷
  '1:16',   // 广旅文创馆
  '-1:-8',  // 小嘟来茶点
]);

/**
 * Creates a sculpted semicircular Lingnan Qilou colonnade arch spandrel spanning an 8m bay
 * along local Z (`z ∈ [-3.64, +3.64]`), extruded along local X (`depth = 0.60m + 0.02m bevel = 0.64m`,
 * flush with columns) and stopping strictly at `y = 3.12 + 0.84 = 3.96m` RIGHT UNDERNEATH the
 * timber arcade fascia beam (`y ∈ [3.96, 4.38]`) — ZERO Z-fighting across the entire arcade!
 */
function createQilouArchSpandrelGeometry(): THREE.BufferGeometry {
  const halfSpan = 3.64;
  const archH = 0.84;
  const archR = 3.22;
  const shape = new THREE.Shape();
  // Outer top rectangle corners (u = Z along street, v = Y height)
  shape.moveTo(-halfSpan, archH);
  shape.lineTo(halfSpan, archH);
  shape.lineTo(halfSpan, 0);
  shape.lineTo(archR, 0);

  // Smooth elliptical Lingnan arch soffit curve from +archR to -archR
  const segs = 14;
  for (let i = 0; i <= segs; i++) {
    const theta = (i / segs) * Math.PI;
    const u = Math.cos(theta) * archR;
    const v = Math.sin(theta) * 0.66;
    shape.lineTo(u, v);
  }
  shape.lineTo(-halfSpan, 0);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.60,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 1,
    curveSegments: 12,
  });
  // Center depth along Z then rotate Y so span runs along world Z and thickness along world X
  extrude.translate(0, 0, -0.30);
  extrude.rotateY(Math.PI / 2);
  extrude.computeVertexNormals();
  return extrude;
}

/**
 * Creates a sculpted ribbed Lingnan red silk lantern with gold end-caps & swaying gold tassel
 * to replace plain spheres along the Qilou arcade!
 */
export function createSculptedLanternGeometries(): {
  bodyGeo: THREE.BufferGeometry;
  trimGeo: THREE.BufferGeometry;
} {
  // Ribbed ovoid silk lantern body
  const body = new THREE.SphereGeometry(0.28, 12, 8);
  const bPos = body.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    const ang = Math.atan2(z, x);
    const rib = 1.0 + 0.06 * Math.abs(Math.sin(ang * 6.0));
    bPos.setXYZ(i, x * rib, y * 1.24, z * rib);
  }
  body.computeVertexNormals();

  // Top & bottom ornate gold collars + hanging rod + slender gold tassel
  const trimParts: THREE.BufferGeometry[] = [];
  const topCap = new THREE.CylinderGeometry(0.11, 0.14, 0.07, 8);
  topCap.translate(0, 0.36, 0);
  trimParts.push(topCap.toNonIndexed());
  topCap.dispose();

  const botCap = new THREE.CylinderGeometry(0.14, 0.10, 0.07, 8);
  botCap.translate(0, -0.36, 0);
  trimParts.push(botCap.toNonIndexed());
  botCap.dispose();

  const rod = new THREE.CylinderGeometry(0.015, 0.015, 0.32, 5);
  rod.translate(0, 0.50, 0);
  trimParts.push(rod.toNonIndexed());
  rod.dispose();

  const tassel = new THREE.ConeGeometry(0.045, 0.28, 6);
  tassel.translate(0, -0.52, 0);
  trimParts.push(tassel.toNonIndexed());
  tassel.dispose();

  const trimGeo = mergeGeometries(trimParts, false) ?? new THREE.CylinderGeometry(0.1, 0.1, 0.06, 6);
  for (const p of trimParts) p.dispose();
  trimGeo.computeVertexNormals();

  return { bodyGeo: body, trimGeo };
}

/**
 * Builds the Hero-Grade Lingnan Qilou Architectural Enrichment Layer for Nanning "三街两巷":
 * - True curved Lingnan colonnade arches (真实弧形券拱) & sculpted capitals/keystones
 * - Molded eaves, stepped cornices & hollow carved 2F balcony balustrades (檐口线脚 + 镂空栏杆)
 * - Recessed Manchurian stained-glass window frames & wooden louver shutters (满洲窗/木格百叶)
 * - Sculpted ribbed silk lanterns with golden end-caps & HDR emissive warm glow (triggers Selective Bloom!)
 * All heavily batched into ~6 Draw Calls total & strictly aligned to the existing building envelope
 * (ZERO collision or SpatialAudit interference with M2!).
 */
export function createLingnanQilouDetailLayer(styleUnifier: StyleUnifier): THREE.Group {
  const group = new THREE.Group();
  group.name = 'lingnan-qilou-architectural-details';

  const plasterSet = getPbrTextureSet('plaster_qilou', 1, 1);
  const archPlasterMat = new THREE.MeshStandardMaterial({
    color: 0xf4e8d2,
    map: plasterSet.map,
    normalMap: plasterSet.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    aoMap: plasterSet.armMap,
    aoMapIntensity: 0.45,
    roughnessMap: plasterSet.armMap,
    roughness: 0.86,
    metalness: 0.02,
    envMapIntensity: 0.78,
  });
  patchStylizedPbrMaterial(archPlasterMat, {
    hueShiftStrength: 0.30,
    heightFog: true,
    macroVariation: 'plaster',
  });

  const moldedCorniceMat = new THREE.MeshStandardMaterial({
    color: 0xdcc8a6,
    map: plasterSet.map,
    normalMap: plasterSet.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughness: 0.82,
    metalness: 0.03,
    envMapIntensity: 0.82,
  });
  patchStylizedPbrMaterial(moldedCorniceMat, { hueShiftStrength: 0.28, heightFog: true });

  const carvedTimberMat = styleUnifier.getStylizedPbrMaterial(0x5c341d, {
    roughness: 0.64,
    metalness: 0.06,
    envMapIntensity: 0.85,
  });
  const glazedTileMat = styleUnifier.getStylizedPbrMaterial(0x1f4c55, {
    roughness: 0.28,
    metalness: 0.16,
    envMapIntensity: 1.28,
  });
  const wroughtIronMat = styleUnifier.getStylizedPbrMaterial(0x1d2733, {
    roughness: 0.36,
    metalness: 0.76,
    envMapIntensity: 1.25,
  });
  const brassGoldMat = styleUnifier.getStylizedPbrMaterial(0xd99b26, {
    roughness: 0.28,
    metalness: 0.78,
    envMapIntensity: 1.45,
  });
  const stainedBlueGlass = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    roughness: 0.16,
    metalness: 0.18,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    envMapIntensity: 1.35,
  });
  patchStylizedPbrMaterial(stainedBlueGlass, { hueShiftStrength: 0.15, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: stainedBlueGlass,
    category: 'building-window',
    dayColor: 0x000000,
    sunsetColor: 0x38bdf8,
    dayIntensity: 0.0,
    sunsetIntensity: 0.95,
  });

  const stainedAmberGlass = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.18,
    metalness: 0.15,
    emissive: new THREE.Color(0x000000),
    emissiveIntensity: 0.0,
    envMapIntensity: 1.35,
  });
  patchStylizedPbrMaterial(stainedAmberGlass, { hueShiftStrength: 0.15, heightFog: true });
  styleUnifier.registerWarmMaterial({
    material: stainedAmberGlass,
    category: 'building-window',
    dayColor: 0x000000,
    sunsetColor: 0xffa62b,
    dayIntensity: 0.0,
    sunsetIntensity: 1.45,
  });

  const batcher = new GeometryBatcher();
  const archGeo = createQilouArchSpandrelGeometry();

  const lanternPositions: Array<[number, number, number]> = [];

  for (const blk of QILOU_BLOCKS) {
    const segLen = blk.zEnd - blk.zStart;
    const zMid = (blk.zStart + blk.zEnd) * 0.5;

    for (const side of [-1, 1] as const) {
      const colX = side === -1 ? 142.2 : 169.8;
      const outDir = side === -1 ? 1 : -1; // points toward the street center (x=156)

      // Continuous molded 2F stringcourse cornice ledge & under-eave timber bracket rail
      batcher.addBox(0.92, 0.22, segLen + 0.4, moldedCorniceMat, [colX + outDir * 0.18, 4.58, zMid], {
        castShadow: true,
      });
      batcher.addBox(0.32, 0.14, segLen + 0.2, carvedTimberMat, [colX + outDir * 0.58, 4.46, zMid]);

      // Sculpted column capitals + stone plinth collars at each column (aligned with M2 end-column 0.32m inset!)
      for (let k = 0; k <= blk.bayCount; k++) {
        const rawPz = blk.zStart + k * BAY_SIZE;
        const pz = k === 0 ? rawPz + 0.32 : k === blk.bayCount ? rawPz - 0.32 : rawPz;
        batcher.addBox(0.86, 0.24, 0.86, moldedCorniceMat, [colX, 3.22, pz], { castShadow: true });
        batcher.addBox(0.76, 0.14, 0.76, carvedTimberMat, [colX, 3.06, pz]);
        // Vertical 2F pilaster strips giving classical Lingnan vertical facade rhythm
        batcher.addBox(0.28, 6.2, 0.42, moldedCorniceMat, [colX + outDir * 0.42, 7.6, pz], {
          castShadow: true,
        });
      }

      for (let i = 0; i < blk.bayCount; i++) {
        const bayZMid = blk.zStart + i * BAY_SIZE + BAY_SIZE * 0.5;
        const bayHeight = i % 3 === 0 ? 7.8 : i % 3 === 1 ? 6.6 : 7.2;
        const topY = 4.4 + bayHeight;

        // 1. TRUE Curved Lingnan Colonnade Arch Vault spanning the 8m bay (y = 3.12..3.96, zero beam overlap!)
        batcher.add(
          archGeo,
          archPlasterMat,
          { position: [colX, 3.12, bayZMid] },
          { cast: true, receive: true }
        );
        // Sculpted keystone ornament proudly mounted on the front face of the arch crown (below y=3.96!)
        batcher.addBox(0.14, 0.24, 0.34, moldedCorniceMat, [colX + outDir * 0.34, 3.84, bayZMid], {
          castShadow: true,
        });

        // 2. Hollow Carved 2F Lingnan Balcony Balustrade (镂空花格栏杆)
        //    Skipped on the 6 hero plaque bays so balustrades/medallions NEVER clip through 3D plaques!
        const hasHeroPlaque = blk.id === 'north' && HERO_PLAQUE_BAY_KEYS.has(`${side}:${bayZMid}`);
        if (!hasHeroPlaque) {
          const railX = colX + outDir * 0.62;
          // Top handrail & bottom curb
          batcher.addBox(0.14, 0.11, BAY_SIZE - 0.6, carvedTimberMat, [railX, 5.36, bayZMid], {
            castShadow: true,
          });
          batcher.addBox(0.16, 0.12, BAY_SIZE - 0.6, moldedCorniceMat, [railX, 4.72, bayZMid]);
          // Slender hollow balustrade spindles (creates crisp silhouette + AO crevices!)
          for (let b = -3; b <= 3; b++) {
            const bz = bayZMid + b * 1.02;
            batcher.addBox(0.07, 0.56, 0.08, glazedTileMat, [railX, 5.04, bz]);
          }
          // Refined Lingnan fretwork emblem centered cleanly inside the balustrade span
          batcher.addBox(0.06, 0.24, 0.24, brassGoldMat, [railX + outDir * 0.02, 5.04, bayZMid], {
            rotationY: 0,
          });
        }

        // 3. Recessed Wooden Window Hoods, Louver Shutters & Manchurian Stained Transoms (满洲窗)
        const winFaceX = colX + outDir * 0.54;
        for (const wzOff of [-2.0, 2.0]) {
          const wz = bayZMid + wzOff;
          // 2F cantilevered window sill + carved timber awning hood
          batcher.addBox(0.32, 0.12, 1.75, moldedCorniceMat, [winFaceX, 5.45, wz]);
          batcher.addBox(0.42, 0.16, 1.85, glazedTileMat, [winFaceX + outDir * 0.06, 7.38, wz], {
            castShadow: true,
          });
          // Wooden louvered side shutters framing the window
          batcher.addBox(0.12, 1.75, 0.26, carvedTimberMat, [winFaceX, 6.4, wz - 0.78]);
          batcher.addBox(0.12, 1.75, 0.26, carvedTimberMat, [winFaceX, 6.4, wz + 0.78]);
          // Manchurian stained-glass transom panes (cobalt blue + warm amber)
          batcher.addBox(0.12, 0.28, 0.48, stainedBlueGlass, [winFaceX + outDir * 0.02, 7.12, wz - 0.28]);
          batcher.addBox(0.12, 0.28, 0.48, stainedAmberGlass, [winFaceX + outDir * 0.02, 7.12, wz + 0.28]);

          // 3F molded brow lintel if 3-story bay
          if (bayHeight >= 7.0) {
            batcher.addBox(0.34, 0.14, 1.72, glazedTileMat, [winFaceX, 10.02, wz]);
            batcher.addBox(0.28, 0.1, 1.62, moldedCorniceMat, [winFaceX, 8.38, wz]);
          }
        }

        // 4. Sculpted Lingnan Stepped Parapet Medallion & Eave Dentil Brackets (山花檐口)
        batcher.addBox(0.62, 0.26, BAY_SIZE - 0.1, moldedCorniceMat, [colX + outDir * 0.35, topY + 0.14, bayZMid], {
          castShadow: true,
        });
        batcher.addBox(0.34, 0.46, 1.5, glazedTileMat, [colX + outDir * 0.22, topY + 0.82, bayZMid]);
        batcher.addBox(0.22, 0.24, 0.64, brassGoldMat, [colX + outDir * 0.34, topY + 0.82, bayZMid]);

        // Wrought-iron lantern bracket mounted cleanly under arch crown
        batcher.addBox(0.55, 0.05, 0.05, wroughtIronMat, [colX + outDir * 0.32, 3.96, bayZMid]);
        lanternPositions.push([colX + outDir * 0.56, 3.56, bayZMid]);
      }
    }
  }

  archGeo.dispose();
  group.add(batcher.flush('qilou-architectural-trims'));

  // 5. Instanced Sculpted Ribbed Red Silk Lanterns + Gold Collars & Tassels (2 Draw Calls total!)
  if (lanternPositions.length > 0) {
    const { bodyGeo, trimGeo } = createSculptedLanternGeometries();
    const silkLanternMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.42,
      metalness: 0.04,
      emissive: new THREE.Color(0xff6b24),
      emissiveIntensity: 0.65,
      envMapIntensity: 0.85,
    });
    patchStylizedPbrMaterial(silkLanternMat, { hueShiftStrength: 0.12, heightFog: true });
    // Drives crisp warm Selective Bloom halos during Dusk & Night; cleanly OFF in daylight!
    styleUnifier.registerWarmMaterial({
      material: silkLanternMat,
      category: 'lantern-warm',
      dayColor: 0x000000,
      sunsetColor: 0xff7a1f,
      dayIntensity: 0.0,
      sunsetIntensity: 1.75,
    });

    const bodies = new THREE.InstancedMesh(bodyGeo, silkLanternMat, lanternPositions.length);
    const trims = new THREE.InstancedMesh(trimGeo, brassGoldMat, lanternPositions.length);
    const dummy = new THREE.Object3D();
    lanternPositions.forEach(([lx, ly, lz], idx) => {
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      bodies.setMatrixAt(idx, dummy.matrix);
      trims.setMatrixAt(idx, dummy.matrix);
    });
    bodies.instanceMatrix.needsUpdate = true;
    trims.instanceMatrix.needsUpdate = true;
    group.add(bodies, trims);
  }

  return group;
}
