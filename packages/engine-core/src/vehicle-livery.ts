import * as THREE from 'three';
import { getCosmeticById, type VehiclePaintId } from '@guanglv/shared-protocol';
import type { StyleUnifier } from './style-unifier';
import type { VehicleActor } from './vehicle';
import { cloneMaterialSafely } from './visual/shader-hooks';

const SKIP_NAME_HINTS = [
  'wheel',
  'tire',
  'glass',
  'window',
  'light',
  'headlight',
  'taillight',
  'plate',
  'shadow',
  'horn',
  'rider',
  'character',
];

function shouldTintVehicleMesh(mesh: THREE.Mesh, mat: THREE.Material): boolean {
  const slot = mesh.userData?.liverySlot as 'body' | 'skip' | undefined;
  if (slot === 'skip') return false;
  if (slot === 'body') return true;

  const n = `${mesh.name} ${mesh.parent?.name ?? ''} ${mat.name}`.toLowerCase();
  if (SKIP_NAME_HINTS.some((kw) => n.includes(kw))) return false;
  if (mat.transparent && mat.opacity < 0.92) return false;
  if ('map' in mat && (mat as THREE.MeshStandardMaterial).map && n.includes('plate')) return false;

  if (
    mat instanceof THREE.MeshStandardMaterial ||
    mat instanceof THREE.MeshPhysicalMaterial ||
    mat instanceof THREE.MeshToonMaterial ||
    mat instanceof THREE.MeshLambertMaterial
  ) {
    // Skip very dark rubber/undercarriage parts (luminance < 0.085) unless already tinted by livery
    const ud = mat.userData as { __origLiveryHex?: number };
    const baseHex = ud.__origLiveryHex ?? mat.color.getHex();
    const c = new THREE.Color(baseHex);
    const luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    if (luma < 0.085) return false;
    return true;
  }
  return false;
}

/**
 * Applies an unlocked Guanglv limited vehicle paint livery live across drivable vehicles.
 * Uses `cloneMaterialSafely()` + `styleUnifier.registerDynamicSubtree()` so CSM shadows and
 * Stylized PBR shader hooks remain 100% intact after repainting!
 */
export function applyVehicleLiveryToActor(
  actor: VehicleActor,
  paintId: VehiclePaintId | undefined,
  styleUnifier?: StyleUnifier
): number {
  const targetId = paintId ?? 'default';
  const def = targetId === 'default' ? undefined : getCosmeticById(`vehicle-paint:${targetId}`);
  const paintColor = def?.primaryColor ? new THREE.Color(def.primaryColor) : null;
  let updatedMaterials = 0;

  actor.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    // Never tint seated player avatar meshes!
    let p: THREE.Object3D | null = obj;
    while (p && p !== actor.root) {
      if (p === actor.riderMount) return;
      p = p.parent;
    }

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((rawMat, idx) => {
      if (!rawMat || !shouldTintVehicleMesh(obj, rawMat)) return;

      // Safely clone shared materials once per mesh without corrupting CSM defines/hooks
      let mat = rawMat;
      const ud = mat.userData as {
        __liveryCloned?: boolean;
        __origLiveryHex?: number;
        __origRoughness?: number;
        __origMetalness?: number;
      };
      if (!ud.__liveryCloned) {
        const cloned = cloneMaterialSafely(mat);
        const cUd = cloned.userData as typeof ud;
        cUd.__liveryCloned = true;
        if ('color' in cloned && cloned.color instanceof THREE.Color) {
          cUd.__origLiveryHex = cloned.color.getHex();
        }
        if (cloned instanceof THREE.MeshStandardMaterial) {
          cUd.__origRoughness = cloned.roughness;
          cUd.__origMetalness = cloned.metalness;
        }
        // Preserve shared GLB textures so disposeSubtree never frees cached maps
        if ('map' in cloned && (cloned as THREE.MeshStandardMaterial).map) {
          (cloned as THREE.MeshStandardMaterial).map!.userData.__guanglvSharedTex = true;
        }
        if (Array.isArray(obj.material)) {
          obj.material[idx] = cloned;
        } else {
          obj.material = cloned;
        }
        mat = cloned;
      }

      const finalUd = mat.userData as typeof ud;
      if ('color' in mat && mat.color instanceof THREE.Color) {
        if (paintColor) {
          const orig = new THREE.Color(finalUd.__origLiveryHex ?? 0xffffff);
          mat.color.copy(orig).lerp(paintColor, 0.86);
        } else if (finalUd.__origLiveryHex !== undefined) {
          mat.color.setHex(finalUd.__origLiveryHex);
        }
        updatedMaterials += 1;
      }

      if (mat instanceof THREE.MeshStandardMaterial) {
        if (def) {
          mat.metalness = def.metalness ?? 0.55;
          mat.roughness = def.roughness ?? 0.24;
        } else {
          if (finalUd.__origMetalness !== undefined) mat.metalness = finalUd.__origMetalness;
          if (finalUd.__origRoughness !== undefined) mat.roughness = finalUd.__origRoughness;
        }
      }
      mat.needsUpdate = true;
    });
  });

  if (updatedMaterials > 0 && styleUnifier) {
    styleUnifier.registerDynamicSubtree(actor.root);
  }

  return updatedMaterials;
}
